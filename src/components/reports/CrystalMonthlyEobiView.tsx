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
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  EOBI_PORTAL_HEADERS,
  buildEobiExcelMatrix,
  formatEobiReturnTitle,
  type MonthlyEobiReportRow,
  type MonthlyEobiTotals,
} from '../../utils/eobiReport';

interface EobiReportMeta {
  formCode: string;
  title: string;
  salaryMonth: string;
  companyId: string | null;
  companyName: string;
  periodId: string | null;
  periodName: string;
  periodStatus: string | null;
  monthDays: number;
  hasFinalizedData: boolean;
  hasDraftBatch: boolean;
  draftBatchNumber: string | null;
  includeDraft: boolean;
  onlyWithEobi: boolean;
  generatedAt: string;
}

interface EobiReportPayload {
  meta: EobiReportMeta;
  companies: { id: string; companyName: string; companyCode?: string }[];
  periods: { id: string; periodName: string; salaryMonth: string; status: string }[];
  departments: { id: string; departmentName: string }[];
  rows: MonthlyEobiReportRow[];
  totals: MonthlyEobiTotals;
}

export interface CrystalMonthlyEobiViewProps {
  initialPeriodId?: string;
  initialMonth?: string;
  initialCompanyId?: string;
  initialDepartmentId?: string;
  initialSearch?: string;
  initialIncludeDraft?: boolean;
  initialOnlyWithEobi?: boolean;
  onBack?: () => void;
}

