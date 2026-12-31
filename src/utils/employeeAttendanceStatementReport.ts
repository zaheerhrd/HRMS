export interface AttendanceStatementDayInput {
  attendanceDate: string;
  shiftCode?: string | null;
  shiftName?: string | null;
  scheduledIn?: string | null;
  scheduledOut?: string | null;
  actualIn?: string | null;
  actualOut?: string | null;
  firstPunchIn?: string | null;
  lastPunchOut?: string | null;
  punchIn?: string | null;
  punchOut?: string | null;
  attendanceStatus?: string | null;
  workedHours?: number | string | null;
  actualWorkMinutes?: number | null;
  lateMinutes?: number | null;
  earlyDepartureMinutes?: number | null;
  overtimeMinutes?: number | null;
  isLate?: boolean | null;
  isLeave?: boolean | null;
  leaveTypeCode?: string | null;
  remarks?: string | null;
}

export interface AttendanceStatementDayRow {
  srNo: number;
  attendanceDate: string;
  dayName: string;
  shiftLabel: string;
  scheduledIn: string;
  scheduledOut: string;
  checkIn: string;
  checkOut: string;
  status: string;
  statusLabel: string;
  workedHours: number;
  lateMinutes: number;
  earlyMinutes: number;
  overtimeMinutes: number;
  remarks: string;
}

