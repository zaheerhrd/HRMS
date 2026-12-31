import { db } from '../../db/index.js';
import { permissions, roles, rolePermissions } from '../../db/schema.js';
import { eq, and } from 'drizzle-orm';

export async function syncSeparationPermissions() {
  console.log('🔄 Syncing Separation Management permissions into PostgreSQL...');

  const menus = [
    { key: 'separation-dashboard', label: 'Separation Dashboard' },
    { key: 'separation-resignations', label: 'Resignation Requests' },
    { key: 'separation-cases', label: 'All Separation Cases' },
    { key: 'separation-notice-period', label: 'Notice Period Tracker' },
    { key: 'separation-early-release', label: 'Early Release Requests' },
    { key: 'separation-in-lieu', label: 'Salary in Lieu of Notice' },
    { key: 'separation-terminations', label: 'Terminations' },
    { key: 'separation-dismissals', label: 'Dismissals & Disciplinary' },
    { key: 'separation-retirements', label: 'Retirements' },
    { key: 'separation-contract-expiry', label: 'Contract Expiry' },
    { key: 'separation-position-abolition', label: 'Position Abolition' },
    { key: 'separation-exit-interviews', label: 'Exit Interviews' },
    { key: 'separation-clearance', label: 'Clearance Workflow' },
    { key: 'separation-asset-recovery', label: 'Asset Recovery' },
    { key: 'separation-settlements', label: 'Final Settlement (FnF)' },
    { key: 'separation-settlement-payments', label: 'Settlement Payments' },
    { key: 'separation-certificates', label: 'Experience Letters & Certificates' },
    { key: 'separation-history', label: 'Exit History & Records' },
    { key: 'separation-reports', label: 'Separation Reports' },
    { key: 'separation-settings', label: 'Separation Settings' },
  ];

  const actions: ('view' | 'create' | 'edit' | 'delete')[] = ['view', 'create', 'edit', 'delete'];
  const actionLabels: Record<string, string> = {
    view: 'View',
    create: 'Create',
    edit: 'Edit',
    delete: 'Delete',
  };

  const separationPerms: {
    module: string;
    permissionCode: string;
    permissionName: string;
    description: string;
  }[] = [];

  for (const m of menus) {
    for (const act of actions) {
      separationPerms.push({
        module: 'separation',
        permissionCode: `separation:${m.key}:${act}`,
        permissionName: `${m.label} - ${actionLabels[act]}`,
        description: `${actionLabels[act]} access for ${m.label} in Separation & Exit Management`,
      });
    }
  }

  const permIds: string[] = [];

  for (const p of separationPerms) {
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
      permIds.push(existing.id);
    } else {
      const [inserted] = await db
        .insert(permissions)
        .values(p)
        .returning();
      permIds.push(inserted.id);
      console.log(`  Created permission: ${p.permissionCode}`);
    }
  }

  // Grant these permissions to administrative and HR roles
  const targetRoles = ['SUPER_ADMIN', 'SYS_ADMIN', 'HR_MANAGER', 'AM_HR', 'HR_ADMIN'];
  for (const rCode of targetRoles) {
    const [role] = await db.select().from(roles).where(eq(roles.roleCode, rCode));
    if (role) {
      let grantedCount = 0;
      for (const pId of permIds) {
        const [hasRP] = await db
          .select()
          .from(rolePermissions)
          .where(and(eq(rolePermissions.roleId, role.id), eq(rolePermissions.permissionId, pId)));

        if (!hasRP) {
          await db.insert(rolePermissions).values({
            roleId: role.id,
            permissionId: pId,
          });
          grantedCount++;
        }
      }
      console.log(`  Role ${rCode}: granted ${grantedCount} new separation permissions (out of ${permIds.length}).`);
    }
  }

  console.log('✅ Separation permissions synchronized successfully!');
}

if (process.argv[1]?.includes('sync_separation_permissions')) {
  syncSeparationPermissions()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('❌ Failed to sync separation permissions:', err);
      process.exit(1);
    });
}
