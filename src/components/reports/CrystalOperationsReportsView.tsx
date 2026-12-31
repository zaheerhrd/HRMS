import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from '../../utils/excelAdapter.ts';
import {
  ArrowRightLeft,
  Calendar,
  CalendarCheck,
  CalendarDays,
  ClipboardCheck,
  Cpu,
  DollarSign,
  TrendingDown,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCompany } from '../../context/CompanyContext';
import {
  CrystalLeaveReportShell,
  LeaveFilterOptionCompany,
  LeaveFilterOptionDepartment,
  LeaveFilterOptionType,
  LeaveKpiCard,
} from './CrystalLeaveReportShell';
import {
  CrystalLeavePdfColumn,
  CrystalLeavePdfFooterCell,
  exportCrystalLeaveReportToPDF,
} from '../../utils/crystalLeavePdfExport';
import { formatDate, formatDateTime } from '../../utils/dateUtils';
import { formatStatusLabel } from '../../utils/uiLabels';

const fmtMoney = (n: number | string | undefined | null): string => {
  const num = Number(n || 0);
  return num.toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
};

const fmtNum = (n: number | string | undefined | null, digits = 0): string => {
  const num = Number(n || 0);
  return num.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
};

const todayIso = () => new Date().toISOString().slice(0, 10);
const currentMonthIso = () => new Date().toISOString().slice(0, 7);
const monthStartIso = () => `${currentMonthIso()}-01`;
const yearStartIso = () => `${new Date().getUTCFullYear()}-01-01`;

function saveExcel(
  sheetName: string,
  filename: string,
  rows: Record<string, any>[],
  colWidths?: number[]
) {
  const ws = XLSX.utils.json_to_sheet(rows.length > 0 ? rows : [{ Message: 'No records found' }]);
  if (colWidths && colWidths.length > 0) {
    ws['!cols'] = colWidths.map((wch) => ({ wch }));
  }
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

function getStatusBadgeClass(status: string): string {
  const s = String(status || '').toUpperCase();
  if (['SUCCESS', 'COMPLETED', 'APPROVED', 'ACTIVE', 'NORMAL', 'APPLIED'].some((k) => s.includes(k))) {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
  if (['PARTIAL', 'PENDING', 'SUBMITTED', 'EXTENDED', 'WARNING'].some((k) => s.includes(k))) {
    return 'bg-amber-50 text-amber-700 border-amber-200';
  }
  if (['FAILED', 'ERROR', 'REJECT', 'CRITICAL', 'UNASSIGNED'].some((k) => s.includes(k))) {
    return 'bg-rose-50 text-rose-700 border-rose-200';
  }
  return 'bg-slate-50 text-slate-700 border-slate-200';
}

const inputCls =
  'px-2 py-1 rounded border border-slate-300 bg-white text-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-slate-500';

// ===========================================================================
// 1. ATTENDANCE MACHINE SYNCHRONIZATION REPORT (HR-MSY-01)
// ===========================================================================

export interface CrystalMachineSyncReportViewProps {
  initialFromDate?: string;
  initialToDate?: string;
  initialCompanyId?: string;
  initialDeviceId?: string;
  initialStatus?: string;
  initialSearch?: string;
  initialShowKpi?: boolean;
  initialShowSignatures?: boolean;
  onBack?: () => void;
}

export const CrystalMachineSyncReportView: React.FC<CrystalMachineSyncReportViewProps> = ({
  initialFromDate,
  initialToDate,
  initialCompanyId,
  initialDeviceId = 'ALL',
  initialStatus = 'ALL',
  initialSearch = '',
  initialShowKpi = true,
  initialShowSignatures = true,
  onBack,
}) => {
  const { authFetch, dbUser } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [fromDate, setFromDate] = useState(initialFromDate || monthStartIso());
  const [toDate, setToDate] = useState(initialToDate || todayIso());
  const [companyId, setCompanyId] = useState(initialCompanyId ?? selectedCompanyId ?? '');
  const [deviceId, setDeviceId] = useState(initialDeviceId);
  const [status, setStatus] = useState(initialStatus);
  const [search, setSearch] = useState(initialSearch);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (fromDate) qs.set('fromDate', fromDate);
      if (toDate) qs.set('toDate', toDate);
      if (companyId) qs.set('companyId', companyId);
      if (deviceId && deviceId !== 'ALL') qs.set('deviceId', deviceId);
      if (status && status !== 'ALL') qs.set('status', status);
      if (search.trim()) qs.set('search', search.trim());
      const res = await authFetch(`/api/attendance/reports/machine-sync?${qs.toString()}`);
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Failed to load machine sync report.');
      setData(await res.json());
    } catch (e: any) {
      setError(e?.message || 'Unable to load report.');
    } finally {
      setLoading(false);
    }
  }, [authFetch, fromDate, toDate, companyId, deviceId, status, search]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const rows: any[] = data?.rows || [];
  const summary = data?.summary || {};
  const companies: LeaveFilterOptionCompany[] = data?.companies || [];
  const devices: any[] = data?.devices || [];
  const companyName = data?.meta?.companyName || 'All Operating Entities';
  const periodLabel = `${formatDate(fromDate)} to ${formatDate(toDate)}`;
  const generatedBy = dbUser?.fullName || dbUser?.email || 'HR Officer';

  const kpis: LeaveKpiCard[] = [
    { label: 'Total Devices', value: fmtNum(summary.totalDevices), tone: 'slate' },
    { label: 'Sync Runs', value: fmtNum(summary.totalSyncRuns), tone: 'blue' },
    { label: 'Successful', value: fmtNum(summary.successRuns), tone: 'emerald' },
    { label: 'Partial / Failed', value: `${fmtNum(summary.partialRuns)} / ${fmtNum(summary.failedRuns)}`, tone: 'rose' },
    { label: 'Punches Inserted', value: fmtNum(summary.totalInserted), tone: 'indigo' },
    { label: 'Duplicates / Unmatched', value: `${fmtNum(summary.totalDuplicates)} / ${fmtNum(summary.totalUnmatched)}`, tone: 'amber' },
  ];

  const handleExportExcel = () => {
    saveExcel(
      'Machine Sync Report',
      `Attendance_Machine_Sync_${fromDate}_to_${toDate}`,
      rows.map((r) => ({
        'Sr #': r.srNo,
        'Device Code': r.deviceCode,
        'Device Name': r.deviceName,
        'IP Address': r.deviceIp,
        Location: r.locationName,
        'Sync Type': r.syncType,
        'Start Time': r.startTime ? formatDateTime(r.startTime) : '—',
        'Duration (s)': r.durationSec,
        Fetched: r.recordsFetched,
        Inserted: r.recordsInserted,
        Duplicates: r.duplicatesSkipped,
        Unmatched: r.unmatchedCount,
        Status: r.status,
        'Error / Notes': r.errorMessage || '—',
      })),
      [6, 13, 22, 15, 16, 13, 20, 11, 9, 9, 10, 10, 12, 30]
    );
  };

  const handleExportPdf = async () => {
    const columns: CrystalLeavePdfColumn[] = [
      { header: '#', dataKey: 'srNo', width: 24, align: 'center' },
      { header: 'Code', dataKey: 'deviceCode', width: 52 },
      { header: 'Device Name', dataKey: 'deviceName', width: 96, bold: true },
      { header: 'IP / Location', dataKey: 'ipLoc', width: 88 },
      { header: 'Type', dataKey: 'syncType', width: 52, align: 'center' },
      { header: 'Sync Timestamp', dataKey: 'startLabel', width: 82, align: 'center' },
      { header: 'Dur(s)', dataKey: 'durationSec', width: 34, align: 'right' },
      { header: 'Fetch', dataKey: 'recordsFetched', width: 36, align: 'right' },
      { header: 'Insert', dataKey: 'recordsInserted', width: 36, align: 'right', bold: true },
      { header: 'Dup', dataKey: 'duplicatesSkipped', width: 32, align: 'right' },
      { header: 'Unm', dataKey: 'unmatchedCount', width: 32, align: 'right' },
      { header: 'Status', dataKey: 'status', width: 54, align: 'center', isStatus: true },
      { header: 'Remarks / Error', dataKey: 'errorMessage', width: 110 },
    ];
    const pdfRows = rows.map((r) => ({
      ...r,
      ipLoc: `${r.deviceIp}${r.locationName && r.locationName !== '—' ? ` • ${r.locationName}` : ''}`,
      startLabel: r.startTime ? formatDateTime(r.startTime) : '—',
      errorMessage: r.errorMessage || '—',
    }));
    const footerRow: CrystalLeavePdfFooterCell[] = [
      { content: `TOTAL (${rows.length} SYNC RUNS)`, colSpan: 7, align: 'left' },
      { content: fmtNum(summary.totalFetched), align: 'right' },
      { content: fmtNum(summary.totalInserted), align: 'right' },
      { content: fmtNum(summary.totalDuplicates), align: 'right' },
      { content: fmtNum(summary.totalUnmatched), align: 'right' },
      { content: '', colSpan: 2 },
    ];
    await exportCrystalLeaveReportToPDF({
      formCode: 'HR-MSY-01',
      title: 'Attendance Machine Synchronization Report',
      subtitle: 'Biometric Device Sync Execution & Audit Log',
      companyName,
      periodLabel,
      generatedAt: data?.meta?.generatedAt,
      generatedBy,
      filtersText: `Device: ${deviceId === 'ALL' ? 'All' : deviceId} | Status: ${status}`,
      kpis,
      showKpi: initialShowKpi,
      showSignatures: initialShowSignatures,
      columns,
      rows: pdfRows,
      footerRow,
      filename: `Attendance_Machine_Sync_${fromDate}_to_${toDate}.pdf`,
      orientation: 'landscape',
      preparedBySubtitle: 'Time & Attendance Administrator',
    });
  };

  return (
    <CrystalLeaveReportShell
      sheetId="crystal-machine-sync-print-sheet"
      formCode="HR-MSY-01"
      title="Attendance Machine Synchronization Report"
      subtitle="Biometric Device Sync Execution & Punch Ingestion Audit Log"
      companyName={companyName}
      periodLabel={periodLabel}
      generatedAt={data?.meta?.generatedAt}
      generatedBy={generatedBy}
      icon={<Cpu className="w-4 h-4 text-slate-700" />}
      pdfTitle="Attendance Machine Synchronization Report"
      pdfFilenameSuffix={`Machine_Sync_${fromDate}_to_${toDate}`}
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
      preparedBySubtitle="Time & Attendance Administrator"
      kpis={kpis}
      filters={
        <>
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className={inputCls} />
          <span className="text-slate-400">to</span>
          <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className={inputCls} />
          <select value={companyId} onChange={(e) => setCompanyId(e.target.value)} className={inputCls}>
            <option value="">All Companies</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>{c.companyName}</option>
            ))}
          </select>
          <select value={deviceId} onChange={(e) => setDeviceId(e.target.value)} className={inputCls}>
            <option value="ALL">All Biometric Devices</option>
            {devices.map((d) => (
              <option key={d.id} value={d.id}>{d.deviceName} ({d.deviceCode})</option>
            ))}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls}>
            <option value="ALL">All Statuses</option>
            <option value="SUCCESS">Success</option>
            <option value="PARTIAL">Partial</option>
            <option value="FAILED">Failed</option>
          </select>
          <input
            type="text"
            placeholder="Search device, IP, error..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`${inputCls} min-w-[180px]`}
          />
        </>
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-[11px]">
          <thead>
            <tr className="bg-slate-900 text-white uppercase tracking-wide text-[9.5px]">
              <th className="py-2 px-2 text-center border-r border-slate-700">#</th>
              <th className="py-2 px-2.5 border-r border-slate-700">Device</th>
              <th className="py-2 px-2 border-r border-slate-700">IP / Location</th>
              <th className="py-2 px-2 text-center border-r border-slate-700">Type</th>
              <th className="py-2 px-2 text-center border-r border-slate-700">Sync Time</th>
              <th className="py-2 px-2 text-right border-r border-slate-700">Dur(s)</th>
              <th className="py-2 px-2 text-right border-r border-slate-700">Fetched</th>
              <th className="py-2 px-2 text-right border-r border-slate-700">Inserted</th>
              <th className="py-2 px-2 text-right border-r border-slate-700">Duplicates</th>
              <th className="py-2 px-2 text-right border-r border-slate-700">Unmatched</th>
              <th className="py-2 px-2 text-center border-r border-slate-700">Status</th>
              <th className="py-2 px-2.5">Remarks / Error</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={12} className="py-10 text-center text-slate-500">
                  No synchronization logs recorded for the selected date range and filters.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id || r.srNo} className="odd:bg-white even:bg-slate-50/70">
                  <td className="py-1.5 px-2 text-center font-mono text-slate-500 border-r border-slate-200">{r.srNo}</td>
                  <td className="py-1.5 px-2.5 border-r border-slate-200">
                    <div className="font-semibold text-slate-900">{r.deviceName}</div>
                    <div className="text-[9.5px] font-mono text-slate-500">{r.deviceCode}</div>
                  </td>
                  <td className="py-1.5 px-2 border-r border-slate-200">
                    <div className="font-mono text-slate-800">{r.deviceIp}</div>
                    <div className="text-[9.5px] text-slate-500">{r.locationName}</div>
                  </td>
                  <td className="py-1.5 px-2 text-center border-r border-slate-200 font-medium">{r.syncType}</td>
                  <td className="py-1.5 px-2 text-center font-mono border-r border-slate-200 whitespace-nowrap">
                    {r.startTime ? formatDateTime(r.startTime) : '—'}
                  </td>
                  <td className="py-1.5 px-2 text-right font-mono border-r border-slate-200">{r.durationSec}</td>
                  <td className="py-1.5 px-2 text-right font-mono border-r border-slate-200">{fmtNum(r.recordsFetched)}</td>
                  <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900 border-r border-slate-200">{fmtNum(r.recordsInserted)}</td>
                  <td className="py-1.5 px-2 text-right font-mono text-slate-600 border-r border-slate-200">{fmtNum(r.duplicatesSkipped)}</td>
                  <td className="py-1.5 px-2 text-right font-mono text-amber-700 border-r border-slate-200">{fmtNum(r.unmatchedCount)}</td>
                  <td className="py-1.5 px-2 text-center border-r border-slate-200">
                    <span className={`inline-block px-1.5 py-0.5 rounded border text-[9.5px] font-bold ${getStatusBadgeClass(r.status)}`}>
                      {formatStatusLabel(r.status)}
                    </span>
                  </td>
                  <td className="py-1.5 px-2.5 text-slate-600 max-w-[240px] break-words">{r.errorMessage || '—'}</td>
                </tr>
              ))
            )}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr className="bg-slate-100 border-t-2 border-slate-900 font-bold text-slate-900">
                <td colSpan={6} className="py-2 px-2.5 border-r border-slate-300">
                  TOTAL ({rows.length} SYNC RUNS)
                </td>
                <td className="py-2 px-2 text-right font-mono border-r border-slate-300">{fmtNum(summary.totalFetched)}</td>
                <td className="py-2 px-2 text-right font-mono border-r border-slate-300">{fmtNum(summary.totalInserted)}</td>
                <td className="py-2 px-2 text-right font-mono border-r border-slate-300">{fmtNum(summary.totalDuplicates)}</td>
                <td className="py-2 px-2 text-right font-mono border-r border-slate-300">{fmtNum(summary.totalUnmatched)}</td>
                <td colSpan={2} className="py-2 px-2.5 text-[10px] text-slate-600 font-normal">
                  Active Devices: {fmtNum(summary.activeDevices)} / {fmtNum(summary.totalDevices)}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </CrystalLeaveReportShell>
  );
};