export const CrystalMonthlyEobiView: React.FC<CrystalMonthlyEobiViewProps> = ({
  initialPeriodId,
  initialMonth,
  initialCompanyId,
  initialDepartmentId = 'ALL',
  initialSearch = '',
  initialIncludeDraft = false,
  initialOnlyWithEobi = true,
  onBack,
}) => {
  const { authFetch } = useAuth();

  const [companyId, setCompanyId] = useState<string>(initialCompanyId || '');
  const [periodId, setPeriodId] = useState<string>(initialPeriodId || '');
  const [month, setMonth] = useState<string>(initialMonth || '');
  const [departmentId, setDepartmentId] = useState<string>(initialDepartmentId || 'ALL');
  const [search, setSearch] = useState<string>(initialSearch || '');
  const [includeDraft, setIncludeDraft] = useState<boolean>(initialIncludeDraft);
  const [onlyWithEobi, setOnlyWithEobi] = useState<boolean>(initialOnlyWithEobi);

  const [data, setData] = useState<EobiReportPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (companyId) params.set('companyId', companyId);
      if (periodId) params.set('periodId', periodId);
      else if (month) params.set('month', month);
      if (departmentId && departmentId !== 'ALL') params.set('departmentId', departmentId);
      if (search.trim()) params.set('search', search.trim());
      params.set('includeDraft', includeDraft ? 'true' : 'false');
      params.set('onlyWithEobi', onlyWithEobi ? 'true' : 'false');

      const res = await authFetch(`/api/payroll/monthly-eobi-report?${params.toString()}`);
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || 'Failed to load Monthly EOBI Report');
      }
      const json: EobiReportPayload = await res.json();
      setData(json);

      // Sync dropdown defaults when first resolved server-side
      if (!companyId && json.meta.companyId) {
        setCompanyId(json.meta.companyId);
      }
      if (!periodId && json.meta.periodId) {
        setPeriodId(json.meta.periodId);
      }
      if (!month && json.meta.salaryMonth) {
        setMonth(json.meta.salaryMonth);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to fetch Monthly EOBI Report.');
    } finally {
      setLoading(false);
    }
  }, [authFetch, companyId, periodId, month, departmentId, search, includeDraft, onlyWithEobi]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const handleCompanyChange = (nextCompanyId: string) => {
    setCompanyId(nextCompanyId);
    setPeriodId('');
    setMonth('');
    setDepartmentId('ALL');
  };

  const handlePeriodChange = (nextPeriodId: string) => {
    setPeriodId(nextPeriodId);
    const matched = data?.periods.find((p) => p.id === nextPeriodId);
    if (matched) setMonth(matched.salaryMonth);
  };

  const handleExportExcel = () => {
    if (!data) return;
    const matrix = buildEobiExcelMatrix(data.meta.companyName, data.meta.salaryMonth, data.rows);
    const ws = XLSX.utils.aoa_to_sheet(matrix);

    // Merge row 1 (Company Name) and row 2 (Subtitle) across columns A:N (indices 0..13)
    ws['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 13 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 13 } },
    ];

    // Column widths tuned cleanly to the EOBI portal upload sheet
    ws['!cols'] = [
      { wch: 7 },  // Sr. No.
      { wch: 11 }, // Emp. ID
      { wch: 24 }, // NAME
      { wch: 24 }, // FATHER'S NAME
      { wch: 15 }, // EOBI NO.
      { wch: 18 }, // CNIC
      { wch: 8 },  // NIC
      { wch: 14 }, // DATE OF BIRTH
      { wch: 14 }, // DATE OF JOINING
      { wch: 10 }, // DOE
      { wch: 16 }, // NO. OF DAYS WORKED
      { wch: 18 }, // Employer's Contribution
      { wch: 18 }, // Employee's Contribution
      { wch: 12 }, // Total
    ];

    // Force text formatting on Emp. ID, EOBI NO., CNIC, and NIC so Excel preserves exact values (e.g. avoids scientific notation)
    // and apply integer comma number formatting on contribution columns L, M, N (data rows start at Excel row 4).
    const textColIndices = new Set<number>([1, 4, 5, 6]);
    for (let r = 3; r < matrix.length; r++) {
      for (const colIdx of textColIndices) {
        const cellRef = XLSX.utils.encode_cell({ r, c: colIdx });
        if (ws[cellRef]) {
          ws[cellRef].t = 's';
          ws[cellRef].v = String(ws[cellRef].v ?? '');
          ws[cellRef].z = '@';
        }
      }
      for (const colIdx of [11, 12, 13]) {
        const cellRef = XLSX.utils.encode_cell({ r, c: colIdx });
        if (ws[cellRef] && typeof ws[cellRef].v === 'number') {
          ws[cellRef].z = '#,##0';
        }
      }
    }

    // Center align letterhead titles & header row via basic SheetJS metadata
    ws['!autofilter'] = { ref: `A3:N${Math.max(3, matrix.length)}` };

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Monthly EOBI');

    const safeMonth = (data.meta.salaryMonth || 'Period').replace(/[^0-9-]/g, '');
    const safeComp = (data.meta.companyName || 'Company').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 24);
    XLSX.writeFile(wb, `Monthly_EOBI_Return_${safeComp}_${safeMonth}.xlsx`);
  };

  const handlePrint = () => {
    window.print();
  };

  const rows = data?.rows || [];
  const totals = data?.totals || {
    employeeCount: 0,
    totalEmployerContribution: 0,
    totalEmployeeContribution: 0,
    grandTotal: 0,
  };
  const companyName = data?.meta.companyName || 'ENTERPRISE HRMS';
  const returnTitle = data?.meta.title || formatEobiReturnTitle(month);

  return (
    <div className="space-y-4">
      {/* Control Toolbar (hidden in print) */}
      <div className="bg-slate-900 text-white rounded-xl p-4 shadow-sm border border-slate-800 space-y-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>
            )}
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-white tracking-tight">Monthly EOBI Report</h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  HR-EOB-01
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Portal-ready monthly EOBI contribution return sheet matching official upload column headings
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={fetchReport}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={!data || rows.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              Export Excel (.xlsx)
            </button>
            <ReportPdfDownloadButton
              targetId="crystal-monthly-eobi-print-sheet"
              title="Monthly_EOBI_Return"
              filenameSuffix={data?.meta?.salaryMonth || month}
              companyName={companyName}
              orientation="landscape"
              variant="dark"
              disabled={!data || rows.length === 0}
            />
            <button
              type="button"
              onClick={handlePrint}
              disabled={!data || rows.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-900 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              Print A4
            </button>
          </div>
        </div>

        {/* Filters Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-2 border-t border-slate-800">
          <div className="flex flex-col gap-1">
            <label htmlFor="eobi-company-select" className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 flex items-center gap-1">
              <Building2 className="w-3 h-3" /> Company
            </label>
            <select
              id="eobi-company-select"
              value={companyId}
              onChange={(e) => handleCompanyChange(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-slate-100 rounded-lg px-2.5 py-1.5 text-xs"
            >
              {(data?.companies || []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.companyName}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="eobi-period-select" className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 flex items-center gap-1">
              <Calendar className="w-3 h-3" /> Payroll Month
            </label>
            <select
              id="eobi-period-select"
              value={periodId}
              onChange={(e) => handlePeriodChange(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-slate-100 rounded-lg px-2.5 py-1.5 text-xs"
            >
              {(data?.periods || []).length === 0 && (
                <option value="">No payroll periods</option>
              )}
              {(data?.periods || []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.periodName} ({p.salaryMonth})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="eobi-dept-select" className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 flex items-center gap-1">
              <Filter className="w-3 h-3" /> Department
            </label>
            <select
              id="eobi-dept-select"
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-slate-100 rounded-lg px-2.5 py-1.5 text-xs"
            >
              <option value="ALL">All Departments</option>
              {(data?.departments || []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.departmentName}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="eobi-search-input" className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 flex items-center gap-1">
              <Search className="w-3 h-3" /> Search
            </label>
            <input
              id="eobi-search-input"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Emp ID, Name, EOBI, CNIC..."
              className="bg-slate-800 border border-slate-700 text-slate-100 placeholder-slate-500 rounded-lg px-2.5 py-1.5 text-xs"
            />
          </div>

          <div className="flex flex-col justify-end gap-1.5 text-xs">
            <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyWithEobi}
                onChange={(e) => setOnlyWithEobi(e.target.checked)}
                className="rounded border-slate-600 bg-slate-800 accent-emerald-500"
              />
              <span>Only EOBI contributors</span>
            </label>
            <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeDraft}
                onChange={(e) => setIncludeDraft(e.target.checked)}
                className="rounded border-slate-600 bg-slate-800 accent-amber-500"
              />
              <span>Include unposted draft payroll</span>
            </label>
          </div>
        </div>
      </div>

      {/* Draft notice if selected period has no finalized results yet */}
      {!loading && data && !data.meta.hasFinalizedData && data.meta.hasDraftBatch && !includeDraft && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 print:hidden">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              No finalized payroll exists for <strong>{data.meta.periodName}</strong>, but draft batch{' '}
              <strong className="font-mono">{data.meta.draftBatchNumber}</strong> is available.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setIncludeDraft(true)}
            className="px-3 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
          >
            Include Draft Payroll
          </button>
        </div>
      )}

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-lg text-xs font-medium print:hidden">
          {error}
        </div>
      )}

      {/* Printable & On-Screen Official EOBI Return Sheet */}
      <div
        id="crystal-monthly-eobi-print-sheet"
        className="bg-white border border-slate-300 rounded-lg shadow-xs overflow-hidden print:border-none print:shadow-none print:rounded-none"
      >
        {/* Exact Centered Letterhead */}
        <div className="text-center px-6 pt-5 pb-3 border-b border-slate-300 bg-white">
          <h1 className="text-lg font-extrabold text-slate-900 tracking-wide uppercase">
            {companyName.toUpperCase()}
          </h1>
          <p className="text-xs font-medium text-slate-700 mt-0.5">{returnTitle}</p>
        </div>

        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-500 text-xs">
            <Loader2 className="w-6 h-6 animate-spin text-slate-600" />
            <span>Loading Monthly EOBI Return...</span>
          </div>
        ) : (
          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full border-collapse text-[11px] text-slate-900">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-900">
                  {EOBI_PORTAL_HEADERS.map((header) => (
                    <th
                      key={header}
                      className="border border-slate-400 px-2 py-2 font-bold text-slate-900 text-center align-middle whitespace-nowrap"
                    >
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={EOBI_PORTAL_HEADERS.length}
                      className="border border-slate-300 py-10 text-center text-slate-500"
                    >
                      No EOBI contribution records found for the selected payroll month and filters.
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => (
                    <tr key={r.employeeDbId} className="hover:bg-slate-50/70">
                      <td className="border border-slate-300 px-2 py-1 text-center tabular-nums">{r.srNo}</td>
                      <td className="border border-slate-300 px-2 py-1 text-left font-mono whitespace-nowrap">{r.empId}</td>
                      <td className="border border-slate-300 px-2 py-1 text-left whitespace-nowrap">{r.name}</td>
                      <td className="border border-slate-300 px-2 py-1 text-left whitespace-nowrap">{r.fatherName}</td>
                      <td className="border border-slate-300 px-2 py-1 text-left font-mono whitespace-nowrap">{r.eobiNo || '—'}</td>
                      <td className="border border-slate-300 px-2 py-1 text-left font-mono whitespace-nowrap">{r.cnic}</td>
                      <td className="border border-slate-300 px-2 py-1 text-left font-mono whitespace-nowrap">{r.nic}</td>
                      <td className="border border-slate-300 px-2 py-1 text-center tabular-nums whitespace-nowrap">{r.dateOfBirth}</td>
                      <td className="border border-slate-300 px-2 py-1 text-center tabular-nums whitespace-nowrap">{r.dateOfJoining}</td>
                      <td className="border border-slate-300 px-2 py-1 text-center tabular-nums whitespace-nowrap">{r.doe}</td>
                      <td className="border border-slate-300 px-2 py-1 text-center tabular-nums">{r.daysWorked}</td>
                      <td className="border border-slate-300 px-2 py-1 text-right tabular-nums whitespace-nowrap">
                        {r.employerContribution.toLocaleString()}
                      </td>
                      <td className="border border-slate-300 px-2 py-1 text-right tabular-nums whitespace-nowrap">
                        {r.employeeContribution.toLocaleString()}
                      </td>
                      <td className="border border-slate-300 px-2 py-1 text-right font-semibold tabular-nums whitespace-nowrap">
                        {r.total.toLocaleString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {rows.length > 0 && (
                <tfoot>
                  <tr className="bg-slate-100 font-bold text-slate-900">
                    <td colSpan={11} className="border border-slate-400 px-2 py-1.5 text-right">
                      Total ({totals.employeeCount} Employees):
                    </td>
                    <td className="border border-slate-400 px-2 py-1.5 text-right tabular-nums whitespace-nowrap">
                      {totals.totalEmployerContribution.toLocaleString()}
                    </td>
                    <td className="border border-slate-400 px-2 py-1.5 text-right tabular-nums whitespace-nowrap">
                      {totals.totalEmployeeContribution.toLocaleString()}
                    </td>
                    <td className="border border-slate-400 px-2 py-1.5 text-right tabular-nums whitespace-nowrap">
                      {totals.grandTotal.toLocaleString()}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
