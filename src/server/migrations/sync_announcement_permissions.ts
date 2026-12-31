import { db } from '../../db/index.js';
import { permissions, roles, rolePermissions } from '../../db/schema.js';
import { eq, and } from 'drizzle-orm';

async function syncAnnouncementPermissions() {
  console.log('🔄 Syncing Announcements & Notices permissions into PostgreSQL...');

  const announcementPerms = [
    {
      module: 'notifications',
      permissionCode: 'notifications:announcements:view',
      permissionName: 'View Announcements & Notices',
      description: 'Access published company notices, circulars, and read ledgers',
    },
    {
      module: 'notifications',
      permissionCode: 'notifications:announcements:create',
      permissionName: 'Create Announcements & Notices',
      description: 'Draft, schedule, and publish official corporate announcements',
    },
    {
      module: 'notifications',
      permissionCode: 'notifications:announcements:edit',
      permissionName: 'Edit Announcements & Notices',
      description: 'Update announcement content, audience scope, and log material revisions',
    },
    {
      module: 'notifications',
      permissionCode: 'notifications:announcements:delete',
      permissionName: 'Delete/Archive Announcements',
      description: 'Safely withdraw, archive, or cancel published announcements',
    },
    {
      module: 'notifications',
      permissionCode: 'notifications:announcements:export',
      permissionName: 'Export Announcement Ledgers',
      description: 'Export employee read receipts and acknowledgement ledgers to Excel/CSV',
    },
  ];

  const insertedPermIds: string[] = [];

  for (const p of announcementPerms) {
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

  // Grant to SUPER_ADMIN, SYS_ADMIN, and HR_ADMIN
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

  console.log('✅ Announcement permissions synchronized successfully!');
  process.exit(0);
}

syncAnnouncementPermissions().catch((err) => {
  console.error('❌ Failed to sync announcement permissions:', err);
  process.exit(1);
});
