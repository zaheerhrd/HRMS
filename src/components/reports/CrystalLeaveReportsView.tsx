import React, { useState, useEffect, useCallback } from 'react';
import * as XLSX from '../../utils/excelAdapter.ts';
import {
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  Building2,
  Search,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { buildReportPdfFilename } from '../../utils/pdfExport';
import { exportCrystalLeaveReportToPDF } from '../../utils/crystalLeavePdfExport';
import { formatDate, formatDateRange } from '../../utils/dateUtils';
import type {
  DepartmentLeaveSummaryRow,
  DepartmentLeaveSummaryTotals,
  EmployeeLeaveHistoryEmployeeSummary,
  EmployeeLeaveHistoryRow,
  EmployeeLeaveHistorySummary,
  LeaveBalanceRow,
  LeaveBalanceTotals,
  LeaveTypeSummaryRow,
  LeaveTypeSummaryTotals,
  MonthlyLeaveSummaryRow,
  MonthlyLeaveSummaryTotals,
} from '../../utils/leaveReports';
import {
  CrystalLeaveReportShell,
  type LeaveFilterOptionCompany,
  type LeaveFilterOptionDepartment,
  type LeaveFilterOptionType,
  type LeaveFilterOptionYear,
} from './CrystalLeaveReportShell';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

function getDefaultYearDates() {
  const year = new Date().getUTCFullYear();
  return { from: `${year}-01-01`, to: `${year}-12-31`, year: String(year) };
}

function fmtDays(val: number | string | null | undefined): string {
  const num = Number(val ?? 0);
  if (!Number.isFinite(num) || num === 0) return '0';
  return Number.isInteger(num) ? String(num) : num.toFixed(2).replace(/\.?0+$/, '');
}

const LEAVE_STATUS_BADGE: Record<string, string> = {
  APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PARTIALLY_APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PENDING: 'bg-amber-50 text-amber-800 border-amber-200',
  PENDING_APPROVAL: 'bg-amber-50 text-amber-800 border-amber-200',
  SUBMITTED: 'bg-amber-50 text-amber-800 border-amber-200',
  REJECTED: 'bg-red-50 text-red-700 border-red-200',
  CANCELLED: 'bg-slate-100 text-slate-600 border-slate-300',
  WITHDRAWN: 'bg-slate-100 text-slate-600 border-slate-300',
};

function downloadExcelSheet(
  filename: string,
  companyTitle: string,
  subtitle: string,
  headers: string[],
  rows: (string | number)[][],
  totalRow?: (string | number)[]
) {
  const matrix: (string | number)[][] = [[companyTitle], [subtitle], headers, ...rows];
  if (totalRow) matrix.push(totalRow);
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(matrix);
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: Math.max(0, headers.length - 1) } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: Math.max(0, headers.length - 1) } },
  ];
  ws['!cols'] = headers.map((h) => ({ wch: Math.max(12, Math.min(28, h.length + 6)) }));
  XLSX.utils.book_append_sheet(wb, ws, 'Report');
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

// ==========================================
// 1. EMPLOYEE-WISE LEAVE HISTORY (HR-LVH-01)
// ==========================================
interface EmployeeLeaveHistoryPayload {
  meta: { formCode: string; title: string; fromDate: string; toDate: string; companyName: string; generatedAt: string };
  companies: LeaveFilterOptionCompany[];
  departments: LeaveFilterOptionDepartment[];
  leaveTypes: LeaveFilterOptionType[];
  employees: { id: string; employeeId: string; fullName: string; departmentName: string }[];
  selectedEmployee: { id: string; employeeId: string; fullName: string; departmentName: string } | null;
  rows: EmployeeLeaveHistoryRow[];
  employeeSummaries: EmployeeLeaveHistoryEmployeeSummary[];
  summary: EmployeeLeaveHistorySummary;
}

export interface CrystalEmployeeLeaveHistoryViewProps {
  initialCompanyId?: string;
  initialDepartmentId?: string;
  initialLeaveTypeId?: string;
  initialEmployeeId?: string;
  initialStatus?: string;
  initialFromDate?: string;
  initialToDate?: string;
  initialSearch?: string;
  initialShowKpi?: boolean;
  initialShowSignatures?: boolean;
  onBack?: () => void;
}

