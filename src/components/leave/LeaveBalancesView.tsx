import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { LeaveCycleType, LeaveYear } from '../../types/leave.ts';
import { ApplyLeaveModal } from './ApplyLeaveModal.tsx';
import { AllocateLeaveModal } from './AllocateLeaveModal.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import {
  computeEntitlementSummary,
  formatLeaveDays,
} from '../../utils/leaveBalanceCalculations.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import {
  User,
  Plus,
  Calendar,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import { formatStatusLabel } from '../../utils/uiLabels.ts';
import { isEmployeeProfileLocked } from '../../utils/employeeProfileLock.ts';

export const LeaveBalancesView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('');
  const [employeeData, setEmployeeData] = useState<any | null>(null);
  const [activeLeaveYear, setActiveLeaveYear] = useState<LeaveYear | null>(null);
  const [leaveCycleType, setLeaveCycleType] = useState<LeaveCycleType>('CALENDAR_YEAR');
  const [balances, setBalances] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [reconciling, setReconciling] = useState(false);
  const [reconcileNotice, setReconcileNotice] = useState<string | null>(null);
  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);
  const [isAllocateModalOpen, setIsAllocateModalOpen] = useState(false);

  // Fetch employees list
  useEffect(() => {
    const fetchEmployees = async () => {
      try {
        const empQuery = selectedCompany
          ? `?companyId=${selectedCompany.id}&activeOnly=true`
          : '?activeOnly=true';
        const res = await authFetch(`/api/employees${empQuery}`);
        if (res.ok) {
          const data = await res.json();
          const emps = (data.employees || data || []).filter(
            (e: any) => !isEmployeeProfileLocked(e)
          );
          setEmployeesList(emps);
          if (emps.length > 0) {
            setSelectedEmployeeId((prev) =>
              emps.some((e: any) => e.id === prev) ? prev : emps[0].id
            );
          } else {
            setSelectedEmployeeId('');
            setEmployeeData(null);
            setBalances([]);
          }
        }
      } catch (err) {
        console.error('Error fetching employees:', err);
      }
    };

    fetchEmployees();
  }, [selectedCompany]);

  const fetchBalances = useCallback(async (empId: string) => {
    if (!empId) return;
    setLoading(true);
    try {
      const res = await authFetch(`/api/leave/balances/employee/${empId}`);
      if (res.ok) {
        const data = await res.json();
        setEmployeeData(data.employee);
        setActiveLeaveYear(data.leaveYear || null);
        if (data.leaveCycleType === 'FISCAL_YEAR' || data.leaveCycleType === 'CALENDAR_YEAR') {
          setLeaveCycleType(data.leaveCycleType);
        }
        setBalances(data.balances || []);
      }
    } catch (err) {
      console.error('Error fetching balances:', err);
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    if (!selectedEmployeeId) return;
    setReconcileNotice(null);
    fetchBalances(selectedEmployeeId);
  }, [selectedEmployeeId, fetchBalances]);

  const handleReconcileBalances = async () => {
    if (!selectedEmployeeId) return;
    setReconciling(true);
    setReconcileNotice(null);
    try {
      const res = await authFetch('/api/leave/entitlements/reconcile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId: selectedEmployeeId,
          leaveYearId: activeLeaveYear?.id || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setReconcileNotice(data.message || 'Leave balances reconciled.');
        await fetchBalances(selectedEmployeeId);
      } else {
        setReconcileNotice(data.error || 'Failed to reconcile leave balances.');
      }
    } catch (err: any) {
      setReconcileNotice(err?.message || 'Failed to reconcile leave balances.');
    } finally {
      setReconciling(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Employee Selector */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Employee Leave Balances Matrix</h2>
          <p className="text-xs text-slate-500">
            Interactive balance card per leave type with consumed vs available quota breakdown.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-slate-400" />
            <div className="min-w-64">
              <EmployeeSearchSelect
                employees={employeesList}
                value={selectedEmployeeId}
                onChange={(val) => setSelectedEmployeeId(val)}
                placeholder="Search employee by ID or name..."
                size="sm"
              />
            </div>
          </div>

          <button
            onClick={handleReconcileBalances}
            disabled={reconciling || !selectedEmployeeId}
            className="px-3.5 py-2 border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${reconciling ? 'animate-spin' : ''}`} />
            {reconciling ? 'Syncing...' : 'Sync Balances'}
          </button>

          <button
            onClick={() => setIsAllocateModalOpen(true)}
            className="px-3.5 py-2 border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" /> Allow / Allocate Leaves
          </button>

          <button
            onClick={() => setIsApplyModalOpen(true)}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Apply for Employee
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

      {/* Selected Employee Summary Card */}
      {employeeData && (
        <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-lg">
              {employeeData.fullName?.charAt(0) || 'E'}
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">{employeeData.fullName}</h3>
              <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-500 mt-0.5">
                <span className="font-mono">{employeeData.employeeId}</span>
                <span>•</span>
                <span>Joined: {formatDate(employeeData.joiningDate)}</span>
                <span>•</span>
                <span className="inline-flex items-center gap-1 text-slate-700 font-medium">
                  <Calendar className="w-3.5 h-3.5 text-blue-600" />
                  {leaveCycleType === 'FISCAL_YEAR' ? 'Fiscal Year (Jul – Jun)' : 'Calendar Year (Jan – Dec)'}
                  {activeLeaveYear && (
                    <span className="font-mono text-slate-500 ml-1 tabular-nums">
                      [{activeLeaveYear.yearCode}: {formatDate(activeLeaveYear.startDate)} → {formatDate(activeLeaveYear.endDate)}]
                    </span>
                  )}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs bg-slate-50 px-4 py-2.5 rounded-xl border border-slate-100 tabular-nums">
            <div>
              <span className="text-slate-400 block text-[11px]">Total Leave Types</span>
              <span className="font-bold text-slate-800 text-sm">{balances.length} Types</span>
            </div>
            <div className="h-6 w-px bg-slate-200" />
            <div>
              <span className="text-slate-400 block text-[11px]">Total Available</span>
              <span className="font-bold text-blue-700 text-sm">
                {balances.reduce((acc, b) => acc + Number(b.availableBalance || 0), 0).toFixed(1)} Days
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Leave Quota Cards Grid */}
      {loading ? (
        <div className="py-16 text-center text-slate-400 text-sm">Loading balances...</div>
      ) : balances.length === 0 ? (
        <div className="p-8 text-center bg-white rounded-2xl border border-slate-200 text-slate-500 text-xs space-y-3">
          <p>No leave entitlement balances assigned for this employee in the current leave year.</p>
          <button
            onClick={() => setIsAllocateModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" /> Allow / Allocate Leaves for Employee
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 tabular-nums">
          {balances.map((b) => {
            const summary = computeEntitlementSummary(b);
            const closing = formatLeaveDays(summary.closingBalance);
            const consumed = formatLeaveDays(summary.consumed);
            const percentageUsed = summary.percentageUsed;
            const netAfterPending = formatLeaveDays(summary.availableAfterPending);

            return (
              <div
                key={b.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4 hover:shadow-md transition-shadow"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-white font-bold text-xs shadow-sm"
                      style={{ backgroundColor: b.colorCode || '#2563EB' }}
                    >
                      {b.leaveTypeName ? b.leaveTypeName.charAt(0).toUpperCase() : 'L'}
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 text-sm">{b.leaveTypeName}</h4>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">{formatStatusLabel(b.paidOrUnpaid)}</span>
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="text-2xl font-black text-slate-900">{closing}</span>
                    <span className="text-slate-400 text-xs ml-1">days left</span>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-slate-500 font-medium">
                    <span>Used: {consumed} days</span>
                    <span>{percentageUsed}% used</span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${percentageUsed}%`,
                        backgroundColor: b.colorCode || '#2563EB',
                      }}
                    />
                  </div>
                </div>

                {/* Detailed metrics grid */}
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-center text-xs">
                  <div className="bg-slate-50 p-2 rounded-lg">
                    <span className="text-slate-400 block text-[10px] uppercase">Opening</span>
                    <span className="font-bold text-slate-700">{b.openingBalance}</span>
                  </div>
                  <div className="bg-slate-50 p-2 rounded-lg">
                    <span className="text-slate-400 block text-[10px] uppercase">Accrued</span>
                    <span className="font-bold text-emerald-700">+{b.accrued}</span>
                  </div>
                  <div className="bg-slate-50 p-2 rounded-lg">
                    <span className="text-slate-400 block text-[10px] uppercase">Pending</span>
                    <span className="font-bold text-amber-600">{b.pendingApproval}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                  <span>Net after pending:</span>
                  <span className="font-bold text-blue-700">{netAfterPending} days</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Apply Modal */}
      <ApplyLeaveModal
        isOpen={isApplyModalOpen}
        onClose={() => setIsApplyModalOpen(false)}
        onSuccess={() => fetchBalances(selectedEmployeeId)}
        preselectedEmployeeId={selectedEmployeeId}
      />

      {/* Allow / Allocate Leaves Modal */}
      <AllocateLeaveModal
        isOpen={isAllocateModalOpen}
        onClose={() => setIsAllocateModalOpen(false)}
        onSuccess={() => fetchBalances(selectedEmployeeId)}
        preselectedEmployeeId={selectedEmployeeId}
      />
    </div>
  );
};
