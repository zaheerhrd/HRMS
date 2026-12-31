import React, { useState, useEffect, useMemo } from 'react';
import {
  Clock,
  AlertTriangle,
  CheckCircle2,
  Building2,
  FileSpreadsheet,
  RefreshCw,
  Info,
  FileText,
  Timer,
  CalendarOff,
  ShieldAlert,
} from 'lucide-react';
import { AttendanceAnalyticsSummary } from '../../types/analytics';
import { GenerateLetterModal } from '../documents/GenerateLetterModal.tsx';
import { buildAbsenteeismOverview } from '../../utils/attendanceAnalyticsSplit';
import { formatDate } from '../../utils/dateUtils';

interface AttendanceAbsenteeismViewProps {
  data: AttendanceAnalyticsSummary | null;
  loading: boolean;
  onRefresh: () => void;
  onExport: () => void;
  initialTab?: 'attendance' | 'absenteeism';
}

export const AttendanceAbsenteeismView: React.FC<AttendanceAbsenteeismViewProps> = ({
  data,
  loading,
  onRefresh,
  onExport,
  initialTab = 'attendance',
}) => {
  const [activeTab, setActiveTab] = useState<'attendance' | 'absenteeism'>(initialTab);
  const [letterModalOpen, setLetterModalOpen] = useState(false);
  const [selectedLetterAction, setSelectedLetterAction] = useState<{
    employeeId: string;
    employeeCode: string;
    fullName: string;
    departmentName: string;
    templateCode: 'SHOW_CAUSE' | 'WARNING';
    incidentSummary: string;
  } | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  const absenteeismOverview = useMemo(() => {
    return buildAbsenteeismOverview({
      unplannedAbsenceRate: data?.unplannedAbsenceRate ?? 0,
      departmentBreakdown: data?.departmentBreakdown ?? [],
      repeatedAbsenteeism: data?.repeatedAbsenteeism ?? [],
      toleranceThreshold: 3.5,
    });
  }, [data]);

  const handleOpenLetterAction = (
    emp: AttendanceAnalyticsSummary['repeatedAbsenteeism'][0],
    templateCode: 'SHOW_CAUSE' | 'WARNING'
  ) => {
    setSelectedLetterAction({
      employeeId: emp.employeeId,
      employeeCode: emp.employeeCode,
      fullName: emp.fullName,
      departmentName: emp.departmentName,
      templateCode,
      incidentSummary: `Unauthorised consecutive absence of ${emp.consecutiveDays} days (Total ${emp.absentDays} unapproved absent days recorded in biometric logs) without prior sanctioned leave or supervisor authorization.`,
    });
    setLetterModalOpen(true);
  };

  if (loading || !data) {
    return (
      <div className="flex flex-col items-center justify-center p-16 text-slate-500">
        <RefreshCw className="w-8 h-8 animate-spin text-blue-600 mb-3" />
        <p className="text-sm font-medium">
          {activeTab === 'absenteeism'
            ? 'Calculating unplanned absenteeism and tolerance benchmarks...'
            : 'Aggregating attendance and punctuality records...'}
        </p>
      </div>
    );
  }

  const exceptionsList = data.frequentExceptions || [];
  const totalWorkingAndLeave =
    (data.presentCount || 0) +
    (data.lateCount || 0) +
    (data.halfDayCount || 0) +
    (data.absentCount || 0) +
    (data.leaveCount || 0);
  const absentSharePct =
    totalWorkingAndLeave > 0 ? Math.round(((data.absentCount || 0) / totalWorkingAndLeave) * 100) : 0;
  const leaveSharePct =
    totalWorkingAndLeave > 0 ? Math.round(((data.leaveCount || 0) / totalWorkingAndLeave) * 100) : 0;
  const attendedSharePct =
    totalWorkingAndLeave > 0
      ? Math.max(0, 100 - absentSharePct - leaveSharePct)
      : 0;

  return (
    <div className="space-y-6">
      {/* Header Bar with Mode Switcher */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-lg font-bold text-slate-900">
              {activeTab === 'attendance'
                ? 'Attendance & Punctuality Analytics'
                : 'Absenteeism & Unplanned Absence Reports'}
            </h2>
            {data.periodStart && data.periodEnd && (
              <span className="text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-medium border border-slate-200 whitespace-nowrap">
                {formatDate(data.periodStart)} to {formatDate(data.periodEnd)}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {activeTab === 'attendance'
              ? 'Shift adherence, on-time attendance rate, total worked hours, late arrivals, and punch exception monitoring.'
              : 'Unplanned absence rate auditing, 3.50% policy threshold hotspots, and chronic absenteeism disciplinary actions.'}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={onRefresh}
            className="p-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 transition-colors shrink-0"
            title="Refresh Attendance Data"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onExport}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-medium transition-colors shadow-sm whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            {activeTab === 'attendance' ? 'Export Attendance Report' : 'Export Absence Report'}
          </button>
        </div>
      </div>

      {activeTab === 'attendance' ? (
        <div className="space-y-6">
          {/* Attendance & Punctuality KPIs */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-medium text-slate-500">Scheduled Shifts</span>
              <div className="text-2xl font-bold text-slate-900 mt-1">{(data.totalScheduled ?? 0).toLocaleString()}</div>
              <div className="text-xs text-slate-500 mt-0.5">
                Off-day worked: {data.offDayWorkedCount || 0}
              </div>
            </div>

            <div className="bg-emerald-50/70 p-4 rounded-xl border border-emerald-200 shadow-sm">
              <span className="text-xs font-medium text-emerald-700">Attendance Rate</span>
              <div className="text-2xl font-bold text-emerald-900 mt-1">{data.attendanceRate ?? 0}%</div>
              <div className="text-xs text-emerald-700 mt-0.5">
                {data.presentCount ?? 0} on-time | {data.lateCount ?? 0} late
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-medium text-amber-600">Late Arrivals</span>
              <div className="text-2xl font-bold text-amber-700 mt-1">{(data.lateCount ?? 0).toLocaleString()}</div>
              <div className="text-xs text-slate-500 mt-0.5">{data.lateRate ?? 0}% Late rate</div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-medium text-blue-600">Total Worked Hours</span>
              <div className="text-2xl font-bold text-blue-900 mt-1">
                {(data.totalWorkedHours ?? 0).toLocaleString()}h
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                Avg {data.avgWorkedHours ?? 0}h / shift
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-medium text-purple-600">Punch & Half-Day Exceptions</span>
              <div className="text-2xl font-bold text-purple-700 mt-1">
                {(data.missingPunchesCount || 0) + (data.halfDayCount || 0)}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                {data.missingPunchesCount ?? 0} missing | {data.halfDayCount ?? 0} half-day
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-medium text-slate-500">Rest Days & Holidays</span>
              <div className="text-2xl font-bold text-slate-800 mt-1">
                {(data.weeklyOffCount || 0) + (data.holidayCount || 0)}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                {data.weeklyOffCount ?? 0} weekly off | {data.holidayCount ?? 0} holiday
              </div>
            </div>
          </div>

          {/* Department Punctuality & Shift Adherence */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <h3 className="font-semibold text-sm text-slate-900 pb-3 border-b border-slate-100 mb-3 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-blue-600" />
                Department Punctuality & Attendance Performance
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                      <th className="py-2 px-3">Department</th>
                      <th className="py-2 px-2 text-right">Scheduled</th>
                      <th className="py-2 px-2 text-right">On-Time</th>
                      <th className="py-2 px-2 text-right">Late</th>
                      <th className="py-2 px-2 text-right">Exceptions</th>
                      <th className="py-2 px-2 text-right">Attendance %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(data.departmentBreakdown || []).length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 px-3 text-center text-slate-400">
                          No processed attendance logs available for this period.
                        </td>
                      </tr>
                    ) : (
                      (data.departmentBreakdown || []).map((dept, index) => {
                        const exceptions = (dept.missingPunches || 0) + (dept.halfDay || 0);
                        return (
                          <tr
                            key={dept.departmentId ? `${dept.departmentId}-${index}` : `${dept.departmentName || 'dept'}-${index}`}
                            className="hover:bg-slate-50/50"
                          >
                            <td className="py-2 px-3 font-medium text-slate-800">{dept.departmentName}</td>
                            <td className="py-2 px-2 text-right text-slate-600">{dept.scheduled}</td>
                            <td className="py-2 px-2 text-right font-medium text-emerald-700">{dept.present}</td>
                            <td className="py-2 px-2 text-right font-medium text-amber-700">{dept.late}</td>
                            <td className="py-2 px-2 text-right text-purple-700">{exceptions}</td>
                            <td className="py-2 px-2 text-right">
                              <span
                                className={`font-semibold ${
                                  dept.attendanceRate >= 90
                                    ? 'text-emerald-600'
                                    : dept.attendanceRate >= 75
                                    ? 'text-amber-600'
                                    : 'text-rose-600'
                                }`}
                              >
                                {dept.attendanceRate}%
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <h3 className="font-semibold text-sm text-slate-900 pb-3 border-b border-slate-100 mb-3 flex items-center gap-2">
                <Clock className="w-4 h-4 text-emerald-600" />
                Shift-wise Attendance & Punctuality Distribution
              </h3>
              <div className="space-y-3">
                {(data.shiftBreakdown || []).length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400">
                    No shift attendance distribution recorded yet.
                  </div>
                ) : (
                  (data.shiftBreakdown || []).map((shift, index) => {
                    const workingCount = shift.present + shift.absent + shift.late + (shift.halfDay || 0);
                    const presentPct =
                      workingCount > 0
                        ? (((shift.present + shift.late) / workingCount) * 100).toFixed(1)
                        : shift.scheduled > 0
                        ? ((shift.present / shift.scheduled) * 100).toFixed(1)
                        : '0';
                    return (
                      <div key={`${shift.shiftName || 'shift'}-${index}`} className="p-3 bg-slate-50/70 border border-slate-100 rounded-lg text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-slate-800">{shift.shiftName}</span>
                          <span className="font-bold text-slate-900">{presentPct}% attendance</span>
                        </div>
                        <div className="w-full bg-slate-200 rounded-full h-1.5 mt-2">
                          <div
                            className="bg-emerald-600 h-1.5 rounded-full"
                            style={{ width: `${Math.min(100, Number(presentPct))}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-500 mt-2">
                          <span>{shift.scheduled} Scheduled</span>
                          <span>
                            {shift.present} On-Time | {shift.late} Late | {shift.halfDay || 0} Half-Day | {shift.absent} Absent
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Late Arrival & Punch Exception Watchlist */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
              <div className="flex items-center gap-2">
                <Timer className="w-4 h-4 text-amber-600" />
                <h3 className="font-semibold text-sm text-slate-900">Late Arrival & Punch Exception Watchlist</h3>
              </div>
              <span className="text-xs text-slate-500 font-medium">Punctuality & biometric punch completeness</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                    <th className="py-2.5 px-3">Emp Code</th>
                    <th className="py-2.5 px-3">Full Name</th>
                    <th className="py-2.5 px-3">Department</th>
                    <th className="py-2.5 px-2 text-right">Late Days</th>
                    <th className="py-2.5 px-2 text-right">Avg Late Delay</th>
                    <th className="py-2.5 px-2 text-right">Missing Punches</th>
                    <th className="py-2.5 px-2 text-right">Half Days</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {exceptionsList.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 px-3 text-center text-slate-400">
                        No late arrivals or punch exceptions recorded for the selected period.
                      </td>
                    </tr>
                  ) : (
                    exceptionsList.map((emp, index) => (
                      <tr key={`${emp.employeeId || emp.employeeCode || 'exc'}-${index}`} className="hover:bg-slate-50/50">
                        <td className="py-2.5 px-3 font-semibold text-slate-900">{emp.employeeCode}</td>
                        <td className="py-2.5 px-3 font-medium text-slate-800">{emp.fullName}</td>
                        <td className="py-2.5 px-3 text-slate-600">{emp.departmentName}</td>
                        <td className="py-2.5 px-2 text-right font-bold text-amber-700">{emp.lateDays}</td>
                        <td className="py-2.5 px-2 text-right text-slate-700">{emp.avgLateMinutes} mins</td>
                        <td className="py-2.5 px-2 text-right font-semibold text-purple-700">{emp.missingPunches}</td>
                        <td className="py-2.5 px-2 text-right text-slate-700">{emp.halfDays}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* CPI Absenteeism Formula & Live Tolerance Benchmark Banner */}
          <div className="bg-amber-50/70 border border-amber-200/80 p-4 rounded-xl text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Info className="w-4 h-4 text-amber-600 mt-0.5 flex-shrink-0" />
              <div>
                <span className="font-semibold text-amber-900">Authoritative CPI Absenteeism Calculation Formula:</span>
                <p className="text-amber-800 mt-0.5 font-mono text-[11px]">
                  Unplanned Absenteeism Rate = (Total Eligible Unplanned Absence Days ÷ Scheduled Working Days) × 100
                </p>
                <p className="text-amber-700 text-[11px] mt-1">
                  * Approved leaves, scheduled weekly offs, and official gazetted holidays are excluded from unplanned absence count. Target tolerance threshold: &le; {absenteeismOverview.toleranceThreshold.toFixed(2)}%.
                </p>
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded text-[11px] font-bold border whitespace-nowrap self-start sm:self-center ${
                absenteeismOverview.exceedsTolerance
                  ? 'bg-rose-100 text-rose-800 border-rose-300'
                  : 'bg-emerald-100 text-emerald-800 border-emerald-300'
              }`}
            >
              {absenteeismOverview.exceedsTolerance
                ? `Above Tolerance (${data.unplannedAbsenceRate}%)`
                : `Within Target (${data.unplannedAbsenceRate}%)`}
            </span>
          </div>

          {/* Absenteeism KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="bg-rose-50/70 p-4 rounded-xl border border-rose-200 shadow-sm">
              <span className="text-xs font-medium text-rose-700">Unplanned Absence Rate</span>
              <div className="text-2xl font-bold text-rose-900 mt-1">{data.unplannedAbsenceRate ?? 0}%</div>
              <div className="text-xs text-rose-700 mt-0.5">
                Target: &le; {absenteeismOverview.toleranceThreshold.toFixed(2)}%
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-medium text-rose-600">Unplanned Absences</span>
              <div className="text-2xl font-bold text-rose-700 mt-1">{(data.absentCount ?? 0).toLocaleString()}</div>
              <div className="text-xs text-slate-500 mt-0.5">Unexcused / no-show shifts</div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-medium text-blue-600">Approved Leaves</span>
              <div className="text-2xl font-bold text-blue-700 mt-1">{(data.leaveCount ?? 0).toLocaleString()}</div>
              <div className="text-xs text-slate-500 mt-0.5">Excluded from absence rate</div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-medium text-amber-600">Flagged Employees</span>
              <div className="text-2xl font-bold text-amber-700 mt-1">{(data.repeatedAbsenteeism || []).length}</div>
              <div className="text-xs text-slate-500 mt-0.5">Recorded absent instances</div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-medium text-slate-600">Peak Absence Streak</span>
              <div className="text-2xl font-bold text-slate-900 mt-1">
                {absenteeismOverview.maxConsecutiveStreak} days
              </div>
              <div className="text-xs text-slate-500 mt-0.5">Longest consecutive absence</div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-medium text-rose-600">Hotspot Departments</span>
              <div className="text-2xl font-bold text-rose-700 mt-1">{absenteeismOverview.hotspotCount}</div>
              <div className="text-xs text-slate-500 mt-0.5">Above 3.50% tolerance</div>
            </div>
          </div>

          {/* Department Absenteeism Hotspots & Absence Composition */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <h3 className="font-semibold text-sm text-slate-900 pb-3 border-b border-slate-100 mb-3 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-600" />
                Department Absenteeism Hotspots & Policy Audit
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                      <th className="py-2 px-3">Department</th>
                      <th className="py-2 px-2 text-right">Scheduled</th>
                      <th className="py-2 px-2 text-right">Absent</th>
                      <th className="py-2 px-2 text-right">Absence Rate</th>
                      <th className="py-2 px-3 text-center">Tolerance Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {absenteeismOverview.hotspotDepartments.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 px-3 text-center text-slate-400">
                          No department absenteeism data available for this period.
                        </td>
                      </tr>
                    ) : (
                      absenteeismOverview.hotspotDepartments.map((dept, index) => (
                        <tr
                          key={dept.departmentId ? `${dept.departmentId}-${index}` : `${dept.departmentName || 'dept'}-${index}`}
                          className="hover:bg-slate-50/50"
                        >
                          <td className="py-2 px-3 font-medium text-slate-800">{dept.departmentName}</td>
                          <td className="py-2 px-2 text-right text-slate-600">{dept.scheduled}</td>
                          <td className="py-2 px-2 text-right font-bold text-rose-700">{dept.absent}</td>
                          <td className="py-2 px-2 text-right">
                            <span
                              className={`font-semibold ${
                                dept.exceedsTolerance ? 'text-rose-600' : 'text-emerald-600'
                              }`}
                            >
                              {dept.unplannedAbsenceRate}%
                            </span>
                          </td>
                          <td className="py-2 px-3 text-center">
                            {dept.exceedsTolerance ? (
                              <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-semibold whitespace-nowrap">
                                Exceeds 3.5%
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-semibold whitespace-nowrap">
                                Within Target
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between">
              <div>
                <h3 className="font-semibold text-sm text-slate-900 pb-3 border-b border-slate-100 mb-4 flex items-center gap-2">
                  <CalendarOff className="w-4 h-4 text-amber-600" />
                  Absence Composition & Leave Impact
                </h3>

                <div className="space-y-4 text-xs">
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="font-medium text-slate-700">Unplanned Absences (Unauthorized / No-Show)</span>
                      <span className="font-bold text-rose-700">
                        {data.absentCount} shifts ({absentSharePct}%)
                      </span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-2">
                      <div
                        className="bg-rose-600 h-2 rounded-full"
                        style={{ width: `${Math.min(100, absentSharePct)}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="font-medium text-slate-700">Approved Leaves (Authorized & Sanctioned)</span>
                      <span className="font-bold text-blue-700">
                        {data.leaveCount} shifts ({leaveSharePct}%)
                      </span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-2">
                      <div
                        className="bg-blue-600 h-2 rounded-full"
                        style={{ width: `${Math.min(100, leaveSharePct)}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="font-medium text-slate-700">Attended Shifts (Present / Late / Half-Day)</span>
                      <span className="font-bold text-emerald-700">
                        {data.presentCount + data.lateCount + data.halfDayCount} shifts ({attendedSharePct}%)
                      </span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-2">
                      <div
                        className="bg-emerald-600 h-2 rounded-full"
                        style={{ width: `${Math.min(100, attendedSharePct)}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-5 p-3.5 rounded-lg bg-slate-50 border border-slate-200 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 block">Unapproved Absent Days (Watchlist)</span>
                  <span className="text-base font-bold text-rose-700 mt-0.5 block">
                    {absenteeismOverview.totalUnapprovedDays} days
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Departments Above Tolerance</span>
                  <span className="text-base font-bold text-slate-900 mt-0.5 block">
                    {absenteeismOverview.hotspotCount} of {absenteeismOverview.hotspotDepartments.length}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Repeated Absenteeism Cases */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                <h3 className="font-semibold text-sm text-slate-900">Repeated & Consecutive Absenteeism Tracker</h3>
              </div>
              <span className="text-xs text-rose-700 font-medium">Flagged for supervisory review</span>
            </div>

            {successBanner && (
              <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 text-xs flex items-center justify-between gap-2 shadow-xs">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="font-medium">{successBanner}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSuccessBanner(null)}
                  className="text-emerald-700 hover:text-emerald-900 font-bold text-xs p-1"
                >
                  ✕
                </button>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                    <th className="py-2.5 px-3">Emp Code</th>
                    <th className="py-2.5 px-3">Full Name</th>
                    <th className="py-2.5 px-3">Department</th>
                    <th className="py-2.5 px-2 text-right">Total Absent Days</th>
                    <th className="py-2.5 px-2 text-right">Max Consecutive</th>
                    <th className="py-2.5 px-2 text-right">Unapproved</th>
                    <th className="py-2.5 px-3 text-center">HR Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data.repeatedAbsenteeism || []).length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 px-3 text-center text-slate-400">
                        No repeated or consecutive absenteeism cases recorded in this period.
                      </td>
                    </tr>
                  ) : (
                    (data.repeatedAbsenteeism || []).map((emp, index) => (
                      <tr key={`${emp.employeeId || emp.employeeCode || 'absent'}-${index}`} className="hover:bg-slate-50/50">
                        <td className="py-2.5 px-3 font-semibold text-slate-900">{emp.employeeCode}</td>
                        <td className="py-2.5 px-3 font-medium text-slate-800">{emp.fullName}</td>
                        <td className="py-2.5 px-3 text-slate-600">{emp.departmentName}</td>
                        <td className="py-2.5 px-2 text-right font-bold text-rose-700">{emp.absentDays} days</td>
                        <td className="py-2.5 px-2 text-right font-medium text-slate-700">{emp.consecutiveDays} days</td>
                        <td className="py-2.5 px-2 text-right font-semibold text-amber-700">{emp.unapprovedDays} days</td>
                        <td className="py-2 px-3 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenLetterAction(emp, 'SHOW_CAUSE')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 transition-colors shadow-2xs cursor-pointer whitespace-nowrap"
                              title={`Issue Show Cause Notice for ${emp.fullName} (${emp.employeeCode})`}
                            >
                              <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
                              <span>Show Cause</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenLetterAction(emp, 'WARNING')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold bg-rose-50 hover:bg-rose-100 text-rose-900 border border-rose-300 transition-colors shadow-2xs cursor-pointer whitespace-nowrap"
                              title={`Issue Warning Letter for ${emp.fullName} (${emp.employeeCode})`}
                            >
                              <FileText className="w-3 h-3 text-rose-600 shrink-0" />
                              <span>Warning Letter</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Generate Letter Modal (Show Cause Notice / Warning Letter) */}
      {letterModalOpen && selectedLetterAction && (
        <GenerateLetterModal
          onClose={() => {
            setLetterModalOpen(false);
            setSelectedLetterAction(null);
          }}
          onSuccess={(newDoc) => {
            setLetterModalOpen(false);
            const letterTitle = selectedLetterAction.templateCode === 'SHOW_CAUSE' ? 'Show Cause Notice' : 'Written Warning Letter';
            const docRef = newDoc.documentReference || (newDoc as any).referenceNumber || newDoc.id;
            setSuccessBanner(
              `Official ${letterTitle} generated successfully for ${selectedLetterAction.fullName} (${selectedLetterAction.employeeCode}) [Ref: ${docRef}]. View or download it in Employee Documents → 5. Official Letters Studio.`
            );
            setSelectedLetterAction(null);
            setTimeout(() => setSuccessBanner(null), 8000);
          }}
          preselectedEmployeeId={selectedLetterAction.employeeId}
          initialTemplateCode={selectedLetterAction.templateCode}
          initialMisconductType="Unauthorised Absence / Habitual Absenteeism"
          initialIncidentSummary={selectedLetterAction.incidentSummary}
        />
      )}
    </div>
  );
};
