import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyFuelRounding,
  calculateModuleFuelTaxAdjustments,
  computeFuelAttendanceAndPayable,
  enumerateDatesUtc,
  isFuelComponentRef,
  resolveFuelEmploymentSpan,
} from './fuelAllowanceHelper';

function makeFullMonthAttendance(startStr: string, endStr: string, overrides: Record<string, any> = {}) {
  return enumerateDatesUtc(startStr, endStr).map((d) => ({
    attendanceDate: d,
    attendanceStatus: 'PRESENT',
    workedHours: 8,
    isHalfDay: false,
    isLeave: false,
    absentHours: 0,
    ...(overrides[d] || {}),
  }));
}

test('isFuelComponentRef recognizes FUEL_ALLOWANCE, FUEL, FUEL_ALW, and name Fuel Allowance', () => {
  assert.equal(isFuelComponentRef({ componentCode: 'FUEL_ALLOWANCE' }), true);
  assert.equal(isFuelComponentRef({ componentCode: 'fuel' }), true);
  assert.equal(isFuelComponentRef({ componentCode: 'FUEL_ALW' }), true);
  assert.equal(isFuelComponentRef({ componentCode: 'OTHER', componentName: 'Fuel Allowance' }), true);
  assert.equal(isFuelComponentRef({ componentCode: 'HRA', componentName: 'House Rent Allowance' }), false);
  assert.equal(isFuelComponentRef({ componentCode: 'CONV', componentName: 'Conveyance Allowance' }), false);
});

test('CALENDAR_DAYS full attendance yields 100% fuel allowance and includes paid half-day leave', () => {
  const attendance = makeFullMonthAttendance('2026-07-01', '2026-07-31', {
    '2026-07-10': { attendanceStatus: 'HALF_DAY', isHalfDay: true, isLeave: true, workedHours: 4 },
    '2026-07-12': { attendanceStatus: 'WEEKLY_OFF', workedHours: 0 },
  });

  const res = computeFuelAttendanceAndPayable({
    allocatedLitres: 100,
    ratePerLitre: 350,
    roundingRule: 'NEAREST_WHOLE_RUPEE',
    prorationBasis: 'CALENDAR_DAYS',
    includeApprovedLeaveInPayableDays: true,
    includeWeeklyOffsInPayableDays: true,
    includeHolidaysInPayableDays: true,
    missingAttendancePolicy: 'ZERO_PAY_ON_MISSING_ATTENDANCE',
    periodDaysCount: 31,
    unEmployedDays: 0,
    empJoiningDateStr: '2025-01-01',
    empExitDateStr: null,
    attendanceRecords: attendance,
    hasAttendanceLogs: true,
    unpaidLeaveUnitsByDate: new Map(),
    explicitUnloggedLwpDays: 0,
    totalLwpDaysFromLeaves: 0,
    unloggedWeeklyOffDays: 0,
    unloggedHolidayDays: 0,
    adjustmentAmount: 0,
  });

  assert.equal(res.fullMonthlyAllowance, 35000);
  assert.equal(res.calendarDays, 31);
  assert.equal(res.eligiblePayableDays, 31);
  assert.equal(res.absentDaysDeducted, 0);
  assert.equal(res.finalPayableAllowance, 35000);
  assert.equal(res.calculationStatus, 'CALCULATED');
});

