import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  Building2,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  Filter,
  Layers,
  MapPin,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import * as XLSX from '../../utils/excelAdapter.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { isEmployeeProfileLocked } from '../../utils/employeeProfileLock.ts';
import { Modal } from '../common/Modal.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import {
  WEEKLY_OFF_SWAP_REASONS,
  SwapPreviewEmployeeItem,
  buildSwapExportRecords,
  formatSwapDayName,
  getSwapReasonLabel,
} from '../../utils/weeklyOffSwaps.ts';

type SwapScopeType = 'ALL' | 'DEPARTMENT' | 'SHIFT' | 'LOCATION' | 'EMPLOYEES';

interface SwapRecord {
  id: string;
  batchId: string;
  companyId: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  departmentId: string | null;
  departmentName: string;
  originalOffDate: string;
  substituteOffDate: string;
  shiftId: string | null;
  shiftName: string | null;
  reasonType: string;
  reasonLabel: string;
  reason: string | null;
  status: string;
  createdAt: string;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdByName: string;
  activeBatchCount: number;
}

interface SwapSummary {
  activeSwaps: number;
  activeEmployees: number;
  thisMonthSwaps: number;
  cancelledSwaps: number;
  activeBatches: number;
}

interface PreviewSummary {
  total: number;
  ready: number;
  warnings: number;
  blocking: number;
}

async function safeJson(res: Response): Promise<any> {
  try {
    return await res.json();
  } catch {
    return {};
  }
}

