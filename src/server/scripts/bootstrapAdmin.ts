import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import { eq, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { users, roles, userRoles, auditLogs } from '../../db/schema.ts';
import { AdminSecurityService } from '../services/adminSecurityService.ts';

dotenv.config();

/**
 * Initial Administrator Setup Script
 *
 * Usage:
 *   ADMIN_EMAIL="admin@example.com" ADMIN_PASSWORD="your-strong-password" npx tsx src/server/scripts/bootstrapAdmin.ts
 * Or via command line arguments:
 *   npx tsx src/server/scripts/bootstrapAdmin.ts admin@example.com "your-strong-password"
 */
export async function bootstrapAdmin(targetEmail?: string, targetPassword?: string, isSuperAdmin: boolean = true) {
  const email = (targetEmail || process.env.ADMIN_EMAIL || process.env.INITIAL_ADMIN_EMAIL || process.argv[2] || '').trim().toLowerCase();
  const password = targetPassword || process.env.ADMIN_PASSWORD || process.env.INITIAL_ADMIN_PASSWORD || process.argv[3];

  if (!email) {
    throw new Error('Administrator email is required.');
  }

  if (!password) {
    throw new Error('Administrator password is required. Pass via ADMIN_PASSWORD environment variable or CLI argument.');
  }

  if (password.length < 8) {
    throw new Error('Password must be at least 8 characters long.');
  }

  // Ensure security foundation (roles, permissions) are seeded
  await AdminSecurityService.seedSecurityFoundation();

  // 1. Check for existing administrator by email
  const [existingUser] = await db
    .select()
    .from(users)
    .where(eq(sql`LOWER(${users.email})`, email))
    .limit(1);

  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash(password, salt);

  let userId: string;

  if (existingUser) {
    // Do not overwrite password if already set unless explicitly instructed
    if (existingUser.passwordHash && !process.env.FORCE_ADMIN_PASSWORD_RESET) {
      console.log(`[BootstrapAdmin] Administrator ${email} already has a password set. Skipping password modification.`);
      userId = existingUser.id;
    } else {
      console.log(`[BootstrapAdmin] Setting initial password for existing administrator: ${email}`);
      await db
        .update(users)
        .set({
          passwordHash,
          status: 'ACTIVE',
          failedLoginAttempts: 0,
          lockedUntil: null,
          forcePasswordChange: true, // Force password change on first login
          updatedAt: new Date(),
        })
        .where(eq(users.id, existingUser.id));
      userId = existingUser.id;
    }
  } else {
    // Create new administrator account
    console.log(`[BootstrapAdmin] Creating new administrator account: ${email}`);
    const [newUser] = await db
      .insert(users)
      .values({
        uid: `admin_${Date.now()}`,
        email,
        firstName: 'System',
        lastName: 'Administrator',
        status: 'ACTIVE',
        isSuperAdmin,
        dataScope: 'ALL',
        passwordHash,
        forcePasswordChange: true,
      })
      .returning();
    userId = newUser.id;
  }

  // Ensure SUPER_ADMIN role assignment
  const [superAdminRole] = await db.select().from(roles).where(eq(roles.roleCode, 'SUPER_ADMIN')).limit(1);
  if (superAdminRole) {
    const [existingRoleAssignment] = await db
      .select()
      .from(userRoles)
      .where(eq(userRoles.userId, userId))
      .limit(1);

    if (!existingRoleAssignment) {
      await db.insert(userRoles).values({
        userId,
        roleId: superAdminRole.id,
      });
      console.log(`[BootstrapAdmin] Assigned SUPER_ADMIN role to ${email}.`);
    }
  }

  await db.insert(auditLogs).values({
    userId,
    action: 'ADMIN_SETUP',
    module: 'Security & Authentication',
    tableName: 'users',
    recordId: userId,
    ipAddress: '127.0.0.1',
    userAgent: 'HRMS-Bootstrap-CLI/1.0',
  });

  console.log(`[BootstrapAdmin] Successfully configured initial administrator: ${email}.`);
  console.log(`[BootstrapAdmin] Force password change on next login has been enabled for security.`);
}

// Auto-run if executed directly
if (process.argv[1]?.endsWith('bootstrapAdmin.ts')) {
  bootstrapAdmin()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[BootstrapAdmin Failed]:', err.message);
      process.exit(1);
    });
}