// ===========================================================================
// 2. SHIFT CHANGE HISTORY REPORT (HR-SCH-01)
// ===========================================================================

export interface CrystalShiftChangeHistoryViewProps {
  initialFromDate?: string;
  initialToDate?: string;
  initialCompanyId?: string;
  initialDepartmentId?: string;
  initialSearch?: string;
  initialShowKpi?: boolean;
  initialShowSignatures?: boolean;
  onBack?: () => void;
}

export const CrystalShiftChangeHistoryView: React.FC<CrystalShiftChangeHistoryViewProps> = ({
  initialFromDate,
  initialToDate,
  initialCompanyId,
  initialDepartmentId = 'ALL',
  initialSearch = '',
  initialShowKpi = true,
  initialShowSignatures = true,
  onBack,
}) => {
  const { authFetch, dbUser } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [fromDate, setFromDate] = useState(initialFromDate || monthStartIso());
  const [toDate, setToDate] = useState(initialToDate || todayIso());
  const [companyId, setCompanyId] = useState(initialCompanyId ?? selectedCompanyId ?? '');
  const [departmentId, setDepartmentId] = useState(initialDepartmentId);
  const [search, setSearch] = useState(initialSearch);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (fromDate) qs.set('fromDate', fromDate);
      if (toDate) qs.set('toDate', toDate);
      if (companyId) qs.set('companyId', companyId);
      if (departmentId && departmentId !== 'ALL') qs.set('departmentId', departmentId);
      if (search.trim()) qs.set('search', search.trim());
      const res = await authFetch(`/api/attendance/reports/shift-change-history?${qs.toString()}`);
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Failed to load shift change history.');
      setData(await res.json());
    } catch (e: any) {
      setError(e?.message || 'Unable to load report.');
    } finally {
      setLoading(false);
    }
  }, [authFetch, fromDate, toDate, companyId, departmentId, search]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const rows: any[] = data?.rows || [];
  const summary = data?.summary || {};
  const companies: LeaveFilterOptionCompany[] = data?.companies || [];
  const departments: LeaveFilterOptionDepartment[] = data?.departments || [];
  const companyName = data?.meta?.companyName || 'All Operating Entities';
  const periodLabel = `${formatDate(fromDate)} to ${formatDate(toDate)}`;
  const generatedBy = dbUser?.fullName || dbUser?.email || 'HR Officer';

  const kpis: LeaveKpiCard[] = [
    { label: 'Total Shift Changes', value: fmtNum(summary.totalChanges), tone: 'slate' },
    { label: 'Employees Affected', value: fmtNum(summary.uniqueEmployees), tone: 'blue' },
    { label: 'Roster Assignments', value: fmtNum(summary.rosterChanges), tone: 'indigo' },
    { label: 'Log-Observed Changes', value: fmtNum(summary.attendanceObservedChanges), tone: 'amber' },
  ];

  const handleExportExcel = () => {
    saveExcel(
      'Shift Change History',
      `Shift_Change_History_${fromDate}_to_${toDate}`,
      rows.map((r) => ({
        'Sr #': r.srNo,
        'Emp Code': r.employeeCode,
        'Employee Name': r.employeeName,
        Department: r.departmentName,
        'Effective Date': formatDate(r.changeDate),
        'End Date': r.endDate ? formatDate(r.endDate) : '—',
        'Previous Shift': r.previousShift,
        'New Shift': r.newShift,
        Timing: r.newShiftTiming,
        Source: r.source,
        Status: r.status,
        Remarks: r.remarks,
      })),
      [6, 12, 24, 20, 14, 14, 20, 20, 16, 16, 12, 26]
    );
  };

  const handleExportPdf = async () => {
    const columns: CrystalLeavePdfColumn[] = [
      { header: '#', dataKey: 'srNo', width: 24, align: 'center' },
      { header: 'Emp Code', dataKey: 'employeeCode', width: 58 },
      { header: 'Employee Name', dataKey: 'employeeName', width: 108, bold: true },
      { header: 'Department', dataKey: 'departmentName', width: 92 },
      { header: 'Effective', dataKey: 'changeDateFmt', width: 58, align: 'center' },
      { header: 'Previous Shift', dataKey: 'previousShift', width: 88 },
      { header: 'New Shift', dataKey: 'newShift', width: 88, bold: true },
      { header: 'Timing', dataKey: 'newShiftTiming', width: 70, align: 'center' },
      { header: 'Source', dataKey: 'source', width: 72, align: 'center' },
      { header: 'Status', dataKey: 'status', width: 54, align: 'center', isStatus: true },
      { header: 'Remarks', dataKey: 'remarks', width: 78 },
    ];
    await exportCrystalLeaveReportToPDF({
      formCode: 'HR-SCH-01',
      title: 'Shift Change History',
      subtitle: 'Chronological Audit of Employee Shift Transitions & Roster Updates',
      companyName,
      periodLabel,
      generatedAt: data?.meta?.generatedAt,
      generatedBy,
      kpis,
      showKpi: initialShowKpi,
      showSignatures: initialShowSignatures,
      columns,
      rows: rows.map((r) => ({ ...r, changeDateFmt: formatDate(r.changeDate) })),
      footerRow: [
        { content: `TOTAL RECORDED TRANSITIONS: ${rows.length}`, colSpan: 7, align: 'left' },
        { content: `Employees: ${fmtNum(summary.uniqueEmployees)}`, colSpan: 4, align: 'right' },
      ],
      filename: `Shift_Change_History_${fromDate}_to_${toDate}.pdf`,
      orientation: 'landscape',
      preparedBySubtitle: 'Time & Attendance Administrator',
    });
  };

  return (
    <CrystalLeaveReportShell
      sheetId="crystal-shift-change-print-sheet"
      formCode="HR-SCH-01"
      title="Shift Change History"
      subtitle="Chronological Audit of Employee Shift Transitions & Roster Updates"
      companyName={companyName}
      periodLabel={periodLabel}
      generatedAt={data?.meta?.generatedAt}
      generatedBy={generatedBy}
      icon={<ArrowRightLeft className="w-4 h-4 text-slate-700" />}
      pdfTitle="Shift Change History"
      pdfFilenameSuffix={`Shift_Change_History_${fromDate}_to_${toDate}`}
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
      preparedBySubtitle="Time & Attendance Administrator"
      kpis={kpis}
      filters={
        <>
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className={inputCls} />
          <span className="text-slate-400">to</span>
          <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className={inputCls} />
          <select value={companyId} onChange={(e) => setCompanyId(e.target.value)} className={inputCls}>
            <option value="">All Companies</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>{c.companyName}</option>
            ))}
          </select>
          <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} className={inputCls}>
            <option value="ALL">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.departmentName}</option>
            ))}
          </select>
          <input
            type="text"
            placeholder="Search employee, shift, dept..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`${inputCls} min-w-[180px]`}
          />
        </>
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-[11px]">
          <thead>
            <tr className="bg-slate-900 text-white uppercase tracking-wide text-[9.5px]">
              <th className="py-2 px-2 text-center border-r border-slate-700">#</th>
              <th className="py-2 px-2.5 border-r border-slate-700">Employee</th>
              <th className="py-2 px-2 border-r border-slate-700">Department</th>
              <th className="py-2 px-2 text-center border-r border-slate-700">Effective Date</th>
              <th className="py-2 px-2 border-r border-slate-700">Previous Shift</th>
              <th className="py-2 px-2 border-r border-slate-700">New Shift</th>
              <th className="py-2 px-2 text-center border-r border-slate-700">Timing</th>
              <th className="py-2 px-2 text-center border-r border-slate-700">Source</th>
              <th className="py-2 px-2 text-center border-r border-slate-700">Status</th>
              <th className="py-2 px-2.5">Remarks</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-10 text-center text-slate-500">
                  No shift transitions detected during this period.
                </td>
              </tr>
            ) : (
              rows.map((r, i) => (
                <tr key={`${r.employeeId}-${r.changeDate}-${i}`} className="odd:bg-white even:bg-slate-50/70">
                  <td className="py-1.5 px-2 text-center font-mono text-slate-500 border-r border-slate-200">{r.srNo}</td>
                  <td className="py-1.5 px-2.5 border-r border-slate-200">
                    <div className="font-semibold text-slate-900">{r.employeeName}</div>
                    <div className="text-[9.5px] font-mono text-slate-500">{r.employeeCode}</div>
                  </td>
                  <td className="py-1.5 px-2 border-r border-slate-200 text-slate-700">{r.departmentName}</td>
                  <td className="py-1.5 px-2 text-center font-mono border-r border-slate-200 whitespace-nowrap">
                    {formatDate(r.changeDate)}
                  </td>
                  <td className="py-1.5 px-2 border-r border-slate-200 text-slate-600">{r.previousShift}</td>
                  <td className="py-1.5 px-2 border-r border-slate-200 font-semibold text-slate-900">{r.newShift}</td>
                  <td className="py-1.5 px-2 text-center font-mono border-r border-slate-200 whitespace-nowrap">{r.newShiftTiming}</td>
                  <td className="py-1.5 px-2 text-center border-r border-slate-200">{formatStatusLabel(r.source)}</td>
                  <td className="py-1.5 px-2 text-center border-r border-slate-200">
                    <span className={`inline-block px-1.5 py-0.5 rounded border text-[9.5px] font-bold ${getStatusBadgeClass(r.status)}`}>
                      {formatStatusLabel(r.status)}
                    </span>
                  </td>
                  <td className="py-1.5 px-2.5 text-slate-600">{r.remarks}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </CrystalLeaveReportShell>
  );
};

// ===========================================================================
// 3. SHIFT ASSIGNMENT REGISTER (HR-SAR-01)
// ===========================================================================

export interface CrystalShiftAssignmentRegisterViewProps {
  initialCompanyId?: string;
  initialDepartmentId?: string;
  initialShiftId?: string;
  initialEmploymentStatus?: string;
  initialSearch?: string;
  initialShowKpi?: boolean;
  initialShowSignatures?: boolean;
  onBack?: () => void;
}

export const CrystalShiftAssignmentRegisterView: React.FC<CrystalShiftAssignmentRegisterViewProps> = ({
  initialCompanyId,
  initialDepartmentId = 'ALL',
  initialShiftId = 'ALL',
  initialEmploymentStatus = 'ACTIVE_ONLY',
  initialSearch = '',
  initialShowKpi = true,
  initialShowSignatures = true,
  onBack,
}) => {
  const { authFetch, dbUser } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [companyId, setCompanyId] = useState(initialCompanyId ?? selectedCompanyId ?? '');
  const [departmentId, setDepartmentId] = useState(initialDepartmentId);
  const [shiftId, setShiftId] = useState(initialShiftId);
  const [employmentStatus, setEmploymentStatus] = useState(initialEmploymentStatus);
  const [search, setSearch] = useState(initialSearch);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (companyId) qs.set('companyId', companyId);
      if (departmentId && departmentId !== 'ALL') qs.set('departmentId', departmentId);
      if (shiftId && shiftId !== 'ALL') qs.set('shiftId', shiftId);
      if (employmentStatus) qs.set('employmentStatus', employmentStatus);
      if (search.trim()) qs.set('search', search.trim());
      const res = await authFetch(`/api/attendance/reports/shift-assignment-register?${qs.toString()}`);
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Failed to load shift assignment register.');
      setData(await res.json());
    } catch (e: any) {
      setError(e?.message || 'Unable to load report.');
    } finally {
      setLoading(false);
    }
  }, [authFetch, companyId, departmentId, shiftId, employmentStatus, search]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const rows: any[] = data?.rows || [];
  const summary = data?.summary || {};
  const companies: LeaveFilterOptionCompany[] = data?.companies || [];
  const departments: LeaveFilterOptionDepartment[] = data?.departments || [];
  const shifts: any[] = data?.shifts || [];
  const companyName = data?.meta?.companyName || 'All Operating Entities';
  const generatedBy = dbUser?.fullName || dbUser?.email || 'HR Officer';

  const kpis: LeaveKpiCard[] = [
    { label: 'Total Employees', value: fmtNum(summary.totalEmployees), tone: 'slate' },
    { label: 'Assigned Shifts', value: fmtNum(summary.assignedCount), tone: 'emerald' },
    { label: 'Unassigned', value: fmtNum(summary.unassignedCount), tone: 'rose' },
    { label: 'Overnight Staff', value: fmtNum(summary.overnightCount), tone: 'indigo' },
    { label: 'Unique Shifts', value: fmtNum(summary.uniqueShifts), tone: 'blue' },
  ];

  const handleExportExcel = () => {
    saveExcel(
      'Shift Assignment Register',
      `Shift_Assignment_Register_${todayIso()}`,
      rows.map((r) => ({
        'Sr #': r.srNo,
        'Emp Code': r.employeeCode,
        'Employee Name': r.employeeName,
        Department: r.departmentName,
        Designation: r.designationName,
        Location: r.locationName,
        'Shift Code': r.shiftCode,
        'Shift Name': r.shiftName,
        Timing: r.timing,
        'Working Hrs': r.workingHours,
        'Grace (m)': r.graceMinutes,
        'Weekly Off': r.weeklyOffDays,
        'Biometric ID': r.biometricId,
        'OT Eligible': r.overtimeEligible,
        Status: r.employmentStatus,
      })),
      [6, 12, 22, 18, 18, 16, 10, 18, 14, 10, 10, 16, 13, 10, 12]
    );
  };

  const handleExportPdf = async () => {
    const columns: CrystalLeavePdfColumn[] = [
      { header: '#', dataKey: 'srNo', width: 22, align: 'center' },
      { header: 'Code', dataKey: 'employeeCode', width: 52 },
      { header: 'Employee Name', dataKey: 'employeeName', width: 100, bold: true },
      { header: 'Department', dataKey: 'departmentName', width: 84 },
      { header: 'Designation', dataKey: 'designationName', width: 76 },
      { header: 'Shift', dataKey: 'shiftName', width: 78, bold: true },
      { header: 'Timing', dataKey: 'timing', width: 64, align: 'center' },
      { header: 'Hrs', dataKey: 'workingHours', width: 28, align: 'right' },
      { header: 'Grace', dataKey: 'graceMinutes', width: 32, align: 'center' },
      { header: 'Weekly Off', dataKey: 'weeklyOffDays', width: 68, align: 'center' },
      { header: 'Bio ID', dataKey: 'biometricId', width: 52, align: 'center' },
      { header: 'OT', dataKey: 'overtimeEligible', width: 28, align: 'center' },
      { header: 'Status', dataKey: 'employmentStatus', width: 52, align: 'center', isStatus: true },
    ];
    await exportCrystalLeaveReportToPDF({
      formCode: 'HR-SAR-01',
      title: 'Shift Assignment Register',
      subtitle: 'Master Employee Work-Shift, Timing, Weekly-Off & Biometric Enrollment Register',
      companyName,
      periodLabel: `As of ${formatDate(todayIso())}`,
      generatedAt: data?.meta?.generatedAt,
      generatedBy,
      kpis,
      showKpi: initialShowKpi,
      showSignatures: initialShowSignatures,
      columns,
      rows,
      footerRow: [
        { content: `TOTAL EMPLOYEES: ${fmtNum(summary.totalEmployees)}`, colSpan: 5, align: 'left' },
        { content: `Assigned: ${fmtNum(summary.assignedCount)} • Unassigned: ${fmtNum(summary.unassignedCount)}`, colSpan: 8, align: 'right' },
      ],
      filename: `Shift_Assignment_Register_${todayIso()}.pdf`,
      orientation: 'landscape',
      preparedBySubtitle: 'Time & Attendance Administrator',
    });
  };

  return (
    <CrystalLeaveReportShell
      sheetId="crystal-shift-assignment-print-sheet"
      formCode="HR-SAR-01"
      title="Shift Assignment Register"
      subtitle="Master Employee Work-Shift, Timing, Weekly-Off & Biometric Enrollment Register"
      companyName={companyName}
      periodLabel={`As of ${formatDate(todayIso())}`}
      generatedAt={data?.meta?.generatedAt}
      generatedBy={generatedBy}
      icon={<ClipboardCheck className="w-4 h-4 text-slate-700" />}
      pdfTitle="Shift Assignment Register"
      pdfFilenameSuffix={`Shift_Assignment_Register_${todayIso()}`}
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
      preparedBySubtitle="Time & Attendance Administrator"
      kpis={kpis}
      filters={
        <>
          <select value={companyId} onChange={(e) => setCompanyId(e.target.value)} className={inputCls}>
            <option value="">All Companies</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>{c.companyName}</option>
            ))}
          </select>
          <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} className={inputCls}>
            <option value="ALL">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.departmentName}</option>
            ))}
          </select>
          <select value={shiftId} onChange={(e) => setShiftId(e.target.value)} className={inputCls}>
            <option value="ALL">All Shifts</option>
            {shifts.map((s) => (
              <option key={s.id} value={s.id}>{s.shiftName}</option>
            ))}
          </select>
          <select value={employmentStatus} onChange={(e) => setEmploymentStatus(e.target.value)} className={inputCls}>
            <option value="ACTIVE_ONLY">Active Employees</option>
            <option value="ALL">All Employees</option>
          </select>
          <input
            type="text"
            placeholder="Search employee, shift, Bio ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`${inputCls} min-w-[180px]`}
          />
        </>
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-[11px]">
          <thead>
            <tr className="bg-slate-900 text-white uppercase tracking-wide text-[9.5px]">
              <th className="py-2 px-2 text-center border-r border-slate-700">#</th>
              <th className="py-2 px-2.5 border-r border-slate-700">Employee</th>
              <th className="py-2 px-2 border-r border-slate-700">Department</th>
              <th className="py-2 px-2 border-r border-slate-700">Designation</th>
              <th className="py-2 px-2 border-r border-slate-700">Assigned Shift</th>
              <th className="py-2 px-2 text-center border-r border-slate-700">Timing</th>
              <th className="py-2 px-2 text-right border-r border-slate-700">Hrs</th>
              <th className="py-2 px-2 text-center border-r border-slate-700">Grace</th>
              <th className="py-2 px-2 text-center border-r border-slate-700">Weekly Off</th>
              <th className="py-2 px-2 text-center border-r border-slate-700">Bio ID</th>
              <th className="py-2 px-2 text-center border-r border-slate-700">OT</th>
              <th className="py-2 px-2 text-center">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={12} className="py-10 text-center text-slate-500">
                  No employees found matching the selected criteria.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.employeeId} className="odd:bg-white even:bg-slate-50/70">
                  <td className="py-1.5 px-2 text-center font-mono text-slate-500 border-r border-slate-200">{r.srNo}</td>
                  <td className="py-1.5 px-2.5 border-r border-slate-200">
                    <div className="font-semibold text-slate-900">{r.employeeName}</div>
                    <div className="text-[9.5px] font-mono text-slate-500">{r.employeeCode}</div>
                  </td>
                  <td className="py-1.5 px-2 border-r border-slate-200">{r.departmentName}</td>
                  <td className="py-1.5 px-2 border-r border-slate-200 text-slate-600">{r.designationName}</td>
                  <td className="py-1.5 px-2 border-r border-slate-200">
                    <span className={`font-semibold ${r.shiftId ? 'text-slate-900' : 'text-rose-700'}`}>
                      {r.shiftName}
                    </span>
                    {r.isOvernight && (
                      <span className="ml-1 text-[9px] font-mono px-1 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                        Night
                      </span>
                    )}
                  </td>
                  <td className="py-1.5 px-2 text-center font-mono border-r border-slate-200 whitespace-nowrap">{r.timing}</td>
                  <td className="py-1.5 px-2 text-right font-mono border-r border-slate-200">{r.workingHours}</td>
                  <td className="py-1.5 px-2 text-center font-mono border-r border-slate-200">{r.graceMinutes}m</td>
                  <td className="py-1.5 px-2 text-center border-r border-slate-200">{r.weeklyOffDays}</td>
                  <td className="py-1.5 px-2 text-center font-mono border-r border-slate-200">{r.biometricId}</td>
                  <td className="py-1.5 px-2 text-center border-r border-slate-200">{r.overtimeEligible}</td>
                  <td className="py-1.5 px-2 text-center">
                    <span className={`inline-block px-1.5 py-0.5 rounded border text-[9.5px] font-bold ${getStatusBadgeClass(r.employmentStatus)}`}>
                      {r.employmentStatus}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </CrystalLeaveReportShell>
  );
};

