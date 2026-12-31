import dotenv from 'dotenv';
dotenv.config();
import { eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { permissions, roles, rolePermissions } from '../../db/schema.ts';

const SUGGESTION_PERMISSIONS = [
  {
    module: 'notifications',
    permissionCode: 'notifications:suggestions:view',
    permissionName: 'View Suggestion Box',
    description: 'Access suggestion catalog, register, and status dashboards',
  },
  {
    module: 'notifications',
    permissionCode: 'notifications:suggestions:submit',
    permissionName: 'Submit Suggestions',
    description: 'Submit identified or anonymous ideas and Kaizen proposals',
  },
  {
    module: 'notifications',
    permissionCode: 'notifications:suggestions:review',
    permissionName: 'Review & Assign Suggestions',
    description: 'Perform initial review, prioritize, and assign to departments',
  },
  {
    module: 'notifications',
    permissionCode: 'notifications:suggestions:evaluate',
    permissionName: 'Evaluate Feasibility & Benefits',
    description: 'Complete feasibility assessments, cost-benefit estimates, and recommendations',
  },
  {
    module: 'notifications',
    permissionCode: 'notifications:suggestions:approve',
    permissionName: 'Approve or Reject Suggestions',
    description: 'Make official approval, rejection, or hold decisions',
  },
  {
    module: 'notifications',
    permissionCode: 'notifications:suggestions:manage_implementation',
    permissionName: 'Manage Implementation',
    description: 'Track milestones, actual dates, and mark suggestions as implemented',
  },
  {
    module: 'notifications',
    permissionCode: 'notifications:suggestions:view_internal',
    permissionName: 'View Internal Notes',
    description: 'Access internal evaluator comments and private staff discussion',
  },
  {
    module: 'notifications',
    permissionCode: 'notifications:suggestions:export',
    permissionName: 'Export Suggestion Reports',
    description: 'Export suggestion registers, analytics, and savings reports to Excel and PDF',
  },
];

async function syncPermissions() {
  console.log('🔄 Syncing Suggestion Box permissions into PostgreSQL...');
  try {
    const permIds: string[] = [];

    for (const p of SUGGESTION_PERMISSIONS) {
      const [existing] = await db
        .select()
        .from(permissions)
        .where(eq(permissions.permissionCode, p.permissionCode));

      if (existing) {
        await db
          .update(permissions)
          .set({
            permissionName: p.permissionName,
            description: p.description,
            module: p.module,
          })
          .where(eq(permissions.id, existing.id));
        console.log(`  Updated permission: ${p.permissionCode} (${existing.id})`);
        permIds.push(existing.id);
      } else {
        const [inserted] = await db
          .insert(permissions)
          .values({
            module: p.module,
            permissionCode: p.permissionCode,
            permissionName: p.permissionName,
            description: p.description,
          })
          .returning();
        console.log(`  Inserted permission: ${p.permissionCode} (${inserted.id})`);
        permIds.push(inserted.id);
      }
    }

    // Auto-grant to administrative roles: SUPER_ADMIN, SYS_ADMIN, HR_ADMIN
    const targetRoles = ['SUPER_ADMIN', 'SYS_ADMIN', 'HR_ADMIN'];
    const dbRoles = await db.select().from(roles);

    for (const roleCode of targetRoles) {
      const matchedRole = dbRoles.find(
        (r) => r.roleCode?.toUpperCase() === roleCode || r.roleName?.toUpperCase() === roleCode
      );
      if (matchedRole) {
        for (const pid of permIds) {
          const [exists] = await db
            .select()
            .from(rolePermissions)
            .where(eq(rolePermissions.roleId, matchedRole.id));

          // Check if specific pair exists
          const existingPair = await db.query.rolePermissions?.findFirst({
            where: (rp: any, { and, eq }: any) => and(eq(rp.roleId, matchedRole.id), eq(rp.permissionId, pid)),
          });

          if (!existingPair) {
            try {
              await db.insert(rolePermissions).values({
                roleId: matchedRole.id,
                permissionId: pid,
              });
              console.log(`  Assigned perm ${pid} to role ${matchedRole.roleCode}`);
            } catch (ignore) {
              // Primary key / unique conflict safe
            }
          }
        }
      }
    }

    console.log('✅ Suggestion Box permissions synchronized successfully!');
    process.exit(0);
  } catch (err) {
    console.error('❌ Failed to sync permissions:', err);
    process.exit(1);
  }
}

syncPermissions();
