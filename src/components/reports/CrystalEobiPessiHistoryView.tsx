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
  List,
  Users,
  Layers,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  type ContributionTypeFilter,
  type HistoryDetailRow,
  type HistoryEmployeeSummaryRow,
  type HistoryTotals,
  buildHistoryDetailExcelMatrix,
  buildHistorySummaryExcelMatrix,
  formatDisplayDate,
  getDefaultFiscalRange,
} from '../../utils/eobiPessiHistoryReport';

interface HistoryReportMeta {
  formCode: string;
  title: string;
  fromDate: string;
  toDate: string;
  companyId: string | null;
  companyName: string;
  contributionType: ContributionTypeFilter;
  includeDraft: boolean;
  onlyWithContributions: boolean;
  hasFinalizedData: boolean;
  draftBatchCount: number;
  generatedAt: string;
}

interface HistoryReportPayload {
  meta: HistoryReportMeta;
  companies: { id: string; companyName: string; companyCode?: string }[];
  departments: { id: string; departmentName: string }[];
  detailRows: HistoryDetailRow[];
  summaryRows: HistoryEmployeeSummaryRow[];
  totals: HistoryTotals;
}

export interface CrystalEobiPessiHistoryViewProps {
  initialFromDate?: string;
  initialToDate?: string;
  initialCompanyId?: string;
  initialDepartmentId?: string;
  initialEmployeeId?: string;
  initialSearch?: string;
  initialContributionType?: ContributionTypeFilter;
  initialOnlyWithContributions?: boolean;
  initialIncludeDraft?: boolean;
  onBack?: () => void;
}

function applyHistorySheetStyles(
  ws: XLSX.WorkSheet,
  matrix: (string | number)[][],
  view: 'detail' | 'summary',
  contributionType: ContributionTypeFilter
) {
  const showEobi = contributionType !== 'PESSI';
  const showPessi = contributionType !== 'EOBI';
  const colCount = matrix[2]?.length || 1;
  const lastRow = matrix.length;

  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: colCount - 1 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: colCount - 1 } },
  ];

  const colWidths: { wch: number }[] =
    view === 'detail'
      ? [
          { wch: 7 },  // Sr. No.
          { wch: 11 }, // Month
          { wch: 11 }, // Emp. ID
          { wch: 24 }, // Employee Name
          { wch: 22 }, // Father's Name
          { wch: 18 }, // Department
          { wch: 17 }, // CNIC
          ...(showEobi ? [{ wch: 14 }, { wch: 12 }, { wch: 13 }, { wch: 12 }] : []),
          ...(showPessi ? [{ wch: 12 }, { wch: 13 }, { wch: 12 }] : []),
          { wch: 13 }, // Grand Total
          { wch: 11 }, // Status
        ]
      : [
          { wch: 7 },  // Sr. No.
          { wch: 11 }, // Emp. ID
          { wch: 24 }, // Employee Name
          { wch: 22 }, // Father's Name
          { wch: 18 }, // Department
          { wch: 17 }, // CNIC
          ...(showEobi ? [{ wch: 14 }] : []),
          { wch: 9 },  // Months
          ...(showEobi ? [{ wch: 12 }, { wch: 13 }, { wch: 12 }] : []),
          ...(showPessi ? [{ wch: 12 }, { wch: 13 }, { wch: 12 }] : []),
          { wch: 13 }, // Grand Total
        ];
  ws['!cols'] = colWidths;

  const textColIndices = new Set<number>(view === 'detail' ? [2, 6] : [1, 5]);
  if (showEobi) {
    textColIndices.add(view === 'detail' ? 7 : 6);
  }

  for (let r = 3; r < lastRow; r++) {
    for (let c = 0; c < colCount; c++) {
      const ref = XLSX.utils.encode_cell({ r, c });
      const cell = ws[ref];
      if (!cell) continue;
      if (textColIndices.has(c) && r < lastRow - 1) {
        cell.t = 's';
        cell.v = String(cell.v ?? '');
        cell.z = '@';
      } else if (typeof cell.v === 'number') {
        cell.z = c === 0 ? '0' : '#,##0';
      }
    }
  }

  const endColLetter = XLSX.utils.encode_col(colCount - 1);
  ws['!autofilter'] = { ref: `A3:${endColLetter}${Math.max(3, lastRow - 1)}` };
}

