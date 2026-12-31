import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { Modal } from '../common/Modal.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { isEmployeeProfileLocked } from '../../utils/employeeProfileLock.ts';
import { LeaveType, LeaveYear, LeaveCycleType } from '../../types/leave.ts';
import {
  Calendar,
  Users,
  User,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
} from 'lucide-react';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface AllocateLeaveModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  preselectedEmployeeId?: string;
}

interface LeaveTypeAllocationRow {
  leaveTypeId: string;
  leaveCode: string;
  leaveName: string;
  paidOrUnpaid: string;
  applicableGender: string;
  selected: boolean;
  entitledDays: string;
}

function getPreviewBounds(cycleType: LeaveCycleType) {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;

  if (cycleType === 'FISCAL_YEAR') {
    const startYear = month >= 7 ? year : year - 1;
    const endYear = startYear + 1;
    return {
      yearCode: `FY-${startYear}-${String(endYear).slice(-2)}`,
      yearName: `Fiscal Year ${startYear}–${endYear} (Jul – Jun)`,
      startDate: `${startYear}-07-01`,
      endDate: `${endYear}-06-30`,
    };
  }

  return {
    yearCode: `LY-${year}`,
    yearName: `Calendar Year ${year} (Jan – Dec)`,
    startDate: `${year}-01-01`,
    endDate: `${year}-12-31`,
  };
}

