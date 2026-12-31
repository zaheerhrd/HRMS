import { Router, type Request, type Response } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { eq, and, or, sql, isNull, lte } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { users, userSessions, userLoginHistory, employees, auditLogs } from '../../db/schema.ts';
import { AdminSecurityService } from '../services/adminSecurityService.ts';

export const authRouter = Router();

const SESSION_COOKIE_NAME = 'hrms_session';
const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
const ABSOLUTE_LIFETIME_MS = 8 * 60 * 60 * 1000; // 8 hours

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function isSecureRequest(req: Request): boolean {
  const forwardedProto = req.headers['x-forwarded-proto'];
  if (typeof forwardedProto === 'string' && forwardedProto.split(',')[0].trim().toLowerCase() === 'https') {
    return true;
  }
  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin.startsWith('https://')) {
    return true;
  }
  return Boolean(req.secure);
}

function getSessionToken(req: Request): string | null {
  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (cookieToken && typeof cookieToken === 'string') {
    return cookieToken;
  }
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  return null;
}

function getSessionCookieOptions(req: Request) {
  const isHttps = isSecureRequest(req);
  if (isHttps) {
    // Required for cross-site HTTPS iframes (e.g., AI Studio Preview / Cloud Run)
    // while keeping cookies strictly HttpOnly and Secure.
    return {
      httpOnly: true,
      secure: true,
      sameSite: 'none' as const,
      partitioned: true,
      path: '/',
    };
  }
  // Plain HTTP LAN IPs (e.g., http://<server-ip>:3000) require secure: false and SameSite=Lax.
  return {
    httpOnly: true,
    secure: false,
    sameSite: 'lax' as const,
    path: '/',
  };
}

function setSessionCookie(req: Request, res: Response, rawToken: string) {
  res.cookie(SESSION_COOKIE_NAME, rawToken, {
    ...getSessionCookieOptions(req),
    maxAge: ABSOLUTE_LIFETIME_MS,
  });
}

function clearSessionCookie(req: Request, res: Response) {
  res.clearCookie(SESSION_COOKIE_NAME, getSessionCookieOptions(req));
}

/**
 * POST /api/auth/login
 */
