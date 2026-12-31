import React, { useState, useEffect, useCallback } from 'react';
import { ReportPdfDownloadButton } from './ReportPdfDownloadButton';
import * as XLSX from '../../utils/excelAdapter.ts';
import {
  ArrowLeft,
  Download,
  Printer,
  RefreshCw,
  Search,
  Building2,
  Calendar,
  AlertCircle,
  Loader2,
  Filter,
  Layers,
  Fuel,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { numberToWordsPKR } from '../../utils/pdfExport';
import {
  type FuelAllowanceDepartmentRow,
  type FuelAllowanceEmployeeRow,
  type FuelAllowanceTotals,
  buildFuelAllowanceDetailMatrix,
  buildFuelAllowanceSummaryMatrix,
} from '../../utils/fuelAllowanceReport';

interface FuelAllowancePayload {
  meta: {
    formCode: string;
    title: string;
    salaryMonth: string;
    companyId: string | null;
    companyName: string;
    periodId: string | null;
    periodName: string;
    hasFuelCalcRecords: boolean;
    hasFinalizedPayroll: boolean;
    hasDraftBatch: boolean;
    includeDraft: boolean;
    onlyWithAmount: boolean;
    generatedAt: string;
  };
  companies: { id: string; companyName: string; companyCode?: string }[];
  periods: { id: string; periodName: string; salaryMonth: string; status: string }[];
  departments: { id: string; departmentName: string }[];
  employeeRows: FuelAllowanceEmployeeRow[];
  departmentRows: FuelAllowanceDepartmentRow[];
  totals: FuelAllowanceTotals;
}

export interface CrystalMonthlyFuelAllowanceViewProps {
  initialPeriodId?: string;
  initialMonth?: string;
  initialCompanyId?: string;
  initialDepartmentId?: string;
  initialFuelType?: string;
  initialSearch?: string;
  initialOnlyWithAmount?: boolean;
  initialIncludeDraft?: boolean;
  initialShowKpi?: boolean;
  initialShowSignatures?: boolean;
  onBack?: () => void;
}

function fmt(n: number): string {
  const v = Number(n || 0);
  if (!Number.isFinite(v) || v === 0) return '—';
  return v.toLocaleString('en-PK', { maximumFractionDigits: 2 });
}

function fmtTotal(n: number): string {
  return Number(n || 0).toLocaleString('en-PK', { maximumFractionDigits: 0 });
}

function applyFuelSheetFormatting(ws: XLSX.WorkSheet, matrix: (string | number)[][], isDetail: boolean) {
  const colCount = matrix[2]?.length || 1;
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: colCount - 1 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: colCount - 1 } },
  ];
  ws['!cols'] = isDetail
    ? [
        { wch: 7 }, { wch: 11 }, { wch: 22 }, { wch: 16 }, { wch: 16 },
        { wch: 12 }, { wch: 9 }, { wch: 10 }, { wch: 13 }, { wch: 9 },
        { wch: 10 }, { wch: 9 }, { wch: 11 }, { wch: 14 }, { wch: 14 }, { wch: 20 },
      ]
    : [{ wch: 7 }, { wch: 22 }, { wch: 12 }, { wch: 12 }, { wch: 16 }, { wch: 12 }, { wch: 16 }, { wch: 14 }];

  const range = XLSX.utils.decode_range(ws['!ref'] || 'A1');
  for (let r = 3; r <= range.e.r; r++) {
    if (isDetail) {
      const idRef = XLSX.utils.encode_cell({ r, c: 1 });
      if (ws[idRef] && ws[idRef].v !== '') {
        ws[idRef].t = 's';
        ws[idRef].v = String(ws[idRef].v);
        ws[idRef].z = '@';
      }
      for (const c of [6, 7, 8, 12, 13]) {
        const ref = XLSX.utils.encode_cell({ r, c });
        if (ws[ref] && typeof ws[ref].v === 'number') ws[ref].z = '#,##0.00';
      }
    } else {
      for (const c of [3, 4, 5, 6, 7]) {
        const ref = XLSX.utils.encode_cell({ r, c });
        if (ws[ref] && typeof ws[ref].v === 'number') ws[ref].z = '#,##0.00';
      }
    }
  }
}

