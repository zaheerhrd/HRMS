import React, { useState, useEffect, useMemo } from 'react';
import {
  Key,
  Lock,
  Unlock,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Search,
  Filter,
  History,
  Copy,
  Check,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Users,
  Eye,
  EyeOff,
  Sparkles,
  Info,
  Clock,
  UserCheck,
  Building2,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { Modal } from '../common/Modal.tsx';
import { formatStatusLabel, formatActionLabel } from '../../utils/uiLabels.ts';

interface AdminUserRecord {
  id: string;
  uid: string;
  email: string;
  firstName: string;
  lastName: string;
  fullName: string;
  employeeCode: string | null;
  employeeId?: string | null;
  phone?: string | null;
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'LOCKED';
  isSuperAdmin: boolean;
  dataScope: string;
  companyName?: string | null;
  departmentName?: string | null;
  locationName?: string | null;
  lastLoginAt?: string | null;
  lastPasswordChangeAt?: string | null;
  failedLoginAttempts: number;
  lockedUntil?: string | null;
  forcePasswordChange: boolean;
  roles: { roleId: string; roleCode: string; roleName: string }[];
}

interface SecurityAuditItem {
  id: string;
  action: string;
  performedAt: string;
  ipAddress?: string | null;
  performedBy?: {
    id: string;
    email: string;
    fullName: string;
  } | null;
  details?: any;
  previousState?: any;
}

export const UserAccountManagementView: React.FC = () => {
  const { authFetch, currentUser } = useAuth();

  const [usersList, setUsersList] = useState<AdminUserRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [lockFilter, setLockFilter] = useState<'ALL' | 'LOCKED_ONLY' | 'NORMAL_ONLY'>('ALL');
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 12;

  // Modals state
  const [selectedUser, setSelectedUser] = useState<AdminUserRecord | null>(null);
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [isUnlockModalOpen, setIsUnlockModalOpen] = useState(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);

  // Reset form state
  const [resetMode, setResetMode] = useState<'MANUAL' | 'AUTO'>('AUTO');
  const [manualPassword, setManualPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [forcePasswordChange, setForcePasswordChange] = useState(true);
  const [resetRemarks, setResetRemarks] = useState('');
  const [showManualPassword, setShowManualPassword] = useState(false);
  const [submittingReset, setSubmittingReset] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  // One-time temporary password display after success
  const [revealedTempPassword, setRevealedTempPassword] = useState<string | null>(null);
  const [copiedPassword, setCopiedPassword] = useState(false);

  // Unlock state
  const [unlockRemarks, setUnlockRemarks] = useState('');
  const [submittingUnlock, setSubmittingUnlock] = useState(false);

  // History state
  const [securityHistory, setSecurityHistory] = useState<SecurityAuditItem[]>([]);
  const [loginHistory, setLoginHistory] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyModalTab, setHistoryModalTab] = useState<'logins' | 'adminActions'>('logins');

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const res = await authFetch('/api/admin/users');
      if (res.ok) {
        const data = await res.json();
        setUsersList(Array.isArray(data) ? data : []);
      } else {
        const err = await res.json().catch(() => ({}));
        showNotice('error', err.error || 'Failed to load user account directory');
      }
    } catch {
      showNotice('error', 'Network error connecting to user service');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const showNotice = (type: 'success' | 'error', message: string) => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 5000);
  };

  // Helper: check if account is currently locked
  const isAccountLocked = (user: AdminUserRecord): boolean => {
    if (user.status === 'LOCKED') return true;
    if (user.lockedUntil) {
      return new Date(user.lockedUntil).getTime() > Date.now();
    }
    return false;
  };

  // Helper: remaining lock minutes
  const getRemainingLockMinutes = (lockedUntil?: string | null): number => {
    if (!lockedUntil) return 0;
    const diff = new Date(lockedUntil).getTime() - Date.now();
    return diff > 0 ? Math.ceil(diff / 60000) : 0;
  };

  // Filtered and searched users
  const filteredUsers = useMemo(() => {
    return usersList.filter((u) => {
      // Search filter: Employee ID, Employee Name, Email
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = u.fullName?.toLowerCase().includes(q);
        const matchesEmail = u.email?.toLowerCase().includes(q);
        const matchesCode = u.employeeCode?.toLowerCase().includes(q);
        if (!matchesName && !matchesEmail && !matchesCode) return false;
      }

      // Status filter
      if (statusFilter && u.status !== statusFilter) {
        return false;
      }

      // Lock filter
      if (lockFilter === 'LOCKED_ONLY') {
        return isAccountLocked(u);
      }
      if (lockFilter === 'NORMAL_ONLY') {
        return !isAccountLocked(u);
      }

      return true;
    });
  }, [usersList, searchQuery, statusFilter, lockFilter]);

  // Statistics
  const stats = useMemo(() => {
    const total = usersList.length;
    const locked = usersList.filter(isAccountLocked).length;
    const pendingReset = usersList.filter((u) => u.forcePasswordChange).length;
    const active = usersList.filter((u) => u.status === 'ACTIVE').length;
    return { total, locked, pendingReset, active };
  }, [usersList]);

  // Pagination slice
  const paginatedUsers = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredUsers.slice(start, start + pageSize);
  }, [filteredUsers, currentPage]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / pageSize));

  // Handle open reset modal
  const handleOpenReset = (user: AdminUserRecord) => {
    setSelectedUser(user);
    setResetMode('AUTO');
    setManualPassword('');
    setConfirmPassword('');
    setForcePasswordChange(true);
    setResetRemarks('');
    setResetError(null);
    setRevealedTempPassword(null);
    setIsResetModalOpen(true);
  };

  // Submit Password Reset
  const handleSubmitReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    setResetError(null);

    if (resetMode === 'MANUAL') {
      if (!manualPassword) {
        setResetError('Please enter a temporary password.');
        return;
      }
      if (manualPassword.length < 12) {
        setResetError('Password must be at least 12 characters according to enterprise policy.');
        return;
      }
      if (manualPassword !== confirmPassword) {
        setResetError('Temporary password and confirmation do not match.');
        return;
      }
      if (manualPassword.toLowerCase() === selectedUser.email.toLowerCase()) {
        setResetError('Temporary password cannot match the employee corporate email.');
        return;
      }
      if (selectedUser.employeeCode && manualPassword.toLowerCase() === selectedUser.employeeCode.toLowerCase()) {
        setResetError('Temporary password cannot match the Employee ID.');
        return;
      }
    }

    try {
      setSubmittingReset(true);
      const res = await authFetch(`/api/admin/users/${selectedUser.id}/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          autoGenerate: resetMode === 'AUTO',
          temporaryPassword: resetMode === 'MANUAL' ? manualPassword : undefined,
          confirmPassword: resetMode === 'MANUAL' ? confirmPassword : undefined,
          forcePasswordChange,
          remarks: resetRemarks,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setRevealedTempPassword(data.temporaryPassword);
        showNotice('success', `Password successfully reset for ${selectedUser.email}. Prior sessions terminated.`);
        await fetchUsers();
      } else {
        setResetError(data.error || 'Failed to reset password');
      }
    } catch {
      setResetError('Network error occurred while performing password reset');
    } finally {
      setSubmittingReset(false);
    }
  };

  // Handle open unlock modal
  const handleOpenUnlock = (user: AdminUserRecord) => {
    setSelectedUser(user);
    setUnlockRemarks('');
    setIsUnlockModalOpen(true);
  };

  // Submit Account Unlock
  const handleSubmitUnlock = async () => {
    if (!selectedUser) return;
    try {
      setSubmittingUnlock(true);
      const res = await authFetch(`/api/admin/users/${selectedUser.id}/unlock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          remarks: unlockRemarks,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        showNotice('success', `Account unlocked for ${selectedUser.fullName || selectedUser.email}. Failed attempts cleared.`);
        setIsUnlockModalOpen(false);
        await fetchUsers();
      } else {
        showNotice('error', data.error || 'Failed to unlock user account');
      }
    } catch {
      showNotice('error', 'Network error occurred while unlocking account');
    } finally {
      setSubmittingUnlock(false);
    }
  };

  // Handle open security history modal
  const handleOpenHistory = async (user: AdminUserRecord) => {
    setSelectedUser(user);
    setIsHistoryModalOpen(true);
    setLoadingHistory(true);
    try {
      const res = await authFetch(`/api/admin/users/${user.id}/security-history`);
      if (res.ok) {
        const data = await res.json();
        setSecurityHistory(Array.isArray(data.auditLogs) ? data.auditLogs : []);
        setLoginHistory(Array.isArray(data.loginHistory) ? data.loginHistory : []);
      } else {
        setSecurityHistory([]);
      }
    } catch {
      setSecurityHistory([]);
    } finally {
      setLoadingHistory(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedPassword(true);
    setTimeout(() => setCopiedPassword(false), 3000);
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border border-slate-800 rounded-2xl p-5 text-white shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-indigo-500 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-indigo-500/20 shrink-0">
            <Key className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-bold tracking-tight">User Account Management</h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                Security & Credential Administration
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-1 leading-relaxed">
              Administrative facility to reset employee credentials, issue one-time temporary passwords, clear failed login locks, and audit security events.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={fetchUsers}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg border border-slate-700 shadow-2xs transition-all cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Notification Toast */}
      {notification && (
        <div
          className={`p-3.5 rounded-xl border flex items-center gap-2.5 text-xs animate-in slide-in-from-top-2 ${
            notification.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {notification.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span className="font-medium">{notification.message}</span>
        </div>
      )}

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-slate-500">Total User Accounts</span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{stats.total}</div>
          <span className="text-[10px] text-emerald-600 font-semibold">{stats.active} Active accounts</span>
        </div>

        <div
          onClick={() => setLockFilter(lockFilter === 'LOCKED_ONLY' ? 'ALL' : 'LOCKED_ONLY')}
          className={`p-4 rounded-xl border transition-all cursor-pointer ${
            lockFilter === 'LOCKED_ONLY'
              ? 'bg-rose-50/80 border-rose-300 ring-2 ring-rose-400/40 shadow-xs'
              : 'bg-white border-slate-200 shadow-2xs hover:border-rose-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-slate-500">Temporarily Locked</span>
            <Lock className={`w-4 h-4 ${stats.locked > 0 ? 'text-rose-600' : 'text-slate-400'}`} />
          </div>
          <div className={`text-2xl font-bold mt-1 ${stats.locked > 0 ? 'text-rose-600' : 'text-slate-900'}`}>
            {stats.locked}
          </div>
          <span className="text-[10px] text-slate-500 font-medium">
            {stats.locked > 0 ? 'Click to view locked accounts' : 'No locked accounts'}
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-slate-500">Password Change Pending</span>
            <Key className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{stats.pendingReset}</div>
          <span className="text-[10px] text-amber-600 font-medium">Must renew password on login</span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-slate-500">Lockout Defense</span>
            <ShieldCheck className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-base font-bold text-slate-900 mt-1">5 Attempts / 15m</div>
          <span className="text-[10px] text-slate-500 font-medium">Automatic lockout threshold</span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 w-full md:w-auto flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search by Employee ID, Employee Name, or Email..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-700"
          >
            <option value="">All Account Statuses</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="INACTIVE">INACTIVE</option>
            <option value="SUSPENDED">SUSPENDED</option>
            <option value="LOCKED">LOCKED</option>
          </select>

          <select
            value={lockFilter}
            onChange={(e) => {
              setLockFilter(e.target.value as any);
              setCurrentPage(1);
            }}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-700"
          >
            <option value="ALL">All Lock States</option>
            <option value="LOCKED_ONLY">Locked Only</option>
            <option value="NORMAL_ONLY">Normal (Unlocked)</option>
          </select>
        </div>

        <div className="text-xs text-slate-500 self-end md:self-center">
          Showing <strong className="text-slate-800">{paginatedUsers.length}</strong> of{' '}
          <strong className="text-slate-800">{filteredUsers.length}</strong> matching users
        </div>
      </div>

      {/* User Accounts Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 font-semibold uppercase tracking-wider border-b border-slate-200 text-[11px]">
              <tr>
                <th className="px-4 py-3">Employee ID</th>
                <th className="px-4 py-3">Employee Name</th>
                <th className="px-4 py-3">Corporate Email</th>
                <th className="px-4 py-3">Account Status</th>
                <th className="px-4 py-3 text-center">Failed Attempts</th>
                <th className="px-4 py-3">Lock Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedUsers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <span>No employee user accounts match the current filter criteria.</span>
                  </td>
                </tr>
              ) : (
                paginatedUsers.map((u) => {
                  const locked = isAccountLocked(u);
                  const remMinutes = getRemainingLockMinutes(u.lockedUntil);

                  return (
                    <tr key={u.id} className="hover:bg-slate-50/80 transition-colors">
                      {/* Employee ID */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {u.employeeCode ? (
                          <span className="font-mono font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded-md text-[11px] shadow-2xs">
                            {u.employeeCode}
                          </span>
                        ) : (
                          <span className="text-slate-400 text-[11px] italic">External Admin</span>
                        )}
                      </td>

                      {/* Employee Name */}
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-slate-900">{u.fullName || 'Unnamed User'}</div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          {u.isSuperAdmin && (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-amber-100 text-amber-800 border border-amber-200">
                              SUPER ADMIN
                            </span>
                          )}
                          {u.departmentName && (
                            <span className="text-[10px] text-slate-500 font-medium">{u.departmentName}</span>
                          )}
                        </div>
                      </td>

                      {/* Corporate Email */}
                      <td className="px-4 py-3.5 font-mono text-[11px] text-slate-700">
                        {u.email}
                      </td>

                      {/* Account Status */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                            u.status === 'ACTIVE'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : u.status === 'LOCKED'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : u.status === 'SUSPENDED'
                              ? 'bg-amber-50 text-amber-700 border-amber-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full mr-1.5 ${
                              u.status === 'ACTIVE'
                                ? 'bg-emerald-500'
                                : u.status === 'LOCKED'
                                ? 'bg-rose-500 animate-pulse'
                                : u.status === 'SUSPENDED'
                                ? 'bg-amber-500'
                                : 'bg-slate-400'
                            }`}
                          />
                          {formatStatusLabel(u.status)}
                        </span>
                      </td>

                      {/* Failed Attempts */}
                      <td className="px-4 py-3.5 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md font-mono text-xs font-semibold ${
                            u.failedLoginAttempts >= 5
                              ? 'bg-rose-100 text-rose-800 border border-rose-300'
                              : u.failedLoginAttempts > 0
                              ? 'bg-amber-100 text-amber-800 border border-amber-200'
                              : 'text-slate-500'
                          }`}
                        >
                          {u.failedLoginAttempts} / 5
                        </span>
                      </td>

                      {/* Lock Status */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {locked ? (
                          <div className="flex items-center gap-1.5 text-rose-700 font-semibold bg-rose-50 px-2 py-1 rounded-md border border-rose-200 inline-flex text-[11px]">
                            <Lock className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                            <span>Locked ({remMinutes}m left)</span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 text-emerald-700 text-[11px] font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                            <span>Normal / Unlocked</span>
                          </div>
                        )}
                        {u.forcePasswordChange && (
                          <div className="text-[10px] text-amber-600 font-semibold mt-0.5 flex items-center gap-1">
                            <Key className="w-3 h-3" />
                            <span>Reset on next login</span>
                          </div>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Unlock Account button */}
                          {locked ? (
                            <button
                              onClick={() => handleOpenUnlock(u)}
                              title="Unlock this temporarily locked account"
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded-lg shadow-2xs transition-all cursor-pointer animate-pulse"
                            >
                              <Unlock className="w-3.5 h-3.5" />
                              <span>Unlock</span>
                            </button>
                          ) : (
                            <button
                              disabled
                              title="Account is not locked"
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-400 bg-slate-100 rounded-lg opacity-60 cursor-not-allowed"
                            >
                              <Unlock className="w-3.5 h-3.5" />
                              <span>Unlock</span>
                            </button>
                          )}

                          {/* Reset Password button */}
                          <button
                            onClick={() => handleOpenReset(u)}
                            title="Reset employee password and issue temporary credentials"
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg shadow-2xs transition-all cursor-pointer"
                          >
                            <Key className="w-3.5 h-3.5" />
                            <span>Reset Password</span>
                          </button>

                          {/* Security History button */}
                          <button
                            onClick={() => handleOpenHistory(u)}
                            title="View security audit trail for this user"
                            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg border border-slate-200 transition-colors cursor-pointer"
                          >
                            <History className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {totalPages > 1 && (
          <div className="p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <div>
              Page {currentPage} of {totalPages}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                Previous
              </button>
              <button
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ========================================================== */}
      {/* MODAL 1: RESET PASSWORD                                    */}
      {/* ========================================================== */}
      {isResetModalOpen && selectedUser && (
        <Modal
          isOpen={isResetModalOpen}
          onClose={() => {
            if (!submittingReset) {
              setIsResetModalOpen(false);
              setRevealedTempPassword(null);
            }
          }}
          title="Administrative Password Reset"
          size="md"
        >
          {revealedTempPassword ? (
            // Success Screen: Temporary Password Revealed (Shown Once)
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900">
                <div className="flex items-center gap-2 font-bold text-sm text-emerald-800 mb-1">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  <span>Temporary Password Issued Successfully</span>
                </div>
                <p className="text-xs text-emerald-700 leading-relaxed">
                  The account password for <strong>{selectedUser.fullName || selectedUser.email}</strong> has been updated. All previously active sessions have been immediately revoked.
                </p>
              </div>

              <div className="bg-slate-900 text-white p-4 rounded-xl border border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                    One-Time Temporary Password
                  </span>
                  <span className="text-[10px] text-amber-400 font-bold bg-amber-950 px-2 py-0.5 rounded border border-amber-700">
                    Will Not Be Shown Again
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3 bg-slate-950 p-3 rounded-lg border border-slate-800">
                  <span className="font-mono text-base font-bold text-indigo-300 tracking-wider select-all break-all">
                    {revealedTempPassword}
                  </span>
                  <button
                    onClick={() => copyToClipboard(revealedTempPassword)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-md text-xs font-bold transition-all shrink-0 cursor-pointer"
                  >
                    {copiedPassword ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="leading-relaxed">
                  <strong className="block font-semibold">Security Protocol Notice:</strong>
                  Deliver this temporary credential to the employee via an approved secure channel (in person, company phone, or corporate encrypted chat). The employee will be forced to change this password on their next login.
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsResetModalOpen(false);
                    setRevealedTempPassword(null);
                  }}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-bold cursor-pointer"
                >
                  Close & Done
                </button>
              </div>
            </div>
          ) : (
            // Form Screen: Configure Reset
            <form onSubmit={handleSubmitReset} className="space-y-4 text-xs">
              {/* Employee Summary Card */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Employee Name:</span>
                  <span className="font-bold text-slate-900">{selectedUser.fullName || 'Not Linked'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Employee ID:</span>
                  <span className="font-mono font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded">
                    {selectedUser.employeeCode || 'N/A'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Corporate Email:</span>
                  <span className="font-mono text-slate-800">{selectedUser.email}</span>
                </div>
              </div>

              {resetError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{resetError}</span>
                </div>
              )}

              {/* Mode Selection */}
              <div>
                <label className="block font-semibold text-slate-700 mb-2">Temporary Password Method</label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setResetMode('AUTO')}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                      resetMode === 'AUTO'
                        ? 'border-indigo-600 bg-indigo-50/70 text-indigo-950 ring-1 ring-indigo-500'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <Sparkles className="w-4 h-4 text-indigo-600 mt-0.5 shrink-0" />
                    <div>
                      <span className="font-bold block text-xs">Generate Automatically</span>
                      <span className="text-[11px] text-slate-500">14-char secure random string</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setResetMode('MANUAL')}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                      resetMode === 'MANUAL'
                        ? 'border-indigo-600 bg-indigo-50/70 text-indigo-950 ring-1 ring-indigo-500'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <Key className="w-4 h-4 text-indigo-600 mt-0.5 shrink-0" />
                    <div>
                      <span className="font-bold block text-xs">Set Manually</span>
                      <span className="text-[11px] text-slate-500">Enter custom temporary password</span>
                    </div>
                  </button>
                </div>
              </div>

              {/* Manual Password Inputs */}
              {resetMode === 'MANUAL' && (
                <div className="space-y-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1" htmlFor="manual-pw">
                      New Temporary Password (min 12 characters)
                    </label>
                    <div className="relative">
                      <input
                        id="manual-pw"
                        type={showManualPassword ? 'text' : 'password'}
                        value={manualPassword}
                        onChange={(e) => setManualPassword(e.target.value)}
                        placeholder="Enter temporary password"
                        required
                        className="w-full px-3 py-2 pr-9 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                      />
                      <button
                        type="button"
                        onClick={() => setShowManualPassword((p) => !p)}
                        className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        {showManualPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1" htmlFor="confirm-pw">
                      Confirm Temporary Password
                    </label>
                    <input
                      id="confirm-pw"
                      type={showManualPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter temporary password"
                      required
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                    />
                  </div>
                </div>
              )}

              {/* Force Password Change Checkbox */}
              <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-50/60 border border-amber-200/80">
                <input
                  type="checkbox"
                  id="force-change"
                  checked={forcePasswordChange}
                  onChange={(e) => setForcePasswordChange(e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500 mt-0.5 cursor-pointer"
                />
                <label htmlFor="force-change" className="text-xs text-amber-900 cursor-pointer">
                  <strong className="block font-semibold">Require password change at next login</strong>
                  <span className="text-[11px] text-amber-800">
                    The employee will be blocked from accessing HRMS modules until they establish their private permanent password.
                  </span>
                </label>
              </div>

              {/* Administrative Remarks */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Administrative Remarks / Reason (Optional)
                </label>
                <input
                  type="text"
                  value={resetRemarks}
                  onChange={(e) => setResetRemarks(e.target.value)}
                  placeholder="e.g. Employee requested reset via IT ticket #1049"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                />
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  disabled={submittingReset}
                  onClick={() => setIsResetModalOpen(false)}
                  className="px-3.5 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-100 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingReset}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {submittingReset ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Processing Reset...</span>
                    </>
                  ) : (
                    <>
                      <Key className="w-3.5 h-3.5" />
                      <span>Confirm & Reset Password</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </Modal>
      )}

      {/* ========================================================== */}
      {/* MODAL 2: UNLOCK ACCOUNT                                    */}
      {/* ========================================================== */}
      {isUnlockModalOpen && selectedUser && (
        <Modal
          isOpen={isUnlockModalOpen}
          onClose={() => !submittingUnlock && setIsUnlockModalOpen(false)}
          title="Unlock Employee Account"
          size="sm"
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5">
              <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <strong className="block text-rose-900 font-semibold">Account Lockout Confirmation</strong>
                <span className="text-rose-800 leading-relaxed">
                  This account was locked after reaching 5 consecutive failed login attempts. Unlocking will clear the lock timer and reset failed attempts immediately.
                </span>
              </div>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">Employee:</span>
                <span className="font-bold text-slate-800">{selectedUser.fullName || selectedUser.email}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Corporate Email:</span>
                <span className="font-mono text-slate-800">{selectedUser.email}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Failed Attempts:</span>
                <span className="font-semibold text-rose-700">{selectedUser.failedLoginAttempts} / 5</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Lock Expiry:</span>
                <span className="font-medium text-slate-700">
                  {selectedUser.lockedUntil ? new Date(selectedUser.lockedUntil).toLocaleTimeString() : 'Immediate'}
                </span>
              </div>
            </div>

            <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-[11px] leading-relaxed">
              <strong>Notice:</strong> The employee's existing password will be preserved and remains unchanged. They can sign in immediately using their current credentials.
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Unlock Remarks / Reason (Optional)
              </label>
              <input
                type="text"
                value={unlockRemarks}
                onChange={(e) => setUnlockRemarks(e.target.value)}
                placeholder="e.g. Employee verified identity with HR Department"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-rose-500 focus:outline-hidden"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                disabled={submittingUnlock}
                onClick={() => setIsUnlockModalOpen(false)}
                className="px-3.5 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-100 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submittingUnlock}
                onClick={handleSubmitUnlock}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {submittingUnlock ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Unlocking...</span>
                  </>
                ) : (
                  <>
                    <Unlock className="w-3.5 h-3.5" />
                    <span>Confirm Unlock</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* ========================================================== */}
      {/* MODAL 3: SECURITY AUDIT HISTORY                            */}
      {/* ========================================================== */}
      {isHistoryModalOpen && selectedUser && (
        <Modal
          isOpen={isHistoryModalOpen}
          onClose={() => setIsHistoryModalOpen(false)}
          title={`Security History: ${selectedUser.fullName || selectedUser.email}`}
          size="lg"
        >
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-700">
              <div>
                <span className="font-bold text-slate-900 block">{selectedUser.fullName || 'Unnamed'}</span>
                <span className="text-[11px] font-mono text-slate-500">{selectedUser.email}</span>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-slate-500 block">Current Status</span>
                <span className="font-bold text-indigo-700">{formatStatusLabel(selectedUser.status)}</span>
              </div>
            </div>

            {/* Modal Tabs */}
            <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
              <button
                type="button"
                onClick={() => setHistoryModalTab('logins')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  historyModalTab === 'logins'
                    ? 'bg-indigo-600 text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <span>Login Attempts</span>
                <span className={`ml-1.5 px-1.5 py-0.2 rounded-full text-[10px] ${
                  historyModalTab === 'logins' ? 'bg-indigo-700 text-white' : 'bg-slate-200 text-slate-700'
                }`}>
                  {loginHistory.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setHistoryModalTab('adminActions')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  historyModalTab === 'adminActions'
                    ? 'bg-indigo-600 text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <span>Admin Actions</span>
                <span className={`ml-1.5 px-1.5 py-0.2 rounded-full text-[10px] ${
                  historyModalTab === 'adminActions' ? 'bg-indigo-700 text-white' : 'bg-slate-200 text-slate-700'
                }`}>
                  {securityHistory.length}
                </span>
              </button>
            </div>

            {loadingHistory ? (
              <div className="p-8 text-center text-slate-500">
                <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-600" />
                <span>Loading security audit trail...</span>
              </div>
            ) : historyModalTab === 'logins' ? (
              loginHistory.length === 0 ? (
                <div className="p-8 text-center text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
                  <History className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <span>No login attempts recorded for this user yet.</span>
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl overflow-hidden max-h-96 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 text-slate-600 font-semibold text-[11px] uppercase tracking-wider sticky top-0">
                      <tr>
                        <th className="px-3.5 py-2.5">Date & Time</th>
                        <th className="px-3.5 py-2.5">Status</th>
                        <th className="px-3.5 py-2.5">Client IP</th>
                        <th className="px-3.5 py-2.5">Device & Browser</th>
                        <th className="px-3.5 py-2.5">Details / Remarks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {loginHistory.map((item) => {
                        const isSuccess = item.status === 'SUCCESS';
                        const isFailed = item.status === 'FAILED';
                        const isLocked = item.status === 'LOCKED';
                        return (
                          <tr key={item.id} className="hover:bg-slate-50">
                            <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                              {item.createdAt ? new Date(item.createdAt).toLocaleString() : 'N/A'}
                            </td>
                            <td className="px-3.5 py-2.5 whitespace-nowrap">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  isSuccess
                                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                    : isFailed
                                    ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                    : isLocked
                                    ? 'bg-amber-100 text-amber-800 border border-amber-200'
                                    : 'bg-blue-100 text-blue-800 border border-blue-200'
                                }`}
                              >
                                {formatStatusLabel(item.status)}
                              </span>
                            </td>
                            <td className="px-3.5 py-2.5 font-mono text-[11px] text-indigo-900 font-semibold whitespace-nowrap">
                              {item.ipAddress || '127.0.0.1'}
                            </td>
                            <td className="px-3.5 py-2.5 text-slate-600 max-w-[200px] truncate text-[11px]">
                              {item.userAgent || 'Desktop Browser'}
                            </td>
                            <td className="px-3.5 py-2.5 text-slate-700 text-[11px]">
                              {item.failureReason ? (
                                <span className="text-rose-700 font-medium">{item.failureReason}</span>
                              ) : isSuccess ? (
                                <span className="text-emerald-700 font-medium">Session Authenticated</span>
                              ) : (
                                <span>—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )
            ) : securityHistory.length === 0 ? (
              <div className="p-8 text-center text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
                <History className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <span>No administrative password resets or unlock actions recorded for this user yet.</span>
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl overflow-hidden max-h-96 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-600 font-semibold text-[11px] uppercase tracking-wider sticky top-0">
                    <tr>
                      <th className="px-3.5 py-2.5">Date & Time</th>
                      <th className="px-3.5 py-2.5">Action</th>
                      <th className="px-3.5 py-2.5">Administrator</th>
                      <th className="px-3.5 py-2.5">Result & Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {securityHistory.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50">
                        <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                          {new Date(item.performedAt).toLocaleString()}
                        </td>

                        <td className="px-3.5 py-2.5 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              item.action === 'PASSWORD_RESET'
                                ? 'bg-amber-100 text-amber-800 border border-amber-200'
                                : item.action === 'ACCOUNT_UNLOCK' || item.action === 'ACCOUNT_UNLOCKED'
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {formatActionLabel(item.action)}
                          </span>
                        </td>

                        <td className="px-3.5 py-2.5">
                          {item.performedBy ? (
                            <div>
                              <span className="font-semibold text-slate-900 block">{item.performedBy.fullName}</span>
                              <span className="font-mono text-[10px] text-slate-500">{item.performedBy.email}</span>
                            </div>
                          ) : (
                            <span className="text-slate-400 italic">System Auto</span>
                          )}
                        </td>

                        <td className="px-3.5 py-2.5 text-slate-700">
                          <div>
                            <span className="font-semibold text-emerald-700">
                              {formatStatusLabel(item.details?.result || 'SUCCESS')}
                            </span>
                            {item.details?.remarks && (
                              <p className="text-[11px] text-slate-600 mt-0.5">{item.details.remarks}</p>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex justify-end pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setIsHistoryModalOpen(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
