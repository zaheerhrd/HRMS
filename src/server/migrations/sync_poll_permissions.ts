import { db } from '../../db/index.js';
import { permissions, roles, rolePermissions } from '../../db/schema.js';
import { eq, and } from 'drizzle-orm';

async function syncPollPermissions() {
  console.log('🔄 Syncing Polls & Voting permissions into PostgreSQL...');

  const pollPerms = [
    {
      module: 'notifications',
      permissionCode: 'notifications:polls:view',
      permissionName: 'View Polls & Ballots',
      description: 'View workplace polls, employee surveys, and turnout statistics',
    },
    {
      module: 'notifications',
      permissionCode: 'notifications:polls:create',
      permissionName: 'Create Polls & Ballots',
      description: 'Draft, configure recipient audience, and publish workplace polls',
    },
    {
      module: 'notifications',
      permissionCode: 'notifications:polls:edit',
      permissionName: 'Edit Polls & Ballots',
      description: 'Update draft or active polls, options, and schedules',
    },
    {
      module: 'notifications',
      permissionCode: 'notifications:polls:delete',
      permissionName: 'Delete/Cancel Polls',
      description: 'Cancel, close, or archive workplace polls and voting records',
    },
  ];

  const insertedPermIds: string[] = [];

  for (const p of pollPerms) {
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
      insertedPermIds.push(existing.id);
    } else {
      const [inserted] = await db
        .insert(permissions)
        .values(p)
        .returning();
      console.log(`  Created permission: ${p.permissionCode} (${inserted.id})`);
      insertedPermIds.push(inserted.id);
    }
  }

  // Grant to SUPER_ADMIN and SYS_ADMIN
  const targetRoles = ['SUPER_ADMIN', 'SYS_ADMIN', 'HR_ADMIN'];
  for (const rCode of targetRoles) {
    const [role] = await db.select().from(roles).where(eq(roles.roleCode, rCode));
    if (role) {
      for (const pId of insertedPermIds) {
        const [hasRP] = await db
          .select()
          .from(rolePermissions)
          .where(and(eq(rolePermissions.roleId, role.id), eq(rolePermissions.permissionId, pId)));

        if (!hasRP) {
          await db.insert(rolePermissions).values({
            roleId: role.id,
            permissionId: pId,
          });
          console.log(`  Granted perm ${pId} to role ${rCode}`);
        } else {
          console.log(`  Role ${rCode} already has perm ${pId}`);
        }
      }
    }
  }

  console.log('✅ Poll permissions synchronized successfully!');
  process.exit(0);
}

syncPollPermissions().catch((err) => {
  console.error('❌ Failed to sync poll permissions:', err);
  process.exit(1);
});
