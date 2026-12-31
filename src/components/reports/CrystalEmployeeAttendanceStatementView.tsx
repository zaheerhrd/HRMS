import React, { useState, useEffect, useCallback } from 'react';
import { ReportPdfDownloadButton } from './ReportPdfDownloadButton';
import * as XLSX from '../../utils/excelAdapter.ts';
import {
  ArrowLeft,
  Download,
  Printer,
  RefreshCw,
  Building2,
  AlertCircle,
  Loader2,
  Filter,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  type AttendanceStatementDayRow,
  type AttendanceStatementSummary,
  buildAttendanceStatementDetailMatrix,
  buildAttendanceStatementSummaryMatrix,
} from '../../utils/employeeAttendanceStatementReport';

interface StatementPayload {
  meta: {
    formCode: string;
    title: string;
    fromDate: string;
    toDate: string;
    companyId: string | null;
    companyName: string;
    generatedAt: string;
  };
  companies: { id: string; companyName: string; companyCode?: string }[];
  employees: { id: string; employeeId: string; fullName: string; departmentName: string }[];
  employee: {
    id: string;
    employeeId: string;
    fullName: string;
    companyName: string | null;
    departmentName: string | null;
    designationName: string | null;
    locationName: string | null;
    shiftName: string | null;
    joiningDate: string | null;
    employmentStatus: string | null;
  } | null;
  rows: AttendanceStatementDayRow[];
  summary: AttendanceStatementSummary;
}

export interface CrystalEmployeeAttendanceStatementViewProps {
  initialCompanyId?: string;
  initialEmployeeId?: string;
  initialFromDate?: string;
  initialToDate?: string;
  initialShowKpi?: boolean;
  initialShowSignatures?: boolean;
  onBack?: () => void;
}

function getDefaultRange() {
  const now = new Date();
  return {
    from: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString().slice(0, 10),
    to: now.toISOString().slice(0, 10),
  };
}

const STATUS_STYLE: Record<string, string> = {
  PRESENT: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  LATE: 'bg-amber-50 text-amber-800 border-amber-200',
  ABSENT: 'bg-red-50 text-red-700 border-red-200',
  ON_LEAVE: 'bg-blue-50 text-blue-700 border-blue-200',
  HALF_DAY: 'bg-orange-50 text-orange-700 border-orange-200',
  MISSING_PUNCH: 'bg-rose-50 text-rose-700 border-rose-200',
  INCOMPLETE: 'bg-rose-50 text-rose-700 border-rose-200',
  HOLIDAY: 'bg-slate-100 text-slate-700 border-slate-300',
  WEEKLY_OFF: 'bg-slate-100 text-slate-600 border-slate-200',
};

