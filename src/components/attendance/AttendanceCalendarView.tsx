import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { DailyAttendanceRecord } from '../../types/attendance.ts';
import { Modal } from '../common/Modal.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Filter,
  Users,
  Clock,
  Sparkles,
  Info,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const AttendanceCalendarView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [currentDate, setCurrentDate] = useState(new Date());
  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('');
  const [records, setRecords] = useState<DailyAttendanceRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedDayRecord, setSelectedDayRecord] = useState<DailyAttendanceRecord | null>(null);
  const [recalculating, setRecalculating] = useState(false);
  const [overrideStatus, setOverrideStatus] = useState<string>('ABSENT');
  const [overrideReason, setOverrideReason] = useState<string>('');
  const [overrideSaving, setOverrideSaving] = useState<boolean>(false);
  const [overrideError, setOverrideError] = useState<string | null>(null);
  const [overrideSuccess, setOverrideSuccess] = useState<string | null>(null);

  // Month navigation
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const firstDayOfMonth = new Date(year, month, 1);
  const lastDayOfMonth = new Date(year, month + 1, 0);

  const startDay = firstDayOfMonth.getDay(); // 0 is Sunday
  const daysInMonth = lastDayOfMonth.getDate();

  const dateFromStr = `${year}-${String(month + 1).padStart(2, '0')}-01`;
  const dateToStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;

  // Time formatter: formats 24-hr time as 12-hr AM/PM for clean readability
  const formatTimeDisplay = (time?: string | null) => {
    if (!time) return '—';
    const clean = time.trim();
    if (/am|pm/i.test(clean)) return clean;
    const match = clean.match(/^(\d{1,2}):(\d{2})/);
    if (!match) return clean;
    let h = parseInt(match[1], 10);
    const m = match[2];
    const ampm = h >= 12 ? 'pm' : 'am';
    h = h % 12 || 12;
    return `${String(h).padStart(2, '0')}:${m} ${ampm}`;
  };

  const fetchMonthAttendance = async () => {
    if (!selectedEmployeeId) return;
    try {
      setLoading(true);
      const compParam = selectedCompany ? `companyId=${selectedCompany.id}&` : '';
      const res = await authFetch(
        `/api/attendance/daily?${compParam}employeeId=${selectedEmployeeId}&dateFrom=${dateFromStr}&dateTo=${dateToStr}`
      );
      if (res.ok) {
        const data = await res.json();
        setRecords(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Error fetching monthly calendar:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleRecalculateMonth = async () => {
    if (!selectedEmployeeId || recalculating) return;
    try {
      setRecalculating(true);
      const res = await authFetch('/api/attendance/daily/recalculate-range', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId: selectedEmployeeId,
          dateFrom: dateFromStr,
          dateTo: dateToStr,
        }),
      });
      if (res.ok) {
        await fetchMonthAttendance();
      }
    } catch (err) {
      console.error('Error recalculating month attendance:', err);
    } finally {
      setRecalculating(false);
    }
  };

  const openDayDetails = (rec: DailyAttendanceRecord) => {
    setSelectedDayRecord(rec);
    const cur = String(rec.attendanceStatus || '').toUpperCase();
    setOverrideStatus(
      cur === 'WEEKLY_OFF' || cur === 'HOLIDAY' || cur === 'SCHEDULED' ? 'ABSENT' : cur || 'ABSENT'
    );
    setOverrideReason('');
    setOverrideError(null);
    setOverrideSuccess(null);
  };

  const handleManualStatusOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDayRecord || overrideSaving) return;
    try {
      setOverrideSaving(true);
      setOverrideError(null);
      setOverrideSuccess(null);
      const res = await authFetch('/api/attendance/daily/manual-status', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId: selectedDayRecord.employeeId,
          attendanceDate: selectedDayRecord.attendanceDate,
          attendanceStatus: overrideStatus,
          reason: overrideReason.trim() || `Manual HR override to ${overrideStatus}`,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setOverrideError(data.error || 'Failed to update attendance status.');
        return;
      }
      setOverrideSuccess(data.message || `Updated to ${overrideStatus}.`);
      setSelectedDayRecord({
        ...selectedDayRecord,
        attendanceStatus: overrideStatus as DailyAttendanceRecord['attendanceStatus'],
        attendanceSource: 'MANUAL',
        remarks: overrideReason.trim() || `Manual HR override to ${overrideStatus}`,
        workedHours:
          overrideStatus === 'ABSENT' ||
          overrideStatus === 'NOT_SCHEDULED' ||
          overrideStatus === 'WEEKLY_OFF' ||
          overrideStatus === 'HOLIDAY'
            ? '0.00'
            : selectedDayRecord.workedHours,
        actualIn:
          overrideStatus === 'ABSENT' ||
          overrideStatus === 'NOT_SCHEDULED' ||
          overrideStatus === 'WEEKLY_OFF' ||
          overrideStatus === 'HOLIDAY'
            ? null
            : selectedDayRecord.actualIn,
        actualOut:
          overrideStatus === 'ABSENT' ||
          overrideStatus === 'NOT_SCHEDULED' ||
          overrideStatus === 'WEEKLY_OFF' ||
          overrideStatus === 'HOLIDAY'
            ? null
            : selectedDayRecord.actualOut,
      });
      await fetchMonthAttendance();
    } catch (err: any) {
      setOverrideError(err?.message || 'Network error updating status.');
    } finally {
      setOverrideSaving(false);
    }
  };

  // Load employee list
  useEffect(() => {
    const fetchEmployees = async () => {
      try {
        const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
        const res = await authFetch(`/api/employees${compParam}`);
        if (res.ok) {
          const data = await res.json();
          const emps = Array.isArray(data) ? data : data.employees || [];
          setEmployeesList(emps);
          setSelectedEmployeeId((prev) =>
            prev && emps.some((e: any) => e.id === prev) ? prev : emps[0]?.id || ''
          );
        }
      } catch (err) {
        console.error('Error fetching employees:', err);
      }
    };
    fetchEmployees();
  }, [selectedCompany]);

  // Load attendance records for selected employee in the current month
  useEffect(() => {
    fetchMonthAttendance();
  }, [selectedCompany, selectedEmployeeId, dateFromStr, dateToStr]);

  const prevMonth = () => setCurrentDate(new Date(year, month - 1, 1));
  const nextMonth = () => setCurrentDate(new Date(year, month + 1, 1));

  // Build mapping from date string to record (normalizing key to YYYY-MM-DD)
  const recordMap = new Map<string, DailyAttendanceRecord>();
  records.forEach((r) => {
    if (r.attendanceDate) {
      const key = String(r.attendanceDate).split('T')[0];
      recordMap.set(key, r);
    }
  });

  const getStatusColor = (status?: string) => {
    switch (status) {
      case 'PRESENT':
        return 'bg-emerald-50 text-emerald-800 border-emerald-200';
      case 'LATE':
        return 'bg-amber-50 text-amber-800 border-amber-200';
      case 'HALF_DAY':
        return 'bg-purple-50 text-purple-800 border-purple-200';
      case 'ABSENT':
        return 'bg-rose-50 text-rose-800 border-rose-200';
      case 'ON_LEAVE':
        return 'bg-blue-50 text-blue-800 border-blue-200';
      case 'HOLIDAY':
      case 'HOLIDAY_WORKED':
        return 'bg-cyan-50 text-cyan-800 border-cyan-200';
      case 'WEEKLY_OFF':
        return 'bg-slate-100/90 text-slate-700 border-slate-300 shadow-2xs';
      case 'OFF_DAY_WORKED':
        return 'bg-amber-50 text-amber-900 border-amber-300 font-semibold shadow-2xs';
      case 'MISSING_PUNCH':
        return 'bg-orange-50 text-orange-800 border-orange-200';
      case 'SCHEDULED':
        return 'bg-indigo-50/60 text-indigo-700 border-indigo-200';
      case 'NOT_SCHEDULED':
        return 'bg-slate-50 text-slate-400 border-slate-200/80';
      default:
        return 'bg-slate-50 text-slate-400 border-slate-100';
    }
  };

  // Monthly stats
  // Monthly stats (accounting for 0.5d Half-Day worked vs 0.5d Leave vs 0.5d Unpaid Absence)
  const formatDayCount = (val: number) => Number(val.toFixed(1));
  const presentCount = formatDayCount(
    records.reduce((acc, r) => {
      if (['PRESENT', 'LATE', 'OFF_DAY_WORKED', 'HOLIDAY_WORKED'].includes(r.attendanceStatus)) return acc + 1;
      if (r.attendanceStatus === 'HALF_DAY') return acc + 0.5;
      return acc;
    }, 0)
  );
  const lateCount = records.filter((r) => r.isLate).length;
  const absentCount = formatDayCount(
    records.reduce((acc, r) => {
      if (r.attendanceStatus === 'ABSENT') return acc + 1;
      if (r.attendanceStatus === 'HALF_DAY' && !r.isLeave) return acc + 0.5;
      return acc;
    }, 0)
  );
  const leaveCount = formatDayCount(
    records.reduce((acc, r) => {
      if (r.attendanceStatus === 'ON_LEAVE') return acc + 1;
      if (r.attendanceStatus === 'HALF_DAY' && r.isLeave) return acc + 0.5;
      return acc;
    }, 0)
  );
  const weeklyOffCount = records.filter((r) => r.attendanceStatus === 'WEEKLY_OFF' || ((r as any).isWeeklyOff && r.attendanceStatus !== 'OFF_DAY_WORKED' && r.attendanceStatus !== 'NOT_SCHEDULED')).length;
  const offDayWorkedCount = records.filter((r) => r.attendanceStatus === 'OFF_DAY_WORKED').length;
  const totalWorkedHrs = records.reduce((acc, r) => acc + Number(r.workedHours || 0), 0).toFixed(1);
  const totalOtHrs = records.reduce((acc, r) => acc + Number(r.overtimeHours || 0), 0).toFixed(1);

  return (
    <div className="space-y-5">
      {/* Controls Bar */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-slate-800">Monthly Attendance Calendar</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Visualize individual and departmental schedule adherence, shifts, worked hours, and absences.
          </p>
        </div>

        <div className="flex flex-wrap lg:flex-nowrap items-center gap-2.5 shrink-0">
          {/* Employee Selector */}
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-semibold text-slate-600 whitespace-nowrap">Employee:</span>
            <div className="w-60">
              <EmployeeSearchSelect
                employees={employeesList}
                value={selectedEmployeeId}
                onChange={(val) => setSelectedEmployeeId(val)}
                placeholder="Search ID or name..."
                includeInactive
                size="sm"
              />
            </div>
          </div>

          {/* Month Navigator - Fixed width so Prev/Next arrows and adjacent buttons never shift */}
          <div className="flex items-center bg-slate-100 p-1 rounded-lg border border-slate-200 shrink-0">
            <button
              onClick={prevMonth}
              aria-label="Previous Month"
              className="p-1 text-slate-600 hover:text-slate-900 hover:bg-white rounded transition-colors cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="w-[132px] text-center px-1 text-xs font-bold text-slate-800 whitespace-nowrap select-none">
              {currentDate.toLocaleString('default', { month: 'long', year: 'numeric' })}
            </span>
            <button
              onClick={nextMonth}
              aria-label="Next Month"
              className="p-1 text-slate-600 hover:text-slate-900 hover:bg-white rounded transition-colors cursor-pointer shrink-0"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Recalculate Month Button */}
          <button
            onClick={handleRecalculateMonth}
            disabled={recalculating || !selectedEmployeeId}
            className="flex items-center justify-center gap-1.5 min-w-[144px] px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold rounded-lg border border-indigo-200 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            title="Recalculate and synchronize monthly attendance and rest days against shift rules"
          >
            <Sparkles className={`w-3.5 h-3.5 shrink-0 ${recalculating ? 'animate-spin text-indigo-600' : 'text-indigo-600'}`} />
            <span>{recalculating ? 'Syncing...' : 'Recalculate Month'}</span>
          </button>
        </div>
      </div>

      {/* Monthly Summary Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
        <div className="bg-white p-3 rounded-xl border border-slate-200 text-center shadow-xs">
          <span className="text-[10px] text-slate-400 block uppercase font-bold">Present Days</span>
          <span className="text-lg font-bold text-emerald-600">{presentCount}</span>
        </div>
        <div className="bg-white p-3 rounded-xl border border-slate-200 text-center shadow-xs">
          <span className="text-[10px] text-slate-400 block uppercase font-bold">Weekly Offs</span>
          <span className="text-lg font-bold text-slate-700">{weeklyOffCount}</span>
        </div>
        <div className="bg-white p-3 rounded-xl border border-slate-200 text-center shadow-xs">
          <span className="text-[10px] text-slate-400 block uppercase font-bold">Off-Day Worked</span>
          <span className="text-lg font-bold text-teal-600">{offDayWorkedCount}</span>
        </div>
        <div className="bg-white p-3 rounded-xl border border-slate-200 text-center shadow-xs">
          <span className="text-[10px] text-slate-400 block uppercase font-bold">Late Arrivals</span>
          <span className="text-lg font-bold text-amber-600">{lateCount}</span>
        </div>
        <div className="bg-white p-3 rounded-xl border border-slate-200 text-center shadow-xs">
          <span className="text-[10px] text-slate-400 block uppercase font-bold">Absences</span>
          <span className="text-lg font-bold text-rose-600">{absentCount}</span>
        </div>
        <div className="bg-white p-3 rounded-xl border border-slate-200 text-center shadow-xs">
          <span className="text-[10px] text-slate-400 block uppercase font-bold">Leave Days</span>
          <span className="text-lg font-bold text-blue-600">{leaveCount}</span>
        </div>
        <div className="bg-white p-3 rounded-xl border border-slate-200 text-center shadow-xs">
          <span className="text-[10px] text-slate-400 block uppercase font-bold">Worked Hours</span>
          <span className="text-lg font-bold text-slate-800">{totalWorkedHrs}h</span>
        </div>
        <div className="bg-white p-3 rounded-xl border border-slate-200 text-center shadow-xs">
          <span className="text-[10px] text-slate-400 block uppercase font-bold">Overtime Hours</span>
          <span className="text-lg font-bold text-teal-600">{totalOtHrs}h</span>
        </div>
      </div>

      {/* Calendar Grid Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden p-4">
        {/* Day of Week Headers */}
        <div className="grid grid-cols-7 gap-2 mb-2 text-center text-slate-500 font-bold text-[11px] uppercase tracking-wider">
          <div className="text-rose-500">Sun</div>
          <div>Mon</div>
          <div>Tue</div>
          <div>Wed</div>
          <div>Thu</div>
          <div>Fri</div>
          <div className="text-indigo-500">Sat</div>
        </div>

        {/* Calendar Day Cells */}
        <div className="grid grid-cols-7 gap-2">
          {/* Leading blank days */}
          {Array.from({ length: startDay }).map((_, i) => (
            <div key={`empty-${i}`} className="min-h-[90px] bg-slate-50/50 rounded-xl border border-dashed border-slate-100" />
          ))}

          {/* Days of month */}
          {Array.from({ length: daysInMonth }).map((_, i) => {
            const dayNum = i + 1;
            const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
            const rec = recordMap.get(dateStr);
            const now = new Date();
            const todayDateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
            const isToday = todayDateStr === dateStr;

            return (
              <div
                key={dateStr}
                onClick={() => rec && openDayDetails(rec)}
                className={`min-h-[90px] p-2 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                  isToday ? 'ring-2 ring-indigo-500 ring-offset-1' : ''
                } ${rec ? getStatusColor(rec.attendanceStatus) : 'bg-slate-50/70 border-slate-200 hover:border-slate-300'}`}
              >
                <div className="flex justify-between items-start gap-1">
                  <div className="flex items-center gap-1">
                    <span className={`text-xs font-bold ${isToday ? 'text-indigo-600' : 'text-slate-800'}`}>
                      {dayNum}
                    </span>
                    {rec?.attendanceSource === 'MANUAL' && (
                      <span
                        title="Manually overridden by HR"
                        className="text-[8px] font-bold uppercase px-1 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200"
                      >
                        Manual
                      </span>
                    )}
                  </div>
                  {rec && (
                    <span
                      className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${
                        rec.attendanceStatus === 'WEEKLY_OFF'
                          ? 'bg-slate-200/90 text-slate-700 border border-slate-300'
                          : rec.attendanceStatus === 'OFF_DAY_WORKED'
                          ? 'bg-amber-200 text-amber-900 border border-amber-300'
                          : rec.attendanceStatus === 'PRESENT'
                          ? 'bg-emerald-100 text-emerald-800'
                          : rec.attendanceStatus === 'ABSENT'
                          ? 'bg-rose-100 text-rose-800'
                          : rec.attendanceStatus === 'HALF_DAY'
                          ? rec.isLeave
                            ? 'bg-blue-100 text-blue-800 border border-blue-200'
                            : 'bg-purple-100 text-purple-800 border border-purple-200'
                          : (rec.attendanceStatus as string) === 'SCHEDULED'
                          ? 'bg-indigo-100 text-indigo-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {formatStatusLabel(rec.attendanceStatus)}
                    </span>
                  )}
                </div>

                {rec ? (
                  rec.attendanceStatus === 'WEEKLY_OFF' ? (
                    <div className="my-1.5 py-1 px-1.5 rounded bg-slate-100/90 border border-slate-200/90 text-center">
                      <span className="text-[10px] font-semibold text-slate-600 block">Weekly Off / Rest Day</span>
                      <span className="text-[9px] text-slate-400">Scheduled Day Off</span>
                    </div>
                  ) : rec.attendanceStatus === 'OFF_DAY_WORKED' ? (
                    <div className="space-y-0.5 my-1">
                      <div className="text-[10px] font-mono text-amber-900 font-semibold">
                        {formatTimeDisplay(rec.actualIn)} → {formatTimeDisplay(rec.actualOut)}
                      </div>
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="font-semibold text-amber-900">{rec.workedHours}h</span>
                        <span className="text-emerald-700 font-bold">Rest Day Worked</span>
                      </div>
                    </div>
                  ) : rec.attendanceStatus === 'HOLIDAY' ? (
                    <div className="my-1.5 py-1 px-1.5 rounded bg-cyan-100/70 border border-cyan-200 text-center">
                      <span className="text-[10px] font-semibold text-cyan-800 block">Public Holiday</span>
                    </div>
                  ) : rec.attendanceStatus === 'ON_LEAVE' ? (
                    <div className="my-1.5 py-1 px-1.5 rounded bg-blue-100/70 border border-blue-200 text-center">
                      <span
                        className="text-[10px] font-semibold text-blue-800 block truncate"
                        title={rec.leaveTypeName || 'Approved Leave'}
                      >
                        {rec.leaveTypeName || 'Approved Leave'}
                      </span>
                    </div>
                  ) : rec.attendanceStatus === 'NOT_SCHEDULED' ? (
                    <div className="my-1.5 py-1 px-1.5 rounded bg-slate-100/70 border border-slate-200 text-center">
                      <span className="text-[10px] font-semibold text-slate-500 block">Not Scheduled</span>
                      {rec.remarks && (
                        <span className="text-[9px] text-slate-400 block truncate" title={rec.remarks}>
                          {rec.remarks}
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-0.5 my-1">
                      <div className="text-[10px] font-mono text-slate-700">
                        {rec.actualIn ? `${formatTimeDisplay(rec.actualIn)} → ${formatTimeDisplay(rec.actualOut)}` : 'No punch records'}
                      </div>
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="font-semibold">{rec.workedHours || '0.0'}h</span>
                        {Number(rec.overtimeHours) > 0 && (
                          <span className="text-emerald-700 font-bold">+{rec.overtimeHours}h OT</span>
                        )}
                        {rec.lateMinutes > 0 && (
                          <span className="text-amber-700 font-bold">{rec.lateMinutes}m Late</span>
                        )}
                      </div>
                      {rec.attendanceStatus === 'HALF_DAY' && (
                        <div className="text-[9px] font-bold truncate">
                          {rec.isLeave ? (
                            <span className="text-blue-700">
                              Leave: {rec.leaveTypeCode || rec.leaveTypeName || '0.5d Paid'}
                            </span>
                          ) : (
                            <span className="text-rose-700">0.5d Absent (Unpaid)</span>
                          )}
                        </div>
                      )}
                    </div>
                  )
                ) : (
                  <div className="text-[10px] text-slate-400 italic">No schedule</div>
                )}

                <div className="text-[9px] text-slate-500 font-medium truncate" title={rec?.shiftName}>
                  {rec?.shiftName || 'Standard Shift'}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Day Details Modal */}
      {selectedDayRecord && (
        <Modal
          isOpen={!!selectedDayRecord}
          onClose={() => setSelectedDayRecord(null)}
          title={`Day Attendance: ${formatDate(selectedDayRecord.attendanceDate)}`}
          maxWidth="md"
        >
          <div className="space-y-4 text-xs text-slate-700">
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex justify-between items-center">
              <div>
                <span className="font-bold text-slate-900 block">{selectedDayRecord.employeeName}</span>
                <span className="text-[11px] text-slate-500">{selectedDayRecord.employeeCode} • {selectedDayRecord.departmentName}</span>
              </div>
              <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">
                {selectedDayRecord.attendanceStatus === 'ON_LEAVE' && selectedDayRecord.leaveTypeName
                  ? selectedDayRecord.leaveTypeName
                  : selectedDayRecord.attendanceStatus === 'HALF_DAY'
                  ? selectedDayRecord.isLeave
                    ? `HALF DAY • Leave (${selectedDayRecord.leaveTypeCode || selectedDayRecord.leaveTypeName || '0.5d'})`
                    : 'HALF DAY • 0.5d Absent'
                  : selectedDayRecord.attendanceStatus}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 bg-white p-3 rounded-xl border border-slate-200">
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Scheduled Times</span>
                <span className="font-mono text-slate-800 font-semibold">
                  {selectedDayRecord.scheduledIn || '—'} to {selectedDayRecord.scheduledOut || '—'}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Actual Punches</span>
                <span className="font-mono text-slate-900 font-bold">
                  {formatTimeDisplay(selectedDayRecord.actualIn)} to {formatTimeDisplay(selectedDayRecord.actualOut)}
                </span>
              </div>
            </div>

            {selectedDayRecord.weeklyOffSource && selectedDayRecord.weeklyOffSource !== 'NONE' && (
              <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-[10px] text-slate-500 uppercase font-bold">Weekly Off Resolution Tier</span>
                <span className="text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-full">
                  {selectedDayRecord.weeklyOffSource}
                </span>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2 bg-slate-50 rounded-lg border border-slate-200">
                <span className="text-[10px] text-slate-400 block font-bold">Worked Hours</span>
                <span className="font-bold text-slate-900">{selectedDayRecord.workedHours}h</span>
              </div>
              <div className="p-2 bg-slate-50 rounded-lg border border-slate-200">
                <span className="text-[10px] text-slate-400 block font-bold">Normal Hours</span>
                <span className="font-bold text-slate-900">{selectedDayRecord.normalHours}h</span>
              </div>
              <div className="p-2 bg-emerald-50 rounded-lg border border-emerald-200 text-emerald-800 font-bold">
                <span className="text-[10px] text-emerald-600 block uppercase">Overtime</span>
                <span>{selectedDayRecord.overtimeHours}h</span>
              </div>
            </div>

            {selectedDayRecord.remarks && (
              <div className="p-2 bg-slate-50 rounded-lg text-slate-600 border border-slate-200">
                <span className="text-[10px] font-bold text-slate-400 block uppercase">Note / Remarks</span>
                {selectedDayRecord.remarks}
              </div>
            )}

            <form
              onSubmit={handleManualStatusOverride}
              className="p-3.5 bg-indigo-50/50 rounded-xl border border-indigo-200 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900">Manual HR Status Override</span>
                <span className="text-[10px] font-semibold text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded-full">
                  Overrides Holiday / Weekly Off / Auto Status
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                    Set Day Status
                  </label>
                  <select
                    value={overrideStatus}
                    onChange={(e) => setOverrideStatus(e.target.value)}
                    className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  >
                    <option value="ABSENT">ABSENT (Mark Absent / Unpaid)</option>
                    <option value="NOT_SCHEDULED">NOT SCHEDULED (Exclude Post-LWD / Pre-Join)</option>
                    <option value="PRESENT">PRESENT (Mark Full Day Present)</option>
                    <option value="HALF_DAY">HALF DAY</option>
                    <option value="WEEKLY_OFF">WEEKLY OFF (Paid Rest Day)</option>
                    <option value="HOLIDAY">HOLIDAY (Public Holiday)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                    Reason / Audit Note
                  </label>
                  <input
                    type="text"
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    placeholder="e.g., Holiday after resignation LWD / manual absent"
                    className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {overrideError && (
                <div className="flex items-center gap-2 p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-medium">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{overrideError}</span>
                </div>
              )}

              {overrideSuccess && (
                <div className="flex items-center gap-2 p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{overrideSuccess}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedDayRecord(null)}
                  className="px-3 py-1.5 bg-white border border-slate-300 text-slate-700 rounded-lg font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={overrideSaving}
                  className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {overrideSaving ? 'Saving...' : 'Apply Status Override'}
                </button>
              </div>
            </form>
          </div>
        </Modal>
      )}
    </div>
  );
};