export const AllocateLeaveModal: React.FC<AllocateLeaveModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  preselectedEmployeeId,
}) => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [leaveYears, setLeaveYears] = useState<LeaveYear[]>([]);
  const [allocationRows, setAllocationRows] = useState<LeaveTypeAllocationRow[]>([]);

  const [leaveCycleType, setLeaveCycleType] = useState<LeaveCycleType>('CALENDAR_YEAR');
  const [saveCycleAsCompanyDefault, setSaveCycleAsCompanyDefault] = useState(true);
  const [targetScope, setTargetScope] = useState<'SINGLE' | 'ALL'>('SINGLE');
  const [employeeId, setEmployeeId] = useState(preselectedEmployeeId || '');
  const [prorateByJoiningDate, setProrateByJoiningDate] = useState(true);
  const [remarks, setRemarks] = useState('');

  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (preselectedEmployeeId) {
      setEmployeeId(preselectedEmployeeId);
      setTargetScope('SINGLE');
    }

    const loadData = async () => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
        const activeEmpParam = compParam ? `${compParam}&activeOnly=true` : '?activeOnly=true';
        const [empRes, typesRes, settingsRes, yearsRes] = await Promise.all([
          authFetch(`/api/employees${activeEmpParam}`),
          authFetch(`/api/leave/types${compParam}`),
          authFetch(`/api/leave/settings${compParam}`),
          authFetch(`/api/leave/years${compParam}`),
        ]);

        if (empRes.ok) {
          const empData = await empRes.json();
          const emps = (empData.employees || empData || []).filter(
            (e: any) => !isEmployeeProfileLocked(e)
          );
          setEmployeesList(emps);
          if (!preselectedEmployeeId) {
            setEmployeeId((prev) =>
              prev && emps.some((e: any) => e.id === prev) ? prev : emps[0]?.id || ''
            );
          } else if (!emps.some((e: any) => e.id === preselectedEmployeeId)) {
            setEmployeeId('');
          }
        }

        if (typesRes.ok) {
          const typesData = await typesRes.json();
          const activeTypes: LeaveType[] = (typesData.leaveTypes || []).filter((t: LeaveType) => t.active);
          setAllocationRows(
            activeTypes.map((t) => {
              const quotaNum = Number(t.annualQuota || 0);
              return {
                leaveTypeId: t.id,
                leaveCode: t.leaveCode,
                leaveName: t.leaveName,
                paidOrUnpaid: t.paidOrUnpaid,
                applicableGender: t.applicableGender || 'ALL',
                selected: quotaNum > 0,
                entitledDays: String(quotaNum),
              };
            })
          );
        }

        if (settingsRes.ok) {
          const settingsData = await settingsRes.json();
          if (settingsData.leaveCycleType === 'FISCAL_YEAR' || settingsData.leaveCycleType === 'CALENDAR_YEAR') {
            setLeaveCycleType(settingsData.leaveCycleType);
          }
        }

        if (yearsRes.ok) {
          const yearsData = await yearsRes.json();
          setLeaveYears(yearsData.years || []);
        }
      } catch (err) {
        console.error('Error loading leave allocation prerequisites:', err);
        setErrorMsg('Failed to load employees and leave types.');
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [isOpen, selectedCompany, preselectedEmployeeId]);

  const fiscalPreview = useMemo(() => getPreviewBounds('FISCAL_YEAR'), []);
  const calendarPreview = useMemo(() => getPreviewBounds('CALENDAR_YEAR'), []);

  // Prefer matching existing open leave year when one exists for the selected cycle
  const matchingOpenYear = useMemo(() => {
    const desiredStartMonth = leaveCycleType === 'FISCAL_YEAR' ? 7 : 1;
    return (
      leaveYears.find(
        (y) => y.status === 'OPEN' && Number(String(y.startDate).split('-')[1]) === desiredStartMonth
      ) || null
    );
  }, [leaveYears, leaveCycleType]);

  const activePreview = matchingOpenYear
    ? {
        yearCode: matchingOpenYear.yearCode,
        yearName: matchingOpenYear.yearName,
        startDate: matchingOpenYear.startDate,
        endDate: matchingOpenYear.endDate,
        isExisting: true,
      }
    : {
        ...(leaveCycleType === 'FISCAL_YEAR' ? fiscalPreview : calendarPreview),
        isExisting: false,
      };

  const selectedAllocations = allocationRows.filter((r) => r.selected && Number(r.entitledDays) >= 0);

  const handleToggleRow = (id: string) => {
    setAllocationRows((prev) =>
      prev.map((r) => (r.leaveTypeId === id ? { ...r, selected: !r.selected } : r))
    );
  };

  const handleQuotaChange = (id: string, value: string) => {
    setAllocationRows((prev) =>
      prev.map((r) => (r.leaveTypeId === id ? { ...r, entitledDays: value } : r))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!selectedCompany) {
      setErrorMsg('Please select a company context first.');
      return;
    }

    if (targetScope === 'SINGLE' && !employeeId) {
      setErrorMsg('Please select an employee.');
      return;
    }

    if (selectedAllocations.length === 0) {
      setErrorMsg('Select at least one leave type to allow quota.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authFetch('/api/leave/entitlements/allocate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompany.id,
          leaveCycleType,
          leaveYearId: matchingOpenYear?.id || null,
          employeeId: targetScope === 'SINGLE' ? employeeId : null,
          applyToAllEmployees: targetScope === 'ALL',
          allocations: selectedAllocations.map((a) => ({
            leaveTypeId: a.leaveTypeId,
            entitledDays: Number(a.entitledDays || 0),
          })),
          prorateByJoiningDate,
          saveCycleAsCompanyDefault,
          remarks: remarks.trim() || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to allocate leave quotas.');
        return;
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      console.error('Allocation submit error:', err);
      setErrorMsg(err.message || 'Network error while saving leave quotas.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Allow / Allocate Leave Quotas"
      subtitle="Assign annual leave entitlements and specify whether the company allocates leave quotas by Fiscal Year (July – June) or Calendar Year (January – December)."
      maxWidth="3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5 text-xs text-slate-700">
        {errorMsg && (
          <div className="flex items-center gap-2 p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Section 1: Leave Quota Year Basis */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="font-semibold text-slate-800 flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-blue-600" />
              Company Leave Quota Year Basis <span className="text-rose-500">*</span>
            </label>
            <span className="text-[11px] text-slate-500 font-mono tabular-nums">
              {activePreview.yearCode}: {formatDate(activePreview.startDate)} to {formatDate(activePreview.endDate)}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setLeaveCycleType('FISCAL_YEAR')}
              className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                leaveCycleType === 'FISCAL_YEAR'
                  ? 'bg-blue-50 border-blue-600 ring-1 ring-blue-600'
                  : 'bg-white border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 text-sm">Fiscal Year (July – June)</span>
                {leaveCycleType === 'FISCAL_YEAR' && (
                  <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                )}
              </div>
              <p className="text-[11px] text-slate-600 mt-1">
                All annual leave quotas run from <strong>1 July</strong> to <strong>30 June</strong>.
              </p>
              <div className="text-[11px] font-mono text-slate-500 mt-1.5 tabular-nums">
                {fiscalPreview.yearCode} ({formatDate(fiscalPreview.startDate)} → {formatDate(fiscalPreview.endDate)})
              </div>
            </button>

            <button
              type="button"
              onClick={() => setLeaveCycleType('CALENDAR_YEAR')}
              className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                leaveCycleType === 'CALENDAR_YEAR'
                  ? 'bg-blue-50 border-blue-600 ring-1 ring-blue-600'
                  : 'bg-white border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 text-sm">Calendar Year (January – December)</span>
                {leaveCycleType === 'CALENDAR_YEAR' && (
                  <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                )}
              </div>
              <p className="text-[11px] text-slate-600 mt-1">
                All annual leave quotas run from <strong>1 January</strong> to <strong>31 December</strong>.
              </p>
              <div className="text-[11px] font-mono text-slate-500 mt-1.5 tabular-nums">
                {calendarPreview.yearCode} ({formatDate(calendarPreview.startDate)} → {formatDate(calendarPreview.endDate)})
              </div>
            </button>
          </div>

          <label className="flex items-center gap-2 pt-0.5 cursor-pointer text-slate-600">
            <input
              type="checkbox"
              checked={saveCycleAsCompanyDefault}
              onChange={(e) => setSaveCycleAsCompanyDefault(e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <span>
              Mark <strong>{leaveCycleType === 'FISCAL_YEAR' ? 'Fiscal Year (July – June)' : 'Calendar Year (January – December)'}</strong> as{' '}
              <strong>{selectedCompany?.companyName || 'this company'}</strong>&apos;s default leave quota policy
            </span>
          </label>
        </div>

        {/* Section 2: Target Employee(s) & Proration */}
        <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-800">
                <input
                  type="radio"
                  name="targetScope"
                  checked={targetScope === 'SINGLE'}
                  onChange={() => setTargetScope('SINGLE')}
                  className="text-blue-600 focus:ring-blue-500"
                />
                <User className="w-3.5 h-3.5 text-slate-500" />
                Specific Employee
              </label>

              <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-800">
                <input
                  type="radio"
                  name="targetScope"
                  checked={targetScope === 'ALL'}
                  onChange={() => setTargetScope('ALL')}
                  className="text-blue-600 focus:ring-blue-500"
                />
                <Users className="w-3.5 h-3.5 text-slate-500" />
                All Active Employees ({employeesList.length})
              </label>
            </div>

            <label className="flex items-center gap-2 cursor-pointer text-slate-700">
              <input
                type="checkbox"
                checked={prorateByJoiningDate}
                onChange={(e) => setProrateByJoiningDate(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>Prorate by joining date within {leaveCycleType === 'FISCAL_YEAR' ? 'Jul–Jun' : 'Jan–Dec'}</span>
            </label>
          </div>

          {targetScope === 'SINGLE' && (
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Employee <span className="text-rose-500">*</span>
              </label>
              <EmployeeSearchSelect
                employees={employeesList}
                value={employeeId}
                onChange={(val) => setEmployeeId(val)}
                placeholder="Search employee by ID or name..."
                required
              />
            </div>
          )}
        </div>

        {/* Section 3: Leave Types & Quotas */}
        <div className="border border-slate-200 rounded-xl overflow-hidden">
          <div className="bg-slate-50 px-3.5 py-2.5 border-b border-slate-200 flex items-center justify-between">
            <span className="font-bold text-slate-800 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-blue-600" />
              Allowed Leave Types &amp; Annual Quotas
            </span>
            <span className="text-[11px] text-slate-500 tabular-nums">
              {selectedAllocations.length} of {allocationRows.length} selected
            </span>
          </div>

          {loading ? (
            <div className="p-6 text-center text-slate-400">Loading leave types...</div>
          ) : allocationRows.length === 0 ? (
            <div className="p-6 text-center text-slate-400">
              No active leave types configured for this company. Create Leave Types first or initialize defaults from the Dashboard.
            </div>
          ) : (
            <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
              {allocationRows.map((row) => (
                <div
                  key={row.leaveTypeId}
                  className={`px-3.5 py-2.5 flex items-center justify-between gap-4 ${
                    row.selected ? 'bg-white' : 'bg-slate-50/50 opacity-70'
                  }`}
                >
                  <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-0">
                    <input
                      type="checkbox"
                      checked={row.selected}
                      onChange={() => handleToggleRow(row.leaveTypeId)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <div className="truncate">
                      <span className="font-semibold text-slate-900">{row.leaveName}</span>
                      <span className="ml-2 font-mono text-[11px] text-slate-400">{row.leaveCode}</span>
                      <span className="ml-2 text-[10px] text-slate-500 uppercase">
                        · {formatStatusLabel(row.paidOrUnpaid)}
                        {row.applicableGender !== 'ALL' ? ` · ${row.applicableGender} ONLY` : ''}
                      </span>
                    </div>
                  </label>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      disabled={!row.selected}
                      value={row.entitledDays}
                      onChange={(e) => handleQuotaChange(row.leaveTypeId, e.target.value)}
                      className="w-20 px-2.5 py-1.5 border border-slate-300 rounded-lg text-right font-semibold tabular-nums disabled:bg-slate-100"
                    />
                    <span className="text-[11px] text-slate-500 w-8">days</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Remarks */}
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Allocation Remarks (Optional)</label>
          <input
            type="text"
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder={`e.g. Annual quota allocated per ${leaveCycleType === 'FISCAL_YEAR' ? 'July–June Fiscal Year' : 'Jan–Dec Calendar Year'} policy`}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-lg font-medium cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || loading || selectedAllocations.length === 0}
            className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white rounded-lg font-semibold shadow-sm cursor-pointer disabled:cursor-not-allowed"
          >
            {submitting
              ? 'Allocating Quotas...'
              : targetScope === 'ALL'
              ? `Allow Quotas for All Active Employees`
              : `Allow Quotas for Employee`}
          </button>
        </div>
      </form>
    </Modal>
  );
};
