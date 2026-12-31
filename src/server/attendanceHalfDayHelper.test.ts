import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveHalfDayThresholds,
  classifyWorkedMinutesStatus,
  summarizePayrollAttendance,
  type PayrollAttendanceRecordInput,
} from './attendanceHalfDayHelper';

test('resolveHalfDayThresholds computes 75% cutoff safely when legacy 480 default is stored on 8h/9h shifts', () => {
  const t8 = resolveHalfDayThresholds({
    shiftWorkingMinutes: 480,
    overtimeRuleJson: JSON.stringify({ half_day_min_minutes: 240, full_day_min_minutes: 480 }),
    dateStr: '2026-07-04',
  });
  assert.equal(t8.isScheduledHalfDay, false);
  assert.equal(t8.halfDayThresholdMinutes, 240);
  assert.equal(t8.fullDayThresholdMinutes, 360); // 6.0 hours

  const t9 = resolveHalfDayThresholds({
    shiftWorkingMinutes: 540,
    overtimeRuleJson: JSON.stringify({ half_day_min_minutes: 270, full_day_min_minutes: 480 }),
    dateStr: '2026-07-04',
  });
  assert.equal(t9.halfDayThresholdMinutes, 270);
  assert.equal(t9.fullDayThresholdMinutes, 405); // 6.75 hours
});

test('resolveHalfDayThresholds honors explicit custom full_day_min_minutes', () => {
  const custom = resolveHalfDayThresholds({
    shiftWorkingMinutes: 480,
    overtimeRuleJson: JSON.stringify({ half_day_min_minutes: 240, full_day_min_minutes: 420 }),
    dateStr: '2026-07-06',
  });
  assert.equal(custom.fullDayThresholdMinutes, 420);
});

test('resolveHalfDayThresholds respects scheduled shortened weekday (e.g. Saturday 4h half-day)', () => {
  const satCfg = resolveHalfDayThresholds({
    shiftWorkingMinutes: 480,
    overtimeRuleJson: JSON.stringify({
      half_day: { enabled: true, day: 'Saturday', hours: 4, start_time: '09:00', end_time: '13:00' },
      half_day_min_minutes: 240,
      full_day_min_minutes: 480,
    }),
    dateStr: '2026-07-04', // Saturday
  });
  assert.equal(satCfg.isScheduledHalfDay, true);
  assert.equal(satCfg.effectiveShiftWorkingMinutes, 240);
  assert.equal(satCfg.fullDayThresholdMinutes, 180);

  const satWorked = classifyWorkedMinutesStatus({
    totalWorkedMinutes: 240,
    isLate: false,
    isOvertimeEligible: false,
    thresholds: satCfg,
  });
  assert.equal(satWorked.attendanceStatus, 'PRESENT');
  assert.equal(satWorked.isHalfDay, false);
  assert.equal(satWorked.absentHoursNum, '0.00');
});

test('classifyWorkedMinutesStatus marks 9am-2pm (5h) and 08:38-13:59 (5.35h = 321m) as HALF_DAY', () => {
  const thresholds8h = resolveHalfDayThresholds({
    shiftWorkingMinutes: 480,
    overtimeRuleJson: JSON.stringify({ half_day_min_minutes: 240, full_day_min_minutes: 480 }),
    dateStr: '2026-07-04',
  });

  // 09:00 -> 14:00 (5.0h net or 4.0h after 1h break)
  const fiveHrs = classifyWorkedMinutesStatus({
    totalWorkedMinutes: 300,
    isLate: false,
    isOvertimeEligible: false,
    thresholds: thresholds8h,
  });
  assert.equal(fiveHrs.attendanceStatus, 'HALF_DAY');
  assert.equal(fiveHrs.isHalfDay, true);
  assert.equal(fiveHrs.absentHoursNum, '4.00');
  assert.equal(fiveHrs.shortHoursNum, '3.00');

  // 08:38 -> 13:59 from user screenshot (5.35h = 321 mins)
  const screenshotCase = classifyWorkedMinutesStatus({
    totalWorkedMinutes: 321,
    isLate: false,
    isOvertimeEligible: false,
    thresholds: thresholds8h,
  });
  assert.equal(screenshotCase.attendanceStatus, 'HALF_DAY');
  assert.equal(screenshotCase.isHalfDay, true);
  assert.equal(screenshotCase.absentHoursNum, '4.00');

  // Full day 09:01 -> 18:00 (479 mins net after 60m break, or 539 mins) -> PRESENT
  const fullDay = classifyWorkedMinutesStatus({
    totalWorkedMinutes: 479,
    isLate: false,
    isOvertimeEligible: false,
    thresholds: thresholds8h,
  });
  assert.equal(fullDay.attendanceStatus, 'PRESENT');
  assert.equal(fullDay.isHalfDay, false);
  assert.equal(fullDay.absentHoursNum, '0.00');

  // Late arrival working 7.5h (450 mins) -> LATE (not HALF_DAY)
  const lateDay = classifyWorkedMinutesStatus({
    totalWorkedMinutes: 450,
    isLate: true,
    isOvertimeEligible: false,
    thresholds: thresholds8h,
  });
  assert.equal(lateDay.attendanceStatus, 'LATE');
  assert.equal(lateDay.isHalfDay, false);
});

