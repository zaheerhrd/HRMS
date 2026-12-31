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
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { numberToWordsPKR } from '../../utils/pdfExport';
import {
  type SalaryDepartmentSummaryRow,
  type SalaryRegisterEmployeeRow,
  type SalarySummaryTotals,
  buildDepartmentSummaryExcelMatrix,
  buildSalaryRegisterExcelMatrix,
  formatSalaryMonthTitle,
} from '../../utils/monthlySalarySummaryReport';

interface SalarySummaryMeta {
  formCode: string;
  title: string;
  salaryMonth: string;
  companyId: string | null;
  companyName: string;
  periodId: string | null;
  periodName: string;
  periodStatus: string | null;
  hasFinalizedData: boolean;
  hasDraftBatch: boolean;
  draftBatchNumber: string | null;
  includeDraft: boolean;
  generatedAt: string;
}

interface SalarySummaryPayload {
  meta: SalarySummaryMeta;
  companies: { id: string; companyName: string; companyCode?: string }[];
  periods: { id: string; periodName: string; salaryMonth: string; status: string }[];
  departments: { id: string; departmentName: string }[];
  departmentRows: SalaryDepartmentSummaryRow[];
  employeeRows: SalaryRegisterEmployeeRow[];
  totals: SalarySummaryTotals;
}

export interface CrystalMonthlySalarySummaryViewProps {
  variant?: 'summary' | 'register';
  initialPeriodId?: string;
  initialMonth?: string;
  initialCompanyId?: string;
  initialDepartmentId?: string;
  initialPaymentMethod?: string;
  initialSearch?: string;
  initialViewMode?: 'department' | 'employee';
  initialIncludeDraft?: boolean;
  initialShowEmployerCost?: boolean;
  initialShowKpi?: boolean;
  initialShowSignatures?: boolean;
  onBack?: () => void;
}

function applySalarySheetFormatting(
  ws: XLSX.WorkSheet,
  matrix: (string | number)[][],
  isRegister: boolean,
  showEmployerCost: boolean
) {
  const colCount = matrix[2]?.length || 1;
  const lastRow = matrix.length;
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: colCount - 1 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: colCount - 1 } },
  ];

  ws['!cols'] = isRegister
    ? [
        { wch: 7 },  // Sr
        { wch: 11 }, // Emp ID
        { wch: 22 }, // Name
        { wch: 20 }, // Father
        { wch: 16 }, // Dept
        { wch: 18 }, // Desig
        { wch: 9 },  // Worked
        { wch: 12 }, // Basic
        { wch: 12 }, // Allowances
        { wch: 12 }, // Gross
        { wch: 10 }, // OT
        { wch: 14 }, // Variable
        { wch: 13 }, // Total Earn
        { wch: 11 }, // Tax
        { wch: 11 }, // Loan
        { wch: 10 }, // EOBI
        { wch: 10 }, // PESSI
        { wch: 12 }, // Att/LWP
        { wch: 11 }, // Other
        { wch: 13 }, // Total Ded
        { wch: 13 }, // Net
        { wch: 12 }, // Cash
        { wch: 12 }, // Bank
        { wch: 9 },  // Mode
        ...(showEmployerCost ? [{ wch: 11 }, { wch: 11 }, { wch: 15 }] : []),
        { wch: 10 }, // Status
      ]
    : [
        { wch: 7 },  // Sr
        { wch: 22 }, // Dept
        { wch: 10 }, // Headcount
        { wch: 13 }, // Basic
        { wch: 13 }, // Allowances
        { wch: 13 }, // Gross
        { wch: 11 }, // OT
        { wch: 16 }, // Variable
        { wch: 14 }, // Total Earn
        { wch: 12 }, // Tax
        { wch: 12 }, // Loan
        { wch: 11 }, // EOBI
        { wch: 11 }, // PESSI
        { wch: 12 }, // Att/LWP
        { wch: 11 }, // Other
        { wch: 14 }, // Total Ded
        { wch: 14 }, // Net
        { wch: 13 }, // Cash
        { wch: 13 }, // Bank
        ...(showEmployerCost ? [{ wch: 11 }, { wch: 11 }, { wch: 16 }] : []),
      ];

  for (let r = 3; r < lastRow; r++) {
    for (let c = 0; c < colCount; c++) {
      const ref = XLSX.utils.encode_cell({ r, c });
      const cell = ws[ref];
      if (!cell) continue;
      if (isRegister && c === 1 && r < lastRow - 1) {
        cell.t = 's';
        cell.v = String(cell.v ?? '');
        cell.z = '@';
      } else if (typeof cell.v === 'number') {
        if (c === 0 || (!isRegister && c === 2)) cell.z = '0';
        else if (isRegister && c === 6) cell.z = '0.0';
        else cell.z = '#,##0';
      }
    }
  }

  const endCol = XLSX.utils.encode_col(colCount - 1);
  ws['!autofilter'] = { ref: `A3:${endCol}${Math.max(3, lastRow - 1)}` };
}