export interface AttendanceStatementSummary {
  totalDays: number;
  presentDays: number;
  absentDays: number;
  lateDays: number;
  earlyOutDays: number;
  leaveDays: number;
  holidayOffDays: number;
  halfDays: number;
  missingPunchDays: number;
  totalWorkedHours: number;
  totalLateMinutes: number;
  totalEarlyMinutes: number;
  totalOvertimeMinutes: number;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function getDayName(dateStr: string): string {
  const clean = String(dateStr || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return '';
  const [y, m, d] = clean.split('-').map(Number);
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] || '';
}

export function extractTimeLabel(val?: string | null): string {
  if (!val) return '';
  const s = String(val).trim();
  if (!s) return '';
  const hhmm = s.match(/(\d{1,2}:\d{2})/);
  return hhmm ? hhmm[1].padStart(5, '0') : s;
}

export function formatStatementStatus(status: string, leaveTypeCode?: string | null): string {
  const s = String(status || '').trim().toUpperCase();
  if (s === 'ON_LEAVE' && leaveTypeCode) return `Leave (${leaveTypeCode})`;
  const map: Record<string, string> = {
    PRESENT: 'Present',
    LATE: 'Late',
    ABSENT: 'Absent',
    HALF_DAY: 'Half Day',
    ON_LEAVE: 'On Leave',
    HOLIDAY: 'Holiday',
    WEEKLY_OFF: 'Weekly Off',
    REST_DAY: 'Rest Day',
    OFF_DAY_WORKED: 'Off Day Worked',
    HOLIDAY_WORKED: 'Holiday Worked',
    MISSING_PUNCH: 'Missing Punch',
    INCOMPLETE: 'Incomplete',
    SHORT_HOURS: 'Short Hours',
    EXCUSED: 'Excused',
    NOT_SCHEDULED: 'Not Scheduled',
  };
  return map[s] || s || '—';
}

export function isRecordMissingPunch(input: {
  attendanceStatus?: string | null;
  checkIn: string;
  checkOut: string;
}): boolean {
  const s = String(input.attendanceStatus || '').toUpperCase();
  if (s === 'MISSING_PUNCH' || s === 'INCOMPLETE') return true;
  if (['ABSENT', 'ON_LEAVE', 'HOLIDAY', 'WEEKLY_OFF', 'REST_DAY', 'NOT_SCHEDULED', 'EXCUSED'].includes(s)) {
    return false;
  }
  const hasIn = Boolean(input.checkIn);
  const hasOut = Boolean(input.checkOut);
  return (hasIn && !hasOut) || (!hasIn && hasOut);
}

export function buildEmployeeAttendanceStatement(
  inputs: AttendanceStatementDayInput[]
): { rows: AttendanceStatementDayRow[]; summary: AttendanceStatementSummary } {
  const sorted = [...inputs].sort((a, b) =>
    String(a.attendanceDate || '').localeCompare(String(b.attendanceDate || ''))
  );

  const summary: AttendanceStatementSummary = {
    totalDays: sorted.length,
    presentDays: 0,
    absentDays: 0,
    lateDays: 0,
    earlyOutDays: 0,
    leaveDays: 0,
    holidayOffDays: 0,
    halfDays: 0,
    missingPunchDays: 0,
    totalWorkedHours: 0,
    totalLateMinutes: 0,
    totalEarlyMinutes: 0,
    totalOvertimeMinutes: 0,
  };

  const rows: AttendanceStatementDayRow[] = sorted.map((item, idx) => {
    const cleanDate = String(item.attendanceDate || '').slice(0, 10);
    const checkIn = extractTimeLabel(item.actualIn || item.firstPunchIn || item.punchIn);
    const checkOut = extractTimeLabel(item.actualOut || item.lastPunchOut || item.punchOut);
    const status = String(item.attendanceStatus || 'ABSENT').toUpperCase();
    const workedHoursRaw = Number(item.workedHours ?? 0);
    const workedHours =
      Number.isFinite(workedHoursRaw) && workedHoursRaw > 0
        ? Math.round(workedHoursRaw * 100) / 100
        : Math.round((Number(item.actualWorkMinutes || 0) / 60) * 100) / 100;
    const lateMinutes = Math.max(0, Number(item.lateMinutes || 0));
    const earlyMinutes = Math.max(0, Number(item.earlyDepartureMinutes || 0));
    const overtimeMinutes = Math.max(0, Number(item.overtimeMinutes || 0));
    const isMissing = isRecordMissingPunch({ attendanceStatus: status, checkIn, checkOut });

    if (['PRESENT', 'LATE', 'HALF_DAY', 'OFF_DAY_WORKED', 'HOLIDAY_WORKED', 'SHORT_HOURS'].includes(status)) {
      summary.presentDays += 1;
    }
    if (status === 'ABSENT') summary.absentDays += 1;
    if (status === 'HALF_DAY') summary.halfDays += 1;
    if (item.isLate || lateMinutes > 0 || status === 'LATE') summary.lateDays += 1;
    if (earlyMinutes > 0) summary.earlyOutDays += 1;
    if (item.isLeave || status === 'ON_LEAVE') summary.leaveDays += 1;
    if (['HOLIDAY', 'WEEKLY_OFF', 'REST_DAY'].includes(status)) summary.holidayOffDays += 1;
    if (isMissing) summary.missingPunchDays += 1;

    summary.totalWorkedHours += workedHours;
    summary.totalLateMinutes += lateMinutes;
    summary.totalEarlyMinutes += earlyMinutes;
    summary.totalOvertimeMinutes += overtimeMinutes;

    const shiftLabel = item.shiftName || item.shiftCode || 'General';

    return {
      srNo: idx + 1,
      attendanceDate: cleanDate,
      dayName: getDayName(cleanDate),
      shiftLabel,
      scheduledIn: extractTimeLabel(item.scheduledIn),
      scheduledOut: extractTimeLabel(item.scheduledOut),
      checkIn,
      checkOut,
      status,
      statusLabel: formatStatementStatus(status, item.leaveTypeCode),
      workedHours,
      lateMinutes,
      earlyMinutes,
      overtimeMinutes,
      remarks: String(item.remarks || ''),
    };
  });

  summary.totalWorkedHours = Math.round(summary.totalWorkedHours * 100) / 100;

  return { rows, summary };
}

export function buildAttendanceStatementDetailMatrix(
  companyTitle: string,
  subtitle: string,
  rows: AttendanceStatementDayRow[],
  summary: AttendanceStatementSummary
): (string | number)[][] {
  const header = [
    'Sr #',
    'Date',
    'Day',
    'Shift',
    'Check In',
    'Check Out',
    'Status',
    'Worked Hrs',
    'Late Min',
    'Early Min',
    'OT Min',
    'Remarks',
  ];
  const data = rows.map((r) => [
    r.srNo,
    r.attendanceDate,
    r.dayName,
    r.shiftLabel,
    r.checkIn || '—',
    r.checkOut || '—',
    r.statusLabel,
    r.workedHours,
    r.lateMinutes,
    r.earlyMinutes,
    r.overtimeMinutes,
    r.remarks || '—',
  ]);
  const total = [
    '',
    'TOTAL',
    `${summary.totalDays} Days`,
    '',
    '',
    '',
    `P:${summary.presentDays} A:${summary.absentDays} L:${summary.leaveDays}`,
    summary.totalWorkedHours,
    summary.totalLateMinutes,
    summary.totalEarlyMinutes,
    summary.totalOvertimeMinutes,
    '',
  ];
  return [[companyTitle], [subtitle], header, ...data, total];
}

export function buildAttendanceStatementSummaryMatrix(
  companyTitle: string,
  subtitle: string,
  summary: AttendanceStatementSummary
): (string | number)[][] {
  const header = ['Metric', 'Value'];
  const data: (string | number)[][] = [
    ['Total Records (Days)', summary.totalDays],
    ['Present Days', summary.presentDays],
    ['Absent Days', summary.absentDays],
    ['Late Days', summary.lateDays],
    ['Early Out Days', summary.earlyOutDays],
    ['Leave Days', summary.leaveDays],
    ['Holiday / Weekly Off Days', summary.holidayOffDays],
    ['Half Days', summary.halfDays],
    ['Missing Punch Days', summary.missingPunchDays],
    ['Total Worked Hours', summary.totalWorkedHours],
    ['Total Late Minutes', summary.totalLateMinutes],
    ['Total Early Out Minutes', summary.totalEarlyMinutes],
    ['Total Overtime Minutes', summary.totalOvertimeMinutes],
  ];
  return [[companyTitle], [subtitle], header, ...data];
}

export interface StatementEmployeeCandidate {
  id: string;
  employeeId: string;
}

export function resolveStatementEmployee<T extends StatementEmployeeCandidate>(
  employeeList: T[],
  requestedSelector?: string | null
): { employee: T | null; requested: string; notFound: boolean } {
  const requested = String(requestedSelector ?? '').trim();
  const normalized = requested.toLowerCase();

  if (!normalized) {
    return { employee: employeeList[0] || null, requested: '', notFound: false };
  }

  const byUuid = employeeList.find((e) => String(e.id || '').trim().toLowerCase() === normalized);
  if (byUuid) {
    return { employee: byUuid, requested, notFound: false };
  }

  const byCode = employeeList.find(
    (e) => String(e.employeeId || '').trim().toLowerCase() === normalized
  );
  if (byCode) {
    return { employee: byCode, requested, notFound: false };
  }

  return { employee: null, requested, notFound: true };
}

