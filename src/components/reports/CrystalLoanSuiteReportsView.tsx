import React, { useCallback, useEffect, useState } from 'react';
import * as XLSX from '../../utils/excelAdapter.ts';
import {
  AlertTriangle,
  Archive,
  Banknote,
  FileCheck2,
  RefreshCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatDate } from '../../utils/dateUtils';
import { formatStatusLabel } from '../../utils/uiLabels';
import {
  CrystalLeavePdfColumn,
  CrystalLeavePdfFooterCell,
  exportCrystalLeaveReportToPDF,
} from '../../utils/crystalLeavePdfExport';
import {
  CrystalLeaveReportShell,
  LeaveKpiCard,
} from './CrystalLeaveReportShell';

interface LoanOptionCompany {
  id: string;
  companyName: string;
  companyCode?: string;
}

interface LoanOptionDepartment {
  id: string;
  departmentName: string;
}

interface LoanOptionType {
  id: string;
  typeCode: string;
  typeName: string;
}

interface LoanReportResponse<TRow, TSummary> {
  meta: {
    formCode: string;
    companyId: string;
    companyName: string;
    fromDate: string | null;
    toDate: string | null;
    asOfDate?: string | null;
    generatedAt: string;
    generatedBy: string;
  };
  companies: LoanOptionCompany[];
  departments: LoanOptionDepartment[];
  loanTypes?: LoanOptionType[];
  rows: TRow[];
  summary: TSummary;
}

export interface CrystalLoanBaseProps {
  initialCompanyId?: string;
  initialDepartmentId?: string;
  initialFromDate?: string;
  initialToDate?: string;
  initialSearch?: string;
  initialShowKpi?: boolean;
  initialShowSignatures?: boolean;
  onBack?: () => void;
}

const INPUT_CLS =
  'px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/30';

function fmtAmt(value: unknown): string {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return '0';
  return n.toLocaleString('en-US', {
    minimumFractionDigits: Math.abs(n % 1) > 0.001 ? 2 : 0,
    maximumFractionDigits: 2,
  });
}

function fmtPkr(value: unknown): string {
  return `PKR ${fmtAmt(value)}`;
}

function fmtPeriodRange(fromDate: string, toDate: string, fallback = 'All Dates'): string {
  if (fromDate && toDate) return `${formatDate(fromDate)} to ${formatDate(toDate)}`;
  if (fromDate) return `From ${formatDate(fromDate)}`;
  if (toDate) return `Up to ${formatDate(toDate)}`;
  return fallback;
}