authRouter.post('/login', async (req: Request, res: Response): Promise<void> => {
  const ipAddress = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket.remoteAddress || '127.0.0.1';
  const userAgent = req.headers['user-agent'] || 'Unknown Browser';

  try {
    const rawEmail = req.body?.email;
    const rawPassword = req.body?.password;

    if (!rawEmail || typeof rawEmail !== 'string' || !rawPassword || typeof rawPassword !== 'string') {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const normalizedEmail = rawEmail.trim().toLowerCase();

    // 1. Find user by normalized email
    const [user] = await db.select().from(users).where(eq(sql`LOWER(${users.email})`, normalizedEmail)).limit(1);

    if (!user) {
      await db.insert(userLoginHistory).values({
        email: normalizedEmail,
        status: 'FAILED',
        failureReason: 'User not found',
        ipAddress,
        userAgent,
      });
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    // 2. Check if account is locked
    const now = new Date();
    if (user.lockedUntil && new Date(user.lockedUntil) > now) {
      const remainingMinutes = Math.max(1, Math.ceil((new Date(user.lockedUntil).getTime() - now.getTime()) / (60 * 1000)));
      await db.insert(userLoginHistory).values({
        userId: user.id,
        email: normalizedEmail,
        status: 'LOCKED',
        failureReason: `Account locked. Remaining: ${remainingMinutes} mins`,
        ipAddress,
        userAgent,
      });
      res.status(423).json({
        error: `Your account is temporarily locked. Please try again after 15 minutes or contact HR/Admin.`,
        remainingMinutes,
      });
      return;
    }

    // If previous lock has expired, reset counter and lock timestamp
    if (user.lockedUntil && new Date(user.lockedUntil) <= now) {
      await db.update(users).set({
        failedLoginAttempts: 0,
        lockedUntil: null,
      }).where(eq(users.id, user.id));
      user.failedLoginAttempts = 0;
      user.lockedUntil = null;
    }

    // 3. Check account status
    if (user.status !== 'ACTIVE') {
      await db.insert(userLoginHistory).values({
        userId: user.id,
        email: normalizedEmail,
        status: 'FAILED',
        failureReason: `Account status is ${user.status}`,
        ipAddress,
        userAgent,
      });
      res.status(403).json({ error: 'Invalid email or password.' });
      return;
    }

    // 4. Verify password hash
    if (!user.passwordHash) {
      await db.insert(userLoginHistory).values({
        userId: user.id,
        email: normalizedEmail,
        status: 'FAILED',
        failureReason: 'No password hash set for account',
        ipAddress,
        userAgent,
      });
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const isPasswordValid = await bcrypt.compare(rawPassword, user.passwordHash);

    if (!isPasswordValid) {
      const newFailedCount = (user.failedLoginAttempts || 0) + 1;
      const isNowLocked = newFailedCount >= 5;
      const lockedUntilTime = isNowLocked ? new Date(Date.now() + 15 * 60 * 1000) : null;

      await db.update(users).set({
        failedLoginAttempts: newFailedCount,
        lockedUntil: lockedUntilTime,
        updatedAt: new Date(),
      }).where(eq(users.id, user.id));

      await db.insert(userLoginHistory).values({
        userId: user.id,
        email: normalizedEmail,
        status: isNowLocked ? 'LOCKED' : 'FAILED',
        failureReason: isNowLocked ? 'Max failed login attempts exceeded (5/5)' : `Incorrect password (attempt ${newFailedCount}/5)`,
        ipAddress,
        userAgent,
      });

      if (isNowLocked) {
        res.status(423).json({
          error: 'Your account is temporarily locked. Please try again after 15 minutes or contact HR/Admin.',
          remainingMinutes: 15,
        });
      } else {
        res.status(401).json({ error: 'Invalid email or password.' });
      }
      return;
    }

    // 5. Successful password verification
    // Generate cryptographically secure random session token
    const rawSessionToken = crypto.randomBytes(32).toString('hex');
    const sessionTokenHash = hashToken(rawSessionToken);
    const expiresAt = new Date(Date.now() + ABSOLUTE_LIFETIME_MS);

    // Atomic update user counters and last_login_at
    await db.update(users).set({
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: now,
      updatedAt: now,
    }).where(eq(users.id, user.id));

    // Create session record (storing only one-way token hash)
    const [sessionRecord] = await db.insert(userSessions).values({
      userId: user.id,
      sessionToken: sessionTokenHash,
      ipAddress,
      userAgent,
      deviceInfo: userAgent.slice(0, 140),
      status: 'ACTIVE',
      lastActiveAt: now,
      expiresAt,
    }).returning();

    // Log success in user_login_history
    await db.insert(userLoginHistory).values({
      userId: user.id,
      email: normalizedEmail,
      status: 'SUCCESS',
      failureReason: null,
      ipAddress,
      userAgent,
      sessionRef: sessionRecord.id,
    });

    // Log in central audit logs
    await db.insert(auditLogs).values({
      userId: user.id,
      action: 'LOGIN_SUCCESS',
      module: 'Security & Authentication',
      tableName: 'user_sessions',
      recordId: sessionRecord.id,
      ipAddress,
      userAgent: userAgent.slice(0, 200),
    });

    // Resolve user effective access, roles, permissions, data scope, and employee name
    const effectiveAccess = await AdminSecurityService.getEffectiveUserAccess(user.id);

    // Resolve employee name if linked
    let resolvedFullName = `${user.firstName} ${user.lastName}`.trim();
    if (user.employeeId) {
      const [emp] = await db.select({ fullName: employees.fullName }).from(employees).where(eq(employees.id, user.employeeId)).limit(1);
      if (emp?.fullName) {
        resolvedFullName = emp.fullName;
      }
    }

    // Deliver session token through secure HttpOnly cookie
    setSessionCookie(req, res, rawSessionToken);

    res.json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        fullName: resolvedFullName,
        firstName: user.firstName,
        lastName: user.lastName,
        companyId: user.companyId,
        companyName: effectiveAccess?.user.companyName || null,
        locationId: user.locationId,
        locationName: effectiveAccess?.user.locationName || null,
        departmentId: user.departmentId,
        departmentName: effectiveAccess?.user.departmentName || null,
        isSuperAdmin: user.isSuperAdmin,
        employeeId: user.employeeId || null,
        dataScope: user.dataScope,
        forcePasswordChange: Boolean(user.forcePasswordChange),
        roles: effectiveAccess?.roles || [],
        effectivePermissions: effectiveAccess?.effectivePermissions || [],
        dataScopes: effectiveAccess?.dataScopes || null,
        confidentialAccess: effectiveAccess?.confidentialAccess || null,
      },
    });
  } catch (error: any) {
    console.error('[Auth Login Error]:', error);
    res.status(500).json({ error: 'An unexpected authentication error occurred. Please try again.' });
  }
});

