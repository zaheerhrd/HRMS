import { db } from '../../db/index.ts';
import { permissions, roles, rolePermissions } from '../../db/schema.ts';
import { eq, inArray } from 'drizzle-orm';

export async function syncAvailabilityPermissions() {
  console.log('--- Syncing Team Availability Calendar Permissions ---');

  const availabilityPermissions = [
    {
      module: 'mss',
      permissionCode: 'mss:availability:view',
      permissionName: 'View Team Availability Calendar',
      description: 'View subordinate team availability, shifts, leaves, weekly offs, and attendance roster calendar',
    },
    {
      module: 'mss',
      permissionCode: 'mss:availability:manage_threshold',
      permissionName: 'Manage Staffing Threshold',
      description: 'Configure team minimum required staffing threshold and understaffing alert levels',
    },
    {
      module: 'mss',
      permissionCode: 'mss:availability:export',
      permissionName: 'Export Team Availability Reports',
      description: 'Export team availability matrix, daily coverage schedules, and staffing rosters to Excel/PDF',
    },
  ];

  const insertedPermIds: string[] = [];

  for (const p of availabilityPermissions) {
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
      console.log(`Updated permission: ${p.permissionCode}`);
    } else {
      const [newPerm] = await db
        .insert(permissions)
        .values({
          module: p.module,
          permissionCode: p.permissionCode,
          permissionName: p.permissionName,
          description: p.description,
        })
        .returning();
      insertedPermIds.push(newPerm.id);
      console.log(`Inserted permission: ${p.permissionCode}`);
    }
  }

  // Grant these permissions to executive, managerial, and administrative roles
  const targetRoles = [
    'SUPER_ADMIN',
    'SYS_ADMIN',
    'HR_ADMIN',
    'HR_MANAGER',
    'HOD',
    'MANAGER',
    'LINE_MANAGER',
    'PLANT_HEAD',
  ];

  const dbRoles = await db
    .select()
    .from(roles)
    .where(inArray(roles.roleCode, targetRoles));

  for (const r of dbRoles) {
    for (const permId of insertedPermIds) {
      const existingRp = await db
        .select()
        .from(rolePermissions)
        .where(
          eq(rolePermissions.roleId, r.id),
        );

      const alreadyAssigned = existingRp.some((item) => item.permissionId === permId);
      if (!alreadyAssigned) {
        await db.insert(rolePermissions).values({
          roleId: r.id,
          permissionId: permId,
        });
        console.log(`Assigned permission ${permId} to role ${r.roleCode}`);
      }
    }
  }

  console.log('--- Successfully synced Team Availability Calendar Permissions ---');
}

if (process.argv[1]?.endsWith('sync_availability_permissions.ts')) {
  syncAvailabilityPermissions()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Failed to sync availability permissions:', err);
      process.exit(1);
    });
}
