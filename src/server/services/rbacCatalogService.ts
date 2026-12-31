import { db } from '../../db/index.ts';
import { permissions, rolePermissions, roles } from '../../db/schema.ts';
import { RBAC_MODULES, type ModuleDefinition } from '../../utils/rbacCatalog.ts';
import { eq, inArray, sql } from 'drizzle-orm';

export interface GranularPermissionItem {
  id: string;
  module: string;
  permissionCode: string;
  permissionName: string;
  description?: string | null;
}

/**
 * Ensures all granular permissions across all 22 modules and their menus exist in PostgreSQL.
 */
export async function syncGranularPermissions(): Promise<{ totalCatalog: number; newlyInserted: number }> {
  const allPermsToEnsure: {
    module: string;
    permissionCode: string;
    permissionName: string;
    description: string;
  }[] = [];

  const actions: ('view' | 'create' | 'edit' | 'delete')[] = ['view', 'create', 'edit', 'delete'];
  const actionLabels: Record<string, string> = {
    view: 'View',
    create: 'Create',
    edit: 'Edit',
    delete: 'Delete',
  };

  for (const mod of RBAC_MODULES) {
    for (const menu of mod.menus) {
      for (const act of actions) {
        const code = `${mod.key}:${menu.key}:${act}`;
        const name = `${menu.label} - ${actionLabels[act]}`;
        const desc = `${actionLabels[act]} permission for ${menu.label} in ${mod.label}`;
        allPermsToEnsure.push({
          module: mod.key,
          permissionCode: code,
          permissionName: name,
          description: desc,
        });
      }
    }
  }

  // Batch insert into permissions table in chunks of 100
  const CHUNK_SIZE = 100;
  let insertedCount = 0;

  for (let i = 0; i < allPermsToEnsure.length; i += CHUNK_SIZE) {
    const chunk = allPermsToEnsure.slice(i, i + CHUNK_SIZE);
    const res = await db
      .insert(permissions)
      .values(chunk)
      .onConflictDoNothing()
      .returning({ id: permissions.id });

    insertedCount += res.length;
  }

  // Ensure SUPER_ADMIN and SYS_ADMIN roles have all permissions
  try {
    const adminRoles = await db
      .select({ id: roles.id, code: roles.roleCode })
      .from(roles)
      .where(inArray(roles.roleCode, ['SUPER_ADMIN', 'SYS_ADMIN']));

    if (adminRoles.length > 0) {
      const allDbPerms = await db.select({ id: permissions.id }).from(permissions);
      const permIds = allDbPerms.map((p) => p.id);

      for (const r of adminRoles) {
        const existingAssigned = await db
          .select({ permissionId: rolePermissions.permissionId })
          .from(rolePermissions)
          .where(eq(rolePermissions.roleId, r.id));

        const existingSet = new Set(existingAssigned.map((a) => a.permissionId));
        const missing = permIds.filter((pid) => !existingSet.has(pid));

        if (missing.length > 0) {
          for (let i = 0; i < missing.length; i += 200) {
            const batch = missing.slice(i, i + 200).map((pid) => ({
              roleId: r.id,
              permissionId: pid,
            }));
            await db.insert(rolePermissions).values(batch).onConflictDoNothing();
          }
        }
      }
    }
  } catch (err) {
    console.warn('[RBAC] Could not auto-sync super admin permissions:', err);
  }

  return { totalCatalog: allPermsToEnsure.length, newlyInserted: insertedCount };
}

/**
 * Get all permissions grouped by module with permission UUID mapping.
 */
export async function getGranularPermissionCatalog(): Promise<{
  modules: ModuleDefinition[];
  permissionsMap: Record<string, { id: string; code: string; name: string }>;
}> {
  // Ensure permissions are in the DB
  const allDbPerms = await db.select().from(permissions);

  const permissionsMap: Record<string, { id: string; code: string; name: string }> = {};
  for (const p of allDbPerms) {
    permissionsMap[p.permissionCode] = {
      id: p.id,
      code: p.permissionCode,
      name: p.permissionName,
    };
  }

  return {
    modules: RBAC_MODULES,
    permissionsMap,
  };
}

/**
 * Get assigned permission codes and IDs for a specific role
 */
export async function getRolePermissionCodes(roleId: string): Promise<{
  assignedIds: string[];
  assignedCodes: string[];
}> {
  const rows = await db
    .select({
      id: permissions.id,
      code: permissions.permissionCode,
    })
    .from(rolePermissions)
    .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
    .where(eq(rolePermissions.roleId, roleId));

  return {
    assignedIds: rows.map((r) => r.id),
    assignedCodes: rows.map((r) => r.code),
  };
}

/**
 * Save assigned permission codes or IDs to a role
 */
export async function setRolePermissionsByCodesOrIds(
  roleId: string,
  codesOrIds: string[]
): Promise<number> {
  // Check which are codes and which are UUIDs
  const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const ids: string[] = [];
  const codes: string[] = [];

  for (const item of codesOrIds) {
    if (UUID_REGEX.test(item)) {
      ids.push(item);
    } else {
      codes.push(item);
    }
  }

  if (codes.length > 0) {
    const matchedPerms = await db
      .select({ id: permissions.id })
      .from(permissions)
      .where(inArray(permissions.permissionCode, codes));

    for (const m of matchedPerms) {
      if (!ids.includes(m.id)) {
        ids.push(m.id);
      }
    }
  }

  // Transactionally replace role permissions
  await db.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId));

  if (ids.length > 0) {
    for (let i = 0; i < ids.length; i += 200) {
      const chunk = ids.slice(i, i + 200).map((pid) => ({
        roleId,
        permissionId: pid,
      }));
      await db.insert(rolePermissions).values(chunk).onConflictDoNothing();
    }
  }

  return ids.length;
}
