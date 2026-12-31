import dotenv from 'dotenv';
dotenv.config();
import { eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { permissions, roles, rolePermissions } from '../../db/schema.ts';

const SURVEY_PERMISSIONS = [
  {
    module: 'notifications',
    permissionCode: 'notifications:surveys:view',
    permissionName: 'View Employee Surveys',
    description: 'Access published employee feedback surveys and response dashboards',
  },
  {
    module: 'notifications',
    permissionCode: 'notifications:surveys:create',
    permissionName: 'Create Employee Surveys',
    description: 'Draft, configure question builder, and publish workplace surveys',
  },
  {
    module: 'notifications',
    permissionCode: 'notifications:surveys:edit',
    permissionName: 'Edit Employee Surveys',
    description: 'Update survey details, questions, options, and audience criteria',
  },
  {
    module: 'notifications',
    permissionCode: 'notifications:surveys:delete',
    permissionName: 'Delete/Archive Surveys',
    description: 'Cancel, close, or archive workplace surveys and responses',
  },
  {
    module: 'notifications',
    permissionCode: 'notifications:surveys:results',
    permissionName: 'View Survey Results & Analytics',
    description: 'View question analytics, rating averages, and participation charts',
  },
  {
    module: 'notifications',
    permissionCode: 'notifications:surveys:view_identified',
    permissionName: 'View Identified Survey Responses',
    description: 'Access individual employee identities for identified surveys',
  },
  {
    module: 'notifications',
    permissionCode: 'notifications:surveys:export',
    permissionName: 'Export Survey Reports',
    description: 'Export survey analytical summaries and question breakdowns to Excel and PDF',
  },
  {
    module: 'notifications',
    permissionCode: 'notifications:surveys:manage',
    permissionName: 'Manage Survey Reminders',
    description: 'Dispatch reminders and manage survey closing lifecycle',
  },
];

async function syncPermissions() {
  console.log('🔄 Syncing Employee Surveys permissions into PostgreSQL...');
  try {
    const permIds: string[] = [];

    for (const p of SURVEY_PERMISSIONS) {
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

    console.log('✅ Employee Surveys permissions synchronized successfully!');
    process.exit(0);
  } catch (err) {
    console.error('❌ Failed to sync permissions:', err);
    process.exit(1);
  }
}

syncPermissions();