// ===========================================================================
// 4. HALF-DAY LEAVE REPORT (HR-HDL-01)
// ===========================================================================

export interface CrystalHalfDayLeaveReportViewProps {
  initialFromDate?: string;
  initialToDate?: string;
  initialCompanyId?: string;
  initialDepartmentId?: string;
  initialLeaveTypeId?: string;
  initialHalfDayType?: string;
  initialStatus?: string;
  initialSearch?: string;
  initialShowKpi?: boolean;
  initialShowSignatures?: boolean;
  onBack?: () => void;
}

export const CrystalHalfDayLeaveReportView: React.FC<CrystalHalfDayLeaveReportViewProps> = ({
  initialFromDate,
  initialToDate,
  initialCompanyId,
  initialDepartmentId = 'ALL',
  initialLeaveTypeId = 'ALL',
  initialHalfDayType = 'ALL',
  initialStatus = 'ALL',
  initialSearch = '',
  initialShowKpi = true,
  initialShowSignatures = true,
  onBack,
}) => {
  const { authFetch, dbUser } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [fromDate, setFromDate] = useState(initialFromDate || yearStartIso());
  const [toDate, setToDate] = useState(initialToDate || todayIso());
  const [companyId, setCompanyId] = useState(initialCompanyId ?? selectedCompanyId ?? '');
  const [departmentId, setDepartmentId] = useState(initialDepartmentId);
  const [leaveTypeId, setLeaveTypeId] = useState(initialLeaveTypeId);
  const [halfDayType, setHalfDayType] = useState(initialHalfDayType);
  const [status, setStatus] = useState(initialStatus);
  const [search, setSearch] = useState(initialSearch);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (fromDate) qs.set('fromDate', fromDate);
      if (toDate) qs.set('toDate', toDate);
      if (companyId) qs.set('companyId', companyId);
      if (departmentId && departmentId !== 'ALL') qs.set('departmentId', departmentId);
      if (leaveTypeId && leaveTypeId !== 'ALL') qs.set('leaveTypeId', leaveTypeId);
      if (halfDayType && halfDayType !== 'ALL') qs.set('halfDayType', halfDayType);
      if (status && status !== 'ALL') qs.set('status', status);
      if (search.trim()) qs.set('search', search.trim());
      const res = await authFetch(`/api/leave/reports/half-day?${qs.toString()}`);
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Failed to load half-day leave report.');
      setData(await res.json());
    } catch (e: any) {
      setError(e?.message || 'Unable to load report.');
    } finally {
      setLoading(false);
    }
  }, [authFetch, fromDate, toDate, companyId, departmentId, leaveTypeId, halfDayType, status, search]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const rows: any[] = data?.rows || [];
  const summary = data?.summary || {};
  const companies: LeaveFilterOptionCompany[] = data?.companies || [];
  const departments: LeaveFilterOptionDepartment[] = data?.departments || [];
  const leaveTypes: LeaveFilterOptionType[] = data?.leaveTypes || [];
  const companyName = data?.meta?.companyName || 'All Operating Entities';
  const periodLabel = `${formatDate(fromDate)} to ${formatDate(toDate)}`;
  const generatedBy = dbUser?.fullName || dbUser?.email || 'HR Officer';

  const kpis: LeaveKpiCard[] = [
    { label: 'Total Half-Days', value: fmtNum(summary.totalRecords), tone: 'slate' },
    { label: 'Unique Employees', value: fmtNum(summary.uniqueEmployees), tone: 'blue' },
    { label: '1st Half / 2nd Half', value: `${fmtNum(summary.firstHalfCount)} / ${fmtNum(summary.secondHalfCount)}`, tone: 'indigo' },
    { label: 'Approved', value: fmtNum(summary.approvedCount), tone: 'emerald' },
    { label: 'Total Days Equivalent', value: fmtNum(summary.totalDays, 1), tone: 'amber' },
  ];

  const handleExportExcel = () => {
    saveExcel(
      'Half-Day Leave Report',
      `Half_Day_Leave_Report_${fromDate}_to_${toDate}`,
      rows.map((r) => ({
        'Sr #': r.srNo,
        'Application #': r.applicationNumber,
        'Emp Code': r.employeeCode,
        'Employee Name': r.employeeName,
        Department: r.departmentName,
        Date: formatDate(r.leaveDate),
        'Half Session': r.halfDayType,
        'Leave Type': r.leaveTypeName,
        'Paid / Unpaid': r.paidOrUnpaid,
        'Days Deducted': r.deductedDays,
        Status: r.status,
        Reason: r.reason || '—',
      })),
      [6, 18, 12, 22, 18, 12, 14, 18, 12, 12, 14, 28]
    );
  };

  const handleExportPdf = async () => {
    const columns: CrystalLeavePdfColumn[] = [
      { header: '#', dataKey: 'srNo', width: 22, align: 'center' },
      { header: 'App #', dataKey: 'applicationNumber', width: 84 },
      { header: 'Code', dataKey: 'employeeCode', width: 52 },
      { header: 'Employee Name', dataKey: 'employeeName', width: 96, bold: true },
      { header: 'Department', dataKey: 'departmentName', width: 84 },
      { header: 'Date', dataKey: 'leaveDateFmt', width: 56, align: 'center' },
      { header: 'Session', dataKey: 'halfDayType', width: 62, align: 'center' },
      { header: 'Leave Type', dataKey: 'leaveTypeName', width: 76 },
      { header: 'Days', dataKey: 'deductedDays', width: 34, align: 'right', bold: true },
      { header: 'Status', dataKey: 'status', width: 60, align: 'center', isStatus: true },
      { header: 'Reason', dataKey: 'reason', width: 120 },
    ];
    await exportCrystalLeaveReportToPDF({
      formCode: 'HR-HDL-01',
      title: 'Half-Day Leave Report',
      subtitle: 'Audit Register of First-Half and Second-Half Leave Applications',
      companyName,
      periodLabel,
      generatedAt: data?.meta?.generatedAt,
      generatedBy,
      kpis,
      showKpi: initialShowKpi,
      showSignatures: initialShowSignatures,
      columns,
      rows: rows.map((r) => ({ ...r, leaveDateFmt: formatDate(r.leaveDate), reason: r.reason || '—' })),
      footerRow: [
        { content: `TOTAL HALF-DAY RECORDS: ${rows.length}`, colSpan: 8, align: 'left' },
        { content: fmtNum(summary.totalDays, 1), align: 'right' },
        { content: `Approved: ${fmtNum(summary.approvedCount)}`, colSpan: 2, align: 'right' },
      ],
      filename: `Half_Day_Leave_Report_${fromDate}_to_${toDate}.pdf`,
      orientation: 'landscape',
    });
  };

  return (
    <CrystalLeaveReportShell
      sheetId="crystal-half-day-leave-print-sheet"
      formCode="HR-HDL-01"
      title="Half-Day Leave Report"
      subtitle="Audit Register of First-Half and Second-Half Leave Applications"
      companyName={companyName}
      periodLabel={periodLabel}
      generatedAt={data?.meta?.generatedAt}
      generatedBy={generatedBy}
      icon={<CalendarCheck className="w-4 h-4 text-slate-700" />}
      pdfTitle="Half-Day Leave Report"
      pdfFilenameSuffix={`Half_Day_Leave_${fromDate}_to_${toDate}`}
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
      kpis={kpis}
      filters={
        <>
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className={inputCls} />
          <span className="text-slate-400">to</span>
          <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className={inputCls} />
          <select value={companyId} onChange={(e) => setCompanyId(e.target.value)} className={inputCls}>
            <option value="">All Companies</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>{c.companyName}</option>
            ))}
          </select>
          <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} className={inputCls}>
            <option value="ALL">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.departmentName}</option>
            ))}
          </select>
          <select value={leaveTypeId} onChange={(e) => setLeaveTypeId(e.target.value)} className={inputCls}>
            <option value="ALL">All Leave Types</option>
            {leaveTypes.map((lt) => (
              <option key={lt.id} value={lt.id}>{lt.leaveName}</option>
            ))}
          </select>
          <select value={halfDayType} onChange={(e) => setHalfDayType(e.target.value)} className={inputCls}>
            <option value="ALL">Both Halves</option>
            <option value="FIRST_HALF">First Half</option>
            <option value="SECOND_HALF">Second Half</option>
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls}>
            <option value="ALL">All Statuses</option>
            <option value="APPROVED">Approved</option>
            <option value="PENDING_APPROVAL">Pending</option>
            <option value="REJECTED">Rejected</option>
          </select>
          <input
            type="text"
            placeholder="Search app #, employee..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`${inputCls} min-w-[160px]`}
          />
        </>
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-[11px]">
          <thead>
            <tr className="bg-slate-900 text-white uppercase tracking-wide text-[9.5px]">
              <th className="py-2 px-2 text-center border-r border-slate-700">#</th>
              <th className="py-2 px-2 border-r border-slate-700">Application #</th>
              <th className="py-2 px-2.5 border-r border-slate-700">Employee</th>
              <th className="py-2 px-2 border-r border-slate-700">Department</th>
              <th className="py-2 px-2 text-center border-r border-slate-700">Date</th>
              <th className="py-2 px-2 text-center border-r border-slate-700">Half Session</th>
              <th className="py-2 px-2 border-r border-slate-700">Leave Type</th>
              <th className="py-2 px-2 text-right border-r border-slate-700">Days</th>
              <th className="py-2 px-2 text-center border-r border-slate-700">Status</th>
              <th className="py-2 px-2.5">Reason</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-10 text-center text-slate-500">
                  No half-day leave records found for this date range and filters.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="odd:bg-white even:bg-slate-50/70">
                  <td className="py-1.5 px-2 text-center font-mono text-slate-500 border-r border-slate-200">{r.srNo}</td>
                  <td className="py-1.5 px-2 font-mono text-slate-700 border-r border-slate-200 whitespace-nowrap">{r.applicationNumber}</td>
                  <td className="py-1.5 px-2.5 border-r border-slate-200">
                    <div className="font-semibold text-slate-900">{r.employeeName}</div>
                    <div className="text-[9.5px] font-mono text-slate-500">{r.employeeCode}</div>
                  </td>
                  <td className="py-1.5 px-2 border-r border-slate-200">{r.departmentName}</td>
                  <td className="py-1.5 px-2 text-center font-mono border-r border-slate-200 whitespace-nowrap">{formatDate(r.leaveDate)}</td>
                  <td className="py-1.5 px-2 text-center border-r border-slate-200 font-medium">{formatStatusLabel(r.halfDayType)}</td>
                  <td className="py-1.5 px-2 border-r border-slate-200">
                    {r.leaveTypeName}
                    <span className="ml-1 text-[9px] text-slate-500">({formatStatusLabel(r.paidOrUnpaid)})</span>
                  </td>
                  <td className="py-1.5 px-2 text-right font-mono font-bold border-r border-slate-200">{fmtNum(r.deductedDays, 1)}</td>
                  <td className="py-1.5 px-2 text-center border-r border-slate-200">
                    <span className={`inline-block px-1.5 py-0.5 rounded border text-[9.5px] font-bold ${getStatusBadgeClass(r.status)}`}>
                      {formatStatusLabel(r.status)}
                    </span>
                  </td>
                  <td className="py-1.5 px-2.5 text-slate-600">{r.reason || '—'}</td>
                </tr>
              ))
            )}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr className="bg-slate-100 border-t-2 border-slate-900 font-bold text-slate-900">
                <td colSpan={7} className="py-2 px-2.5 border-r border-slate-300">TOTAL ({rows.length} APPLICATIONS)</td>
                <td className="py-2 px-2 text-right font-mono border-r border-slate-300">{fmtNum(summary.totalDays, 1)}</td>
                <td colSpan={2} className="py-2 px-2.5 text-[10px] font-normal text-slate-600">
                  Approved: {fmtNum(summary.approvedCount)}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </CrystalLeaveReportShell>
  );
};