function statusBadgeClass(value: string): string {
  const s = String(value || '').toUpperCase();
  if (
    s === 'RECOVERED' ||
    s === 'POSTED' ||
    s === 'SETTLED' ||
    s === 'CLOSED' ||
    s === 'APPROVED' ||
    s === 'APPLIED' ||
    s === 'REGULAR_COMPLETION'
  ) {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
  if (
    s === 'PENDING' ||
    s === 'APPROVAL_PENDING' ||
    s === 'PARTIALLY_RECOVERED' ||
    s === 'PARTIALLY_PAID' ||
    s === 'SUSPENDED' ||
    s === 'REQUESTED' ||
    s === 'CLARIFICATION_REQUESTED' ||
    s === 'EARLY_SETTLEMENT' ||
    s === 'SEPARATION_SETTLEMENT'
  ) {
    return 'bg-amber-50 text-amber-700 border-amber-200';
  }
  if (
    s === 'REJECTED' ||
    s === 'OVERDUE' ||
    s === 'DEFAULTED' ||
    s === 'REVERSED' ||
    s === 'WRITE_OFF'
  ) {
    return 'bg-rose-50 text-rose-700 border-rose-200';
  }
  if (s === 'DISBURSED' || s === 'WAIVED' || s === 'ACTIVE') {
    return 'bg-blue-50 text-blue-700 border-blue-200';
  }
  return 'bg-slate-100 text-slate-700 border-slate-200';
}

function StatusPill({ value }: { value: string | null | undefined }) {
  const raw = String(value || '');
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-semibold whitespace-nowrap ${statusBadgeClass(
        raw
      )}`}
    >
      {formatStatusLabel(raw)}
    </span>
  );
}

function EmptyRowsNotice({ colSpan, label }: { colSpan: number; label: string }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-12 text-center text-xs text-slate-500">
        No {label} records matched the selected filters.
      </td>
    </tr>
  );
}

function downloadExcelSheet(
  sheetName: string,
  filename: string,
  records: Record<string, any>[]
): void {
  const ws = XLSX.utils.json_to_sheet(records);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

function buildFilterSummary(parts: Array<[string, string | null | undefined]>): string {
  return parts
    .filter(([, v]) => Boolean(v && v.trim() && v !== 'ALL'))
    .map(([k, v]) => `${k}: ${v}`)
    .join(' | ');
}

function LoanScopeFilters({
  companies,
  departments,
  companyId,
  setCompanyId,
  departmentId,
  setDepartmentId,
  fromDate,
  setFromDate,
  toDate,
  setToDate,
  search,
  setSearch,
  dateLabel = 'Date',
  searchPlaceholder = 'Search emp / ref #...',
  extra,
}: {
  companies: LoanOptionCompany[];
  departments: LoanOptionDepartment[];
  companyId: string;
  setCompanyId: (v: string) => void;
  departmentId: string;
  setDepartmentId: (v: string) => void;
  fromDate: string;
  setFromDate: (v: string) => void;
  toDate: string;
  setToDate: (v: string) => void;
  search: string;
  setSearch: (v: string) => void;
  dateLabel?: string;
  searchPlaceholder?: string;
  extra?: React.ReactNode;
}) {
  return (
    <>
      <select
        aria-label="Company"
        value={companyId}
        onChange={(e) => setCompanyId(e.target.value)}
        className={INPUT_CLS}
      >
        <option value="ALL">All Companies</option>
        {companies.map((c) => (
          <option key={c.id} value={c.id}>
            {c.companyName}
          </option>
        ))}
      </select>

      <select
        aria-label="Department"
        value={departmentId}
        onChange={(e) => setDepartmentId(e.target.value)}
        className={INPUT_CLS}
      >
        <option value="ALL">All Departments</option>
        {departments.map((d) => (
          <option key={d.id} value={d.id}>
            {d.departmentName}
          </option>
        ))}
      </select>

      <label className="inline-flex items-center gap-1 text-slate-600">
        <span>{dateLabel} From</span>
        <input
          type="date"
          aria-label={`${dateLabel} From`}
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          className={INPUT_CLS}
        />
      </label>

      <label className="inline-flex items-center gap-1 text-slate-600">
        <span>To</span>
        <input
          type="date"
          aria-label={`${dateLabel} To`}
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          className={INPUT_CLS}
        />
      </label>

      {extra}

      <input
        type="search"
        aria-label="Search employee or reference"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={searchPlaceholder}
        className={`${INPUT_CLS} w-44`}
      />
    </>
  );
}

// 1. HR-LON-04: Salary Advance Register
interface SalaryAdvanceRegisterRow {
  id: string;
  advanceNumber: string;
  employeeCode: string;
  employeeName: string;
  departmentName: string;
  designationName: string;
  applicationDate: string;
  disbursementDate: string | null;
  recoveryMonth: string;
  recoveryMethod: string;
  installmentsCount: number;
  requestedAmount: number;
  approvedAmount: number;
  disbursedAmount: number;
  recoveredAmount: number;
  balanceAmount: number;
  reason: string;
  status: string;
  approvedByName: string;
}

interface SalaryAdvanceRegisterSummary {
  totalCount: number;
  pendingCount: number;
  activeCount: number;
  recoveredCount: number;
  totalRequested: number;
  totalApproved: number;
  totalDisbursed: number;
  totalRecovered: number;
  totalBalance: number;
}

export interface CrystalSalaryAdvanceRegisterProps extends CrystalLoanBaseProps {
  initialStatus?: string;
  initialRecoveryMethod?: string;
}

export const CrystalSalaryAdvanceRegisterView: React.FC<CrystalSalaryAdvanceRegisterProps> = ({
  initialCompanyId = 'ALL',
  initialDepartmentId = 'ALL',
  initialFromDate = '',
  initialToDate = '',
  initialSearch = '',
  initialStatus = 'ALL',
  initialRecoveryMethod = 'ALL',
  initialShowKpi = true,
  initialShowSignatures = true,
  onBack,
}) => {
  const { authFetch } = useAuth();
  const [companyId, setCompanyId] = useState(initialCompanyId || 'ALL');
  const [departmentId, setDepartmentId] = useState(initialDepartmentId || 'ALL');
  const [fromDate, setFromDate] = useState(initialFromDate || '');
  const [toDate, setToDate] = useState(initialToDate || '');
  const [status, setStatus] = useState(initialStatus || 'ALL');
  const [recoveryMethod, setRecoveryMethod] = useState(initialRecoveryMethod || 'ALL');
  const [search, setSearch] = useState(initialSearch || '');
  const [data, setData] = useState<
    LoanReportResponse<SalaryAdvanceRegisterRow, SalaryAdvanceRegisterSummary> | null
  >(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (companyId && companyId !== 'ALL') qs.set('companyId', companyId);
      if (departmentId && departmentId !== 'ALL') qs.set('departmentId', departmentId);
      if (fromDate) qs.set('fromDate', fromDate);
      if (toDate) qs.set('toDate', toDate);
      if (status && status !== 'ALL') qs.set('status', status);
      if (recoveryMethod && recoveryMethod !== 'ALL') qs.set('recoveryMethod', recoveryMethod);
      if (search.trim()) qs.set('search', search.trim());

      const res = await authFetch(`/api/loans/reports/salary-advance-register?${qs.toString()}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to load Salary Advance Register');
      }
      setData(await res.json());
    } catch (err: any) {
      setError(err?.message || 'Unable to load Salary Advance Register');
    } finally {
      setLoading(false);
    }
  }, [authFetch, companyId, departmentId, fromDate, toDate, status, recoveryMethod, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const rows = data?.rows || [];
  const summary = data?.summary;
  const kpis: LeaveKpiCard[] = summary
    ? [
        { label: 'Total Advances', value: summary.totalCount, tone: 'slate' },
        { label: 'Pending / Active', value: `${summary.pendingCount} / ${summary.activeCount}`, tone: 'amber' },
        { label: 'Total Disbursed', value: fmtPkr(summary.totalDisbursed), tone: 'blue' },
        { label: 'Total Recovered', value: fmtPkr(summary.totalRecovered), tone: 'emerald' },
        { label: 'Outstanding Balance', value: fmtPkr(summary.totalBalance), tone: 'rose' },
      ]
    : [];

  const handleExcel = () => {
    if (!data) return;
    downloadExcelSheet(
      'Salary Advance Register',
      `Salary_Advance_Register_${new Date().toISOString().slice(0, 10)}.xlsx`,
      rows.map((r) => ({
        'Advance #': r.advanceNumber,
        'Emp Code': r.employeeCode,
        Employee: r.employeeName,
        Department: r.departmentName,
        'Application Date': formatDate(r.applicationDate),
        'Disbursement Date': r.disbursementDate ? formatDate(r.disbursementDate) : '—',
        'Recovery Month': r.recoveryMonth,
        'Recovery Method': formatStatusLabel(r.recoveryMethod),
        Instalments: r.installmentsCount,
        'Requested (PKR)': r.requestedAmount,
        'Approved (PKR)': r.approvedAmount,
        'Disbursed (PKR)': r.disbursedAmount,
        'Recovered (PKR)': r.recoveredAmount,
        'Balance (PKR)': r.balanceAmount,
        Status: formatStatusLabel(r.status),
        'Approved By': r.approvedByName,
        Reason: r.reason,
      }))
    );
  };

  const handlePdf = async () => {
    if (!data || !summary) return;
    const columns: CrystalLeavePdfColumn[] = [
      { header: 'Advance #', dataKey: 'advanceNumber', width: 62, bold: true },
      { header: 'Emp Code', dataKey: 'employeeCode', width: 48 },
      { header: 'Employee Name', dataKey: 'employeeName', width: 88 },
      { header: 'Department', dataKey: 'departmentName', width: 68 },
      { header: 'App Date', dataKey: 'applicationDate', width: 52, align: 'center' },
      { header: 'Disbursed', dataKey: 'disbursementDate', width: 52, align: 'center' },
      { header: 'Rec. Month', dataKey: 'recoveryMonth', width: 46, align: 'center' },
      { header: 'Method', dataKey: 'recoveryMethod', width: 64 },
      { header: 'Requested', dataKey: 'requestedAmount', width: 56, align: 'right' },
      { header: 'Approved', dataKey: 'approvedAmount', width: 56, align: 'right' },
      { header: 'Disbursed Amt', dataKey: 'disbursedAmount', width: 58, align: 'right' },
      { header: 'Recovered', dataKey: 'recoveredAmount', width: 56, align: 'right' },
      { header: 'Balance', dataKey: 'balanceAmount', width: 56, align: 'right', bold: true },
      { header: 'Status', dataKey: 'status', width: 58, align: 'center', isStatus: true },
    ];
    const footerRow: CrystalLeavePdfFooterCell[] = [
      { content: `TOTAL (${summary.totalCount} Advances)`, colSpan: 8, align: 'left' },
      { content: fmtAmt(summary.totalRequested), align: 'right' },
      { content: fmtAmt(summary.totalApproved), align: 'right' },
      { content: fmtAmt(summary.totalDisbursed), align: 'right' },
      { content: fmtAmt(summary.totalRecovered), align: 'right' },
      { content: fmtAmt(summary.totalBalance), align: 'right' },
      { content: '', align: 'center' },
    ];
    await exportCrystalLeaveReportToPDF({
      formCode: 'HR-LON-04',
      title: 'Salary Advance Register',
      subtitle: 'Complete register of employee salary advance applications, disbursements & balances',
      companyName: data.meta.companyName,
      periodLabel: fmtPeriodRange(fromDate, toDate),
      generatedAt: data.meta.generatedAt,
      generatedBy: data.meta.generatedBy,
      filtersText: buildFilterSummary([
        ['Status', status !== 'ALL' ? formatStatusLabel(status) : ''],
        ['Recovery Method', recoveryMethod !== 'ALL' ? formatStatusLabel(recoveryMethod) : ''],
        ['Search', search],
      ]),
      kpis,
      showKpi: initialShowKpi,
      showSignatures: initialShowSignatures,
      columns,
      rows: rows.map((r) => ({
        ...r,
        applicationDate: formatDate(r.applicationDate),
        disbursementDate: r.disbursementDate ? formatDate(r.disbursementDate) : '—',
        recoveryMethod: formatStatusLabel(r.recoveryMethod),
        requestedAmount: fmtAmt(r.requestedAmount),
        approvedAmount: fmtAmt(r.approvedAmount),
        disbursedAmount: fmtAmt(r.disbursedAmount),
        recoveredAmount: fmtAmt(r.recoveredAmount),
        balanceAmount: fmtAmt(r.balanceAmount),
        status: formatStatusLabel(r.status),
      })),
      footerRow,
      filename: `Salary_Advance_Register_${new Date().toISOString().slice(0, 10)}.pdf`,
      orientation: 'landscape',
      preparedBySubtitle: 'Loan & Payroll Officer',
    });
  };

  return (
    <CrystalLeaveReportShell
      sheetId="crystal-salary-advance-register-sheet"
      formCode="HR-LON-04"
      title="Salary Advance Register"
      subtitle="Employee salary advance requests, approvals, disbursements, and running balances"
      companyName={data?.meta.companyName || 'Continental Plastic Industries (Pvt) Ltd.'}
      periodLabel={fmtPeriodRange(fromDate, toDate)}
      generatedAt={data?.meta.generatedAt}
      generatedBy={data?.meta.generatedBy}
      icon={<Banknote className="w-4 h-4 text-emerald-700" />}
      pdfTitle="Salary Advance Register"
      pdfFilenameSuffix="Salary_Advance_Register"
      orientation="landscape"
      loading={loading}
      hasData={Boolean(data)}
      error={error}
      onRefresh={loadData}
      onExportExcel={handleExcel}
      onExportPdf={handlePdf}
      onBack={onBack}
      kpis={kpis}
      showKpi={initialShowKpi}
      showSignatures={initialShowSignatures}
      preparedBySubtitle="Loan & Payroll Officer"
      filters={
        <LoanScopeFilters
          companies={data?.companies || []}
          departments={data?.departments || []}
          companyId={companyId}
          setCompanyId={setCompanyId}
          departmentId={departmentId}
          setDepartmentId={setDepartmentId}
          fromDate={fromDate}
          setFromDate={setFromDate}
          toDate={toDate}
          setToDate={setToDate}
          search={search}
          setSearch={setSearch}
          dateLabel="Applied"
          extra={
            <>
              <select aria-label="Advance Status" value={status} onChange={(e) => setStatus(e.target.value)} className={INPUT_CLS}>
                <option value="ALL">All Statuses</option>
                <option value="PENDING">Pending</option>
                <option value="APPROVED">Approved</option>
                <option value="DISBURSED">Disbursed</option>
                <option value="PARTIALLY_RECOVERED">Partially Recovered</option>
                <option value="RECOVERED">Recovered</option>
                <option value="REJECTED">Rejected</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
              <select aria-label="Recovery Method" value={recoveryMethod} onChange={(e) => setRecoveryMethod(e.target.value)} className={INPUT_CLS}>
                <option value="ALL">All Methods</option>
                <option value="NEXT_PAYROLL_FULL">Next Payroll Full</option>
                <option value="INSTALLMENTS">Instalments</option>
                <option value="MANUAL">Manual</option>
              </select>
            </>
          }
        />
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full text-[11px] border-collapse">
          <thead>
            <tr className="bg-slate-900 text-white text-[10px] uppercase tracking-wider">
              <th className="px-2.5 py-2 text-left">Advance #</th>
              <th className="px-2.5 py-2 text-left">Emp Code</th>
              <th className="px-2.5 py-2 text-left">Employee Name</th>
              <th className="px-2.5 py-2 text-left">Department</th>
              <th className="px-2 py-2 text-center">Applied</th>
              <th className="px-2 py-2 text-center">Disbursed</th>
              <th className="px-2 py-2 text-center">Rec. Month</th>
              <th className="px-2 py-2 text-left">Method</th>
              <th className="px-2.5 py-2 text-right">Requested</th>
              <th className="px-2.5 py-2 text-right">Approved</th>
              <th className="px-2.5 py-2 text-right">Disbursed Amt</th>
              <th className="px-2.5 py-2 text-right">Recovered</th>
              <th className="px-2.5 py-2 text-right">Balance</th>
              <th className="px-2.5 py-2 text-center">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {rows.length === 0 ? (
              <EmptyRowsNotice colSpan={14} label="salary advance" />
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50 pdf-avoid-break">
                  <td className="px-2.5 py-2 font-mono font-semibold text-slate-900 whitespace-nowrap">{r.advanceNumber}</td>
                  <td className="px-2.5 py-2 font-mono text-slate-600 whitespace-nowrap">{r.employeeCode}</td>
                  <td className="px-2.5 py-2 font-medium text-slate-900">{r.employeeName}</td>
                  <td className="px-2.5 py-2 text-slate-600">{r.departmentName}</td>
                  <td className="px-2 py-2 text-center font-mono whitespace-nowrap">{formatDate(r.applicationDate)}</td>
                  <td className="px-2 py-2 text-center font-mono whitespace-nowrap">{r.disbursementDate ? formatDate(r.disbursementDate) : '—'}</td>
                  <td className="px-2 py-2 text-center font-mono whitespace-nowrap">{r.recoveryMonth}</td>
                  <td className="px-2 py-2 text-slate-600 whitespace-nowrap">{formatStatusLabel(r.recoveryMethod)}</td>
                  <td className="px-2.5 py-2 text-right font-mono tabular-nums">{fmtAmt(r.requestedAmount)}</td>
                  <td className="px-2.5 py-2 text-right font-mono tabular-nums">{fmtAmt(r.approvedAmount)}</td>
                  <td className="px-2.5 py-2 text-right font-mono tabular-nums text-blue-700">{fmtAmt(r.disbursedAmount)}</td>
                  <td className="px-2.5 py-2 text-right font-mono tabular-nums text-emerald-700">{fmtAmt(r.recoveredAmount)}</td>
                  <td className="px-2.5 py-2 text-right font-mono tabular-nums font-semibold text-slate-900">{fmtAmt(r.balanceAmount)}</td>
                  <td className="px-2.5 py-2 text-center"><StatusPill value={r.status} /></td>
                </tr>
              ))
            )}
          </tbody>
          {summary && rows.length > 0 && (
            <tfoot>
              <tr className="bg-slate-100 border-t-2 border-slate-900 font-bold text-slate-900 text-[11px]">
                <td colSpan={8} className="px-2.5 py-2">
                  TOTAL ({summary.totalCount} Advances)
                </td>
                <td className="px-2.5 py-2 text-right font-mono tabular-nums">{fmtAmt(summary.totalRequested)}</td>
                <td className="px-2.5 py-2 text-right font-mono tabular-nums">{fmtAmt(summary.totalApproved)}</td>
                <td className="px-2.5 py-2 text-right font-mono tabular-nums">{fmtAmt(summary.totalDisbursed)}</td>
                <td className="px-2.5 py-2 text-right font-mono tabular-nums">{fmtAmt(summary.totalRecovered)}</td>
                <td className="px-2.5 py-2 text-right font-mono tabular-nums">{fmtAmt(summary.totalBalance)}</td>
                <td className="px-2.5 py-2" />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </CrystalLeaveReportShell>
  );
};

// 2. HR-LON-05: Salary Advance Recovery Report
interface SalaryAdvanceRecoveryRow {
  id: string;
  recoveryNumber: string;
  salaryAdvanceId: string | null;
  advanceNumber: string;
  employeeCode: string;
  employeeName: string;
  departmentName: string;
  recoveryDate: string;
  recoveryMonth: string;
  payrollPeriodCode: string;
  recoveryType: string;
  advanceAmount: number;
  totalRecoveredAmount: number;
  cumulativeRecovered: number;
  remainingBalance: number;
  paymentReference: string;
  remarks: string;
  status: string;
  processedByName: string;
}

interface SalaryAdvanceRecoverySummary {
  totalCount: number;
  totalRecovered: number;
  payrollRecovered: number;
  manualRecovered: number;
  totalRemainingReported: number;
}

export interface CrystalSalaryAdvanceRecoveryProps extends CrystalLoanBaseProps {
  initialStatus?: string;
  initialRecoveryType?: string;
}

export const CrystalSalaryAdvanceRecoveryView: React.FC<CrystalSalaryAdvanceRecoveryProps> = ({
  initialCompanyId = 'ALL',
  initialDepartmentId = 'ALL',
  initialFromDate = '',
  initialToDate = '',
  initialSearch = '',
  initialStatus = 'ALL',
  initialRecoveryType = 'ALL',
  initialShowKpi = true,
  initialShowSignatures = true,
  onBack,
}) => {
  const { authFetch } = useAuth();
  const [companyId, setCompanyId] = useState(initialCompanyId || 'ALL');
  const [departmentId, setDepartmentId] = useState(initialDepartmentId || 'ALL');
  const [fromDate, setFromDate] = useState(initialFromDate || '');
  const [toDate, setToDate] = useState(initialToDate || '');
  const [status, setStatus] = useState(initialStatus || 'ALL');
  const [recoveryType, setRecoveryType] = useState(initialRecoveryType || 'ALL');
  const [search, setSearch] = useState(initialSearch || '');
  const [data, setData] = useState<
    LoanReportResponse<SalaryAdvanceRecoveryRow, SalaryAdvanceRecoverySummary> | null
  >(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (companyId && companyId !== 'ALL') qs.set('companyId', companyId);
      if (departmentId && departmentId !== 'ALL') qs.set('departmentId', departmentId);
      if (fromDate) qs.set('fromDate', fromDate);
      if (toDate) qs.set('toDate', toDate);
      if (status && status !== 'ALL') qs.set('status', status);
      if (recoveryType && recoveryType !== 'ALL') qs.set('recoveryType', recoveryType);
      if (search.trim()) qs.set('search', search.trim());

      const res = await authFetch(`/api/loans/reports/salary-advance-recovery?${qs.toString()}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to load Salary Advance Recovery Report');
      }
      setData(await res.json());
    } catch (err: any) {
      setError(err?.message || 'Unable to load Salary Advance Recovery Report');
    } finally {
      setLoading(false);
    }
  }, [authFetch, companyId, departmentId, fromDate, toDate, status, recoveryType, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const rows = data?.rows || [];
  const summary = data?.summary;
  const kpis: LeaveKpiCard[] = summary
    ? [
        { label: 'Recovery Entries', value: summary.totalCount, tone: 'slate' },
        { label: 'Payroll Deductions', value: fmtPkr(summary.payrollRecovered), tone: 'blue' },
        { label: 'Manual / Direct', value: fmtPkr(summary.manualRecovered), tone: 'indigo' },
        { label: 'Total Recovered', value: fmtPkr(summary.totalRecovered), tone: 'emerald' },
        { label: 'Remaining Balance', value: fmtPkr(summary.totalRemainingReported), tone: 'rose' },
      ]
    : [];

  const handleExcel = () => {
    if (!data) return;
    downloadExcelSheet(
      'Advance Recovery',
      `Salary_Advance_Recovery_${new Date().toISOString().slice(0, 10)}.xlsx`,
      rows.map((r) => ({
        'Recovery #': r.recoveryNumber,
        'Advance #': r.advanceNumber,
        'Emp Code': r.employeeCode,
        Employee: r.employeeName,
        Department: r.departmentName,
        'Recovery Date': formatDate(r.recoveryDate),
        'Payroll Period': r.payrollPeriodCode,
        'Recovery Channel': formatStatusLabel(r.recoveryType),
        'Advance Amt (PKR)': r.advanceAmount,
        'Recovered This Entry (PKR)': r.totalRecoveredAmount,
        'Remaining Balance (PKR)': r.remainingBalance,
        Reference: r.paymentReference,
        Status: formatStatusLabel(r.status),
        'Processed By': r.processedByName,
      }))
    );
  };

  const handlePdf = async () => {
    if (!data || !summary) return;
    const columns: CrystalLeavePdfColumn[] = [
      { header: 'Recovery #', dataKey: 'recoveryNumber', width: 64, bold: true },
      { header: 'Advance #', dataKey: 'advanceNumber', width: 62 },
      { header: 'Emp Code', dataKey: 'employeeCode', width: 48 },
      { header: 'Employee Name', dataKey: 'employeeName', width: 90 },
      { header: 'Department', dataKey: 'departmentName', width: 70 },
      { header: 'Rec. Date', dataKey: 'recoveryDate', width: 54, align: 'center' },
      { header: 'Period', dataKey: 'payrollPeriodCode', width: 50, align: 'center' },
      { header: 'Channel', dataKey: 'recoveryType', width: 72 },
      { header: 'Advance Amt', dataKey: 'advanceAmount', width: 60, align: 'right' },
      { header: 'Recovered', dataKey: 'totalRecoveredAmount', width: 60, align: 'right', bold: true },
      { header: 'Rem. Balance', dataKey: 'remainingBalance', width: 60, align: 'right' },
      { header: 'Reference', dataKey: 'paymentReference', width: 60 },
      { header: 'Status', dataKey: 'status', width: 52, align: 'center', isStatus: true },
    ];
    const footerRow: CrystalLeavePdfFooterCell[] = [
      { content: `TOTAL (${summary.totalCount} Recoveries)`, colSpan: 9, align: 'left' },
      { content: fmtAmt(summary.totalRecovered), align: 'right' },
      { content: fmtAmt(summary.totalRemainingReported), align: 'right' },
      { content: '', colSpan: 2, align: 'center' },
    ];
    await exportCrystalLeaveReportToPDF({
      formCode: 'HR-LON-05',
      title: 'Salary Advance Recovery Report',
      subtitle: 'Payroll deductions and direct recoveries posted against employee salary advances',
      companyName: data.meta.companyName,
      periodLabel: fmtPeriodRange(fromDate, toDate),
      generatedAt: data.meta.generatedAt,
      generatedBy: data.meta.generatedBy,
      filtersText: buildFilterSummary([
        ['Status', status !== 'ALL' ? formatStatusLabel(status) : ''],
        ['Recovery Channel', recoveryType !== 'ALL' ? formatStatusLabel(recoveryType) : ''],
        ['Search', search],
      ]),
      kpis,
      showKpi: initialShowKpi,
      showSignatures: initialShowSignatures,
      columns,
      rows: rows.map((r) => ({
        ...r,
        recoveryDate: formatDate(r.recoveryDate),
        recoveryType: formatStatusLabel(r.recoveryType),
        advanceAmount: fmtAmt(r.advanceAmount),
        totalRecoveredAmount: fmtAmt(r.totalRecoveredAmount),
        remainingBalance: fmtAmt(r.remainingBalance),
        status: formatStatusLabel(r.status),
      })),
      footerRow,
      filename: `Salary_Advance_Recovery_${new Date().toISOString().slice(0, 10)}.pdf`,
      orientation: 'landscape',
      preparedBySubtitle: 'Loan & Payroll Officer',
    });
  };

  return (
    <CrystalLeaveReportShell
      sheetId="crystal-salary-advance-recovery-sheet"
      formCode="HR-LON-05"
      title="Salary Advance Recovery Report"
      subtitle="Payroll deductions, cash deposits, and settlements recovered against salary advances"
      companyName={data?.meta.companyName || 'Continental Plastic Industries (Pvt) Ltd.'}
      periodLabel={fmtPeriodRange(fromDate, toDate)}
      generatedAt={data?.meta.generatedAt}
      generatedBy={data?.meta.generatedBy}
      icon={<RefreshCcw className="w-4 h-4 text-blue-700" />}
      pdfTitle="Salary Advance Recovery Report"
      pdfFilenameSuffix="Salary_Advance_Recovery"
      orientation="landscape"
      loading={loading}
      hasData={Boolean(data)}
      error={error}
      onRefresh={loadData}
      onExportExcel={handleExcel}
      onExportPdf={handlePdf}
      onBack={onBack}
      kpis={kpis}
      showKpi={initialShowKpi}
      showSignatures={initialShowSignatures}
      preparedBySubtitle="Loan & Payroll Officer"
      filters={
        <LoanScopeFilters
          companies={data?.companies || []}
          departments={data?.departments || []}
          companyId={companyId}
          setCompanyId={setCompanyId}
          departmentId={departmentId}
          setDepartmentId={setDepartmentId}
          fromDate={fromDate}
          setFromDate={setFromDate}
          toDate={toDate}
          setToDate={setToDate}
          search={search}
          setSearch={setSearch}
          dateLabel="Recovered"
          extra={
            <>
              <select aria-label="Recovery Channel" value={recoveryType} onChange={(e) => setRecoveryType(e.target.value)} className={INPUT_CLS}>
                <option value="ALL">All Channels</option>
                <option value="PAYROLL_DEDUCTION">Payroll Deduction</option>
                <option value="DIRECT_BANK">Direct Bank</option>
                <option value="CASH">Cash</option>
                <option value="CHEQUE">Cheque</option>
                <option value="FINAL_SETTLEMENT">Final Settlement</option>
                <option value="WAIVER">Waiver</option>
              </select>
              <select aria-label="Recovery Status" value={status} onChange={(e) => setStatus(e.target.value)} className={INPUT_CLS}>
                <option value="ALL">All Statuses</option>
                <option value="POSTED">Posted</option>
                <option value="PENDING">Pending</option>
                <option value="REVERSED">Reversed</option>
              </select>
            </>
          }
        />
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full text-[11px] border-collapse">
          <thead>
            <tr className="bg-slate-900 text-white text-[10px] uppercase tracking-wider">
              <th className="px-2.5 py-2 text-left">Recovery #</th>
              <th className="px-2.5 py-2 text-left">Advance #</th>
              <th className="px-2.5 py-2 text-left">Emp Code</th>
              <th className="px-2.5 py-2 text-left">Employee Name</th>
              <th className="px-2.5 py-2 text-left">Department</th>
              <th className="px-2 py-2 text-center">Rec. Date</th>
              <th className="px-2 py-2 text-center">Period</th>
              <th className="px-2.5 py-2 text-left">Channel</th>
              <th className="px-2.5 py-2 text-right">Advance Amt</th>
              <th className="px-2.5 py-2 text-right">Recovered</th>
              <th className="px-2.5 py-2 text-right">Rem. Balance</th>
              <th className="px-2.5 py-2 text-left">Reference</th>
              <th className="px-2.5 py-2 text-center">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {rows.length === 0 ? (
              <EmptyRowsNotice colSpan={13} label="salary advance recovery" />
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50 pdf-avoid-break">
                  <td className="px-2.5 py-2 font-mono font-semibold text-slate-900 whitespace-nowrap">{r.recoveryNumber}</td>
                  <td className="px-2.5 py-2 font-mono text-slate-700 whitespace-nowrap">{r.advanceNumber}</td>
                  <td className="px-2.5 py-2 font-mono text-slate-600 whitespace-nowrap">{r.employeeCode}</td>
                  <td className="px-2.5 py-2 font-medium text-slate-900">{r.employeeName}</td>
                  <td className="px-2.5 py-2 text-slate-600">{r.departmentName}</td>
                  <td className="px-2 py-2 text-center font-mono whitespace-nowrap">{formatDate(r.recoveryDate)}</td>
                  <td className="px-2 py-2 text-center font-mono whitespace-nowrap">{r.payrollPeriodCode}</td>
                  <td className="px-2.5 py-2 text-slate-700 whitespace-nowrap">{formatStatusLabel(r.recoveryType)}</td>
                  <td className="px-2.5 py-2 text-right font-mono tabular-nums">{fmtAmt(r.advanceAmount)}</td>
                  <td className="px-2.5 py-2 text-right font-mono tabular-nums font-semibold text-emerald-700">{fmtAmt(r.totalRecoveredAmount)}</td>
                  <td className="px-2.5 py-2 text-right font-mono tabular-nums text-slate-900">{fmtAmt(r.remainingBalance)}</td>
                  <td className="px-2.5 py-2 text-slate-600 font-mono text-[10px]">{r.paymentReference}</td>
                  <td className="px-2.5 py-2 text-center"><StatusPill value={r.status} /></td>
                </tr>
              ))
            )}
          </tbody>
          {summary && rows.length > 0 && (
            <tfoot>
              <tr className="bg-slate-100 border-t-2 border-slate-900 font-bold text-slate-900 text-[11px]">
                <td colSpan={9} className="px-2.5 py-2">
                  TOTAL ({summary.totalCount} Recovery Entries)
                </td>
                <td className="px-2.5 py-2 text-right font-mono tabular-nums">{fmtAmt(summary.totalRecovered)}</td>
                <td className="px-2.5 py-2 text-right font-mono tabular-nums">{fmtAmt(summary.totalRemainingReported)}</td>
                <td colSpan={2} className="px-2.5 py-2 text-[10px] text-slate-500 font-normal">
                  Remaining balance deduplicated per advance
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </CrystalLeaveReportShell>
  );
};

// 3. HR-LON-06: Loan Settlement Report
interface LoanSettlementRow {
  id: string;
  settlementNumber: string;
  loanNumber: string;
  loanTypeName: string;
  employeeCode: string;
  employeeName: string;
  departmentName: string;
  settlementType: string;
  settlementDate: string;
  unpaidPrincipal: number;
  unpaidInterest: number;
  unpaidCharges: number;
  waiverDiscountAmount: number;
  netSettlementAmount: number;
  amountPaid: number;
  paymentMethod: string;
  paymentReference: string;
  status: string;
  approvedByName: string;
  remarks: string;
}

interface LoanSettlementSummary {
  totalCount: number;
  earlyCount: number;
  separationCount: number;
  writeOffCount: number;
  totalUnpaidPrincipal: number;
  totalUnpaidInterest: number;
  totalUnpaidCharges: number;
  totalWaiver: number;
  totalNetSettlement: number;
  totalPaid: number;
}

export interface CrystalLoanSettlementProps extends CrystalLoanBaseProps {
  initialStatus?: string;
  initialSettlementType?: string;
}

export const CrystalLoanSettlementReportView: React.FC<CrystalLoanSettlementProps> = ({
  initialCompanyId = 'ALL',
  initialDepartmentId = 'ALL',
  initialFromDate = '',
  initialToDate = '',
  initialSearch = '',
  initialStatus = 'ALL',
  initialSettlementType = 'ALL',
  initialShowKpi = true,
  initialShowSignatures = true,
  onBack,
}) => {
  const { authFetch } = useAuth();
  const [companyId, setCompanyId] = useState(initialCompanyId || 'ALL');
  const [departmentId, setDepartmentId] = useState(initialDepartmentId || 'ALL');
  const [fromDate, setFromDate] = useState(initialFromDate || '');
  const [toDate, setToDate] = useState(initialToDate || '');
  const [status, setStatus] = useState(initialStatus || 'ALL');
  const [settlementType, setSettlementType] = useState(initialSettlementType || 'ALL');
  const [search, setSearch] = useState(initialSearch || '');
  const [data, setData] = useState<LoanReportResponse<LoanSettlementRow, LoanSettlementSummary> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (companyId && companyId !== 'ALL') qs.set('companyId', companyId);
      if (departmentId && departmentId !== 'ALL') qs.set('departmentId', departmentId);
      if (fromDate) qs.set('fromDate', fromDate);
      if (toDate) qs.set('toDate', toDate);
      if (status && status !== 'ALL') qs.set('status', status);
      if (settlementType && settlementType !== 'ALL') qs.set('settlementType', settlementType);
      if (search.trim()) qs.set('search', search.trim());

      const res = await authFetch(`/api/loans/reports/loan-settlement?${qs.toString()}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to load Loan Settlement Report');
      }
      setData(await res.json());
    } catch (err: any) {
      setError(err?.message || 'Unable to load Loan Settlement Report');
    } finally {
      setLoading(false);
    }
  }, [authFetch, companyId, departmentId, fromDate, toDate, status, settlementType, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const rows = data?.rows || [];
  const summary = data?.summary;
  const kpis: LeaveKpiCard[] = summary
    ? [
        { label: 'Total Settlements', value: summary.totalCount, tone: 'slate' },
        { label: 'Early / Sep. / Write-off', value: `${summary.earlyCount} / ${summary.separationCount} / ${summary.writeOffCount}`, tone: 'blue' },
        { label: 'Unpaid Principal', value: fmtPkr(summary.totalUnpaidPrincipal), tone: 'slate' },
        { label: 'Waivers / Discounts', value: fmtPkr(summary.totalWaiver), tone: 'amber' },
        { label: 'Amount Paid', value: fmtPkr(summary.totalPaid), tone: 'emerald' },
      ]
    : [];

  const handleExcel = () => {
    if (!data) return;
    downloadExcelSheet(
      'Loan Settlements',
      `Loan_Settlement_Report_${new Date().toISOString().slice(0, 10)}.xlsx`,
      rows.map((r) => ({
        'Settlement #': r.settlementNumber,
        'Loan #': r.loanNumber,
        'Loan Type': r.loanTypeName,
        'Emp Code': r.employeeCode,
        Employee: r.employeeName,
        Department: r.departmentName,
        'Settlement Type': formatStatusLabel(r.settlementType),
        'Settlement Date': formatDate(r.settlementDate),
        'Unpaid Principal (PKR)': r.unpaidPrincipal,
        'Unpaid Interest (PKR)': r.unpaidInterest,
        'Charges (PKR)': r.unpaidCharges,
        'Waiver (PKR)': r.waiverDiscountAmount,
        'Net Settlement (PKR)': r.netSettlementAmount,
        'Amount Paid (PKR)': r.amountPaid,
        'Payment Method': formatStatusLabel(r.paymentMethod),
        Reference: r.paymentReference,
        Status: formatStatusLabel(r.status),
        'Approved By': r.approvedByName,
      }))
    );
  };

  const handlePdf = async () => {
    if (!data || !summary) return;
    const columns: CrystalLeavePdfColumn[] = [
      { header: 'Settlement #', dataKey: 'settlementNumber', width: 64, bold: true },
      { header: 'Loan #', dataKey: 'loanNumber', width: 58 },
      { header: 'Emp Code', dataKey: 'employeeCode', width: 46 },
      { header: 'Employee Name', dataKey: 'employeeName', width: 82 },
      { header: 'Department', dataKey: 'departmentName', width: 64 },
      { header: 'Type', dataKey: 'settlementType', width: 68 },
      { header: 'Date', dataKey: 'settlementDate', width: 50, align: 'center' },
      { header: 'Principal', dataKey: 'unpaidPrincipal', width: 54, align: 'right' },
      { header: 'Interest', dataKey: 'unpaidInterest', width: 48, align: 'right' },
      { header: 'Waiver', dataKey: 'waiverDiscountAmount', width: 48, align: 'right' },
      { header: 'Net Amt', dataKey: 'netSettlementAmount', width: 54, align: 'right' },
      { header: 'Paid', dataKey: 'amountPaid', width: 54, align: 'right', bold: true },
      { header: 'Pay Mode', dataKey: 'paymentMethod', width: 58 },
      { header: 'Status', dataKey: 'status', width: 52, align: 'center', isStatus: true },
    ];
    const footerRow: CrystalLeavePdfFooterCell[] = [
      { content: `TOTAL (${summary.totalCount} Settlements)`, colSpan: 7, align: 'left' },
      { content: fmtAmt(summary.totalUnpaidPrincipal), align: 'right' },
      { content: fmtAmt(summary.totalUnpaidInterest), align: 'right' },
      { content: fmtAmt(summary.totalWaiver), align: 'right' },
      { content: fmtAmt(summary.totalNetSettlement), align: 'right' },
      { content: fmtAmt(summary.totalPaid), align: 'right' },
      { content: '', colSpan: 2, align: 'center' },
    ];
    await exportCrystalLeaveReportToPDF({
      formCode: 'HR-LON-06',
      title: 'Loan Settlement Report',
      subtitle: 'Early settlements, separation payoffs, write-offs, waivers, and payment modes',
      companyName: data.meta.companyName,
      periodLabel: fmtPeriodRange(fromDate, toDate),
      generatedAt: data.meta.generatedAt,
      generatedBy: data.meta.generatedBy,
      filtersText: buildFilterSummary([
        ['Settlement Type', settlementType !== 'ALL' ? formatStatusLabel(settlementType) : ''],
        ['Status', status !== 'ALL' ? formatStatusLabel(status) : ''],
        ['Search', search],
      ]),
      kpis,
      showKpi: initialShowKpi,
      showSignatures: initialShowSignatures,
      columns,
      rows: rows.map((r) => ({
        ...r,
        settlementType: formatStatusLabel(r.settlementType),
        settlementDate: formatDate(r.settlementDate),
        unpaidPrincipal: fmtAmt(r.unpaidPrincipal),
        unpaidInterest: fmtAmt(r.unpaidInterest),
        waiverDiscountAmount: fmtAmt(r.waiverDiscountAmount),
        netSettlementAmount: fmtAmt(r.netSettlementAmount),
        amountPaid: fmtAmt(r.amountPaid),
        paymentMethod: formatStatusLabel(r.paymentMethod),
        status: formatStatusLabel(r.status),
      })),
      footerRow,
      filename: `Loan_Settlement_Report_${new Date().toISOString().slice(0, 10)}.pdf`,
      orientation: 'landscape',
      preparedBySubtitle: 'Loan & Settlements Officer',
    });
  };

  return (
    <CrystalLeaveReportShell
      sheetId="crystal-loan-settlement-sheet"
      formCode="HR-LON-06"
      title="Loan Settlement Report"
      subtitle="Early loan payoffs, separation settlements, write-offs, and waiver discounts"
      companyName={data?.meta.companyName || 'Continental Plastic Industries (Pvt) Ltd.'}
      periodLabel={fmtPeriodRange(fromDate, toDate)}
      generatedAt={data?.meta.generatedAt}
      generatedBy={data?.meta.generatedBy}
      icon={<FileCheck2 className="w-4 h-4 text-emerald-700" />}
      pdfTitle="Loan Settlement Report"
      pdfFilenameSuffix="Loan_Settlement_Report"
      orientation="landscape"
      loading={loading}
      hasData={Boolean(data)}
      error={error}
      onRefresh={loadData}
      onExportExcel={handleExcel}
      onExportPdf={handlePdf}
      onBack={onBack}
      kpis={kpis}
      showKpi={initialShowKpi}
      showSignatures={initialShowSignatures}
      preparedBySubtitle="Loan & Settlements Officer"
      filters={
        <LoanScopeFilters
          companies={data?.companies || []}
          departments={data?.departments || []}
          companyId={companyId}
          setCompanyId={setCompanyId}
          departmentId={departmentId}
          setDepartmentId={setDepartmentId}
          fromDate={fromDate}
          setFromDate={setFromDate}
          toDate={toDate}
          setToDate={setToDate}
          search={search}
          setSearch={setSearch}
          dateLabel="Settled"
          extra={
            <>
              <select aria-label="Settlement Type" value={settlementType} onChange={(e) => setSettlementType(e.target.value)} className={INPUT_CLS}>
                <option value="ALL">All Types</option>
                <option value="EARLY_SETTLEMENT">Early Settlement</option>
                <option value="SEPARATION_SETTLEMENT">Separation Settlement</option>
                <option value="WRITE_OFF">Write Off</option>
              </select>
              <select aria-label="Settlement Status" value={status} onChange={(e) => setStatus(e.target.value)} className={INPUT_CLS}>
                <option value="ALL">All Statuses</option>
                <option value="SETTLED">Settled</option>
                <option value="APPROVED">Approved</option>
                <option value="APPROVAL_PENDING">Approval Pending</option>
                <option value="REQUESTED">Requested</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </>
          }
        />
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full text-[11px] border-collapse">
          <thead>
            <tr className="bg-slate-900 text-white text-[10px] uppercase tracking-wider">
              <th className="px-2.5 py-2 text-left">Settlement #</th>
              <th className="px-2.5 py-2 text-left">Loan #</th>
              <th className="px-2.5 py-2 text-left">Emp Code</th>
              <th className="px-2.5 py-2 text-left">Employee Name</th>
              <th className="px-2.5 py-2 text-left">Department</th>
              <th className="px-2.5 py-2 text-left">Type</th>
              <th className="px-2 py-2 text-center">Date</th>
              <th className="px-2.5 py-2 text-right">Unpaid Prin.</th>
              <th className="px-2.5 py-2 text-right">Interest</th>
              <th className="px-2.5 py-2 text-right">Waiver</th>
              <th className="px-2.5 py-2 text-right">Net Amt</th>
              <th className="px-2.5 py-2 text-right">Amount Paid</th>
              <th className="px-2.5 py-2 text-left">Pay Mode</th>
              <th className="px-2.5 py-2 text-center">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {rows.length === 0 ? (
              <EmptyRowsNotice colSpan={14} label="loan settlement" />
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50 pdf-avoid-break">
                  <td className="px-2.5 py-2 font-mono font-semibold text-slate-900 whitespace-nowrap">{r.settlementNumber}</td>
                  <td className="px-2.5 py-2 font-mono text-slate-700 whitespace-nowrap">{r.loanNumber}</td>
                  <td className="px-2.5 py-2 font-mono text-slate-600 whitespace-nowrap">{r.employeeCode}</td>
                  <td className="px-2.5 py-2 font-medium text-slate-900">{r.employeeName}</td>
                  <td className="px-2.5 py-2 text-slate-600">{r.departmentName}</td>
                  <td className="px-2.5 py-2 whitespace-nowrap"><StatusPill value={r.settlementType} /></td>
                  <td className="px-2 py-2 text-center font-mono whitespace-nowrap">{formatDate(r.settlementDate)}</td>
                  <td className="px-2.5 py-2 text-right font-mono tabular-nums">{fmtAmt(r.unpaidPrincipal)}</td>
                  <td className="px-2.5 py-2 text-right font-mono tabular-nums">{fmtAmt(r.unpaidInterest)}</td>
                  <td className="px-2.5 py-2 text-right font-mono tabular-nums text-amber-700">{fmtAmt(r.waiverDiscountAmount)}</td>
                  <td className="px-2.5 py-2 text-right font-mono tabular-nums">{fmtAmt(r.netSettlementAmount)}</td>
                  <td className="px-2.5 py-2 text-right font-mono tabular-nums font-semibold text-emerald-700">{fmtAmt(r.amountPaid)}</td>
                  <td className="px-2.5 py-2 text-slate-700 whitespace-nowrap">{formatStatusLabel(r.paymentMethod)}</td>
                  <td className="px-2.5 py-2 text-center"><StatusPill value={r.status} /></td>
                </tr>
              ))
            )}
          </tbody>
          {summary && rows.length > 0 && (
            <tfoot>
              <tr className="bg-slate-100 border-t-2 border-slate-900 font-bold text-slate-900 text-[11px]">
                <td colSpan={7} className="px-2.5 py-2">
                  TOTAL ({summary.totalCount} Settlements)
                </td>
                <td className="px-2.5 py-2 text-right font-mono tabular-nums">{fmtAmt(summary.totalUnpaidPrincipal)}</td>
                <td className="px-2.5 py-2 text-right font-mono tabular-nums">{fmtAmt(summary.totalUnpaidInterest)}</td>
                <td className="px-2.5 py-2 text-right font-mono tabular-nums">{fmtAmt(summary.totalWaiver)}</td>
                <td className="px-2.5 py-2 text-right font-mono tabular-nums">{fmtAmt(summary.totalNetSettlement)}</td>
                <td className="px-2.5 py-2 text-right font-mono tabular-nums">{fmtAmt(summary.totalPaid)}</td>
                <td colSpan={2} className="px-2.5 py-2" />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </CrystalLeaveReportShell>
  );
};

// 4. HR-LON-07: Loan Adjustment Report
interface LoanAdjustmentRow {
  id: string;
  source: 'ADJUSTMENT' | 'REQUEST';
  referenceNumber: string;
  loanNumber: string;
  loanTypeName: string;
  employeeCode: string;
  employeeName: string;
  departmentName: string;
  adjustmentType: string;
  effectiveDate: string | null;
  amount: number;
  previousBalance: number;
  newBalance: number;
  detailSummary: string;
  reason: string;
  status: string;
  requestedByName: string;
  approvedByName: string;
}

interface LoanAdjustmentSummary {
  totalCount: number;
  ledgerCount: number;
  requestCount: number;
  appliedCount: number;
  pendingCount: number;
  rejectedCount: number;
  totalAmount: number;
}

export interface CrystalLoanAdjustmentProps extends CrystalLoanBaseProps {
  initialStatus?: string;
  initialAdjustmentSource?: string;
  initialAdjustmentType?: string;
}

export const CrystalLoanAdjustmentReportView: React.FC<CrystalLoanAdjustmentProps> = ({
  initialCompanyId = 'ALL',
  initialDepartmentId = 'ALL',
  initialFromDate = '',
  initialToDate = '',
  initialSearch = '',
  initialStatus = 'ALL',
  initialAdjustmentSource = 'ALL',
  initialAdjustmentType = 'ALL',
  initialShowKpi = true,
  initialShowSignatures = true,
  onBack,
}) => {
  const { authFetch } = useAuth();
  const [companyId, setCompanyId] = useState(initialCompanyId || 'ALL');
  const [departmentId, setDepartmentId] = useState(initialDepartmentId || 'ALL');
  const [fromDate, setFromDate] = useState(initialFromDate || '');
  const [toDate, setToDate] = useState(initialToDate || '');
  const [status, setStatus] = useState(initialStatus || 'ALL');
  const [adjustmentSource, setAdjustmentSource] = useState(initialAdjustmentSource || 'ALL');
  const [adjustmentType, setAdjustmentType] = useState(initialAdjustmentType || 'ALL');
  const [search, setSearch] = useState(initialSearch || '');
  const [data, setData] = useState<LoanReportResponse<LoanAdjustmentRow, LoanAdjustmentSummary> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (companyId && companyId !== 'ALL') qs.set('companyId', companyId);
      if (departmentId && departmentId !== 'ALL') qs.set('departmentId', departmentId);
      if (fromDate) qs.set('fromDate', fromDate);
      if (toDate) qs.set('toDate', toDate);
      if (status && status !== 'ALL') qs.set('status', status);
      if (adjustmentSource && adjustmentSource !== 'ALL') qs.set('adjustmentSource', adjustmentSource);
      if (adjustmentType && adjustmentType !== 'ALL') qs.set('adjustmentType', adjustmentType);
      if (search.trim()) qs.set('search', search.trim());

      const res = await authFetch(`/api/loans/reports/loan-adjustment?${qs.toString()}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to load Loan Adjustment Report');
      }
      setData(await res.json());
    } catch (err: any) {
      setError(err?.message || 'Unable to load Loan Adjustment Report');
    } finally {
      setLoading(false);
    }
  }, [authFetch, companyId, departmentId, fromDate, toDate, status, adjustmentSource, adjustmentType, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const rows = data?.rows || [];
  const summary = data?.summary;
  const kpis: LeaveKpiCard[] = summary
    ? [
        { label: 'Total Entries', value: summary.totalCount, tone: 'slate' },
        { label: 'Ledger / Requests', value: `${summary.ledgerCount} / ${summary.requestCount}`, tone: 'blue' },
        { label: 'Applied / Approved', value: summary.appliedCount, tone: 'emerald' },
        { label: 'Pending / Rejected', value: `${summary.pendingCount} / ${summary.rejectedCount}`, tone: 'amber' },
        { label: 'Total Adjustment Amt', value: fmtPkr(summary.totalAmount), tone: 'indigo' },
      ]
    : [];

  const handleExcel = () => {
    if (!data) return;
    downloadExcelSheet(
      'Loan Adjustments',
      `Loan_Adjustment_Report_${new Date().toISOString().slice(0, 10)}.xlsx`,
      rows.map((r) => ({
        Source: r.source === 'ADJUSTMENT' ? 'Ledger Adjustment' : 'Adjustment Request',
        'Reference #': r.referenceNumber,
        'Loan #': r.loanNumber,
        'Emp Code': r.employeeCode,
        Employee: r.employeeName,
        Department: r.departmentName,
        Type: formatStatusLabel(r.adjustmentType),
        'Effective Date': r.effectiveDate ? formatDate(r.effectiveDate) : '—',
        'Amount (PKR)': r.amount,
        'Prev Balance (PKR)': r.previousBalance,
        'New Balance (PKR)': r.newBalance,
        Details: r.detailSummary,
        Status: formatStatusLabel(r.status),
        'Approved By': r.approvedByName,
      }))
    );
  };

  const handlePdf = async () => {
    if (!data || !summary) return;
    const columns: CrystalLeavePdfColumn[] = [
      { header: 'Source', dataKey: 'sourceLabel', width: 52 },
      { header: 'Ref #', dataKey: 'referenceNumber', width: 60, bold: true },
      { header: 'Loan #', dataKey: 'loanNumber', width: 56 },
      { header: 'Emp Code', dataKey: 'employeeCode', width: 46 },
      { header: 'Employee Name', dataKey: 'employeeName', width: 82 },
      { header: 'Department', dataKey: 'departmentName', width: 62 },
      { header: 'Type', dataKey: 'adjustmentType', width: 68 },
      { header: 'Eff. Date', dataKey: 'effectiveDate', width: 50, align: 'center' },
      { header: 'Amount', dataKey: 'amount', width: 54, align: 'right', bold: true },
      { header: 'Prev Bal', dataKey: 'previousBalance', width: 52, align: 'right' },
      { header: 'New Bal', dataKey: 'newBalance', width: 52, align: 'right' },
      { header: 'Details / Reason', dataKey: 'detailSummary', width: 100 },
      { header: 'Status', dataKey: 'status', width: 54, align: 'center', isStatus: true },
    ];
    const footerRow: CrystalLeavePdfFooterCell[] = [
      { content: `TOTAL (${summary.totalCount} Adjustments)`, colSpan: 8, align: 'left' },
      { content: fmtAmt(summary.totalAmount), align: 'right' },
      { content: '', colSpan: 4, align: 'center' },
    ];
    await exportCrystalLeaveReportToPDF({
      formCode: 'HR-LON-07',
      title: 'Loan Adjustment Report',
      subtitle: 'Waivers, corrections, reversals, instalment revisions, suspensions, and extra payments',
      companyName: data.meta.companyName,
      periodLabel: fmtPeriodRange(fromDate, toDate),
      generatedAt: data.meta.generatedAt,
      generatedBy: data.meta.generatedBy,
      filtersText: buildFilterSummary([
        ['Source', adjustmentSource !== 'ALL' ? (adjustmentSource === 'ADJUSTMENT' ? 'Ledger Adjustment' : 'Adjustment Request') : ''],
        ['Type', adjustmentType !== 'ALL' ? formatStatusLabel(adjustmentType) : ''],
        ['Status', status !== 'ALL' ? formatStatusLabel(status) : ''],
        ['Search', search],
      ]),
      kpis,
      showKpi: initialShowKpi,
      showSignatures: initialShowSignatures,
      columns,
      rows: rows.map((r) => ({
        ...r,
        sourceLabel: r.source === 'ADJUSTMENT' ? 'Ledger' : 'Request',
        adjustmentType: formatStatusLabel(r.adjustmentType),
        effectiveDate: r.effectiveDate ? formatDate(r.effectiveDate) : '—',
        amount: fmtAmt(r.amount),
        previousBalance: fmtAmt(r.previousBalance),
        newBalance: fmtAmt(r.newBalance),
        status: formatStatusLabel(r.status),
      })),
      footerRow,
      filename: `Loan_Adjustment_Report_${new Date().toISOString().slice(0, 10)}.pdf`,
      orientation: 'landscape',
      preparedBySubtitle: 'Loan & Payroll Officer',
    });
  };

  return (
    <CrystalLeaveReportShell
      sheetId="crystal-loan-adjustment-sheet"
      formCode="HR-LON-07"
      title="Loan Adjustment Report"
      subtitle="Unified ledger of waivers, corrections, reschedules, suspensions, and adjustment requests"
      companyName={data?.meta.companyName || 'Continental Plastic Industries (Pvt) Ltd.'}
      periodLabel={fmtPeriodRange(fromDate, toDate)}
      generatedAt={data?.meta.generatedAt}
      generatedBy={data?.meta.generatedBy}
      icon={<SlidersHorizontal className="w-4 h-4 text-indigo-700" />}
      pdfTitle="Loan Adjustment Report"
      pdfFilenameSuffix="Loan_Adjustment_Report"
      orientation="landscape"
      loading={loading}
      hasData={Boolean(data)}
      error={error}
      onRefresh={loadData}
      onExportExcel={handleExcel}
      onExportPdf={handlePdf}
      onBack={onBack}
      kpis={kpis}
      showKpi={initialShowKpi}
      showSignatures={initialShowSignatures}
      preparedBySubtitle="Loan & Payroll Officer"
      filters={
        <LoanScopeFilters
          companies={data?.companies || []}
          departments={data?.departments || []}
          companyId={companyId}
          setCompanyId={setCompanyId}
          departmentId={departmentId}
          setDepartmentId={setDepartmentId}
          fromDate={fromDate}
          setFromDate={setFromDate}
          toDate={toDate}
          setToDate={setToDate}
          search={search}
          setSearch={setSearch}
          dateLabel="Effective"
          extra={
            <>
              <select aria-label="Adjustment Source" value={adjustmentSource} onChange={(e) => setAdjustmentSource(e.target.value)} className={INPUT_CLS}>
                <option value="ALL">All Sources</option>
                <option value="ADJUSTMENT">Ledger Adjustments</option>
                <option value="REQUEST">Adjustment Requests</option>
              </select>
              <select aria-label="Adjustment Type" value={adjustmentType} onChange={(e) => setAdjustmentType(e.target.value)} className={INPUT_CLS}>
                <option value="ALL">All Types</option>
                <option value="PRINCIPAL_WAIVER">Principal Waiver</option>
                <option value="INTEREST_WAIVER">Interest Waiver</option>
                <option value="CORRECTION">Correction</option>
                <option value="REVERSAL">Reversal</option>
                <option value="RESCHEDULE">Reschedule</option>
                <option value="INSTALLMENT_REVISION">Instalment Revision</option>
                <option value="TEMPORARY_SUSPENSION">Temporary Suspension</option>
                <option value="ADDITIONAL_PAYMENT">Additional Payment</option>
                <option value="FULL_SETTLEMENT">Full Settlement</option>
              </select>
              <select aria-label="Adjustment Status" value={status} onChange={(e) => setStatus(e.target.value)} className={INPUT_CLS}>
                <option value="ALL">All Statuses</option>
                <option value="APPLIED">Applied</option>
                <option value="APPROVED">Approved</option>
                <option value="PENDING">Pending</option>
                <option value="REJECTED">Rejected</option>
                <option value="CLARIFICATION_REQUESTED">Clarification Requested</option>
              </select>
            </>
          }
        />
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full text-[11px] border-collapse">
          <thead>
            <tr className="bg-slate-900 text-white text-[10px] uppercase tracking-wider">
              <th className="px-2 py-2 text-left">Source</th>
              <th className="px-2.5 py-2 text-left">Ref #</th>
              <th className="px-2.5 py-2 text-left">Loan #</th>
              <th className="px-2.5 py-2 text-left">Emp Code</th>
              <th className="px-2.5 py-2 text-left">Employee Name</th>
              <th className="px-2.5 py-2 text-left">Department</th>
              <th className="px-2.5 py-2 text-left">Type</th>
              <th className="px-2 py-2 text-center">Eff. Date</th>
              <th className="px-2.5 py-2 text-right">Amount</th>
              <th className="px-2.5 py-2 text-right">Prev Bal</th>
              <th className="px-2.5 py-2 text-right">New Bal</th>
              <th className="px-2.5 py-2 text-left">Details</th>
              <th className="px-2.5 py-2 text-center">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {rows.length === 0 ? (
              <EmptyRowsNotice colSpan={13} label="loan adjustment" />
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50 pdf-avoid-break">
                  <td className="px-2 py-2 whitespace-nowrap">
                    <span className="inline-flex px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-medium">
                      {r.source === 'ADJUSTMENT' ? 'Ledger' : 'Request'}
                    </span>
                  </td>
                  <td className="px-2.5 py-2 font-mono font-semibold text-slate-900 whitespace-nowrap">{r.referenceNumber}</td>
                  <td className="px-2.5 py-2 font-mono text-slate-700 whitespace-nowrap">{r.loanNumber}</td>
                  <td className="px-2.5 py-2 font-mono text-slate-600 whitespace-nowrap">{r.employeeCode}</td>
                  <td className="px-2.5 py-2 font-medium text-slate-900">{r.employeeName}</td>
                  <td className="px-2.5 py-2 text-slate-600">{r.departmentName}</td>
                  <td className="px-2.5 py-2 text-slate-700 whitespace-nowrap">{formatStatusLabel(r.adjustmentType)}</td>
                  <td className="px-2 py-2 text-center font-mono whitespace-nowrap">{r.effectiveDate ? formatDate(r.effectiveDate) : '—'}</td>
                  <td className="px-2.5 py-2 text-right font-mono tabular-nums font-semibold text-indigo-700">{fmtAmt(r.amount)}</td>
                  <td className="px-2.5 py-2 text-right font-mono tabular-nums">{fmtAmt(r.previousBalance)}</td>
                  <td className="px-2.5 py-2 text-right font-mono tabular-nums">{fmtAmt(r.newBalance)}</td>
                  <td className="px-2.5 py-2 text-slate-600 max-w-[220px]">{r.detailSummary}</td>
                  <td className="px-2.5 py-2 text-center"><StatusPill value={r.status} /></td>
                </tr>
              ))
            )}
          </tbody>
          {summary && rows.length > 0 && (
            <tfoot>
              <tr className="bg-slate-100 border-t-2 border-slate-900 font-bold text-slate-900 text-[11px]">
                <td colSpan={8} className="px-2.5 py-2">
                  TOTAL ({summary.totalCount} Entries • {summary.ledgerCount} Ledger / {summary.requestCount} Requests)
                </td>
                <td className="px-2.5 py-2 text-right font-mono tabular-nums">{fmtAmt(summary.totalAmount)}</td>
                <td colSpan={4} className="px-2.5 py-2" />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </CrystalLeaveReportShell>
  );
};

// 5. HR-LON-08: Skipped Instalment Report
interface SkippedInstalmentRow {
  id: string;
  loanNumber: string;
  loanTypeName: string;
  employeeCode: string;
  employeeName: string;
  departmentName: string;
  installmentNumber: number;
  dueDate: string;
  dueMonth: string;
  totalInstallmentAmount: number;
  paidAmount: number;
  shortfallAmount: number;
  daysOverdue: number;
  scheduleStatus: string;
  category: string;
  suspensionRef: string | null;
  remarks: string;
}

interface SkippedInstalmentSummary {
  totalCount: number;
  overdueCount: number;
  suspendedCount: number;
  partialCount: number;
  waivedOrCancelledCount: number;
  totalScheduled: number;
  totalPaid: number;
  totalShortfall: number;
}

export interface CrystalSkippedInstalmentProps extends CrystalLoanBaseProps {
  initialAsOfDate?: string;
  initialCategory?: string;
}

export const CrystalSkippedInstalmentReportView: React.FC<CrystalSkippedInstalmentProps> = ({
  initialCompanyId = 'ALL',
  initialDepartmentId = 'ALL',
  initialFromDate = '',
  initialToDate = '',
  initialAsOfDate = new Date().toISOString().slice(0, 10),
  initialCategory = 'ALL',
  initialSearch = '',
  initialShowKpi = true,
  initialShowSignatures = true,
  onBack,
}) => {
  const { authFetch } = useAuth();
  const [companyId, setCompanyId] = useState(initialCompanyId || 'ALL');
  const [departmentId, setDepartmentId] = useState(initialDepartmentId || 'ALL');
  const [fromDate, setFromDate] = useState(initialFromDate || '');
  const [toDate, setToDate] = useState(initialToDate || '');
  const [asOfDate, setAsOfDate] = useState(initialAsOfDate || new Date().toISOString().slice(0, 10));
  const [category, setCategory] = useState(initialCategory || 'ALL');
  const [search, setSearch] = useState(initialSearch || '');
  const [data, setData] = useState<LoanReportResponse<SkippedInstalmentRow, SkippedInstalmentSummary> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (companyId && companyId !== 'ALL') qs.set('companyId', companyId);
      if (departmentId && departmentId !== 'ALL') qs.set('departmentId', departmentId);
      if (fromDate) qs.set('fromDate', fromDate);
      if (toDate) qs.set('toDate', toDate);
      if (asOfDate) qs.set('asOfDate', asOfDate);
      if (category && category !== 'ALL') qs.set('category', category);
      if (search.trim()) qs.set('search', search.trim());

      const res = await authFetch(`/api/loans/reports/skipped-instalment?${qs.toString()}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to load Skipped Instalment Report');
      }
      setData(await res.json());
    } catch (err: any) {
      setError(err?.message || 'Unable to load Skipped Instalment Report');
    } finally {
      setLoading(false);
    }
  }, [authFetch, companyId, departmentId, fromDate, toDate, asOfDate, category, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const rows = data?.rows || [];
  const summary = data?.summary;
  const kpis: LeaveKpiCard[] = summary
    ? [
        { label: 'Skipped Instalments', value: summary.totalCount, tone: 'slate' },
        { label: 'Overdue / Reversed', value: summary.overdueCount, tone: 'rose' },
        { label: 'Suspended', value: summary.suspendedCount, tone: 'amber' },
        { label: 'Partial / Waived', value: `${summary.partialCount} / ${summary.waivedOrCancelledCount}`, tone: 'blue' },
        { label: 'Total Shortfall', value: fmtPkr(summary.totalShortfall), tone: 'rose' },
      ]
    : [];

  const handleExcel = () => {
    if (!data) return;
    downloadExcelSheet(
      'Skipped Instalments',
      `Skipped_Instalment_Report_${new Date().toISOString().slice(0, 10)}.xlsx`,
      rows.map((r) => ({
        'Loan #': r.loanNumber,
        'Loan Type': r.loanTypeName,
        'Emp Code': r.employeeCode,
        Employee: r.employeeName,
        Department: r.departmentName,
        'Inst #': r.installmentNumber,
        'Due Month': r.dueMonth,
        'Due Date': formatDate(r.dueDate),
        'Scheduled (PKR)': r.totalInstallmentAmount,
        'Paid (PKR)': r.paidAmount,
        'Shortfall (PKR)': r.shortfallAmount,
        'Days Overdue': r.daysOverdue,
        Category: formatStatusLabel(r.category),
        'Suspension Ref': r.suspensionRef || '—',
        Remarks: r.remarks,
      }))
    );
  };

  const handlePdf = async () => {
    if (!data || !summary) return;
    const columns: CrystalLeavePdfColumn[] = [
      { header: 'Loan #', dataKey: 'loanNumber', width: 60, bold: true },
      { header: 'Emp Code', dataKey: 'employeeCode', width: 46 },
      { header: 'Employee Name', dataKey: 'employeeName', width: 88 },
      { header: 'Department', dataKey: 'departmentName', width: 68 },
      { header: 'Inst #', dataKey: 'installmentNumber', width: 32, align: 'center' },
      { header: 'Due Month', dataKey: 'dueMonth', width: 48, align: 'center' },
      { header: 'Due Date', dataKey: 'dueDate', width: 52, align: 'center' },
      { header: 'Scheduled', dataKey: 'totalInstallmentAmount', width: 56, align: 'right' },
      { header: 'Paid', dataKey: 'paidAmount', width: 50, align: 'right' },
      { header: 'Shortfall', dataKey: 'shortfallAmount', width: 56, align: 'right', bold: true },
      { header: 'Days', dataKey: 'daysOverdue', width: 34, align: 'center' },
      { header: 'Category', dataKey: 'category', width: 60, align: 'center', isStatus: true },
      { header: 'Ref / Remarks', dataKey: 'remarksText', width: 120 },
    ];
    const footerRow: CrystalLeavePdfFooterCell[] = [
      { content: `TOTAL (${summary.totalCount} Skipped Instalments)`, colSpan: 7, align: 'left' },
      { content: fmtAmt(summary.totalScheduled), align: 'right' },
      { content: fmtAmt(summary.totalPaid), align: 'right' },
      { content: fmtAmt(summary.totalShortfall), align: 'right' },
      { content: '', colSpan: 3, align: 'center' },
    ];
    await exportCrystalLeaveReportToPDF({
      formCode: 'HR-LON-08',
      title: 'Skipped Instalment Report',
      subtitle: `Overdue, suspended, partially paid, waived, reversed & cancelled instalments (As of ${formatDate(asOfDate)})`,
      companyName: data.meta.companyName,
      periodLabel: fmtPeriodRange(fromDate, toDate, `As of ${formatDate(asOfDate)}`),
      generatedAt: data.meta.generatedAt,
      generatedBy: data.meta.generatedBy,
      filtersText: buildFilterSummary([
        ['As Of', formatDate(asOfDate)],
        ['Category', category !== 'ALL' ? formatStatusLabel(category) : ''],
        ['Search', search],
      ]),
      kpis,
      showKpi: initialShowKpi,
      showSignatures: initialShowSignatures,
      columns,
      rows: rows.map((r) => ({
        ...r,
        dueDate: formatDate(r.dueDate),
        totalInstallmentAmount: fmtAmt(r.totalInstallmentAmount),
        paidAmount: fmtAmt(r.paidAmount),
        shortfallAmount: fmtAmt(r.shortfallAmount),
        category: formatStatusLabel(r.category),
        remarksText: r.suspensionRef ? `${r.suspensionRef} • ${r.remarks}` : r.remarks,
      })),
      footerRow,
      filename: `Skipped_Instalment_Report_${new Date().toISOString().slice(0, 10)}.pdf`,
      orientation: 'landscape',
      preparedBySubtitle: 'Loan & Recovery Officer',
    });
  };

  return (
    <CrystalLeaveReportShell
      sheetId="crystal-skipped-instalment-sheet"
      formCode="HR-LON-08"
      title="Skipped Instalment Report"
      subtitle={`Missed, overdue, temporarily suspended, partially paid, waived, and reversed instalments as of ${formatDate(asOfDate)}`}
      companyName={data?.meta.companyName || 'Continental Plastic Industries (Pvt) Ltd.'}
      periodLabel={fmtPeriodRange(fromDate, toDate, `As of ${formatDate(asOfDate)}`)}
      generatedAt={data?.meta.generatedAt}
      generatedBy={data?.meta.generatedBy}
      icon={<AlertTriangle className="w-4 h-4 text-rose-700" />}
      pdfTitle="Skipped Instalment Report"
      pdfFilenameSuffix="Skipped_Instalment_Report"
      orientation="landscape"
      loading={loading}
      hasData={Boolean(data)}
      error={error}
      onRefresh={loadData}
      onExportExcel={handleExcel}
      onExportPdf={handlePdf}
      onBack={onBack}
      kpis={kpis}
      showKpi={initialShowKpi}
      showSignatures={initialShowSignatures}
      preparedBySubtitle="Loan & Recovery Officer"
      filters={
        <LoanScopeFilters
          companies={data?.companies || []}
          departments={data?.departments || []}
          companyId={companyId}
          setCompanyId={setCompanyId}
          departmentId={departmentId}
          setDepartmentId={setDepartmentId}
          fromDate={fromDate}
          setFromDate={setFromDate}
          toDate={toDate}
          setToDate={setToDate}
          search={search}
          setSearch={setSearch}
          dateLabel="Due"
          extra={
            <>
              <label className="inline-flex items-center gap-1 text-slate-600">
                <span>As Of</span>
                <input type="date" aria-label="As Of Date" value={asOfDate} onChange={(e) => setAsOfDate(e.target.value)} className={INPUT_CLS} />
              </label>
              <select aria-label="Skipped Category" value={category} onChange={(e) => setCategory(e.target.value)} className={INPUT_CLS}>
                <option value="ALL">All Categories</option>
                <option value="OVERDUE">Overdue</option>
                <option value="SUSPENDED">Suspended</option>
                <option value="PARTIALLY_PAID">Partially Paid</option>
                <option value="WAIVED">Waived</option>
                <option value="REVERSED">Reversed</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </>
          }
        />
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full text-[11px] border-collapse">
          <thead>
            <tr className="bg-slate-900 text-white text-[10px] uppercase tracking-wider">
              <th className="px-2.5 py-2 text-left">Loan #</th>
              <th className="px-2.5 py-2 text-left">Emp Code</th>
              <th className="px-2.5 py-2 text-left">Employee Name</th>
              <th className="px-2.5 py-2 text-left">Department</th>
              <th className="px-2 py-2 text-center">Inst #</th>
              <th className="px-2 py-2 text-center">Due Month</th>
              <th className="px-2 py-2 text-center">Due Date</th>
              <th className="px-2.5 py-2 text-right">Scheduled</th>
              <th className="px-2.5 py-2 text-right">Paid</th>
              <th className="px-2.5 py-2 text-right">Shortfall</th>
              <th className="px-2 py-2 text-center">Days</th>
              <th className="px-2.5 py-2 text-center">Category</th>
              <th className="px-2.5 py-2 text-left">Reference / Remarks</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {rows.length === 0 ? (
              <EmptyRowsNotice colSpan={13} label="skipped instalment" />
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50 pdf-avoid-break">
                  <td className="px-2.5 py-2 font-mono font-semibold text-slate-900 whitespace-nowrap">{r.loanNumber}</td>
                  <td className="px-2.5 py-2 font-mono text-slate-600 whitespace-nowrap">{r.employeeCode}</td>
                  <td className="px-2.5 py-2 font-medium text-slate-900">{r.employeeName}</td>
                  <td className="px-2.5 py-2 text-slate-600">{r.departmentName}</td>
                  <td className="px-2 py-2 text-center font-mono">{r.installmentNumber}</td>
                  <td className="px-2 py-2 text-center font-mono whitespace-nowrap">{r.dueMonth}</td>
                  <td className="px-2 py-2 text-center font-mono whitespace-nowrap">{formatDate(r.dueDate)}</td>
                  <td className="px-2.5 py-2 text-right font-mono tabular-nums">{fmtAmt(r.totalInstallmentAmount)}</td>
                  <td className="px-2.5 py-2 text-right font-mono tabular-nums text-emerald-700">{fmtAmt(r.paidAmount)}</td>
                  <td className="px-2.5 py-2 text-right font-mono tabular-nums font-semibold text-rose-700">{fmtAmt(r.shortfallAmount)}</td>
                  <td className="px-2 py-2 text-center font-mono">{r.daysOverdue > 0 ? r.daysOverdue : '—'}</td>
                  <td className="px-2.5 py-2 text-center"><StatusPill value={r.category} /></td>
                  <td className="px-2.5 py-2 text-slate-600">
                    {r.suspensionRef ? <span className="font-mono text-slate-800 mr-1">{r.suspensionRef}</span> : null}
                    {r.remarks}
                  </td>
                </tr>
              ))
            )}
          </tbody>
          {summary && rows.length > 0 && (
            <tfoot>
              <tr className="bg-slate-100 border-t-2 border-slate-900 font-bold text-slate-900 text-[11px]">
                <td colSpan={7} className="px-2.5 py-2">
                  TOTAL ({summary.totalCount} Skipped Instalments)
                </td>
                <td className="px-2.5 py-2 text-right font-mono tabular-nums">{fmtAmt(summary.totalScheduled)}</td>
                <td className="px-2.5 py-2 text-right font-mono tabular-nums">{fmtAmt(summary.totalPaid)}</td>
                <td className="px-2.5 py-2 text-right font-mono tabular-nums">{fmtAmt(summary.totalShortfall)}</td>
                <td colSpan={3} className="px-2.5 py-2" />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </CrystalLeaveReportShell>
  );
};

// 6. HR-LON-09: Loan Closure Register
interface LoanClosureRow {
  id: string;
  loanNumber: string;
  settlementNumber: string;
  loanTypeName: string;
  employeeCode: string;
  employeeName: string;
  departmentName: string;
  disbursementDate: string | null;
  closureDate: string | null;
  tenureMonths: number;
  paidInstallments: number;
  totalInstallments: number;
  approvedAmount: number;
  totalPayable: number;
  totalRecovered: number;
  totalWaived: number;
  settlementAmount: number;
  closureMode: string;
  paymentMethod: string;
  paymentReference: string;
  loanStatus: string;
}

interface LoanClosureSummary {
  totalCount: number;
  regularCount: number;
  earlyCount: number;
  separationCount: number;
  writeOffCount: number;
  totalSanctioned: number;
  totalPayable: number;
  totalRecovered: number;
  totalWaived: number;
  totalSettlementAmount: number;
}

export interface CrystalLoanClosureProps extends CrystalLoanBaseProps {
  initialClosureMode?: string;
}

export const CrystalLoanClosureRegisterView: React.FC<CrystalLoanClosureProps> = ({
  initialCompanyId = 'ALL',
  initialDepartmentId = 'ALL',
  initialFromDate = '',
  initialToDate = '',
  initialClosureMode = 'ALL',
  initialSearch = '',
  initialShowKpi = true,
  initialShowSignatures = true,
  onBack,
}) => {
  const { authFetch } = useAuth();
  const [companyId, setCompanyId] = useState(initialCompanyId || 'ALL');
  const [departmentId, setDepartmentId] = useState(initialDepartmentId || 'ALL');
  const [fromDate, setFromDate] = useState(initialFromDate || '');
  const [toDate, setToDate] = useState(initialToDate || '');
  const [closureMode, setClosureMode] = useState(initialClosureMode || 'ALL');
  const [search, setSearch] = useState(initialSearch || '');
  const [data, setData] = useState<LoanReportResponse<LoanClosureRow, LoanClosureSummary> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (companyId && companyId !== 'ALL') qs.set('companyId', companyId);
      if (departmentId && departmentId !== 'ALL') qs.set('departmentId', departmentId);
      if (fromDate) qs.set('fromDate', fromDate);
      if (toDate) qs.set('toDate', toDate);
      if (closureMode && closureMode !== 'ALL') qs.set('closureMode', closureMode);
      if (search.trim()) qs.set('search', search.trim());

      const res = await authFetch(`/api/loans/reports/loan-closure-register?${qs.toString()}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to load Loan Closure Register');
      }
      setData(await res.json());
    } catch (err: any) {
      setError(err?.message || 'Unable to load Loan Closure Register');
    } finally {
      setLoading(false);
    }
  }, [authFetch, companyId, departmentId, fromDate, toDate, closureMode, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const rows = data?.rows || [];
  const summary = data?.summary;
  const kpis: LeaveKpiCard[] = summary
    ? [
        { label: 'Closed Loans', value: summary.totalCount, tone: 'slate' },
        { label: 'Regular / Early', value: `${summary.regularCount} / ${summary.earlyCount}`, tone: 'emerald' },
        { label: 'Sep. / Write-off', value: `${summary.separationCount} / ${summary.writeOffCount}`, tone: 'amber' },
        { label: 'Total Sanctioned', value: fmtPkr(summary.totalSanctioned), tone: 'blue' },
        { label: 'Total Recovered', value: fmtPkr(summary.totalRecovered), tone: 'emerald' },
      ]
    : [];

  const handleExcel = () => {
    if (!data) return;
    downloadExcelSheet(
      'Loan Closure Register',
      `Loan_Closure_Register_${new Date().toISOString().slice(0, 10)}.xlsx`,
      rows.map((r) => ({
        'Loan #': r.loanNumber,
        'Settlement #': r.settlementNumber,
        'Loan Type': r.loanTypeName,
        'Emp Code': r.employeeCode,
        Employee: r.employeeName,
        Department: r.departmentName,
        'Disbursed Date': r.disbursementDate ? formatDate(r.disbursementDate) : '—',
        'Closure Date': r.closureDate ? formatDate(r.closureDate) : '—',
        Instalments: `${r.paidInstallments}/${r.totalInstallments}`,
        'Sanctioned (PKR)': r.approvedAmount,
        'Payable (PKR)': r.totalPayable,
        'Recovered (PKR)': r.totalRecovered,
        'Waived (PKR)': r.totalWaived,
        'Settlement Amt (PKR)': r.settlementAmount,
        'Closure Mode': formatStatusLabel(r.closureMode),
        Status: formatStatusLabel(r.loanStatus),
      }))
    );
  };

  const handlePdf = async () => {
    if (!data || !summary) return;
    const columns: CrystalLeavePdfColumn[] = [
      { header: 'Loan #', dataKey: 'loanNumber', width: 58, bold: true },
      { header: 'Loan Type', dataKey: 'loanTypeName', width: 64 },
      { header: 'Emp Code', dataKey: 'employeeCode', width: 46 },
      { header: 'Employee Name', dataKey: 'employeeName', width: 84 },
      { header: 'Department', dataKey: 'departmentName', width: 64 },
      { header: 'Disbursed', dataKey: 'disbursementDate', width: 50, align: 'center' },
      { header: 'Closed On', dataKey: 'closureDate', width: 50, align: 'center' },
      { header: 'Inst.', dataKey: 'instText', width: 34, align: 'center' },
      { header: 'Sanctioned', dataKey: 'approvedAmount', width: 54, align: 'right' },
      { header: 'Payable', dataKey: 'totalPayable', width: 54, align: 'right' },
      { header: 'Recovered', dataKey: 'totalRecovered', width: 54, align: 'right', bold: true },
      { header: 'Waived', dataKey: 'totalWaived', width: 48, align: 'right' },
      { header: 'Closure Mode', dataKey: 'closureMode', width: 68, align: 'center', isStatus: true },
      { header: 'Status', dataKey: 'loanStatus', width: 46, align: 'center', isStatus: true },
    ];
    const footerRow: CrystalLeavePdfFooterCell[] = [
      { content: `TOTAL (${summary.totalCount} Closed Loans)`, colSpan: 8, align: 'left' },
      { content: fmtAmt(summary.totalSanctioned), align: 'right' },
      { content: fmtAmt(summary.totalPayable), align: 'right' },
      { content: fmtAmt(summary.totalRecovered), align: 'right' },
      { content: fmtAmt(summary.totalWaived), align: 'right' },
      { content: '', colSpan: 2, align: 'center' },
    ];
    await exportCrystalLeaveReportToPDF({
      formCode: 'HR-LON-09',
      title: 'Loan Closure Register',
      subtitle: 'Audit register of completed, settled, written-off, and zero-balance closed staff loans',
      companyName: data.meta.companyName,
      periodLabel: fmtPeriodRange(fromDate, toDate),
      generatedAt: data.meta.generatedAt,
      generatedBy: data.meta.generatedBy,
      filtersText: buildFilterSummary([
        ['Closure Mode', closureMode !== 'ALL' ? formatStatusLabel(closureMode) : ''],
        ['Search', search],
      ]),
      kpis,
      showKpi: initialShowKpi,
      showSignatures: initialShowSignatures,
      columns,
      rows: rows.map((r) => ({
        ...r,
        disbursementDate: r.disbursementDate ? formatDate(r.disbursementDate) : '—',
        closureDate: r.closureDate ? formatDate(r.closureDate) : '—',
        instText: `${r.paidInstallments}/${r.totalInstallments}`,
        approvedAmount: fmtAmt(r.approvedAmount),
        totalPayable: fmtAmt(r.totalPayable),
        totalRecovered: fmtAmt(r.totalRecovered),
        totalWaived: fmtAmt(r.totalWaived),
        closureMode: formatStatusLabel(r.closureMode),
        loanStatus: formatStatusLabel(r.loanStatus),
      })),
      footerRow,
      filename: `Loan_Closure_Register_${new Date().toISOString().slice(0, 10)}.pdf`,
      orientation: 'landscape',
      preparedBySubtitle: 'Loan & Audit Officer',
    });
  };

  return (
    <CrystalLeaveReportShell
      sheetId="crystal-loan-closure-register-sheet"
      formCode="HR-LON-09"
      title="Loan Closure Register"
      subtitle="Completed, early-settled, separation-settled, and written-off staff loan accounts"
      companyName={data?.meta.companyName || 'Continental Plastic Industries (Pvt) Ltd.'}
      periodLabel={fmtPeriodRange(fromDate, toDate)}
      generatedAt={data?.meta.generatedAt}
      generatedBy={data?.meta.generatedBy}
      icon={<Archive className="w-4 h-4 text-slate-700" />}
      pdfTitle="Loan Closure Register"
      pdfFilenameSuffix="Loan_Closure_Register"
      orientation="landscape"
      loading={loading}
      hasData={Boolean(data)}
      error={error}
      onRefresh={loadData}
      onExportExcel={handleExcel}
      onExportPdf={handlePdf}
      onBack={onBack}
      kpis={kpis}
      showKpi={initialShowKpi}
      showSignatures={initialShowSignatures}
      preparedBySubtitle="Loan & Audit Officer"
      filters={
        <LoanScopeFilters
          companies={data?.companies || []}
          departments={data?.departments || []}
          companyId={companyId}
          setCompanyId={setCompanyId}
          departmentId={departmentId}
          setDepartmentId={setDepartmentId}
          fromDate={fromDate}
          setFromDate={setFromDate}
          toDate={toDate}
          setToDate={setToDate}
          search={search}
          setSearch={setSearch}
          dateLabel="Closed"
          extra={
            <select aria-label="Closure Mode" value={closureMode} onChange={(e) => setClosureMode(e.target.value)} className={INPUT_CLS}>
              <option value="ALL">All Closure Modes</option>
              <option value="REGULAR_COMPLETION">Regular Completion</option>
              <option value="EARLY_SETTLEMENT">Early Settlement</option>
              <option value="SEPARATION_SETTLEMENT">Separation Settlement</option>
              <option value="WRITE_OFF">Write Off</option>
            </select>
          }
        />
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full text-[11px] border-collapse">
          <thead>
            <tr className="bg-slate-900 text-white text-[10px] uppercase tracking-wider">
              <th className="px-2.5 py-2 text-left">Loan #</th>
              <th className="px-2.5 py-2 text-left">Loan Type</th>
              <th className="px-2.5 py-2 text-left">Emp Code</th>
              <th className="px-2.5 py-2 text-left">Employee Name</th>
              <th className="px-2.5 py-2 text-left">Department</th>
              <th className="px-2 py-2 text-center">Disbursed</th>
              <th className="px-2 py-2 text-center">Closed On</th>
              <th className="px-2 py-2 text-center">Inst.</th>
              <th className="px-2.5 py-2 text-right">Sanctioned</th>
              <th className="px-2.5 py-2 text-right">Payable</th>
              <th className="px-2.5 py-2 text-right">Recovered</th>
              <th className="px-2.5 py-2 text-right">Waived</th>
              <th className="px-2.5 py-2 text-center">Closure Mode</th>
              <th className="px-2.5 py-2 text-center">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {rows.length === 0 ? (
              <EmptyRowsNotice colSpan={14} label="closed loan" />
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50 pdf-avoid-break">
                  <td className="px-2.5 py-2 font-mono font-semibold text-slate-900 whitespace-nowrap">{r.loanNumber}</td>
                  <td className="px-2.5 py-2 text-slate-700">{r.loanTypeName}</td>
                  <td className="px-2.5 py-2 font-mono text-slate-600 whitespace-nowrap">{r.employeeCode}</td>
                  <td className="px-2.5 py-2 font-medium text-slate-900">{r.employeeName}</td>
                  <td className="px-2.5 py-2 text-slate-600">{r.departmentName}</td>
                  <td className="px-2 py-2 text-center font-mono whitespace-nowrap">{r.disbursementDate ? formatDate(r.disbursementDate) : '—'}</td>
                  <td className="px-2 py-2 text-center font-mono whitespace-nowrap">{r.closureDate ? formatDate(r.closureDate) : '—'}</td>
                  <td className="px-2 py-2 text-center font-mono">{r.paidInstallments}/{r.totalInstallments}</td>
                  <td className="px-2.5 py-2 text-right font-mono tabular-nums">{fmtAmt(r.approvedAmount)}</td>
                  <td className="px-2.5 py-2 text-right font-mono tabular-nums">{fmtAmt(r.totalPayable)}</td>
                  <td className="px-2.5 py-2 text-right font-mono tabular-nums font-semibold text-emerald-700">{fmtAmt(r.totalRecovered)}</td>
                  <td className="px-2.5 py-2 text-right font-mono tabular-nums text-amber-700">{fmtAmt(r.totalWaived)}</td>
                  <td className="px-2.5 py-2 text-center"><StatusPill value={r.closureMode} /></td>
                  <td className="px-2.5 py-2 text-center"><StatusPill value={r.loanStatus} /></td>
                </tr>
              ))
            )}
          </tbody>
          {summary && rows.length > 0 && (
            <tfoot>
              <tr className="bg-slate-100 border-t-2 border-slate-900 font-bold text-slate-900 text-[11px]">
                <td colSpan={8} className="px-2.5 py-2">
                  TOTAL ({summary.totalCount} Closed Loans)
                </td>
                <td className="px-2.5 py-2 text-right font-mono tabular-nums">{fmtAmt(summary.totalSanctioned)}</td>
                <td className="px-2.5 py-2 text-right font-mono tabular-nums">{fmtAmt(summary.totalPayable)}</td>
                <td className="px-2.5 py-2 text-right font-mono tabular-nums">{fmtAmt(summary.totalRecovered)}</td>
                <td className="px-2.5 py-2 text-right font-mono tabular-nums">{fmtAmt(summary.totalWaived)}</td>
                <td colSpan={2} className="px-2.5 py-2" />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </CrystalLeaveReportShell>
  );
};
