import 'dotenv/config';
import { db } from '../../db/index.ts';
import { sql } from 'drizzle-orm';
import { permissions, roles, rolePermissions } from '../../db/schema.ts';

async function syncCustomReportPermissions() {
  console.log('🔄 Syncing Custom Report Builder permissions in PostgreSQL...');

  const permsToSync = [
    {
      code: 'analytics:custom-reports:view',
      name: 'View Custom Reports and Builder',
      module: 'analytics',
      action: 'view',
      category: 'Analytics',
      description: 'Access the custom report builder interface and run report previews.',
    },
    {
      code: 'analytics:custom-reports:create',
      name: 'Create and Save Custom Reports',
      module: 'analytics',
      action: 'create',
      category: 'Analytics',
      description: 'Create and save reusable custom report templates.',
    },
    {
      code: 'analytics:custom-reports:edit',
      name: 'Edit Custom Reports',
      module: 'analytics',
      action: 'edit',
      category: 'Analytics',
      description: 'Modify and update existing saved custom report templates.',
    },
    {
      code: 'analytics:custom-reports:delete',
      name: 'Delete Custom Reports',
      module: 'analytics',
      action: 'delete',
      category: 'Analytics',
      description: 'Delete owned custom report templates.',
    },
    {
      code: 'analytics:custom-reports:export',
      name: 'Export Custom Reports',
      module: 'analytics',
      action: 'export',
      category: 'Analytics',
      description: 'Export custom reports to Excel (.xlsx), PDF, and CSV formats.',
    },
    {
      code: 'analytics:custom-reports:share',
      name: 'Share Custom Reports',
      module: 'analytics',
      action: 'share',
      category: 'Analytics',
      description: 'Share custom report templates with other users and authorized roles.',
    },
    {
      code: 'analytics:schedules:manage',
      name: 'Manage Scheduled Reports',
      module: 'analytics',
      action: 'manage',
      category: 'Analytics',
      description: 'Configure and trigger automated recurring report delivery.',
    },
  ];

  const insertedPermIds: string[] = [];

  for (const p of permsToSync) {
    const existing = await db.execute(
      sql`SELECT id FROM permissions WHERE permission_code = ${p.code} LIMIT 1;`
    );

    if (existing.rows.length === 0) {
      const [inserted] = await db
        .insert(permissions)
        .values({
          permissionCode: p.code,
          permissionName: p.name,
          module: p.module,
          action: p.action,
          category: p.category,
          description: p.description,
          isSystem: true,
        })
        .returning();
      console.log(`  + Created permission: ${p.code}`);
      insertedPermIds.push(inserted.id);
    } else {
      insertedPermIds.push(existing.rows[0].id as string);
    }
  }

  // Assign to administrative roles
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

  const dbRoles = await db.execute(sql`
    SELECT id, role_code FROM roles WHERE role_code IN (${sql.join(
      targetRoles.map((r) => sql`${r}`),
      sql`, `
    )});
  `);

  console.log(`Found ${dbRoles.rows.length} target roles for assignment.`);

  for (const roleRow of dbRoles.rows) {
    const roleId = roleRow.id as string;
    const roleCode = roleRow.role_code as string;

    for (const permId of insertedPermIds) {
      const existingRp = await db.execute(sql`
        SELECT 1 FROM role_permissions WHERE role_id = ${roleId} AND permission_id = ${permId} LIMIT 1;
      `);

      if (existingRp.rows.length === 0) {
        await db.execute(sql`
          INSERT INTO role_permissions (role_id, permission_id)
          VALUES (${roleId}, ${permId});
        `);
      }
    }
    console.log(`  + Synced permissions for role: ${roleCode}`);
  }

  console.log('✅ Custom Report Builder permissions synced successfully.');
  process.exit(0);
}

syncCustomReportPermissions().catch((err) => {
  console.error('Permission sync failed:', err);
  process.exit(1);
});