function buildJulyRecords(day4Record: Partial<PayrollAttendanceRecordInput>): PayrollAttendanceRecordInput[] {
  const recs: PayrollAttendanceRecordInput[] = [];
  for (let d = 1; d <= 31; d++) {
    const dateStr = `2026-07-${String(d).padStart(2, '0')}`;
    const dow = new Date(`${dateStr}T00:00:00Z`).getUTCDay();
    if (d === 4) {
      recs.push({
        attendanceDate: dateStr,
        attendanceStatus: 'HALF_DAY',
        isHalfDay: true,
        workedHours: '5.35',
        actualIn: '08:38',
        ...day4Record,
      });
    } else if (dow === 0) {
      recs.push({ attendanceDate: dateStr, attendanceStatus: 'WEEKLY_OFF' });
    } else {
      recs.push({
        attendanceDate: dateStr,
        attendanceStatus: 'PRESENT',
        workedHours: '8.50',
        actualIn: '09:00',
      });
    }
  }
  return recs;
}

test('summarizePayrollAttendance deducts 0.5 day salary when employee works half day WITHOUT applying for leave', () => {
  const summary = summarizePayrollAttendance({
    records: buildJulyRecords({ attendanceStatus: 'HALF_DAY', isHalfDay: true, isLeave: false }),
    totalPeriodDays: 31,
    unEmployedDays: 0,
    isOvertimeEligible: false,
    hasAttendanceLogs: true,
    missingAttendancePolicy: 'ZERO_PAY_ON_MISSING_ATTENDANCE',
  });

  assert.equal(summary.halfDaysCount, 1);
  assert.equal(summary.unpaidHalfDays, 1);
  assert.equal(summary.paidHalfDays, 0);
  assert.equal(summary.paidLeaves, 0);
  assert.equal(summary.absentDays, 0.5);
  assert.equal(summary.lwpDays, 0);
  assert.equal(summary.isFullMonthAttendance, false);
  assert.equal(summary.workedDays, 30.5);
  assert.equal(summary.absentDeductionDays, 0.5);
});

test('summarizePayrollAttendance pays FULL month salary and records 0.5 paid leave when approved half-day leave exists', () => {
  const summary = summarizePayrollAttendance({
    records: buildJulyRecords({ attendanceStatus: 'HALF_DAY', isHalfDay: true, isLeave: true }),
    totalPeriodDays: 31,
    unEmployedDays: 0,
    isOvertimeEligible: false,
    hasAttendanceLogs: true,
    missingAttendancePolicy: 'ZERO_PAY_ON_MISSING_ATTENDANCE',
  });

  assert.equal(summary.halfDaysCount, 1);
  assert.equal(summary.paidHalfDays, 1);
  assert.equal(summary.unpaidHalfDays, 0);
  assert.equal(summary.paidLeaves, 0.5);
  assert.equal(summary.absentDays, 0);
  assert.equal(summary.lwpDays, 0);
  assert.equal(summary.isFullMonthAttendance, true);
  assert.equal(summary.workedDays, 31);
  assert.equal(summary.absentDeductionDays, 0);
});

test('summarizePayrollAttendance deducts 0.5 day ONCE via LWP (never double deducted) on approved unpaid half-day leave', () => {
  const lwpMap = new Map<string, number>([['2026-07-04', 0.5]]);
  const summary = summarizePayrollAttendance({
    records: buildJulyRecords({ attendanceStatus: 'HALF_DAY', isHalfDay: true, isLeave: true }),
    totalPeriodDays: 31,
    unEmployedDays: 0,
    unpaidLeaveUnitsByDate: lwpMap,
    isOvertimeEligible: false,
    hasAttendanceLogs: true,
    missingAttendancePolicy: 'ZERO_PAY_ON_MISSING_ATTENDANCE',
  });

  assert.equal(summary.halfDaysCount, 1);
  assert.equal(summary.lwpHalfDays, 1);
  assert.equal(summary.paidLeaves, 0);
  assert.equal(summary.absentDays, 0);
  assert.equal(summary.lwpDays, 0.5);
  assert.equal(summary.isFullMonthAttendance, false);
  assert.equal(summary.workedDays, 30.5);
  assert.equal(summary.absentDeductionDays, 0);
});
