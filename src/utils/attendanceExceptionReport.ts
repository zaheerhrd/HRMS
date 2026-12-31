import { extractTimeLabel, getDayName } from './employeeAttendanceStatementReport.ts';
import { formatDate } from './dateUtils.ts';

export type AttendanceExceptionType = 'LATE' | 'EARLY' | 'MISSING_PUNCH';
export type MissingPunchType = 'MISSING_IN' | 'MISSING_OUT' | 'BOTH_MISSING' | 'NONE';

export interface AttendanceExceptionInput {
  id: string;
  attendanceDate: string;
  employeeDbId: string;
  employeeCode: string;
  fullName: string;
  companyName?: string | null;
  departmentName?: string | null;
  designationName?: string | null;
  locationName?: string | null;
  shiftName?: string | null;
  scheduledIn?: string | null;
  scheduledOut?: string | null;
  actualIn?: string | null;
  actualOut?: string | null;
  firstPunchIn?: string | null;
  lastPunchOut?: string | null;
  punchIn?: string | null;
  punchOut?: string | null;
  lateMinutes?: number | null;
  earlyDepartureMinutes?: number | null;
  attendanceStatus?: string | null;
  isLate?: boolean | null;
  remarks?: string | null;
}

export interface AttendanceExceptionRow {
  srNo: number;
  id: string;
  attendanceDate: string;
  dayName: string;
  employeeDbId: string;
  employeeCode: string;
  fullName: string;
  companyName: string;
  departmentName: string;
  designationName: string;
  locationName: string;
  shiftName: string;
  scheduledIn: string;
  scheduledOut: string;
  checkIn: string;
  checkOut: string;
  lateMinutes: number;
  earlyMinutes: number;
  missingType: MissingPunchType;
  missingTypeLabel: string;
  attendanceStatus: string;
  remarks: string;
}

export interface AttendanceExceptionEmployeeSummary {
  srNo: number;
  employeeDbId: string;
  employeeCode: string;
  fullName: string;
  departmentName: string;
  designationName: string;
  shiftName: string;
  occurrences: number;
  totalMinutes: number;
  averageMinutes: number;
  maxMinutes: number;
  missingInCount: number;
  missingOutCount: number;
  bothMissingCount: number;
  firstDate: string;
  lastDate: string;
}

export interface AttendanceExceptionTotals {
  totalRecords: number;
  uniqueEmployees: number;
  totalMinutes: number;
  averageMinutes: number;
  maxMinutes: number;
  missingInCount: number;
  missingOutCount: number;
  bothMissingCount: number;
}

export function classifyMissingPunch(
  checkIn: string,
  checkOut: string,
  attendanceStatus?: string | null
): MissingPunchType {
  const s = String(attendanceStatus || '').toUpperCase();
  if (['ABSENT', 'ON_LEAVE', 'HOLIDAY', 'WEEKLY_OFF', 'REST_DAY', 'NOT_SCHEDULED', 'EXCUSED'].includes(s)) {
    return 'NONE';
  }
  const hasIn = Boolean(checkIn);
  const hasOut = Boolean(checkOut);
  if (hasIn && !hasOut) return 'MISSING_OUT';
  if (!hasIn && hasOut) return 'MISSING_IN';
  if (!hasIn && !hasOut && (s === 'MISSING_PUNCH' || s === 'INCOMPLETE')) return 'BOTH_MISSING';
  return 'NONE';
}

export function getMissingPunchLabel(type: MissingPunchType): string {
  if (type === 'MISSING_IN') return 'Missing Check-In';
  if (type === 'MISSING_OUT') return 'Missing Check-Out';
  if (type === 'BOTH_MISSING') return 'Both Punches Missing';
  return '—';
}

