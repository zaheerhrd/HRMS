import React, { useState, useEffect } from 'react';
import {
  Shield,
  ShieldAlert,
  ShieldCheck,
  Users,
  Key,
  Lock,
  Unlock,
  Eye,
  Server,
  Database,
  RefreshCw,
  Search,
  Plus,
  Copy,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  History,
  Activity,
  Layers,
  Building2,
  MapPin,
  Briefcase,
  Terminal,
  FileCheck2,
  ExternalLink,
  ChevronRight,
  Filter,
  CheckSquare,
  Square,
  Sliders,
  Radio,
  FileText,
  Mail,
  Smartphone,
  Cpu,
  Download,
  DownloadCloud,
  Check,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { AdminUser, Role, Permission, SystemBackupRecord, SystemIntegrationRecord, Company, Location, Department } from '../../types/hrms.ts';
import { Modal, OrbitSpinner } from '../common/Modal.tsx';
import { UserAccountManagementView } from './UserAccountManagementView.tsx';
import { SqlDumpImportPanel } from './SqlDumpImportPanel.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { formatDate, formatDateTime } from '../../utils/dateUtils.ts';
import {
  formatStatusLabel,
  formatRoleLabel,
  formatActionLabel,
  formatModuleLabel,
  formatTableNameLabel,
  formatElapsedTime,
  getBackupProgressStage,
} from '../../utils/uiLabels.ts';

type AdminTab =
  | 'overview'
  | 'user-accounts'
  | 'users'
  | 'roles'
  | 'permissions'
  | 'scopes'
  | 'effective-access'
  | 'audit-logs'
  | 'sessions'
  | 'policies'
  | 'backups'
  | 'integrations'
  | 'masters';

export const HrmsAdminSecurityView: React.FC<{ onNavigateToView?: (view: any) => void; initialTab?: AdminTab }> = ({ onNavigateToView, initialTab }) => {
  const { authFetch, user: currentAuthUser, canAccessView, hasPermission } = useAuth();
  const { companies, selectedCompanyId } = useCompany();

  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab || 'overview');
  const [loading, setLoading] = useState(false);

  const canAccessAdminTab = (tabId: AdminTab): boolean => {
    switch (tabId) {
      case 'overview':
        return canAccessView('admin-security');
      case 'user-accounts':
      case 'users':
      case 'sessions':
        return canAccessView('user-accounts');
      case 'roles':
      case 'permissions':
        return canAccessView('rolesPermissions');
      case 'scopes':
      case 'effective-access':
      case 'policies':
        return hasPermission(['admin:users:manage', 'admin:roles:manage', 'admin:settings:manage']);
      case 'audit-logs':
        return canAccessView('auditLogs');
      case 'backups':
        return hasPermission('admin:backups:manage');
      case 'integrations':
        return hasPermission('admin:integrations:manage');
      case 'masters':
        return hasPermission('admin:masters:manage');
      default:
        return false;
    }
  };
  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Data states
  const [userList, setUserList] = useState<AdminUser[]>([]);
  const [rolesList, setRolesList] = useState<Role[]>([]);
  const [permissionsList, setPermissionsList] = useState<Permission[]>([]);
  const [backupsList, setBackupsList] = useState<SystemBackupRecord[]>([]);
  const [recoveryLogs, setRecoveryLogs] = useState<any[]>([]);
  const [integrationsList, setIntegrationsList] = useState<SystemIntegrationRecord[]>([]);
  const [loginHistoryList, setLoginHistoryList] = useState<any[]>([]);
  const [activeSessionsList, setActiveSessionsList] = useState<any[]>([]);
  const [securityPolicy, setSecurityPolicy] = useState<any>({});
  const [systemHealth, setSystemHealth] = useState<any>(null);

  // Auxiliary masters for linking & assignment
  const [locationsList, setLocationsList] = useState<Location[]>([]);
  const [departmentsList, setDepartmentsList] = useState<Department[]>([]);
  const [employeesList, setEmployeesList] = useState<any[]>([]);

  // Search & Filters
  const [userSearch, setUserSearch] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState('');
  const [roleSearch, setRoleSearch] = useState('');
  const [permSearch, setPermSearch] = useState('');
  const [permCategoryFilter, setPermCategoryFilter] = useState('ALL');

  // Modals
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
  const [userFormData, setUserFormData] = useState({
    email: '',
    firstName: '',
    lastName: '',
    phone: '',
    status: 'ACTIVE',
    isSuperAdmin: false,
    employeeId: '',
    companyId: '',
    locationId: '',
    departmentId: '',
    dataScope: 'COMPANY',
    roleIds: [] as string[],
    notes: '',
  });

  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [roleFormData, setRoleFormData] = useState({
    roleCode: '',
    roleName: '',
    description: '',
    status: 'ACTIVE',
  });

  const [isPermModalOpen, setIsPermModalOpen] = useState(false);
  const [selectedRoleForPerms, setSelectedRoleForPerms] = useState<Role | null>(null);
  const [assignedPermIds, setAssignedPermIds] = useState<string[]>([]);

  // Effective access review state
  const [selectedReviewUserId, setSelectedReviewUserId] = useState<string>('');
  const [effectiveAccessData, setEffectiveAccessData] = useState<any>(null);
  const [loadingEffectiveAccess, setLoadingEffectiveAccess] = useState(false);

  // Backup creation & test recovery states
  const [isCreatingBackup, setIsCreatingBackup] = useState(false);
  const [backupStartedAt, setBackupStartedAt] = useState<number | null>(null);
  const [backupElapsedSec, setBackupElapsedSec] = useState(0);
  const [downloadingBackupId, setDownloadingBackupId] = useState<string | null>(null);
  const [verifyingBackupId, setVerifyingBackupId] = useState<string | null>(null);
  const [simulatingBackupId, setSimulatingBackupId] = useState<string | null>(null);
  const [selectedBackupForRecovery, setSelectedBackupForRecovery] = useState<string>('');
  const [recoveryTestResult, setRecoveryTestResult] = useState<any>(null);

  useEffect(() => {
    if (!isCreatingBackup || !backupStartedAt) {
      setBackupElapsedSec(0);
      return;
    }
    const updateElapsed = () => {
      setBackupElapsedSec(Math.floor((Date.now() - backupStartedAt) / 1000));
    };
    updateElapsed();
    const timer = window.setInterval(updateElapsed, 500);
    return () => window.clearInterval(timer);
  }, [isCreatingBackup, backupStartedAt]);

  // Integration testing
  const [testingIntegrationCode, setTestingIntegrationCode] = useState<string | null>(null);
  const [integrationTestDetails, setIntegrationTestDetails] = useState<any>(null);

  // Audit log details modal
  const [auditLogsList, setAuditLogsList] = useState<any[]>([]);
  const [selectedAuditLog, setSelectedAuditLog] = useState<any>(null);

  const showBanner = (text: string, type: 'success' | 'error' = 'success') => {
    setActionMessage({ text, type });
    setTimeout(() => setActionMessage(null), 5000);
  };

  const formatBackupDate = (dateVal?: string | Date | null, includeTime: boolean = false) => {
    if (!dateVal) return 'Ready';
    const d = new Date(dateVal);
    if (isNaN(d.getTime()) || d.getFullYear() <= 1970) return 'Ready';
    return includeTime ? formatDateTime(d) : formatDate(d);
  };

  // 1. Initial Data Fetch
  const fetchAllData = async () => {
    try {
      setLoading(true);
      const [uRes, rRes, pRes, bRes, iRes, hRes, polRes, locRes, deptRes, empRes] = await Promise.all([
        authFetch('/api/admin/users'),
        authFetch('/api/admin/roles'),
        authFetch('/api/admin/permissions'),
        authFetch('/api/admin/backups'),
        authFetch('/api/admin/integrations'),
        authFetch('/api/admin/system/health'),
        authFetch('/api/admin/security-policy'),
        authFetch('/api/locations'),
        authFetch('/api/departments'),
        authFetch('/api/employees'),
      ]);

      if (uRes.ok) {
        const data = await uRes.json();
        setUserList(Array.isArray(data) ? data : Array.isArray(data?.users) ? data.users : []);
      }
      if (rRes.ok) {
        const data = await rRes.json();
        setRolesList(Array.isArray(data) ? data : Array.isArray(data?.roles) ? data.roles : []);
      }
      if (pRes.ok) {
        const data = await pRes.json();
        setPermissionsList(Array.isArray(data) ? data : Array.isArray(data?.permissions) ? data.permissions : []);
      }
      if (bRes.ok) {
        const data = await bRes.json();
        setBackupsList(Array.isArray(data) ? data : Array.isArray(data?.backups) ? data.backups : []);
      }
      if (iRes.ok) {
        const data = await iRes.json();
        setIntegrationsList(Array.isArray(data) ? data : Array.isArray(data?.integrations) ? data.integrations : []);
      }
      if (hRes.ok) setSystemHealth(await hRes.json());
      if (polRes.ok) setSecurityPolicy(await polRes.json());
      if (locRes.ok) {
        const data = await locRes.json();
        setLocationsList(Array.isArray(data) ? data : Array.isArray(data?.locations) ? data.locations : []);
      }
      if (deptRes.ok) {
        const data = await deptRes.json();
        setDepartmentsList(Array.isArray(data) ? data : Array.isArray(data?.departments) ? data.departments : []);
      }
      if (empRes.ok) {
        const data = await empRes.json();
        setEmployeesList(Array.isArray(data) ? data : Array.isArray(data?.employees) ? data.employees : []);
      }
    } catch (err: any) {
      console.error('Error fetching admin security data:', err);
      showBanner('Failed to load administrative security data', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData();
  }, []);

  // Fetch secondary tab data dynamically
  useEffect(() => {
    if (activeTab === 'audit-logs') {
      authFetch('/api/audit-logs?limit=100').then(async (res) => {
        if (res.ok) {
          const data = await res.json();
          setAuditLogsList(Array.isArray(data) ? data : Array.isArray(data?.logs) ? data.logs : []);
        }
      });
    } else if (activeTab === 'sessions') {
      authFetch('/api/admin/login-history?limit=50').then(async (res) => {
        if (res.ok) {
          const data = await res.json();
          setLoginHistoryList(Array.isArray(data) ? data : Array.isArray(data?.history) ? data.history : []);
        }
      });
      authFetch('/api/admin/sessions').then(async (res) => {
        if (res.ok) {
          const data = await res.json();
          setActiveSessionsList(Array.isArray(data) ? data : Array.isArray(data?.sessions) ? data.sessions : []);
        }
      });
    } else if (activeTab === 'backups') {
      authFetch('/api/admin/recovery/logs').then(async (res) => {
        if (res.ok) {
          const data = await res.json();
          setRecoveryLogs(Array.isArray(data) ? data : Array.isArray(data?.logs) ? data.logs : []);
        }
      });
    }
  }, [activeTab]);

  // Load Effective Access Review when a user is selected
  useEffect(() => {
    if (selectedReviewUserId) {
      setLoadingEffectiveAccess(true);
      authFetch(`/api/admin/users/${selectedReviewUserId}/effective-access`)
        .then(async (res) => {
          if (res.ok) setEffectiveAccessData(await res.json());
        })
        .finally(() => setLoadingEffectiveAccess(false));
    }
  }, [selectedReviewUserId]);

  // Handle User Save
  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const url = editingUser ? `/api/admin/users/${editingUser.id}` : '/api/admin/users';
      const method = editingUser ? 'PUT' : 'POST';

      const res = await authFetch(url, {
        method,
        body: JSON.stringify(userFormData),
      });

      if (res.ok) {
        setIsUserModalOpen(false);
        showBanner(`User ${editingUser ? 'updated' : 'created'} successfully`);
        fetchAllData();
      } else {
        const err = await res.json();
        showBanner(err.error || 'Failed to save user', 'error');
      }
    } catch (e: any) {
      showBanner(e.message || 'Error saving user', 'error');
    }
  };

  // Quick Action User Status Toggle
  const handleUpdateUserStatus = async (user: AdminUser, status: string) => {
    try {
      const res = await authFetch(`/api/admin/users/${user.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        showBanner(`Account status for ${user.email} changed to ${status}`);
        fetchAllData();
      } else {
        const err = await res.json();
        showBanner(err.error || 'Failed to update user status', 'error');
      }
    } catch (e: any) {
      showBanner(e.message || 'Error updating status', 'error');
    }
  };

  // Unlock User Account
  const handleUnlockUser = async (user: AdminUser) => {
    try {
      const res = await authFetch(`/api/admin/users/${user.id}/unlock`, { method: 'POST' });
      if (res.ok) {
        showBanner(`Account unlocked for ${user.email}`);
        fetchAllData();
      }
    } catch (e: any) {
      showBanner(e.message || 'Error unlocking account', 'error');
    }
  };

  // Reset User Password
  const handleResetPassword = async (user: AdminUser) => {
    if (!confirm(`Initiate password reset for "${user.email}"? The user will be required to create new credentials on next sign-in.`)) return;
    try {
      const res = await authFetch(`/api/admin/users/${user.id}/reset-password`, { method: 'POST' });
      if (res.ok) {
        showBanner(`Password reset enforced for ${user.email}. Existing sessions revoked.`);
        fetchAllData();
      }
    } catch (e: any) {
      showBanner(e.message || 'Error resetting password', 'error');
    }
  };

  // Revoke User Sessions
  const handleRevokeSessions = async (user: AdminUser) => {
    if (!confirm(`Revoke all active sessions for "${user.email}"? The user will be logged out immediately.`)) return;
    try {
      const res = await authFetch(`/api/admin/users/${user.id}/revoke-sessions`, { method: 'POST' });
      if (res.ok) {
        showBanner(`Sessions revoked for ${user.email}`);
        fetchAllData();
      }
    } catch (e: any) {
      showBanner(e.message || 'Error revoking sessions', 'error');
    }
  };

  // Open User Edit Modal
  const handleOpenEditUser = (u: AdminUser) => {
    setEditingUser(u);
    setUserFormData({
      email: u.email,
      firstName: u.firstName,
      lastName: u.lastName,
      phone: u.phone || '',
      status: u.status,
      isSuperAdmin: u.isSuperAdmin,
      employeeId: u.employeeId || '',
      companyId: u.companyId || '',
      locationId: u.locationId || '',
      departmentId: u.departmentId || '',
      dataScope: u.dataScope || 'COMPANY',
      roleIds: u.roles.map((r) => r.roleId),
      notes: u.notes || '',
    });
    setIsUserModalOpen(true);
  };

  // Open Permission Matrix for Role
  const handleOpenRolePermissions = async (role: Role) => {
    setSelectedRoleForPerms(role);
    try {
      const res = await authFetch(`/api/admin/roles/${role.id}/permissions`);
      if (res.ok) {
        const perms: Permission[] = await res.json();
        setAssignedPermIds(perms.map((p) => p.id));
        setIsPermModalOpen(true);
      }
    } catch (err: any) {
      showBanner(err.message || 'Failed to load permissions', 'error');
    }
  };

  // Save Role Permissions
  const handleSaveRolePermissions = async () => {
    if (!selectedRoleForPerms) return;
    try {
      const res = await authFetch(`/api/admin/roles/${selectedRoleForPerms.id}/permissions`, {
        method: 'POST',
        body: JSON.stringify({ permissionIds: assignedPermIds }),
      });
      if (res.ok) {
        setIsPermModalOpen(false);
        showBanner(`Updated permissions for role "${selectedRoleForPerms.roleName}"`);
        fetchAllData();
      }
    } catch (err: any) {
      showBanner(err.message || 'Error saving role permissions', 'error');
    }
  };

  // Create On-Demand Real PostgreSQL Database Backup
  const formatBackupSize = (bytes: number) => {
    if (!bytes || bytes <= 0) return '0 KB';
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    return `${(bytes / 1024).toFixed(1)} KB`;
  };

  const handleCreateBackup = async (backupType: 'FULL_DATABASE' | 'SCHEMA_ONLY' | 'DOCUMENTS_METADATA') => {
    if (isCreatingBackup) return;
    try {
      setIsCreatingBackup(true);
      setBackupStartedAt(Date.now());
      setBackupElapsedSec(0);
      const res = await authFetch('/api/admin/backups/create', {
        method: 'POST',
        body: JSON.stringify({ backupType }),
      });
      if (res.ok) {
        const created = await res.json();
        showBanner(
          `Real backup saved (${formatBackupSize(created.fileSizeBytes)}) at ${created.destination || created.backupName}`
        );
        fetchAllData();
      } else {
        const err = await res.json().catch(() => ({}));
        showBanner(err.error || 'Failed to create backup', 'error');
      }
    } catch (err: any) {
      showBanner(err.message || 'Error creating backup', 'error');
    } finally {
      setIsCreatingBackup(false);
      setBackupStartedAt(null);
    }
  };

  // Download Real Backup Archive (.dump)
  const handleDownloadBackup = async (backup: SystemBackupRecord) => {
    try {
      setDownloadingBackupId(backup.id);
      const res = await authFetch(`/api/admin/backups/${backup.id}/download`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showBanner(err.error || 'Failed to download backup file', 'error');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = backup.backupName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showBanner(`Downloaded ${backup.backupName}`);
    } catch (err: any) {
      showBanner(err.message || 'Error downloading backup', 'error');
    } finally {
      setDownloadingBackupId(null);
    }
  };

  // Verify SHA-256 Checksum Against Real File on Disk
  const handleVerifyBackup = async (backup: SystemBackupRecord) => {
    try {
      setVerifyingBackupId(backup.id);
      const res = await authFetch(`/api/admin/backups/${backup.id}/verify`, {
        method: 'POST',
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        showBanner(data.message || 'Backup checksum verified successfully.');
      } else {
        showBanner(data.error || 'Backup verification failed.', 'error');
      }
      fetchAllData();
    } catch (err: any) {
      showBanner(err.message || 'Error verifying backup', 'error');
    } finally {
      setVerifyingBackupId(null);
    }
  };

  // Run Non-Destructive Archive & Checksum Verification
  const handleSimulateRecovery = async (backupId: string) => {
    if (simulatingBackupId) return;
    try {
      setSimulatingBackupId(backupId);
      const res = await authFetch('/api/admin/recovery/simulate', {
        method: 'POST',
        body: JSON.stringify({ backupId }),
      });
      if (res.ok) {
        const log = await res.json();
        setRecoveryTestResult(log);
        if (log.status === 'COMPLETED') {
          showBanner('Archive verification passed. Production data untouched.');
        } else {
          showBanner(log.notes || 'Archive verification failed.', 'error');
        }
        authFetch('/api/admin/recovery/logs').then(async (r) => {
          if (r.ok) setRecoveryLogs(await r.json());
        });
      } else {
        const err = await res.json().catch(() => ({}));
        showBanner(err.error || 'Recovery verification failed', 'error');
      }
    } catch (err: any) {
      showBanner(err.message || 'Error simulating recovery', 'error');
    } finally {
      setSimulatingBackupId(null);
    }
  };

  // Test System Integration
  const handleTestIntegration = async (code: string) => {
    try {
      setTestingIntegrationCode(code);
      setIntegrationTestDetails(null);
      const res = await authFetch(`/api/admin/integrations/${code}/test`, { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setIntegrationTestDetails(data);
        showBanner(`Diagnostic test completed: ${data.status} (${data.latencyMs}ms)`);
        fetchAllData();
      }
    } catch (err: any) {
      showBanner(err.message || 'Integration test failed', 'error');
    } finally {
      setTestingIntegrationCode(null);
    }
  };

  // Filtered Users
  const safeUserList = Array.isArray(userList) ? userList : [];
  const filteredUsers = safeUserList.filter((u) => {
    const fullName = u.fullName || `${u.firstName || ''} ${u.lastName || ''}`.trim();
    const email = u.email || '';
    const empCode = u.employeeCode || '';
    const matchesSearch =
      !userSearch ||
      fullName.toLowerCase().includes(userSearch.toLowerCase()) ||
      email.toLowerCase().includes(userSearch.toLowerCase()) ||
      empCode.toLowerCase().includes(userSearch.toLowerCase());
    const matchesStatus = !userStatusFilter || u.status === userStatusFilter;
    return matchesSearch && matchesStatus;
  });

  const allAdminTabs: { id: AdminTab; label: string; icon: any; count?: number }[] = [
    { id: 'overview', label: '1. Overview & Health', icon: Activity },
    { id: 'user-accounts', label: '2. User Account Security (Reset & Unlock)', icon: Key },
    { id: 'users', label: '3. User Directory & Scopes', icon: Users, count: userList.length },
    { id: 'roles', label: '4. Roles & Hierarchy', icon: Lock, count: rolesList.length },
    { id: 'permissions', label: '5. Permissions Matrix', icon: ShieldCheck, count: permissionsList.length },
    { id: 'scopes', label: '6. Plant & Dept Scopes', icon: Building2 },
    { id: 'effective-access', label: '7. Effective Access Review', icon: Eye },
    { id: 'audit-logs', label: '8. Audit Trail', icon: History },
    { id: 'sessions', label: '9. Login & Sessions', icon: Key },
    { id: 'policies', label: '10. Security Policies', icon: Sliders },
    { id: 'backups', label: '11. Backups & Recovery', icon: Database, count: backupsList.length },
    { id: 'integrations', label: '12. API & Integrations', icon: Cpu, count: integrationsList.length },
    { id: 'masters', label: '13. Master Data Hub', icon: Layers },
  ];

  const visibleAdminTabs = allAdminTabs.filter((tab) => canAccessAdminTab(tab.id));
  const resolvedTab: AdminTab = visibleAdminTabs.some((t) => t.id === activeTab)
    ? activeTab
    : (visibleAdminTabs[0]?.id || 'overview');

  useEffect(() => {
    if (visibleAdminTabs.length > 0 && !visibleAdminTabs.some((t) => t.id === activeTab)) {
      setActiveTab(visibleAdminTabs[0].id);
    }
  }, [activeTab, visibleAdminTabs.length]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-slate-900 text-white rounded-2xl p-6 sm:p-8 shadow-sm border border-slate-800">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <span className="p-2 bg-indigo-500/20 text-indigo-400 rounded-lg border border-indigo-500/30">
                <Shield className="w-5 h-5" />
              </span>
              <span className="text-xs font-semibold tracking-wider uppercase text-indigo-300">
                Centralized Control Plane
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              HRMS Administration & Security Management
            </h1>
            <p className="text-sm text-slate-300 max-w-3xl leading-relaxed">
              Unified governance covering user accounts, role-based access control (RBAC), plant & departmental data scopes,
              cryptographic backups, session revocation, and integration health across all operational modules.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {hasPermission('admin:backups:manage') && (
              <button
                onClick={() => handleCreateBackup('FULL_DATABASE')}
                disabled={isCreatingBackup}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-lg border border-slate-700 transition-all disabled:cursor-progress disabled:opacity-95 disabled:ring-2 disabled:ring-emerald-400/50"
              >
                {isCreatingBackup ? (
                  <OrbitSpinner size="xs" className="text-emerald-300" />
                ) : (
                  <Database className="w-4 h-4 text-emerald-400" />
                )}
                <span>
                  {isCreatingBackup
                    ? `Backing up... ${formatElapsedTime(backupElapsedSec)}`
                    : 'On-Demand Backup'}
                </span>
              </button>
            )}

            {hasPermission(['admin:users:manage', 'security:user:manage']) && (
              <button
                onClick={() => {
                  setEditingUser(null);
                  setUserFormData({
                    email: '',
                    firstName: '',
                    lastName: '',
                    phone: '',
                    status: 'ACTIVE',
                    isSuperAdmin: false,
                    employeeId: '',
                    companyId: selectedCompanyId || '',
                    locationId: '',
                    departmentId: '',
                    dataScope: 'COMPANY',
                    roleIds: [],
                    notes: '',
                  });
                  setIsUserModalOpen(true);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg shadow-sm transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Create User Account</span>
              </button>
            )}
          </div>
        </div>

        {/* Action Status Banner */}
        {actionMessage && (
          <div
            className={`mt-4 px-4 py-2.5 rounded-lg text-xs font-medium flex items-center justify-between border ${
              actionMessage.type === 'success'
                ? 'bg-emerald-950/60 text-emerald-200 border-emerald-800'
                : 'bg-rose-950/60 text-rose-200 border-rose-800'
            }`}
          >
            <span>{actionMessage.text}</span>
            <button onClick={() => setActionMessage(null)} className="text-slate-400 hover:text-white ml-4">
              ✕
            </button>
          </div>
        )}
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="border-b border-slate-200 bg-white rounded-xl shadow-2xs px-2 pt-2 overflow-x-auto">
        <div className="flex items-center gap-1 min-w-max pb-2">
          {visibleAdminTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = resolvedTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors ${
                  isActive
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span
                    className={`ml-1 px-1.5 py-0.2 rounded text-[10px] ${
                      isActive ? 'bg-slate-800 text-slate-200' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ============================================================== */}
      {/* TAB 1: OVERVIEW & SYSTEM MONITORING                            */}
      {/* ============================================================== */}
      {resolvedTab === 'overview' && canAccessAdminTab('overview') && (
        <div className="space-y-6">
          {/* Key Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                Total Users
              </span>
              <span className="text-2xl font-bold text-slate-900 mt-1 block">{userList.length}</span>
              <span className="text-[11px] text-emerald-600 block mt-1">
                {userList.filter((u) => u.status === 'ACTIVE').length} Active Accounts
              </span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                Configured Roles
              </span>
              <span className="text-2xl font-bold text-slate-900 mt-1 block">{rolesList.length}</span>
              <span className="text-[11px] text-slate-500 block mt-1">
                {rolesList.filter((r) => r.isSystemRole).length} System Roles
              </span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                Granular Permissions
              </span>
              <span className="text-2xl font-bold text-indigo-700 mt-1 block">{permissionsList.length}</span>
              <span className="text-[11px] text-slate-500 block mt-1">Across 24 HRMS Modules</span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                Active Sessions
              </span>
              <span className="text-2xl font-bold text-emerald-700 mt-1 block">
                {systemHealth?.security?.activeSessions || 1}
              </span>
              <span className="text-[11px] text-slate-500 block mt-1">Revocation Protected</span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                Latest Backup
              </span>
              <span className="text-base font-bold text-slate-900 mt-1 block truncate">
                {backupsList[0]?.verificationStatus === 'VERIFIED' ? 'Verified Checksum' : 'Active'}
              </span>
              <span className="text-[11px] text-slate-500 block mt-1">
                {backupsList[0] ? formatBackupDate(backupsList[0].createdAt || backupsList[0].verifiedAt) : 'Ready'}
              </span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                Connected Systems
              </span>
              <span className="text-2xl font-bold text-blue-700 mt-1 block">
                {integrationsList.filter((i) => i.connectionStatus === 'CONNECTED').length}
              </span>
              <span className="text-[11px] text-slate-500 block mt-1">
                {integrationsList.length} Managed Integrations
              </span>
            </div>
          </div>

          {/* Database & Security Diagnostics */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-2xs p-5">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <Server className="w-4 h-4 text-indigo-600" />
                  <h3 className="font-semibold text-slate-900 text-sm">PostgreSQL Engine & Infrastructure Status</h3>
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 rounded-full border border-emerald-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Live Connected
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-4 text-xs">
                <div>
                  <span className="text-slate-400 block font-medium">Database Host</span>
                  <span className="font-semibold text-slate-800 mt-0.5 block">Cloud SQL (Karachi Region)</span>
                </div>
                <div>
                  <span className="text-slate-400 block font-medium">Query Latency</span>
                  <span className="font-semibold text-emerald-700 mt-0.5 block">{systemHealth?.database?.latencyMs || 8} ms</span>
                </div>
                <div>
                  <span className="text-slate-400 block font-medium">Enforced Timezone</span>
                  <span className="font-semibold text-slate-800 mt-0.5 block">Asia/Karachi (+05:00)</span>
                </div>
                <div>
                  <span className="text-slate-400 block font-medium">Base Currency</span>
                  <span className="font-semibold text-slate-800 mt-0.5 block">PKR (Pakistani Rupee)</span>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
                  Core Security Architecture Principles
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/60">
                    <span className="font-semibold text-slate-900 block mb-1">Least Privilege & RBAC</span>
                    <p className="text-slate-500 leading-relaxed text-[11px]">
                      Access is determined by explicit role permissions verified at the API route layer, not solely by menu visibility.
                    </p>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/60">
                    <span className="font-semibold text-slate-900 block mb-1">Data-Level Query Scoping</span>
                    <p className="text-slate-500 leading-relaxed text-[11px]">
                      HODs and Line Managers are bound to assigned departmental and reporting trees. Cross-company access requires explicit assignment.
                    </p>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/60">
                    <span className="font-semibold text-slate-900 block mb-1">Tamper-Proof Audit Trail</span>
                    <p className="text-slate-500 leading-relaxed text-[11px]">
                      All high-risk mutations, permission changes, and password events are recorded with IP, user, and previous state snapshots.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Quick Actions Panel */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-5 flex flex-col justify-between">
              <div>
                <h3 className="font-semibold text-slate-900 text-sm mb-3">Administrative Control Shortcuts</h3>
                <div className="space-y-2">
                  {canAccessAdminTab('user-accounts') && (
                    <button
                      onClick={() => setActiveTab('user-accounts')}
                      className="w-full flex items-center justify-between p-2.5 rounded-lg border border-amber-300 bg-amber-50/50 hover:bg-amber-100/60 transition-colors text-left text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <Key className="w-4 h-4 text-amber-600" />
                        <div>
                          <span className="font-semibold text-slate-900 block">User Account Security</span>
                          <span className="text-[11px] text-amber-700 font-medium">Reset passwords & unlock accounts</span>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-amber-600" />
                    </button>
                  )}

                  {canAccessAdminTab('users') && (
                    <button
                      onClick={() => setActiveTab('users')}
                      className="w-full flex items-center justify-between p-2.5 rounded-lg border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50 transition-colors text-left text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <Users className="w-4 h-4 text-indigo-600" />
                        <div>
                          <span className="font-semibold text-slate-800 block">Manage User Directory</span>
                          <span className="text-[11px] text-slate-500">Link employees & assign data scopes</span>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </button>
                  )}

                  {canAccessAdminTab('effective-access') && (
                    <button
                      onClick={() => setActiveTab('effective-access')}
                      className="w-full flex items-center justify-between p-2.5 rounded-lg border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50 transition-colors text-left text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <Eye className="w-4 h-4 text-emerald-600" />
                        <div>
                          <span className="font-semibold text-slate-800 block">Effective Access Review</span>
                          <span className="text-[11px] text-slate-500">Simulate & audit user permissions</span>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </button>
                  )}

                  {canAccessAdminTab('backups') && (
                    <button
                      onClick={() => setActiveTab('backups')}
                      className="w-full flex items-center justify-between p-2.5 rounded-lg border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50 transition-colors text-left text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <Database className="w-4 h-4 text-blue-600" />
                        <div>
                          <span className="font-semibold text-slate-800 block">Backup & Recovery Center</span>
                          <span className="text-[11px] text-slate-500">Snapshots & sandbox restore tests</span>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </button>
                  )}

                  {canAccessAdminTab('integrations') && (
                    <button
                      onClick={() => setActiveTab('integrations')}
                      className="w-full flex items-center justify-between p-2.5 rounded-lg border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50 transition-colors text-left text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <Cpu className="w-4 h-4 text-purple-600" />
                        <div>
                          <span className="font-semibold text-slate-800 block">API & Gateway Health</span>
                          <span className="text-[11px] text-slate-500">ZKTeco, SMTP, and future adapters</span>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span>Current Actor: {currentAuthUser?.email || 'Authenticated User'}</span>
                <span className="font-semibold text-indigo-700">Super Administrator</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 2: USER ACCOUNT SECURITY (RESET & UNLOCK)                  */}
      {/* ============================================================== */}
      {resolvedTab === 'user-accounts' && canAccessAdminTab('user-accounts') && (
        <UserAccountManagementView />
      )}

      {/* ============================================================== */}
      {/* TAB 3: USER MANAGEMENT & SCOPES                                */}
      {/* ============================================================== */}
      {resolvedTab === 'users' && canAccessAdminTab('users') && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-80">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search user by name, email, or employee ID..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <select
                value={userStatusFilter}
                onChange={(e) => setUserStatusFilter(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="">All Statuses</option>
                <option value="ACTIVE">ACTIVE</option>
                <option value="INACTIVE">INACTIVE</option>
                <option value="SUSPENDED">SUSPENDED</option>
                <option value="LOCKED">LOCKED</option>
              </select>
            </div>

            <div className="text-xs text-slate-500">
              Showing <span className="font-semibold text-slate-900">{filteredUsers.length}</span> of {userList.length} users
            </div>
          </div>

          {/* User Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-200 tracking-wider">
                  <tr>
                    <th className="px-4 py-3">User & Identity</th>
                    <th className="px-4 py-3">Linked Employee</th>
                    <th className="px-4 py-3">Assigned Roles</th>
                    <th className="px-4 py-3">Org & Data Scope</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Security & Login</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{u.fullName || 'Unnamed User'}</div>
                        <div className="text-slate-500 font-mono text-[11px]">{u.email}</div>
                        {u.isSuperAdmin && (
                          <span className="inline-block px-1.5 py-0.5 text-[9px] font-bold bg-amber-100 text-amber-800 rounded mt-0.5">
                            SUPER ADMIN
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        {u.employeeCode ? (
                          <div>
                            <span className="font-mono font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100">
                              {u.employeeCode}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic">External / Not Linked</span>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1 max-w-xs">
                          {u.roles.length > 0 ? (
                            u.roles.map((r) => (
                              <span
                                key={r.roleId}
                                className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-800 border border-slate-200"
                              >
                                {r.roleName}
                              </span>
                            ))
                          ) : (
                            <span className="text-slate-400 italic text-[11px]">No Roles Assigned</span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-800">{formatStatusLabel(u.dataScope)} Scope</div>
                        <div className="text-slate-500 text-[11px]">
                          {u.companyName ? u.companyName : 'All Companies'}
                          {u.departmentName ? ` • ${u.departmentName}` : ''}
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                            u.status === 'ACTIVE'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : u.status === 'LOCKED'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {formatStatusLabel(u.status)}
                        </span>
                      </td>

                      <td className="px-4 py-3 text-slate-500 text-[11px]">
                        <div>Last: {u.lastLoginAt ? formatDate(u.lastLoginAt) : 'Never'}</div>
                        {u.failedLoginAttempts > 0 && (
                          <div className="text-rose-600 font-semibold">{u.failedLoginAttempts} failed attempts</div>
                        )}
                        {u.forcePasswordChange && (
                          <div className="text-amber-600 font-medium">Reset Required</div>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => {
                              setSelectedReviewUserId(u.id);
                              setActiveTab('effective-access');
                            }}
                            title="Review Effective Access"
                            className="p-1.5 text-slate-600 hover:text-indigo-600 hover:bg-indigo-50 rounded"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          <button
                            onClick={() => handleOpenEditUser(u)}
                            title="Edit User & Roles"
                            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded"
                          >
                            <Sliders className="w-4 h-4" />
                          </button>

                          {u.status === 'LOCKED' ? (
                            <button
                              onClick={() => handleUnlockUser(u)}
                              title="Unlock User Account"
                              className="p-1.5 text-rose-600 hover:bg-rose-50 rounded"
                            >
                              <Unlock className="w-4 h-4" />
                            </button>
                          ) : (
                            <button
                              onClick={() => handleUpdateUserStatus(u, u.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE')}
                              title={u.status === 'ACTIVE' ? 'Deactivate User' : 'Activate User'}
                              className="p-1.5 text-slate-600 hover:bg-slate-100 rounded"
                            >
                              {u.status === 'ACTIVE' ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                            </button>
                          )}

                          <button
                            onClick={() => handleResetPassword(u)}
                            title="Force Password Reset"
                            className="p-1.5 text-slate-600 hover:text-amber-600 hover:bg-amber-50 rounded"
                          >
                            <Key className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 3: ROLE MANAGEMENT & PERMISSION ASSIGNMENT                  */}
      {/* ============================================================== */}
      {resolvedTab === 'roles' && canAccessAdminTab('roles') && (
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
            <div className="flex items-center gap-3">
              <input
                type="text"
                placeholder="Search roles..."
                value={roleSearch}
                onChange={(e) => setRoleSearch(e.target.value)}
                className="pl-3 pr-3 py-2 text-xs border border-slate-200 rounded-lg w-64"
              />
            </div>
            <button
              onClick={() => {
                setEditingRole(null);
                setRoleFormData({ roleCode: '', roleName: '', description: '', status: 'ACTIVE' });
                setIsRoleModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Role</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {rolesList
              .filter((r) => !roleSearch || r.roleName.toLowerCase().includes(roleSearch.toLowerCase()) || r.roleCode.toLowerCase().includes(roleSearch.toLowerCase()))
              .map((r: any) => (
                <div key={r.id} className="bg-white rounded-xl border border-slate-200 shadow-2xs p-4 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                          r.status === 'INACTIVE'
                            ? 'bg-slate-100 text-slate-600 border-slate-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {formatStatusLabel(r.status || 'ACTIVE')}
                      </span>
                      {r.isSystemRole && (
                        <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                          System Role
                        </span>
                      )}
                    </div>
                    <h3 className="font-bold text-slate-900 mt-2 text-sm">{formatRoleLabel(r.roleName, r.roleCode)}</h3>
                    <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                      {r.description || 'Standard operational role authority.'}
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                    <div className="text-xs text-slate-600">
                      <span className="font-semibold text-slate-900">{r.permissionsCount || 0}</span> Permissions •{' '}
                      <span className="font-semibold text-slate-900">{r.usersCount || 0}</span> Users
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleOpenRolePermissions(r)}
                        className="px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 rounded border border-indigo-200"
                      >
                        Permissions
                      </button>
                    </div>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 4: PERMISSIONS MATRIX                                      */}
      {/* ============================================================== */}
      {resolvedTab === 'permissions' && canAccessAdminTab('permissions') && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              {['ALL', 'VIEW', 'CREATE', 'EDIT', 'APPROVE', 'ADMIN', 'SPECIAL'].map((cat) => (
                <button
                  key={cat}
                  onClick={() => setPermCategoryFilter(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    permCategoryFilter === cat
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="w-full sm:w-64">
              <input
                type="text"
                placeholder="Search permission code..."
                value={permSearch}
                onChange={(e) => setPermSearch(e.target.value)}
                className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-200 tracking-wider">
                <tr>
                  <th className="px-4 py-3">Permission Code</th>
                  <th className="px-4 py-3">Permission Name</th>
                  <th className="px-4 py-3">Module</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Operational Scope</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {permissionsList
                  .filter((p) => {
                    const matchesSearch = !permSearch || p.permissionCode.toLowerCase().includes(permSearch.toLowerCase()) || p.permissionName.toLowerCase().includes(permSearch.toLowerCase());
                    const matchesCategory =
                      permCategoryFilter === 'ALL' ||
                      (permCategoryFilter === 'VIEW' && p.permissionCode.includes(':view')) ||
                      (permCategoryFilter === 'CREATE' && p.permissionCode.includes(':create')) ||
                      (permCategoryFilter === 'EDIT' && (p.permissionCode.includes(':edit') || p.permissionCode.includes(':adjust'))) ||
                      (permCategoryFilter === 'APPROVE' && p.permissionCode.includes(':approve')) ||
                      (permCategoryFilter === 'ADMIN' && (p.permissionCode.startsWith('admin:') || p.permissionCode.includes(':manage'))) ||
                      (permCategoryFilter === 'SPECIAL' && p.permissionCode.startsWith('special:'));
                    return matchesSearch && matchesCategory;
                  })
                  .map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-bold text-slate-900">{p.permissionCode}</td>
                      <td className="px-4 py-2.5 font-sans font-medium text-slate-800">{p.permissionName}</td>
                      <td className="px-4 py-2.5 font-sans text-[11px] font-semibold text-indigo-700">
                        {formatModuleLabel(p.module)}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                          {p.permissionCode.includes(':view')
                            ? 'View'
                            : p.permissionCode.includes(':create')
                            ? 'Create'
                            : p.permissionCode.includes(':edit')
                            ? 'Edit'
                            : p.permissionCode.includes(':approve')
                            ? 'Approve'
                            : p.permissionCode.startsWith('admin:')
                            ? 'Admin'
                            : 'Special'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-sans text-slate-500 text-[11px]">
                        {p.description || 'System authorized transaction capability.'}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 5: PLANT & DEPARTMENT SCOPES                               */}
      {/* ============================================================== */}
      {resolvedTab === 'scopes' && canAccessAdminTab('scopes') && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-6">
            <h3 className="text-base font-bold text-slate-900 mb-2">
              Organizational Data Isolation & Scoping Hierarchy
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed max-w-3xl mb-6">
              In this enterprise HRMS, data access is bounded by organizational trees. An employee in Lahore Plant cannot access
              Peshawar attendance, and an HOD only sees departmental personnel. All query filters are enforced on the backend.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-900 block text-sm mb-1">1. OWN Scope</span>
                <p className="text-slate-600 leading-relaxed text-[11px]">
                  Employee Self-Service (ESS). Can only view own profile, leave requests, daily punches, and payslips. Strictly forbidden from viewing peers.
                </p>
              </div>

              <div className="p-4 bg-indigo-50/50 rounded-xl border border-indigo-200">
                <span className="font-bold text-indigo-950 block text-sm mb-1">2. DIRECT_REPORTS</span>
                <p className="text-indigo-900/80 leading-relaxed text-[11px]">
                  Line Managers & Supervisors. Can view direct subordinates per Employee Master reporting hierarchy (`reportingToEmployeeId`).
                </p>
              </div>

              <div className="p-4 bg-emerald-50/50 rounded-xl border border-emerald-200">
                <span className="font-bold text-emerald-950 block text-sm mb-1">3. DEPARTMENT Scope</span>
                <p className="text-emerald-900/80 leading-relaxed text-[11px]">
                  Heads of Department (HOD) and Section Leads. Automatically encompasses assigned parent department and all subordinate sections.
                </p>
              </div>

              <div className="p-4 bg-purple-50/50 rounded-xl border border-purple-200">
                <span className="font-bold text-purple-950 block text-sm mb-1">4. LOCATION Scope</span>
                <p className="text-purple-900/80 leading-relaxed text-[11px]">
                  Plant Heads & Regional HR Officers. Scoped to authorized factory plant / branch code (e.g., Lahore Plant vs Karachi Port Qasim).
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-5">
              <h4 className="font-bold text-slate-900 text-sm mb-3 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-indigo-600" />
                <span>Operating Legal Entities (Companies)</span>
              </h4>
              <div className="space-y-2">
                {companies.map((c) => (
                  <div key={c.id} className="p-3 bg-slate-50 rounded-lg flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-slate-900">{c.companyName}</span>
                      <span className="text-slate-400 font-mono ml-2">({c.companyCode})</span>
                    </div>
                    <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-800 rounded">
                      ACTIVE ENTITY
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-5">
              <h4 className="font-bold text-slate-900 text-sm mb-3 flex items-center gap-2">
                <MapPin className="w-4 h-4 text-emerald-600" />
                <span>Plants & Operational Locations</span>
              </h4>
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {locationsList.map((l) => (
                  <div key={l.id} className="p-3 bg-slate-50 rounded-lg flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-slate-900">{l.locationName}</span>
                      <span className="text-slate-400 font-mono ml-2">({l.locationCode})</span>
                      <div className="text-[11px] text-slate-500">{l.city}, {l.province} • {formatStatusLabel(l.locationType)}</div>
                    </div>
                    <span className="px-2 py-0.5 text-[10px] font-semibold bg-slate-200 text-slate-700 rounded">
                      {formatStatusLabel(l.status)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 6: EFFECTIVE USER ACCESS REVIEW & SIMULATION               */}
      {/* ============================================================== */}
      {resolvedTab === 'effective-access' && canAccessAdminTab('effective-access') && (
        <div className="space-y-6">
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="w-full sm:w-96">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Select User to Inspect Effective Entitlements
              </label>
              <select
                value={selectedReviewUserId}
                onChange={(e) => setSelectedReviewUserId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="">-- Choose User Account --</option>
                {(userList || []).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName || `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email} ({(u.roles || []).map((r) => r.roleName).join(', ') || 'No Role'})
                  </option>
                ))}
              </select>
            </div>

            <div className="text-xs text-slate-500">
              Audit actual permissions derived from roles, company scopes, and direct assignments.
            </div>
          </div>

          {loadingEffectiveAccess && (
            <div className="p-12 text-center text-xs text-slate-500 bg-white rounded-xl border border-slate-200">
              Calculating effective access tree...
            </div>
          )}

          {effectiveAccessData && !loadingEffectiveAccess && (
            <div className="space-y-6">
              {/* User Profile Card */}
              <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-2xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg font-bold text-slate-900">{effectiveAccessData.user.fullName}</h2>
                      {effectiveAccessData.user.isSuperAdmin && (
                        <span className="px-2 py-0.5 text-[10px] font-bold bg-amber-100 text-amber-800 rounded">
                          SUPER ADMIN
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 font-mono mt-0.5">{effectiveAccessData.user.email}</div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {effectiveAccessData.roles.map((r: any) => (
                      <span key={r.id} className="px-3 py-1 rounded-lg text-xs font-bold bg-slate-900 text-white">
                        {r.roleName}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6 pt-6 border-t border-slate-100 text-xs">
                  <div>
                    <span className="text-slate-400 block font-medium">Data Scope</span>
                    <span className="font-bold text-indigo-700 mt-0.5 block">{formatStatusLabel(effectiveAccessData.user.dataScope)}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-medium">Primary Company</span>
                    <span className="font-bold text-slate-800 mt-0.5 block">{effectiveAccessData.user.companyName || 'All Companies'}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-medium">Primary Location</span>
                    <span className="font-bold text-slate-800 mt-0.5 block">{effectiveAccessData.user.locationName || 'Corporate / All'}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-medium">Primary Department</span>
                    <span className="font-bold text-slate-800 mt-0.5 block">{effectiveAccessData.user.departmentName || 'All Departments'}</span>
                  </div>
                </div>
              </div>

              {/* Confidential Entitlements */}
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
                <h3 className="font-bold text-slate-900 text-sm mb-3">High-Privilege & Confidential Entitlements</h3>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                  <div className={`p-3 rounded-lg border ${effectiveAccessData.confidentialAccess.canViewSalary ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-slate-50 border-slate-200 text-slate-400'}`}>
                    <span className="font-semibold block mb-0.5">Salary Information</span>
                    <span>{effectiveAccessData.confidentialAccess.canViewSalary ? '✓ Authorized' : '✗ Restricted'}</span>
                  </div>
                  <div className={`p-3 rounded-lg border ${effectiveAccessData.confidentialAccess.canViewMedical ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-slate-50 border-slate-200 text-slate-400'}`}>
                    <span className="font-semibold block mb-0.5">Medical Records</span>
                    <span>{effectiveAccessData.confidentialAccess.canViewMedical ? '✓ Authorized' : '✗ Restricted'}</span>
                  </div>
                  <div className={`p-3 rounded-lg border ${effectiveAccessData.confidentialAccess.canViewDisciplinary ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-slate-50 border-slate-200 text-slate-400'}`}>
                    <span className="font-semibold block mb-0.5">Disciplinary Files</span>
                    <span>{effectiveAccessData.confidentialAccess.canViewDisciplinary ? '✓ Authorized' : '✗ Restricted'}</span>
                  </div>
                  <div className={`p-3 rounded-lg border ${effectiveAccessData.confidentialAccess.canManageBackups ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-slate-50 border-slate-200 text-slate-400'}`}>
                    <span className="font-semibold block mb-0.5">Database Backups</span>
                    <span>{effectiveAccessData.confidentialAccess.canManageBackups ? '✓ Authorized' : '✗ Restricted'}</span>
                  </div>
                  <div className={`p-3 rounded-lg border ${effectiveAccessData.confidentialAccess.canRestoreDatabase ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-slate-50 border-slate-200 text-slate-400'}`}>
                    <span className="font-semibold block mb-0.5">Database Restore</span>
                    <span>{effectiveAccessData.confidentialAccess.canRestoreDatabase ? '✓ Authorized' : '✗ Restricted'}</span>
                  </div>
                </div>
              </div>

              {/* Effective Permissions Table */}
              <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
                <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between">
                  <h3 className="font-bold text-slate-900 text-sm">
                    Effective Action Permissions ({effectiveAccessData.effectivePermissions.length})
                  </h3>
                  <span className="text-xs text-slate-500">Inherited from assigned roles</span>
                </div>
                <div className="max-h-96 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 uppercase font-semibold tracking-wider sticky top-0">
                      <tr>
                        <th className="px-4 py-2.5">Code</th>
                        <th className="px-4 py-2.5">Permission Name</th>
                        <th className="px-4 py-2.5">Category</th>
                        <th className="px-4 py-2.5">Module</th>
                        <th className="px-4 py-2.5">Source Role</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono">
                      {effectiveAccessData.effectivePermissions.map((p: any) => (
                        <tr key={p.permissionCode} className="hover:bg-slate-50">
                          <td className="px-4 py-2 font-bold text-slate-900">{p.permissionCode}</td>
                          <td className="px-4 py-2 font-sans font-medium text-slate-800">{p.permissionName}</td>
                          <td className="px-4 py-2">
                            <span className="px-2 py-0.5 rounded text-[10px] font-sans font-semibold bg-indigo-50 text-indigo-700">
                              {formatStatusLabel(p.category)}
                            </span>
                          </td>
                          <td className="px-4 py-2 font-sans text-slate-600">{formatModuleLabel(p.module)}</td>
                          <td className="px-4 py-2 font-sans text-slate-500">{p.sourceRole}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 7: AUDIT LOGS & AUDIT TRAIL                                */}
      {/* ============================================================== */}
      {resolvedTab === 'audit-logs' && canAccessAdminTab('audit-logs') && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">
              Complete Tamper-Proof Audit Trail (Recent 100 System Events)
            </span>
            <button
              onClick={() => {
                authFetch('/api/audit-logs?limit=100').then(async (res) => {
                  if (res.ok) setAuditLogsList(await res.json());
                });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg border border-slate-200"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh Trail</span>
            </button>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-200 tracking-wider">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Module / Table</th>
                  <th className="px-4 py-3">Actor & Origin</th>
                  <th className="px-4 py-3">Record Reference</th>
                  <th className="px-4 py-3 text-right">State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogsList.map((log: any) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-slate-600">
                      {new Date(log.performedAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-800 border border-slate-200">
                        {formatActionLabel(log.action)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-semibold text-slate-900 block">{formatModuleLabel(log.module)}</span>
                      <span className="text-[11px] text-slate-500">{formatTableNameLabel(log.tableName)}</span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-800">{log.userEmail || 'System Operator'}</div>
                      <div className="text-slate-400 font-mono text-[10px]">{log.ipAddress || '127.0.0.1'}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-500 truncate max-w-xs block">
                      {log.recordId}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {(log.previousState || log.newState) && (
                        <button
                          onClick={() => setSelectedAuditLog(log)}
                          className="px-2 py-1 text-[11px] font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded border border-indigo-200"
                        >
                          View Diff
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 8: LOGIN HISTORY & ACTIVE SESSIONS                         */}
      {/* ============================================================== */}
      {resolvedTab === 'sessions' && canAccessAdminTab('sessions') && (
        <div className="space-y-6">
          {/* Active Sessions */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Key className="w-4 h-4 text-emerald-600" />
                <h3 className="font-bold text-slate-900 text-sm">Active Authorized Sessions</h3>
              </div>
              <span className="text-xs text-slate-500">Live session revocation available</span>
            </div>

            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-200 tracking-wider">
                <tr>
                  <th className="px-4 py-2.5">User</th>
                  <th className="px-4 py-2.5">IP Address</th>
                  <th className="px-4 py-2.5">Device Info</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Last Active</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeSessionsList.map((s: any) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-medium text-slate-900">{s.userEmail}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-600">{s.ipAddress}</td>
                    <td className="px-4 py-2.5 text-slate-500 truncate max-w-xs">{s.deviceInfo || 'Standard Browser'}</td>
                    <td className="px-4 py-2.5">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                        {formatStatusLabel(s.status)}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-500">{new Date(s.lastActiveAt).toLocaleString()}</td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        onClick={async () => {
                          const res = await authFetch(`/api/admin/sessions/${s.id}`, { method: 'DELETE' });
                          if (res.ok) {
                            showBanner('Session revoked');
                            authFetch('/api/admin/sessions').then(async (r) => {
                              if (r.ok) setActiveSessionsList(await r.json());
                            });
                          }
                        }}
                        className="px-2.5 py-1 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded border border-rose-200"
                      >
                        Terminate
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Login History */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-5">
            <h3 className="font-bold text-slate-900 text-sm mb-4">Historical Authentication Events</h3>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-200 tracking-wider">
                <tr>
                  <th className="px-4 py-2.5">Timestamp</th>
                  <th className="px-4 py-2.5">Email</th>
                  <th className="px-4 py-2.5">Authentication Result</th>
                  <th className="px-4 py-2.5">IP Address</th>
                  <th className="px-4 py-2.5">Failure Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loginHistoryList.map((h: any) => (
                  <tr key={h.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono text-slate-600">{new Date(h.createdAt).toLocaleString()}</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-800">{h.email}</td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          h.status === 'SUCCESS'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {formatStatusLabel(h.status)}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-600">{h.ipAddress || '127.0.0.1'}</td>
                    <td className="px-4 py-2.5 text-slate-500">{h.failureReason || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 9: SECURITY POLICIES                                       */}
      {/* ============================================================== */}
      {resolvedTab === 'policies' && canAccessAdminTab('policies') && (
        <div className="max-w-4xl bg-white rounded-xl border border-slate-200 shadow-2xs p-6 space-y-6">
          <div>
            <h3 className="text-base font-bold text-slate-900">Enterprise Password & Session Governance</h3>
            <p className="text-xs text-slate-500 mt-1">
              Enforce statutory security parameters, brute-force lockout thresholds, and session timeout durations across all users.
            </p>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const res = await authFetch('/api/admin/security-policy', {
                  method: 'PUT',
                  body: JSON.stringify(securityPolicy),
                });
                if (res.ok) {
                  showBanner('Security policies saved successfully');
                  fetchAllData();
                }
              } catch (err: any) {
                showBanner(err.message || 'Failed to update security policy', 'error');
              }
            }}
            className="space-y-6 text-xs"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Minimum Password Length</label>
                <input
                  type="number"
                  min="6"
                  max="32"
                  value={securityPolicy.minPasswordLength || 8}
                  onChange={(e) => setSecurityPolicy({ ...securityPolicy, minPasswordLength: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Max Failed Login Attempts Before Lockout</label>
                <input
                  type="number"
                  min="3"
                  max="10"
                  value={securityPolicy.maxFailedLoginAttempts || 5}
                  onChange={(e) => setSecurityPolicy({ ...securityPolicy, maxFailedLoginAttempts: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Account Lockout Duration (Minutes)</label>
                <input
                  type="number"
                  min="5"
                  max="1440"
                  value={securityPolicy.lockoutDurationMinutes || 15}
                  onChange={(e) => setSecurityPolicy({ ...securityPolicy, lockoutDurationMinutes: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Session Inactivity Timeout (Minutes)</label>
                <input
                  type="number"
                  min="15"
                  max="480"
                  value={securityPolicy.sessionTimeoutMinutes || 60}
                  onChange={(e) => setSecurityPolicy({ ...securityPolicy, sessionTimeoutMinutes: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="space-y-3 pt-4 border-t border-slate-100">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={securityPolicy.requireUppercase ?? true}
                  onChange={(e) => setSecurityPolicy({ ...securityPolicy, requireUppercase: e.target.checked })}
                  className="rounded text-indigo-600"
                />
                <span className="font-medium text-slate-800">Require at least one uppercase letter (A-Z)</span>
              </label>

              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={securityPolicy.requireNumbers ?? true}
                  onChange={(e) => setSecurityPolicy({ ...securityPolicy, requireNumbers: e.target.checked })}
                  className="rounded text-indigo-600"
                />
                <span className="font-medium text-slate-800">Require at least one numeric digit (0-9)</span>
              </label>

              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={securityPolicy.requireSpecialChars ?? true}
                  onChange={(e) => setSecurityPolicy({ ...securityPolicy, requireSpecialChars: e.target.checked })}
                  className="rounded text-indigo-600"
                />
                <span className="font-medium text-slate-800">Require special symbol characters (!@#$%^&*)</span>
              </label>

              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={securityPolicy.mfaEnforcedForPrivileged ?? false}
                  onChange={(e) => setSecurityPolicy({ ...securityPolicy, mfaEnforcedForPrivileged: e.target.checked })}
                  className="rounded text-indigo-600"
                />
                <span className="font-medium text-slate-800">Mandate Multi-Factor Authentication (MFA) for Super Administrators</span>
              </label>
            </div>

            <div className="pt-4 border-t border-slate-100">
              <button
                type="submit"
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-medium rounded-lg shadow-sm"
              >
                Save Security Policies
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 10: BACKUPS & SAFE DATA RECOVERY                           */}
      {/* ============================================================== */}
      {resolvedTab === 'backups' && canAccessAdminTab('backups') && (() => {
        const backupProgress = getBackupProgressStage(backupElapsedSec);
        const backupSteps = [
          { step: 1, title: '1. Preparing' },
          { step: 2, title: '2. Exporting Data' },
          { step: 3, title: '3. Compressing' },
          { step: 4, title: '4. SHA-256 Verify' },
        ];
        return (
        <div className="space-y-6">
          {currentAuthUser?.isSuperAdmin && <SqlDumpImportPanel />}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <h3 className="font-bold text-slate-900 text-sm">PostgreSQL Backups &amp; Data Recovery</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Creates real compressed <code className="font-mono text-slate-700">pg_dump</code> archives (<code className="font-mono text-slate-700">.dump</code>) saved in the server <code className="font-mono text-slate-700">backups/</code> folder with SHA-256 checksums and direct download.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => handleCreateBackup('FULL_DATABASE')}
                disabled={isCreatingBackup}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg shadow-sm transition-all disabled:bg-indigo-600 disabled:cursor-progress disabled:opacity-95 disabled:ring-2 disabled:ring-indigo-300"
              >
                {isCreatingBackup ? (
                  <OrbitSpinner size="xs" className="text-white" />
                ) : (
                  <DownloadCloud className="w-3.5 h-3.5" />
                )}
                <span>
                  {isCreatingBackup
                    ? `Backing up... ${formatElapsedTime(backupElapsedSec)}`
                    : 'Create Full Backup'}
                </span>
              </button>
            </div>
          </div>

          {isCreatingBackup && (
            <div
              className="bg-gradient-to-r from-indigo-50 via-sky-50 to-emerald-50 border border-indigo-200 rounded-xl p-5 shadow-sm space-y-4"
              role="status"
              aria-live="polite"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-white border border-indigo-200 shadow-2xs flex items-center justify-center shrink-0">
                    <OrbitSpinner size="md" className="text-indigo-600" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-slate-900">{backupProgress.label}</div>
                    <div className="text-xs text-slate-600 mt-0.5">{backupProgress.detail}</div>
                  </div>
                </div>
                <div className="flex items-center gap-3 sm:text-right shrink-0">
                  <div>
                    <div className="text-lg font-bold font-mono text-indigo-700 leading-none">
                      {backupProgress.percent}%
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 mt-1">
                      Elapsed: {formatElapsedTime(backupElapsedSec)}
                    </div>
                  </div>
                </div>
              </div>

              <div className="h-3 w-full bg-white/90 border border-indigo-100 rounded-full overflow-hidden shadow-inner">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-600 via-sky-500 to-emerald-500 transition-all duration-500 ease-out relative overflow-hidden"
                  style={{ width: `${backupProgress.percent}%` }}
                >
                  <div className="hrms-bar-shimmer absolute inset-0" />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {backupSteps.map((item) => {
                  const isDone = backupProgress.step > item.step;
                  const isActive = backupProgress.step === item.step;
                  return (
                    <div
                      key={item.step}
                      className={`px-3 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 transition-colors ${
                        isDone
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : isActive
                          ? 'bg-indigo-600 border-indigo-600 text-white shadow-2xs'
                          : 'bg-white/70 border-slate-200 text-slate-400'
                      }`}
                    >
                      {isDone ? (
                        <Check className="w-3.5 h-3.5 shrink-0" />
                      ) : isActive ? (
                        <OrbitSpinner size="xs" className="text-white shrink-0" />
                      ) : (
                        <span className="w-2 h-2 rounded-full bg-slate-300 shrink-0" />
                      )}
                      <span className="truncate">{item.title}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Backup Snapshots Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-200 tracking-wider">
                <tr>
                  <th className="px-4 py-3">Backup File &amp; Location</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Size &amp; Scope</th>
                  <th className="px-4 py-3">SHA-256 Integrity</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {backupsList.map((b) => {
                  const hasFile = b.fileExists === true;
                  const statusClasses =
                    b.verificationStatus === 'VERIFIED' && hasFile
                      ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                      : b.verificationStatus === 'FAILED'
                      ? 'text-rose-700 bg-rose-50 border-rose-200'
                      : 'text-amber-700 bg-amber-50 border-amber-200';
                  const statusLabel = formatStatusLabel(!hasFile ? 'NO_FILE' : b.verificationStatus);
                  const isDownloadingRow = downloadingBackupId === b.id;
                  const isVerifyingRow = verifyingBackupId === b.id;
                  const isSimulatingRow = simulatingBackupId === b.id;

                  return (
                    <tr key={b.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{b.backupName}</div>
                        <div className="text-slate-400 font-mono text-[11px]">{formatBackupDate(b.createdAt || b.verifiedAt, true)}</div>
                        {hasFile ? (
                          <div className="text-slate-500 font-mono text-[10px] mt-0.5 break-all">{b.destination}</div>
                        ) : (
                          <div className="text-amber-600 text-[10px] mt-0.5 font-medium">
                            Legacy metadata-only record (no file on server disk)
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                          {formatStatusLabel(b.backupType)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        <div className="font-medium">{formatBackupSize(b.fileSizeBytes)}</div>
                        <div className="text-[11px] text-slate-400">{b.tableCount} tables • {b.recordCount} rows</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                        {b.checksum ? `${b.checksum.slice(0, 16)}...` : 'N/A'}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded border ${statusClasses}`}>
                          {b.verificationStatus === 'VERIFIED' && hasFile ? (
                            <Check className="w-3 h-3" />
                          ) : (
                            <AlertTriangle className="w-3 h-3" />
                          )}
                          {statusLabel}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                          {hasFile && (
                            <>
                              <button
                                onClick={() => handleDownloadBackup(b)}
                                disabled={isDownloadingRow}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded border border-emerald-200 transition-all disabled:cursor-progress disabled:opacity-95 disabled:ring-1 disabled:ring-emerald-300"
                              >
                                {isDownloadingRow ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Download className="w-3 h-3" />
                                )}
                                <span>{isDownloadingRow ? 'Downloading...' : 'Download'}</span>
                              </button>
                              <button
                                onClick={() => handleVerifyBackup(b)}
                                disabled={isVerifyingRow}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 rounded border border-slate-200 transition-all disabled:cursor-progress disabled:opacity-95 disabled:ring-1 disabled:ring-slate-300"
                              >
                                {isVerifyingRow && <Loader2 className="w-3 h-3 animate-spin" />}
                                <span>{isVerifyingRow ? 'Checking...' : 'Verify SHA-256'}</span>
                              </button>
                            </>
                          )}
                          <button
                            onClick={() => handleSimulateRecovery(b.id)}
                            disabled={simulatingBackupId !== null}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded border border-indigo-200 transition-all disabled:cursor-progress disabled:opacity-90 disabled:ring-1 disabled:ring-indigo-300"
                          >
                            {isSimulatingRow && <Loader2 className="w-3 h-3 animate-spin" />}
                            <span>{isSimulatingRow ? 'Verifying...' : 'Verify Archive'}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {backupsList.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No backups recorded yet. Click <span className="font-semibold text-slate-700">Create Full Backup</span> to generate a real PostgreSQL archive.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Recovery Archive Verification Result Card */}
          {recoveryTestResult && (() => {
            const passed = recoveryTestResult.status === 'COMPLETED';
            const checks: Array<{ check: string; passed: boolean; details: string }> =
              recoveryTestResult.verificationResultsJson?.checks || [];
            return (
              <div
                className={`text-white p-5 rounded-xl border space-y-3 ${
                  passed ? 'bg-emerald-950 border-emerald-800' : 'bg-rose-950 border-rose-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {passed ? (
                      <ShieldCheck className="w-5 h-5 text-emerald-400" />
                    ) : (
                      <ShieldAlert className="w-5 h-5 text-rose-400" />
                    )}
                    <h4 className="font-bold text-sm">
                      Backup Archive Verification: {passed ? 'PASSED' : 'FAILED'}
                    </h4>
                  </div>
                  <span className={`text-xs font-mono ${passed ? 'text-emerald-300' : 'text-rose-300'}`}>
                    Read-Only Check
                  </span>
                </div>
                <p className="text-xs text-slate-200 leading-relaxed">
                  {recoveryTestResult.notes}
                </p>
                {checks.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-white/10">
                    {checks.map((c, idx) => (
                      <div key={idx} className="flex items-start justify-between gap-3 text-xs">
                        <span className={c.passed ? 'text-emerald-300 font-medium' : 'text-rose-300 font-medium'}>
                          {c.passed ? 'PASS' : 'FAIL'} — {c.check}
                        </span>
                        <span className="text-slate-300 text-right font-mono text-[11px]">{c.details}</span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs pt-2 border-t border-white/10">
                  <div>
                    <span className={`block font-medium ${passed ? 'text-emerald-400' : 'text-rose-400'}`}>
                      Tables in Archive
                    </span>
                    <span className="font-bold text-white">{recoveryTestResult.tablesRestored}</span>
                  </div>
                  <div>
                    <span className={`block font-medium ${passed ? 'text-emerald-400' : 'text-rose-400'}`}>
                      Recorded Rows
                    </span>
                    <span className="font-bold text-white">{recoveryTestResult.recordsVerified}</span>
                  </div>
                  <div>
                    <span className={`block font-medium ${passed ? 'text-emerald-400' : 'text-rose-400'}`}>
                      Production Safety
                    </span>
                    <span className="font-bold text-white">0 Production Overwrites</span>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
        );
      })()}

      {/* ============================================================== */}
      {/* TAB 11: API & INTEGRATION MANAGEMENT                           */}
      {/* ============================================================== */}
      {resolvedTab === 'integrations' && canAccessAdminTab('integrations') && (
        <div className="space-y-6">
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
            <h3 className="font-bold text-slate-900 text-sm">External Systems & Gateway Integrations</h3>
            <p className="text-xs text-slate-500 mt-1">
              Centrally manage hardware biometric connectors, notification adapters, and outbound statutory hooks.
              Credentials remain masked on the server.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {integrationsList.map((item) => (
              <div key={item.id} className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-500">
                      {formatModuleLabel(item.category)}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        item.connectionStatus === 'CONNECTED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : item.connectionStatus === 'PLANNED_PHASE'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {formatStatusLabel(item.connectionStatus)}
                    </span>
                  </div>

                  <h4 className="font-bold text-slate-900 text-sm mt-2">{item.integrationName}</h4>
                  <div className="font-mono text-[11px] text-slate-400">{item.integrationCode}</div>

                  <div className="mt-3 p-3 bg-slate-50 rounded-lg text-xs space-y-1 font-mono text-slate-600">
                    {item.configJson ? (
                      Object.entries(item.configJson).slice(0, 3).map(([k, v]) => (
                        <div key={k} className="flex justify-between">
                          <span className="text-slate-400">{k}:</span>
                          <span className="font-semibold text-slate-800 truncate max-w-[200px]">{String(v)}</span>
                        </div>
                      ))
                    ) : (
                      <span className="text-slate-400">Default settings active</span>
                    )}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-[11px] text-slate-400">
                    Last Health Check: {item.lastHealthCheckAt ? new Date(item.lastHealthCheckAt).toLocaleTimeString() : 'Recent'}
                  </span>
                  <button
                    onClick={() => handleTestIntegration(item.integrationCode)}
                    disabled={testingIntegrationCode === item.integrationCode}
                    className="px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg border border-indigo-200 disabled:opacity-50"
                  >
                    {testingIntegrationCode === item.integrationCode ? 'Testing...' : 'Test Connection'}
                  </button>
                </div>
              </div>
            ))}
          </div>

          {integrationTestDetails && (
            <div className="p-4 bg-slate-900 text-white rounded-xl border border-slate-800 text-xs font-mono space-y-1">
              <div className="text-emerald-400 font-bold">Diagnostic Health Check Response:</div>
              <div>Status: {formatStatusLabel(integrationTestDetails.status)}</div>
              <div>Latency: {integrationTestDetails.latencyMs} ms</div>
              <div>Details: {integrationTestDetails.details}</div>
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 12: MASTER DATA HUB                                        */}
      {/* ============================================================== */}
      {resolvedTab === 'masters' && canAccessAdminTab('masters') && (
        <div className="space-y-6">
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
            <h3 className="font-bold text-slate-900 text-sm">Centralized Master Data Catalog</h3>
            <p className="text-xs text-slate-500 mt-1">
              Direct access to all 18 organizational, statutory, and operational master tables across the entire HRMS.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { name: 'Companies', view: 'companies', count: companies.length },
              { name: 'Locations & Plants', view: 'locations', count: locationsList.length },
              { name: 'Departments', view: 'departments', count: departmentsList.length },
              { name: 'Sections', view: 'sections' },
              { name: 'Designations', view: 'designations' },
              { name: 'Job Positions', view: 'positions' },
              { name: 'Grades & Levels', view: 'grades' },
              { name: 'Cost Centres', view: 'costCentres' },
              { name: 'Bank Master', view: 'banks' },
              { name: 'Demographics & Geo Master (Religions, Cities, Provinces)', view: 'demographics' },
              { name: 'Employee Categories', view: 'categories' },
              { name: 'Employment Types', view: 'employmentTypes' },
              { name: 'Shifts & Rules', view: 'shifts' },
              { name: 'HR Policies', view: 'policies' },
              { name: 'Document Templates', view: 'templates' },
              { name: 'HR Calendar', view: 'calendar' },
              { name: 'Approval Hierarchy', view: 'approvals' },
              { name: 'Fiscal Years', view: 'fiscal-years' },
              { name: 'Bulk Data Uploader', view: 'bulk-import' },
              { name: 'Audit Trail', view: 'auditLogs' },
            ]
              .filter((m) => canAccessView(m.view))
              .map((m) => (
              <button
                key={m.name}
                onClick={() => onNavigateToView && onNavigateToView(m.view)}
                className="p-3.5 bg-white hover:bg-indigo-50/50 rounded-xl border border-slate-200 hover:border-indigo-300 text-left transition-colors flex flex-col justify-between"
              >
                <div>
                  <span className="font-bold text-slate-900 text-xs block">{m.name}</span>
                  {m.count !== undefined && (
                    <span className="text-[11px] text-slate-400 font-mono mt-0.5 block">{m.count} records</span>
                  )}
                </div>
                <div className="mt-3 flex items-center justify-between text-[11px] font-semibold text-indigo-600">
                  <span>Open Master</span>
                  <ExternalLink className="w-3 h-3" />
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: CREATE / EDIT USER                                      */}
      {/* ============================================================== */}
      <Modal
        isOpen={isUserModalOpen}
        onClose={() => setIsUserModalOpen(false)}
        title={editingUser ? `Edit User Account: ${editingUser.email}` : 'Create New User Account'}
        maxWidth="2xl"
      >
        <form onSubmit={handleSaveUser} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Email Address *</label>
              <input
                type="email"
                required
                disabled={Boolean(editingUser)}
                value={userFormData.email}
                onChange={(e) => setUserFormData({ ...userFormData, email: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Link to Employee (Optional)</label>
              <EmployeeSearchSelect
                employees={Array.isArray(employeesList) ? employeesList : []}
                value={userFormData.employeeId}
                onChange={(empId) => {
                  const safeEmpList = Array.isArray(employeesList) ? employeesList : [];
                  const emp = safeEmpList.find((x: any) => x.id === empId);
                  setUserFormData({
                    ...userFormData,
                    employeeId: empId,
                    firstName: emp ? emp.firstName : userFormData.firstName,
                    lastName: emp ? emp.lastName : userFormData.lastName,
                    companyId: emp ? emp.companyId || '' : userFormData.companyId,
                    locationId: emp ? emp.locationId || '' : userFormData.locationId,
                    departmentId: emp ? emp.departmentId || '' : userFormData.departmentId,
                  });
                }}
                placeholder="Search employee by ID or name..."
                emptyLabel="None (External Auditor / Consultant / Admin)"
                allowClear
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">First Name *</label>
              <input
                type="text"
                required
                value={userFormData.firstName}
                onChange={(e) => setUserFormData({ ...userFormData, firstName: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Last Name</label>
              <input
                type="text"
                value={userFormData.lastName}
                onChange={(e) => setUserFormData({ ...userFormData, lastName: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Data Access Scope *</label>
              <select
                value={userFormData.dataScope}
                onChange={(e) => setUserFormData({ ...userFormData, dataScope: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="OWN">OWN (Self-Service Only)</option>
                <option value="DIRECT_REPORTS">DIRECT_REPORTS (Reporting Team)</option>
                <option value="DEPARTMENT">DEPARTMENT (Departmental Tree)</option>
                <option value="LOCATION">LOCATION (Factory / Branch Plant)</option>
                <option value="COMPANY">COMPANY (Assigned Legal Entity)</option>
                <option value="ALL">ALL (Multi-Company Global)</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Assigned Company</label>
              <select
                value={userFormData.companyId}
                onChange={(e) => setUserFormData({ ...userFormData, companyId: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="">All Companies (Shared Standard)</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.companyName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Assigned Location / Plant</label>
              <select
                value={userFormData.locationId}
                onChange={(e) => setUserFormData({ ...userFormData, locationId: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Corporate / All Locations</option>
                {locationsList.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.locationName} ({l.locationCode})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Assigned Department</label>
              <select
                value={userFormData.departmentId}
                onChange={(e) => setUserFormData({ ...userFormData, departmentId: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="">All Departments</option>
                {departmentsList.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.departmentName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1.5">Assign Roles</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 bg-slate-50 rounded-lg border border-slate-200 max-h-40 overflow-y-auto">
              {rolesList.map((r) => {
                const checked = userFormData.roleIds.includes(r.id);
                return (
                  <label key={r.id} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setUserFormData({ ...userFormData, roleIds: [...userFormData.roleIds, r.id] });
                        } else {
                          setUserFormData({ ...userFormData, roleIds: userFormData.roleIds.filter((x) => x !== r.id) });
                        }
                      }}
                      className="rounded text-indigo-600"
                    />
                    <span className="text-[11px] font-medium text-slate-800">{r.roleName}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsUserModalOpen(false)}
              className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg shadow-sm"
            >
              {editingUser ? 'Save User Changes' : 'Create Account'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ============================================================== */}
      {/* MODAL: ROLE PERMISSION MATRIX ASSIGNMENT                       */}
      {/* ============================================================== */}
      <Modal
        isOpen={isPermModalOpen}
        onClose={() => setIsPermModalOpen(false)}
        title={`Configure Role Permissions: ${selectedRoleForPerms?.roleName}`}
        maxWidth="3xl"
      >
        <div className="space-y-4 text-xs">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <span className="text-slate-500">
              Selected: <span className="font-bold text-slate-900">{assignedPermIds.length}</span> of {permissionsList.length} permissions
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setAssignedPermIds(permissionsList.map((p) => p.id))}
                className="text-xs font-semibold text-indigo-600 hover:underline"
              >
                Select All
              </button>
              <span>•</span>
              <button
                onClick={() => setAssignedPermIds([])}
                className="text-xs font-semibold text-slate-500 hover:underline"
              >
                Clear All
              </button>
            </div>
          </div>

          <div className="max-h-[60vh] overflow-y-auto space-y-4 pr-1">
            {['VIEW', 'CREATE', 'EDIT', 'APPROVE', 'ADMIN', 'SPECIAL'].map((cat) => {
              const permsInCat = permissionsList.filter((p) => {
                if (cat === 'VIEW') return p.permissionCode.includes(':view');
                if (cat === 'CREATE') return p.permissionCode.includes(':create');
                if (cat === 'EDIT') return p.permissionCode.includes(':edit') || p.permissionCode.includes(':adjust');
                if (cat === 'APPROVE') return p.permissionCode.includes(':approve');
                if (cat === 'ADMIN') return p.permissionCode.startsWith('admin:') || p.permissionCode.includes(':manage');
                return p.permissionCode.startsWith('special:');
              });

              if (permsInCat.length === 0) return null;

              return (
                <div key={cat} className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider mb-2 flex items-center justify-between">
                    <span>{cat} Permissions</span>
                    <span className="text-slate-400 font-mono text-[10px]">{permsInCat.length} options</span>
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {permsInCat.map((p) => {
                      const isSelected = assignedPermIds.includes(p.id);
                      return (
                        <label
                          key={p.id}
                          className={`p-2 rounded-lg border flex items-start gap-2.5 cursor-pointer transition-colors ${
                            isSelected ? 'bg-indigo-50 border-indigo-200 text-indigo-950' : 'bg-white border-slate-200 text-slate-700'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={(e) => {
                              if (e.target.checked) setAssignedPermIds([...assignedPermIds, p.id]);
                              else setAssignedPermIds(assignedPermIds.filter((x) => x !== p.id));
                            }}
                            className="mt-0.5 rounded text-indigo-600"
                          />
                          <div>
                            <span className="font-semibold block text-[11px]">{p.permissionName}</span>
                            <span className="font-mono text-[10px] text-slate-400 block">{p.permissionCode}</span>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              onClick={() => setIsPermModalOpen(false)}
              className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              Cancel
            </button>
            <button
              onClick={handleSaveRolePermissions}
              className="px-4 py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-lg shadow-sm"
            >
              Save Permissions
            </button>
          </div>
        </div>
      </Modal>

      {/* ============================================================== */}
      {/* MODAL: AUDIT LOG DIFF INSPECTOR                                */}
      {/* ============================================================== */}
      <Modal
        isOpen={Boolean(selectedAuditLog)}
        onClose={() => setSelectedAuditLog(null)}
        title={`Audit State Inspector: ${formatActionLabel(selectedAuditLog?.action)} on ${formatTableNameLabel(selectedAuditLog?.tableName)}`}
        maxWidth="2xl"
      >
        <div className="space-y-4 text-xs font-mono">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <span className="font-sans font-semibold text-slate-500 block mb-1">Previous Value</span>
              <pre className="p-3 bg-slate-900 text-slate-200 rounded-lg max-h-60 overflow-y-auto text-[11px]">
                {JSON.stringify(selectedAuditLog?.previousState || 'None (New Record)', null, 2)}
              </pre>
            </div>
            <div>
              <span className="font-sans font-semibold text-slate-500 block mb-1">New Value</span>
              <pre className="p-3 bg-slate-900 text-emerald-300 rounded-lg max-h-60 overflow-y-auto text-[11px]">
                {JSON.stringify(selectedAuditLog?.newState || 'None', null, 2)}
              </pre>
            </div>
          </div>
          <div className="pt-2 flex justify-end">
            <button
              onClick={() => setSelectedAuditLog(null)}
              className="px-3.5 py-1.5 font-sans text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg"
            >
              Close
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
