export interface HalfDayThresholdConfig {
  effectiveShiftWorkingMinutes: number;
  halfDayThresholdMinutes: number;
  fullDayThresholdMinutes: number;
  minWorkForHalfDayCreditMinutes: number;
  isScheduledHalfDay: boolean;
  scheduledHalfDayWeekday: string | null;
}

export interface WorkedClassificationResult {
  attendanceStatus: 'PRESENT' | 'LATE' | 'HALF_DAY' | 'ABSENT';
  isHalfDay: boolean;
  isLate: boolean;
  absentHoursNum: string;
  shortHoursNum: string;
  overtimeMinutes: number;
  isOvertime: boolean;
  overtimeHoursNum: string;
  normalHoursNum: string;
}

const WEEKDAY_NAMES_UTC = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export function parseOvertimeConfig(overtimeRuleJson?: unknown): Record<string, any> {
  if (!overtimeRuleJson) return {};
  if (typeof overtimeRuleJson === 'object') return overtimeRuleJson as Record<string, any>;
  if (typeof overtimeRuleJson === 'string') {
    try {
      const parsed = JSON.parse(overtimeRuleJson);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

/**
 * Resolves daily expected working minutes, Half-Day threshold, and Full-Day cutoff
 * from a shift's workingMinutes and overtimeRule JSON configuration.
 */
export function resolveHalfDayThresholds(params: {
  shiftWorkingMinutes?: number | null;
  overtimeRuleJson?: unknown;
  dateStr?: string | null;
}): HalfDayThresholdConfig {
  const baseWorkingMinutes = Math.max(60, Number(params.shiftWorkingMinutes || 480));
  const otConfig = parseOvertimeConfig(params.overtimeRuleJson);

  let isScheduledHalfDay = false;
  let scheduledHalfDayWeekday: string | null = null;
  let effectiveShiftWorkingMinutes = baseWorkingMinutes;

  if (otConfig?.half_day?.enabled && params.dateStr) {
    const cleanDate = String(params.dateStr).substring(0, 10);
    const dt = new Date(`${cleanDate}T00:00:00Z`);
    if (!isNaN(dt.getTime())) {
      const weekday = WEEKDAY_NAMES_UTC[dt.getUTCDay()];
      const cfgDay = String(otConfig.half_day.day || '').trim().toLowerCase();
      if (cfgDay && weekday.toLowerCase() === cfgDay) {
        isScheduledHalfDay = true;
        scheduledHalfDayWeekday = weekday;
        const cfgHours = Number(otConfig.half_day.hours || 4);
        effectiveShiftWorkingMinutes = Math.max(60, Math.round(cfgHours * 60));
      }
    }
  }

  const rawHalfDayMin = Number(otConfig?.half_day_min_minutes || 0);
  const defaultHalfDayMin = Math.round(effectiveShiftWorkingMinutes / 2);

  const halfDayThresholdMinutes = isScheduledHalfDay
    ? Math.max(60, Math.min(defaultHalfDayMin, rawHalfDayMin > 0 ? rawHalfDayMin : defaultHalfDayMin))
    : rawHalfDayMin > 0 && rawHalfDayMin < effectiveShiftWorkingMinutes
    ? rawHalfDayMin
    : defaultHalfDayMin;

  // Determine the full-day cutoff (minimum minutes needed to count as full PRESENT/LATE vs HALF_DAY).
  // Note: Both ShiftManagementView and ShiftMaster historically defaulted full_day_min_minutes to 480
  // on 8h/9h shifts. Treating an uncustomized 480 (when shift <= 540m) as default 75% ensures employees
  // with minor 5-15m variations aren't misclassified, while working ~half-day (e.g. 9am-2pm = 4h-5.5h)
  // reliably classifies as HALF_DAY.
  const defaultFullDayCutoff = Math.max(
    halfDayThresholdMinutes,
    Math.round(effectiveShiftWorkingMinutes * 0.75)
  );

  let fullDayThresholdMinutes = defaultFullDayCutoff;
  if (!isScheduledHalfDay) {
    const rawFullDayMin = Number(otConfig?.full_day_min_minutes || 0);
    const looksLikeLegacyDefault480 = rawFullDayMin === 480 && baseWorkingMinutes <= 540;
    if (
      rawFullDayMin > 0 &&
      !looksLikeLegacyDefault480 &&
      rawFullDayMin < effectiveShiftWorkingMinutes &&
      rawFullDayMin >= halfDayThresholdMinutes
    ) {
      fullDayThresholdMinutes = rawFullDayMin;
    }
  }

  const minWorkForHalfDayCreditMinutes = Math.min(60, halfDayThresholdMinutes);

  return {
    effectiveShiftWorkingMinutes,
    halfDayThresholdMinutes,
    fullDayThresholdMinutes,
    minWorkForHalfDayCreditMinutes,
    isScheduledHalfDay,
    scheduledHalfDayWeekday,
  };
}

/**
 * Classifies actual worked minutes on a normal scheduled working day into
 * PRESENT, LATE, HALF_DAY, or ABSENT (when work is below accidental punch floor),
 * along with uncovered absentHours, shortHours, and overtime hours.
 */
export function classifyWorkedMinutesStatus(params: {
  totalWorkedMinutes: number;
  isLate: boolean;
  isOvertimeEligible: boolean;
  thresholds: HalfDayThresholdConfig;
}): WorkedClassificationResult {
  const workedMins = Math.max(0, Math.round(params.totalWorkedMinutes || 0));
  const {
    effectiveShiftWorkingMinutes,
    fullDayThresholdMinutes,
    minWorkForHalfDayCreditMinutes,
  } = params.thresholds;

  const workedHoursStr = (workedMins / 60).toFixed(2);
  let shortHoursNum = '0.00';
  if (workedMins < effectiveShiftWorkingMinutes) {
    shortHoursNum = ((effectiveShiftWorkingMinutes - workedMins) / 60).toFixed(2);
  }

  let attendanceStatus: 'PRESENT' | 'LATE' | 'HALF_DAY' | 'ABSENT';
  let isHalfDay = false;
  let effectiveIsLate = params.isLate;
  let absentHoursNum = '0.00';

  if (workedMins > 0 && workedMins < minWorkForHalfDayCreditMinutes) {
    attendanceStatus = 'ABSENT';
    isHalfDay = false;
    effectiveIsLate = false;
    absentHoursNum = (effectiveShiftWorkingMinutes / 60).toFixed(2);
  } else if (workedMins > 0 && workedMins < fullDayThresholdMinutes) {
    attendanceStatus = 'HALF_DAY';
    isHalfDay = true;
    absentHoursNum = (effectiveShiftWorkingMinutes / 2 / 60).toFixed(2);
  } else if (params.isLate) {
    attendanceStatus = 'LATE';
  } else {
    attendanceStatus = 'PRESENT';
  }

  let overtimeMinutes = 0;
  let isOvertime = false;
  let overtimeHoursNum = '0.00';
  let normalHoursNum = attendanceStatus === 'ABSENT' ? '0.00' : workedHoursStr;

  if (workedMins > effectiveShiftWorkingMinutes && params.isOvertimeEligible) {
    overtimeMinutes = workedMins - effectiveShiftWorkingMinutes;
    isOvertime = true;
    overtimeHoursNum = (overtimeMinutes / 60).toFixed(2);
    normalHoursNum = (effectiveShiftWorkingMinutes / 60).toFixed(2);
  }

  return {
    attendanceStatus,
    isHalfDay,
    isLate: effectiveIsLate,
    absentHoursNum,
    shortHoursNum,
    overtimeMinutes,
    isOvertime,
    overtimeHoursNum,
    normalHoursNum,
  };
}

export interface PayrollAttendanceRecordInput {
  attendanceDate: string | Date;
  attendanceStatus: string;
  isLate?: boolean | null;
  isHalfDay?: boolean | null;
  isLeave?: boolean | null;
  isOvertime?: boolean | null;
  workedHours?: string | number | null;
  overtimeHours?: string | number | null;
  absentHours?: string | number | null;
  actualIn?: string | null;
}

export interface PayrollAttendanceSummary {
  presentDays: number;
  halfDaysCount: number;
  paidHalfDays: number;
  unpaidHalfDays: number;
  lwpHalfDays: number;
  offDayWorkedDays: number;
  holidayWorkedDays: number;
  weeklyOffDays: number;
  holidayDays: number;
  paidLeaves: number;
  absentDays: number;
  lwpDays: number;
  lateCount: number;
  otNormalHours: number;
  otRestHours: number;
  otHolidayHours: number;
  activeAttendanceCount: number;
  coveredCalendarDays: number;
  isFullMonthAttendance: boolean;
  workedDays: number;
  absentDeductionDays: number;
}

const round1 = (val: number): number => Math.round(val * 10) / 10;

/**
 * Pure attendance-to-payroll summarizer that handles:
 * - Uncovered HALF_DAY (!isLeave) -> 0.5 day absent + 0.5 worked day (0.5 day salary deduction)
 * - Approved Paid Half-Day Leave (isLeave && not LWP) -> 0.5 paid leave + full day salary paid
 * - Approved Unpaid LWP Half-Day Leave -> 0.5 LWP deduction once (zero ABSENT_DED double deduction)
 * - Unlogged off days, holidays, missing days, and pre-joining / post-exit proration
 */
export function summarizePayrollAttendance(params: {
  records: PayrollAttendanceRecordInput[];
  totalPeriodDays: number;
  empJoiningDateStr?: string | null;
  empExitDateStr?: string | null;
  unEmployedDays: number;
  unpaidLeaveUnitsByDate?: Map<string, number>;
  explicitUnloggedLwpDays?: number;
  totalLwpDaysFromLeaves?: number;
  isOvertimeEligible: boolean;
  hasAttendanceLogs: boolean;
  missingAttendancePolicy: string;
  unloggedWeeklyOffDays?: number;
  unloggedHolidayDays?: number;
}): PayrollAttendanceSummary {
  const {
    records,
    totalPeriodDays,
    empJoiningDateStr,
    empExitDateStr,
    unEmployedDays,
    unpaidLeaveUnitsByDate = new Map<string, number>(),
    explicitUnloggedLwpDays = 0,
    totalLwpDaysFromLeaves,
    isOvertimeEligible,
    hasAttendanceLogs,
    missingAttendancePolicy,
    unloggedWeeklyOffDays = 0,
    unloggedHolidayDays = 0,
  } = params;

  // Deduplicate by date keeping record with actual work if duplicate rows exist
  const dedupedMap = new Map<string, PayrollAttendanceRecordInput>();
  for (const att of records) {
    const dStr = String(att.attendanceDate).substring(0, 10);
    const existing = dedupedMap.get(dStr);
    if (!existing) {
      dedupedMap.set(dStr, att);
    } else {
      const attHasWork = Number(att.workedHours || 0) > 0 || Boolean(att.actualIn);
      const extHasWork = Number(existing.workedHours || 0) > 0 || Boolean(existing.actualIn);
      if (attHasWork && !extHasWork) {
        dedupedMap.set(dStr, att);
      }
    }
  }

  let presentDays = 0;
  let halfDaysCount = 0;
  let paidHalfDays = 0;
  let unpaidHalfDays = 0;
  let lwpHalfDays = 0;
  let offDayWorkedDays = 0;
  let holidayWorkedDays = 0;
  let weeklyOffDays = unloggedWeeklyOffDays;
  let holidayDays = unloggedHolidayDays;
  let paidLeaves = 0;
  let lwpFullLeaveDaysInAttendance = 0;
  let absentDays = 0;
  let lateCount = 0;
  let otNormalHours = 0;
  let otRestHours = 0;
  let otHolidayHours = 0;
  let activeAttendanceCount = 0;
  let coveredCalendarDays = unloggedWeeklyOffDays + unloggedHolidayDays + unEmployedDays;
  let absentOverlapWithLwp = 0;

  for (const [attDateStr, att] of dedupedMap.entries()) {
    if (empJoiningDateStr && attDateStr < empJoiningDateStr) continue;
    if (empExitDateStr && attDateStr > empExitDateStr) continue;

    const status = String(att.attendanceStatus || '').toUpperCase();
    if (status === 'NOT_SCHEDULED') continue;
    activeAttendanceCount += 1;
    coveredCalendarDays += 1;

    const isLate = Boolean(att.isLate || status === 'LATE');
    const isHalfDay = Boolean(att.isHalfDay || status === 'HALF_DAY');
    const isLwpDate = unpaidLeaveUnitsByDate.has(attDateStr);

    if (isHalfDay) {
      halfDaysCount += 1;
      if (att.isLeave) {
        if (isLwpDate) {
          // Covered by Unpaid (LWP) half-day leave: 0.5 deducted via LWP_DED, 0 in ABSENT_DED
          lwpHalfDays += 1;
        } else {
          // Covered by Approved Paid half-day leave: 0.5 leave quota deducted, full salary paid
          paidHalfDays += 1;
          paidLeaves += 0.5;
        }
      } else {
        // Uncovered Half-Day: employee worked ~half day without applying for half-day leave
        unpaidHalfDays += 1;
        absentDays += 0.5;
      }
    } else if (status === 'PRESENT' || status === 'LATE') {
      presentDays += 1;
    } else if (status === 'OFF_DAY_WORKED') {
      offDayWorkedDays += 1;
      if (isOvertimeEligible) {
        otRestHours += Number(att.overtimeHours || att.workedHours || 0);
      }
    } else if (status === 'HOLIDAY_WORKED') {
      holidayWorkedDays += 1;
      if (isOvertimeEligible) {
        otHolidayHours += Number(att.overtimeHours || att.workedHours || 0);
      }
    } else if (status === 'HOLIDAY') {
      holidayDays += 1;
    } else if (status === 'WEEKLY_OFF' || status === 'REST_DAY') {
      weeklyOffDays += 1;
    } else if (status === 'ON_LEAVE') {
      if (att.isLeave) {
        if (isLwpDate) {
          lwpFullLeaveDaysInAttendance += 1;
        } else {
          paidLeaves += 1;
        }
      } else {
        presentDays += 1;
      }
    } else if (status === 'ABSENT' || (att.absentHours !== null && att.absentHours !== undefined && Number(att.absentHours) >= 4)) {
      if (isLwpDate) {
        // Avoid double-counting an approved LWP day as both ABSENT and LWP
        absentOverlapWithLwp += 1;
      } else {
        absentDays += 1;
      }
    } else if (status === 'MISSING_PUNCH' || status === 'SHORT_HOURS' || status === 'INCOMPLETE') {
      const hrs = Number(att.workedHours || 0);
      if (hrs >= 6) {
        presentDays += 1;
      } else if (hrs > 0) {
        halfDaysCount += 1;
        if (att.isLeave) {
          if (isLwpDate) lwpHalfDays += 1;
          else {
            paidHalfDays += 1;
            paidLeaves += 0.5;
          }
        } else {
          unpaidHalfDays += 1;
          absentDays += 0.5;
        }
      } else if (isLwpDate) {
        absentOverlapWithLwp += 1;
      } else {
        absentDays += 1;
      }
    }

    if (isLate) lateCount += 1;
    if (att.isOvertime && att.overtimeHours && isOvertimeEligible) {
      if (status !== 'OFF_DAY_WORKED' && status !== 'HOLIDAY_WORKED') {
        otNormalHours += Number(att.overtimeHours);
      }
    }
  }

  // Unlogged LWP full/half days that don't have a dailyAttendance row count toward covered days
  coveredCalendarDays += explicitUnloggedLwpDays;

  const computedLwpFromMap = Array.from(unpaidLeaveUnitsByDate.values()).reduce((sum, u) => sum + u, 0);
  const lwpDays = round1(
    totalLwpDaysFromLeaves !== undefined ? totalLwpDaysFromLeaves : computedLwpFromMap
  );

  // Guard against any edge case where lwpFullLeaveDaysInAttendance or absentOverlapWithLwp existed without leave query
  void lwpFullLeaveDaysInAttendance;
  void absentOverlapWithLwp;

  let workedDays = totalPeriodDays;
  let isFullMonthAttendance = false;

  if (!hasAttendanceLogs) {
    if (missingAttendancePolicy === 'ZERO_PAY_ON_MISSING_ATTENDANCE') {
      workedDays = 0;
      absentDays = totalPeriodDays;
    } else {
      workedDays = Math.max(0, round1(totalPeriodDays - unEmployedDays - lwpDays));
      absentDays = 0;
    }
  } else {
    if (coveredCalendarDays < totalPeriodDays) {
      const missingDays = totalPeriodDays - coveredCalendarDays;
      absentDays = round1(absentDays + missingDays);
    } else {
      absentDays = round1(absentDays);
    }

    isFullMonthAttendance =
      absentDays === 0 &&
      lwpDays === 0 &&
      unEmployedDays === 0 &&
      unpaidHalfDays === 0 &&
      lwpHalfDays === 0 &&
      coveredCalendarDays >= totalPeriodDays;

    if (isFullMonthAttendance) {
      workedDays = totalPeriodDays;
    } else {
      const unworkedTotalDays = absentDays + lwpDays + unEmployedDays;
      workedDays = Math.max(0, round1(totalPeriodDays - unworkedTotalDays));
    }
  }

  const absentDeductionDays = round1(absentDays + unEmployedDays);

  return {
    presentDays,
    halfDaysCount,
    paidHalfDays,
    unpaidHalfDays,
    lwpHalfDays,
    offDayWorkedDays,
    holidayWorkedDays,
    weeklyOffDays,
    holidayDays,
    paidLeaves: round1(paidLeaves),
    absentDays: round1(absentDays),
    lwpDays,
    lateCount,
    otNormalHours,
    otRestHours,
    otHolidayHours,
    activeAttendanceCount,
    coveredCalendarDays,
    isFullMonthAttendance,
    workedDays,
    absentDeductionDays,
  };
}