export const WeeklyOffSwapView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  // Reference catalogs
  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [departmentsList, setDepartmentsList] = useState<any[]>([]);
  const [shiftsList, setShiftsList] = useState<any[]>([]);
  const [locationsList, setLocationsList] = useState<any[]>([]);

  // Register state
  const [swaps, setSwaps] = useState<SwapRecord[]>([]);
  const [summary, setSummary] = useState<SwapSummary>({
    activeSwaps: 0,
    activeEmployees: 0,
    thisMonthSwaps: 0,
    cancelledSwaps: 0,
    activeBatches: 0,
  });
  const [loading, setLoading] = useState(true);

  // Banner feedback
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Register filters
  const [searchTerm, setSearchTerm] = useState('');
  const [filterDepartmentId, setFilterDepartmentId] = useState('ALL');
  const [filterReasonType, setFilterReasonType] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [filterFromDate, setFilterFromDate] = useState('');
  const [filterToDate, setFilterToDate] = useState('');

  // Composer state
  const [composerOpen, setComposerOpen] = useState(true);
  const [scopeType, setScopeType] = useState<SwapScopeType>('ALL');
  const [scopeDepartmentId, setScopeDepartmentId] = useState('');
  const [scopeShiftId, setScopeShiftId] = useState('');
  const [scopeLocationId, setScopeLocationId] = useState('');
  const [scopeEmployeeIds, setScopeEmployeeIds] = useState<string[]>([]);
  const [empPickerSearch, setEmpPickerSearch] = useState('');

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const tomorrowIso = useMemo(() => new Date(Date.now() + 86400000).toISOString().slice(0, 10), []);
  const [originalOffDate, setOriginalOffDate] = useState(todayIso);
  const [substituteOffDate, setSubstituteOffDate] = useState(tomorrowIso);
  const [overrideShiftId, setOverrideShiftId] = useState('');
  const [reasonType, setReasonType] = useState('POWER_CUT');
  const [reasonNote, setReasonNote] = useState('');

  // Preview state
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewRows, setPreviewRows] = useState<SwapPreviewEmployeeItem[] | null>(null);
  const [previewSummary, setPreviewSummary] = useState<PreviewSummary>({
    total: 0,
    ready: 0,
    warnings: 0,
    blocking: 0,
  });
  const [selectedPreviewIds, setSelectedPreviewIds] = useState<string[]>([]);
  const [previewFilter, setPreviewFilter] = useState<'ALL' | 'READY' | 'WARNING' | 'BLOCKING'>('ALL');
  const [previewSearch, setPreviewSearch] = useState('');
  const [applying, setApplying] = useState(false);

  // Cancel modal state
  const [cancelTarget, setCancelTarget] = useState<{
    mode: 'SINGLE' | 'BATCH';
    id: string;
    label: string;
    count: number;
  } | null>(null);
  const [cancelReasonText, setCancelReasonText] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const loadReferenceData = useCallback(async () => {
    if (!selectedCompany?.id) return;
    try {
      const [empRes, shiftRes, deptRes, locRes] = await Promise.all([
        authFetch(`/api/employees?companyId=${selectedCompany.id}`),
        authFetch(`/api/shifts?companyId=${selectedCompany.id}`),
        authFetch(`/api/departments?companyId=${selectedCompany.id}`),
        authFetch(`/api/locations?companyId=${selectedCompany.id}`),
      ]);
      const [empData, shiftData, deptData, locData] = await Promise.all([
        safeJson(empRes),
        safeJson(shiftRes),
        safeJson(deptRes),
        safeJson(locRes),
      ]);

      const employeesArr = Array.isArray(empData) ? empData : empData?.employees || empData?.data || [];
      const shiftsArr = Array.isArray(shiftData) ? shiftData : shiftData?.shifts || shiftData?.data || [];
      const deptsArr = Array.isArray(deptData) ? deptData : deptData?.departments || deptData?.data || [];
      const locsArr = Array.isArray(locData) ? locData : locData?.locations || locData?.data || [];

      setEmployeesList(employeesArr);
      setShiftsList(shiftsArr);
      setDepartmentsList(deptsArr);
      setLocationsList(locsArr);
    } catch (err) {
      console.error('[WeeklyOffSwapView] Failed to load reference data:', err);
    }
  }, [authFetch, selectedCompany?.id]);

  const loadSwaps = useCallback(async () => {
    if (!selectedCompany?.id) return;
    try {
      setLoading(true);
      const params = new URLSearchParams({ companyId: selectedCompany.id });
      if (filterDepartmentId !== 'ALL') params.set('departmentId', filterDepartmentId);
      if (filterReasonType !== 'ALL') params.set('reasonType', filterReasonType);
      if (filterStatus !== 'ALL') params.set('status', filterStatus);
      if (filterFromDate) params.set('fromDate', filterFromDate);
      if (filterToDate) params.set('toDate', filterToDate);
      if (searchTerm.trim()) params.set('search', searchTerm.trim());

      const res = await authFetch(`/api/attendance/weekly-off-swaps?${params.toString()}`);
      const data = await safeJson(res);
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to load weekly off swaps.');
      }
      setSwaps(Array.isArray(data?.rows) ? data.rows : []);
      if (data?.summary) {
        setSummary(data.summary);
      }
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Unable to load weekly off swaps.' });
    } finally {
      setLoading(false);
    }
  }, [
    authFetch,
    selectedCompany?.id,
    filterDepartmentId,
    filterReasonType,
    filterStatus,
    filterFromDate,
    filterToDate,
    searchTerm,
  ]);

  useEffect(() => {
    loadReferenceData();
  }, [loadReferenceData]);

  useEffect(() => {
    loadSwaps();
  }, [loadSwaps]);

  // Reset preview whenever scope or dates change
  const clearPreview = () => {
    setPreviewRows(null);
    setSelectedPreviewIds([]);
    setPreviewSummary({ total: 0, ready: 0, warnings: 0, blocking: 0 });
  };

  const handlePreview = async () => {
    if (!selectedCompany?.id) return;
    setFeedback(null);

    if (!originalOffDate || !substituteOffDate) {
      setFeedback({ type: 'error', text: 'Please select both Original Weekly Off Date and Substitute Off Date.' });
      return;
    }
    if (originalOffDate === substituteOffDate) {
      setFeedback({ type: 'error', text: 'Original Off Date and Substitute Off Date must be different dates.' });
      return;
    }
    if (scopeType === 'DEPARTMENT' && !scopeDepartmentId) {
      setFeedback({ type: 'error', text: 'Please select a department to preview.' });
      return;
    }
    if (scopeType === 'SHIFT' && !scopeShiftId) {
      setFeedback({ type: 'error', text: 'Please select a shift to preview.' });
      return;
    }
    if (scopeType === 'LOCATION' && !scopeLocationId) {
      setFeedback({ type: 'error', text: 'Please select a location to preview.' });
      return;
    }
    if (scopeType === 'EMPLOYEES' && scopeEmployeeIds.length === 0) {
      setFeedback({ type: 'error', text: 'Please select at least one employee to preview.' });
      return;
    }

    try {
      setPreviewLoading(true);
      const res = await authFetch('/api/attendance/weekly-off-swaps/preview', {
        method: 'POST',
        body: JSON.stringify({
          companyId: selectedCompany.id,
          scopeType,
          departmentId: scopeType === 'DEPARTMENT' ? scopeDepartmentId : undefined,
          shiftId: scopeType === 'SHIFT' ? scopeShiftId : undefined,
          locationId: scopeType === 'LOCATION' ? scopeLocationId : undefined,
          employeeIds: scopeType === 'EMPLOYEES' ? scopeEmployeeIds : undefined,
          originalOffDate,
          substituteOffDate,
        }),
      });
      const data = await safeJson(res);
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to preview weekly off swap.');
      }

      const items: SwapPreviewEmployeeItem[] = Array.isArray(data?.employees) ? data.employees : [];
      setPreviewRows(items);
      setPreviewSummary(
        data?.summary || {
          total: items.length,
          ready: items.filter((i) => i.recommendedSelected).length,
          warnings: items.filter((i) => i.conflictLevel === 'WARNING').length,
          blocking: items.filter((i) => i.conflictLevel === 'BLOCKING').length,
        }
      );
      setSelectedPreviewIds(items.filter((i) => i.recommendedSelected).map((i) => i.employeeId));
      setPreviewFilter('ALL');
      setPreviewSearch('');
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Preview failed.' });
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleApplySwap = async () => {
    if (!selectedCompany?.id || selectedPreviewIds.length === 0) return;
    try {
      setApplying(true);
      setFeedback(null);
      const res = await authFetch('/api/attendance/weekly-off-swaps', {
        method: 'POST',
        body: JSON.stringify({
          companyId: selectedCompany.id,
          employeeIds: selectedPreviewIds,
          originalOffDate,
          substituteOffDate,
          shiftId: overrideShiftId || null,
          reasonType,
          reason: reasonNote.trim() || null,
        }),
      });
      const data = await safeJson(res);
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to apply weekly off swap.');
      }

      setFeedback({
        type: 'success',
        text: data?.message || `Swap applied immediately for ${selectedPreviewIds.length} employee(s).`,
      });
      clearPreview();
      setReasonNote('');
      await loadSwaps();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to apply swap.' });
    } finally {
      setApplying(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    try {
      setCancelling(true);
      setFeedback(null);
      const url =
        cancelTarget.mode === 'BATCH'
          ? `/api/attendance/weekly-off-swaps/batch/${cancelTarget.id}/cancel`
          : `/api/attendance/weekly-off-swaps/${cancelTarget.id}/cancel`;

      const res = await authFetch(url, {
        method: 'POST',
        body: JSON.stringify({ cancelReason: cancelReasonText.trim() || undefined }),
      });
      const data = await safeJson(res);
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to cancel weekly off swap.');
      }

      setFeedback({ type: 'success', text: data?.message || 'Weekly off swap cancelled.' });
      setCancelTarget(null);
      setCancelReasonText('');
      await loadSwaps();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Cancellation failed.' });
    } finally {
      setCancelling(false);
    }
  };

  const handleExportExcel = () => {
    if (swaps.length === 0) {
      setFeedback({ type: 'error', text: 'No swap records to export.' });
      return;
    }
    const records = buildSwapExportRecords(swaps);
    const ws = XLSX.utils.json_to_sheet(records);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'WeeklyOffSwaps');
    XLSX.writeFile(wb, `weekly_off_swaps_${todayIso}.xlsx`);
  };

  const toggleEmployeePicker = (empId: string) => {
    setScopeEmployeeIds((prev) =>
      prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId]
    );
    clearPreview();
  };

  const filteredPickerEmployees = useMemo(() => {
    const active = employeesList.filter((e) => !isEmployeeProfileLocked(e));
    const q = empPickerSearch.trim().toLowerCase();
    if (!q) return active.slice(0, 80);
    return active
      .filter(
        (e) =>
          String(e.employeeId || '').toLowerCase().includes(q) ||
          String(e.fullName || '').toLowerCase().includes(q) ||
          String(e.departmentName || '').toLowerCase().includes(q)
      )
      .slice(0, 80);
  }, [employeesList, empPickerSearch]);

  const filteredPreviewRows = useMemo(() => {
    if (!previewRows) return [];
    const q = previewSearch.trim().toLowerCase();
    return previewRows.filter((row) => {
      if (previewFilter === 'READY' && !row.recommendedSelected) return false;
      if (previewFilter === 'WARNING' && row.conflictLevel !== 'WARNING') return false;
      if (previewFilter === 'BLOCKING' && row.conflictLevel !== 'BLOCKING') return false;
      if (q) {
        const hit =
          row.employeeCode.toLowerCase().includes(q) ||
          row.fullName.toLowerCase().includes(q) ||
          row.departmentName.toLowerCase().includes(q) ||
          row.shiftName.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [previewRows, previewFilter, previewSearch]);

  const togglePreviewRow = (empId: string, blocking: boolean) => {
    if (blocking) return;
    setSelectedPreviewIds((prev) =>
      prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId]
    );
  };

  const origDayLabel = formatSwapDayName(originalOffDate);
  const subDayLabel = formatSwapDayName(substituteOffDate);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex items-start gap-3.5">
          <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100 shrink-0">
            <ArrowRightLeft className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Weekly Off Swap & Substitution</h2>
            <p className="text-xs text-slate-500 mt-0.5 max-w-2xl">
              Swap scheduled rest days (e.g., Wednesday to Thursday) for individual employees or bulk groups during power cuts, material shortages, or urgent orders without modifying 15-day shift rosters.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setComposerOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{composerOpen ? 'Hide Swap Form' : 'New Weekly Off Swap'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Excel</span>
          </button>
          <button
            type="button"
            onClick={loadSwaps}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            title="Refresh swap register"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-start justify-between gap-3 p-3.5 rounded-xl border text-xs font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-start gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-0.5 hover:opacity-70 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { label: 'Active Swaps', value: summary.activeSwaps, color: 'text-indigo-700 bg-indigo-50 border-indigo-100', icon: ArrowRightLeft },
          { label: 'Employees Swapped', value: summary.activeEmployees, color: 'text-emerald-700 bg-emerald-50 border-emerald-100', icon: Users },
          { label: 'This Month', value: summary.thisMonthSwaps, color: 'text-blue-700 bg-blue-50 border-blue-100', icon: CalendarDays },
          { label: 'Active Batches', value: summary.activeBatches, color: 'text-violet-700 bg-violet-50 border-violet-100', icon: Layers },
          { label: 'Cancelled / Reverted', value: summary.cancelledSwaps, color: 'text-slate-700 bg-slate-50 border-slate-200', icon: RotateCcw },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between shadow-xs"
            >
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  {kpi.label}
                </p>
                <p className="text-2xl font-bold text-slate-900 mt-1">{kpi.value}</p>
              </div>
              <div className={`p-2 rounded-xl border ${kpi.color}`}>
                <Icon className="w-4 h-4" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Composer Card */}
      {composerOpen && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-800">Create Paired Weekly Off Swap</h3>
              <p className="text-[11px] text-slate-500">
                Applies immediately on save with automatic recalculation of both attendance dates.
              </p>
            </div>
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">
              Immediate HR/Admin Apply
            </span>
          </div>

          <div className="p-5 space-y-5">
            {/* Step 1: Scope */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-2">
                1. Target Employee Scope
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {(
                  [
                    { id: 'ALL', label: 'All Active', icon: Users },
                    { id: 'DEPARTMENT', label: 'Department', icon: Building2 },
                    { id: 'SHIFT', label: 'Shift Group', icon: Clock },
                    { id: 'LOCATION', label: 'Location', icon: MapPin },
                    { id: 'EMPLOYEES', label: 'Selected Staff', icon: Users },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  const active = scopeType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setScopeType(opt.id);
                        clearPreview();
                      }}
                      className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                        active
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              {scopeType === 'DEPARTMENT' && (
                <div className="mt-3 max-w-md">
                  <select
                    value={scopeDepartmentId}
                    onChange={(e) => {
                      setScopeDepartmentId(e.target.value);
                      clearPreview();
                    }}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">Select Department...</option>
                    {departmentsList.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.departmentName}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {scopeType === 'SHIFT' && (
                <div className="mt-3 max-w-md">
                  <select
                    value={scopeShiftId}
                    onChange={(e) => {
                      setScopeShiftId(e.target.value);
                      clearPreview();
                    }}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">Select Shift...</option>
                    {shiftsList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.shiftName} ({s.startTime || '--'} - {s.endTime || '--'})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {scopeType === 'LOCATION' && (
                <div className="mt-3 max-w-md">
                  <select
                    value={scopeLocationId}
                    onChange={(e) => {
                      setScopeLocationId(e.target.value);
                      clearPreview();
                    }}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">Select Location...</option>
                    {locationsList.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.locationName}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {scopeType === 'EMPLOYEES' && (
                <div className="mt-3 border border-slate-200 rounded-xl p-3 bg-slate-50/70 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="relative flex-1 max-w-sm">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={empPickerSearch}
                        onChange={(e) => setEmpPickerSearch(e.target.value)}
                        placeholder="Search by Emp ID, name, or department..."
                        className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-indigo-700">
                        {scopeEmployeeIds.length} selected
                      </span>
                      {scopeEmployeeIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setScopeEmployeeIds([]);
                            clearPreview();
                          }}
                          className="text-slate-500 hover:text-rose-600 underline cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="max-h-44 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 pr-1">
                    {filteredPickerEmployees.map((emp) => {
                      const checked = scopeEmployeeIds.includes(emp.id);
                      return (
                        <label
                          key={emp.id}
                          className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                            checked
                              ? 'bg-indigo-50 border-indigo-300 text-indigo-900'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleEmployeePicker(emp.id)}
                            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                          />
                          <div className="truncate">
                            <span className="font-semibold">{emp.employeeId}</span>{' '}
                            <span>{emp.fullName}</span>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Step 2: Paired Dates & Reason */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-2">
                2. Paired Swap Dates & Operational Reason
              </label>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Original Off Date (Works) *
                  </label>
                  <input
                    type="date"
                    value={originalOffDate}
                    onChange={(e) => {
                      setOriginalOffDate(e.target.value);
                      clearPreview();
                    }}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <p className="text-[11px] text-amber-700 font-medium mt-1">
                    {origDayLabel} → Treated as Working Day
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Substitute Off Date (Rest) *
                  </label>
                  <input
                    type="date"
                    value={substituteOffDate}
                    onChange={(e) => {
                      setSubstituteOffDate(e.target.value);
                      clearPreview();
                    }}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <p className="text-[11px] text-emerald-700 font-medium mt-1">
                    {subDayLabel} → Paid Weekly Off
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Shift Override on Worked Day
                  </label>
                  <select
                    value={overrideShiftId}
                    onChange={(e) => setOverrideShiftId(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">Keep Regular Roster Shift</option>
                    {shiftsList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.shiftName} ({s.startTime || '--'} - {s.endTime || '--'})
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Optional shift for {origDayLabel}
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Reason Category *
                  </label>
                  <select
                    value={reasonType}
                    onChange={(e) => setReasonType(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {WEEKLY_OFF_SWAP_REASONS.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-3 flex flex-col sm:flex-row sm:items-end gap-3">
                <div className="flex-1">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Remarks / Notice Reference (Optional)
                  </label>
                  <input
                    type="text"
                    value={reasonNote}
                    onChange={(e) => setReasonNote(e.target.value)}
                    placeholder="e.g., Feeder shutdown notice #42 — swapped Wednesday off with Thursday"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={handlePreview}
                  disabled={previewLoading}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {previewLoading ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Search className="w-3.5 h-3.5" />
                  )}
                  <span>{previewLoading ? 'Checking Conflicts...' : 'Preview Affected Employees'}</span>
                </button>
              </div>
            </div>

            {/* Step 3: Conflict Preview Table */}
            {previewRows !== null && (
              <div className="border-t border-slate-200 pt-5 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-slate-800 mr-1">
                      3. Review & Confirm ({selectedPreviewIds.length} selected)
                    </span>
                    {(
                      [
                        { id: 'ALL', label: `All (${previewSummary.total})`, style: 'bg-slate-100 text-slate-700 border-slate-200' },
                        { id: 'READY', label: `Ready (${previewSummary.ready})`, style: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
                        { id: 'WARNING', label: `Warnings (${previewSummary.warnings})`, style: 'bg-amber-50 text-amber-700 border-amber-200' },
                        { id: 'BLOCKING', label: `Blocked (${previewSummary.blocking})`, style: 'bg-rose-50 text-rose-700 border-rose-200' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setPreviewFilter(tab.id)}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                          previewFilter === tab.id ? 'ring-2 ring-indigo-500 ' + tab.style : tab.style + ' opacity-80'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedPreviewIds(
                          previewRows.filter((r) => r.recommendedSelected).map((r) => r.employeeId)
                        )
                      }
                      className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Select Ready Only
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedPreviewIds(
                          previewRows
                            .filter((r) => r.conflictLevel !== 'BLOCKING')
                            .map((r) => r.employeeId)
                        )
                      }
                      className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Select All Non-Blocked
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedPreviewIds([])}
                      className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-500 hover:text-rose-600 cursor-pointer"
                    >
                      Clear All
                    </button>
                  </div>
                </div>

                <div className="relative max-w-sm">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={previewSearch}
                    onChange={(e) => setPreviewSearch(e.target.value)}
                    placeholder="Filter preview list..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="max-h-80 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
                        <tr>
                          <th className="px-3 py-2.5 w-10"></th>
                          <th className="px-3 py-2.5 font-semibold">Employee</th>
                          <th className="px-3 py-2.5 font-semibold">Department</th>
                          <th className="px-3 py-2.5 font-semibold">Current Shift</th>
                          <th className="px-3 py-2.5 font-semibold">{origDayLabel}</th>
                          <th className="px-3 py-2.5 font-semibold">{subDayLabel}</th>
                          <th className="px-3 py-2.5 font-semibold">Check Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {filteredPreviewRows.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                              No employees match this preview filter.
                            </td>
                          </tr>
                        ) : (
                          filteredPreviewRows.map((row) => {
                            const isBlocked = row.conflictLevel === 'BLOCKING';
                            const isSelected = selectedPreviewIds.includes(row.employeeId);
                            return (
                              <tr
                                key={row.employeeId}
                                onClick={() => togglePreviewRow(row.employeeId, isBlocked)}
                                className={`${
                                  isBlocked
                                    ? 'bg-rose-50/40 text-slate-400'
                                    : isSelected
                                    ? 'bg-indigo-50/40 hover:bg-indigo-50/70 cursor-pointer'
                                    : 'hover:bg-slate-50 cursor-pointer'
                                }`}
                              >
                                <td className="px-3 py-2">
                                  <input
                                    type="checkbox"
                                    disabled={isBlocked}
                                    checked={isSelected}
                                    onChange={() => {}}
                                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:opacity-40"
                                  />
                                </td>
                                <td className="px-3 py-2">
                                  <div className="font-semibold text-slate-900">{row.fullName}</div>
                                  <div className="text-[11px] text-slate-500">{row.employeeCode}</div>
                                </td>
                                <td className="px-3 py-2 text-slate-600">{row.departmentName}</td>
                                <td className="px-3 py-2 text-slate-600">{row.shiftName}</td>
                                <td className="px-3 py-2">
                                  {row.isOriginalScheduledOff ? (
                                    <span className="inline-flex px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                                      Off → Work
                                    </span>
                                  ) : (
                                    <span className="inline-flex px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 text-slate-600">
                                      Working
                                    </span>
                                  )}
                                </td>
                                <td className="px-3 py-2">
                                  {row.isSubstituteScheduledOff ? (
                                    <span className="inline-flex px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 text-slate-600">
                                      Already Off
                                    </span>
                                  ) : (
                                    <span className="inline-flex px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                      Work → Off
                                    </span>
                                  )}
                                </td>
                                <td className="px-3 py-2">
                                  {row.conflictLevel === 'NONE' ? (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                                      <CheckCircle2 className="w-3.5 h-3.5" /> Ready
                                    </span>
                                  ) : row.conflictLevel === 'WARNING' ? (
                                    <div className="text-[11px] text-amber-700">
                                      <span className="inline-flex items-center gap-1 font-semibold">
                                        <AlertTriangle className="w-3.5 h-3.5" /> Warning
                                      </span>
                                      <div className="text-[10px] leading-snug mt-0.5">
                                        {row.conflicts.join(' • ')}
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="text-[11px] text-rose-700">
                                      <span className="inline-flex items-center gap-1 font-semibold">
                                        <AlertCircle className="w-3.5 h-3.5" /> Blocked
                                      </span>
                                      <div className="text-[10px] leading-snug mt-0.5">
                                        {row.conflicts.join(' • ')}
                                      </div>
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  <p className="text-[11px] text-slate-500">
                    Selected employees will immediately work on <strong className="text-slate-700">{originalOffDate} ({origDayLabel})</strong> and receive a paid weekly off on <strong className="text-slate-700">{substituteOffDate} ({subDayLabel})</strong>.
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={clearPreview}
                      className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Discard Preview
                    </button>
                    <button
                      type="button"
                      onClick={handleApplySwap}
                      disabled={applying || selectedPreviewIds.length === 0}
                      className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs disabled:opacity-50 cursor-pointer"
                    >
                      {applying ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {applying
                          ? 'Applying...'
                          : `Apply Swap Immediately (${selectedPreviewIds.length})`}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Register & History */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-indigo-600" />
              Weekly Off Swap Register
              <span className="text-xs font-medium text-slate-400">({swaps.length} records)</span>
            </h3>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Filter className="w-3.5 h-3.5" />
              <span>Filter History</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
            <div className="relative lg:col-span-2">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search employee, dept, reason, batch..."
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <select
              value={filterDepartmentId}
              onChange={(e) => setFilterDepartmentId(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="ALL">All Departments</option>
              {departmentsList.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.departmentName}
                </option>
              ))}
            </select>
            <select
              value={filterReasonType}
              onChange={(e) => setFilterReasonType(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="ALL">All Reasons</option>
              {WEEKLY_OFF_SWAP_REASONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="ALL">All Status</option>
              <option value="ACTIVE">Active</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
            <div className="flex items-center gap-1">
              <input
                type="date"
                value={filterFromDate}
                onChange={(e) => setFilterFromDate(e.target.value)}
                className="w-1/2 px-2 py-1.5 text-[11px] border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                title="From Date"
              />
              <input
                type="date"
                value={filterToDate}
                onChange={(e) => setFilterToDate(e.target.value)}
                className="w-1/2 px-2 py-1.5 text-[11px] border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                title="To Date"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Employee</th>
                <th className="px-4 py-3 font-semibold">Department</th>
                <th className="px-4 py-3 font-semibold">Swap Pair (Worked → Rest)</th>
                <th className="px-4 py-3 font-semibold">Shift Override</th>
                <th className="px-4 py-3 font-semibold">Reason & Remarks</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Applied By</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-500" />
                    Loading weekly off swaps...
                  </td>
                </tr>
              ) : swaps.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-slate-400">
                    No weekly off swaps found. Use the form above to swap rest days for individual staff or bulk groups.
                  </td>
                </tr>
              ) : (
                swaps.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{row.employeeName}</div>
                      <div className="text-[11px] text-slate-500">{row.employeeCode}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{row.departmentName}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 font-semibold text-[11px]">
                          {formatDate(row.originalOffDate)} ({formatSwapDayName(row.originalOffDate).slice(0, 3)})
                        </span>
                        <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className="inline-flex px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold text-[11px]">
                          {formatDate(row.substituteOffDate)} ({formatSwapDayName(row.substituteOffDate).slice(0, 3)})
                        </span>
                      </div>
                      {row.activeBatchCount > 1 && (
                        <div className="mt-1 text-[10px] font-semibold text-violet-700">
                          Batch #{row.batchId.slice(0, 8)} • {row.activeBatchCount} active
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {row.shiftName || <span className="text-slate-400">Regular Roster</span>}
                    </td>
                    <td className="px-4 py-3 max-w-xs">
                      <div className="font-semibold text-slate-800">
                        {row.reasonLabel || getSwapReasonLabel(row.reasonType)}
                      </div>
                      {row.reason && (
                        <div className="text-[11px] text-slate-500 truncate" title={row.reason}>
                          {row.reason}
                        </div>
                      )}
                      {row.status === 'CANCELLED' && row.cancelReason && (
                        <div className="text-[10px] text-rose-600 mt-0.5">
                          Cancel note: {row.cancelReason}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {row.status === 'ACTIVE' ? (
                        <span className="inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          ACTIVE
                        </span>
                      ) : (
                        <span className="inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-500 border border-slate-200">
                          CANCELLED
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-700 font-medium">{row.createdByName}</div>
                      <div className="text-[10px] text-slate-400">
                        {row.createdAt ? formatDate(row.createdAt) : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {row.status === 'ACTIVE' ? (
                        <div className="inline-flex items-center gap-1.5 justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              setCancelReasonText('');
                              setCancelTarget({
                                mode: 'SINGLE',
                                id: row.id,
                                label: `${row.employeeName} (${formatDate(row.originalOffDate)} ↔ ${formatDate(row.substituteOffDate)})`,
                                count: 1,
                              });
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 text-rose-700 bg-rose-50 hover:bg-rose-100 text-[11px] font-semibold cursor-pointer"
                            title="Cancel this employee's swap and restore original weekly off"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Cancel</span>
                          </button>
                          {row.activeBatchCount > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                setCancelReasonText('');
                                setCancelTarget({
                                  mode: 'BATCH',
                                  id: row.batchId,
                                  label: `Batch #${row.batchId.slice(0, 8)} (${formatDate(row.originalOffDate)} ↔ ${formatDate(row.substituteOffDate)})`,
                                  count: row.activeBatchCount,
                                });
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-200 text-amber-800 bg-amber-50 hover:bg-amber-100 text-[11px] font-semibold cursor-pointer"
                              title="Cancel the entire bulk swap batch"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Cancel Batch ({row.activeBatchCount})</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">Reverted</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cancel Swap / Batch Modal */}
      <Modal
        isOpen={Boolean(cancelTarget)}
        onClose={() => !cancelling && setCancelTarget(null)}
        title={cancelTarget?.mode === 'BATCH' ? 'Cancel Bulk Weekly Off Swap Batch' : 'Cancel Weekly Off Swap'}
        maxWidth="md"
      >
        {cancelTarget && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  {cancelTarget.mode === 'BATCH'
                    ? `This will revert all ${cancelTarget.count} active swaps in this batch.`
                    : 'This will revert this swap and restore both dates to the normal shift roster schedule.'}
                </p>
                <p className="mt-1 text-rose-700">{cancelTarget.label}</p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Cancellation Reason (Optional)
              </label>
              <textarea
                rows={2}
                value={cancelReasonText}
                onChange={(e) => setCancelReasonText(e.target.value)}
                placeholder="e.g., Power restored early — reverting to original Wednesday weekly off"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                disabled={cancelling}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
              >
                Keep Swap
              </button>
              <button
                type="button"
                onClick={handleConfirmCancel}
                disabled={cancelling}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {cancelling && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {cancelling
                    ? 'Cancelling...'
                    : cancelTarget.mode === 'BATCH'
                    ? `Cancel Batch (${cancelTarget.count})`
                    : 'Confirm Cancel'}
                </span>
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