/**
 * POST /api/auth/logout
 */
authRouter.post('/logout', async (req: Request, res: Response): Promise<void> => {
  const ipAddress = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket.remoteAddress || '127.0.0.1';
  const userAgent = req.headers['user-agent'] || 'Unknown Browser';

  try {
    const rawToken = getSessionToken(req);

    if (rawToken) {
      const tokenHash = hashToken(rawToken);
      const [session] = await db.select().from(userSessions).where(eq(userSessions.sessionToken, tokenHash)).limit(1);

      if (session) {
        await db.update(userSessions).set({
          status: 'REVOKED',
          revokedAt: new Date(),
        }).where(eq(userSessions.id, session.id));

        if (session.userId) {
          await db.insert(auditLogs).values({
            userId: session.userId,
            action: 'LOGOUT',
            module: 'Security & Authentication',
            tableName: 'user_sessions',
            recordId: session.id,
            ipAddress,
            userAgent: userAgent.slice(0, 200),
          });
        }
      }
    }

    clearSessionCookie(req, res);
    res.json({ success: true, message: 'Successfully logged out.' });
  } catch (error: any) {
    console.error('[Auth Logout Error]:', error);
    clearSessionCookie(req, res);
    res.json({ success: true, message: 'Logged out.' });
  }
});

/**
 * GET /api/auth/me
 */
authRouter.get('/me', async (req: Request, res: Response): Promise<void> => {
  try {
    const rawToken = getSessionToken(req);

    if (!rawToken) {
      res.status(401).json({ error: 'No active session.' });
      return;
    }

    const tokenHash = hashToken(rawToken);
    const [session] = await db.select().from(userSessions).where(eq(userSessions.sessionToken, tokenHash)).limit(1);

    if (!session) {
      clearSessionCookie(req, res);
      res.status(401).json({ error: 'Invalid session.' });
      return;
    }

    // Check if session is revoked
    if (session.status !== 'ACTIVE' || session.revokedAt) {
      clearSessionCookie(req, res);
      res.status(401).json({ error: 'Session has been revoked.' });
      return;
    }

    const now = new Date();

    // Check absolute expiration (8 hours)
    if (new Date(session.expiresAt) <= now) {
      await db.update(userSessions).set({ status: 'EXPIRED' }).where(eq(userSessions.id, session.id));
      clearSessionCookie(req, res);
      res.status(401).json({ error: 'Session has expired.' });
      return;
    }

    // Check idle timeout (30 minutes)
    const lastActiveTime = new Date(session.lastActiveAt).getTime();
    if (now.getTime() - lastActiveTime > IDLE_TIMEOUT_MS) {
      await db.update(userSessions).set({ status: 'EXPIRED' }).where(eq(userSessions.id, session.id));
      clearSessionCookie(req, res);
      res.status(401).json({ error: 'Session expired due to inactivity.' });
      return;
    }

    // Verify user account exists and is ACTIVE
    const [user] = await db.select().from(users).where(eq(users.id, session.userId)).limit(1);

    if (!user || user.status !== 'ACTIVE') {
      await db.update(userSessions).set({ status: 'REVOKED', revokedAt: now }).where(eq(userSessions.id, session.id));
      clearSessionCookie(req, res);
      res.status(401).json({ error: 'User account is no longer active.' });
      return;
    }

    // Slide session idle timeout by updating last_active_at
    await db.update(userSessions).set({
      lastActiveAt: now,
    }).where(eq(userSessions.id, session.id));

    // Resolve full access profile
    const effectiveAccess = await AdminSecurityService.getEffectiveUserAccess(user.id);

    let resolvedFullName = `${user.firstName} ${user.lastName}`.trim();
    if (user.employeeId) {
      const [emp] = await db.select({ fullName: employees.fullName }).from(employees).where(eq(employees.id, user.employeeId)).limit(1);
      if (emp?.fullName) {
        resolvedFullName = emp.fullName;
      }
    }

    res.json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        fullName: resolvedFullName,
        firstName: user.firstName,
        lastName: user.lastName,
        companyId: user.companyId,
        companyName: effectiveAccess?.user.companyName || null,
        locationId: user.locationId,
        locationName: effectiveAccess?.user.locationName || null,
        departmentId: user.departmentId,
        departmentName: effectiveAccess?.user.departmentName || null,
        isSuperAdmin: user.isSuperAdmin,
        employeeId: user.employeeId || null,
        dataScope: user.dataScope,
        forcePasswordChange: Boolean(user.forcePasswordChange),
        roles: effectiveAccess?.roles || [],
        effectivePermissions: effectiveAccess?.effectivePermissions || [],
        dataScopes: effectiveAccess?.dataScopes || null,
        confidentialAccess: effectiveAccess?.confidentialAccess || null,
      },
    });
  } catch (error: any) {
    console.error('[Auth /me Error]:', error);
    res.status(500).json({ error: 'Failed to retrieve session profile.' });
  }
});