export const CrystalEmployeeAttendanceStatementView: React.FC<CrystalEmployeeAttendanceStatementViewProps> = ({
  initialCompanyId = '',
  initialEmployeeId = '',
  initialFromDate,
  initialToDate,
  initialShowKpi = true,
  initialShowSignatures = true,
  onBack,
}) => {
  const { authFetch, currentUser } = useAuth();
  const def = getDefaultRange();
  const [companyId, setCompanyId] = useState(initialCompanyId);
  const [employeeId, setEmployeeId] = useState(initialEmployeeId);
  const [fromDate, setFromDate] = useState(initialFromDate || def.from);
  const [toDate, setToDate] = useState(initialToDate || def.to);
  const [data, setData] = useState<StatementPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (companyId) qs.set('companyId', companyId);
      if (employeeId) qs.set('employeeId', employeeId);
      if (fromDate) qs.set('fromDate', fromDate);
      if (toDate) qs.set('toDate', toDate);

      const res = await authFetch(`/api/attendance/reports/employee-statement?${qs.toString()}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to load Employee-wise Attendance Statement');
      }
      const payload: StatementPayload = await res.json();
      setData(payload);
    } catch (err: any) {
      setError(err?.message || 'Unable to load statement');
    } finally {
      setLoading(false);
    }
  }, [authFetch, companyId, employeeId, fromDate, toDate]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleExportExcel = () => {
    if (!data || !data.employee) return;
    const companyTitle = data.meta.companyName || 'Consolidated Packaging Industries Ltd.';
    const subtitle = `Attendance Statement — ${data.employee.employeeId} ${data.employee.fullName} | ${data.meta.fromDate} to ${data.meta.toDate}`;

    const detailMatrix = buildAttendanceStatementDetailMatrix(companyTitle, subtitle, data.rows, data.summary);
    const summaryMatrix = buildAttendanceStatementSummaryMatrix(companyTitle, subtitle, data.summary);

    const wb = XLSX.utils.book_new();
    const wsDetail = XLSX.utils.aoa_to_sheet(detailMatrix);
    wsDetail['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 11 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 11 } },
    ];
    wsDetail['!cols'] = [
      { wch: 6 }, { wch: 12 }, { wch: 12 }, { wch: 14 }, { wch: 10 }, { wch: 10 },
      { wch: 14 }, { wch: 11 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 24 },
    ];
    XLSX.utils.book_append_sheet(wb, wsDetail, 'Daily Statement');

    const wsSummary = XLSX.utils.aoa_to_sheet(summaryMatrix);
    wsSummary['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 1 } },
    ];
    wsSummary['!cols'] = [{ wch: 28 }, { wch: 14 }];
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

    XLSX.writeFile(wb, `Attendance_Statement_${data.employee.employeeId}_${data.meta.fromDate}_${data.meta.toDate}.xlsx`);
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <div className="sticky top-0 z-20 bg-white border-b border-slate-200 px-4 py-3 print:hidden">
        <div className="max-w-[1400px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {onBack && (
              <button
                onClick={onBack}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>
            )}
            <div className="flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-slate-700" />
              <span className="text-sm font-semibold text-slate-900">Employee-wise Attendance Statement</span>
              <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                HR-EAS-01
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={fetchData}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              onClick={handleExportExcel}
              disabled={!data || !data.employee}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-800 bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              Export Excel
            </button>
            <ReportPdfDownloadButton
              targetId="crystal-employee-attendance-statement-print-sheet"
              title="Employee_Attendance_Statement"
              filenameSuffix={data?.employee ? `${data.employee.employeeId}_${fromDate}_to_${toDate}` : `${fromDate}_to_${toDate}`}
              companyName={data?.meta?.companyName || 'Continental Plastic Industries (Pvt) Ltd.'}
              orientation="portrait"
              disabled={!data || !data.employee}
            />
            <button
              onClick={() => window.print()}
              disabled={!data}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              Print A4
            </button>
          </div>
        </div>

        <div className="max-w-[1400px] mx-auto mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs">
          <Filter className="w-3.5 h-3.5 text-slate-400 mr-1" />
          <select
            value={companyId}
            onChange={(e) => {
              setCompanyId(e.target.value);
              setEmployeeId('');
            }}
            className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800"
          >
            <option value="">All Companies</option>
            {(data?.companies || []).map((c) => (
              <option key={c.id} value={c.id}>{c.companyName}</option>
            ))}
          </select>
          <select
            value={
              data?.employee?.id && (data.employees || []).some((e) => e.id === data.employee!.id)
                ? data.employee.id
                : employeeId
            }
            onChange={(e) => setEmployeeId(e.target.value)}
            aria-label="Employee"
            className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800 min-w-[240px]"
          >
            {(data?.employees || []).map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.employeeId} — {emp.fullName}{emp.departmentName ? ` (${emp.departmentName})` : ''}
              </option>
            ))}
          </select>
          <label className="inline-flex items-center gap-1.5 text-slate-600">
            From
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 text-slate-600">
            To
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800"
            />
          </label>
        </div>
      </div>

      <div className="p-4 sm:p-6 print:p-0">
        {loading && !data ? (
          <div className="max-w-[1400px] mx-auto bg-white rounded-lg border border-slate-200 p-16 text-center">
            <Loader2 className="w-6 h-6 animate-spin text-slate-500 mx-auto mb-2" />
            <p className="text-sm text-slate-600">Generating Attendance Statement...</p>
          </div>
        ) : error ? (
          <div className="max-w-[1400px] mx-auto bg-white rounded-lg border border-red-200 p-10 text-center">
            <AlertCircle className="w-6 h-6 text-red-600 mx-auto mb-2" />
            <p className="text-sm text-red-700 font-medium">{error}</p>
          </div>
        ) : data ? (
          <div
            id="crystal-employee-attendance-statement-print-sheet"
            className="max-w-[794px] mx-auto bg-white border border-slate-300 shadow-sm print:shadow-none print:border-0 print:max-w-none print:w-full"
          >
            <div className="px-5 py-3.5 border-b-2 border-slate-900 flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5 text-[10px] text-slate-500 uppercase tracking-wider font-semibold">
                  <Building2 className="w-3 h-3" />
                  {data.meta.companyName}
                </div>
                <h1 className="text-base font-bold text-slate-900 tracking-tight mt-0.5">
                  Employee-wise Attendance Statement
                </h1>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Period: {data.meta.fromDate} to {data.meta.toDate}
                </p>
              </div>
              <div className="text-right text-[10px] text-slate-600 font-mono">
                <div className="font-bold text-slate-900">Form: {data.meta.formCode}</div>
                <div>Generated: {new Date(data.meta.generatedAt).toLocaleString()}</div>
                <div>By: {currentUser?.fullName || 'HR Officer'}</div>
              </div>
            </div>

            {data.employee && (
              <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 grid grid-cols-3 gap-x-4 gap-y-2 text-[11px]">
                <div>
                  <div className="text-[10px] uppercase text-slate-500 font-semibold">Employee ID</div>
                  <div className="font-mono font-bold text-slate-900">{data.employee.employeeId}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-500 font-semibold">Full Name</div>
                  <div className="font-semibold text-slate-900">{data.employee.fullName}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-500 font-semibold">Department</div>
                  <div className="text-slate-800">{data.employee.departmentName || '—'}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-500 font-semibold">Designation</div>
                  <div className="text-slate-800">{data.employee.designationName || '—'}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-500 font-semibold">Location</div>
                  <div className="text-slate-800">{data.employee.locationName || '—'}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-500 font-semibold">Default Shift</div>
                  <div className="text-slate-800">{data.employee.shiftName || 'General'}</div>
                </div>
              </div>
            )}

            {initialShowKpi && (
              <div className="grid grid-cols-9 border-b border-slate-200 divide-x divide-slate-200 text-center">
                <div className="px-1 py-2">
                  <div className="text-[9px] uppercase text-emerald-700 font-semibold">Present</div>
                  <div className="text-sm font-bold font-mono text-emerald-700">{data.summary.presentDays}</div>
                </div>
                <div className="px-1 py-2">
                  <div className="text-[9px] uppercase text-red-700 font-semibold">Absent</div>
                  <div className="text-sm font-bold font-mono text-red-700">{data.summary.absentDays}</div>
                </div>
                <div className="px-1 py-2">
                  <div className="text-[9px] uppercase text-amber-700 font-semibold">Late</div>
                  <div className="text-sm font-bold font-mono text-amber-700">{data.summary.lateDays}</div>
                </div>
                <div className="px-1 py-2">
                  <div className="text-[9px] uppercase text-orange-700 font-semibold">Early</div>
                  <div className="text-sm font-bold font-mono text-orange-700">{data.summary.earlyOutDays}</div>
                </div>
                <div className="px-1 py-2">
                  <div className="text-[9px] uppercase text-blue-700 font-semibold">Leave</div>
                  <div className="text-sm font-bold font-mono text-blue-700">{data.summary.leaveDays}</div>
                </div>
                <div className="px-1 py-2">
                  <div className="text-[9px] uppercase text-slate-600 font-semibold">Off/Hol</div>
                  <div className="text-sm font-bold font-mono text-slate-800">{data.summary.holidayOffDays}</div>
                </div>
                <div className="px-1 py-2">
                  <div className="text-[9px] uppercase text-rose-700 font-semibold">Missing</div>
                  <div className="text-sm font-bold font-mono text-rose-700">{data.summary.missingPunchDays}</div>
                </div>
                <div className="px-1 py-2">
                  <div className="text-[9px] uppercase text-slate-600 font-semibold">Wrk Hrs</div>
                  <div className="text-sm font-bold font-mono text-slate-900">{data.summary.totalWorkedHours.toFixed(2)}</div>
                </div>
                <div className="px-1 py-2">
                  <div className="text-[9px] uppercase text-slate-600 font-semibold">OT Min</div>
                  <div className="text-sm font-bold font-mono text-slate-900">{data.summary.totalOvertimeMinutes}</div>
                </div>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-[9.5px] border-collapse">
                <thead>
                  <tr className="bg-slate-900 text-white uppercase tracking-wide text-[8.5px]">
                    <th className="px-1 py-1.5 text-center border-r border-slate-700 w-7">Sr</th>
                    <th className="px-1.5 py-1.5 text-center border-r border-slate-700 whitespace-nowrap">Date</th>
                    <th className="px-1 py-1.5 text-left border-r border-slate-700">Day</th>
                    <th className="px-1.5 py-1.5 text-left border-r border-slate-700">Shift</th>
                    <th className="px-1 py-1.5 text-center border-r border-slate-700 whitespace-nowrap">In</th>
                    <th className="px-1 py-1.5 text-center border-r border-slate-700 whitespace-nowrap">Out</th>
                    <th className="px-1.5 py-1.5 text-left border-r border-slate-700">Status</th>
                    <th className="px-1 py-1.5 text-right border-r border-slate-700 whitespace-nowrap">Hrs</th>
                    <th className="px-1 py-1.5 text-right border-r border-slate-700 whitespace-nowrap">Late</th>
                    <th className="px-1 py-1.5 text-right border-r border-slate-700 whitespace-nowrap">Early</th>
                    <th className="px-1 py-1.5 text-right border-r border-slate-700 whitespace-nowrap">OT</th>
                    <th className="px-1.5 py-1.5 text-left">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {data.rows.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="px-4 py-8 text-center text-slate-500 text-xs">
                        No attendance logs found for the selected employee and date range.
                      </td>
                    </tr>
                  ) : (
                    data.rows.map((r) => (
                      <tr key={r.attendanceDate} className="hover:bg-slate-50">
                        <td className="px-1 py-1 text-center font-mono text-slate-500 border-r border-slate-200">{r.srNo}</td>
                        <td className="px-1.5 py-1 text-center font-mono text-slate-900 border-r border-slate-200 whitespace-nowrap">{r.attendanceDate}</td>
                        <td className="px-1 py-1 text-slate-700 border-r border-slate-200 whitespace-nowrap">{String(r.dayName || '').slice(0, 3)}</td>
                        <td className="px-1.5 py-1 text-slate-600 border-r border-slate-200 whitespace-nowrap">{r.shiftLabel}</td>
                        <td className="px-1 py-1 text-center font-mono text-slate-900 border-r border-slate-200 whitespace-nowrap">{r.checkIn || '—'}</td>
                        <td className="px-1 py-1 text-center font-mono text-slate-900 border-r border-slate-200 whitespace-nowrap">{r.checkOut || '—'}</td>
                        <td className="px-1.5 py-1 border-r border-slate-200 whitespace-nowrap">
                          <span className={`inline-block px-1 py-0.5 rounded border text-[8.5px] font-semibold ${STATUS_STYLE[r.status] || 'bg-slate-100 text-slate-700 border-slate-200'}`}>
                            {r.statusLabel}
                          </span>
                        </td>
                        <td className="px-1 py-1 text-right font-mono text-slate-800 border-r border-slate-200 whitespace-nowrap">{r.workedHours > 0 ? r.workedHours.toFixed(2) : '—'}</td>
                        <td className={`px-1 py-1 text-right font-mono border-r border-slate-200 whitespace-nowrap ${r.lateMinutes > 0 ? 'text-amber-700 font-semibold' : 'text-slate-400'}`}>
                          {r.lateMinutes > 0 ? r.lateMinutes : '—'}
                        </td>
                        <td className={`px-1 py-1 text-right font-mono border-r border-slate-200 whitespace-nowrap ${r.earlyMinutes > 0 ? 'text-orange-700 font-semibold' : 'text-slate-400'}`}>
                          {r.earlyMinutes > 0 ? r.earlyMinutes : '—'}
                        </td>
                        <td className={`px-1 py-1 text-right font-mono border-r border-slate-200 whitespace-nowrap ${r.overtimeMinutes > 0 ? 'text-emerald-700 font-semibold' : 'text-slate-400'}`}>
                          {r.overtimeMinutes > 0 ? r.overtimeMinutes : '—'}
                        </td>
                        <td className="px-1.5 py-1 text-slate-600">{r.remarks || '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
                {data.rows.length > 0 && (
                  <tfoot>
                    <tr className="bg-slate-100 font-bold text-slate-900 border-t-2 border-slate-800">
                      <td colSpan={7} className="px-2 py-1.5 text-right uppercase tracking-wider text-[9px] border-r border-slate-300">
                        Total ({data.summary.totalDays} Days)
                      </td>
                      <td className="px-1 py-1.5 text-right font-mono border-r border-slate-300">{data.summary.totalWorkedHours.toFixed(2)}</td>
                      <td className="px-1 py-1.5 text-right font-mono border-r border-slate-300">{data.summary.totalLateMinutes}</td>
                      <td className="px-1 py-1.5 text-right font-mono border-r border-slate-300">{data.summary.totalEarlyMinutes}</td>
                      <td className="px-1 py-1.5 text-right font-mono border-r border-slate-300">{data.summary.totalOvertimeMinutes}</td>
                      <td className="px-1.5 py-1.5"></td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>

            {initialShowSignatures && (
              <div className="px-5 pt-8 pb-4 border-t border-slate-300 grid grid-cols-3 gap-6 text-[10px] text-slate-700 pdf-avoid-break">
                <div className="border-t border-slate-400 pt-1.5">
                  <div className="font-semibold text-slate-900">Employee Acknowledgement</div>
                  <div className="text-slate-500">Signature & Date</div>
                </div>
                <div className="border-t border-slate-400 pt-1.5">
                  <div className="font-semibold text-slate-900">Prepared By</div>
                  <div className="text-slate-500">Timekeeping / Attendance Officer</div>
                </div>
                <div className="border-t border-slate-400 pt-1.5">
                  <div className="font-semibold text-slate-900">Approved By</div>
                  <div className="text-slate-500">Manager Human Resources</div>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>

      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 8mm;
          }
          body {
            background: white !important;
          }
        }
      `}</style>
    </div>
  );
};