test('CALENDAR_DAYS prorates accurately for 1 absent day (30/31 -> 33871) and 0.5 paid half-day exclusion', () => {
  const attendanceWithAbsent = makeFullMonthAttendance('2026-07-01', '2026-07-31', {
    '2026-07-15': { attendanceStatus: 'ABSENT', workedHours: 0, absentHours: 8 },
  });

  const absentRes = computeFuelAttendanceAndPayable({
    allocatedLitres: 100,
    ratePerLitre: 350,
    roundingRule: 'NEAREST_WHOLE_RUPEE',
    prorationBasis: 'CALENDAR_DAYS',
    includeApprovedLeaveInPayableDays: true,
    includeWeeklyOffsInPayableDays: true,
    includeHolidaysInPayableDays: true,
    missingAttendancePolicy: 'ZERO_PAY_ON_MISSING_ATTENDANCE',
    periodDaysCount: 31,
    unEmployedDays: 0,
    empJoiningDateStr: '2025-01-01',
    empExitDateStr: null,
    attendanceRecords: attendanceWithAbsent,
    hasAttendanceLogs: true,
    unpaidLeaveUnitsByDate: new Map(),
    explicitUnloggedLwpDays: 0,
    totalLwpDaysFromLeaves: 0,
    unloggedWeeklyOffDays: 0,
    unloggedHolidayDays: 0,
    adjustmentAmount: 0,
  });

  assert.equal(absentRes.eligiblePayableDays, 30);
  assert.equal(absentRes.absentDaysDeducted, 1);
  assert.equal(absentRes.finalPayableAllowance, 33871);

  const attendanceWithPaidHalfLeave = makeFullMonthAttendance('2026-07-01', '2026-07-31', {
    '2026-07-10': { attendanceStatus: 'HALF_DAY', isHalfDay: true, isLeave: true, workedHours: 4 },
  });

  const paidHalfExcluded = computeFuelAttendanceAndPayable({
    allocatedLitres: 100,
    ratePerLitre: 350,
    roundingRule: 'NEAREST_WHOLE_RUPEE',
    prorationBasis: 'CALENDAR_DAYS',
    includeApprovedLeaveInPayableDays: false,
    includeWeeklyOffsInPayableDays: true,
    includeHolidaysInPayableDays: true,
    missingAttendancePolicy: 'ZERO_PAY_ON_MISSING_ATTENDANCE',
    periodDaysCount: 31,
    unEmployedDays: 0,
    empJoiningDateStr: '2025-01-01',
    empExitDateStr: null,
    attendanceRecords: attendanceWithPaidHalfLeave,
    hasAttendanceLogs: true,
    unpaidLeaveUnitsByDate: new Map(),
    explicitUnloggedLwpDays: 0,
    totalLwpDaysFromLeaves: 0,
    unloggedWeeklyOffDays: 0,
    unloggedHolidayDays: 0,
    adjustmentAmount: 0,
  });

  assert.equal(paidHalfExcluded.eligiblePayableDays, 30.5);
  assert.equal(paidHalfExcluded.absentDaysDeducted, 0.5);
});

test('WORKING_DAYS mode handles half-days without ReferenceError and excludes uncovered half-day', () => {
  const attendance = makeFullMonthAttendance('2026-07-01', '2026-07-22', {
    '2026-07-05': { attendanceStatus: 'HALF_DAY', isHalfDay: true, isLeave: false, workedHours: 4 },
    '2026-07-10': { attendanceStatus: 'HALF_DAY', isHalfDay: true, isLeave: true, workedHours: 4 },
  });

  const res = computeFuelAttendanceAndPayable({
    allocatedLitres: 100,
    ratePerLitre: 350,
    roundingRule: 'NEAREST_WHOLE_RUPEE',
    prorationBasis: 'WORKING_DAYS',
    includeApprovedLeaveInPayableDays: true,
    includeWeeklyOffsInPayableDays: true,
    includeHolidaysInPayableDays: true,
    missingAttendancePolicy: 'ZERO_PAY_ON_MISSING_ATTENDANCE',
    periodDaysCount: 31,
    unEmployedDays: 0,
    empJoiningDateStr: '2025-01-01',
    empExitDateStr: null,
    attendanceRecords: attendance,
    hasAttendanceLogs: true,
    unpaidLeaveUnitsByDate: new Map(),
    explicitUnloggedLwpDays: 0,
    totalLwpDaysFromLeaves: 0,
    unloggedWeeklyOffDays: 9,
    unloggedHolidayDays: 0,
    scheduledWorkingDaysCount: 22,
    adjustmentAmount: 0,
  });

  // 20 full present + 0.5 worked (paid half-leave) + 0.5 paid leave + 0.5 worked (uncovered half-day) = 21.5 / 22
  assert.equal(res.calendarDays, 22);
  assert.equal(res.eligiblePayableDays, 21.5);
  assert.equal(res.absentDaysDeducted, 0.5);
  assert.equal(res.finalPayableAllowance, Math.round((35000 * 21.5) / 22));
  assert.match(res.explanation, /1 half-day\(s\)/);
});

