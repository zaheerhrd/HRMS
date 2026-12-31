import { db } from '../../db/index.js';
import { permissions, roles, rolePermissions } from '../../db/schema.js';
import { eq, and } from 'drizzle-orm';
import { syncGranularPermissions } from '../services/rbacCatalogService.js';

async function syncAccountingPermissions() {
  console.log('🔄 Syncing Financial Accounting & NetSol ERP permissions into PostgreSQL...');

  const accountingPerms = [
    {
      module: 'payroll',
      permissionCode: 'payroll:accounting-integration:view',
      permissionName: 'Financial Accounting & ERP - View',
      description: 'View monthly journal vouchers, Chart of Accounts, and NetSol ERP sync statuses',
    },
    {
      module: 'payroll',
      permissionCode: 'payroll:accounting-integration:create',
      permissionName: 'Financial Accounting & ERP - Create',
      description: 'Create and map GL accounts, generate Journal Vouchers, and push to ERP',
    },
    {
      module: 'payroll',
      permissionCode: 'payroll:accounting-integration:edit',
      permissionName: 'Financial Accounting & ERP - Edit',
      description: 'Update GL mapping configurations, external API credentials, and sync settings',
    },
    {
      module: 'payroll',
      permissionCode: 'payroll:accounting-integration:delete',
      permissionName: 'Financial Accounting & ERP - Delete',
      description: 'Remove GL account mappings and external software sync configurations',
    },
  ];

  const insertedPermIds: string[] = [];

  for (const p of accountingPerms) {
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
  const targetRoles = ['SUPER_ADMIN', 'SYS_ADMIN'];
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

  // Also run catalog sync to ensure complete alignment
  await syncGranularPermissions();

  console.log('✅ Financial Accounting & NetSol ERP permissions synchronized successfully!');
  process.exit(0);
}

syncAccountingPermissions().catch((err) => {
  console.error('❌ Failed to sync accounting permissions:', err);
  process.exit(1);
});
