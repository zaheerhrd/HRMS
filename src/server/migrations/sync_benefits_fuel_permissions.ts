import { db } from '../../db/index.js';
import { permissions, roles, rolePermissions } from '../../db/schema.js';
import { eq, and, sql } from 'drizzle-orm';
import { syncGranularPermissions } from '../services/rbacCatalogService.js';

async function syncBenefitsFuelPermissions() {
  console.log('🔄 Syncing Benefits Fuel Allowance Management permissions into PostgreSQL...');

  const fuelPerms = [
    {
      module: 'benefits',
      permissionCode: 'benefits:benefits-fuel:view',
      permissionName: 'Fuel Allowance Management - View',
      description: 'View employee fuel quotas, monthly notified rates, and attendance proration runs',
    },
    {
      module: 'benefits',
      permissionCode: 'benefits:benefits-fuel:create',
      permissionName: 'Fuel Allowance Management - Create',
      description: 'Allocate vehicle fuel quotas, schedule monthly notified rates, and calculate fuel batches',
    },
    {
      module: 'benefits',
      permissionCode: 'benefits:benefits-fuel:edit',
      permissionName: 'Fuel Allowance Management - Edit',
      description: 'Edit employee quotas, adjust calculation amounts, and modify fuel settings',
    },
    {
      module: 'benefits',
      permissionCode: 'benefits:benefits-fuel:delete',
      permissionName: 'Fuel Allowance Management - Delete',
      description: 'Delete employee quotas, obsolete rates, or recalculated run logs',
    },
  ];

  const insertedPermIds: { code: string; id: string }[] = [];

  for (const p of fuelPerms) {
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
      insertedPermIds.push({ code: p.permissionCode, id: existing.id });
    } else {
      const [inserted] = await db
        .insert(permissions)
        .values(p)
        .returning();
      console.log(`  Created permission: ${p.permissionCode} (${inserted.id})`);
      insertedPermIds.push({ code: p.permissionCode, id: inserted.id });
    }
  }

  // Grant to SUPER_ADMIN and SYS_ADMIN
  const targetRoles = ['SUPER_ADMIN', 'SYS_ADMIN'];
  for (const rCode of targetRoles) {
    const [role] = await db.select().from(roles).where(eq(roles.roleCode, rCode));
    if (role) {
      for (const item of insertedPermIds) {
        const [hasRP] = await db
          .select()
          .from(rolePermissions)
          .where(and(eq(rolePermissions.roleId, role.id), eq(rolePermissions.permissionId, item.id)));

        if (!hasRP) {
          await db.insert(rolePermissions).values({
            roleId: role.id,
            permissionId: item.id,
          });
          console.log(`  Granted ${item.code} to role ${rCode}`);
        } else {
          console.log(`  Role ${rCode} already has ${item.code}`);
        }
      }
    }
  }

  // Propagate to any existing roles that had payroll:fuel-allowance:* (e.g. AM_HR, HR_OFFICER, etc.)
  const actionMap: Record<string, string> = {
    view: 'benefits:benefits-fuel:view',
    create: 'benefits:benefits-fuel:create',
    edit: 'benefits:benefits-fuel:edit',
    delete: 'benefits:benefits-fuel:delete',
  };

  for (const act of ['view', 'create', 'edit', 'delete']) {
    const legacyCode = `payroll:fuel-allowance:${act}`;
    const newCode = actionMap[act];
    const newPermObj = insertedPermIds.find((p) => p.code === newCode);
    if (!newPermObj) continue;

    const [legacyPerm] = await db
      .select()
      .from(permissions)
      .where(eq(permissions.permissionCode, legacyCode));

    if (legacyPerm) {
      const rolesWithLegacy = await db
        .select()
        .from(rolePermissions)
        .where(eq(rolePermissions.permissionId, legacyPerm.id));

      for (const rp of rolesWithLegacy) {
        const [alreadyHas] = await db
          .select()
          .from(rolePermissions)
          .where(and(eq(rolePermissions.roleId, rp.roleId), eq(rolePermissions.permissionId, newPermObj.id)));

        if (!alreadyHas) {
          await db.insert(rolePermissions).values({
            roleId: rp.roleId,
            permissionId: newPermObj.id,
          });
          console.log(`  Auto-migrated ${newCode} to roleId ${rp.roleId} (from legacy ${legacyCode})`);
        }
      }
    }
  }

  // Also run global catalog sync to ensure complete database alignment
  await syncGranularPermissions();

  console.log('✅ Fuel Allowance Management permissions under Benefits synchronized successfully!');
  process.exit(0);
}

syncBenefitsFuelPermissions().catch((err) => {
  console.error('❌ Failed to sync benefits fuel permissions:', err);
  process.exit(1);
});