// ===========================================================================
// 5. CONSECUTIVE LEAVE REPORT (HR-CLR-01)
// ===========================================================================

export interface CrystalConsecutiveLeaveReportViewProps {
  initialFromDate?: string;
  initialToDate?: string;
  initialCompanyId?: string;
  initialDepartmentId?: string;
  initialMinDays?: number;
  initialBridgeWeekends?: boolean;
  initialStatus?: string;
  initialSearch?: string;
  initialShowKpi?: boolean;
  initialShowSignatures?: boolean;
  onBack?: () => void;
}

export const CrystalConsecutiveLeaveReportView: React.FC<CrystalConsecutiveLeaveReportViewProps> = ({
  initialFromDate,
  initialToDate,
  initialCompanyId,
  initialDepartmentId = 'ALL',
  initialMinDays = 3,
  initialBridgeWeekends = true,
  initialStatus = 'APPROVED',
  initialSearch = '',
  initialShowKpi = true,
  initialShowSignatures = true,
  onBack,
}) => {
  const { authFetch, dbUser } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [fromDate, setFromDate] = useState(initialFromDate || yearStartIso());
  const [toDate, setToDate] = useState(initialToDate || todayIso());
  const [companyId, setCompanyId] = useState(initialCompanyId ?? selectedCompanyId ?? '');
  const [departmentId, setDepartmentId] = useState(initialDepartmentId);
  const [minDays, setMinDays] = useState<number>(initialMinDays);
  const [bridgeWeekends, setBridgeWeekends] = useState<boolean>(initialBridgeWeekends);
  const [status, setStatus] = useState(initialStatus);
  const [search, setSearch] = useState(initialSearch);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (fromDate) qs.set('fromDate', fromDate);
      if (toDate) qs.set('toDate', toDate);
      if (companyId) qs.set('companyId', companyId);
      if (departmentId && departmentId !== 'ALL') qs.set('departmentId', departmentId);
      qs.set('minDays', String(minDays));
      qs.set('bridgeWeekends', String(bridgeWeekends));
      if (status && status !== 'ALL') qs.set('status', status);
      if (search.trim()) qs.set('search', search.trim());
      const res = await authFetch(`/api/leave/reports/consecutive?${qs.toString()}`);
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Failed to load consecutive leave report.');
      setData(await res.json());
    } catch (e: any) {
      setError(e?.message || 'Unable to load report.');
    } finally {
      setLoading(false);
    }
  }, [authFetch, fromDate, toDate, companyId, departmentId, minDays, bridgeWeekends, status, search]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const rows: any[] = data?.rows || [];
  const summary = data?.summary || {};
  const companies: LeaveFilterOptionCompany[] = data?.companies || [];
  const departments: LeaveFilterOptionDepartment[] = data?.departments || [];
  const companyName = data?.meta?.companyName || 'All Operating Entities';
  const periodLabel = `${formatDate(fromDate)} to ${formatDate(toDate)} (Min ${minDays} days${bridgeWeekends ? ', bridging Sundays' : ''})`;
  const generatedBy = dbUser?.fullName || dbUser?.email || 'HR Officer';

  const kpis: LeaveKpiCard[] = [
    { label: 'Total Streaks', value: fmtNum(summary.totalStreaks), tone: 'slate' },
    { label: 'Employees Flagged', value: fmtNum(summary.uniqueEmployees), tone: 'blue' },
    { label: 'Extended (5–9d)', value: fmtNum(summary.extendedCount), tone: 'amber' },
    { label: 'Critical (10d+)', value: fmtNum(summary.criticalCount), tone: 'rose' },
    { label: 'Max Span (Days)', value: fmtNum(summary.maxSpanDays), tone: 'indigo' },
    { label: 'Total Deducted Days', value: fmtNum(summary.totalDeductedDays, 1), tone: 'emerald' },
  ];

  const handleExportExcel = () => {
    saveExcel(
      'Consecutive Leave Report',
      `Consecutive_Leave_Report_${fromDate}_to_${toDate}`,
      rows.map((r) => ({
        'Sr #': r.srNo,
        'Emp Code': r.employeeCode,
        'Employee Name': r.employeeName,
        Department: r.departmentName,
        'Streak Start': formatDate(r.streakStart),
        'Streak End': formatDate(r.streakEnd),
        'Calendar Span': r.calendarSpanDays,
        'Deducted Days': r.totalDeductedDays,
        'Apps Merged': r.applicationCount,
        'Leave Types': r.leaveTypesLabel,
        'Risk Level': r.riskLevel,
        'Application #s': r.applicationNumbers,
      })),
      [6, 12, 22, 18, 13, 13, 13, 13, 11, 16, 12, 28]
    );
  };

  const handleExportPdf = async () => {
    const columns: CrystalLeavePdfColumn[] = [
      { header: '#', dataKey: 'srNo', width: 22, align: 'center' },
      { header: 'Code', dataKey: 'employeeCode', width: 52 },
      { header: 'Employee Name', dataKey: 'employeeName', width: 100, bold: true },
      { header: 'Department', dataKey: 'departmentName', width: 88 },
      { header: 'From', dataKey: 'startFmt', width: 56, align: 'center' },
      { header: 'To', dataKey: 'endFmt', width: 56, align: 'center' },
      { header: 'Span', dataKey: 'calendarSpanDays', width: 38, align: 'center', bold: true },
      { header: 'Days', dataKey: 'totalDeductedDays', width: 40, align: 'right', bold: true },
      { header: 'Apps', dataKey: 'applicationCount', width: 34, align: 'center' },
      { header: 'Leave Types', dataKey: 'leaveTypesLabel', width: 68, align: 'center' },
      { header: 'Risk', dataKey: 'riskLevel', width: 58, align: 'center', isStatus: true },
      { header: 'Application Refs', dataKey: 'applicationNumbers', width: 132 },
    ];
    await exportCrystalLeaveReportToPDF({
      formCode: 'HR-CLR-01',
      title: 'Consecutive Leave Report',
      subtitle: 'Continuous & Weekend-Bridged Extended Leave Streak Detection Register',
      companyName,
      periodLabel,
      generatedAt: data?.meta?.generatedAt,
      generatedBy,
      kpis,
      showKpi: initialShowKpi,
      showSignatures: initialShowSignatures,
      columns,
      rows: rows.map((r) => ({ ...r, startFmt: formatDate(r.streakStart), endFmt: formatDate(r.streakEnd) })),
      footerRow: [
        { content: `TOTAL STREAKS: ${rows.length}`, colSpan: 7, align: 'left' },
        { content: fmtNum(summary.totalDeductedDays, 1), align: 'right' },
        { content: `Critical: ${fmtNum(summary.criticalCount)} • Extended: ${fmtNum(summary.extendedCount)}`, colSpan: 4, align: 'right' },
      ],
      filename: `Consecutive_Leave_Report_${fromDate}_to_${toDate}.pdf`,
      orientation: 'landscape',
    });
  };

  return (
    <CrystalLeaveReportShell
      sheetId="crystal-consecutive-leave-print-sheet"
      formCode="HR-CLR-01"
      title="Consecutive Leave Report"
      subtitle="Continuous & Weekend-Bridged Extended Leave Streak Detection Register"
      companyName={companyName}
      periodLabel={periodLabel}
      generatedAt={data?.meta?.generatedAt}
      generatedBy={generatedBy}
      icon={<CalendarDays className="w-4 h-4 text-slate-700" />}
      pdfTitle="Consecutive Leave Report"
      pdfFilenameSuffix={`Consecutive_Leave_${fromDate}_to_${toDate}`}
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
      kpis={kpis}
      filters={
        <>
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className={inputCls} />
          <span className="text-slate-400">to</span>
          <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className={inputCls} />
          <select value={companyId} onChange={(e) => setCompanyId(e.target.value)} className={inputCls}>
            <option value="">All Companies</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>{c.companyName}</option>
            ))}
          </select>
          <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} className={inputCls}>
            <option value="ALL">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.departmentName}</option>
            ))}
          </select>
          <label className="inline-flex items-center gap-1 text-slate-600">
            Min Days:
            <input
              type="number"
              min={2}
              max={60}
              value={minDays}
              onChange={(e) => setMinDays(Math.max(2, Number(e.target.value) || 2))}
              className={`${inputCls} w-14 text-center`}
            />
          </label>
          <label className="inline-flex items-center gap-1 text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={bridgeWeekends}
              onChange={(e) => setBridgeWeekends(e.target.checked)}
            />
            Bridge Sundays
          </label>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls}>
            <option value="APPROVED">Approved Only</option>
            <option value="ALL">Include Pending</option>
          </select>
          <input
            type="text"
            placeholder="Search employee, ref..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`${inputCls} min-w-[150px]`}
          />
        </>
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-[11px]">
          <thead>
            <tr className="bg-slate-900 text-white uppercase tracking-wide text-[9.5px]">
              <th className="py-2 px-2 text-center border-r border-slate-700">#</th>
              <th className="py-2 px-2.5 border-r border-slate-700">Employee</th>
              <th className="py-2 px-2 border-r border-slate-700">Department</th>
              <th className="py-2 px-2 text-center border-r border-slate-700">Streak Start</th>
              <th className="py-2 px-2 text-center border-r border-slate-700">Streak End</th>
              <th className="py-2 px-2 text-center border-r border-slate-700">Calendar Span</th>
              <th className="py-2 px-2 text-right border-r border-slate-700">Deducted Days</th>
              <th className="py-2 px-2 text-center border-r border-slate-700">Apps</th>
              <th className="py-2 px-2 text-center border-r border-slate-700">Leave Types</th>
              <th className="py-2 px-2 text-center border-r border-slate-700">Risk Level</th>
              <th className="py-2 px-2.5">Application References</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={11} className="py-10 text-center text-slate-500">
                  No consecutive leave streaks of {minDays}+ days detected in this range.
                </td>
              </tr>
            ) : (
              rows.map((r, i) => (
                <tr key={`${r.employeeId}-${r.streakStart}-${i}`} className="odd:bg-white even:bg-slate-50/70">
                  <td className="py-1.5 px-2 text-center font-mono text-slate-500 border-r border-slate-200">{r.srNo}</td>
                  <td className="py-1.5 px-2.5 border-r border-slate-200">
                    <div className="font-semibold text-slate-900">{r.employeeName}</div>
                    <div className="text-[9.5px] font-mono text-slate-500">{r.employeeCode}</div>
                  </td>
                  <td className="py-1.5 px-2 border-r border-slate-200">{r.departmentName}</td>
                  <td className="py-1.5 px-2 text-center font-mono border-r border-slate-200 whitespace-nowrap">{formatDate(r.streakStart)}</td>
                  <td className="py-1.5 px-2 text-center font-mono border-r border-slate-200 whitespace-nowrap">{formatDate(r.streakEnd)}</td>
                  <td className="py-1.5 px-2 text-center font-mono font-bold text-slate-900 border-r border-slate-200">{r.calendarSpanDays}d</td>
                  <td className="py-1.5 px-2 text-right font-mono font-bold border-r border-slate-200">{fmtNum(r.totalDeductedDays, 1)}</td>
                  <td className="py-1.5 px-2 text-center font-mono border-r border-slate-200">{r.applicationCount}</td>
                  <td className="py-1.5 px-2 text-center border-r border-slate-200 font-medium">{r.leaveTypesLabel}</td>
                  <td className="py-1.5 px-2 text-center border-r border-slate-200">
                    <span className={`inline-block px-1.5 py-0.5 rounded border text-[9.5px] font-bold ${getStatusBadgeClass(r.riskLevel)}`}>
                      {r.riskLevel}
                    </span>
                  </td>
                  <td className="py-1.5 px-2.5 font-mono text-[10px] text-slate-600">{r.applicationNumbers}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </CrystalLeaveReportShell>
  );
};

// ===========================================================================
// 6. MONTHLY LEAVE CALENDAR REPORT (HR-LCR-01)
// ===========================================================================

export interface CrystalLeaveCalendarReportViewProps {
  initialMonth?: string;
  initialCompanyId?: string;
  initialDepartmentId?: string;
  initialOnlyOnLeave?: boolean;
  initialSearch?: string;
  initialShowKpi?: boolean;
  initialShowSignatures?: boolean;
  onBack?: () => void;
}

export const CrystalLeaveCalendarReportView: React.FC<CrystalLeaveCalendarReportViewProps> = ({
  initialMonth,
  initialCompanyId,
  initialDepartmentId = 'ALL',
  initialOnlyOnLeave = false,
  initialSearch = '',
  initialShowKpi = true,
  initialShowSignatures = true,
  onBack,
}) => {
  const { authFetch, dbUser } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [month, setMonth] = useState(initialMonth || currentMonthIso());
  const [companyId, setCompanyId] = useState(initialCompanyId ?? selectedCompanyId ?? '');
  const [departmentId, setDepartmentId] = useState(initialDepartmentId);
  const [onlyOnLeave, setOnlyOnLeave] = useState(initialOnlyOnLeave);
  const [search, setSearch] = useState(initialSearch);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (month) qs.set('month', month);
      if (companyId) qs.set('companyId', companyId);
      if (departmentId && departmentId !== 'ALL') qs.set('departmentId', departmentId);
      qs.set('onlyOnLeave', String(onlyOnLeave));
      if (search.trim()) qs.set('search', search.trim());
      const res = await authFetch(`/api/leave/reports/calendar?${qs.toString()}`);
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Failed to load leave calendar.');
      setData(await res.json());
    } catch (e: any) {
      setError(e?.message || 'Unable to load report.');
    } finally {
      setLoading(false);
    }
  }, [authFetch, month, companyId, departmentId, onlyOnLeave, search]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const days: Array<{ day: number; isoDate: string; weekdayShort: string; isWeekend: boolean }> = data?.days || [];
  const rows: any[] = data?.rows || [];
  const dailyTotals: Record<string, number> = data?.dailyTotals || {};
  const summary = data?.summary || {};
  const companies: LeaveFilterOptionCompany[] = data?.companies || [];
  const departments: LeaveFilterOptionDepartment[] = data?.departments || [];
  const companyName = data?.meta?.companyName || 'All Operating Entities';
  const generatedBy = dbUser?.fullName || dbUser?.email || 'HR Officer';

  const kpis: LeaveKpiCard[] = [
    { label: 'Employees Listed', value: fmtNum(summary.totalEmployees), tone: 'slate' },
    { label: 'Employees on Leave', value: fmtNum(summary.employeesWithLeave), tone: 'blue' },
    { label: 'Total Leave Days', value: fmtNum(summary.totalLeaveDays, 1), tone: 'indigo' },
    { label: 'Peak Daily Absence', value: fmtNum(summary.peakDailyAbsence, 1), tone: 'rose' },
    { label: 'Public Holidays', value: fmtNum(summary.holidayCount), tone: 'amber' },
  ];

  const handleExportExcel = () => {
    const excelRows = rows.map((r) => {
      const obj: Record<string, any> = {
        '#': r.srNo,
        Code: r.employeeCode,
        'Employee Name': r.employeeName,
        Department: r.departmentName,
      };
      for (const d of days) {
        obj[`${String(d.day).padStart(2, '0')} ${d.weekdayShort}`] = r.cells?.[d.isoDate] || '';
      }
      obj['Total Leave Days'] = r.totalLeaveDays;
      return obj;
    });
    saveExcel('Leave Calendar', `Leave_Calendar_${month}`, excelRows);
  };

  const handleExportPdf = async () => {
    const columns: CrystalLeavePdfColumn[] = [
      { header: 'Code', dataKey: 'employeeCode', width: 42 },
      { header: 'Employee Name', dataKey: 'employeeName', width: 88, bold: true },
      { header: 'Dept', dataKey: 'departmentName', width: 64 },
      ...days.map((d) => ({
        header: `${d.day}\n${d.weekdayShort}`,
        dataKey: `d_${d.day}`,
        width: 24,
        align: 'center' as const,
      })),
      { header: 'Tot', dataKey: 'totalLeaveDays', width: 28, align: 'right', bold: true },
    ];
    const pdfRows = rows.map((r) => {
      const out: Record<string, any> = {
        employeeCode: r.employeeCode,
        employeeName: r.employeeName,
        departmentName: r.departmentName,
        totalLeaveDays: r.totalLeaveDays > 0 ? fmtNum(r.totalLeaveDays, 1) : '—',
      };
      for (const d of days) {
        const val = r.cells?.[d.isoDate] || '';
        out[`d_${d.day}`] = val === 'OFF' ? '·' : val;
      }
      return out;
    });
    const footerRow: CrystalLeavePdfFooterCell[] = [
      { content: 'DAILY LEAVE HEADCOUNT', colSpan: 3, align: 'left' },
      ...days.map((d) => ({
        content: dailyTotals[d.isoDate] > 0 ? fmtNum(dailyTotals[d.isoDate], 1) : '',
        align: 'center' as const,
      })),
      { content: fmtNum(summary.totalLeaveDays, 1), align: 'right' },
    ];
    await exportCrystalLeaveReportToPDF({
      formCode: 'HR-LCR-01',
      title: 'Monthly Leave Calendar',
      subtitle: 'Employee-wise Monthly Leave, Holiday & Off-Day Matrix (A3 Wide Landscape)',
      companyName,
      periodLabel: `Month: ${month}`,
      generatedAt: data?.meta?.generatedAt,
      generatedBy,
      kpis,
      showKpi: initialShowKpi,
      showSignatures: initialShowSignatures,
      columns,
      rows: pdfRows,
      footerRow,
      filename: `Leave_Calendar_${month}.pdf`,
      orientation: 'landscape',
      format: 'a3',
    });
  };

  return (
    <CrystalLeaveReportShell
      sheetId="crystal-leave-calendar-print-sheet"
      formCode="HR-LCR-01"
      title="Monthly Leave Calendar"
      subtitle="Employee-wise Monthly Leave, Holiday & Off-Day Matrix"
      companyName={companyName}
      periodLabel={`Month: ${month}`}
      generatedAt={data?.meta?.generatedAt}
      generatedBy={generatedBy}
      icon={<Calendar className="w-4 h-4 text-slate-700" />}
      pdfTitle="Monthly Leave Calendar"
      pdfFilenameSuffix={`Leave_Calendar_${month}`}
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
      kpis={kpis}
      filters={
        <>
          <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className={inputCls} />
          <select value={companyId} onChange={(e) => setCompanyId(e.target.value)} className={inputCls}>
            <option value="">All Companies</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>{c.companyName}</option>
            ))}
          </select>
          <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} className={inputCls}>
            <option value="ALL">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.departmentName}</option>
            ))}
          </select>
          <label className="inline-flex items-center gap-1 text-slate-700 cursor-pointer">
            <input type="checkbox" checked={onlyOnLeave} onChange={(e) => setOnlyOnLeave(e.target.checked)} />
            Only employees with leave
          </label>
          <input
            type="text"
            placeholder="Search employee, dept..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`${inputCls} min-w-[160px]`}
          />
          <span className="text-[10.5px] text-slate-500 ml-auto">
            Legend: <b className="text-rose-700">LV/CL/SL/AL</b> = Leave • <b>/½</b> = Half-Day • <b className="text-amber-700">HOL</b> = Holiday • <b className="text-slate-400">OFF</b> = Sunday
          </span>
        </>
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-[9.5px]">
          <thead>
            <tr className="bg-slate-900 text-white uppercase tracking-tight">
              <th className="py-1.5 px-1.5 border-r border-slate-700 sticky left-0 bg-slate-900 z-10 min-w-[155px]">
                Employee
              </th>
              <th className="py-1.5 px-1.5 border-r border-slate-700 min-w-[85px]">Dept</th>
              {days.map((d) => (
                <th
                  key={d.isoDate}
                  className={`py-1 px-0.5 text-center border-r border-slate-700 min-w-[26px] ${
                    d.isWeekend ? 'bg-slate-800 text-slate-300' : ''
                  }`}
                >
                  <div>{d.day}</div>
                  <div className="text-[8px] font-normal opacity-80">{d.weekdayShort}</div>
                </th>
              ))}
              <th className="py-1.5 px-1.5 text-right bg-slate-800 min-w-[36px]">Tot</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={days.length + 3} className="py-10 text-center text-slate-500 text-xs">
                  No records found for this month and filter selection.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.employeeId} className="odd:bg-white even:bg-slate-50/70">
                  <td className="py-1 px-1.5 border-r border-slate-200 sticky left-0 bg-inherit z-10">
                    <div className="font-semibold text-slate-900 truncate max-w-[150px]">{r.employeeName}</div>
                    <div className="text-[8.5px] font-mono text-slate-500">{r.employeeCode}</div>
                  </td>
                  <td className="py-1 px-1.5 border-r border-slate-200 text-slate-600 truncate max-w-[85px]">
                    {r.departmentName}
                  </td>
                  {days.map((d) => {
                    const code = r.cells?.[d.isoDate] || '';
                    let cellCls = 'text-slate-300';
                    if (code === 'OFF') cellCls = 'bg-slate-100 text-slate-400';
                    else if (code === 'HOL') cellCls = 'bg-amber-50 text-amber-700 font-bold';
                    else if (code) cellCls = 'bg-rose-50 text-rose-700 font-bold';
                    return (
                      <td
                        key={d.isoDate}
                        title={code ? `${r.employeeName} • ${formatDate(d.isoDate)}: ${code}` : formatDate(d.isoDate)}
                        className={`py-1 px-0.5 text-center border-r border-slate-200 font-mono text-[8.5px] ${cellCls}`}
                      >
                        {code === 'OFF' ? '·' : code}
                      </td>
                    );
                  })}
                  <td className="py-1 px-1.5 text-right font-mono font-bold text-slate-900 bg-slate-50">
                    {r.totalLeaveDays > 0 ? fmtNum(r.totalLeaveDays, 1) : '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr className="bg-slate-100 border-t-2 border-slate-900 font-bold text-slate-900">
                <td colSpan={2} className="py-1.5 px-1.5 border-r border-slate-300">
                  DAILY LEAVE HEADCOUNT
                </td>
                {days.map((d) => (
                  <td key={d.isoDate} className="py-1.5 px-0.5 text-center font-mono text-[8.5px] border-r border-slate-300">
                    {dailyTotals[d.isoDate] > 0 ? fmtNum(dailyTotals[d.isoDate], 1) : ''}
                  </td>
                ))}
                <td className="py-1.5 px-1.5 text-right font-mono">{fmtNum(summary.totalLeaveDays, 1)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </CrystalLeaveReportShell>
  );
};