export const CrystalEmployeeLeaveHistoryView: React.FC<CrystalEmployeeLeaveHistoryViewProps> = ({
  initialCompanyId = '',
  initialDepartmentId = '',
  initialLeaveTypeId = '',
  initialEmployeeId = '',
  initialStatus = 'ALL',
  initialFromDate,
  initialToDate,
  initialSearch = '',
  initialShowKpi = true,
  initialShowSignatures = true,
  onBack,
}) => {
  const { authFetch, currentUser } = useAuth();
  const def = getDefaultYearDates();
  const [companyId, setCompanyId] = useState(initialCompanyId);
  const [departmentId, setDepartmentId] = useState(initialDepartmentId === 'ALL' ? '' : initialDepartmentId);
  const [leaveTypeId, setLeaveTypeId] = useState(initialLeaveTypeId === 'ALL' ? '' : initialLeaveTypeId);
  const [employeeId, setEmployeeId] = useState(initialEmployeeId);
  const [status, setStatus] = useState(initialStatus || 'ALL');
  const [fromDate, setFromDate] = useState(initialFromDate || def.from);
  const [toDate, setToDate] = useState(initialToDate || def.to);
  const [search, setSearch] = useState(initialSearch);
  const [data, setData] = useState<EmployeeLeaveHistoryPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (companyId) qs.set('companyId', companyId);
      if (departmentId) qs.set('departmentId', departmentId);
      if (leaveTypeId) qs.set('leaveTypeId', leaveTypeId);
      if (employeeId) qs.set('employeeId', employeeId);
      if (status && status !== 'ALL') qs.set('status', status);
      if (fromDate) qs.set('fromDate', fromDate);
      if (toDate) qs.set('toDate', toDate);
      if (search.trim()) qs.set('search', search.trim());

      const res = await authFetch(`/api/leave/reports/employee-history?${qs.toString()}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to load Employee-wise Leave History');
      }
      setData(await res.json());
    } catch (err: any) {
      setError(err?.message || 'Unable to load Employee-wise Leave History');
    } finally {
      setLoading(false);
    }
  }, [authFetch, companyId, departmentId, leaveTypeId, employeeId, status, fromDate, toDate, search]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleExportExcel = () => {
    if (!data) return;
    const rangeLabel = formatDateRange(data.meta.fromDate || fromDate, data.meta.toDate || toDate);
    downloadExcelSheet(
      `Employee_Leave_History_${formatDate(fromDate)}_to_${formatDate(toDate)}.xlsx`,
      data.meta.companyName,
      `Employee-wise Leave History | ${rangeLabel}`,
      ['Sr #', 'App #', 'Emp ID', 'Employee Name', 'Department', 'Leave Type', 'Paid/Unpaid', 'From', 'To', 'Days', 'Type', 'Status', 'Reason'],
      data.rows.map((r) => [
        r.srNo, r.applicationNumber, r.employeeCode, r.employeeName, r.departmentName,
        r.leaveTypeName, r.paidOrUnpaid, formatDate(r.fromDate), formatDate(r.toDate),
        r.deductedDays, r.durationType, r.statusLabel, r.reason || '—',
      ]),
      ['', 'TOTAL', `${data.summary.totalEmployees} Emp`, `${data.summary.totalApplications} Apps`, '', '', '', '', '', data.summary.approvedDays, '', 'Approved Days', '']
    );
  };

  const handleExportPdf = async () => {
    if (!data) return;
    const rangeLabel = formatDateRange(data.meta.fromDate || fromDate, data.meta.toDate || toDate);
    const filterParts: string[] = [];
    if (data.selectedEmployee) filterParts.push(`Employee: ${data.selectedEmployee.employeeId} - ${data.selectedEmployee.fullName}`);
    if (status && status !== 'ALL') filterParts.push(`Status: ${status}`);
    if (search.trim()) filterParts.push(`Search: ${search.trim()}`);
    const empLabel = `${data.summary.totalEmployees} ${data.summary.totalEmployees === 1 ? 'Employee' : 'Employees'}`;
    const appLabel = `${data.summary.totalApplications} ${data.summary.totalApplications === 1 ? 'Application' : 'Applications'}`;

    await exportCrystalLeaveReportToPDF({
      formCode: 'HR-LVH-01',
      title: 'Employee-wise Leave History',
      subtitle: 'Chronological Leave Application Register & Approval Ledger',
      companyName: data.meta.companyName,
      periodLabel: rangeLabel,
      generatedAt: data.meta.generatedAt,
      generatedBy: currentUser?.fullName || 'HR Officer',
      filtersText: filterParts.join('  •  '),
      showKpi: initialShowKpi,
      showSignatures: initialShowSignatures,
      orientation: 'landscape',
      filename: buildReportPdfFilename(
        'Employee_Leave_History',
        `${data.selectedEmployee?.employeeId || 'ALL'}_${formatDate(fromDate)}_to_${formatDate(toDate)}`
      ),
      kpis: [
        { label: 'Employees', value: data.summary.totalEmployees, tone: 'slate' },
        { label: 'Applications', value: data.summary.totalApplications, tone: 'indigo' },
        { label: 'Approved Days', value: fmtDays(data.summary.approvedDays), tone: 'emerald' },
        { label: 'Pending Days', value: fmtDays(data.summary.pendingDays), tone: 'amber' },
        { label: 'Rejected/Canc.', value: fmtDays(data.summary.rejectedCancelledDays), tone: 'rose' },
        { label: 'Paid Days', value: fmtDays(data.summary.paidDays), tone: 'blue' },
        { label: 'Unpaid Days', value: fmtDays(data.summary.unpaidDays), tone: 'slate' },
      ],
      columns: [
        { header: 'Sr', dataKey: 'srNo', align: 'center', width: 26 },
        { header: 'App #', dataKey: 'applicationNumber', width: 72 },
        { header: 'Emp ID', dataKey: 'employeeCode', width: 52, bold: true },
        { header: 'Employee Name', dataKey: 'employeeName', width: 92, bold: true },
        { header: 'Department', dataKey: 'departmentName', width: 78 },
        { header: 'Leave Type', dataKey: 'leaveType', width: 96 },
        { header: 'From', dataKey: 'fromDate', align: 'center', width: 58 },
        { header: 'To', dataKey: 'toDate', align: 'center', width: 58 },
        { header: 'Days', dataKey: 'deductedDays', align: 'right', width: 34, bold: true },
        { header: 'Duration', dataKey: 'durationType', width: 62 },
        { header: 'Status', dataKey: 'statusLabel', align: 'center', width: 56, isStatus: true },
        { header: 'Reason', dataKey: 'reason', width: 102 },
      ],
      rows: data.rows.map((r) => ({
        ...r,
        leaveType: `${r.leaveTypeName}${r.paidOrUnpaid === 'UNPAID' ? ' (LWP)' : ''}`,
        fromDate: formatDate(r.fromDate),
        toDate: formatDate(r.toDate),
        deductedDays: fmtDays(r.deductedDays),
        durationType: r.durationType || 'Full Day',
        statusLabel: r.statusLabel || r.status,
        reason: r.reason || '—',
      })),
      footerRow: [
        { content: `TOTAL APPROVED DAYS (${empLabel} / ${appLabel})`, colSpan: 8, align: 'right' },
        { content: fmtDays(data.summary.approvedDays), align: 'right' },
        {
          content: `Paid: ${fmtDays(data.summary.paidDays)}  •  Unpaid: ${fmtDays(data.summary.unpaidDays)}  •  Pending: ${fmtDays(data.summary.pendingDays)}`,
          colSpan: 3,
          align: 'left',
        },
      ],
    });
  };

  const selectedDropdownValue =
    data?.selectedEmployee?.id && (data.employees || []).some((e) => e.id === data.selectedEmployee!.id)
      ? data.selectedEmployee.id
      : employeeId;

  return (
    <CrystalLeaveReportShell
      sheetId="crystal-employee-leave-history-sheet"
      formCode="HR-LVH-01"
      title="Employee-wise Leave History"
      subtitle="Chronological Leave Application Register & Approval Ledger"
      companyName={data?.meta?.companyName || 'Consolidated Operating Entities'}
      periodLabel={formatDateRange(fromDate, toDate)}
      generatedAt={data?.meta?.generatedAt}
      generatedBy={currentUser?.fullName || 'HR Officer'}
      icon={<CalendarClock className="w-4 h-4 text-slate-700" />}
      pdfTitle="Employee_Leave_History"
      pdfFilenameSuffix={`${data?.selectedEmployee?.employeeId || 'ALL'}_${formatDate(fromDate)}_to_${formatDate(toDate)}`}
      orientation="landscape"
      loading={loading}
      hasData={Boolean(data)}
      error={error}
      onRefresh={fetchData}
      onExportExcel={handleExportExcel}
      onExportPdf={handleExportPdf}
      onBack={onBack}
      showKpi={initialShowKpi}
      showSignatures={initialShowSignatures}
      kpis={
        data
          ? [
              { label: 'Employees', value: data.summary.totalEmployees, tone: 'slate' },
              { label: 'Applications', value: data.summary.totalApplications, tone: 'indigo' },
              { label: 'Approved Days', value: fmtDays(data.summary.approvedDays), tone: 'emerald' },
              { label: 'Pending Days', value: fmtDays(data.summary.pendingDays), tone: 'amber' },
              { label: 'Rejected/Canc.', value: fmtDays(data.summary.rejectedCancelledDays), tone: 'rose' },
              { label: 'Paid Days', value: fmtDays(data.summary.paidDays), tone: 'blue' },
              { label: 'Unpaid Days', value: fmtDays(data.summary.unpaidDays), tone: 'slate' },
            ]
          : []
      }
      filters={
        <>
          <select
            value={companyId}
            onChange={(e) => { setCompanyId(e.target.value); setEmployeeId(''); }}
            aria-label="Company"
            className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800"
          >
            <option value="">All Companies</option>
            {(data?.companies || []).map((c) => <option key={c.id} value={c.id}>{c.companyName}</option>)}
          </select>
          <select
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            aria-label="Department"
            className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800"
          >
            <option value="">All Departments</option>
            {(data?.departments || []).map((d) => <option key={d.id} value={d.id}>{d.departmentName}</option>)}
          </select>
          <select
            value={selectedDropdownValue}
            onChange={(e) => setEmployeeId(e.target.value)}
            aria-label="Employee"
            className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800 min-w-[210px]"
          >
            <option value="">All Employees</option>
            {(data?.employees || []).map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.employeeId} — {emp.fullName} ({emp.departmentName})
              </option>
            ))}
          </select>
          <select
            value={leaveTypeId}
            onChange={(e) => setLeaveTypeId(e.target.value)}
            aria-label="Leave Type"
            className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800"
          >
            <option value="">All Leave Types</option>
            {(data?.leaveTypes || []).map((lt) => (
              <option key={lt.id} value={lt.id}>{lt.leaveCode} — {lt.leaveName}</option>
            ))}
          </select>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            aria-label="Status"
            className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800"
          >
            <option value="ALL">All Statuses</option>
            <option value="APPROVED">Approved</option>
            <option value="PENDING_APPROVAL">Pending Approval</option>
            <option value="REJECTED">Rejected</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} aria-label="From Date" className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800" />
          <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} aria-label="To Date" className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800" />
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code / name / app #..."
              className="border border-slate-300 rounded-md pl-7 pr-2 py-1 bg-white text-slate-800 w-60"
            />
          </div>
        </>
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full text-[11px] border-collapse">
          <thead>
            <tr className="bg-slate-900 text-white uppercase tracking-wide text-[9.5px]">
              <th className="px-2 py-2 text-center border-r border-slate-700 w-9">Sr</th>
              <th className="px-2 py-2 text-left border-r border-slate-700">App #</th>
              <th className="px-2 py-2 text-left border-r border-slate-700">Emp ID</th>
              <th className="px-2 py-2 text-left border-r border-slate-700">Employee Name</th>
              <th className="px-2 py-2 text-left border-r border-slate-700">Department</th>
              <th className="px-2 py-2 text-left border-r border-slate-700">Leave Type</th>
              <th className="px-2 py-2 text-center border-r border-slate-700">From</th>
              <th className="px-2 py-2 text-center border-r border-slate-700">To</th>
              <th className="px-2 py-2 text-right border-r border-slate-700">Days</th>
              <th className="px-2 py-2 text-left border-r border-slate-700">Duration</th>
              <th className="px-2 py-2 text-center border-r border-slate-700">Status</th>
              <th className="px-2 py-2 text-left">Reason</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {!data || data.rows.length === 0 ? (
              <tr>
                <td colSpan={12} className="px-4 py-10 text-center text-slate-500 text-xs">
                  No leave applications found matching the selected filters.
                </td>
              </tr>
            ) : (
              data.rows.map((r) => (
                <tr key={r.applicationNumber + '-' + r.srNo} className="hover:bg-slate-50">
                  <td className="px-2 py-1.5 text-center font-mono text-slate-500 border-r border-slate-200">{r.srNo}</td>
                  <td className="px-2 py-1.5 font-mono text-slate-700 border-r border-slate-200 whitespace-nowrap">{r.applicationNumber}</td>
                  <td className="px-2 py-1.5 font-mono font-semibold text-slate-900 border-r border-slate-200 whitespace-nowrap">{r.employeeCode}</td>
                  <td className="px-2 py-1.5 font-medium text-slate-900 border-r border-slate-200">{r.employeeName}</td>
                  <td className="px-2 py-1.5 text-slate-600 border-r border-slate-200">{r.departmentName}</td>
                  <td className="px-2 py-1.5 text-slate-700 border-r border-slate-200 whitespace-nowrap">
                    {r.leaveTypeName}
                    {r.paidOrUnpaid === 'UNPAID' && <span className="ml-1 text-[9px] text-rose-600 font-semibold">(LWP)</span>}
                  </td>
                  <td className="px-2 py-1.5 text-center font-mono border-r border-slate-200 whitespace-nowrap">{formatDate(r.fromDate)}</td>
                  <td className="px-2 py-1.5 text-center font-mono border-r border-slate-200 whitespace-nowrap">{formatDate(r.toDate)}</td>
                  <td className="px-2 py-1.5 text-right font-mono font-semibold text-slate-900 border-r border-slate-200">{fmtDays(r.deductedDays)}</td>
                  <td className="px-2 py-1.5 text-slate-600 border-r border-slate-200 whitespace-nowrap">{r.durationType || 'Full Day'}</td>
                  <td className="px-2 py-1.5 text-center border-r border-slate-200 whitespace-nowrap">
                    <span className={`inline-block px-1.5 py-0.5 rounded border text-[9.5px] font-semibold ${LEAVE_STATUS_BADGE[r.status] || 'bg-slate-100 text-slate-700 border-slate-200'}`}>
                      {r.statusLabel || r.status}
                    </span>
                  </td>
                  <td className="px-2 py-1.5 text-slate-600 max-w-[200px]">{r.reason || '—'}</td>
                </tr>
              ))
            )}
          </tbody>
          {data && data.rows.length > 0 && (
            <tfoot>
              <tr className="bg-slate-100 font-bold text-slate-900 border-t-2 border-slate-800">
                <td colSpan={8} className="px-3 py-2 text-right uppercase tracking-wide text-[10px] border-r border-slate-300">
                  Total Approved Days ({data.summary.totalEmployees} {data.summary.totalEmployees === 1 ? 'Employee' : 'Employees'} / {data.summary.totalApplications} {data.summary.totalApplications === 1 ? 'Application' : 'Applications'})
                </td>
                <td className="px-2 py-2 text-right font-mono border-r border-slate-300">{fmtDays(data.summary.approvedDays)}</td>
                <td colSpan={3} className="px-2 py-2 text-[10px] text-slate-600 font-normal">
                  Paid: {fmtDays(data.summary.paidDays)} • Unpaid: {fmtDays(data.summary.unpaidDays)} • Pending: {fmtDays(data.summary.pendingDays)}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </CrystalLeaveReportShell>
  );
};

// ==========================================
// 2. MONTHLY LEAVE SUMMARY (HR-MLV-01)
// ==========================================
interface MonthlyLeavePayload {
  meta: { formCode: string; title: string; fromDate: string; toDate: string; companyName: string; generatedAt: string };
  companies: LeaveFilterOptionCompany[];
  departments: LeaveFilterOptionDepartment[];
  leaveTypes: LeaveFilterOptionType[];
  typeCodes: string[];
  rows: MonthlyLeaveSummaryRow[];
  totals: MonthlyLeaveSummaryTotals;
}

export interface CrystalMonthlyLeaveSummaryViewProps {
  initialCompanyId?: string;
  initialDepartmentId?: string;
  initialLeaveTypeId?: string;
  initialFromDate?: string;
  initialToDate?: string;
  initialShowKpi?: boolean;
  initialShowSignatures?: boolean;
  onBack?: () => void;
}

export const CrystalMonthlyLeaveSummaryView: React.FC<CrystalMonthlyLeaveSummaryViewProps> = ({
  initialCompanyId = '',
  initialDepartmentId = '',
  initialLeaveTypeId = '',
  initialFromDate,
  initialToDate,
  initialShowKpi = true,
  initialShowSignatures = true,
  onBack,
}) => {
  const { authFetch, currentUser } = useAuth();
  const def = getDefaultYearDates();
  const [companyId, setCompanyId] = useState(initialCompanyId);
  const [departmentId, setDepartmentId] = useState(initialDepartmentId === 'ALL' ? '' : initialDepartmentId);
  const [leaveTypeId, setLeaveTypeId] = useState(initialLeaveTypeId === 'ALL' ? '' : initialLeaveTypeId);
  const [fromDate, setFromDate] = useState(initialFromDate || def.from);
  const [toDate, setToDate] = useState(initialToDate || def.to);
  const [data, setData] = useState<MonthlyLeavePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (companyId) qs.set('companyId', companyId);
      if (departmentId) qs.set('departmentId', departmentId);
      if (leaveTypeId) qs.set('leaveTypeId', leaveTypeId);
      if (fromDate) qs.set('fromDate', fromDate);
      if (toDate) qs.set('toDate', toDate);
      const res = await authFetch(`/api/leave/reports/monthly-summary?${qs.toString()}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to load Monthly Leave Summary');
      }
      setData(await res.json());
    } catch (err: any) {
      setError(err?.message || 'Unable to load Monthly Leave Summary');
    } finally {
      setLoading(false);
    }
  }, [authFetch, companyId, departmentId, leaveTypeId, fromDate, toDate]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleExportExcel = () => {
    if (!data) return;
    const rangeLabel = formatDateRange(data.meta.fromDate || fromDate, data.meta.toDate || toDate);
    const headers = ['Sr #', 'Month', 'Apps', 'Employees', 'Approved Days', 'Pending Days', 'Rejected/Canc.', 'Paid Days', 'Unpaid Days', ...data.typeCodes];
    downloadExcelSheet(
      `Monthly_Leave_Summary_${formatDate(fromDate)}_to_${formatDate(toDate)}.xlsx`,
      data.meta.companyName,
      `Monthly Leave Summary | ${rangeLabel}`,
      headers,
      data.rows.map((r) => [
        r.srNo, r.monthLabel, r.applicationsCount, r.uniqueEmployees, r.approvedDays,
        r.pendingDays, r.rejectedCancelledDays, r.paidDays, r.unpaidDays,
        ...data.typeCodes.map((tc) => r.byType[tc] || 0),
      ]),
      ['', 'TOTAL', data.totals.totalApplications, '', data.totals.totalApprovedDays, data.totals.totalPendingDays, data.totals.totalRejectedCancelledDays, data.totals.totalPaidDays, data.totals.totalUnpaidDays, ...data.typeCodes.map((tc) => data.totals.byType[tc] || 0)]
    );
  };

  const handleExportPdf = async () => {
    if (!data) return;
    const rangeLabel = formatDateRange(data.meta.fromDate || fromDate, data.meta.toDate || toDate);
    await exportCrystalLeaveReportToPDF({
      formCode: 'HR-MLV-01',
      title: 'Monthly Leave Summary',
      subtitle: 'Month-by-Month Leave Days & Type Breakdown',
      companyName: data.meta.companyName,
      periodLabel: rangeLabel,
      generatedAt: data.meta.generatedAt,
      generatedBy: currentUser?.fullName || 'HR Officer',
      showKpi: initialShowKpi,
      showSignatures: initialShowSignatures,
      orientation: 'landscape',
      filename: buildReportPdfFilename('Monthly_Leave_Summary', `${formatDate(fromDate)}_to_${formatDate(toDate)}`),
      kpis: [
        { label: 'Months', value: data.totals.totalMonths, tone: 'slate' },
        { label: 'Applications', value: data.totals.totalApplications, tone: 'indigo' },
        { label: 'Approved Days', value: fmtDays(data.totals.totalApprovedDays), tone: 'emerald' },
        { label: 'Pending Days', value: fmtDays(data.totals.totalPendingDays), tone: 'amber' },
        { label: 'Rejected/Canc.', value: fmtDays(data.totals.totalRejectedCancelledDays), tone: 'rose' },
        { label: 'Paid Days', value: fmtDays(data.totals.totalPaidDays), tone: 'blue' },
        { label: 'Unpaid Days', value: fmtDays(data.totals.totalUnpaidDays), tone: 'slate' },
      ],
      columns: [
        { header: 'Sr', dataKey: 'srNo', align: 'center', width: 28 },
        { header: 'Month', dataKey: 'monthLabel', width: 92, bold: true },
        { header: 'Apps', dataKey: 'applicationsCount', align: 'right', width: 42 },
        { header: 'Employees', dataKey: 'uniqueEmployees', align: 'right', width: 52 },
        { header: 'Approved', dataKey: 'approvedDays', align: 'right', width: 54, bold: true },
        { header: 'Pending', dataKey: 'pendingDays', align: 'right', width: 48 },
        { header: 'Rej / Canc', dataKey: 'rejectedCancelledDays', align: 'right', width: 54 },
        { header: 'Paid', dataKey: 'paidDays', align: 'right', width: 46 },
        { header: 'Unpaid', dataKey: 'unpaidDays', align: 'right', width: 48 },
        ...data.typeCodes.map((tc) => ({ header: tc, dataKey: `type_${tc}`, align: 'right' as const, width: 42 })),
      ],
      rows: data.rows.map((r) => {
        const obj: Record<string, any> = {
          srNo: r.srNo,
          monthLabel: r.monthLabel,
          applicationsCount: r.applicationsCount,
          uniqueEmployees: r.uniqueEmployees,
          approvedDays: fmtDays(r.approvedDays),
          pendingDays: fmtDays(r.pendingDays),
          rejectedCancelledDays: fmtDays(r.rejectedCancelledDays),
          paidDays: fmtDays(r.paidDays),
          unpaidDays: fmtDays(r.unpaidDays),
        };
        data.typeCodes.forEach((tc) => { obj[`type_${tc}`] = r.byType[tc] ? fmtDays(r.byType[tc]) : '—'; });
        return obj;
      }),
      footerRow: [
        { content: 'TOTAL', colSpan: 2, align: 'right' },
        { content: data.totals.totalApplications, align: 'right' },
        { content: '—', align: 'right' },
        { content: fmtDays(data.totals.totalApprovedDays), align: 'right' },
        { content: fmtDays(data.totals.totalPendingDays), align: 'right' },
        { content: fmtDays(data.totals.totalRejectedCancelledDays), align: 'right' },
        { content: fmtDays(data.totals.totalPaidDays), align: 'right' },
        { content: fmtDays(data.totals.totalUnpaidDays), align: 'right' },
        ...data.typeCodes.map((tc) => ({ content: fmtDays(data.totals.byType[tc] || 0), align: 'right' as const })),
      ],
    });
  };

  return (
    <CrystalLeaveReportShell
      sheetId="crystal-monthly-leave-summary-sheet"
      formCode="HR-MLV-01"
      title="Monthly Leave Summary"
      subtitle="Month-by-Month Leave Days & Type Breakdown"
      companyName={data?.meta?.companyName || 'Consolidated Operating Entities'}
      periodLabel={formatDateRange(fromDate, toDate)}
      generatedAt={data?.meta?.generatedAt}
      generatedBy={currentUser?.fullName || 'HR Officer'}
      icon={<CalendarRange className="w-4 h-4 text-slate-700" />}
      pdfTitle="Monthly_Leave_Summary"
      pdfFilenameSuffix={`${formatDate(fromDate)}_to_${formatDate(toDate)}`}
      orientation="landscape"
      loading={loading}
      hasData={Boolean(data)}
      error={error}
      onRefresh={fetchData}
      onExportExcel={handleExportExcel}
      onExportPdf={handleExportPdf}
      onBack={onBack}
      showKpi={initialShowKpi}
      showSignatures={initialShowSignatures}
      kpis={
        data
          ? [
              { label: 'Months', value: data.totals.totalMonths, tone: 'slate' },
              { label: 'Applications', value: data.totals.totalApplications, tone: 'indigo' },
              { label: 'Approved Days', value: fmtDays(data.totals.totalApprovedDays), tone: 'emerald' },
              { label: 'Pending Days', value: fmtDays(data.totals.totalPendingDays), tone: 'amber' },
              { label: 'Rejected/Canc.', value: fmtDays(data.totals.totalRejectedCancelledDays), tone: 'rose' },
              { label: 'Paid Days', value: fmtDays(data.totals.totalPaidDays), tone: 'blue' },
              { label: 'Unpaid Days', value: fmtDays(data.totals.totalUnpaidDays), tone: 'slate' },
            ]
          : []
      }
      filters={
        <>
          <select value={companyId} onChange={(e) => setCompanyId(e.target.value)} aria-label="Company" className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800">
            <option value="">All Companies</option>
            {(data?.companies || []).map((c) => <option key={c.id} value={c.id}>{c.companyName}</option>)}
          </select>
          <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} aria-label="Department" className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800">
            <option value="">All Departments</option>
            {(data?.departments || []).map((d) => <option key={d.id} value={d.id}>{d.departmentName}</option>)}
          </select>
          <select value={leaveTypeId} onChange={(e) => setLeaveTypeId(e.target.value)} aria-label="Leave Type" className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800">
            <option value="">All Leave Types</option>
            {(data?.leaveTypes || []).map((lt) => <option key={lt.id} value={lt.id}>{lt.leaveCode} — {lt.leaveName}</option>)}
          </select>
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} aria-label="From Date" className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800" />
          <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} aria-label="To Date" className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800" />
        </>
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full text-[11px] border-collapse">
          <thead>
            <tr className="bg-slate-900 text-white uppercase tracking-wide text-[9.5px]">
              <th className="px-2 py-2 text-center border-r border-slate-700 w-9">Sr</th>
              <th className="px-3 py-2 text-left border-r border-slate-700">Month</th>
              <th className="px-2 py-2 text-right border-r border-slate-700">Apps</th>
              <th className="px-2 py-2 text-right border-r border-slate-700">Employees</th>
              <th className="px-2 py-2 text-right border-r border-slate-700">Approved</th>
              <th className="px-2 py-2 text-right border-r border-slate-700">Pending</th>
              <th className="px-2 py-2 text-right border-r border-slate-700">Rej / Canc</th>
              <th className="px-2 py-2 text-right border-r border-slate-700">Paid</th>
              <th className="px-2 py-2 text-right border-r border-slate-700">Unpaid</th>
              {(data?.typeCodes || []).map((tc) => (
                <th key={tc} className="px-2 py-2 text-right border-r border-slate-700 last:border-r-0 font-mono">{tc}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {!data || data.rows.length === 0 ? (
              <tr>
                <td colSpan={9 + (data?.typeCodes.length || 0)} className="px-4 py-10 text-center text-slate-500 text-xs">
                  No leave activity found in the selected period.
                </td>
              </tr>
            ) : (
              data.rows.map((r) => (
                <tr key={r.monthKey || String(r.srNo)} className="hover:bg-slate-50">
                  <td className="px-2 py-1.5 text-center font-mono text-slate-500 border-r border-slate-200">{r.srNo}</td>
                  <td className="px-3 py-1.5 font-semibold text-slate-900 border-r border-slate-200 whitespace-nowrap">{r.monthLabel}</td>
                  <td className="px-2 py-1.5 text-right font-mono text-slate-700 border-r border-slate-200">{r.applicationsCount}</td>
                  <td className="px-2 py-1.5 text-right font-mono text-slate-700 border-r border-slate-200">{r.uniqueEmployees}</td>
                  <td className="px-2 py-1.5 text-right font-mono font-semibold text-emerald-700 border-r border-slate-200">{fmtDays(r.approvedDays)}</td>
                  <td className="px-2 py-1.5 text-right font-mono text-amber-700 border-r border-slate-200">{fmtDays(r.pendingDays)}</td>
                  <td className="px-2 py-1.5 text-right font-mono text-rose-700 border-r border-slate-200">{fmtDays(r.rejectedCancelledDays)}</td>
                  <td className="px-2 py-1.5 text-right font-mono text-blue-700 border-r border-slate-200">{fmtDays(r.paidDays)}</td>
                  <td className="px-2 py-1.5 text-right font-mono text-slate-700 border-r border-slate-200">{fmtDays(r.unpaidDays)}</td>
                  {data.typeCodes.map((tc) => (
                    <td key={tc} className="px-2 py-1.5 text-right font-mono text-slate-700 border-r border-slate-200 last:border-r-0">
                      {r.byType[tc] ? fmtDays(r.byType[tc]) : '—'}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
          {data && data.rows.length > 0 && (
            <tfoot>
              <tr className="bg-slate-100 font-bold text-slate-900 border-t-2 border-slate-800">
                <td colSpan={2} className="px-3 py-2 text-right uppercase tracking-wide text-[10px] border-r border-slate-300">Total</td>
                <td className="px-2 py-2 text-right font-mono border-r border-slate-300">{data.totals.totalApplications}</td>
                <td className="px-2 py-2 text-right font-mono border-r border-slate-300">—</td>
                <td className="px-2 py-2 text-right font-mono border-r border-slate-300">{fmtDays(data.totals.totalApprovedDays)}</td>
                <td className="px-2 py-2 text-right font-mono border-r border-slate-300">{fmtDays(data.totals.totalPendingDays)}</td>
                <td className="px-2 py-2 text-right font-mono border-r border-slate-300">{fmtDays(data.totals.totalRejectedCancelledDays)}</td>
                <td className="px-2 py-2 text-right font-mono border-r border-slate-300">{fmtDays(data.totals.totalPaidDays)}</td>
                <td className="px-2 py-2 text-right font-mono border-r border-slate-300">{fmtDays(data.totals.totalUnpaidDays)}</td>
                {data.typeCodes.map((tc) => (
                  <td key={tc} className="px-2 py-2 text-right font-mono border-r border-slate-300 last:border-r-0">{fmtDays(data.totals.byType[tc] || 0)}</td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </CrystalLeaveReportShell>
  );
};

// ==========================================
// 3. DEPARTMENT-WISE LEAVE SUMMARY (HR-DLV-01)
// ==========================================
interface DeptLeavePayload {
  meta: { formCode: string; title: string; fromDate: string; toDate: string; companyName: string; generatedAt: string };
  companies: LeaveFilterOptionCompany[];
  departments: LeaveFilterOptionDepartment[];
  leaveTypes: LeaveFilterOptionType[];
  rows: DepartmentLeaveSummaryRow[];
  totals: DepartmentLeaveSummaryTotals;
}

export interface CrystalDepartmentLeaveSummaryViewProps {
  initialCompanyId?: string;
  initialDepartmentId?: string;
  initialLeaveTypeId?: string;
  initialFromDate?: string;
  initialToDate?: string;
  initialShowKpi?: boolean;
  initialShowSignatures?: boolean;
  onBack?: () => void;
}

export const CrystalDepartmentLeaveSummaryView: React.FC<CrystalDepartmentLeaveSummaryViewProps> = ({
  initialCompanyId = '',
  initialDepartmentId = '',
  initialLeaveTypeId = '',
  initialFromDate,
  initialToDate,
  initialShowKpi = true,
  initialShowSignatures = true,
  onBack,
}) => {
  const { authFetch, currentUser } = useAuth();
  const def = getDefaultYearDates();
  const [companyId, setCompanyId] = useState(initialCompanyId);
  const [departmentId, setDepartmentId] = useState(initialDepartmentId === 'ALL' ? '' : initialDepartmentId);
  const [leaveTypeId, setLeaveTypeId] = useState(initialLeaveTypeId === 'ALL' ? '' : initialLeaveTypeId);
  const [fromDate, setFromDate] = useState(initialFromDate || def.from);
  const [toDate, setToDate] = useState(initialToDate || def.to);
  const [data, setData] = useState<DeptLeavePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (companyId) qs.set('companyId', companyId);
      if (departmentId) qs.set('departmentId', departmentId);
      if (leaveTypeId) qs.set('leaveTypeId', leaveTypeId);
      if (fromDate) qs.set('fromDate', fromDate);
      if (toDate) qs.set('toDate', toDate);
      const res = await authFetch(`/api/leave/reports/department-summary?${qs.toString()}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to load Department-wise Leave Summary');
      }
      setData(await res.json());
    } catch (err: any) {
      setError(err?.message || 'Unable to load Department-wise Leave Summary');
    } finally {
      setLoading(false);
    }
  }, [authFetch, companyId, departmentId, leaveTypeId, fromDate, toDate]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleExportExcel = () => {
    if (!data) return;
    const rangeLabel = formatDateRange(data.meta.fromDate || fromDate, data.meta.toDate || toDate);
    downloadExcelSheet(
      `Department_Leave_Summary_${formatDate(fromDate)}_to_${formatDate(toDate)}.xlsx`,
      data.meta.companyName,
      `Department-wise Leave Summary | ${rangeLabel}`,
      ['Sr #', 'Department', 'Headcount', 'Emp on Leave', 'Apps', 'Approved Days', 'Pending Days', 'Rejected/Canc.', 'Paid Days', 'Unpaid Days', 'Avg / Emp', 'Share %'],
      data.rows.map((r) => [
        r.srNo, r.departmentName, r.headcount, r.employeesOnLeave, r.applicationsCount,
        r.approvedDays, r.pendingDays, r.rejectedCancelledDays, r.paidDays, r.unpaidDays,
        r.avgDaysPerEmployee, r.sharePercent,
      ]),
      ['', 'TOTAL', data.totals.totalHeadcount, data.totals.totalEmployeesOnLeave, data.totals.totalApplications, data.totals.totalApprovedDays, data.totals.totalPendingDays, data.totals.totalRejectedCancelledDays, data.totals.totalPaidDays, data.totals.totalUnpaidDays, data.totals.avgDaysPerEmployee, 100]
    );
  };

  const handleExportPdf = async () => {
    if (!data) return;
    const rangeLabel = formatDateRange(data.meta.fromDate || fromDate, data.meta.toDate || toDate);
    await exportCrystalLeaveReportToPDF({
      formCode: 'HR-DLV-01',
      title: 'Department-wise Leave Summary',
      subtitle: 'Leave Consumption & Average Days per Employee by Department',
      companyName: data.meta.companyName,
      periodLabel: rangeLabel,
      generatedAt: data.meta.generatedAt,
      generatedBy: currentUser?.fullName || 'HR Officer',
      showKpi: initialShowKpi,
      showSignatures: initialShowSignatures,
      orientation: 'landscape',
      filename: buildReportPdfFilename('Department_Leave_Summary', `${formatDate(fromDate)}_to_${formatDate(toDate)}`),
      kpis: [
        { label: 'Departments', value: data.totals.totalDepartments, tone: 'slate' },
        { label: 'Headcount', value: data.totals.totalHeadcount, tone: 'indigo' },
        { label: 'Emp. on Leave', value: data.totals.totalEmployeesOnLeave, tone: 'blue' },
        { label: 'Approved Days', value: fmtDays(data.totals.totalApprovedDays), tone: 'emerald' },
        { label: 'Pending Days', value: fmtDays(data.totals.totalPendingDays), tone: 'amber' },
        { label: 'Unpaid Days', value: fmtDays(data.totals.totalUnpaidDays), tone: 'rose' },
        { label: 'Avg Days / Emp', value: fmtDays(data.totals.avgDaysPerEmployee), tone: 'slate' },
      ],
      columns: [
        { header: 'Sr', dataKey: 'srNo', align: 'center', width: 28 },
        { header: 'Department', dataKey: 'departmentName', width: 146, bold: true },
        { header: 'Headcount', dataKey: 'headcount', align: 'right', width: 58 },
        { header: 'Emp on Leave', dataKey: 'employeesOnLeave', align: 'right', width: 64 },
        { header: 'Apps', dataKey: 'applicationsCount', align: 'right', width: 46 },
        { header: 'Approved', dataKey: 'approvedDays', align: 'right', width: 58, bold: true },
        { header: 'Pending', dataKey: 'pendingDays', align: 'right', width: 54 },
        { header: 'Rej / Canc', dataKey: 'rejectedCancelledDays', align: 'right', width: 58 },
        { header: 'Paid', dataKey: 'paidDays', align: 'right', width: 50 },
        { header: 'Unpaid', dataKey: 'unpaidDays', align: 'right', width: 54 },
        { header: 'Avg / Emp', dataKey: 'avgDaysPerEmployee', align: 'right', width: 54 },
        { header: 'Share %', dataKey: 'sharePercent', align: 'right', width: 52 },
      ],
      rows: data.rows.map((r) => ({
        ...r,
        approvedDays: fmtDays(r.approvedDays),
        pendingDays: fmtDays(r.pendingDays),
        rejectedCancelledDays: fmtDays(r.rejectedCancelledDays),
        paidDays: fmtDays(r.paidDays),
        unpaidDays: fmtDays(r.unpaidDays),
        avgDaysPerEmployee: fmtDays(r.avgDaysPerEmployee),
        sharePercent: `${r.sharePercent.toFixed(1)}%`,
      })),
      footerRow: [
        { content: 'TOTAL', colSpan: 2, align: 'right' },
        { content: data.totals.totalHeadcount, align: 'right' },
        { content: data.totals.totalEmployeesOnLeave, align: 'right' },
        { content: data.totals.totalApplications, align: 'right' },
        { content: fmtDays(data.totals.totalApprovedDays), align: 'right' },
        { content: fmtDays(data.totals.totalPendingDays), align: 'right' },
        { content: fmtDays(data.totals.totalRejectedCancelledDays), align: 'right' },
        { content: fmtDays(data.totals.totalPaidDays), align: 'right' },
        { content: fmtDays(data.totals.totalUnpaidDays), align: 'right' },
        { content: fmtDays(data.totals.avgDaysPerEmployee), align: 'right' },
        { content: '100.0%', align: 'right' },
      ],
    });
  };

  return (
    <CrystalLeaveReportShell
      sheetId="crystal-department-leave-summary-sheet"
      formCode="HR-DLV-01"
      title="Department-wise Leave Summary"
      subtitle="Leave Consumption & Average Days per Employee by Department"
      companyName={data?.meta?.companyName || 'Consolidated Operating Entities'}
      periodLabel={formatDateRange(fromDate, toDate)}
      generatedAt={data?.meta?.generatedAt}
      generatedBy={currentUser?.fullName || 'HR Officer'}
      icon={<Building2 className="w-4 h-4 text-slate-700" />}
      pdfTitle="Department_Leave_Summary"
      pdfFilenameSuffix={`${formatDate(fromDate)}_to_${formatDate(toDate)}`}
      orientation="landscape"
      loading={loading}
      hasData={Boolean(data)}
      error={error}
      onRefresh={fetchData}
      onExportExcel={handleExportExcel}
      onExportPdf={handleExportPdf}
      onBack={onBack}
      showKpi={initialShowKpi}
      showSignatures={initialShowSignatures}
      kpis={
        data
          ? [
              { label: 'Departments', value: data.totals.totalDepartments, tone: 'slate' },
              { label: 'Headcount', value: data.totals.totalHeadcount, tone: 'slate' },
              { label: 'Emp. on Leave', value: data.totals.totalEmployeesOnLeave, tone: 'indigo' },
              { label: 'Approved Days', value: fmtDays(data.totals.totalApprovedDays), tone: 'emerald' },
              { label: 'Pending Days', value: fmtDays(data.totals.totalPendingDays), tone: 'amber' },
              { label: 'Paid Days', value: fmtDays(data.totals.totalPaidDays), tone: 'blue' },
              { label: 'Avg / Emp', value: fmtDays(data.totals.avgDaysPerEmployee), tone: 'slate' },
            ]
          : []
      }
      filters={
        <>
          <select value={companyId} onChange={(e) => setCompanyId(e.target.value)} aria-label="Company" className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800">
            <option value="">All Companies</option>
            {(data?.companies || []).map((c) => <option key={c.id} value={c.id}>{c.companyName}</option>)}
          </select>
          <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} aria-label="Department" className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800">
            <option value="">All Departments</option>
            {(data?.departments || []).map((d) => <option key={d.id} value={d.id}>{d.departmentName}</option>)}
          </select>
          <select value={leaveTypeId} onChange={(e) => setLeaveTypeId(e.target.value)} aria-label="Leave Type" className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800">
            <option value="">All Leave Types</option>
            {(data?.leaveTypes || []).map((lt) => <option key={lt.id} value={lt.id}>{lt.leaveCode} — {lt.leaveName}</option>)}
          </select>
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} aria-label="From Date" className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800" />
          <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} aria-label="To Date" className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800" />
        </>
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full text-[11px] border-collapse">
          <thead>
            <tr className="bg-slate-900 text-white uppercase tracking-wide text-[9.5px]">
              <th className="px-2 py-2 text-center border-r border-slate-700 w-9">Sr</th>
              <th className="px-3 py-2 text-left border-r border-slate-700">Department</th>
              <th className="px-2 py-2 text-right border-r border-slate-700">Headcount</th>
              <th className="px-2 py-2 text-right border-r border-slate-700">Emp on Leave</th>
              <th className="px-2 py-2 text-right border-r border-slate-700">Apps</th>
              <th className="px-2 py-2 text-right border-r border-slate-700">Approved Days</th>
              <th className="px-2 py-2 text-right border-r border-slate-700">Pending Days</th>
              <th className="px-2 py-2 text-right border-r border-slate-700">Rej / Canc</th>
              <th className="px-2 py-2 text-right border-r border-slate-700">Paid</th>
              <th className="px-2 py-2 text-right border-r border-slate-700">Unpaid</th>
              <th className="px-2 py-2 text-right border-r border-slate-700">Avg / Emp</th>
              <th className="px-2 py-2 text-right">Share %</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {!data || data.rows.length === 0 ? (
              <tr>
                <td colSpan={12} className="px-4 py-10 text-center text-slate-500 text-xs">
                  No department leave records found for the selected filters.
                </td>
              </tr>
            ) : (
              data.rows.map((r) => (
                <tr key={r.departmentName} className="hover:bg-slate-50">
                  <td className="px-2 py-1.5 text-center font-mono text-slate-500 border-r border-slate-200">{r.srNo}</td>
                  <td className="px-3 py-1.5 font-semibold text-slate-900 border-r border-slate-200">{r.departmentName}</td>
                  <td className="px-2 py-1.5 text-right font-mono text-slate-700 border-r border-slate-200">{r.headcount}</td>
                  <td className="px-2 py-1.5 text-right font-mono text-slate-700 border-r border-slate-200">{r.employeesOnLeave}</td>
                  <td className="px-2 py-1.5 text-right font-mono text-slate-700 border-r border-slate-200">{r.applicationsCount}</td>
                  <td className="px-2 py-1.5 text-right font-mono font-semibold text-emerald-700 border-r border-slate-200">{fmtDays(r.approvedDays)}</td>
                  <td className="px-2 py-1.5 text-right font-mono text-amber-700 border-r border-slate-200">{fmtDays(r.pendingDays)}</td>
                  <td className="px-2 py-1.5 text-right font-mono text-rose-700 border-r border-slate-200">{fmtDays(r.rejectedCancelledDays)}</td>
                  <td className="px-2 py-1.5 text-right font-mono text-blue-700 border-r border-slate-200">{fmtDays(r.paidDays)}</td>
                  <td className="px-2 py-1.5 text-right font-mono text-slate-700 border-r border-slate-200">{fmtDays(r.unpaidDays)}</td>
                  <td className="px-2 py-1.5 text-right font-mono text-slate-800 border-r border-slate-200">{fmtDays(r.avgDaysPerEmployee)}</td>
                  <td className="px-2 py-1.5 text-right font-mono text-slate-800">{r.sharePercent.toFixed(1)}%</td>
                </tr>
              ))
            )}
          </tbody>
          {data && data.rows.length > 0 && (
            <tfoot>
              <tr className="bg-slate-100 font-bold text-slate-900 border-t-2 border-slate-800">
                <td colSpan={2} className="px-3 py-2 text-right uppercase tracking-wide text-[10px] border-r border-slate-300">Total</td>
                <td className="px-2 py-2 text-right font-mono border-r border-slate-300">{data.totals.totalHeadcount}</td>
                <td className="px-2 py-2 text-right font-mono border-r border-slate-300">{data.totals.totalEmployeesOnLeave}</td>
                <td className="px-2 py-2 text-right font-mono border-r border-slate-300">{data.totals.totalApplications}</td>
                <td className="px-2 py-2 text-right font-mono border-r border-slate-300">{fmtDays(data.totals.totalApprovedDays)}</td>
                <td className="px-2 py-2 text-right font-mono border-r border-slate-300">{fmtDays(data.totals.totalPendingDays)}</td>
                <td className="px-2 py-2 text-right font-mono border-r border-slate-300">{fmtDays(data.totals.totalRejectedCancelledDays)}</td>
                <td className="px-2 py-2 text-right font-mono border-r border-slate-300">{fmtDays(data.totals.totalPaidDays)}</td>
                <td className="px-2 py-2 text-right font-mono border-r border-slate-300">{fmtDays(data.totals.totalUnpaidDays)}</td>
                <td className="px-2 py-2 text-right font-mono border-r border-slate-300">{fmtDays(data.totals.avgDaysPerEmployee)}</td>
                <td className="px-2 py-2 text-right font-mono">100.0%</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </CrystalLeaveReportShell>
  );
};

// ==========================================
// 4. LEAVE TYPE-WISE SUMMARY (HR-TLV-01)
// ==========================================
interface LeaveTypePayload {
  meta: { formCode: string; title: string; fromDate: string; toDate: string; companyName: string; generatedAt: string };
  companies: LeaveFilterOptionCompany[];
  departments: LeaveFilterOptionDepartment[];
  rows: LeaveTypeSummaryRow[];
  totals: LeaveTypeSummaryTotals;
}

export interface CrystalLeaveTypeSummaryViewProps {
  initialCompanyId?: string;
  initialDepartmentId?: string;
  initialPaidOrUnpaid?: string;
  initialFromDate?: string;
  initialToDate?: string;
  initialShowKpi?: boolean;
  initialShowSignatures?: boolean;
  onBack?: () => void;
}

export const CrystalLeaveTypeSummaryView: React.FC<CrystalLeaveTypeSummaryViewProps> = ({
  initialCompanyId = '',
  initialDepartmentId = '',
  initialPaidOrUnpaid = 'ALL',
  initialFromDate,
  initialToDate,
  initialShowKpi = true,
  initialShowSignatures = true,
  onBack,
}) => {
  const { authFetch, currentUser } = useAuth();
  const def = getDefaultYearDates();
  const [companyId, setCompanyId] = useState(initialCompanyId);
  const [departmentId, setDepartmentId] = useState(initialDepartmentId === 'ALL' ? '' : initialDepartmentId);
  const [paidOrUnpaid, setPaidOrUnpaid] = useState(initialPaidOrUnpaid || 'ALL');
  const [fromDate, setFromDate] = useState(initialFromDate || def.from);
  const [toDate, setToDate] = useState(initialToDate || def.to);
  const [data, setData] = useState<LeaveTypePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (companyId) qs.set('companyId', companyId);
      if (departmentId) qs.set('departmentId', departmentId);
      if (paidOrUnpaid && paidOrUnpaid !== 'ALL') qs.set('paidOrUnpaid', paidOrUnpaid);
      if (fromDate) qs.set('fromDate', fromDate);
      if (toDate) qs.set('toDate', toDate);
      const res = await authFetch(`/api/leave/reports/type-summary?${qs.toString()}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to load Leave Type-wise Summary');
      }
      setData(await res.json());
    } catch (err: any) {
      setError(err?.message || 'Unable to load Leave Type-wise Summary');
    } finally {
      setLoading(false);
    }
  }, [authFetch, companyId, departmentId, paidOrUnpaid, fromDate, toDate]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleExportExcel = () => {
    if (!data) return;
    const rangeLabel = formatDateRange(data.meta.fromDate || fromDate, data.meta.toDate || toDate);
    downloadExcelSheet(
      `Leave_Type_Summary_${formatDate(fromDate)}_to_${formatDate(toDate)}.xlsx`,
      data.meta.companyName,
      `Leave Type-wise Summary | ${rangeLabel}`,
      ['Sr #', 'Leave Type', 'Mode', 'Annual Quota', 'Employees', 'Apps', 'Approved Days', 'Pending Days', 'Rejected/Canc.', 'Avg/App', 'Share %'],
      data.rows.map((r) => [
        r.srNo, r.leaveTypeName, r.paidOrUnpaid, r.annualQuota,
        r.uniqueEmployees, r.applicationsCount, r.approvedDays, r.pendingDays,
        r.rejectedCancelledDays, r.avgDaysPerApplication, r.sharePercent,
      ]),
      ['', `TOTAL (${data.totals.totalLeaveTypes} Types)`, '', '', '', data.totals.totalApplications, data.totals.totalApprovedDays, data.totals.totalPendingDays, data.totals.totalRejectedCancelledDays, '', 100]
    );
  };

  const handleExportPdf = async () => {
    if (!data) return;
    const rangeLabel = formatDateRange(data.meta.fromDate || fromDate, data.meta.toDate || toDate);
    await exportCrystalLeaveReportToPDF({
      formCode: 'HR-TLV-01',
      title: 'Leave Type-wise Summary',
      subtitle: 'Utilization Analysis by Leave Category (Paid vs Unpaid)',
      companyName: data.meta.companyName,
      periodLabel: rangeLabel,
      generatedAt: data.meta.generatedAt,
      generatedBy: currentUser?.fullName || 'HR Officer',
      filtersText: paidOrUnpaid && paidOrUnpaid !== 'ALL' ? `Mode: ${paidOrUnpaid}` : '',
      showKpi: initialShowKpi,
      showSignatures: initialShowSignatures,
      orientation: 'landscape',
      filename: buildReportPdfFilename('Leave_Type_Summary', `${formatDate(fromDate)}_to_${formatDate(toDate)}`),
      kpis: [
        { label: 'Leave Types', value: data.totals.totalLeaveTypes, tone: 'slate' },
        { label: 'Applications', value: data.totals.totalApplications, tone: 'indigo' },
        { label: 'Approved Days', value: fmtDays(data.totals.totalApprovedDays), tone: 'emerald' },
        { label: 'Pending Days', value: fmtDays(data.totals.totalPendingDays), tone: 'amber' },
        { label: 'Rejected/Canc.', value: fmtDays(data.totals.totalRejectedCancelledDays), tone: 'rose' },
        { label: 'Paid Days', value: fmtDays(data.totals.totalPaidDays), tone: 'blue' },
        { label: 'Unpaid Days', value: fmtDays(data.totals.totalUnpaidDays), tone: 'slate' },
      ],
      columns: [
        { header: 'Sr', dataKey: 'srNo', align: 'center', width: 28 },
        { header: 'Leave Type Name', dataKey: 'leaveTypeName', width: 194, bold: true },
        { header: 'Mode', dataKey: 'paidOrUnpaid', align: 'center', width: 52 },
        { header: 'Annual Quota', dataKey: 'annualQuota', align: 'right', width: 60 },
        { header: 'Employees', dataKey: 'uniqueEmployees', align: 'right', width: 54 },
        { header: 'Apps', dataKey: 'applicationsCount', align: 'right', width: 46 },
        { header: 'Approved', dataKey: 'approvedDays', align: 'right', width: 58, bold: true },
        { header: 'Pending', dataKey: 'pendingDays', align: 'right', width: 54 },
        { header: 'Rej / Canc', dataKey: 'rejectedCancelledDays', align: 'right', width: 58 },
        { header: 'Avg / App', dataKey: 'avgDaysPerApplication', align: 'right', width: 54 },
        { header: 'Share %', dataKey: 'sharePercent', align: 'right', width: 52 },
      ],
      rows: data.rows.map((r) => ({
        ...r,
        annualQuota: fmtDays(r.annualQuota),
        approvedDays: fmtDays(r.approvedDays),
        pendingDays: fmtDays(r.pendingDays),
        rejectedCancelledDays: fmtDays(r.rejectedCancelledDays),
        avgDaysPerApplication: fmtDays(r.avgDaysPerApplication),
        sharePercent: `${r.sharePercent.toFixed(1)}%`,
      })),
      footerRow: [
        { content: `TOTAL (${data.totals.totalLeaveTypes} Types)`, colSpan: 5, align: 'right' },
        { content: data.totals.totalApplications, align: 'right' },
        { content: fmtDays(data.totals.totalApprovedDays), align: 'right' },
        { content: fmtDays(data.totals.totalPendingDays), align: 'right' },
        { content: fmtDays(data.totals.totalRejectedCancelledDays), align: 'right' },
        { content: '—', align: 'right' },
        { content: '100.0%', align: 'right' },
      ],
    });
  };

  return (
    <CrystalLeaveReportShell
      sheetId="crystal-leave-type-summary-sheet"
      formCode="HR-TLV-01"
      title="Leave Type-wise Summary"
      subtitle="Utilization Analysis by Leave Category (Paid vs Unpaid)"
      companyName={data?.meta?.companyName || 'Consolidated Operating Entities'}
      periodLabel={formatDateRange(fromDate, toDate)}
      generatedAt={data?.meta?.generatedAt}
      generatedBy={currentUser?.fullName || 'HR Officer'}
      icon={<CalendarDays className="w-4 h-4 text-slate-700" />}
      pdfTitle="Leave_Type_Summary"
      pdfFilenameSuffix={`${formatDate(fromDate)}_to_${formatDate(toDate)}`}
      orientation="landscape"
      loading={loading}
      hasData={Boolean(data)}
      error={error}
      onRefresh={fetchData}
      onExportExcel={handleExportExcel}
      onExportPdf={handleExportPdf}
      onBack={onBack}
      showKpi={initialShowKpi}
      showSignatures={initialShowSignatures}
      kpis={
        data
          ? [
              { label: 'Leave Types', value: data.totals.totalLeaveTypes, tone: 'slate' },
              { label: 'Applications', value: data.totals.totalApplications, tone: 'indigo' },
              { label: 'Approved Days', value: fmtDays(data.totals.totalApprovedDays), tone: 'emerald' },
              { label: 'Pending Days', value: fmtDays(data.totals.totalPendingDays), tone: 'amber' },
              { label: 'Rejected/Canc.', value: fmtDays(data.totals.totalRejectedCancelledDays), tone: 'rose' },
              { label: 'Paid Days', value: fmtDays(data.totals.totalPaidDays), tone: 'blue' },
              { label: 'Unpaid Days', value: fmtDays(data.totals.totalUnpaidDays), tone: 'slate' },
            ]
          : []
      }
      filters={
        <>
          <select value={companyId} onChange={(e) => setCompanyId(e.target.value)} aria-label="Company" className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800">
            <option value="">All Companies</option>
            {(data?.companies || []).map((c) => <option key={c.id} value={c.id}>{c.companyName}</option>)}
          </select>
          <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} aria-label="Department" className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800">
            <option value="">All Departments</option>
            {(data?.departments || []).map((d) => <option key={d.id} value={d.id}>{d.departmentName}</option>)}
          </select>
          <select value={paidOrUnpaid} onChange={(e) => setPaidOrUnpaid(e.target.value)} aria-label="Paid or Unpaid" className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800">
            <option value="ALL">Paid & Unpaid</option>
            <option value="PAID">Paid Only</option>
            <option value="UNPAID">Unpaid (LWP) Only</option>
          </select>
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} aria-label="From Date" className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800" />
          <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} aria-label="To Date" className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800" />
        </>
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full text-[11px] border-collapse">
          <thead>
            <tr className="bg-slate-900 text-white uppercase tracking-wide text-[9.5px]">
              <th className="px-2 py-2 text-center border-r border-slate-700 w-9">Sr</th>
              <th className="px-3 py-2 text-left border-r border-slate-700">Leave Type</th>
              <th className="px-2 py-2 text-center border-r border-slate-700">Mode</th>
              <th className="px-2 py-2 text-right border-r border-slate-700">Annual Quota</th>
              <th className="px-2 py-2 text-right border-r border-slate-700">Employees</th>
              <th className="px-2 py-2 text-right border-r border-slate-700">Apps</th>
              <th className="px-2 py-2 text-right border-r border-slate-700">Approved Days</th>
              <th className="px-2 py-2 text-right border-r border-slate-700">Pending Days</th>
              <th className="px-2 py-2 text-right border-r border-slate-700">Rej / Canc</th>
              <th className="px-2 py-2 text-right border-r border-slate-700">Avg / App</th>
              <th className="px-2 py-2 text-right">Share %</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {!data || data.rows.length === 0 ? (
              <tr>
                <td colSpan={11} className="px-4 py-10 text-center text-slate-500 text-xs">
                  No leave type data found for the selected filters.
                </td>
              </tr>
            ) : (
              data.rows.map((r) => (
                <tr key={r.leaveTypeCode} className="hover:bg-slate-50">
                  <td className="px-2 py-1.5 text-center font-mono text-slate-500 border-r border-slate-200">{r.srNo}</td>
                  <td className="px-3 py-1.5 font-semibold text-slate-900 border-r border-slate-200">{r.leaveTypeName}</td>
                  <td className="px-2 py-1.5 text-center border-r border-slate-200">
                    <span className={`inline-block px-1.5 py-0.5 rounded text-[9.5px] font-semibold border ${r.paidOrUnpaid === 'PAID' ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-rose-50 text-rose-700 border-rose-200'}`}>
                      {formatStatusLabel(r.paidOrUnpaid)}
                    </span>
                  </td>
                  <td className="px-2 py-1.5 text-right font-mono text-slate-700 border-r border-slate-200">{fmtDays(r.annualQuota)}</td>
                  <td className="px-2 py-1.5 text-right font-mono text-slate-700 border-r border-slate-200">{r.uniqueEmployees}</td>
                  <td className="px-2 py-1.5 text-right font-mono text-slate-700 border-r border-slate-200">{r.applicationsCount}</td>
                  <td className="px-2 py-1.5 text-right font-mono font-semibold text-emerald-700 border-r border-slate-200">{fmtDays(r.approvedDays)}</td>
                  <td className="px-2 py-1.5 text-right font-mono text-amber-700 border-r border-slate-200">{fmtDays(r.pendingDays)}</td>
                  <td className="px-2 py-1.5 text-right font-mono text-rose-700 border-r border-slate-200">{fmtDays(r.rejectedCancelledDays)}</td>
                  <td className="px-2 py-1.5 text-right font-mono text-slate-800 border-r border-slate-200">{fmtDays(r.avgDaysPerApplication)}</td>
                  <td className="px-2 py-1.5 text-right font-mono text-slate-800">{r.sharePercent.toFixed(1)}%</td>
                </tr>
              ))
            )}
          </tbody>
          {data && data.rows.length > 0 && (
            <tfoot>
              <tr className="bg-slate-100 font-bold text-slate-900 border-t-2 border-slate-800">
                <td colSpan={5} className="px-3 py-2 text-right uppercase tracking-wide text-[10px] border-r border-slate-300">Total</td>
                <td className="px-2 py-2 text-right font-mono border-r border-slate-300">{data.totals.totalApplications}</td>
                <td className="px-2 py-2 text-right font-mono border-r border-slate-300">{fmtDays(data.totals.totalApprovedDays)}</td>
                <td className="px-2 py-2 text-right font-mono border-r border-slate-300">{fmtDays(data.totals.totalPendingDays)}</td>
                <td className="px-2 py-2 text-right font-mono border-r border-slate-300">{fmtDays(data.totals.totalRejectedCancelledDays)}</td>
                <td className="px-2 py-2 text-right font-mono border-r border-slate-300">—</td>
                <td className="px-2 py-2 text-right font-mono">100.0%</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </CrystalLeaveReportShell>
  );
};

// ==========================================
// 5. LEAVE BALANCE REPORT (HR-LBR-01)
// ==========================================
interface LeaveBalancePayload {
  meta: { formCode: string; title: string; leaveYearLabel: string; companyName: string; generatedAt: string };
  companies: LeaveFilterOptionCompany[];
  departments: LeaveFilterOptionDepartment[];
  leaveTypes: LeaveFilterOptionType[];
  leaveYears: LeaveFilterOptionYear[];
  rows: LeaveBalanceRow[];
  totals: LeaveBalanceTotals;
}

export interface CrystalLeaveBalanceViewProps {
  initialCompanyId?: string;
  initialDepartmentId?: string;
  initialLeaveTypeId?: string;
  initialLeaveYearId?: string;
  initialEmploymentStatus?: string;
  initialOnlyWithActivity?: boolean;
  initialSearch?: string;
  initialShowKpi?: boolean;
  initialShowSignatures?: boolean;
  onBack?: () => void;
}

export const CrystalLeaveBalanceView: React.FC<CrystalLeaveBalanceViewProps> = ({
  initialCompanyId = '',
  initialDepartmentId = '',
  initialLeaveTypeId = '',
  initialLeaveYearId = '',
  initialEmploymentStatus = 'ACTIVE_ONLY',
  initialOnlyWithActivity = false,
  initialSearch = '',
  initialShowKpi = true,
  initialShowSignatures = true,
  onBack,
}) => {
  const { authFetch, currentUser } = useAuth();
  const [companyId, setCompanyId] = useState(initialCompanyId);
  const [departmentId, setDepartmentId] = useState(initialDepartmentId === 'ALL' ? '' : initialDepartmentId);
  const [leaveTypeId, setLeaveTypeId] = useState(initialLeaveTypeId === 'ALL' ? '' : initialLeaveTypeId);
  const [leaveYearId, setLeaveYearId] = useState(initialLeaveYearId);
  const [employmentStatus, setEmploymentStatus] = useState(initialEmploymentStatus || 'ACTIVE_ONLY');
  const [onlyWithActivity, setOnlyWithActivity] = useState(initialOnlyWithActivity);
  const [search, setSearch] = useState(initialSearch);
  const [data, setData] = useState<LeaveBalancePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (companyId) qs.set('companyId', companyId);
      if (departmentId) qs.set('departmentId', departmentId);
      if (leaveTypeId) qs.set('leaveTypeId', leaveTypeId);
      if (leaveYearId) qs.set('leaveYearId', leaveYearId);
      if (employmentStatus) qs.set('employmentStatus', employmentStatus);
      if (onlyWithActivity) qs.set('onlyWithActivity', 'true');
      if (search.trim()) qs.set('search', search.trim());

      const res = await authFetch(`/api/leave/reports/balance?${qs.toString()}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to load Leave Balance Report');
      }
      setData(await res.json());
    } catch (err: any) {
      setError(err?.message || 'Unable to load Leave Balance Report');
    } finally {
      setLoading(false);
    }
  }, [authFetch, companyId, departmentId, leaveTypeId, leaveYearId, employmentStatus, onlyWithActivity, search]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleExportExcel = () => {
    if (!data) return;
    downloadExcelSheet(
      `Leave_Balance_Report_${data.meta.leaveYearLabel}.xlsx`,
      data.meta.companyName,
      `Leave Balance Report | Year: ${data.meta.leaveYearLabel}`,
      ['Sr #', 'Emp ID', 'Employee Name', 'Department', 'Leave Year', 'Type', 'Opening', 'C/F', 'Accrued', 'Adj.', 'Total Quota', 'Consumed', 'Pending', 'Encashed', 'Expired', 'Closing Bal.', 'Avail. Net', 'Used %'],
      data.rows.map((r) => [
        r.srNo, r.employeeCode, r.employeeName, r.departmentName, r.leaveYearCode, r.leaveTypeCode,
        r.openingBalance, r.carriedForward, r.accrued, r.adjustment, r.totalQuota,
        r.consumed, r.pendingApproval, r.encashed, r.expired, r.closingBalance,
        r.availableAfterPending, r.percentageUsed,
      ]),
      ['', 'TOTAL', `${data.totals.totalEmployees} Employees`, '', '', '', data.totals.openingBalance, data.totals.carriedForward, data.totals.accrued, data.totals.adjustment, data.totals.totalQuota, data.totals.consumed, data.totals.pendingApproval, data.totals.encashed, data.totals.expired, data.totals.closingBalance, data.totals.availableAfterPending, data.totals.utilizationPercent]
    );
  };

  const handleExportPdf = async () => {
    if (!data) return;
    const empCount = data.totals.totalEmployees;
    await exportCrystalLeaveReportToPDF({
      formCode: 'HR-LBR-01',
      title: 'Leave Balance Report',
      subtitle: 'Employee Leave Entitlements, Usage & Closing Balances',
      companyName: data.meta.companyName,
      periodLabel: `Leave Year: ${data.meta.leaveYearLabel}`,
      generatedAt: data.meta.generatedAt,
      generatedBy: currentUser?.fullName || 'HR Officer',
      filtersText: search.trim() ? `Search: ${search.trim()}` : '',
      showKpi: initialShowKpi,
      showSignatures: initialShowSignatures,
      orientation: 'landscape',
      filename: buildReportPdfFilename('Leave_Balance_Report', data.meta.leaveYearLabel),
      kpis: [
        { label: 'Employees', value: empCount, tone: 'slate' },
        { label: 'Total Quota', value: fmtDays(data.totals.totalQuota), tone: 'indigo' },
        { label: 'Consumed', value: fmtDays(data.totals.consumed), tone: 'rose' },
        { label: 'Pending', value: fmtDays(data.totals.pendingApproval), tone: 'amber' },
        { label: 'Encashed', value: fmtDays(data.totals.encashed), tone: 'blue' },
        { label: 'Closing Bal.', value: fmtDays(data.totals.closingBalance), tone: 'emerald' },
        { label: 'Utilization', value: `${data.totals.utilizationPercent.toFixed(1)}%`, tone: 'slate' },
      ],
      columns: [
        { header: 'Sr', dataKey: 'srNo', align: 'center', width: 24 },
        { header: 'Emp ID', dataKey: 'employeeCode', width: 46, bold: true },
        { header: 'Employee Name', dataKey: 'employeeName', width: 92, bold: true },
        { header: 'Department', dataKey: 'departmentName', width: 76 },
        { header: 'Type', dataKey: 'leaveTypeCode', align: 'center', width: 32, bold: true },
        { header: 'Open', dataKey: 'openingBalance', align: 'right', width: 34 },
        { header: 'C/F', dataKey: 'carriedForward', align: 'right', width: 30 },
        { header: 'Accr.', dataKey: 'accrued', align: 'right', width: 34 },
        { header: 'Adj.', dataKey: 'adjustment', align: 'right', width: 30 },
        { header: 'Quota', dataKey: 'totalQuota', align: 'right', width: 38, bold: true },
        { header: 'Used', dataKey: 'consumed', align: 'right', width: 34 },
        { header: 'Pend.', dataKey: 'pendingApproval', align: 'right', width: 34 },
        { header: 'Enc.', dataKey: 'encashed', align: 'right', width: 32 },
        { header: 'Exp.', dataKey: 'expired', align: 'right', width: 30 },
        { header: 'Closing', dataKey: 'closingBalance', align: 'right', width: 42, bold: true },
        { header: 'Avail.', dataKey: 'availableAfterPending', align: 'right', width: 40, bold: true },
        { header: 'Used %', dataKey: 'percentageUsed', align: 'right', width: 40 },
      ],
      rows: data.rows.map((r) => ({
        ...r,
        openingBalance: fmtDays(r.openingBalance),
        carriedForward: fmtDays(r.carriedForward),
        accrued: fmtDays(r.accrued),
        adjustment: fmtDays(r.adjustment),
        totalQuota: fmtDays(r.totalQuota),
        consumed: fmtDays(r.consumed),
        pendingApproval: fmtDays(r.pendingApproval),
        encashed: fmtDays(r.encashed),
        expired: fmtDays(r.expired),
        closingBalance: fmtDays(r.closingBalance),
        availableAfterPending: fmtDays(r.availableAfterPending),
        percentageUsed: `${r.percentageUsed}%`,
      })),
      footerRow: [
        { content: `TOTAL (${empCount} ${empCount === 1 ? 'Employee' : 'Employees'} / ${data.totals.totalRecords} Rows)`, colSpan: 5, align: 'right' },
        { content: fmtDays(data.totals.openingBalance), align: 'right' },
        { content: fmtDays(data.totals.carriedForward), align: 'right' },
        { content: fmtDays(data.totals.accrued), align: 'right' },
        { content: fmtDays(data.totals.adjustment), align: 'right' },
        { content: fmtDays(data.totals.totalQuota), align: 'right' },
        { content: fmtDays(data.totals.consumed), align: 'right' },
        { content: fmtDays(data.totals.pendingApproval), align: 'right' },
        { content: fmtDays(data.totals.encashed), align: 'right' },
        { content: fmtDays(data.totals.expired), align: 'right' },
        { content: fmtDays(data.totals.closingBalance), align: 'right' },
        { content: fmtDays(data.totals.availableAfterPending), align: 'right' },
        { content: `${data.totals.utilizationPercent.toFixed(1)}%`, align: 'right' },
      ],
    });
  };

  return (
    <CrystalLeaveReportShell
      sheetId="crystal-leave-balance-sheet"
      formCode="HR-LBR-01"
      title="Leave Balance Report"
      subtitle="Employee Leave Entitlements, Usage & Closing Balances"
      companyName={data?.meta?.companyName || 'Consolidated Operating Entities'}
      periodLabel={`Leave Year: ${data?.meta?.leaveYearLabel || 'Current'}`}
      generatedAt={data?.meta?.generatedAt}
      generatedBy={currentUser?.fullName || 'HR Officer'}
      icon={<CalendarCheck className="w-4 h-4 text-slate-700" />}
      pdfTitle="Leave_Balance_Report"
      pdfFilenameSuffix={data?.meta?.leaveYearLabel || 'Current'}
      orientation="landscape"
      loading={loading}
      hasData={Boolean(data)}
      error={error}
      onRefresh={fetchData}
      onExportExcel={handleExportExcel}
      onExportPdf={handleExportPdf}
      onBack={onBack}
      showKpi={initialShowKpi}
      showSignatures={initialShowSignatures}
      kpis={
        data
          ? [
              { label: 'Employees', value: data.totals.totalEmployees, tone: 'slate' },
              { label: 'Total Quota', value: fmtDays(data.totals.totalQuota), tone: 'indigo' },
              { label: 'Consumed', value: fmtDays(data.totals.consumed), tone: 'rose' },
              { label: 'Pending', value: fmtDays(data.totals.pendingApproval), tone: 'amber' },
              { label: 'Encashed', value: fmtDays(data.totals.encashed), tone: 'blue' },
              { label: 'Closing Bal.', value: fmtDays(data.totals.closingBalance), tone: 'emerald' },
              { label: 'Utilization', value: `${data.totals.utilizationPercent.toFixed(1)}%`, tone: 'slate' },
            ]
          : []
      }
      filters={
        <>
          <select value={companyId} onChange={(e) => setCompanyId(e.target.value)} aria-label="Company" className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800">
            <option value="">All Companies</option>
            {(data?.companies || []).map((c) => <option key={c.id} value={c.id}>{c.companyName}</option>)}
          </select>
          <select value={leaveYearId} onChange={(e) => setLeaveYearId(e.target.value)} aria-label="Leave Year" className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800">
            <option value="">Current Leave Year</option>
            {(data?.leaveYears || []).map((y) => <option key={y.id} value={y.id}>{y.yearCode} — {y.yearName}</option>)}
          </select>
          <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} aria-label="Department" className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800">
            <option value="">All Departments</option>
            {(data?.departments || []).map((d) => <option key={d.id} value={d.id}>{d.departmentName}</option>)}
          </select>
          <select value={leaveTypeId} onChange={(e) => setLeaveTypeId(e.target.value)} aria-label="Leave Type" className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800">
            <option value="">All Leave Types</option>
            {(data?.leaveTypes || []).map((lt) => <option key={lt.id} value={lt.id}>{lt.leaveCode} — {lt.leaveName}</option>)}
          </select>
          <select value={employmentStatus} onChange={(e) => setEmploymentStatus(e.target.value)} aria-label="Employee Scope" className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800">
            <option value="ACTIVE_ONLY">Active Employees</option>
            <option value="ALL">All Employees</option>
          </select>
          <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
            <input type="checkbox" checked={onlyWithActivity} onChange={(e) => setOnlyWithActivity(e.target.checked)} className="rounded border-slate-300" />
            Hide zero rows
          </label>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Emp ID / Name..."
              className="border border-slate-300 rounded-md pl-7 pr-2 py-1 bg-white text-slate-800 w-44"
            />
          </div>
        </>
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full text-[10.5px] border-collapse">
          <thead>
            <tr className="bg-slate-900 text-white uppercase tracking-wide text-[9px]">
              <th className="px-1.5 py-2 text-center border-r border-slate-700 w-8">Sr</th>
              <th className="px-2 py-2 text-left border-r border-slate-700">Emp ID</th>
              <th className="px-2 py-2 text-left border-r border-slate-700">Employee Name</th>
              <th className="px-2 py-2 text-left border-r border-slate-700">Department</th>
              <th className="px-1.5 py-2 text-center border-r border-slate-700">Type</th>
              <th className="px-1.5 py-2 text-right border-r border-slate-700">Open</th>
              <th className="px-1.5 py-2 text-right border-r border-slate-700">C/F</th>
              <th className="px-1.5 py-2 text-right border-r border-slate-700">Accr.</th>
              <th className="px-1.5 py-2 text-right border-r border-slate-700">Adj.</th>
              <th className="px-1.5 py-2 text-right border-r border-slate-700">Quota</th>
              <th className="px-1.5 py-2 text-right border-r border-slate-700">Used</th>
              <th className="px-1.5 py-2 text-right border-r border-slate-700">Pend.</th>
              <th className="px-1.5 py-2 text-right border-r border-slate-700">Enc.</th>
              <th className="px-1.5 py-2 text-right border-r border-slate-700">Exp.</th>
              <th className="px-2 py-2 text-right border-r border-slate-700">Closing</th>
              <th className="px-2 py-2 text-right border-r border-slate-700">Avail.</th>
              <th className="px-1.5 py-2 text-right">Used %</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {!data || data.rows.length === 0 ? (
              <tr>
                <td colSpan={17} className="px-4 py-10 text-center text-slate-500 text-xs">
                  No leave balance records found matching the selected filters.
                </td>
              </tr>
            ) : (
              data.rows.map((r) => (
                <tr key={`${r.employeeCode}-${r.leaveTypeCode}-${r.leaveYearCode}-${r.srNo}`} className="hover:bg-slate-50">
                  <td className="px-1.5 py-1.5 text-center font-mono text-slate-500 border-r border-slate-200">{r.srNo}</td>
                  <td className="px-2 py-1.5 font-mono font-semibold text-slate-900 border-r border-slate-200 whitespace-nowrap">{r.employeeCode}</td>
                  <td className="px-2 py-1.5 font-medium text-slate-900 border-r border-slate-200">{r.employeeName}</td>
                  <td className="px-2 py-1.5 text-slate-600 border-r border-slate-200">{r.departmentName}</td>
                  <td className="px-1.5 py-1.5 text-center font-mono font-bold text-slate-800 border-r border-slate-200">{r.leaveTypeCode}</td>
                  <td className="px-1.5 py-1.5 text-right font-mono text-slate-700 border-r border-slate-200">{fmtDays(r.openingBalance)}</td>
                  <td className="px-1.5 py-1.5 text-right font-mono text-slate-700 border-r border-slate-200">{fmtDays(r.carriedForward)}</td>
                  <td className="px-1.5 py-1.5 text-right font-mono text-slate-700 border-r border-slate-200">{fmtDays(r.accrued)}</td>
                  <td className="px-1.5 py-1.5 text-right font-mono text-slate-700 border-r border-slate-200">{fmtDays(r.adjustment)}</td>
                  <td className="px-1.5 py-1.5 text-right font-mono font-semibold text-indigo-700 border-r border-slate-200">{fmtDays(r.totalQuota)}</td>
                  <td className="px-1.5 py-1.5 text-right font-mono text-rose-700 border-r border-slate-200">{fmtDays(r.consumed)}</td>
                  <td className="px-1.5 py-1.5 text-right font-mono text-amber-700 border-r border-slate-200">{fmtDays(r.pendingApproval)}</td>
                  <td className="px-1.5 py-1.5 text-right font-mono text-blue-700 border-r border-slate-200">{fmtDays(r.encashed)}</td>
                  <td className="px-1.5 py-1.5 text-right font-mono text-slate-500 border-r border-slate-200">{fmtDays(r.expired)}</td>
                  <td className="px-2 py-1.5 text-right font-mono font-bold text-emerald-700 border-r border-slate-200">{fmtDays(r.closingBalance)}</td>
                  <td className="px-2 py-1.5 text-right font-mono font-semibold text-slate-900 border-r border-slate-200">{fmtDays(r.availableAfterPending)}</td>
                  <td className="px-1.5 py-1.5 text-right font-mono text-slate-700">{r.percentageUsed}%</td>
                </tr>
              ))
            )}
          </tbody>
          {data && data.rows.length > 0 && (
            <tfoot>
              <tr className="bg-slate-100 font-bold text-slate-900 border-t-2 border-slate-800">
                <td colSpan={5} className="px-3 py-2 text-right uppercase tracking-wide text-[9.5px] border-r border-slate-300">
                  Total ({data.totals.totalEmployees} Employees / {data.totals.totalRecords} Rows)
                </td>
                <td className="px-1.5 py-2 text-right font-mono border-r border-slate-300">{fmtDays(data.totals.openingBalance)}</td>
                <td className="px-1.5 py-2 text-right font-mono border-r border-slate-300">{fmtDays(data.totals.carriedForward)}</td>
                <td className="px-1.5 py-2 text-right font-mono border-r border-slate-300">{fmtDays(data.totals.accrued)}</td>
                <td className="px-1.5 py-2 text-right font-mono border-r border-slate-300">{fmtDays(data.totals.adjustment)}</td>
                <td className="px-1.5 py-2 text-right font-mono border-r border-slate-300">{fmtDays(data.totals.totalQuota)}</td>
                <td className="px-1.5 py-2 text-right font-mono border-r border-slate-300">{fmtDays(data.totals.consumed)}</td>
                <td className="px-1.5 py-2 text-right font-mono border-r border-slate-300">{fmtDays(data.totals.pendingApproval)}</td>
                <td className="px-1.5 py-2 text-right font-mono border-r border-slate-300">{fmtDays(data.totals.encashed)}</td>
                <td className="px-1.5 py-2 text-right font-mono border-r border-slate-300">{fmtDays(data.totals.expired)}</td>
                <td className="px-2 py-2 text-right font-mono border-r border-slate-300">{fmtDays(data.totals.closingBalance)}</td>
                <td className="px-2 py-2 text-right font-mono border-r border-slate-300">{fmtDays(data.totals.availableAfterPending)}</td>
                <td className="px-1.5 py-2 text-right font-mono">{data.totals.utilizationPercent.toFixed(1)}%</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </CrystalLeaveReportShell>
  );
};
