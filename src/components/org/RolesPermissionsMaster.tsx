import React, { useState, useEffect, useMemo } from 'react';
import { Role, User } from '../../types/hrms.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { DataTable, Column } from '../common/DataTable.tsx';
import { Modal } from '../common/Modal.tsx';
import { RBAC_MODULES, ModuleDefinition, MenuItemDefinition } from '../../utils/rbacCatalog.ts';
import { RbacIcon } from './RbacIcon.tsx';
import { formatRoleLabel, formatStatusLabel } from '../../utils/uiLabels.ts';
import { CrystalRolesPermissionsAuditView } from '../reports/CrystalRolesPermissionsAuditView.tsx';
import {
  Shield,
  Lock,
  Users as UsersIcon,
  Search,
  Save,
  RotateCcw,
  Plus,
  CheckCircle2,
  Check,
  ChevronRight,
  Info,
  Layers,
  Sparkles,
  Printer,
  FileCheck,
} from 'lucide-react';

type ActionType = 'view' | 'create' | 'edit' | 'delete';

export const RolesPermissionsMaster: React.FC = () => {
  const { authFetch, refreshUser } = useAuth();

  const [roles, setRoles] = useState<Role[]>([]);
  const [usersList, setUsersList] = useState<User[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<string>('');
  const [activeModuleKey, setActiveModuleKey] = useState<string>('attendance');

  // Set of assigned permission codes for the currently selected role
  // e.g. "attendance:attendance-punches:view", "attendance:attendance-punches:edit"
  const [assignedCodes, setAssignedCodes] = useState<Set<string>>(new Set());
  const [initialCodes, setInitialCodes] = useState<Set<string>>(new Set());

  const [activeTab, setActiveTab] = useState<'matrix' | 'roles' | 'users' | 'audit'>('matrix');
  const [loading, setLoading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [dependencyNotice, setDependencyNotice] = useState<string | null>(null);

  // Role creation modal state
  const [isRoleModalOpen, setIsRoleModalOpen] = useState<boolean>(false);
  const [newRoleData, setNewRoleData] = useState({
    roleCode: '',
    roleName: '',
    description: '',
  });
  const [formError, setFormError] = useState<string>('');

  // 1. Initial Load: Fetch Roles and Users
  const fetchRolesAndUsers = async () => {
    try {
      setLoading(true);
      const [rRes, uRes] = await Promise.all([
        authFetch('/api/roles'),
        authFetch('/api/users'),
      ]);

      if (rRes.ok) {
        const fetchedRoles: Role[] = await rRes.json();
        setRoles(fetchedRoles);
        if (fetchedRoles.length > 0 && !selectedRoleId) {
          // Default to HR_OFFICER or the first non-superadmin role, or the first role
          const defaultRole =
            fetchedRoles.find((r) => r.roleCode === 'HR_OFFICER') ||
            fetchedRoles.find((r) => r.roleCode === 'BIOMETRIC_OPERATOR') ||
            fetchedRoles[0];
          setSelectedRoleId(defaultRole.id);
        }
      }
      if (uRes.ok) setUsersList(await uRes.json());
    } catch (err) {
      console.error('Failed to load initial RBAC data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRolesAndUsers();
  }, []);

  // 2. Fetch Assigned Permissions whenever selectedRoleId changes
  const fetchRolePermissions = async (roleId: string) => {
    if (!roleId) return;
    try {
      setLoading(true);
      const res = await authFetch(`/api/roles/${roleId}/permissions`);
      if (res.ok) {
        const list: { permissionCode: string }[] = await res.json();
        const codeSet = new Set(list.map((p) => p.permissionCode));
        setAssignedCodes(codeSet);
        setInitialCodes(new Set(codeSet));
      }
    } catch (err) {
      console.error('Failed to fetch role permissions:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedRoleId) {
      fetchRolePermissions(selectedRoleId);
    }
  }, [selectedRoleId]);

  const selectedRole = useMemo(() => {
    return roles.find((r) => r.id === selectedRoleId) || null;
  }, [roles, selectedRoleId]);

  const isDirty = useMemo(() => {
    if (assignedCodes.size !== initialCodes.size) return true;
    for (const code of assignedCodes) {
      if (!initialCodes.has(code)) return true;
    }
    return false;
  }, [assignedCodes, initialCodes]);

  const activeModule = useMemo(() => {
    return RBAC_MODULES.find((m) => m.key === activeModuleKey) || RBAC_MODULES[0];
  }, [activeModuleKey]);

  // Quick helper to check if a specific action is granted for a menu
  const hasAction = (moduleKey: string, menuKey: string, action: ActionType): boolean => {
    return assignedCodes.has(`${moduleKey}:${menuKey}:${action}`);
  };

  // Cascading Linking Logic:
  // User instruction: "also link all the permission, like if any one is assgined the right of deletion, the permissiion of view and edit should also be ticked."
  const togglePermission = (moduleKey: string, menuKey: string, action: ActionType) => {
    const next = new Set(assignedCodes);
    const viewCode = `${moduleKey}:${menuKey}:view`;
    const createCode = `${moduleKey}:${menuKey}:create`;
    const editCode = `${moduleKey}:${menuKey}:edit`;
    const deleteCode = `${moduleKey}:${menuKey}:delete`;

    const targetCode = `${moduleKey}:${menuKey}:${action}`;
    const currentlyChecked = next.has(targetCode);

    if (currentlyChecked) {
      // Unchecking
      if (action === 'view') {
        // Without view, create, edit, and delete are impossible
        next.delete(viewCode);
        next.delete(createCode);
        next.delete(editCode);
        next.delete(deleteCode);
        setDependencyNotice('Unticked Create, Edit, and Delete because View was removed.');
      } else if (action === 'create') {
        next.delete(createCode);
        setDependencyNotice(null);
      } else if (action === 'edit') {
        // Without edit, delete cannot be performed
        next.delete(editCode);
        next.delete(deleteCode);
        setDependencyNotice('Unticked Delete because Edit was removed.');
      } else if (action === 'delete') {
        next.delete(deleteCode);
        setDependencyNotice(null);
      }
    } else {
      // Checking
      if (action === 'delete') {
        // Ticking delete automatically ticks edit, create, and view!
        next.add(deleteCode);
        next.add(editCode);
        next.add(createCode);
        next.add(viewCode);
        setDependencyNotice('Linked Permissions: Automatically ticked View, Create & Edit for this screen.');
      } else if (action === 'edit') {
        // Ticking edit automatically ticks create and view!
        next.add(editCode);
        next.add(createCode);
        next.add(viewCode);
        setDependencyNotice('Linked Permissions: Automatically ticked View & Create for this screen.');
      } else if (action === 'create') {
        // Ticking create automatically ticks view!
        next.add(createCode);
        next.add(viewCode);
        setDependencyNotice('Linked Permissions: Automatically ticked View for this screen.');
      } else if (action === 'view') {
        next.add(viewCode);
        setDependencyNotice(null);
      }
    }

    setAssignedCodes(next);
  };

  // Toggle all 4 actions for a specific menu row
  const toggleRowAll = (moduleKey: string, menuKey: string) => {
    const next = new Set(assignedCodes);
    const viewCode = `${moduleKey}:${menuKey}:view`;
    const createCode = `${moduleKey}:${menuKey}:create`;
    const editCode = `${moduleKey}:${menuKey}:edit`;
    const deleteCode = `${moduleKey}:${menuKey}:delete`;

    const allChecked =
      next.has(viewCode) && next.has(createCode) && next.has(editCode) && next.has(deleteCode);

    if (allChecked) {
      next.delete(viewCode);
      next.delete(createCode);
      next.delete(editCode);
      next.delete(deleteCode);
      setDependencyNotice('Revoked all permissions for this screen.');
    } else {
      next.add(viewCode);
      next.add(createCode);
      next.add(editCode);
      next.add(deleteCode);
      setDependencyNotice('Granted full rights (View, Create, Edit, Delete) for this screen.');
    }
    setAssignedCodes(next);
  };

  // Bulk Column Toggle for the active module
  const toggleModuleColumn = (action: ActionType) => {
    const next = new Set(assignedCodes);
    const menus = activeModule.menus;

    // Check if all currently have this action
    const allHaveAction = menus.every((m) => next.has(`${activeModule.key}:${m.key}:${action}`));

    menus.forEach((m) => {
      const viewCode = `${activeModule.key}:${m.key}:view`;
      const createCode = `${activeModule.key}:${m.key}:create`;
      const editCode = `${activeModule.key}:${m.key}:edit`;
      const deleteCode = `${activeModule.key}:${m.key}:delete`;

      if (allHaveAction) {
        // Uncheck this column across the module
        if (action === 'view') {
          next.delete(viewCode);
          next.delete(createCode);
          next.delete(editCode);
          next.delete(deleteCode);
        } else if (action === 'create') {
          next.delete(createCode);
        } else if (action === 'edit') {
          next.delete(editCode);
          next.delete(deleteCode);
        } else if (action === 'delete') {
          next.delete(deleteCode);
        }
      } else {
        // Check this column across the module (with cascading links!)
        if (action === 'delete') {
          next.add(deleteCode);
          next.add(editCode);
          next.add(createCode);
          next.add(viewCode);
        } else if (action === 'edit') {
          next.add(editCode);
          next.add(createCode);
          next.add(viewCode);
        } else if (action === 'create') {
          next.add(createCode);
          next.add(viewCode);
        } else if (action === 'view') {
          next.add(viewCode);
        }
      }
    });

    setAssignedCodes(next);
    setDependencyNotice(
      allHaveAction
        ? `Cleared ${formatStatusLabel(action)} across ${activeModule.label}.`
        : `Applied ${formatStatusLabel(action)} across all menus in ${activeModule.label}.`
    );
  };

  // Module-wide Quick Actions
  const handleGrantFullModule = () => {
    const next = new Set(assignedCodes);
    activeModule.menus.forEach((m) => {
      next.add(`${activeModule.key}:${m.key}:view`);
      next.add(`${activeModule.key}:${m.key}:create`);
      next.add(`${activeModule.key}:${m.key}:edit`);
      next.add(`${activeModule.key}:${m.key}:delete`);
    });
    setAssignedCodes(next);
    setDependencyNotice(`Granted full access to all screens in ${activeModule.label}.`);
  };

  const handleGrantViewOnlyModule = () => {
    const next = new Set(assignedCodes);
    activeModule.menus.forEach((m) => {
      next.add(`${activeModule.key}:${m.key}:view`);
      next.delete(`${activeModule.key}:${m.key}:create`);
      next.delete(`${activeModule.key}:${m.key}:edit`);
      next.delete(`${activeModule.key}:${m.key}:delete`);
    });
    setAssignedCodes(next);
    setDependencyNotice(`Set ${activeModule.label} to View-Only access.`);
  };

  // Exact set of 4-action permission codes defined in the RBAC Matrix catalog
  const { catalogCodesByModule, allCatalogCodes } = useMemo(() => {
    const byMod = new Map<string, Set<string>>();
    const all = new Set<string>();
    const actions: ActionType[] = ['view', 'create', 'edit', 'delete'];
    for (const mod of RBAC_MODULES) {
      const modSet = new Set<string>();
      for (const m of mod.menus) {
        for (const a of actions) {
          const code = `${mod.key}:${m.key}:${a}`;
          modSet.add(code);
          all.add(code);
        }
      }
      byMod.set(mod.key, modSet);
    }
    return { catalogCodesByModule: byMod, allCatalogCodes: all };
  }, []);

  // Extra / legacy permission codes assigned to this role that do not appear as a checkbox in the Matrix
  const getModuleLegacyCodes = (moduleKey: string): string[] => {
    const modCatalog = catalogCodesByModule.get(moduleKey) || new Set<string>();
    const prefixColon = `${moduleKey}:`;
    const prefixDot = `${moduleKey}.`;
    const extras: string[] = [];
    for (const code of assignedCodes) {
      if ((code.startsWith(prefixColon) || code.startsWith(prefixDot)) && !modCatalog.has(code)) {
        extras.push(code);
      }
    }
    return extras.sort();
  };

  const allExtraRoleCodes = useMemo(() => {
    const extras: string[] = [];
    for (const code of assignedCodes) {
      if (!allCatalogCodes.has(code)) {
        extras.push(code);
      }
    }
    return extras.sort();
  }, [assignedCodes, allCatalogCodes]);

  const activeModuleLegacyCodes = useMemo(() => {
    return getModuleLegacyCodes(activeModule.key);
  }, [assignedCodes, activeModule.key, catalogCodesByModule]);

  const handleRevokeModule = () => {
    const next = new Set(assignedCodes);
    const prefixColon = `${activeModule.key}:`;
    const prefixDot = `${activeModule.key}.`;
    let removedLegacy = 0;

    activeModule.menus.forEach((m) => {
      next.delete(`${activeModule.key}:${m.key}:view`);
      next.delete(`${activeModule.key}:${m.key}:create`);
      next.delete(`${activeModule.key}:${m.key}:edit`);
      next.delete(`${activeModule.key}:${m.key}:delete`);
    });

    // Also revoke any hidden/legacy permission codes belonging to this module so counts drop cleanly to 0
    for (const code of Array.from(next)) {
      if (code.startsWith(prefixColon) || code.startsWith(prefixDot)) {
        next.delete(code);
        removedLegacy++;
      }
    }

    setAssignedCodes(next);
    setDependencyNotice(
      removedLegacy > 0
        ? `Revoked all permissions for ${activeModule.label} (including ${removedLegacy} legacy/extra code(s)). Click Save Permissions to apply.`
        : `Revoked all permissions for ${activeModule.label}. Click Save Permissions to apply.`
    );
  };

  const handleRevokeAllRole = () => {
    setAssignedCodes(new Set());
    setDependencyNotice(
      `Cleared all permissions for ${selectedRole?.roleName || 'this role'} (including any legacy/hidden codes). Click Save Permissions to apply.`
    );
  };

  const handleRemoveAllLegacyCodes = () => {
    const next = new Set<string>();
    for (const code of assignedCodes) {
      if (allCatalogCodes.has(code)) {
        next.add(code);
      }
    }
    const removed = assignedCodes.size - next.size;
    setAssignedCodes(next);
    setDependencyNotice(
      `Removed ${removed} legacy/hidden permission code(s). Click Save Permissions to apply.`
    );
  };

  // Count active matrix permissions (checkboxes) vs hidden legacy codes per module
  const countModuleGranted = (moduleKey: string): { matrixCount: number; legacyCount: number } => {
    const modCatalog = catalogCodesByModule.get(moduleKey) || new Set<string>();
    const prefixColon = `${moduleKey}:`;
    const prefixDot = `${moduleKey}.`;
    let matrixCount = 0;
    let legacyCount = 0;
    for (const code of assignedCodes) {
      if (modCatalog.has(code)) {
        matrixCount++;
      } else if (code.startsWith(prefixColon) || code.startsWith(prefixDot)) {
        legacyCount++;
      }
    }
    return { matrixCount, legacyCount };
  };

  // Filtered menus based on search query
  const filteredMenus = useMemo(() => {
    if (!searchQuery.trim()) return activeModule.menus;
    const q = searchQuery.toLowerCase().trim();
    return activeModule.menus.filter(
      (m) =>
        m.label.toLowerCase().includes(q) ||
        (m.description && m.description.toLowerCase().includes(q))
    );
  }, [activeModule, searchQuery]);

  // Save changes to backend
  const handleSavePermissions = async () => {
    if (!selectedRoleId) return;
    try {
      setSaving(true);
      const res = await authFetch(`/api/roles/${selectedRoleId}/permissions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ permissionCodes: Array.from(assignedCodes) }),
      });

      if (res.ok) {
        setInitialCodes(new Set(assignedCodes));
        try {
          await refreshUser();
        } catch (_) {}
        setDependencyNotice(`✓ Successfully saved ${assignedCodes.size} permissions for ${selectedRole?.roleName}.`);
        setTimeout(() => setDependencyNotice(null), 5000);
      } else {
        const err = await res.json();
        alert(`Failed to save permissions: ${err.error || 'Server error'}`);
      }
    } catch (err) {
      console.error(err);
      alert('Network error while saving role permissions.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetPermissions = () => {
    setAssignedCodes(new Set(initialCodes));
    setDependencyNotice('Reverted changes back to last saved state.');
  };

  // Create Role Handler
  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    try {
      setSaving(true);
      const res = await authFetch('/api/roles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newRoleData),
      });

      if (res.ok) {
        const createdRole: Role = await res.json();
        await fetchRolesAndUsers();
        setSelectedRoleId(createdRole.id);
        setIsRoleModalOpen(false);
        setNewRoleData({ roleCode: '', roleName: '', description: '' });
      } else {
        const err = await res.json();
        setFormError(err.error || 'Failed to create role');
      }
    } catch (err: any) {
      setFormError(err.message || 'Error creating role');
    } finally {
      setSaving(false);
    }
  };

  // Data table columns for Roles Tab
  const roleColumns: Column<Role>[] = [
    {
      key: 'roleName',
      header: 'Security Role Title',
      render: (r) => (
        <div>
          <div className="font-semibold text-slate-900 flex items-center gap-2">
            {r.roleName}
            {r.isSystemRole && (
              <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-medium border border-slate-200">
                System Role
              </span>
            )}
          </div>
          {r.description && <div className="text-xs text-slate-400 mt-0.5">{r.description}</div>}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      width: '120px',
      render: (r) => (
        <span className="px-2 py-0.5 rounded text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
          {formatStatusLabel(r.status || 'ACTIVE')}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Configure',
      width: '140px',
      render: (r) => (
        <button
          onClick={() => {
            setSelectedRoleId(r.id);
            setActiveTab('matrix');
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors border border-indigo-200"
        >
          <Lock className="w-3.5 h-3.5" />
          Edit Matrix
        </button>
      ),
    },
  ];

  // Data table columns for Users Tab
  const userColumns: Column<User>[] = [
    {
      key: 'name',
      header: 'User Name',
      render: (u) => (
        <div>
          <div className="font-semibold text-slate-900">
            {u.firstName} {u.lastName}
          </div>
          <div className="text-xs font-mono text-slate-500">{u.email}</div>
        </div>
      ),
    },
    {
      key: 'isSuperAdmin',
      header: 'System Privileges',
      render: (u) => (
        <div>
          {u.isSuperAdmin ? (
            <span className="inline-flex px-2 py-0.5 rounded text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
              Super Administrator
            </span>
          ) : (
            <span className="text-xs text-slate-500 font-medium">Standard User</span>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      width: '110px',
      render: (u) => (
        <span className="px-2 py-0.5 rounded text-xs font-semibold bg-emerald-50 text-emerald-700">
          {formatStatusLabel(u.status || 'ACTIVE')}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Tab Navigation */}
      <div className="flex border-b border-slate-200 gap-6 text-sm font-semibold">
        <button
          onClick={() => setActiveTab('matrix')}
          className={`pb-3 flex items-center gap-2 border-b-2 transition-colors ${
            activeTab === 'matrix'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Shield className="w-4 h-4" />
          Interactive Permissions Matrix
        </button>
        <button
          onClick={() => setActiveTab('roles')}
          className={`pb-3 flex items-center gap-2 border-b-2 transition-colors ${
            activeTab === 'roles'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Lock className="w-4 h-4" />
          Configured Roles ({roles.length})
        </button>
        <button
          onClick={() => setActiveTab('users')}
          className={`pb-3 flex items-center gap-2 border-b-2 transition-colors ${
            activeTab === 'users'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <UsersIcon className="w-4 h-4" />
          Authenticated Users ({usersList.length})
        </button>
        <button
          onClick={() => setActiveTab('audit')}
          className={`pb-3 flex items-center gap-2 border-b-2 transition-colors ${
            activeTab === 'audit'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
          title="Authoritative user-by-user module privilege audit matrix (SEC-AUD-01)"
        >
          <FileCheck className="w-4 h-4 text-emerald-600" />
          Audit Matrix (SEC-AUD-01)
        </button>
      </div>

      {activeTab === 'matrix' && (
        <div className="space-y-4">
          {/* Top Control Bar: Role Selection & Global Action Controls */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-wrap items-center justify-between gap-4">
            {/* Left: Role Switcher */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Target Role:
                </span>
                <select
                  value={selectedRoleId}
                  onChange={(e) => setSelectedRoleId(e.target.value)}
                  className="text-sm font-bold text-slate-900 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 focus:ring-2 focus:ring-indigo-500 min-w-[260px]"
                >
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {formatRoleLabel(r.roleName, r.roleCode)}
                    </option>
                  ))}
                </select>
              </div>

              {selectedRole && (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold px-2.5 py-1 bg-indigo-50 text-indigo-700 rounded-lg border border-indigo-200">
                    {assignedCodes.size} Permissions Granted
                  </span>
                  {isDirty && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg animate-pulse">
                      <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                      Unsaved Changes
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Right: Actions */}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setActiveTab('audit')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 rounded-xl transition-colors border border-slate-300 shadow-2xs cursor-pointer"
                title="View & Print Official Roles & Permissions Audit Matrix (SEC-AUD-01)"
              >
                <Printer className="w-3.5 h-3.5 text-indigo-600" />
                <span>Audit Report</span>
              </button>

              <button
                type="button"
                onClick={() => setIsRoleModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors border border-slate-200"
              >
                <Plus className="w-3.5 h-3.5" />
                New Role
              </button>

              <button
                type="button"
                onClick={handleRevokeAllRole}
                disabled={assignedCodes.size === 0 || saving}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl transition-colors border border-rose-200 disabled:opacity-40 cursor-pointer"
                title="Clear all permissions for this role, including hidden/legacy codes"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Revoke All
              </button>

              <button
                type="button"
                onClick={handleResetPermissions}
                disabled={!isDirty || saving}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-600 bg-white hover:bg-slate-50 rounded-xl transition-colors border border-slate-300 disabled:opacity-40"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>

              <button
                type="button"
                onClick={handleSavePermissions}
                disabled={!isDirty || saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Save Permissions'}
              </button>
            </div>
          </div>

          {/* Hidden / Legacy non-matrix permissions warning */}
          {allExtraRoleCodes.length > 0 && (
            <div className="p-3 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl text-xs flex flex-wrap items-center justify-between gap-2 shadow-xs">
              <div className="flex items-start gap-2 min-w-0">
                <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <span className="font-bold">
                    {allExtraRoleCodes.length} legacy / extra permission code{allExtraRoleCodes.length === 1 ? '' : 's'}
                  </span>{' '}
                  not shown as checkboxes in the grid:{' '}
                  <span className="font-mono text-[11px] break-all text-amber-800">
                    {allExtraRoleCodes.join(', ')}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={handleRemoveAllLegacyCodes}
                className="px-2.5 py-1 text-[11px] font-bold text-rose-700 bg-white hover:bg-rose-50 border border-rose-200 rounded-lg shrink-0 cursor-pointer"
              >
                Remove Legacy Codes
              </button>
            </div>
          )}

          {/* Real-time Cascading Dependency Notification */}
          {dependencyNotice && (
            <div className="p-3 bg-indigo-50 border border-indigo-200 text-indigo-900 rounded-xl text-xs font-medium flex items-center justify-between gap-2 shadow-xs transition-all">
              <div className="flex items-center gap-2">
                <Info className="w-4 h-4 text-indigo-600 shrink-0" />
                <span>{dependencyNotice}</span>
              </div>
              <button
                onClick={() => setDependencyNotice(null)}
                className="text-indigo-400 hover:text-indigo-700 text-xs font-bold px-2"
              >
                ✕
              </button>
            </div>
          )}

          {/* MAIN 2-COLUMN MATRIX WORKSPACE */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT COLUMN: All Modules Navigation (Dark Theme inspired by the user's screenshot) */}
            <div className="lg:col-span-4 bg-slate-950 border border-slate-800 rounded-2xl shadow-xl overflow-hidden flex flex-col">
              <div className="p-4 border-b border-slate-800/80 flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                    <Layers className="w-4 h-4 text-amber-400" />
                    System Modules ({RBAC_MODULES.length})
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Click any module to configure menus
                  </p>
                </div>
                <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                  {RBAC_MODULES.length} Modules
                </span>
              </div>

              {/* Module list */}
              <div className="max-h-[640px] overflow-y-auto custom-scrollbar p-2 space-y-1">
                {RBAC_MODULES.map((mod) => {
                  const isActive = activeModuleKey === mod.key;
                  const { matrixCount, legacyCount } = countModuleGranted(mod.key);
                  const totalPossible = mod.menus.length * 4;

                  return (
                    <button
                      key={mod.key}
                      onClick={() => setActiveModuleKey(mod.key)}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition-all group ${
                        isActive
                          ? 'border-l-4 border-amber-400 bg-slate-900 text-amber-300 font-bold shadow-md'
                          : 'border-l-4 border-transparent text-slate-300 hover:bg-slate-900/60 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className={`shrink-0 ${isActive ? 'text-amber-400' : 'text-slate-500 group-hover:text-slate-300'}`}>
                          <RbacIcon name={mod.iconName} className="w-4 h-4" />
                        </span>
                        <div className="truncate">
                          <div className={`text-xs uppercase tracking-wider truncate ${isActive ? 'font-bold' : 'font-medium'}`}>
                            {mod.label}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate">
                            {mod.menus.length} screens
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {matrixCount > 0 ? (
                          <span className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full border ${
                            isActive
                              ? 'bg-amber-950/80 text-amber-300 border-amber-700/60'
                              : 'bg-emerald-950/70 text-emerald-400 border-emerald-800/60'
                          }`}>
                            {matrixCount} / {totalPossible}
                          </span>
                        ) : legacyCount === 0 ? (
                          <span className="text-[10px] font-mono text-slate-600">
                            0
                          </span>
                        ) : null}
                        {legacyCount > 0 && (
                          <span
                            className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded-full bg-amber-950/80 text-amber-300 border border-amber-700/70"
                            title={`${legacyCount} legacy/extra code(s) assigned under ${mod.label}`}
                          >
                            {matrixCount > 0 ? `+${legacyCount}` : `${legacyCount} legacy`}
                          </span>
                        )}
                        <ChevronRight className={`w-3.5 h-3.5 ${isActive ? 'text-amber-400' : 'text-slate-600'}`} />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* RIGHT COLUMN: Menus & Permissions Table (Matching user's attached picture) */}
            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl shadow-xs flex flex-col overflow-hidden">
              {/* Header: Module Info and Bulk Actions */}
              <div className="p-4 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-700 shrink-0 shadow-2xs">
                    <RbacIcon name={activeModule.iconName} className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                      {activeModule.label}
                      <span className="text-[10px] font-semibold font-mono px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-800 lowercase">
                        {activeModule.menus.length} menus
                      </span>
                    </h2>
                    <p className="text-xs text-slate-500 max-w-lg mt-0.5">
                      {activeModule.description}
                    </p>
                  </div>
                </div>

                {/* Quick Module Operations */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleGrantFullModule}
                    className="px-2.5 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors flex items-center gap-1"
                    title="Grant full View, Create, Edit, and Delete access across all screens in this module"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Full Module
                  </button>

                  <button
                    type="button"
                    onClick={handleGrantViewOnlyModule}
                    className="px-2.5 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors"
                    title="Grant View-only rights to all screens in this module"
                  >
                    View Only
                  </button>

                  <button
                    type="button"
                    onClick={handleRevokeModule}
                    className="px-2.5 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors"
                    title="Remove all rights for this module"
                  >
                    Revoke All
                  </button>
                </div>
              </div>

              {/* Search Filter for Menus */}
              <div className="p-3 border-b border-slate-100 bg-white flex items-center gap-2">
                <Search className="w-4 h-4 text-slate-400 shrink-0 ml-1" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Search screens in ${activeModule.label}...`}
                  className="w-full text-xs bg-transparent border-0 focus:ring-0 text-slate-800 placeholder-slate-400"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="text-xs text-slate-400 hover:text-slate-600 px-2"
                  >
                    Clear
                  </button>
                )}
              </div>

              {activeModuleLegacyCodes.length > 0 && (
                <div className="px-4 py-2 bg-amber-50/80 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-900">
                  <div className="min-w-0">
                    <span className="font-bold">Legacy codes in {activeModule.label}:</span>{' '}
                    <span className="font-mono break-all">{activeModuleLegacyCodes.join(', ')}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = new Set(assignedCodes);
                      activeModuleLegacyCodes.forEach((c) => next.delete(c));
                      setAssignedCodes(next);
                      setDependencyNotice(`Removed ${activeModuleLegacyCodes.length} legacy code(s) from ${activeModule.label}. Click Save Permissions to apply.`);
                    }}
                    className="px-2 py-0.5 font-semibold text-rose-700 bg-white border border-rose-200 rounded hover:bg-rose-50 cursor-pointer shrink-0"
                  >
                    Clear Legacy
                  </button>
                </div>
              )}

              {/* The Permissions Grid Table */}
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/60 text-slate-600 text-xs">
                      <th className="py-3 px-4 font-bold uppercase tracking-wider text-slate-700 min-w-[220px]">
                        Screen / Menu Feature
                      </th>

                      {/* Column 1: View */}
                      <th className="py-3 px-3 text-center min-w-[90px]">
                        <div className="flex flex-col items-center justify-center gap-1">
                          <span
                            onClick={() => toggleModuleColumn('view')}
                            className="cursor-pointer text-xs font-bold text-slate-700 hover:text-indigo-600 select-none uppercase tracking-wider"
                            title="Click to toggle View across all screens in this module"
                          >
                            View
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleModuleColumn('view')}
                            className="w-4 h-4 rounded border border-slate-300 hover:border-indigo-600 flex items-center justify-center bg-white transition-colors cursor-pointer"
                            title="Toggle all View"
                          >
                            {activeModule.menus.every((m) => hasAction(activeModule.key, m.key, 'view')) ? (
                              <div className="w-2.5 h-2.5 bg-indigo-600 rounded-xs" />
                            ) : null}
                          </button>
                        </div>
                      </th>

                      {/* Column 2: Create */}
                      <th className="py-3 px-3 text-center min-w-[90px]">
                        <div className="flex flex-col items-center justify-center gap-1">
                          <span
                            onClick={() => toggleModuleColumn('create')}
                            className="cursor-pointer text-xs font-bold text-slate-700 hover:text-indigo-600 select-none uppercase tracking-wider"
                            title="Click to toggle Create across all screens in this module"
                          >
                            Create
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleModuleColumn('create')}
                            className="w-4 h-4 rounded border border-slate-300 hover:border-indigo-600 flex items-center justify-center bg-white transition-colors cursor-pointer"
                            title="Toggle all Create"
                          >
                            {activeModule.menus.every((m) => hasAction(activeModule.key, m.key, 'create')) ? (
                              <div className="w-2.5 h-2.5 bg-indigo-600 rounded-xs" />
                            ) : null}
                          </button>
                        </div>
                      </th>

                      {/* Column 3: Edit */}
                      <th className="py-3 px-3 text-center min-w-[90px]">
                        <div className="flex flex-col items-center justify-center gap-1">
                          <span
                            onClick={() => toggleModuleColumn('edit')}
                            className="cursor-pointer text-xs font-bold text-slate-700 hover:text-indigo-600 select-none uppercase tracking-wider"
                            title="Click to toggle Edit across all screens in this module"
                          >
                            Edit
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleModuleColumn('edit')}
                            className="w-4 h-4 rounded border border-slate-300 hover:border-indigo-600 flex items-center justify-center bg-white transition-colors cursor-pointer"
                            title="Toggle all Edit"
                          >
                            {activeModule.menus.every((m) => hasAction(activeModule.key, m.key, 'edit')) ? (
                              <div className="w-2.5 h-2.5 bg-indigo-600 rounded-xs" />
                            ) : null}
                          </button>
                        </div>
                      </th>

                      {/* Column 4: Delete */}
                      <th className="py-3 px-3 text-center min-w-[90px]">
                        <div className="flex flex-col items-center justify-center gap-1">
                          <span
                            onClick={() => toggleModuleColumn('delete')}
                            className="cursor-pointer text-xs font-bold text-slate-700 hover:text-indigo-600 select-none uppercase tracking-wider"
                            title="Click to toggle Delete across all screens in this module"
                          >
                            Delete
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleModuleColumn('delete')}
                            className="w-4 h-4 rounded border border-slate-300 hover:border-indigo-600 flex items-center justify-center bg-white transition-colors cursor-pointer"
                            title="Toggle all Delete"
                          >
                            {activeModule.menus.every((m) => hasAction(activeModule.key, m.key, 'delete')) ? (
                              <div className="w-2.5 h-2.5 bg-indigo-600 rounded-xs" />
                            ) : null}
                          </button>
                        </div>
                      </th>

                      {/* Row Action: All / None */}
                      <th className="py-3 px-3 text-center min-w-[90px] font-semibold text-slate-500">
                        Row Toggle
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredMenus.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-400">
                          No screens matching "{searchQuery}" in this module.
                        </td>
                      </tr>
                    ) : (
                      filteredMenus.map((menu: MenuItemDefinition) => {
                        const isView = hasAction(activeModule.key, menu.key, 'view');
                        const isCreate = hasAction(activeModule.key, menu.key, 'create');
                        const isEdit = hasAction(activeModule.key, menu.key, 'edit');
                        const isDelete = hasAction(activeModule.key, menu.key, 'delete');
                        const isRowAll = isView && isCreate && isEdit && isDelete;

                        return (
                          <tr
                            key={menu.key}
                            className={`transition-colors ${
                              isView ? 'bg-indigo-50/30 hover:bg-indigo-50/50' : 'hover:bg-slate-50/80'
                            }`}
                          >
                            {/* Screen label & icon */}
                            <td className="py-3 px-4">
                              <div className="flex items-start gap-2.5">
                                <span className="mt-0.5 text-indigo-600 shrink-0">
                                  <RbacIcon name={menu.iconName} className="w-4 h-4" />
                                </span>
                                <div>
                                  <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                                    {menu.label}
                                    {isView && (
                                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" title="Active Screen" />
                                    )}
                                  </div>
                                  {menu.description && (
                                    <div className="text-[11px] text-slate-400 line-clamp-1">
                                      {menu.description}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>

                            {/* Column 1: View Checkbox */}
                            <td className="py-3 px-3 text-center">
                              <button
                                type="button"
                                onClick={() => togglePermission(activeModule.key, menu.key, 'view')}
                                className={`w-6 h-6 rounded-md border inline-flex items-center justify-center transition-all cursor-pointer ${
                                  isView
                                    ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                                    : 'border-slate-300 bg-white hover:border-indigo-500 hover:bg-indigo-50/30'
                                }`}
                                title={isView ? 'View is Granted' : 'Click to Grant View access'}
                              >
                                {isView && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                              </button>
                            </td>

                            {/* Column 2: Create Checkbox */}
                            <td className="py-3 px-3 text-center">
                              <button
                                type="button"
                                onClick={() => togglePermission(activeModule.key, menu.key, 'create')}
                                className={`w-6 h-6 rounded-md border inline-flex items-center justify-center transition-all cursor-pointer ${
                                  isCreate
                                    ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                                    : 'border-slate-300 bg-white hover:border-indigo-500 hover:bg-indigo-50/30'
                                }`}
                                title={
                                  isCreate
                                    ? 'Create is Granted'
                                    : 'Click to Grant Create (automatically checks View)'
                                }
                              >
                                {isCreate && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                              </button>
                            </td>

                            {/* Column 3: Edit Checkbox */}
                            <td className="py-3 px-3 text-center">
                              <button
                                type="button"
                                onClick={() => togglePermission(activeModule.key, menu.key, 'edit')}
                                className={`w-6 h-6 rounded-md border inline-flex items-center justify-center transition-all cursor-pointer ${
                                  isEdit
                                    ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                                    : 'border-slate-300 bg-white hover:border-indigo-500 hover:bg-indigo-50/30'
                                }`}
                                title={
                                  isEdit
                                    ? 'Edit is Granted'
                                    : 'Click to Grant Edit (automatically checks View & Create)'
                                }
                              >
                                {isEdit && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                              </button>
                            </td>

                            {/* Column 4: Delete Checkbox */}
                            <td className="py-3 px-3 text-center">
                              <button
                                type="button"
                                onClick={() => togglePermission(activeModule.key, menu.key, 'delete')}
                                className={`w-6 h-6 rounded-md border inline-flex items-center justify-center transition-all cursor-pointer ${
                                  isDelete
                                    ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                                    : 'border-slate-300 bg-white hover:border-indigo-500 hover:bg-indigo-50/30'
                                }`}
                                title={
                                  isDelete
                                    ? 'Delete is Granted'
                                    : 'Click to Grant Delete (automatically checks View, Create & Edit)'
                                }
                              >
                                {isDelete && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                              </button>
                            </td>

                            {/* Row Action: Toggle All 4 / None */}
                            <td className="py-3 px-3 text-center">
                              <button
                                type="button"
                                onClick={() => toggleRowAll(activeModule.key, menu.key)}
                                className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors cursor-pointer ${
                                  isRowAll
                                    ? 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100'
                                    : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                                }`}
                              >
                                {isRowAll ? 'Clear' : 'All 4'}
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Footer info */}
              <div className="p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
                <span>
                  Showing {filteredMenus.length} of {activeModule.menus.length} screens in{' '}
                  <strong className="text-slate-700">{activeModule.label}</strong>
                </span>
                <span className="flex items-center gap-1.5 font-medium text-slate-600">
                  <Check className="w-3.5 h-3.5 text-indigo-600" />
                  Linked CRUD authorizations: Ticking Delete automatically cascades to View, Create & Edit.
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'roles' && (
        <DataTable
          title="Role-Based Access Control (RBAC) Roles"
          subtitle="Define organizational security roles and configure their granular menu access matrix."
          data={roles}
          columns={roleColumns}
          onAddNew={() => setIsRoleModalOpen(true)}
          addNewLabel="Create Role"
          loading={loading}
          onRefresh={fetchRolesAndUsers}
          searchPlaceholder="Search roles..."
        />
      )}

      {activeTab === 'users' && (
        <DataTable
          title="Authenticated System Users"
          subtitle="View synchronized user identities authenticated via Google Sign-In and linked to PostgreSQL."
          data={usersList}
          columns={userColumns}
          loading={loading}
          onRefresh={fetchRolesAndUsers}
          searchPlaceholder="Search users..."
        />
      )}

      {activeTab === 'audit' && (
        <div className="pt-2">
          <CrystalRolesPermissionsAuditView />
        </div>
      )}

      {/* Create Role Modal */}
      <Modal
        isOpen={isRoleModalOpen}
        onClose={() => setIsRoleModalOpen(false)}
        title="Create Security Role"
        subtitle="Define a new role with specialized organizational authorization."
        maxWidth="md"
      >
        <form onSubmit={handleCreateRole} className="space-y-4">
          {formError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs font-medium">
              {formError}
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Role Code <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={newRoleData.roleCode}
                onChange={(e) =>
                  setNewRoleData({ ...newRoleData, roleCode: e.target.value.toUpperCase() })
                }
                placeholder="e.g. AUDIT_OFFICER, PAYROLL_LEAD"
                className="w-full text-sm uppercase font-mono px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Role Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={newRoleData.roleName}
                onChange={(e) => setNewRoleData({ ...newRoleData, roleName: e.target.value })}
                placeholder="e.g. Senior Payroll Compliance Officer"
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
              <textarea
                rows={3}
                value={newRoleData.description}
                onChange={(e) => setNewRoleData({ ...newRoleData, description: e.target.value })}
                placeholder="Responsibilities and permission scopes..."
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setIsRoleModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors shadow-xs disabled:opacity-50"
            >
              {saving ? 'Creating...' : 'Create Role'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