export function buildAttendanceExceptionReport(
  inputs: AttendanceExceptionInput[],
  type: AttendanceExceptionType,
  options?: {
    minMinutes?: number;
    missingTypeFilter?: string;
  }
): {
  rows: AttendanceExceptionRow[];
  employeeSummaries: AttendanceExceptionEmployeeSummary[];
  totals: AttendanceExceptionTotals;
} {
  const minMinutes = Math.max(0, Number(options?.minMinutes || 0));
  const missingFilter = String(options?.missingTypeFilter || 'ALL').trim().toUpperCase();

  const normalized = inputs
    .map((item) => {
      const checkIn = extractTimeLabel(item.actualIn || item.firstPunchIn || item.punchIn);
      const checkOut = extractTimeLabel(item.actualOut || item.lastPunchOut || item.punchOut);
      const lateMinutes = Math.max(0, Number(item.lateMinutes || 0));
      const earlyMinutes = Math.max(0, Number(item.earlyDepartureMinutes || 0));
      const missingType = classifyMissingPunch(checkIn, checkOut, item.attendanceStatus);
      const cleanDate = String(item.attendanceDate || '').slice(0, 10);

      return {
        item,
        cleanDate,
        checkIn,
        checkOut,
        lateMinutes,
        earlyMinutes,
        missingType,
      };
    })
    .filter((entry) => {
      const status = String(entry.item.attendanceStatus || '').toUpperCase();
      if (type === 'LATE') {
        const isLate = Boolean(entry.item.isLate || entry.lateMinutes > 0 || status === 'LATE');
        if (!isLate) return false;
        return minMinutes > 0 ? entry.lateMinutes >= minMinutes : true;
      }
      if (type === 'EARLY') {
        if (entry.earlyMinutes <= 0) return false;
        return minMinutes > 0 ? entry.earlyMinutes >= minMinutes : true;
      }
      if (entry.missingType === 'NONE') return false;
      if (missingFilter !== 'ALL' && entry.missingType !== missingFilter) return false;
      return true;
    })
    .sort((a, b) => {
      const dateCmp = b.cleanDate.localeCompare(a.cleanDate);
      if (dateCmp !== 0) return dateCmp;
      return a.item.employeeCode.localeCompare(b.item.employeeCode);
    });

  const rows: AttendanceExceptionRow[] = normalized.map((e, i) => ({
    srNo: i + 1,
    id: e.item.id,
    attendanceDate: e.cleanDate,
    dayName: getDayName(e.cleanDate),
    employeeDbId: e.item.employeeDbId,
    employeeCode: String(e.item.employeeCode || ''),
    fullName: String(e.item.fullName || ''),
    companyName: String(e.item.companyName || ''),
    departmentName: String(e.item.departmentName || 'Unassigned'),
    designationName: String(e.item.designationName || ''),
    locationName: String(e.item.locationName || ''),
    shiftName: String(e.item.shiftName || 'General'),
    scheduledIn: extractTimeLabel(e.item.scheduledIn),
    scheduledOut: extractTimeLabel(e.item.scheduledOut),
    checkIn: e.checkIn,
    checkOut: e.checkOut,
    lateMinutes: e.lateMinutes,
    earlyMinutes: e.earlyMinutes,
    missingType: e.missingType,
    missingTypeLabel: getMissingPunchLabel(e.missingType),
    attendanceStatus: String(e.item.attendanceStatus || ''),
    remarks: String(e.item.remarks || ''),
  }));

  const empMap = new Map<string, AttendanceExceptionEmployeeSummary>();
  let totalMinutes = 0;
  let maxMinutes = 0;
  let missingInCount = 0;
  let missingOutCount = 0;
  let bothMissingCount = 0;

  for (const r of rows) {
    const metric = type === 'LATE' ? r.lateMinutes : type === 'EARLY' ? r.earlyMinutes : 0;
    totalMinutes += metric;
    if (metric > maxMinutes) maxMinutes = metric;
    if (r.missingType === 'MISSING_IN') missingInCount += 1;
    else if (r.missingType === 'MISSING_OUT') missingOutCount += 1;
    else if (r.missingType === 'BOTH_MISSING') bothMissingCount += 1;

    const existing = empMap.get(r.employeeDbId) || {
      srNo: 0,
      employeeDbId: r.employeeDbId,
      employeeCode: r.employeeCode,
      fullName: r.fullName,
      departmentName: r.departmentName,
      designationName: r.designationName,
      shiftName: r.shiftName,
      occurrences: 0,
      totalMinutes: 0,
      averageMinutes: 0,
      maxMinutes: 0,
      missingInCount: 0,
      missingOutCount: 0,
      bothMissingCount: 0,
      firstDate: r.attendanceDate,
      lastDate: r.attendanceDate,
    };

    existing.occurrences += 1;
    existing.totalMinutes += metric;
    if (metric > existing.maxMinutes) existing.maxMinutes = metric;
    if (r.missingType === 'MISSING_IN') existing.missingInCount += 1;
    else if (r.missingType === 'MISSING_OUT') existing.missingOutCount += 1;
    else if (r.missingType === 'BOTH_MISSING') existing.bothMissingCount += 1;
    if (r.attendanceDate < existing.firstDate) existing.firstDate = r.attendanceDate;
    if (r.attendanceDate > existing.lastDate) existing.lastDate = r.attendanceDate;
    empMap.set(r.employeeDbId, existing);
  }

  const employeeSummaries = Array.from(empMap.values())
    .map((e) => ({
      ...e,
      averageMinutes: e.occurrences > 0 ? Math.round((e.totalMinutes / e.occurrences) * 10) / 10 : 0,
    }))
    .sort((a, b) => {
      if (b.occurrences !== a.occurrences) return b.occurrences - a.occurrences;
      return b.totalMinutes - a.totalMinutes;
    })
    .map((e, i) => ({ ...e, srNo: i + 1 }));

  return {
    rows,
    employeeSummaries,
    totals: {
      totalRecords: rows.length,
      uniqueEmployees: employeeSummaries.length,
      totalMinutes,
      averageMinutes: rows.length > 0 ? Math.round((totalMinutes / rows.length) * 10) / 10 : 0,
      maxMinutes,
      missingInCount,
      missingOutCount,
      bothMissingCount,
    },
  };
}