export const CrystalEobiPessiHistoryView: React.FC<CrystalEobiPessiHistoryViewProps> = ({
  initialFromDate,
  initialToDate,
  initialCompanyId,
  initialDepartmentId = 'ALL',
  initialEmployeeId = '',
  initialSearch = '',
  initialContributionType = 'ALL',
  initialOnlyWithContributions = true,
  initialIncludeDraft = false,
  onBack,
}) => {
  const { authFetch } = useAuth();
  const defaultRange = getDefaultFiscalRange();

  const [fromDate, setFromDate] = useState<string>(initialFromDate || defaultRange.fromDate);
  const [toDate, setToDate] = useState<string>(initialToDate || defaultRange.toDate);
  const [companyId, setCompanyId] = useState<string>(initialCompanyId || '');
  const [departmentId, setDepartmentId] = useState<string>(initialDepartmentId || 'ALL');
  const [employeeFilter, setEmployeeFilter] = useState<string>(initialEmployeeId || '');
  const [search, setSearch] = useState<string>(initialSearch || '');
  const [contributionType, setContributionType] = useState<ContributionTypeFilter>(
    initialContributionType === 'EOBI' || initialContributionType === 'PESSI'
      ? initialContributionType
      : 'ALL'
  );
  const [onlyWithContributions, setOnlyWithContributions] = useState<boolean>(
    initialOnlyWithContributions
  );
  const [includeDraft, setIncludeDraft] = useState<boolean>(initialIncludeDraft);
  const [viewMode, setViewMode] = useState<'detail' | 'summary'>('detail');

  const [data, setData] = useState<HistoryReportPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (fromDate) params.set('fromDate', fromDate);
      if (toDate) params.set('toDate', toDate);
      if (companyId) params.set('companyId', companyId);
      if (departmentId && departmentId !== 'ALL') params.set('departmentId', departmentId);
      const effectiveSearch = search.trim() || employeeFilter.trim();
      if (employeeFilter.trim() && /^[0-9a-f-]{36}$/i.test(employeeFilter.trim())) {
        params.set('employeeId', employeeFilter.trim());
      } else if (effectiveSearch) {
        params.set('search', effectiveSearch);
      }
      params.set('contributionType', contributionType);
      params.set('includeDraft', includeDraft ? 'true' : 'false');
      params.set('onlyWithContributions', onlyWithContributions ? 'true' : 'false');

      const res = await authFetch(`/api/payroll/eobi-pessi-history-report?${params.toString()}`);
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || 'Failed to load EOBI & PESSI Contribution History');
      }
      const json: HistoryReportPayload = await res.json();
      setData(json);

      if (!companyId && json.meta.companyId) {
        setCompanyId(json.meta.companyId);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to fetch EOBI & PESSI Contribution History.');
    } finally {
      setLoading(false);
    }
  }, [
    authFetch,
    fromDate,
    toDate,
    companyId,
    departmentId,
    employeeFilter,
    search,
    contributionType,
    includeDraft,
    onlyWithContributions,
  ]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const handleCompanyChange = (nextCompanyId: string) => {
    setCompanyId(nextCompanyId);
    setDepartmentId('ALL');
  };

  const handleSearchChange = (nextValue: string) => {
    setSearch(nextValue);
    if (employeeFilter) setEmployeeFilter('');
  };

  const handleExportExcel = () => {
    if (!data) return;
    const companyName = data.meta.companyName || 'Enterprise HRMS';
    const typeLabel =
      contributionType === 'EOBI'
        ? 'EOBI Only'
        : contributionType === 'PESSI'
        ? 'PESSI Only'
        : 'EOBI & PESSI';
    const subtitle = `${typeLabel} Contribution History — ${formatDisplayDate(
      data.meta.fromDate
    )} to ${formatDisplayDate(data.meta.toDate)}${includeDraft ? ' (Includes Draft Payroll)' : ''}`;

    const detailMatrix = buildHistoryDetailExcelMatrix(
      companyName,
      subtitle,
      data.detailRows,
      data.totals,
      contributionType
    );
    const summaryMatrix = buildHistorySummaryExcelMatrix(
      companyName,
      `${subtitle} — Employee Summary`,
      data.summaryRows,
      data.totals,
      contributionType
    );

    const detailWs = XLSX.utils.aoa_to_sheet(detailMatrix);
    applyHistorySheetStyles(detailWs, detailMatrix, 'detail', contributionType);

    const summaryWs = XLSX.utils.aoa_to_sheet(summaryMatrix);
    applyHistorySheetStyles(summaryWs, summaryMatrix, 'summary', contributionType);

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, detailWs, 'Contribution History');
    XLSX.utils.book_append_sheet(wb, summaryWs, 'Employee Summary');

    const safeComp = companyName
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 22);
    const safeRange = `${data.meta.fromDate}_to_${data.meta.toDate}`.replace(/[^0-9a-zA-Z_-]/g, '');
    XLSX.writeFile(wb, `EOBI_PESSI_History_${safeComp}_${safeRange}.xlsx`);
  };

  const handlePrint = () => {
    window.print();
  };

  const detailRows = data?.detailRows || [];
  const summaryRows = data?.summaryRows || [];
  const totals: HistoryTotals = data?.totals || {
    employeeCount: 0,
    periodCount: 0,
    recordCount: 0,
    totalEobiEmployee: 0,
    totalEobiEmployer: 0,
    totalEobi: 0,
    totalPessiEmployee: 0,
    totalPessiEmployer: 0,
    totalPessi: 0,
    grandTotal: 0,
  };

  const showEobi = contributionType !== 'PESSI';
  const showPessi = contributionType !== 'EOBI';
  const activeRowsCount = viewMode === 'detail' ? detailRows.length : summaryRows.length;
  const companyName = data?.meta.companyName || 'ENTERPRISE HRMS';
  const dateSubtitle = `${formatDisplayDate(data?.meta.fromDate || fromDate)} to ${formatDisplayDate(
    data?.meta.toDate || toDate
  )}`;
  const typeSubtitle =
    contributionType === 'EOBI'
      ? 'EOBI Contribution History'
      : contributionType === 'PESSI'
      ? 'PESSI Contribution History'
      : 'EOBI & PESSI Contribution History';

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
                <h2 className="text-base font-bold text-white tracking-tight">
                  EOBI &amp; PESSI Contribution History
                </h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  HR-EPH-01
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Month-wise ledger and aggregated employee summary of EOBI &amp; PESSI contributions over a custom date range
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* View Mode Toggle */}
            <div className="inline-flex rounded-lg bg-slate-800 p-0.5 border border-slate-700">
              <button
                type="button"
                onClick={() => setViewMode('detail')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  viewMode === 'detail'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                Detailed History
              </button>
              <button
                type="button"
                onClick={() => setViewMode('summary')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  viewMode === 'summary'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                Employee Summary
              </button>
            </div>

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
              disabled={!data || activeRowsCount === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              Export Excel (.xlsx)
            </button>
            <ReportPdfDownloadButton
              targetId="crystal-eobi-pessi-history-print-sheet"
              title="EOBI_PESSI_History"
              filenameSuffix={`${fromDate}_to_${toDate}`}
              companyName={companyName}
              orientation="landscape"
              variant="dark"
              disabled={!data || activeRowsCount === 0}
            />
            <button
              type="button"
              onClick={handlePrint}
              disabled={!data || activeRowsCount === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-900 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              Print A4
            </button>
          </div>
        </div>

        {/* Inline Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5 pt-2 border-t border-slate-800">
          <div className="flex flex-col gap-1">
            <label
              htmlFor="eph-from-date"
              className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1"
            >
              <Calendar className="w-3 h-3" /> From Date
            </label>
            <input
              id="eph-from-date"
              type="date"
              value={fromDate}
              max={toDate || undefined}
              onChange={(e) => setFromDate(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-slate-100 rounded-lg px-2 py-1.5 text-xs"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="eph-to-date"
              className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1"
            >
              <Calendar className="w-3 h-3" /> To Date
            </label>
            <input
              id="eph-to-date"
              type="date"
              value={toDate}
              min={fromDate || undefined}
              onChange={(e) => setToDate(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-slate-100 rounded-lg px-2 py-1.5 text-xs"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="eph-company-select"
              className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1"
            >
              <Building2 className="w-3 h-3" /> Company
            </label>
            <select
              id="eph-company-select"
              value={companyId}
              onChange={(e) => handleCompanyChange(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-slate-100 rounded-lg px-2 py-1.5 text-xs"
            >
              {(data?.companies || []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.companyName}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="eph-dept-select"
              className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1"
            >
              <Filter className="w-3 h-3" /> Department
            </label>
            <select
              id="eph-dept-select"
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-slate-100 rounded-lg px-2 py-1.5 text-xs"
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
            <label
              htmlFor="eph-type-select"
              className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1"
            >
              <Layers className="w-3 h-3" /> Type
            </label>
            <select
              id="eph-type-select"
              value={contributionType}
              onChange={(e) => setContributionType(e.target.value as ContributionTypeFilter)}
              className="bg-slate-800 border border-slate-700 text-slate-100 rounded-lg px-2 py-1.5 text-xs"
            >
              <option value="ALL">EOBI &amp; PESSI</option>
              <option value="EOBI">EOBI Only</option>
              <option value="PESSI">PESSI Only</option>
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="eph-search-input"
              className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1"
            >
              <Search className="w-3 h-3" /> Search
            </label>
            <input
              id="eph-search-input"
              type="text"
              value={search}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Emp ID, Name, CNIC, EOBI..."
              className="bg-slate-800 border border-slate-700 text-slate-100 placeholder-slate-500 rounded-lg px-2.5 py-1.5 text-xs"
            />
          </div>

          <div className="flex flex-col justify-end gap-1.5 text-[11px]">
            <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyWithContributions}
                onChange={(e) => setOnlyWithContributions(e.target.checked)}
                className="rounded border-slate-600 bg-slate-800 accent-emerald-500"
              />
              <span>Only contributors</span>
            </label>
            <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeDraft}
                onChange={(e) => setIncludeDraft(e.target.checked)}
                className="rounded border-slate-600 bg-slate-800 accent-amber-500"
              />
              <span>Include draft payroll</span>
            </label>
          </div>
        </div>
      </div>

      {/* Draft availability notice */}
      {!loading && data && !data.meta.hasFinalizedData && data.meta.draftBatchCount > 0 && !includeDraft && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 print:hidden">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              No finalized payroll records found between <strong>{dateSubtitle}</strong>, but{' '}
              <strong>{data.meta.draftBatchCount}</strong> unposted draft payroll batch
              {data.meta.draftBatchCount === 1 ? ' is' : 'es are'} available.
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

      {/* Printable & On-Screen Official Contribution History Sheet */}
      <div
        id="crystal-eobi-pessi-history-print-sheet"
        className="bg-white border border-slate-300 rounded-lg shadow-xs overflow-hidden print:border-none print:shadow-none print:rounded-none"
      >
        <div className="text-center px-6 pt-5 pb-3 border-b border-slate-300 bg-white">
          <h1 className="text-lg font-extrabold text-slate-900 tracking-wide uppercase">
            {companyName.toUpperCase()}
          </h1>
          <p className="text-xs font-semibold text-slate-800 mt-0.5">
            {typeSubtitle} — {viewMode === 'detail' ? 'Month-wise Ledger' : 'Employee Summary'}
          </p>
          <p className="text-[11px] text-slate-600 mt-0.5">
            Period: {dateSubtitle}
            {includeDraft ? ' • Includes Unposted Draft Payroll' : ''}
          </p>
        </div>

        {/* KPI Summary Strip */}
        {!loading && data && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 px-4 py-3 bg-slate-50 border-b border-slate-200">
            <div className="bg-white border border-slate-200 rounded-md px-3 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Employees</div>
              <div className="text-base font-bold text-slate-900 tabular-nums mt-0.5">
                {totals.employeeCount.toLocaleString()}
              </div>
              <div className="text-[10px] text-slate-500 tabular-nums">
                {totals.recordCount.toLocaleString()} ledger rows
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-md px-3 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Months Covered</div>
              <div className="text-base font-bold text-slate-900 tabular-nums mt-0.5">
                {totals.periodCount.toLocaleString()}
              </div>
              <div className="text-[10px] text-slate-500 truncate">{dateSubtitle}</div>
            </div>

            <div className="bg-white border border-slate-200 rounded-md px-3 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Total EOBI</div>
              <div className="text-base font-bold text-slate-900 tabular-nums mt-0.5">
                {totals.totalEobi.toLocaleString()}
              </div>
              <div className="text-[10px] text-slate-500 tabular-nums">
                Emp: {totals.totalEobiEmployee.toLocaleString()} · Empr: {totals.totalEobiEmployer.toLocaleString()}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-md px-3 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Total PESSI</div>
              <div className="text-base font-bold text-slate-900 tabular-nums mt-0.5">
                {totals.totalPessi.toLocaleString()}
              </div>
              <div className="text-[10px] text-slate-500 tabular-nums">
                Emp: {totals.totalPessiEmployee.toLocaleString()} · Empr: {totals.totalPessiEmployer.toLocaleString()}
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-900 rounded-md px-3 py-2 text-white col-span-2 sm:col-span-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-300">Combined Total</div>
              <div className="text-base font-bold tabular-nums mt-0.5">
                {totals.grandTotal.toLocaleString()}
              </div>
              <div className="text-[10px] text-slate-300">
                {contributionType === 'EOBI'
                  ? 'EOBI Contributions'
                  : contributionType === 'PESSI'
                  ? 'PESSI Contributions'
                  : 'EOBI + PESSI'}
              </div>
            </div>
          </div>
        )}

        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-500 text-xs">
            <Loader2 className="w-6 h-6 animate-spin text-slate-600" />
            <span>Loading EOBI &amp; PESSI Contribution History...</span>
          </div>
        ) : viewMode === 'detail' ? (
          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full border-collapse text-[10.5px] text-slate-900">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-900">
                  <th className="border border-slate-400 px-1.5 py-2 font-bold text-center w-9">Sr.</th>
                  <th className="border border-slate-400 px-1.5 py-2 font-bold text-center whitespace-nowrap">Month</th>
                  <th className="border border-slate-400 px-1.5 py-2 font-bold text-left whitespace-nowrap">Emp. ID</th>
                  <th className="border border-slate-400 px-1.5 py-2 font-bold text-left">Employee Name</th>
                  <th className="border border-slate-400 px-1.5 py-2 font-bold text-left">Father&apos;s Name</th>
                  <th className="border border-slate-400 px-1.5 py-2 font-bold text-left">Department</th>
                  <th className="border border-slate-400 px-1.5 py-2 font-bold text-left whitespace-nowrap">CNIC</th>
                  {showEobi && (
                    <>
                      <th className="border border-slate-400 px-1.5 py-2 font-bold text-left whitespace-nowrap">EOBI No.</th>
                      <th className="border border-slate-400 px-1.5 py-2 font-bold text-right">EOBI (Emp)</th>
                      <th className="border border-slate-400 px-1.5 py-2 font-bold text-right">EOBI (Empr)</th>
                      <th className="border border-slate-400 px-1.5 py-2 font-bold text-right bg-slate-200/70">EOBI Total</th>
                    </>
                  )}
                  {showPessi && (
                    <>
                      <th className="border border-slate-400 px-1.5 py-2 font-bold text-right">PESSI (Emp)</th>
                      <th className="border border-slate-400 px-1.5 py-2 font-bold text-right">PESSI (Empr)</th>
                      <th className="border border-slate-400 px-1.5 py-2 font-bold text-right bg-slate-200/70">PESSI Total</th>
                    </>
                  )}
                  <th className="border border-slate-400 px-1.5 py-2 font-bold text-right bg-slate-200">Grand Total</th>
                  <th className="border border-slate-400 px-1.5 py-2 font-bold text-center">Status</th>
                </tr>
              </thead>
              <tbody>
                {detailRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={9 + (showEobi ? 4 : 0) + (showPessi ? 3 : 0)}
                      className="border border-slate-300 py-10 text-center text-slate-500"
                    >
                      No EOBI or PESSI contribution records found between {dateSubtitle} for the selected filters.
                    </td>
                  </tr>
                ) : (
                  detailRows.map((r) => (
                    <tr key={r.rowKey} className="hover:bg-slate-50/80">
                      <td className="border border-slate-300 px-1.5 py-1 text-center tabular-nums">{r.srNo}</td>
                      <td className="border border-slate-300 px-1.5 py-1 text-center font-medium whitespace-nowrap">
                        {r.monthLabel}
                      </td>
                      <td className="border border-slate-300 px-1.5 py-1 text-left font-mono whitespace-nowrap">
                        {r.empId}
                      </td>
                      <td className="border border-slate-300 px-1.5 py-1 text-left whitespace-nowrap">
                        {r.employeeName}
                      </td>
                      <td className="border border-slate-300 px-1.5 py-1 text-left whitespace-nowrap">
                        {r.fatherName}
                      </td>
                      <td className="border border-slate-300 px-1.5 py-1 text-left whitespace-nowrap">
                        {r.departmentName}
                      </td>
                      <td className="border border-slate-300 px-1.5 py-1 text-left font-mono whitespace-nowrap">
                        {r.cnic || '—'}
                      </td>
                      {showEobi && (
                        <>
                          <td className="border border-slate-300 px-1.5 py-1 text-left font-mono whitespace-nowrap">
                            {r.eobiNo || '—'}
                          </td>
                          <td className="border border-slate-300 px-1.5 py-1 text-right tabular-nums">
                            {r.eobiEmployee.toLocaleString()}
                          </td>
                          <td className="border border-slate-300 px-1.5 py-1 text-right tabular-nums">
                            {r.eobiEmployer.toLocaleString()}
                          </td>
                          <td className="border border-slate-300 px-1.5 py-1 text-right tabular-nums font-semibold bg-slate-50">
                            {r.eobiTotal.toLocaleString()}
                          </td>
                        </>
                      )}
                      {showPessi && (
                        <>
                          <td className="border border-slate-300 px-1.5 py-1 text-right tabular-nums">
                            {r.pessiEmployee.toLocaleString()}
                          </td>
                          <td className="border border-slate-300 px-1.5 py-1 text-right tabular-nums">
                            {r.pessiEmployer.toLocaleString()}
                          </td>
                          <td className="border border-slate-300 px-1.5 py-1 text-right tabular-nums font-semibold bg-slate-50">
                            {r.pessiTotal.toLocaleString()}
                          </td>
                        </>
                      )}
                      <td className="border border-slate-300 px-1.5 py-1 text-right tabular-nums font-bold bg-slate-100/70">
                        {r.grandTotal.toLocaleString()}
                      </td>
                      <td className="border border-slate-300 px-1.5 py-1 text-center">
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-bold tracking-wide ${
                            r.source === 'DRAFT'
                              ? 'bg-amber-100 text-amber-800 border border-amber-300'
                              : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          }`}
                        >
                          {r.source === 'DRAFT' ? 'DRAFT' : 'FINAL'}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {detailRows.length > 0 && (
                <tfoot>
                  <tr className="bg-slate-200 font-bold text-slate-900">
                    <td colSpan={7 + (showEobi ? 1 : 0)} className="border border-slate-400 px-1.5 py-1.5 text-right">
                      Total ({totals.recordCount} Records / {totals.employeeCount} Employees):
                    </td>
                    {showEobi && (
                      <>
                        <td className="border border-slate-400 px-1.5 py-1.5 text-right tabular-nums">
                          {totals.totalEobiEmployee.toLocaleString()}
                        </td>
                        <td className="border border-slate-400 px-1.5 py-1.5 text-right tabular-nums">
                          {totals.totalEobiEmployer.toLocaleString()}
                        </td>
                        <td className="border border-slate-400 px-1.5 py-1.5 text-right tabular-nums">
                          {totals.totalEobi.toLocaleString()}
                        </td>
                      </>
                    )}
                    {showPessi && (
                      <>
                        <td className="border border-slate-400 px-1.5 py-1.5 text-right tabular-nums">
                          {totals.totalPessiEmployee.toLocaleString()}
                        </td>
                        <td className="border border-slate-400 px-1.5 py-1.5 text-right tabular-nums">
                          {totals.totalPessiEmployer.toLocaleString()}
                        </td>
                        <td className="border border-slate-400 px-1.5 py-1.5 text-right tabular-nums">
                          {totals.totalPessi.toLocaleString()}
                        </td>
                      </>
                    )}
                    <td className="border border-slate-400 px-1.5 py-1.5 text-right tabular-nums">
                      {totals.grandTotal.toLocaleString()}
                    </td>
                    <td className="border border-slate-400 px-1.5 py-1.5"></td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full border-collapse text-[10.5px] text-slate-900">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-900">
                  <th className="border border-slate-400 px-1.5 py-2 font-bold text-center w-9">Sr.</th>
                  <th className="border border-slate-400 px-1.5 py-2 font-bold text-left whitespace-nowrap">Emp. ID</th>
                  <th className="border border-slate-400 px-1.5 py-2 font-bold text-left">Employee Name</th>
                  <th className="border border-slate-400 px-1.5 py-2 font-bold text-left">Father&apos;s Name</th>
                  <th className="border border-slate-400 px-1.5 py-2 font-bold text-left">Department</th>
                  <th className="border border-slate-400 px-1.5 py-2 font-bold text-left whitespace-nowrap">CNIC</th>
                  {showEobi && (
                    <th className="border border-slate-400 px-1.5 py-2 font-bold text-left whitespace-nowrap">EOBI No.</th>
                  )}
                  <th className="border border-slate-400 px-1.5 py-2 font-bold text-center">Months</th>
                  {showEobi && (
                    <>
                      <th className="border border-slate-400 px-1.5 py-2 font-bold text-right">EOBI (Emp)</th>
                      <th className="border border-slate-400 px-1.5 py-2 font-bold text-right">EOBI (Empr)</th>
                      <th className="border border-slate-400 px-1.5 py-2 font-bold text-right bg-slate-200/70">EOBI Total</th>
                    </>
                  )}
                  {showPessi && (
                    <>
                      <th className="border border-slate-400 px-1.5 py-2 font-bold text-right">PESSI (Emp)</th>
                      <th className="border border-slate-400 px-1.5 py-2 font-bold text-right">PESSI (Empr)</th>
                      <th className="border border-slate-400 px-1.5 py-2 font-bold text-right bg-slate-200/70">PESSI Total</th>
                    </>
                  )}
                  <th className="border border-slate-400 px-1.5 py-2 font-bold text-right bg-slate-200">Grand Total</th>
                </tr>
              </thead>
              <tbody>
                {summaryRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8 + (showEobi ? 4 : 0) + (showPessi ? 3 : 0)}
                      className="border border-slate-300 py-10 text-center text-slate-500"
                    >
                      No EOBI or PESSI contribution records found between {dateSubtitle} for the selected filters.
                    </td>
                  </tr>
                ) : (
                  summaryRows.map((r) => (
                    <tr key={r.employeeDbId} className="hover:bg-slate-50/80">
                      <td className="border border-slate-300 px-1.5 py-1 text-center tabular-nums">{r.srNo}</td>
                      <td className="border border-slate-300 px-1.5 py-1 text-left font-mono whitespace-nowrap">
                        {r.empId}
                      </td>
                      <td className="border border-slate-300 px-1.5 py-1 text-left whitespace-nowrap">
                        {r.employeeName}
                      </td>
                      <td className="border border-slate-300 px-1.5 py-1 text-left whitespace-nowrap">
                        {r.fatherName}
                      </td>
                      <td className="border border-slate-300 px-1.5 py-1 text-left whitespace-nowrap">
                        {r.departmentName}
                      </td>
                      <td className="border border-slate-300 px-1.5 py-1 text-left font-mono whitespace-nowrap">
                        {r.cnic || '—'}
                      </td>
                      {showEobi && (
                        <td className="border border-slate-300 px-1.5 py-1 text-left font-mono whitespace-nowrap">
                          {r.eobiNo || '—'}
                        </td>
                      )}
                      <td className="border border-slate-300 px-1.5 py-1 text-center tabular-nums font-medium">
                        {r.monthsCount}
                      </td>
                      {showEobi && (
                        <>
                          <td className="border border-slate-300 px-1.5 py-1 text-right tabular-nums">
                            {r.eobiEmployee.toLocaleString()}
                          </td>
                          <td className="border border-slate-300 px-1.5 py-1 text-right tabular-nums">
                            {r.eobiEmployer.toLocaleString()}
                          </td>
                          <td className="border border-slate-300 px-1.5 py-1 text-right tabular-nums font-semibold bg-slate-50">
                            {r.eobiTotal.toLocaleString()}
                          </td>
                        </>
                      )}
                      {showPessi && (
                        <>
                          <td className="border border-slate-300 px-1.5 py-1 text-right tabular-nums">
                            {r.pessiEmployee.toLocaleString()}
                          </td>
                          <td className="border border-slate-300 px-1.5 py-1 text-right tabular-nums">
                            {r.pessiEmployer.toLocaleString()}
                          </td>
                          <td className="border border-slate-300 px-1.5 py-1 text-right tabular-nums font-semibold bg-slate-50">
                            {r.pessiTotal.toLocaleString()}
                          </td>
                        </>
                      )}
                      <td className="border border-slate-300 px-1.5 py-1 text-right tabular-nums font-bold bg-slate-100/70">
                        {r.grandTotal.toLocaleString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {summaryRows.length > 0 && (
                <tfoot>
                  <tr className="bg-slate-200 font-bold text-slate-900">
                    <td colSpan={6 + (showEobi ? 1 : 0)} className="border border-slate-400 px-1.5 py-1.5 text-right">
                      Total ({totals.employeeCount} Employees):
                    </td>
                    <td className="border border-slate-400 px-1.5 py-1.5 text-center tabular-nums">
                      {totals.periodCount}
                    </td>
                    {showEobi && (
                      <>
                        <td className="border border-slate-400 px-1.5 py-1.5 text-right tabular-nums">
                          {totals.totalEobiEmployee.toLocaleString()}
                        </td>
                        <td className="border border-slate-400 px-1.5 py-1.5 text-right tabular-nums">
                          {totals.totalEobiEmployer.toLocaleString()}
                        </td>
                        <td className="border border-slate-400 px-1.5 py-1.5 text-right tabular-nums">
                          {totals.totalEobi.toLocaleString()}
                        </td>
                      </>
                    )}
                    {showPessi && (
                      <>
                        <td className="border border-slate-400 px-1.5 py-1.5 text-right tabular-nums">
                          {totals.totalPessiEmployee.toLocaleString()}
                        </td>
                        <td className="border border-slate-400 px-1.5 py-1.5 text-right tabular-nums">
                          {totals.totalPessiEmployer.toLocaleString()}
                        </td>
                        <td className="border border-slate-400 px-1.5 py-1.5 text-right tabular-nums">
                          {totals.totalPessi.toLocaleString()}
                        </td>
                      </>
                    )}
                    <td className="border border-slate-400 px-1.5 py-1.5 text-right tabular-nums">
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
