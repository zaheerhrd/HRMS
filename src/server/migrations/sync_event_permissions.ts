import { db } from '../../db/index.ts';
import { permissions, roles, rolePermissions } from '../../db/schema.ts';
import { eq, inArray } from 'drizzle-orm';

export async function syncEventPermissions() {
  console.log('--- Syncing Event & Invitation Permissions ---');

  const eventPermissions = [
    {
      module: 'notifications',
      permissionCode: 'notifications:events:view',
      permissionName: 'View Events & Invitations',
      description: 'Access company events calendar, invitations, and registration registers',
    },
    {
      module: 'notifications',
      permissionCode: 'notifications:events:create',
      permissionName: 'Create Events',
      description: 'Create and draft physical, online, and hybrid company events',
    },
    {
      module: 'notifications',
      permissionCode: 'notifications:events:edit',
      permissionName: 'Edit & Reschedule Events',
      description: 'Update event details, timing, venue, meeting links, and objectives',
    },
    {
      module: 'notifications',
      permissionCode: 'notifications:events:publish',
      permissionName: 'Publish & Invite Events',
      description: 'Publish events and dispatch invitation notifications to target audiences',
    },
    {
      module: 'notifications',
      permissionCode: 'notifications:events:cancel',
      permissionName: 'Cancel Events',
      description: 'Cancel scheduled or active events and notify invitees with reason',
    },
    {
      module: 'notifications',
      permissionCode: 'notifications:events:manage_invitations',
      permissionName: 'Manage Event Invitations',
      description: 'View and track employee RSVP responses (Accept, Decline, Maybe)',
    },
    {
      module: 'notifications',
      permissionCode: 'notifications:events:manage_registrations',
      permissionName: 'Manage Event Registrations',
      description: 'Manage participant registrations, ticket codes, capacity, and waiting lists',
    },
    {
      module: 'notifications',
      permissionCode: 'notifications:events:record_attendance',
      permissionName: 'Record Event Attendance',
      description: 'Record manual, bulk, or QR check-in event participation attendance',
    },
    {
      module: 'notifications',
      permissionCode: 'notifications:events:feedback',
      permissionName: 'Manage Event Feedback',
      description: 'Review post-event ratings, organization feedback, and improvement suggestions',
    },
    {
      module: 'notifications',
      permissionCode: 'notifications:events:export',
      permissionName: 'Export Event Reports',
      description: 'Export event attendee lists, RSVP registers, and attendance sheets to Excel and PDF',
    },
  ];

  const insertedPermIds: string[] = [];

  for (const p of eventPermissions) {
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
      insertedPermIds.push(existing.id);
    } else {
      const [inserted] = await db.insert(permissions).values(p).returning();
      insertedPermIds.push(inserted.id);
    }
  }

  // Assign to SUPER_ADMIN, SYS_ADMIN, and HR_ADMIN roles
  const targetRoles = await db
    .select()
    .from(roles)
    .where(inArray(roles.roleCode, ['SUPER_ADMIN', 'SYS_ADMIN', 'HR_ADMIN', 'MANAGEMENT']));

  for (const role of targetRoles) {
    for (const permId of insertedPermIds) {
      const [exists] = await db
        .select()
        .from(rolePermissions)
        .where(
          eq(rolePermissions.roleId, role.id) && eq(rolePermissions.permissionId, permId)
        );

      if (!exists) {
        await db
          .insert(rolePermissions)
          .values({
            roleId: role.id,
            permissionId: permId,
          })
          .onConflictDoNothing();
      }
    }
    console.log(`✅ Granted event permissions to role: ${role.roleCode}`);
  }

  console.log('✅ Successfully synced all 10 Event permissions to PostgreSQL permissions and roles.');
}

if (import.meta.url.endsWith(process.argv[1]) || process.argv[1]?.includes('sync_event_permissions')) {
  syncEventPermissions()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('❌ Failed to sync event permissions:', err);
      process.exit(1);
    });
}