export function buildExceptionDetailMatrix(
  companyTitle: string,
  subtitle: string,
  type: AttendanceExceptionType,
  rows: AttendanceExceptionRow[],
  totals: AttendanceExceptionTotals
): (string | number)[][] {
  const header =
    type === 'LATE'
      ? ['Sr #', 'Date', 'Day', 'Emp ID', 'Employee Name', 'Department', 'Shift', 'Scheduled In', 'Actual In', 'Late (Min)', 'Remarks']
      : type === 'EARLY'
      ? ['Sr #', 'Date', 'Day', 'Emp ID', 'Employee Name', 'Department', 'Shift', 'Scheduled Out', 'Actual Out', 'Early (Min)', 'Remarks']
      : ['Sr #', 'Date', 'Day', 'Emp ID', 'Employee Name', 'Department', 'Shift', 'Check In', 'Check Out', 'Missing Type', 'Remarks'];

  const data = rows.map((r) =>
    type === 'LATE'
      ? [r.srNo, formatDate(r.attendanceDate), r.dayName, r.employeeCode, r.fullName, r.departmentName, r.shiftName, r.scheduledIn || '—', r.checkIn || '—', r.lateMinutes, r.remarks || '—']
      : type === 'EARLY'
      ? [r.srNo, formatDate(r.attendanceDate), r.dayName, r.employeeCode, r.fullName, r.departmentName, r.shiftName, r.scheduledOut || '—', r.checkOut || '—', r.earlyMinutes, r.remarks || '—']
      : [r.srNo, formatDate(r.attendanceDate), r.dayName, r.employeeCode, r.fullName, r.departmentName, r.shiftName, r.checkIn || '—', r.checkOut || '—', r.missingTypeLabel, r.remarks || '—']
  );

  const total =
    type === 'MISSING_PUNCH'
      ? ['', 'TOTAL', `${totals.totalRecords} Records`, `${totals.uniqueEmployees} Emp`, '', '', '', '', '', `In:${totals.missingInCount} Out:${totals.missingOutCount}`, '']
      : ['', 'TOTAL', `${totals.totalRecords} Records`, `${totals.uniqueEmployees} Emp`, '', '', '', '', '', totals.totalMinutes, ''];

  return [[companyTitle], [subtitle], header, ...data, total];
}

export function buildExceptionSummaryMatrix(
  companyTitle: string,
  subtitle: string,
  type: AttendanceExceptionType,
  summaries: AttendanceExceptionEmployeeSummary[],
  totals: AttendanceExceptionTotals
): (string | number)[][] {
  const header =
    type === 'MISSING_PUNCH'
      ? ['Sr #', 'Emp ID', 'Employee Name', 'Department', 'Shift', 'Total Incidents', 'Missing In', 'Missing Out', 'Both Missing', 'Last Date']
      : ['Sr #', 'Emp ID', 'Employee Name', 'Department', 'Shift', 'Occurrences', 'Total Min', 'Avg Min', 'Max Min', 'Last Date'];

  const data = summaries.map((s) =>
    type === 'MISSING_PUNCH'
      ? [s.srNo, s.employeeCode, s.fullName, s.departmentName, s.shiftName, s.occurrences, s.missingInCount, s.missingOutCount, s.bothMissingCount, formatDate(s.lastDate)]
      : [s.srNo, s.employeeCode, s.fullName, s.departmentName, s.shiftName, s.occurrences, s.totalMinutes, s.averageMinutes, s.maxMinutes, formatDate(s.lastDate)]
  );

  const total =
    type === 'MISSING_PUNCH'
      ? ['', 'TOTAL', `${totals.uniqueEmployees} Employees`, '', '', totals.totalRecords, totals.missingInCount, totals.missingOutCount, totals.bothMissingCount, '']
      : ['', 'TOTAL', `${totals.uniqueEmployees} Employees`, '', '', totals.totalRecords, totals.totalMinutes, totals.averageMinutes, totals.maxMinutes, ''];

  return [[companyTitle], [subtitle], header, ...data, total];
}
