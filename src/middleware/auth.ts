import type { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { users, userSessions } from '../db/schema.ts';
import { AdminSecurityService } from '../server/services/adminSecurityService.ts';
import type { EffectiveUserAccess } from '../server/services/adminSecurityService.ts';

const SESSION_COOKIE_NAME = 'hrms_session';
const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
const ABSOLUTE_LIFETIME_MS = 8 * 60 * 60 * 1000; // 8 hours

export interface AuthRequest extends Request {
  user?: any;
  dbUser?: {
    id: string;
    uid?: string;
    email: string;
    firstName: string;
    lastName: string;
    fullName?: string;
    status: string;
    isSuperAdmin: boolean;
    employeeId?: string | null;
    companyId?: string | null;
    locationId?: string | null;
    departmentId?: string | null;
    dataScope?: string | null;
  };
  sessionId?: string;
  effectiveAccess?: EffectiveUserAccess;
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Validates session token from cookie (or Authorization header fallback).
 * Returns the authenticated user or null.
 */
export async function validateSessionFromRequest(req: Request): Promise<{
  user: any;
  sessionId: string;
  effectiveAccess: EffectiveUserAccess | null;
} | null> {
  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME];
  const authHeader = req.headers.authorization;
  const rawToken = cookieToken || (authHeader?.startsWith('Bearer ') ? authHeader.split('Bearer ')[1] : null);

  if (!rawToken || typeof rawToken !== 'string') {
    return null;
  }

  const tokenHash = hashToken(rawToken);
  const [session] = await db.select().from(userSessions).where(eq(userSessions.sessionToken, tokenHash)).limit(1);

  if (!session) {
    return null;
  }

  if (session.status !== 'ACTIVE' || session.revokedAt) {
    return null;
  }

  const now = new Date();

  // Check absolute expiration (8 hours)
  if (new Date(session.expiresAt) <= now) {
    await db.update(userSessions).set({ status: 'EXPIRED' }).where(eq(userSessions.id, session.id));
    return null;
  }

  // Check idle timeout (30 minutes)
  const lastActive = new Date(session.lastActiveAt).getTime();
  if (now.getTime() - lastActive > IDLE_TIMEOUT_MS) {
    await db.update(userSessions).set({ status: 'EXPIRED' }).where(eq(userSessions.id, session.id));
    return null;
  }

  // Confirm user account is ACTIVE
  const [user] = await db.select().from(users).where(eq(users.id, session.userId)).limit(1);
  if (!user || user.status !== 'ACTIVE') {
    await db.update(userSessions).set({ status: 'REVOKED', revokedAt: now }).where(eq(userSessions.id, session.id));
    return null;
  }

  // Slide activity timestamp
  await db.update(userSessions).set({ lastActiveAt: now }).where(eq(userSessions.id, session.id));

  // Resolve effective access & permissions
  const effectiveAccess = await AdminSecurityService.getEffectiveUserAccess(user.id);

  return {
    user,
    sessionId: session.id,
    effectiveAccess,
  };
}

/**
 * Checks if the request path matches whitelisted unauthenticated endpoints,
 * specifically the biometric sync batch endpoint used by LAN Electron desktop synchronizers
 * (ZKTecoConnector and ZKDbConnector).
 */
export function isWhitelistedEndpoint(req: Request): boolean {
  const urlPath = (req.originalUrl || req.url || '').split('?')[0];
  const reqPath = req.path || '';
  return (
    urlPath === '/api/attendance/devices/sync-batch' ||
    urlPath.endsWith('/attendance/devices/sync-batch') ||
    reqPath === '/attendance/devices/sync-batch' ||
    reqPath === '/devices/sync-batch' ||
    urlPath === '/api/attendance/connectors/heartbeat' ||
    urlPath.endsWith('/attendance/connectors/heartbeat') ||
    reqPath === '/attendance/connectors/heartbeat' ||
    reqPath === '/connectors/heartbeat' ||
    urlPath.includes('/accounting/v1/pull-voucher') ||
    reqPath.includes('/accounting/v1/pull-voucher') ||
    urlPath.startsWith('/api/recruitment/candidate-portal/') ||
    reqPath.startsWith('/recruitment/candidate-portal/')
  );
}

/**
 * Middleware: Strictly requires authenticated ACTIVE user session.
 * Rejects unauthorized requests with HTTP 401, while allowing whitelisted
 * LAN desktop biometric synchronizers (/api/attendance/devices/sync-batch) to push punches without a cookie.
 */
export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const isWhitelisted = isWhitelistedEndpoint(req);

  try {
    let sessionData;
    try {
      sessionData = await validateSessionFromRequest(req);
    } catch (firstErr: any) {
      const msg = String(firstErr?.message || '') + ' ' + String(firstErr?.cause?.message || '');
      const isTransientConnErr =
        /Connection terminated|ECONNRESET|ETIMEDOUT|connection timeout|Client has encountered a connection error/i.test(msg);
      if (isTransientConnErr) {
        sessionData = await validateSessionFromRequest(req);
      } else {
        throw firstErr;
      }
    }
    if (!sessionData) {
      if (isWhitelisted) {
        return next();
      }
      res.status(401).json({ error: 'Unauthorized: Valid authenticated session required.' });
      return;
    }

    req.dbUser = {
      id: sessionData.user.id,
      uid: sessionData.user.uid,
      email: sessionData.user.email,
      firstName: sessionData.user.firstName,
      lastName: sessionData.user.lastName,
      fullName: `${sessionData.user.firstName} ${sessionData.user.lastName}`.trim(),
      status: sessionData.user.status,
      isSuperAdmin: sessionData.user.isSuperAdmin,
      employeeId: sessionData.user.employeeId,
      companyId: sessionData.user.companyId,
      locationId: sessionData.user.locationId,
      departmentId: sessionData.user.departmentId,
      dataScope: sessionData.user.dataScope,
    };
    req.sessionId = sessionData.sessionId;
    if (sessionData.effectiveAccess) {
      req.effectiveAccess = sessionData.effectiveAccess;
    }

    // Enforce password change restriction: User cannot access HRMS business APIs before completing password change
    if (sessionData.user.forcePasswordChange && !isWhitelisted) {
      res.status(403).json({
        error: 'Password change required before accessing HRMS modules.',
        forcePasswordChange: true,
      });
      return;
    }

    next();
  } catch (error) {
    if (isWhitelisted) {
      return next();
    }
    console.error('[requireAuth Error]', error);
    res.status(500).json({ error: 'Authentication verification failure.' });
  }
};

/**
 * Middleware: Optionally populates req.dbUser if valid session is present.
 */
export const optionalAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const sessionData = await validateSessionFromRequest(req);
    if (sessionData) {
      req.dbUser = {
        id: sessionData.user.id,
        uid: sessionData.user.uid,
        email: sessionData.user.email,
        firstName: sessionData.user.firstName,
        lastName: sessionData.user.lastName,
        fullName: `${sessionData.user.firstName} ${sessionData.user.lastName}`.trim(),
        status: sessionData.user.status,
        isSuperAdmin: sessionData.user.isSuperAdmin,
        companyId: sessionData.user.companyId,
        locationId: sessionData.user.locationId,
        departmentId: sessionData.user.departmentId,
        dataScope: sessionData.user.dataScope,
      };
      req.sessionId = sessionData.sessionId;
      if (sessionData.effectiveAccess) {
        req.effectiveAccess = sessionData.effectiveAccess;
      }
    }
  } catch {
    // Continue without authenticated user
  }
  next();
};
