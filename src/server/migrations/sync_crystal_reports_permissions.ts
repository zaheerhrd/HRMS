import { db } from '../../db/index.js';
import { permissions, roles, rolePermissions } from '../../db/schema.js';
import { eq, and, or } from 'drizzle-orm';

export async function syncCrystalReportsPermissions() {
  console.log('🔄 Syncing Crystal Reports permissions into PostgreSQL...');

  const menus = [
    { key: 'reports-center', label: 'Report Center', module: 'reports' },
    { key: 'reports-crystal-daily', label: 'Crystal Daily Attendance Report', module: 'reports' },
    { key: 'reports-crystal-monthly', label: 'Crystal Monthly Muster Roll Report', module: 'reports' },
    { key: 'reports-crystal-dossier', label: 'Crystal Employee Dossier Form', module: 'reports' },
    { key: 'reports-crystal-roles', label: 'Crystal Roles & Permissions Audit Matrix', module: 'reports' },
    { key: 'reports-crystal-loans', label: 'Staff Loan & Advance Recovery Ledger', module: 'reports' },
    { key: 'reports-crystal-employee-loan-ledger', label: 'Employee Loan Ledger (HR-LON-03)', module: 'reports' },
    { key: 'reports-crystal-salary-advance-register', label: 'Salary Advance Register (HR-LON-04)', module: 'reports' },
    { key: 'reports-crystal-salary-advance-recovery', label: 'Salary Advance Recovery Report (HR-LON-05)', module: 'reports' },
    { key: 'reports-crystal-loan-settlement', label: 'Loan Settlement Report (HR-LON-06)', module: 'reports' },
    { key: 'reports-crystal-loan-adjustment', label: 'Loan Adjustment Report (HR-LON-07)', module: 'reports' },
    { key: 'reports-crystal-skipped-instalment', label: 'Skipped Instalment Report (HR-LON-08)', module: 'reports' },
    { key: 'reports-crystal-loan-closure-register', label: 'Loan Closure Register (HR-LON-09)', module: 'reports' },
    { key: 'reports-crystal-fuel-allocation', label: 'Fuel Allocation Report (HR-FAR-02)', module: 'reports' },
    { key: 'attendance-crystal-daily', label: 'Crystal Daily Attendance Ledger', module: 'attendance' },
    { key: 'attendance-crystal-monthly', label: 'Crystal Monthly Muster Roll Ledger', module: 'attendance' },
    { key: 'org-crystal-roles', label: 'Crystal Roles & Permissions Audit Ledger', module: 'org' },
    { key: 'loans-crystal-recovery', label: 'Staff Loan Recovery Ledger', module: 'loans' },
  ];

  const actions: ('view' | 'create' | 'edit' | 'delete')[] = ['view', 'create', 'edit', 'delete'];
  const actionLabels: Record<string, string> = {
    view: 'View',
    create: 'Create',
    edit: 'Edit',
    delete: 'Delete',
  };

  const permsToInsert: {
    module: string;
    permissionCode: string;
    permissionName: string;
    description: string;
  }[] = [];

  for (const m of menus) {
    for (const act of actions) {
      permsToInsert.push({
        module: m.module,
        permissionCode: `${m.module}:${m.key}:${act}`,
        permissionName: `${actionLabels[act]} ${m.label}`,
        description: `Allows user to ${act} the ${m.label} screen.`,
      });
    }
  }

  // 1. Insert permissions if they don't already exist
  for (const p of permsToInsert) {
    const existing = await db
      .select({ id: permissions.id })
      .from(permissions)
      .where(eq(permissions.permissionCode, p.permissionCode))
      .limit(1);

    if (existing.length === 0) {
      await db.insert(permissions).values(p);
      console.log(`  + Created permission: ${p.permissionCode}`);
    }
  }

  // 2. Fetch admin roles
  const adminRoles = await db
    .select({ id: roles.id, roleCode: roles.roleCode })
    .from(roles)
    .where(or(eq(roles.roleCode, 'SUPER_ADMIN'), eq(roles.roleCode, 'SYS_ADMIN')));

  if (adminRoles.length === 0) {
    console.log('⚠️ No administrative roles found to assign permissions.');
    return;
  }

  // 3. Grant all permissions to administrative roles
  for (const p of permsToInsert) {
    const [perm] = await db
      .select({ id: permissions.id })
      .from(permissions)
      .where(eq(permissions.permissionCode, p.permissionCode))
      .limit(1);

    if (!perm) continue;

    for (const r of adminRoles) {
      const existingLink = await db
        .select({ id: rolePermissions.id })
        .from(rolePermissions)
        .where(
          and(
            eq(rolePermissions.roleId, r.id),
            eq(rolePermissions.permissionId, perm.id)
          )
        )
        .limit(1);

      if (existingLink.length === 0) {
        await db.insert(rolePermissions).values({
          roleId: r.id,
          permissionId: perm.id,
        });
        console.log(`  ✓ Granted ${p.permissionCode} -> ${r.roleCode}`);
      }
    }
  }

  console.log('✅ Crystal Reports permissions successfully synchronized in database.');
}

// Self-invoking when executed directly
if (process.argv[1]?.includes('sync_crystal_reports_permissions')) {
  syncCrystalReportsPermissions()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('❌ Error syncing Crystal Reports permissions:', err);
      process.exit(1);
    });
}
