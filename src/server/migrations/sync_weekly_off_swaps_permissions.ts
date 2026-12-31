import { db } from '../../db/index.js';
import { permissions, roles, rolePermissions } from '../../db/schema.js';
import { eq, and, sql } from 'drizzle-orm';
import { syncGranularPermissions } from '../services/rbacCatalogService.js';

async function syncWeeklyOffSwapsPermissions() {
  console.log('Syncing weekly_off_swaps table and RBAC permissions into PostgreSQL...');

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS weekly_off_swaps (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      batch_id uuid NOT NULL,
      company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      employee_id uuid NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      original_off_date date NOT NULL,
      substitute_off_date date NOT NULL,
      shift_id uuid REFERENCES shifts(id) ON DELETE SET NULL,
      reason_type varchar(40) NOT NULL DEFAULT 'OTHER',
      reason text,
      status varchar(20) NOT NULL DEFAULT 'ACTIVE',
      created_at timestamp with time zone NOT NULL DEFAULT now(),
      updated_at timestamp with time zone NOT NULL DEFAULT now(),
      created_by uuid REFERENCES users(id),
      cancelled_at timestamp with time zone,
      cancelled_by uuid REFERENCES users(id),
      cancel_reason text
    );
    CREATE INDEX IF NOT EXISTS idx_weekly_off_swaps_emp_orig ON weekly_off_swaps(employee_id, original_off_date);
    CREATE INDEX IF NOT EXISTS idx_weekly_off_swaps_emp_sub ON weekly_off_swaps(employee_id, substitute_off_date);
    CREATE INDEX IF NOT EXISTS idx_weekly_off_swaps_batch ON weekly_off_swaps(batch_id);
    CREATE INDEX IF NOT EXISTS idx_weekly_off_swaps_company_status ON weekly_off_swaps(company_id, status);
  `);

  const swapPerms = [
    {
      module: 'attendance',
      permissionCode: 'attendance:attendance-off-swaps:view',
      permissionName: 'Weekly Off Swaps - View',
      description: 'View single and bulk weekly off swap history and conflict previews',
    },
    {
      module: 'attendance',
      permissionCode: 'attendance:attendance-off-swaps:create',
      permissionName: 'Weekly Off Swaps - Create',
      description: 'Apply single or bulk paired weekly off swaps immediately',
    },
    {
      module: 'attendance',
      permissionCode: 'attendance:attendance-off-swaps:edit',
      permissionName: 'Weekly Off Swaps - Edit',
      description: 'Modify or reprocess weekly off swap records',
    },
    {
      module: 'attendance',
      permissionCode: 'attendance:attendance-off-swaps:delete',
      permissionName: 'Weekly Off Swaps - Delete',
      description: 'Cancel and revert weekly off swaps or bulk batches',
    },
  ];

  const insertedPermIds: string[] = [];

  for (const p of swapPerms) {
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

  for (const rCode of ['SUPER_ADMIN', 'SYS_ADMIN']) {
    const [role] = await db.select().from(roles).where(eq(roles.roleCode, rCode));
    if (!role) continue;
    for (const pId of insertedPermIds) {
      const [hasRP] = await db
        .select()
        .from(rolePermissions)
        .where(and(eq(rolePermissions.roleId, role.id), eq(rolePermissions.permissionId, pId)));
      if (!hasRP) {
        await db.insert(rolePermissions).values({ roleId: role.id, permissionId: pId });
      }
    }
  }

  await syncGranularPermissions();
  console.log('Weekly Off Swaps table and permissions synced successfully.');
  process.exit(0);
}

syncWeeklyOffSwapsPermissions().catch((err) => {
  console.error('Failed to sync Weekly Off Swaps permissions:', err);
  process.exit(1);
});