// ===========================================================================
// 7 & 8. PAYROLL ALLOWANCES & DEDUCTION REGISTERS (HR-ALR-01 / HR-DDR-01)
// ===========================================================================

export interface CrystalPayrollComponentRegisterProps {
  initialPeriodId?: string;
  initialCompanyId?: string;
  initialDepartmentId?: string;
  initialIncludeDraft?: boolean;
  initialSearch?: string;
  initialShowKpi?: boolean;
  initialShowSignatures?: boolean;
  onBack?: () => void;
}

const PayrollDynamicRegister: React.FC<
  CrystalPayrollComponentRegisterProps & { mode: 'ALLOWANCES' | 'DEDUCTIONS' }
> = ({
  mode,
  initialPeriodId = '',
  initialCompanyId,
  initialDepartmentId = 'ALL',
  initialIncludeDraft = true,
  initialSearch = '',
  initialShowKpi = true,
  initialShowSignatures = true,
  onBack,
}) => {
  const { authFetch, dbUser } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [periodId, setPeriodId] = useState(initialPeriodId);
  const [companyId, setCompanyId] = useState(initialCompanyId ?? selectedCompanyId ?? '');
  const [departmentId, setDepartmentId] = useState(initialDepartmentId);
  const [includeDraft, setIncludeDraft] = useState(initialIncludeDraft);
  const [search, setSearch] = useState(initialSearch);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isAllow = mode === 'ALLOWANCES';
  const endpoint = isAllow ? '/api/payroll/reports/allowances-register' : '/api/payroll/reports/deduction-register';
  const formCode = isAllow ? 'HR-ALR-01' : 'HR-DDR-01';
  const title = isAllow ? 'Allowances Register' : 'Deduction Register';
  const subtitle = isAllow
    ? 'Component-wise Employee Earnings & Allowances Breakdown Register'
    : 'Component-wise Statutory, Tax, Loan & Attendance Deductions Register';
  const sheetId = isAllow ? 'crystal-allowances-register-print-sheet' : 'crystal-deduction-register-print-sheet';

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (periodId) qs.set('periodId', periodId);
      if (companyId) qs.set('companyId', companyId);
      if (departmentId && departmentId !== 'ALL') qs.set('departmentId', departmentId);
      qs.set('includeDraft', String(includeDraft));
      if (search.trim()) qs.set('search', search.trim());
      const res = await authFetch(`${endpoint}?${qs.toString()}`);
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `Failed to load ${title}.`);
      const json = await res.json();
      setData(json);
      if (!periodId && json?.meta?.periodId) {
        setPeriodId(json.meta.periodId);
      }
    } catch (e: any) {
      setError(e?.message || 'Unable to load report.');
    } finally {
      setLoading(false);
    }
  }, [authFetch, endpoint, title, periodId, companyId, departmentId, includeDraft, search]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const dynCols: Array<{ key: string; label: string }> = data?.columns || [];
  const rows: any[] = data?.rows || [];
  const summary = data?.summary || {};
  const totalsByColumn: Record<string, number> = summary.totalsByColumn || {};
  const companies: LeaveFilterOptionCompany[] = data?.companies || [];
  const departments: LeaveFilterOptionDepartment[] = data?.departments || [];
  const periods: any[] = data?.periods || [];
  const companyName = data?.meta?.companyName || 'All Operating Entities';
  const periodLabel = `${data?.meta?.periodName || '—'}${data?.meta?.sourceStatus ? ` (${data.meta.sourceStatus})` : ''}`;
  const generatedBy = dbUser?.fullName || dbUser?.email || 'HR Officer';

  const kpis: LeaveKpiCard[] = useMemo(() => {
    if (isAllow) {
      return [
        { label: 'Employees', value: fmtNum(summary.employeeCount), tone: 'slate' },
        { label: 'Total Basic Salary', value: `PKR ${fmtMoney(summary.totalBasic)}`, tone: 'blue' },
        { label: 'Total Allowances', value: `PKR ${fmtMoney(summary.totalAllowances)}`, tone: 'emerald' },
        { label: 'Total Gross Earnings', value: `PKR ${fmtMoney(summary.totalGrossEarnings)}`, tone: 'indigo' },
      ];
    }
    return [
      { label: 'Employees', value: fmtNum(summary.employeeCount), tone: 'slate' },
      { label: 'Total Gross Earnings', value: `PKR ${fmtMoney(summary.totalGrossEarnings)}`, tone: 'blue' },
      { label: 'Total Deductions', value: `PKR ${fmtMoney(summary.totalDeductions)}`, tone: 'rose' },
      { label: 'Total Net Payable', value: `PKR ${fmtMoney(summary.totalNetSalary)}`, tone: 'emerald' },
    ];
  }, [isAllow, summary]);

  const handleExportExcel = () => {
    const excelRows = rows.map((r) => {
      const obj: Record<string, any> = {
        '#': r.srNo,
        'Emp Code': r.employeeCode,
        'Employee Name': r.employeeName,
        Department: r.departmentName,
        Designation: r.designationName,
      };
      if (isAllow) {
        obj['Basic Salary'] = r.basicSalary;
      } else {
        obj['Gross Earnings'] = r.grossEarnings;
      }
      for (const c of dynCols) {
        obj[c.label] = Number(r.amounts?.[c.key] || 0);
      }
      if (isAllow) {
        obj['Total Allowances'] = r.totalAllowances;
        obj['Gross Earnings'] = r.grossEarnings;
      } else {
        obj['Total Deductions'] = r.totalDeductions;
        obj['Net Salary'] = r.netSalary;
      }
      return obj;
    });
    saveExcel(title, `${title.replace(/\s+/g, '_')}_${data?.meta?.salaryMonth || todayIso()}`, excelRows);
  };

  const handleExportPdf = async () => {
    const columns: CrystalLeavePdfColumn[] = [
      { header: '#', dataKey: 'srNo', width: 22, align: 'center' },
      { header: 'Code', dataKey: 'employeeCode', width: 50 },
      { header: 'Employee Name', dataKey: 'employeeName', width: 96, bold: true },
      { header: 'Department', dataKey: 'departmentName', width: 78 },
      isAllow
        ? { header: 'Basic', dataKey: 'basicFmt', width: 56, align: 'right' }
        : { header: 'Gross', dataKey: 'grossFmt', width: 56, align: 'right' },
      ...dynCols.map((c) => ({
        header: c.label,
        dataKey: `c_${c.key}`,
        width: 56,
        align: 'right' as const,
      })),
      isAllow
        ? { header: 'Tot Allow.', dataKey: 'totalAllowFmt', width: 62, align: 'right', bold: true }
        : { header: 'Tot Ded.', dataKey: 'totalDedFmt', width: 62, align: 'right', bold: true },
      isAllow
        ? { header: 'Gross Pay', dataKey: 'grossFmt', width: 64, align: 'right', bold: true }
        : { header: 'Net Pay', dataKey: 'netFmt', width: 64, align: 'right', bold: true },
    ];
    const pdfRows = rows.map((r) => {
      const obj: Record<string, any> = {
        srNo: r.srNo,
        employeeCode: r.employeeCode,
        employeeName: r.employeeName,
        departmentName: r.departmentName,
        basicFmt: fmtMoney(r.basicSalary),
        grossFmt: fmtMoney(r.grossEarnings),
        totalAllowFmt: fmtMoney(r.totalAllowances),
        totalDedFmt: fmtMoney(r.totalDeductions),
        netFmt: fmtMoney(r.netSalary),
      };
      for (const c of dynCols) {
        const val = Number(r.amounts?.[c.key] || 0);
        obj[`c_${c.key}`] = val > 0 ? fmtMoney(val) : '—';
      }
      return obj;
    });
    const footerRow: CrystalLeavePdfFooterCell[] = [
      { content: `TOTAL (${rows.length} EMPLOYEES)`, colSpan: 4, align: 'left' },
      { content: fmtMoney(isAllow ? summary.totalBasic : summary.totalGrossEarnings), align: 'right' },
      ...dynCols.map((c) => ({
        content: fmtMoney(totalsByColumn[c.key] || 0),
        align: 'right' as const,
      })),
      { content: fmtMoney(isAllow ? summary.totalAllowances : summary.totalDeductions), align: 'right' },
      { content: fmtMoney(isAllow ? summary.totalGrossEarnings : summary.totalNetSalary), align: 'right' },
    ];
    await exportCrystalLeaveReportToPDF({
      formCode,
      title,
      subtitle,
      companyName,
      periodLabel,
      generatedAt: data?.meta?.generatedAt,
      generatedBy,
      kpis,
      showKpi: initialShowKpi,
      showSignatures: initialShowSignatures,
      columns,
      rows: pdfRows,
      footerRow,
      filename: `${title.replace(/\s+/g, '_')}_${data?.meta?.salaryMonth || todayIso()}.pdf`,
      orientation: 'landscape',
      format: dynCols.length > 6 ? 'a3' : 'a4',
      preparedBySubtitle: 'Payroll & Compensation Officer',
    });
  };

  return (
    <CrystalLeaveReportShell
      sheetId={sheetId}
      formCode={formCode}
      title={title}
      subtitle={subtitle}
      companyName={companyName}
      periodLabel={periodLabel}
      generatedAt={data?.meta?.generatedAt}
      generatedBy={generatedBy}
      icon={
        isAllow ? (
          <DollarSign className="w-4 h-4 text-emerald-700" />
        ) : (
          <TrendingDown className="w-4 h-4 text-rose-700" />
        )
      }
      pdfTitle={title}
      pdfFilenameSuffix={`${title.replace(/\s+/g, '_')}_${data?.meta?.salaryMonth || todayIso()}`}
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
      preparedBySubtitle="Payroll & Compensation Officer"
      kpis={kpis}
      filters={
        <>
          <select value={periodId} onChange={(e) => setPeriodId(e.target.value)} className={inputCls}>
            {periods.map((p) => (
              <option key={p.id} value={p.id}>
                {p.periodName} ({p.salaryMonth})
              </option>
            ))}
          </select>
          <select value={companyId} onChange={(e) => setCompanyId(e.target.value)} className={inputCls}>
            <option value="">All Companies</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>{c.companyName}</option>
            ))}
          </select>
          <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} className={inputCls}>
            <option value="ALL">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.departmentName}</option>
            ))}
          </select>
          <label className="inline-flex items-center gap-1 text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={includeDraft}
              onChange={(e) => setIncludeDraft(e.target.checked)}
            />
            Include Draft Payroll
          </label>
          <input
            type="text"
            placeholder="Search employee, dept..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`${inputCls} min-w-[160px]`}
          />
        </>
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-[10.5px]">
          <thead>
            <tr className="bg-slate-900 text-white uppercase tracking-wide text-[9px]">
              <th className="py-2 px-2 text-center border-r border-slate-700">#</th>
              <th className="py-2 px-2.5 border-r border-slate-700 min-w-[155px]">Employee</th>
              <th className="py-2 px-2 border-r border-slate-700">Department</th>
              <th className="py-2 px-2 text-right border-r border-slate-700">
                {isAllow ? 'Basic Salary' : 'Gross Earnings'}
              </th>
              {dynCols.map((c) => (
                <th key={c.key} className="py-2 px-2 text-right border-r border-slate-700 whitespace-nowrap">
                  {c.label}
                </th>
              ))}
              <th className="py-2 px-2 text-right border-r border-slate-700 bg-slate-800 whitespace-nowrap">
                {isAllow ? 'Total Allowances' : 'Total Deductions'}
              </th>
              <th className="py-2 px-2 text-right bg-slate-800 whitespace-nowrap">
                {isAllow ? 'Gross Earnings' : 'Net Salary'}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6 + dynCols.length} className="py-10 text-center text-slate-500">
                  No calculated or draft payroll records found for the selected period.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.employeeId} className="odd:bg-white even:bg-slate-50/70">
                  <td className="py-1.5 px-2 text-center font-mono text-slate-500 border-r border-slate-200">{r.srNo}</td>
                  <td className="py-1.5 px-2.5 border-r border-slate-200">
                    <div className="font-semibold text-slate-900">{r.employeeName}</div>
                    <div className="text-[9px] font-mono text-slate-500">{r.employeeCode} • {r.designationName}</div>
                  </td>
                  <td className="py-1.5 px-2 border-r border-slate-200 text-slate-700">{r.departmentName}</td>
                  <td className="py-1.5 px-2 text-right font-mono border-r border-slate-200">
                    {fmtMoney(isAllow ? r.basicSalary : r.grossEarnings)}
                  </td>
                  {dynCols.map((c) => {
                    const v = Number(r.amounts?.[c.key] || 0);
                    return (
                      <td key={c.key} className="py-1.5 px-2 text-right font-mono border-r border-slate-200">
                        {v > 0 ? fmtMoney(v) : '—'}
                      </td>
                    );
                  })}
                  <td
                    className={`py-1.5 px-2 text-right font-mono font-bold border-r border-slate-200 ${
                      isAllow ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {fmtMoney(isAllow ? r.totalAllowances : r.totalDeductions)}
                  </td>
                  <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900 bg-slate-50/50">
                    {fmtMoney(isAllow ? r.grossEarnings : r.netSalary)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr className="bg-slate-100 border-t-2 border-slate-900 font-bold text-slate-900">
                <td colSpan={3} className="py-2 px-2.5 border-r border-slate-300">
                  GRAND TOTAL ({rows.length} EMPLOYEES)
                </td>
                <td className="py-2 px-2 text-right font-mono border-r border-slate-300">
                  {fmtMoney(isAllow ? summary.totalBasic : summary.totalGrossEarnings)}
                </td>
                {dynCols.map((c) => (
                  <td key={c.key} className="py-2 px-2 text-right font-mono border-r border-slate-300">
                    {fmtMoney(totalsByColumn[c.key] || 0)}
                  </td>
                ))}
                <td className={`py-2 px-2 text-right font-mono border-r border-slate-300 ${isAllow ? 'text-emerald-800' : 'text-rose-800'}`}>
                  {fmtMoney(isAllow ? summary.totalAllowances : summary.totalDeductions)}
                </td>
                <td className="py-2 px-2 text-right font-mono">
                  {fmtMoney(isAllow ? summary.totalGrossEarnings : summary.totalNetSalary)}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </CrystalLeaveReportShell>
  );
};

export const CrystalAllowancesRegisterView: React.FC<CrystalPayrollComponentRegisterProps> = (props) => (
  <PayrollDynamicRegister mode="ALLOWANCES" {...props} />
);

export const CrystalDeductionRegisterView: React.FC<CrystalPayrollComponentRegisterProps> = (props) => (
  <PayrollDynamicRegister mode="DEDUCTIONS" {...props} />
);