export const CrystalMonthlySalarySummaryView: React.FC<CrystalMonthlySalarySummaryViewProps> = ({
  variant = 'summary',
  initialPeriodId,
  initialMonth,
  initialCompanyId,
  initialDepartmentId = 'ALL',
  initialPaymentMethod = 'ALL',
  initialSearch = '',
  initialViewMode,
  initialIncludeDraft = false,
  initialShowEmployerCost = true,
  initialShowKpi = true,
  initialShowSignatures = true,
  onBack,
}) => {
  const { authFetch } = useAuth();
  const isRegisterVariant = variant === 'register';
  const defaultFormCode = isRegisterVariant ? 'HR-MSR-01' : 'HR-MSS-01';
  const defaultHeading = isRegisterVariant ? 'Monthly Salary Report' : 'Monthly Salary Summary';

  const [companyId, setCompanyId] = useState<string>(initialCompanyId || '');
  const [periodId, setPeriodId] = useState<string>(initialPeriodId || '');
  const [month, setMonth] = useState<string>(initialMonth || '');
  const [departmentId, setDepartmentId] = useState<string>(initialDepartmentId || 'ALL');
  const [paymentMethod, setPaymentMethod] = useState<string>(initialPaymentMethod || 'ALL');
  const [search, setSearch] = useState<string>(initialSearch || '');
  const [viewMode, setViewMode] = useState<'department' | 'employee'>(
    initialViewMode || (isRegisterVariant ? 'employee' : 'department')
  );
  const [includeDraft, setIncludeDraft] = useState<boolean>(initialIncludeDraft);
  const [showEmployerCost, setShowEmployerCost] = useState<boolean>(initialShowEmployerCost);
  const [showKpi, setShowKpi] = useState<boolean>(initialShowKpi);
  const [showSignatures, setShowSignatures] = useState<boolean>(initialShowSignatures);

  const [data, setData] = useState<SalarySummaryPayload | null>(null);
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
      if (paymentMethod && paymentMethod !== 'ALL') params.set('paymentMethod', paymentMethod);
      if (search.trim()) params.set('search', search.trim());
      params.set('includeDraft', includeDraft ? 'true' : 'false');

      const res = await authFetch(`/api/payroll/monthly-salary-summary-report?${params.toString()}`);
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || `Failed to load ${defaultHeading}`);
      }
      const json: SalarySummaryPayload = await res.json();
      setData(json);

      if (!companyId && json.meta.companyId) setCompanyId(json.meta.companyId);
      if (!periodId && json.meta.periodId) setPeriodId(json.meta.periodId);
      if (!month && json.meta.salaryMonth) setMonth(json.meta.salaryMonth);
    } catch (err: any) {
      setError(err?.message || `Unable to fetch ${defaultHeading}.`);
    } finally {
      setLoading(false);
    }
  }, [authFetch, companyId, periodId, month, departmentId, paymentMethod, search, includeDraft, defaultHeading]);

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
    const companyName = data.meta.companyName || 'Enterprise HRMS';
    const baseTitle = formatSalaryMonthTitle(data.meta.salaryMonth, defaultHeading);
    const draftTag = includeDraft ? ' (Includes Draft Payroll)' : '';

    const deptMatrix = buildDepartmentSummaryExcelMatrix(
      companyName,
      `${baseTitle} — Department Summary${draftTag}`,
      data.departmentRows,
      data.totals,
      showEmployerCost
    );
    const regMatrix = buildSalaryRegisterExcelMatrix(
      companyName,
      `${baseTitle} — Employee Salary Register${draftTag}`,
      data.employeeRows,
      data.totals,
      showEmployerCost
    );

    const deptWs = XLSX.utils.aoa_to_sheet(deptMatrix);
    applySalarySheetFormatting(deptWs, deptMatrix, false, showEmployerCost);

    const regWs = XLSX.utils.aoa_to_sheet(regMatrix);
    applySalarySheetFormatting(regWs, regMatrix, true, showEmployerCost);

    const wb = XLSX.utils.book_new();
    if (isRegisterVariant) {
      XLSX.utils.book_append_sheet(wb, regWs, 'Salary Register');
      XLSX.utils.book_append_sheet(wb, deptWs, 'Department Summary');
    } else {
      XLSX.utils.book_append_sheet(wb, deptWs, 'Department Summary');
      XLSX.utils.book_append_sheet(wb, regWs, 'Employee Register');
    }

    const safeComp = companyName.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 22);
    const safeMonth = (data.meta.salaryMonth || 'Period').replace(/[^0-9-]/g, '');
    const filePrefix = isRegisterVariant ? 'Monthly_Salary_Report' : 'Monthly_Salary_Summary';
    XLSX.writeFile(wb, `${filePrefix}_${safeComp}_${safeMonth}.xlsx`);
  };

  const handlePrint = () => window.print();

  const departmentRows = data?.departmentRows || [];
  const employeeRows = data?.employeeRows || [];
  const totals: SalarySummaryTotals = data?.totals || {
    headcount: 0,
    departmentCount: 0,
    basicSalary: 0,
    allowancesTotal: 0,
    grossSalary: 0,
    overtimeAmount: 0,
    variableAdditions: 0,
    totalEarnings: 0,
    taxDeduction: 0,
    loanDeduction: 0,
    eobiDeduction: 0,
    pessiDeduction: 0,
    attendanceAndLwpDeduction: 0,
    otherDeductions: 0,
    totalDeductions: 0,
    netSalary: 0,
    cashPayable: 0,
    bankPayable: 0,
    eobiEmployer: 0,
    pessiEmployer: 0,
    totalEmployerCost: 0,
  };

  const activeRowsCount = viewMode === 'department' ? departmentRows.length : employeeRows.length;
  const companyName = data?.meta.companyName || 'ENTERPRISE HRMS';
  const periodTitle = formatSalaryMonthTitle(data?.meta.salaryMonth || month, defaultHeading);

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
                <h2 className="text-base font-bold text-white tracking-tight">{defaultHeading}</h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  {defaultFormCode}
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                {isRegisterVariant
                  ? 'Complete monthly employee-wise salary register with earnings, deductions, net payable, and disbursement split'
                  : 'Executive department-wise monthly payroll summary with earnings, deductions, disbursement split, and employer cost'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* View Mode Toggle */}
            <div className="inline-flex rounded-lg bg-slate-800 p-0.5 border border-slate-700">
              <button
                type="button"
                onClick={() => setViewMode('department')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  viewMode === 'department'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                Dept. Summary
              </button>
              <button
                type="button"
                onClick={() => setViewMode('employee')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  viewMode === 'employee'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                Employee Register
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
              targetId="crystal-monthly-salary-summary-print-sheet"
              title={defaultHeading}
              filenameSuffix={data?.meta?.salaryMonth || month}
              companyName={data?.meta?.companyName || 'Continental Plastic Industries (Pvt) Ltd.'}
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
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-2 border-t border-slate-800">
          <div className="flex flex-col gap-1">
            <label htmlFor="mss-company" className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <Building2 className="w-3 h-3" /> Company
            </label>
            <select
              id="mss-company"
              value={companyId}
              onChange={(e) => handleCompanyChange(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-slate-100 rounded-lg px-2 py-1.5 text-xs"
            >
              {(data?.companies || []).map((c) => (
                <option key={c.id} value={c.id}>{c.companyName}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="mss-period" className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <Calendar className="w-3 h-3" /> Payroll Month
            </label>
            <select
              id="mss-period"
              value={periodId}
              onChange={(e) => handlePeriodChange(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-slate-100 rounded-lg px-2 py-1.5 text-xs"
            >
              {(data?.periods || []).length === 0 && <option value="">{month || 'No payroll periods'}</option>}
              {(data?.periods || []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.periodName} ({p.salaryMonth})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="mss-dept" className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <Filter className="w-3 h-3" /> Department
            </label>
            <select
              id="mss-dept"
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-slate-100 rounded-lg px-2 py-1.5 text-xs"
            >
              <option value="ALL">All Departments</option>
              {(data?.departments || []).map((d) => (
                <option key={d.id} value={d.id}>{d.departmentName}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="mss-paymode" className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <Wallet className="w-3 h-3" /> Payment Method
            </label>
            <select
              id="mss-paymode"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-slate-100 rounded-lg px-2 py-1.5 text-xs"
            >
              <option value="ALL">All Methods</option>
              <option value="ONLINE_TRANSFER">Bank Transfer</option>
              <option value="CASH">Cash</option>
              <option value="CROSS_CHEQUE">Cross Cheque</option>
              <option value="SPLIT">Split (Cash + Bank)</option>
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="mss-search" className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <Search className="w-3 h-3" /> Search
            </label>
            <input
              id="mss-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Emp ID, Name, Designation..."
              className="bg-slate-800 border border-slate-700 text-slate-100 placeholder-slate-500 rounded-lg px-2.5 py-1.5 text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-[11px] pt-1">
          <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeDraft}
              onChange={(e) => setIncludeDraft(e.target.checked)}
              className="rounded border-slate-600 bg-slate-800 accent-amber-500"
            />
            <span>Include unposted draft payroll</span>
          </label>
          <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showEmployerCost}
              onChange={(e) => setShowEmployerCost(e.target.checked)}
              className="rounded border-slate-600 bg-slate-800 accent-emerald-500"
            />
            <span>Show employer cost columns</span>
          </label>
          <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showKpi}
              onChange={(e) => setShowKpi(e.target.checked)}
              className="rounded border-slate-600 bg-slate-800 accent-indigo-500"
            />
            <span>Show KPI summary</span>
          </label>
          <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showSignatures}
              onChange={(e) => setShowSignatures(e.target.checked)}
              className="rounded border-slate-600 bg-slate-800 accent-indigo-500"
            />
            <span>Include sign-off block</span>
          </label>
        </div>
      </div>

      {/* Draft availability notice */}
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

      {/* Printable & On-Screen Official Salary Summary / Report Sheet */}
      <div
        id="crystal-monthly-salary-summary-print-sheet"
        className="bg-white border border-slate-300 rounded-lg shadow-xs overflow-hidden print:border-none print:shadow-none print:rounded-none"
      >
        <div className="text-center px-6 pt-5 pb-3 border-b border-slate-300 bg-white">
          <h1 className="text-lg font-extrabold text-slate-900 tracking-wide uppercase">
            {companyName.toUpperCase()}
          </h1>
          <p className="text-xs font-semibold text-slate-800 mt-0.5">
            {periodTitle} ({defaultFormCode})
          </p>
          <p className="text-[11px] text-slate-600 mt-0.5">
            {viewMode === 'department' ? 'Department-wise Summary View' : 'Employee Salary Register View'}
            {data?.meta.periodStatus ? ` • Period Status: ${data.meta.periodStatus}` : ''}
            {includeDraft ? ' • Includes Unposted Draft Payroll' : ''}
          </p>
        </div>

        {/* KPI Summary Strip */}
        {showKpi && !loading && data && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 px-4 py-3 bg-slate-50 border-b border-slate-200">
            <div className="bg-white border border-slate-200 rounded-md px-3 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Employees</div>
              <div className="text-base font-bold text-slate-900 tabular-nums mt-0.5">
                {totals.headcount.toLocaleString()}
              </div>
              <div className="text-[10px] text-slate-500">
                {totals.departmentCount} department{totals.departmentCount === 1 ? '' : 's'}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-md px-3 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Total Earnings</div>
              <div className="text-base font-bold text-slate-900 tabular-nums mt-0.5">
                {totals.totalEarnings.toLocaleString()}
              </div>
              <div className="text-[10px] text-slate-500 tabular-nums">
                Gross: {totals.grossSalary.toLocaleString()}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-md px-3 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Total Deductions</div>
              <div className="text-base font-bold text-rose-700 tabular-nums mt-0.5">
                {totals.totalDeductions.toLocaleString()}
              </div>
              <div className="text-[10px] text-slate-500 tabular-nums">
                Tax: {totals.taxDeduction.toLocaleString()} · Loan: {totals.loanDeduction.toLocaleString()}
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-900 rounded-md px-3 py-2 text-white">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-300">Net Salary Payable</div>
              <div className="text-base font-bold tabular-nums mt-0.5">
                {totals.netSalary.toLocaleString()}
              </div>
              <div className="text-[10px] text-slate-300 tabular-nums">
                Cash: {totals.cashPayable.toLocaleString()} · Bank: {totals.bankPayable.toLocaleString()}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-md px-3 py-2 col-span-2 sm:col-span-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Employer Cost</div>
              <div className="text-base font-bold text-slate-900 tabular-nums mt-0.5">
                {totals.totalEmployerCost.toLocaleString()}
              </div>
              <div className="text-[10px] text-slate-500 tabular-nums">
                EOBI: {totals.eobiEmployer.toLocaleString()} · PESSI: {totals.pessiEmployer.toLocaleString()}
              </div>
            </div>
          </div>
        )}

        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-500 text-xs">
            <Loader2 className="w-6 h-6 animate-spin text-slate-600" />
            <span>Loading {defaultHeading}...</span>
          </div>
        ) : (
          <>
            {viewMode === 'department' ? (
              <div className="overflow-x-auto print:overflow-visible">
                <table className="w-full border-collapse text-[10px] text-slate-900">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-900">
                      <th className="border border-slate-400 px-1 py-2 font-bold text-center w-7">Sr.</th>
                      <th className="border border-slate-400 px-1.5 py-2 font-bold text-left">Department</th>
                      <th className="border border-slate-400 px-1 py-2 font-bold text-center">Staff</th>
                      <th className="border border-slate-400 px-1 py-2 font-bold text-right">Basic</th>
                      <th className="border border-slate-400 px-1 py-2 font-bold text-right">Allowances</th>
                      <th className="border border-slate-400 px-1 py-2 font-bold text-right bg-slate-200/50">Gross</th>
                      <th className="border border-slate-400 px-1 py-2 font-bold text-right">OT</th>
                      <th className="border border-slate-400 px-1 py-2 font-bold text-right">Bonus/Other</th>
                      <th className="border border-slate-400 px-1 py-2 font-bold text-right bg-slate-200/70">Total Earn.</th>
                      <th className="border border-slate-400 px-1 py-2 font-bold text-right">Tax</th>
                      <th className="border border-slate-400 px-1 py-2 font-bold text-right">Loan</th>
                      <th className="border border-slate-400 px-1 py-2 font-bold text-right">EOBI</th>
                      <th className="border border-slate-400 px-1 py-2 font-bold text-right">PESSI</th>
                      <th className="border border-slate-400 px-1 py-2 font-bold text-right">Att./LWP</th>
                      <th className="border border-slate-400 px-1 py-2 font-bold text-right">Other</th>
                      <th className="border border-slate-400 px-1 py-2 font-bold text-right bg-rose-50">Total Ded.</th>
                      <th className="border border-slate-400 px-1.5 py-2 font-bold text-right bg-slate-200">Net Salary</th>
                      <th className="border border-slate-400 px-1 py-2 font-bold text-right">Cash</th>
                      <th className="border border-slate-400 px-1 py-2 font-bold text-right">Bank</th>
                      {showEmployerCost && (
                        <>
                          <th className="border border-slate-400 px-1 py-2 font-bold text-right">Empr. EOBI</th>
                          <th className="border border-slate-400 px-1 py-2 font-bold text-right">Empr. PESSI</th>
                          <th className="border border-slate-400 px-1 py-2 font-bold text-right bg-slate-200/70">Total Cost</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {departmentRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={19 + (showEmployerCost ? 3 : 0)}
                          className="border border-slate-300 py-10 text-center text-slate-500"
                        >
                          No payroll records found for the selected month and filters.
                        </td>
                      </tr>
                    ) : (
                      departmentRows.map((r) => (
                        <tr key={r.departmentKey} className="hover:bg-slate-50/80">
                          <td className="border border-slate-300 px-1 py-1 text-center tabular-nums">{r.srNo}</td>
                          <td className="border border-slate-300 px-1.5 py-1 text-left font-medium whitespace-nowrap">{r.departmentName}</td>
                          <td className="border border-slate-300 px-1 py-1 text-center tabular-nums font-semibold">{r.headcount}</td>
                          <td className="border border-slate-300 px-1 py-1 text-right tabular-nums">{r.basicSalary.toLocaleString()}</td>
                          <td className="border border-slate-300 px-1 py-1 text-right tabular-nums">{r.allowancesTotal.toLocaleString()}</td>
                          <td className="border border-slate-300 px-1 py-1 text-right tabular-nums bg-slate-50">{r.grossSalary.toLocaleString()}</td>
                          <td className="border border-slate-300 px-1 py-1 text-right tabular-nums">{r.overtimeAmount.toLocaleString()}</td>
                          <td className="border border-slate-300 px-1 py-1 text-right tabular-nums">{r.variableAdditions.toLocaleString()}</td>
                          <td className="border border-slate-300 px-1 py-1 text-right tabular-nums font-semibold bg-slate-50">{r.totalEarnings.toLocaleString()}</td>
                          <td className="border border-slate-300 px-1 py-1 text-right tabular-nums">{r.taxDeduction.toLocaleString()}</td>
                          <td className="border border-slate-300 px-1 py-1 text-right tabular-nums">{r.loanDeduction.toLocaleString()}</td>
                          <td className="border border-slate-300 px-1 py-1 text-right tabular-nums">{r.eobiDeduction.toLocaleString()}</td>
                          <td className="border border-slate-300 px-1 py-1 text-right tabular-nums">{r.pessiDeduction.toLocaleString()}</td>
                          <td className="border border-slate-300 px-1 py-1 text-right tabular-nums">{r.attendanceAndLwpDeduction.toLocaleString()}</td>
                          <td className="border border-slate-300 px-1 py-1 text-right tabular-nums">{r.otherDeductions.toLocaleString()}</td>
                          <td className="border border-slate-300 px-1 py-1 text-right tabular-nums font-semibold bg-rose-50/60">{r.totalDeductions.toLocaleString()}</td>
                          <td className="border border-slate-300 px-1.5 py-1 text-right tabular-nums font-bold bg-slate-100/70">{r.netSalary.toLocaleString()}</td>
                          <td className="border border-slate-300 px-1 py-1 text-right tabular-nums">{r.cashPayable.toLocaleString()}</td>
                          <td className="border border-slate-300 px-1 py-1 text-right tabular-nums">{r.bankPayable.toLocaleString()}</td>
                          {showEmployerCost && (
                            <>
                              <td className="border border-slate-300 px-1 py-1 text-right tabular-nums">{r.eobiEmployer.toLocaleString()}</td>
                              <td className="border border-slate-300 px-1 py-1 text-right tabular-nums">{r.pessiEmployer.toLocaleString()}</td>
                              <td className="border border-slate-300 px-1 py-1 text-right tabular-nums font-semibold bg-slate-50">{r.totalEmployerCost.toLocaleString()}</td>
                            </>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                  {departmentRows.length > 0 && (
                    <tfoot>
                      <tr className="bg-slate-200 font-bold text-slate-900">
                        <td colSpan={2} className="border border-slate-400 px-1.5 py-1.5 text-right">Grand Total:</td>
                        <td className="border border-slate-400 px-1 py-1.5 text-center tabular-nums">{totals.headcount}</td>
                        <td className="border border-slate-400 px-1 py-1.5 text-right tabular-nums">{totals.basicSalary.toLocaleString()}</td>
                        <td className="border border-slate-400 px-1 py-1.5 text-right tabular-nums">{totals.allowancesTotal.toLocaleString()}</td>
                        <td className="border border-slate-400 px-1 py-1.5 text-right tabular-nums">{totals.grossSalary.toLocaleString()}</td>
                        <td className="border border-slate-400 px-1 py-1.5 text-right tabular-nums">{totals.overtimeAmount.toLocaleString()}</td>
                        <td className="border border-slate-400 px-1 py-1.5 text-right tabular-nums">{totals.variableAdditions.toLocaleString()}</td>
                        <td className="border border-slate-400 px-1 py-1.5 text-right tabular-nums">{totals.totalEarnings.toLocaleString()}</td>
                        <td className="border border-slate-400 px-1 py-1.5 text-right tabular-nums">{totals.taxDeduction.toLocaleString()}</td>
                        <td className="border border-slate-400 px-1 py-1.5 text-right tabular-nums">{totals.loanDeduction.toLocaleString()}</td>
                        <td className="border border-slate-400 px-1 py-1.5 text-right tabular-nums">{totals.eobiDeduction.toLocaleString()}</td>
                        <td className="border border-slate-400 px-1 py-1.5 text-right tabular-nums">{totals.pessiDeduction.toLocaleString()}</td>
                        <td className="border border-slate-400 px-1 py-1.5 text-right tabular-nums">{totals.attendanceAndLwpDeduction.toLocaleString()}</td>
                        <td className="border border-slate-400 px-1 py-1.5 text-right tabular-nums">{totals.otherDeductions.toLocaleString()}</td>
                        <td className="border border-slate-400 px-1 py-1.5 text-right tabular-nums">{totals.totalDeductions.toLocaleString()}</td>
                        <td className="border border-slate-400 px-1.5 py-1.5 text-right tabular-nums">{totals.netSalary.toLocaleString()}</td>
                        <td className="border border-slate-400 px-1 py-1.5 text-right tabular-nums">{totals.cashPayable.toLocaleString()}</td>
                        <td className="border border-slate-400 px-1 py-1.5 text-right tabular-nums">{totals.bankPayable.toLocaleString()}</td>
                        {showEmployerCost && (
                          <>
                            <td className="border border-slate-400 px-1 py-1.5 text-right tabular-nums">{totals.eobiEmployer.toLocaleString()}</td>
                            <td className="border border-slate-400 px-1 py-1.5 text-right tabular-nums">{totals.pessiEmployer.toLocaleString()}</td>
                            <td className="border border-slate-400 px-1 py-1.5 text-right tabular-nums">{totals.totalEmployerCost.toLocaleString()}</td>
                          </>
                        )}
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            ) : (
              <div className="overflow-x-auto print:overflow-visible">
                <table className="w-full border-collapse text-[9.5px] text-slate-900">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-900">
                      <th className="border border-slate-400 px-1 py-1.5 font-bold text-center w-6">Sr.</th>
                      <th className="border border-slate-400 px-1 py-1.5 font-bold text-left whitespace-nowrap">Emp. ID</th>
                      <th className="border border-slate-400 px-1 py-1.5 font-bold text-left">Employee Name</th>
                      <th className="border border-slate-400 px-1 py-1.5 font-bold text-left">Department</th>
                      <th className="border border-slate-400 px-1 py-1.5 font-bold text-left">Designation</th>
                      <th className="border border-slate-400 px-1 py-1.5 font-bold text-center">Days</th>
                      <th className="border border-slate-400 px-1 py-1.5 font-bold text-right">Basic</th>
                      <th className="border border-slate-400 px-1 py-1.5 font-bold text-right">Allow.</th>
                      <th className="border border-slate-400 px-1 py-1.5 font-bold text-right">OT</th>
                      <th className="border border-slate-400 px-1 py-1.5 font-bold text-right">Add.</th>
                      <th className="border border-slate-400 px-1 py-1.5 font-bold text-right bg-slate-200/70">Earnings</th>
                      <th className="border border-slate-400 px-1 py-1.5 font-bold text-right">Tax</th>
                      <th className="border border-slate-400 px-1 py-1.5 font-bold text-right">Loan</th>
                      <th className="border border-slate-400 px-1 py-1.5 font-bold text-right">EOBI</th>
                      <th className="border border-slate-400 px-1 py-1.5 font-bold text-right">PESSI</th>
                      <th className="border border-slate-400 px-1 py-1.5 font-bold text-right">Att./Oth.</th>
                      <th className="border border-slate-400 px-1 py-1.5 font-bold text-right bg-rose-50">Total Ded.</th>
                      <th className="border border-slate-400 px-1 py-1.5 font-bold text-right bg-slate-200">Net Salary</th>
                      <th className="border border-slate-400 px-1 py-1.5 font-bold text-right">Cash</th>
                      <th className="border border-slate-400 px-1 py-1.5 font-bold text-right">Bank</th>
                      {showEmployerCost && (
                        <th className="border border-slate-400 px-1 py-1.5 font-bold text-right bg-slate-200/70">Total Cost</th>
                      )}
                      <th className="border border-slate-400 px-1 py-1.5 font-bold text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {employeeRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={21 + (showEmployerCost ? 1 : 0)}
                          className="border border-slate-300 py-10 text-center text-slate-500"
                        >
                          No payroll records found for the selected month and filters.
                        </td>
                      </tr>
                    ) : (
                      employeeRows.map((r) => (
                        <tr key={r.employeeDbId} className="hover:bg-slate-50/80">
                          <td className="border border-slate-300 px-1 py-1 text-center tabular-nums">{r.srNo}</td>
                          <td className="border border-slate-300 px-1 py-1 text-left font-mono whitespace-nowrap">{r.empId}</td>
                          <td className="border border-slate-300 px-1 py-1 text-left whitespace-nowrap font-medium">{r.employeeName}</td>
                          <td className="border border-slate-300 px-1 py-1 text-left whitespace-nowrap">{r.departmentName}</td>
                          <td className="border border-slate-300 px-1 py-1 text-left whitespace-nowrap">{r.designationName}</td>
                          <td className="border border-slate-300 px-1 py-1 text-center tabular-nums">{r.workedDays}</td>
                          <td className="border border-slate-300 px-1 py-1 text-right tabular-nums">{r.basicSalary.toLocaleString()}</td>
                          <td className="border border-slate-300 px-1 py-1 text-right tabular-nums">{r.allowancesTotal.toLocaleString()}</td>
                          <td className="border border-slate-300 px-1 py-1 text-right tabular-nums">{r.overtimeAmount.toLocaleString()}</td>
                          <td className="border border-slate-300 px-1 py-1 text-right tabular-nums">{r.variableAdditions.toLocaleString()}</td>
                          <td className="border border-slate-300 px-1 py-1 text-right tabular-nums font-semibold bg-slate-50">{r.totalEarnings.toLocaleString()}</td>
                          <td className="border border-slate-300 px-1 py-1 text-right tabular-nums">{r.taxDeduction.toLocaleString()}</td>
                          <td className="border border-slate-300 px-1 py-1 text-right tabular-nums">{r.loanDeduction.toLocaleString()}</td>
                          <td className="border border-slate-300 px-1 py-1 text-right tabular-nums">{r.eobiDeduction.toLocaleString()}</td>
                          <td className="border border-slate-300 px-1 py-1 text-right tabular-nums">{r.pessiDeduction.toLocaleString()}</td>
                          <td className="border border-slate-300 px-1 py-1 text-right tabular-nums">
                            {(r.attendanceAndLwpDeduction + r.otherDeductions).toLocaleString()}
                          </td>
                          <td className="border border-slate-300 px-1 py-1 text-right tabular-nums font-semibold bg-rose-50/60">{r.totalDeductions.toLocaleString()}</td>
                          <td className="border border-slate-300 px-1 py-1 text-right tabular-nums font-bold bg-slate-100/70">{r.netSalary.toLocaleString()}</td>
                          <td className="border border-slate-300 px-1 py-1 text-right tabular-nums">{r.cashPayable.toLocaleString()}</td>
                          <td className="border border-slate-300 px-1 py-1 text-right tabular-nums">{r.bankPayable.toLocaleString()}</td>
                          {showEmployerCost && (
                            <td className="border border-slate-300 px-1 py-1 text-right tabular-nums font-semibold bg-slate-50">
                              {r.totalEmployerCost.toLocaleString()}
                            </td>
                          )}
                          <td className="border border-slate-300 px-1 py-1 text-center">
                            <span
                              className={`inline-block px-1 py-0.5 rounded text-[8.5px] font-bold border ${
                                r.source === 'DRAFT'
                                  ? 'bg-amber-100 text-amber-800 border-amber-300'
                                  : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              }`}
                            >
                              {r.source === 'DRAFT' ? 'DRAFT' : 'FINAL'}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {employeeRows.length > 0 && (
                    <tfoot>
                      <tr className="bg-slate-200 font-bold text-slate-900">
                        <td colSpan={6} className="border border-slate-400 px-1.5 py-1.5 text-right">
                          Total ({totals.headcount} Employees):
                        </td>
                        <td className="border border-slate-400 px-1 py-1.5 text-right tabular-nums">{totals.basicSalary.toLocaleString()}</td>
                        <td className="border border-slate-400 px-1 py-1.5 text-right tabular-nums">{totals.allowancesTotal.toLocaleString()}</td>
                        <td className="border border-slate-400 px-1 py-1.5 text-right tabular-nums">{totals.overtimeAmount.toLocaleString()}</td>
                        <td className="border border-slate-400 px-1 py-1.5 text-right tabular-nums">{totals.variableAdditions.toLocaleString()}</td>
                        <td className="border border-slate-400 px-1 py-1.5 text-right tabular-nums">{totals.totalEarnings.toLocaleString()}</td>
                        <td className="border border-slate-400 px-1 py-1.5 text-right tabular-nums">{totals.taxDeduction.toLocaleString()}</td>
                        <td className="border border-slate-400 px-1 py-1.5 text-right tabular-nums">{totals.loanDeduction.toLocaleString()}</td>
                        <td className="border border-slate-400 px-1 py-1.5 text-right tabular-nums">{totals.eobiDeduction.toLocaleString()}</td>
                        <td className="border border-slate-400 px-1 py-1.5 text-right tabular-nums">{totals.pessiDeduction.toLocaleString()}</td>
                        <td className="border border-slate-400 px-1 py-1.5 text-right tabular-nums">
                          {(totals.attendanceAndLwpDeduction + totals.otherDeductions).toLocaleString()}
                        </td>
                        <td className="border border-slate-400 px-1 py-1.5 text-right tabular-nums">{totals.totalDeductions.toLocaleString()}</td>
                        <td className="border border-slate-400 px-1 py-1.5 text-right tabular-nums">{totals.netSalary.toLocaleString()}</td>
                        <td className="border border-slate-400 px-1 py-1.5 text-right tabular-nums">{totals.cashPayable.toLocaleString()}</td>
                        <td className="border border-slate-400 px-1 py-1.5 text-right tabular-nums">{totals.bankPayable.toLocaleString()}</td>
                        {showEmployerCost && (
                          <td className="border border-slate-400 px-1 py-1.5 text-right tabular-nums">{totals.totalEmployerCost.toLocaleString()}</td>
                        )}
                        <td className="border border-slate-400 px-1 py-1.5"></td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            )}

            {/* Amount in Words + Disbursement & Statutory Summary */}
            {activeRowsCount > 0 && (
              <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/70 space-y-2.5">
                <div className="flex flex-wrap items-baseline gap-2 text-xs">
                  <span className="font-bold text-slate-700 shrink-0">Net Payable in Words:</span>
                  <span className="italic text-slate-900">{numberToWordsPKR(totals.netSalary)}</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[11px]">
                  <div className="bg-white border border-slate-200 rounded-md px-3 py-2 flex items-center justify-between">
                    <span className="text-slate-600 font-medium">Cash Disbursement</span>
                    <span className="font-bold text-slate-900 tabular-nums">{totals.cashPayable.toLocaleString()}</span>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-md px-3 py-2 flex items-center justify-between">
                    <span className="text-slate-600 font-medium">Online Bank Transfer</span>
                    <span className="font-bold text-slate-900 tabular-nums">{totals.bankPayable.toLocaleString()}</span>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-md px-3 py-2 flex items-center justify-between">
                    <span className="text-slate-600 font-medium">Statutory Total (Tax + EOBI + PESSI)</span>
                    <span className="font-bold text-slate-900 tabular-nums">
                      {(
                        totals.taxDeduction +
                        totals.eobiDeduction +
                        totals.eobiEmployer +
                        totals.pessiDeduction +
                        totals.pessiEmployer
                      ).toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Institutional Sign-off Block */}
            {showSignatures && activeRowsCount > 0 && (
              <div className="grid grid-cols-3 gap-8 px-8 pt-10 pb-6 border-t border-slate-200 bg-white">
                {['Prepared By (HR / Payroll)', 'Checked By (Accounts / Finance)', 'Approved By (GM / Director)'].map(
                  (role) => (
                    <div key={role} className="text-center">
                      <div className="border-t border-slate-700 pt-1.5 text-[10px] font-semibold text-slate-700 uppercase tracking-wider">
                        {role}
                      </div>
                    </div>
                  )
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