test('missing attendance policies, mid-month joiner, negative adjustment floor, and fallback rate flags', () => {
  const zeroPayRes = computeFuelAttendanceAndPayable({
    allocatedLitres: 80,
    ratePerLitre: 300,
    roundingRule: 'NEAREST_WHOLE_RUPEE',
    prorationBasis: 'CALENDAR_DAYS',
    includeApprovedLeaveInPayableDays: true,
    includeWeeklyOffsInPayableDays: true,
    includeHolidaysInPayableDays: true,
    missingAttendancePolicy: 'ZERO_PAY_ON_MISSING_ATTENDANCE',
    periodDaysCount: 30,
    unEmployedDays: 0,
    empJoiningDateStr: '2025-01-01',
    empExitDateStr: null,
    attendanceRecords: [],
    hasAttendanceLogs: false,
    unpaidLeaveUnitsByDate: new Map(),
    explicitUnloggedLwpDays: 0,
    totalLwpDaysFromLeaves: 0,
    unloggedWeeklyOffDays: 0,
    unloggedHolidayDays: 0,
    adjustmentAmount: -5000,
  });

  assert.equal(zeroPayRes.finalPayableAllowance, 0);
  assert.equal(zeroPayRes.calculationStatus, 'FLAGGED_FOR_REVIEW');

  const span = resolveFuelEmploymentSpan({
    periodStartDate: '2026-07-01',
    periodEndDate: '2026-07-31',
    empJoiningDate: '2026-07-16',
    empExitDate: null,
  });
  assert.equal(span.joinedAfterPeriod, false);
  assert.equal(span.unEmployedDays, 15);
  assert.equal(span.periodDaysCount, 31);

  const assumePresentFallbackRate = computeFuelAttendanceAndPayable({
    allocatedLitres: 80,
    ratePerLitre: 350,
    roundingRule: 'CEIL',
    prorationBasis: 'CALENDAR_DAYS',
    includeApprovedLeaveInPayableDays: true,
    includeWeeklyOffsInPayableDays: true,
    includeHolidaysInPayableDays: true,
    missingAttendancePolicy: 'ASSUME_PRESENT_WITH_WARNING',
    periodDaysCount: span.periodDaysCount,
    unEmployedDays: span.unEmployedDays,
    empJoiningDateStr: '2026-07-16',
    empExitDateStr: null,
    attendanceRecords: [],
    hasAttendanceLogs: false,
    unpaidLeaveUnitsByDate: new Map(),
    explicitUnloggedLwpDays: 0,
    totalLwpDaysFromLeaves: 0,
    unloggedWeeklyOffDays: 0,
    unloggedHolidayDays: 0,
    adjustmentAmount: 0,
    usedFallbackRate: true,
  });

  assert.equal(assumePresentFallbackRate.eligiblePayableDays, 16);
  assert.equal(assumePresentFallbackRate.calculationStatus, 'FLAGGED_FOR_REVIEW');
  assert.equal(assumePresentFallbackRate.finalPayableAllowance, applyFuelRounding((28000 * 16) / 31, 'CEIL'));
});

test('calculateModuleFuelTaxAdjustments accurately handles taxable recurring, one-off, and tax-exempt fuel', () => {
  // Case 1: Taxable recurring module fuel MUST increase monthly recurring taxable base
  const taxableRecurring = calculateModuleFuelTaxAdjustments({
    earnedGrossSalary: 100000,
    proratedNonTaxableAllowances: 10000,
    nonRecurringTaxableAllowances: 0,
    otherOneOffEarnings: 5000,
    moduleFuelAllowanceAmount: 35000,
    isFuelTaxable: true,
    isFuelRecurring: true,
  });
  assert.equal(taxableRecurring.moduleFuelRecurringTaxable, 35000);
  assert.equal(taxableRecurring.baseRecurringMonthlyTaxable, 125000);
  assert.equal(taxableRecurring.oneOffTaxableAdditions, 5000);

  // Case 2: Taxable non-recurring module fuel goes strictly to one-off lump additions
  const taxableOneOff = calculateModuleFuelTaxAdjustments({
    earnedGrossSalary: 100000,
    proratedNonTaxableAllowances: 10000,
    nonRecurringTaxableAllowances: 2000,
    otherOneOffEarnings: 5000,
    moduleFuelAllowanceAmount: 35000,
    isFuelTaxable: true,
    isFuelRecurring: false,
  });
  assert.equal(taxableOneOff.baseRecurringMonthlyTaxable, 90000);
  assert.equal(taxableOneOff.oneOffTaxableAdditions, 42000);

  // Case 3: Tax-exempt module fuel MUST NOT artificially reduce Basic/Gross taxable base
  const taxExempt = calculateModuleFuelTaxAdjustments({
    earnedGrossSalary: 100000,
    proratedNonTaxableAllowances: 10000,
    nonRecurringTaxableAllowances: 0,
    otherOneOffEarnings: 0,
    moduleFuelAllowanceAmount: 35000,
    isFuelTaxable: false,
    isFuelRecurring: true,
  });
  assert.equal(taxExempt.moduleFuelNonTaxable, 35000);
  assert.equal(taxExempt.baseRecurringMonthlyTaxable, 90000);
  assert.equal(taxExempt.oneOffTaxableAdditions, 0);
});
