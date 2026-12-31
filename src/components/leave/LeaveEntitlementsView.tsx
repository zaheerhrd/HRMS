import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { LeaveEntitlement, LeaveType, LeaveCycleType } from '../../types/leave.ts';
import { AllocateLeaveModal } from './AllocateLeaveModal.tsx';
import { isEmployeeProfileLocked } from '../../utils/employeeProfileLock.ts';
import {
  Search,
  Download,
  Plus,
  Calendar,
  RefreshCw,
} from 'lucide-react';

export const LeaveEntitlementsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [entitlements, setEntitlements] = useState<LeaveEntitlement[]>([]);
  const [types, setTypes] = useState<LeaveType[]>([]);
  const [leaveCycleType, setLeaveCycleType] = useState<LeaveCycleType>('CALENDAR_YEAR');
  const [loading, setLoading] = useState(true);
  const [reconciling, setReconciling] = useState(false);
  const [reconcileNotice, setReconcileNotice] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState('');
  const [showInactiveHistory, setShowInactiveHistory] = useState(false);
  const [isAllocateModalOpen, setIsAllocateModalOpen] = useState(false);

  const fetchEntitlements = async () => {
    setLoading(true);
    try {
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const entQuery = showInactiveHistory
        ? compParam
          ? `${compParam}&includeInactive=true`
          : '?includeInactive=true'
        : compParam;
      const [entRes, typesRes] = await Promise.all([
        authFetch(`/api/leave/entitlements${entQuery}`),
        authFetch(`/api/leave/types${compParam}`),
      ]);

      if (entRes.ok) {
        const data = await entRes.json();
        setEntitlements(data.entitlements || []);
        if (data.leaveCycleType === 'FISCAL_YEAR' || data.leaveCycleType === 'CALENDAR_YEAR') {
          setLeaveCycleType(data.leaveCycleType);
        }
      }
      if (typesRes.ok) {
        const data = await typesRes.json();
        setTypes(data.leaveTypes || []);
      }
    } catch (err) {
      console.error('Error fetching entitlements:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setReconcileNotice(null);
    fetchEntitlements();
  }, [selectedCompany, showInactiveHistory]);

  const handleReconcile = async () => {
    setReconciling(true);
    setReconcileNotice(null);
    try {
      const res = await authFetch('/api/leave/entitlements/reconcile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompany?.id || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setReconcileNotice(data.message || 'Leave balances reconciled.');
        await fetchEntitlements();
      } else {
        setReconcileNotice(data.error || 'Failed to reconcile leave balances.');
      }
    } catch (err: any) {
      setReconcileNotice(err?.message || 'Failed to reconcile leave balances.');
    } finally {
      setReconciling(false);
    }
  };

  const filtered = entitlements.filter((e) => {
    const matchesSearch =
      (e.employeeName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (e.employeeCode || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (e.leaveTypeName || '').toLowerCase().includes(searchTerm.toLowerCase());

    const matchesType = !selectedTypeFilter || e.leaveTypeId === selectedTypeFilter;
    return matchesSearch && matchesType;
  });

  const exportCSV = () => {
    const headers = [
      'Employee Code',
      'Employee Name',
      'Department',
      'Leave Year',
      'Period Start',
      'Period End',
      'Leave Type',
      'Entitled Quota',
      'Opening Balance',
      'Carried Forward',
      'Accrued',
      'Adjustments',
      'Consumed/Used',
      'Pending Approval',
      'Encashed',
      'Closing/Available Balance',
      'Net Available After Pending',
    ];

    const rows = filtered.map((e) => [
      `"${e.employeeCode || ''}"`,
      `"${e.employeeName || ''}"`,
      `"${e.departmentName || ''}"`,
      `"${e.leaveYearCode || ''}"`,
      `"${e.leaveYearStartDate || ''}"`,
      `"${e.leaveYearEndDate || ''}"`,
      `"${e.leaveTypeName || ''}"`,
      e.entitledDays,
      e.openingBalance,
      e.carriedForward,
      e.accrued,
      e.adjustment,
      e.consumed,
      e.pendingApproval,
      e.encashed,
      e.closingBalance,
      e.availableAfterPending,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Leave_Entitlements_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-lg font-bold text-slate-900">Employee Leave Entitlements</h2>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-700">
              <Calendar className="w-3 h-3 text-blue-600" />
              {leaveCycleType === 'FISCAL_YEAR'
                ? 'Fiscal Year Basis (July 1 – June 30)'
                : 'Calendar Year Basis (January 1 – December 31)'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Authoritative transactional balances: Opening + CF + Accrued + Adjustments − Consumed − Encashed = Available Balance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search employee or code..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-4 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-blue-500 w-48"
            />
          </div>

          <select
            value={selectedTypeFilter}
            onChange={(e) => setSelectedTypeFilter(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-blue-500"
          >
            <option value="">All Leave Types</option>
            {types.map((t) => (
              <option key={t.id} value={t.id}>
                {t.leaveName}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 px-2.5 py-2 border border-slate-300 rounded-xl text-xs bg-white text-slate-700 cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={showInactiveHistory}
              onChange={(e) => setShowInactiveHistory(e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            Show Inactive (History)
          </label>

          <button
            onClick={handleReconcile}
            disabled={reconciling}
            className="px-3.5 py-2 border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${reconciling ? 'animate-spin' : ''}`} />
            {reconciling ? 'Syncing...' : 'Reconcile Balances'}
          </button>

          <button
            onClick={exportCSV}
            className="px-3.5 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" /> Export CSV
          </button>

          <button
            onClick={() => setIsAllocateModalOpen(true)}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Allow / Allocate Leaves
          </button>
        </div>
      </div>

      {reconcileNotice && (
        <div className="px-4 py-2.5 rounded-xl border border-blue-200 bg-blue-50 text-blue-800 text-xs font-medium flex items-center justify-between">
          <span>{reconcileNotice}</span>
          <button
            onClick={() => setReconcileNotice(null)}
            className="text-blue-600 hover:text-blue-800 font-semibold ml-4 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600 tabular-nums">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 font-semibold uppercase text-[10px]">
              <tr>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Leave Year</th>
                <th className="px-4 py-3">Leave Type</th>
                <th className="px-3 py-3 text-center">Entitled</th>
                <th className="px-3 py-3 text-center">Opening</th>
                <th className="px-3 py-3 text-center">CF</th>
                <th className="px-3 py-3 text-center">Accrued</th>
                <th className="px-3 py-3 text-center">Adj (+/-)</th>
                <th className="px-3 py-3 text-center text-rose-600">Used</th>
                <th className="px-3 py-3 text-center text-amber-600">Pending</th>
                <th className="px-3 py-3 text-center">Encashed</th>
                <th className="px-4 py-3 text-center font-bold text-slate-900 bg-blue-50/50">Available</th>
                <th className="px-4 py-3 text-center font-bold text-blue-700 bg-blue-50/80">Net After Pending</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={13} className="px-4 py-8 text-center text-slate-400">
                    Loading entitlements...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={13} className="px-4 py-8 text-center text-slate-400">
                    No entitlements found for this filter. Click &ldquo;Allow / Allocate Leaves&rdquo; to assign quotas.
                  </td>
                </tr>
              ) : (
                filtered.map((e) => {
                  const isInactiveEmp = isEmployeeProfileLocked({
                    status: (e as any).employeeStatus,
                    employmentStatus: (e as any).employmentStatus,
                  });
                  return (
                  <tr key={e.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-slate-900">{e.employeeName}</span>
                        {isInactiveEmp && (
                          <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-slate-200 text-slate-600 rounded">
                            Inactive
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono">
                        {e.employeeCode} • {e.departmentName}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-mono font-semibold text-slate-800">{e.leaveYearCode || '—'}</div>
                      {e.leaveYearStartDate && e.leaveYearEndDate && (
                        <div className="text-[10px] text-slate-400 font-mono">
                          {e.leaveYearStartDate} → {e.leaveYearEndDate}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold text-white"
                        style={{ backgroundColor: e.colorCode || '#2563EB' }}
                      >
                        {e.leaveTypeName}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-center text-slate-700 font-medium">{e.entitledDays}</td>
                    <td className="px-3 py-3 text-center text-slate-500">{e.openingBalance}</td>
                    <td className="px-3 py-3 text-center text-slate-500">{e.carriedForward}</td>
                    <td className="px-3 py-3 text-center text-emerald-700 font-medium">+{e.accrued}</td>
                    <td className="px-3 py-3 text-center font-medium">
                      {Number(e.adjustment) > 0 ? (
                        <span className="text-emerald-600">+{e.adjustment}</span>
                      ) : Number(e.adjustment) < 0 ? (
                        <span className="text-rose-600">{e.adjustment}</span>
                      ) : (
                        '0.00'
                      )}
                    </td>
                    <td className="px-3 py-3 text-center text-rose-700 font-semibold">{e.consumed}</td>
                    <td className="px-3 py-3 text-center text-amber-600 font-semibold">{e.pendingApproval}</td>
                    <td className="px-3 py-3 text-center text-slate-500">{e.encashed}</td>
                    <td className="px-4 py-3 text-center font-bold text-slate-900 bg-blue-50/30 text-sm">
                      {e.closingBalance}
                    </td>
                    <td className="px-4 py-3 text-center font-bold text-blue-700 bg-blue-50/60 text-sm">
                      {e.availableAfterPending}
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <AllocateLeaveModal
        isOpen={isAllocateModalOpen}
        onClose={() => setIsAllocateModalOpen(false)}
        onSuccess={() => fetchEntitlements()}
      />
    </div>
  );
};
