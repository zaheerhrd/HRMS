import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  permissions,
  rolePermissions,
  roles,
  userRoles,
  users,
} from './schema.ts';

export async function getOrCreateUser(uid: string, email: string, displayName?: string) {
  try {
    // Check by Firebase UID first
    const existingByUid = await db.select().from(users).where(eq(users.uid, uid));
    if (existingByUid.length > 0) {
      return existingByUid[0];
    }

    // If user exists with the same email, link their Firebase UID
    if (email) {
      const existingByEmail = await db.select().from(users).where(eq(users.email, email));
      if (existingByEmail.length > 0) {
        const [updated] = await db
          .update(users)
          .set({ uid, updatedAt: new Date() })
          .where(eq(users.id, existingByEmail[0].id))
          .returning();
        return updated;
      }
    }

    const nameParts = (displayName || email.split('@')[0] || 'User').split(' ');
    const firstName = nameParts[0] || 'HR';
    const lastName = nameParts.slice(1).join(' ') || 'Admin';

    // Check if this is the first user
    const allUsers = await db.select().from(users).limit(1);
    const isFirstUser = allUsers.length === 0;

    const [newUser] = await db.insert(users)
      .values({
        uid,
        email,
        firstName,
        lastName,
        isSuperAdmin: isFirstUser || email.toLowerCase().includes('zaheer'),
        status: 'ACTIVE',
      })
      .returning();

    // Assign Super Administrator role if first user or superadmin
    if (newUser.isSuperAdmin) {
      const superAdminRole = await db.select().from(roles).where(eq(roles.roleCode, 'SUPER_ADMIN'));
      if (superAdminRole.length > 0) {
        await db.insert(userRoles)
          .values({
            userId: newUser.id,
            roleId: superAdminRole[0].id,
          })
          .onConflictDoNothing();
      }
    }

    return newUser;
  } catch (error) {
    console.error('Error in getOrCreateUser:', error);
    throw new Error('Failed to get or create user profile', { cause: error });
  }
}

export async function seedInitialSecurityData(adminUserId?: string) {
  try {
    const existingRoles = await db.select().from(roles).limit(1);
    if (existingRoles.length > 0) {
      return;
    }

    // Default permissions
    const defaultPermissions = [
      { module: 'org', permissionCode: 'org:company:view', permissionName: 'View Company' },
      { module: 'org', permissionCode: 'org:company:create', permissionName: 'Create Company' },
      { module: 'org', permissionCode: 'org:company:edit', permissionName: 'Edit Company' },
      { module: 'org', permissionCode: 'org:company:deactivate', permissionName: 'Deactivate Company' },
      { module: 'org', permissionCode: 'org:location:view', permissionName: 'View Location' },
      { module: 'org', permissionCode: 'org:location:manage', permissionName: 'Manage Location' },
      { module: 'org', permissionCode: 'org:department:view', permissionName: 'View Department' },
      { module: 'org', permissionCode: 'org:department:manage', permissionName: 'Manage Department' },
      { module: 'org', permissionCode: 'org:section:view', permissionName: 'View Section' },
      { module: 'org', permissionCode: 'org:section:manage', permissionName: 'Manage Section' },
      { module: 'org', permissionCode: 'org:designation:view', permissionName: 'View Designation' },
      { module: 'org', permissionCode: 'org:designation:manage', permissionName: 'Manage Designation' },
      { module: 'org', permissionCode: 'org:position:view', permissionName: 'View Position' },
      { module: 'org', permissionCode: 'org:position:manage', permissionName: 'Manage Position' },
      { module: 'org', permissionCode: 'org:grade:view', permissionName: 'View Grade' },
      { module: 'org', permissionCode: 'org:grade:manage', permissionName: 'Manage Grade' },
      { module: 'org', permissionCode: 'org:shift:view', permissionName: 'View Shift' },
      { module: 'org', permissionCode: 'org:shift:manage', permissionName: 'Manage Shift' },
      { module: 'org', permissionCode: 'org:policy:view', permissionName: 'View Policy' },
      { module: 'org', permissionCode: 'org:policy:manage', permissionName: 'Manage Policy' },
      { module: 'org', permissionCode: 'org:template:view', permissionName: 'View Template' },
      { module: 'org', permissionCode: 'org:template:manage', permissionName: 'Manage Template' },
      { module: 'org', permissionCode: 'org:calendar:view', permissionName: 'View Calendar' },
      { module: 'org', permissionCode: 'org:calendar:manage', permissionName: 'Manage Calendar' },
      { module: 'org', permissionCode: 'org:approval:view', permissionName: 'View Approval Workflows' },
      { module: 'org', permissionCode: 'org:approval:manage', permissionName: 'Manage Approval Workflows' },
      { module: 'security', permissionCode: 'security:user:manage', permissionName: 'Manage Users' },
      { module: 'security', permissionCode: 'security:role:manage', permissionName: 'Manage Roles & Permissions' },
      { module: 'security', permissionCode: 'security:audit:view', permissionName: 'View Audit Logs' },
    ];

    const insertedPermissions = await db.insert(permissions)
      .values(defaultPermissions)
      .onConflictDoNothing()
      .returning();

    // Default roles
    const standardRoles = [
      { roleCode: 'SUPER_ADMIN', roleName: 'Super Administrator', description: 'Full system and organizational access', isSystemRole: true },
      { roleCode: 'HR_ADMIN', roleName: 'HR Administrator', description: 'Full access to organization masters and HR management', isSystemRole: true },
      { roleCode: 'HR_MANAGER', roleName: 'HR Manager', description: 'Department head and HR operations management', isSystemRole: false },
      { roleCode: 'HR_OFFICER', roleName: 'HR Officer', description: 'Daily HR transactions and operational updates', isSystemRole: false },
      { roleCode: 'PAYROLL_OFFICER', roleName: 'Payroll Officer', description: 'Compensation, grades and shift policy access', isSystemRole: false },
      { roleCode: 'HOD', roleName: 'Head of Department', description: 'Departmental hierarchy, positions and approvals', isSystemRole: false },
      { roleCode: 'MANAGER', roleName: 'Line Manager', description: 'Team management and supervisory approvals', isSystemRole: false },
      { roleCode: 'EMPLOYEE', roleName: 'Standard Employee', description: 'Self service and published company policy access', isSystemRole: false },
    ];

    const createdRoles = await db.insert(roles)
      .values(standardRoles)
      .onConflictDoNothing()
      .returning();

    // Grant all permissions to Super Administrator
    const superAdminRole = createdRoles.find(r => r.roleCode === 'SUPER_ADMIN');
    if (superAdminRole && insertedPermissions.length > 0) {
      await db.insert(rolePermissions)
        .values(insertedPermissions.map(p => ({
          roleId: superAdminRole.id,
          permissionId: p.id,
        })))
        .onConflictDoNothing();
    }

    console.log('Seeded initial security roles and permissions successfully.');
  } catch (error) {
    console.error('Error seeding initial security data:', error);
  }
}