/**
 * POST /api/auth/change-password
 */
authRouter.post('/change-password', async (req: Request, res: Response): Promise<void> => {
  const ipAddress = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket.remoteAddress || '127.0.0.1';
  const userAgent = req.headers['user-agent'] || 'Unknown Browser';

  try {
    const rawToken = getSessionToken(req);
    if (!rawToken) {
      res.status(401).json({ error: 'Unauthorized: Session required.' });
      return;
    }

    const tokenHash = hashToken(rawToken);
    const [session] = await db.select().from(userSessions).where(eq(userSessions.sessionToken, tokenHash)).limit(1);

    if (!session || session.status !== 'ACTIVE' || session.revokedAt || new Date(session.expiresAt) <= new Date()) {
      res.status(401).json({ error: 'Invalid or expired session.' });
      return;
    }

    const { currentPassword, newPassword, confirmPassword } = req.body || {};

    if (!newPassword || typeof newPassword !== 'string') {
      res.status(400).json({ error: 'New password is required.' });
      return;
    }

    if (confirmPassword !== undefined && newPassword !== confirmPassword) {
      res.status(400).json({ error: 'New password and confirmation do not match.' });
      return;
    }

    const [user] = await db.select().from(users).where(eq(users.id, session.userId)).limit(1);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    // Get employee code if linked
    let employeeCode: string | null = null;
    if (user.employeeId) {
      const [emp] = await db.select({ employeeId: employees.employeeId }).from(employees).where(eq(employees.id, user.employeeId)).limit(1);
      if (emp) employeeCode = emp.employeeId;
    }

    // Enforce enterprise password policy (min 12 characters, not email, not employee ID)
    const policyResult = AdminSecurityService.validatePasswordPolicy(newPassword, {
      email: user.email,
      employeeCode,
    });
    if (!policyResult.valid) {
      res.status(400).json({ error: policyResult.error || 'Password does not meet enterprise security requirements (min 12 characters).' });
      return;
    }

    // Verify current / temporary password
    if (user.passwordHash) {
      if (!currentPassword) {
        res.status(400).json({ error: 'Current / temporary password is required.' });
        return;
      }
      const isValid = await bcrypt.compare(currentPassword, user.passwordHash);
      if (!isValid) {
        res.status(400).json({ error: 'Current / temporary password is incorrect.' });
        return;
      }
    }

    // Hash new password using bcrypt
    const salt = await bcrypt.genSalt(10);
    const newHash = await bcrypt.hash(newPassword, salt);

    await db.update(users).set({
      passwordHash: newHash,
      forcePasswordChange: false,
      lastPasswordChangeAt: new Date(),
      failedLoginAttempts: 0,
      lockedUntil: null,
      updatedAt: new Date(),
    }).where(eq(users.id, user.id));

    await db.insert(auditLogs).values({
      userId: user.id,
      action: 'PASSWORD_CHANGED',
      module: 'Security & Authentication',
      tableName: 'users',
      recordId: user.id,
      ipAddress,
      userAgent: userAgent.slice(0, 200),
    });

    res.json({ success: true, message: 'Password updated successfully.' });
  } catch (error: any) {
    console.error('[Change Password Error]:', error);
    res.status(500).json({ error: error.message || 'Failed to update password.' });
  }
});