export const CrystalMonthlyFuelAllowanceView: React.FC<CrystalMonthlyFuelAllowanceViewProps> = ({
  initialPeriodId = '',
  initialMonth = '',
  initialCompanyId = '',
  initialDepartmentId = 'ALL',
  initialFuelType = 'ALL',
  initialSearch = '',
  initialOnlyWithAmount = true,
  initialIncludeDraft = false,
  initialShowKpi = true,
  initialShowSignatures = true,
  onBack,
}) => {
  const { authFetch, currentUser } = useAuth();
  const [periodId, setPeriodId] = useState(initialPeriodId);
  const [companyId, setCompanyId] = useState(initialCompanyId);
  const [departmentId, setDepartmentId] = useState(initialDepartmentId || 'ALL');
  const [fuelType, setFuelType] = useState(initialFuelType || 'ALL');
  const [search, setSearch] = useState(initialSearch);
  const [onlyWithAmount, setOnlyWithAmount] = useState(initialOnlyWithAmount);
  const [includeDraft, setIncludeDraft] = useState(initialIncludeDraft);
  const [showKpi, setShowKpi] = useState(initialShowKpi);
  const [showSignatures, setShowSignatures] = useState(initialShowSignatures);
  const [viewMode, setViewMode] = useState<'employee' | 'department'>('employee');
  const [data, setData] = useState<FuelAllowancePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (periodId) qs.set('periodId', periodId);
      else if (initialMonth) qs.set('month', initialMonth);
      if (companyId) qs.set('companyId', companyId);
      if (departmentId && departmentId !== 'ALL') qs.set('departmentId', departmentId);
      if (fuelType && fuelType !== 'ALL') qs.set('fuelType', fuelType);
      if (search.trim()) qs.set('search', search.trim());
      qs.set('onlyWithAmount', String(onlyWithAmount));
      qs.set('includeDraft', String(includeDraft));

      const res = await authFetch(`/api/payroll/monthly-fuel-allowance-report?${qs.toString()}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to load Monthly Fuel Allowance Report');
      }
      const payload: FuelAllowancePayload = await res.json();
      setData(payload);
      if (!periodId && payload.meta.periodId) {
        setPeriodId(payload.meta.periodId);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load Monthly Fuel Allowance Report');
    } finally {
      setLoading(false);
    }
  }, [authFetch, periodId, initialMonth, companyId, departmentId, fuelType, search, onlyWithAmount, includeDraft]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleExportExcel = () => {
    if (!data) return;
    const subtitle = `Monthly Fuel Allowance Report — ${data.meta.periodName}`;
    const detailMatrix = buildFuelAllowanceDetailMatrix(data.meta.companyName, subtitle, data.employeeRows, data.totals);
    const summaryMatrix = buildFuelAllowanceSummaryMatrix(data.meta.companyName, `${subtitle} (Department Summary)`, data.departmentRows, data.totals);

    const wb = XLSX.utils.book_new();
    const wsDetail = XLSX.utils.aoa_to_sheet(detailMatrix);
    applyFuelSheetFormatting(wsDetail, detailMatrix, true);
    const wsSummary = XLSX.utils.aoa_to_sheet(summaryMatrix);
    applyFuelSheetFormatting(wsSummary, summaryMatrix, false);

    XLSX.utils.book_append_sheet(wb, wsDetail, 'Fuel Allowance Detail');
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Department Summary');

    const safeMonth = (data.meta.salaryMonth || 'month').replace(/[^0-9A-Za-z-]+/g, '_');
    XLSX.writeFile(wb, `Monthly_Fuel_Allowance_${safeMonth}.xlsx`);
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 border border-slate-300 rounded-lg px-2.5 py-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </button>
            )}
            <div>
              <div className="flex items-center gap-2">
                <Fuel className="w-4 h-4 text-amber-600" />
                <h1 className="text-base font-bold text-slate-900">Monthly Fuel Allowance Report</h1>
                <span className="text-[11px] font-mono font-semibold text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                  HR-FAR-01
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Fuel entitlement, monthly rates, attendance proration, adjustments, and net fuel allowance payable.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden">
              <button
                type="button"
                onClick={() => setViewMode('employee')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  viewMode === 'employee' ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Users className="w-3.5 h-3.5" /> Employee Detail
              </button>
              <button
                type="button"
                onClick={() => setViewMode('department')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  viewMode === 'department' ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Layers className="w-3.5 h-3.5" /> Dept. Summary
              </button>
            </div>
            <button
              type="button"
              onClick={fetchData}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={!data || data.employeeRows.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Export Excel (.xlsx)
            </button>
            <ReportPdfDownloadButton
              targetId="crystal-fuel-allowance-print-sheet"
              title="Monthly_Fuel_Allowance_Report"
              filenameSuffix={data?.meta?.salaryMonth || ''}
              companyName={data?.meta?.companyName || 'Continental Plastic Industries (Pvt) Ltd.'}
              orientation="landscape"
              disabled={!data || data.employeeRows.length === 0}
            />
            <button
              type="button"
              onClick={() => window.print()}
              disabled={!data || data.employeeRows.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Print A4
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-2 border-t border-slate-100">
          <div>
            <label className="text-[11px] font-semibold text-slate-600 flex items-center gap-1 mb-1">
              <Calendar className="w-3 h-3" /> Payroll Month
            </label>
            <select
              aria-label="Payroll Month"
              className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              value={periodId}
              onChange={(e) => setPeriodId(e.target.value)}
            >
              {(data?.periods || []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.periodName || p.salaryMonth}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] font-semibold text-slate-600 flex items-center gap-1 mb-1">
              <Building2 className="w-3 h-3" /> Company
            </label>
            <select
              aria-label="Company"
              className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              value={companyId}
              onChange={(e) => setCompanyId(e.target.value)}
            >
              <option value="">All Companies</option>
              {(data?.companies || []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.companyCode ? `${c.companyCode} — ${c.companyName}` : c.companyName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] font-semibold text-slate-600 block mb-1">Department</label>
            <select
              aria-label="Department"
              className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
            >
              <option value="ALL">All Departments</option>
              {(data?.departments || []).map((d) => (
                <option key={d.id} value={d.id}>{d.departmentName}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] font-semibold text-slate-600 block mb-1">Fuel Type</label>
            <select
              aria-label="Fuel Type"
              className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              value={fuelType}
              onChange={(e) => setFuelType(e.target.value)}
            >
              <option value="ALL">All Fuel Types</option>
              <option value="PETROL">Petrol</option>
              <option value="DIESEL">Diesel</option>
              <option value="HIGH_OCTANE">High Octane</option>
              <option value="CNG">CNG</option>
            </select>
          </div>
          <div>
            <label className="text-[11px] font-semibold text-slate-600 flex items-center gap-1 mb-1">
              <Search className="w-3 h-3" /> Search
            </label>
            <input
              type="text"
              aria-label="Search employees"
              placeholder="Code, name, dept..."
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700 pt-1">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase text-slate-500">
            <Filter className="w-3 h-3" /> Options:
          </span>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={onlyWithAmount} onChange={(e) => setOnlyWithAmount(e.target.checked)} />
            Beneficiaries only
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={includeDraft} onChange={(e) => setIncludeDraft(e.target.checked)} />
            Include draft payroll
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={showKpi} onChange={(e) => setShowKpi(e.target.checked)} />
            KPI summary strip
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={showSignatures} onChange={(e) => setShowSignatures(e.target.checked)} />
            Sign-off ledger
          </label>
        </div>
      </div>

      {loading && (
        <div className="bg-white border border-slate-200 rounded-xl p-12 flex flex-col items-center justify-center gap-2 text-slate-500 text-xs">
          <Loader2 className="w-6 h-6 animate-spin text-slate-700" />
          Loading monthly fuel allowance data...
        </div>
      )}
      {!loading && error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl p-4 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}

      {!loading && !error && data && (
        <div
          id="crystal-fuel-allowance-print-sheet"
          className="bg-white border border-slate-300 rounded-xl shadow-sm p-5 space-y-4 text-slate-900"
        >
          <div className="flex items-start justify-between border-b-2 border-slate-900 pb-3 gap-4">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">
                Fleet &amp; Conveyance Reimbursement Register
              </div>
              <h2 className="text-lg font-extrabold text-slate-900 mt-0.5">{data.meta.companyName}</h2>
              <div className="text-sm font-semibold text-slate-700">
                Monthly Fuel Allowance Report — {data.meta.periodName}
              </div>
            </div>
            <div className="text-right text-[11px] font-mono border border-slate-300 rounded px-3 py-1.5 bg-slate-50 shrink-0">
              <div className="font-bold text-slate-900">Form {data.meta.formCode}</div>
              <div>Month: {data.meta.salaryMonth}</div>
              <div>Staff: {data.totals.headcount}</div>
            </div>
          </div>

          {showKpi && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div className="border border-slate-200 rounded-lg px-3 py-2 bg-slate-50">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Beneficiaries</div>
                <div className="text-base font-bold font-mono">{data.totals.headcount}</div>
                <div className="text-[10px] text-slate-500">{data.totals.departmentCount} departments</div>
              </div>
              <div className="border border-slate-200 rounded-lg px-3 py-2 bg-slate-50">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Total Litres</div>
                <div className="text-base font-bold font-mono">{fmtTotal(data.totals.allocatedLitres)} L</div>
                <div className="text-[10px] text-slate-500">
                  P: {data.totals.petrolCount} / D: {data.totals.dieselCount}
                </div>
              </div>
              <div className="border border-slate-200 rounded-lg px-3 py-2 bg-slate-50">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Full Entitlement</div>
                <div className="text-base font-bold font-mono">PKR {fmtTotal(data.totals.fullMonthlyAllowance)}</div>
                <div className="text-[10px] text-slate-500">Before proration</div>
              </div>
              <div className="border border-slate-200 rounded-lg px-3 py-2 bg-slate-50">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Adjustments</div>
                <div className="text-base font-bold font-mono">PKR {fmtTotal(data.totals.adjustmentAmount)}</div>
                <div className="text-[10px] text-slate-500">{data.totals.flaggedCount} flagged</div>
              </div>
              <div className="border border-slate-900 rounded-lg px-3 py-2 bg-slate-900 text-white">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-300">Net Fuel Payable</div>
                <div className="text-base font-bold font-mono">PKR {fmtTotal(data.totals.finalPayableAllowance)}</div>
                <div className="text-[10px] text-slate-300">Avg. {fmtTotal(data.totals.averageAllowance)} / emp</div>
              </div>
            </div>
          )}

          <div className="overflow-x-auto">
            {viewMode === 'employee' ? (
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="bg-slate-900 text-white text-[10px] uppercase tracking-wide">
                    <th className="border border-slate-700 px-1.5 py-2 text-center w-8">#</th>
                    <th className="border border-slate-700 px-1.5 py-2 text-left">Emp. ID</th>
                    <th className="border border-slate-700 px-1.5 py-2 text-left">Employee Name</th>
                    <th className="border border-slate-700 px-1.5 py-2 text-left">Dept. / Desig.</th>
                    <th className="border border-slate-700 px-1.5 py-2 text-center">Fuel</th>
                    <th className="border border-slate-700 px-1.5 py-2 text-right">Litres</th>
                    <th className="border border-slate-700 px-1.5 py-2 text-right">Rate/L</th>
                    <th className="border border-slate-700 px-1.5 py-2 text-right">Full Allow.</th>
                    <th className="border border-slate-700 px-1.5 py-2 text-center">Days</th>
                    <th className="border border-slate-700 px-1.5 py-2 text-center">Abs.</th>
                    <th className="border border-slate-700 px-1.5 py-2 text-right">Adj.</th>
                    <th className="border border-slate-700 px-1.5 py-2 text-right">Net Payable</th>
                    <th className="border border-slate-700 px-1.5 py-2 text-center">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.employeeRows.length === 0 ? (
                    <tr>
                      <td colSpan={13} className="border border-slate-200 px-4 py-8 text-center text-slate-500">
                        No fuel allowance records found for {data.meta.periodName}.
                      </td>
                    </tr>
                  ) : (
                    data.employeeRows.map((r) => (
                      <tr key={r.employeeDbId} className="odd:bg-white even:bg-slate-50/70">
                        <td className="border border-slate-200 px-1.5 py-1.5 text-center font-mono text-slate-500">{r.srNo}</td>
                        <td className="border border-slate-200 px-1.5 py-1.5 font-mono font-semibold whitespace-nowrap">{r.empId}</td>
                        <td className="border border-slate-200 px-1.5 py-1.5 font-semibold">{r.employeeName}</td>
                        <td className="border border-slate-200 px-1.5 py-1.5">
                          <div>{r.departmentName}</div>
                          <div className="text-[10px] text-slate-500">{r.designationName || '—'}</div>
                        </td>
                        <td className="border border-slate-200 px-1.5 py-1.5 text-center">{r.fuelType}</td>
                        <td className="border border-slate-200 px-1.5 py-1.5 text-right font-mono">{fmt(r.allocatedLitres)}</td>
                        <td className="border border-slate-200 px-1.5 py-1.5 text-right font-mono">{fmt(r.ratePerLitre)}</td>
                        <td className="border border-slate-200 px-1.5 py-1.5 text-right font-mono">{fmtTotal(r.fullMonthlyAllowance)}</td>
                        <td className="border border-slate-200 px-1.5 py-1.5 text-center font-mono">
                          {r.eligiblePayableDays}/{r.calendarDays || '—'}
                        </td>
                        <td className="border border-slate-200 px-1.5 py-1.5 text-center font-mono">{r.absentDaysDeducted || '—'}</td>
                        <td className="border border-slate-200 px-1.5 py-1.5 text-right font-mono">{fmt(r.adjustmentAmount)}</td>
                        <td className="border border-slate-200 px-1.5 py-1.5 text-right font-mono font-bold bg-slate-100/70">
                          {fmtTotal(r.finalPayableAllowance)}
                        </td>
                        <td className="border border-slate-200 px-1.5 py-1.5 text-center text-[10px] font-semibold">
                          {r.calculationStatus.replace(/_/g, ' ')}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {data.employeeRows.length > 0 && (
                  <tfoot>
                    <tr className="bg-slate-200 font-bold text-slate-900 font-mono">
                      <td colSpan={5} className="border border-slate-400 px-2 py-2 text-right font-sans uppercase text-[10px]">
                        Grand Total ({data.totals.headcount} Beneficiaries)
                      </td>
                      <td className="border border-slate-400 px-1.5 py-2 text-right">{fmt(data.totals.allocatedLitres)}</td>
                      <td className="border border-slate-400 px-1.5 py-2"></td>
                      <td className="border border-slate-400 px-1.5 py-2 text-right">{fmtTotal(data.totals.fullMonthlyAllowance)}</td>
                      <td colSpan={2} className="border border-slate-400 px-1.5 py-2"></td>
                      <td className="border border-slate-400 px-1.5 py-2 text-right">{fmtTotal(data.totals.adjustmentAmount)}</td>
                      <td className="border border-slate-400 px-1.5 py-2 text-right">{fmtTotal(data.totals.finalPayableAllowance)}</td>
                      <td className="border border-slate-400 px-1.5 py-2"></td>
                    </tr>
                  </tfoot>
                )}
              </table>
            ) : (
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="bg-slate-900 text-white text-[10px] uppercase tracking-wide">
                    <th className="border border-slate-700 px-2 py-2 text-center w-8">#</th>
                    <th className="border border-slate-700 px-2 py-2 text-left">Department</th>
                    <th className="border border-slate-700 px-2 py-2 text-center">Beneficiaries</th>
                    <th className="border border-slate-700 px-2 py-2 text-right">Total Litres</th>
                    <th className="border border-slate-700 px-2 py-2 text-right">Full Monthly</th>
                    <th className="border border-slate-700 px-2 py-2 text-right">Adjustments</th>
                    <th className="border border-slate-700 px-2 py-2 text-right">Net Payable</th>
                    <th className="border border-slate-700 px-2 py-2 text-right">Avg. / Staff</th>
                  </tr>
                </thead>
                <tbody>
                  {data.departmentRows.map((d) => (
                    <tr key={d.departmentKey} className="odd:bg-white even:bg-slate-50/70">
                      <td className="border border-slate-200 px-2 py-1.5 text-center font-mono text-slate-500">{d.srNo}</td>
                      <td className="border border-slate-200 px-2 py-1.5 font-semibold">{d.departmentName}</td>
                      <td className="border border-slate-200 px-2 py-1.5 text-center font-mono">{d.headcount}</td>
                      <td className="border border-slate-200 px-2 py-1.5 text-right font-mono">{fmt(d.allocatedLitres)}</td>
                      <td className="border border-slate-200 px-2 py-1.5 text-right font-mono">{fmtTotal(d.fullMonthlyAllowance)}</td>
                      <td className="border border-slate-200 px-2 py-1.5 text-right font-mono">{fmt(d.adjustmentAmount)}</td>
                      <td className="border border-slate-200 px-2 py-1.5 text-right font-mono font-bold bg-slate-100/70">
                        {fmtTotal(d.finalPayableAllowance)}
                      </td>
                      <td className="border border-slate-200 px-2 py-1.5 text-right font-mono">{fmtTotal(d.averageAllowance)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-200 font-bold text-slate-900 font-mono">
                    <td colSpan={2} className="border border-slate-400 px-2 py-2 text-right font-sans uppercase text-[10px]">Grand Total</td>
                    <td className="border border-slate-400 px-2 py-2 text-center">{data.totals.headcount}</td>
                    <td className="border border-slate-400 px-2 py-2 text-right">{fmt(data.totals.allocatedLitres)}</td>
                    <td className="border border-slate-400 px-2 py-2 text-right">{fmtTotal(data.totals.fullMonthlyAllowance)}</td>
                    <td className="border border-slate-400 px-2 py-2 text-right">{fmtTotal(data.totals.adjustmentAmount)}</td>
                    <td className="border border-slate-400 px-2 py-2 text-right">{fmtTotal(data.totals.finalPayableAllowance)}</td>
                    <td className="border border-slate-400 px-2 py-2 text-right">{fmtTotal(data.totals.averageAllowance)}</td>
                  </tr>
                </tfoot>
              </table>
            )}
          </div>

          {data.totals.finalPayableAllowance > 0 && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs">
              <span className="font-bold uppercase text-slate-500 text-[10px] mr-2">Net Fuel Payable in Words:</span>
              <span className="font-semibold text-slate-900 italic">
                {numberToWordsPKR(data.totals.finalPayableAllowance)}
              </span>
            </div>
          )}

          {showSignatures && (
            <div className="grid grid-cols-3 gap-8 pt-8 mt-4 border-t border-slate-200 text-xs">
              {['Prepared By (Fleet / HR)', 'Verified By (Accounts)', 'Approved By (Director / GM)'].map((label) => (
                <div key={label} className="text-center">
                  <div className="border-b border-slate-400 h-8 mb-1.5" />
                  <div className="font-semibold text-slate-800">{label}</div>
                  <div className="text-[10px] text-slate-400">
                    {label.startsWith('Prepared') ? currentUser?.fullName || 'Name & Signature' : 'Name, Signature & Date'}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
