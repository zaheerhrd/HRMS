import { summarizePayrollAttendance } from './attendanceHalfDayHelper.ts';

export interface FuelComponentLike {
  componentCode?: string | null;
  componentName?: string | null;
}

export function isFuelComponentRef(comp: FuelComponentLike): boolean {
  const code = String(comp?.componentCode || '').toUpperCase().trim();
  const name = String(comp?.componentName || '').toUpperCase().trim();
  return (
    code === 'FUEL_ALLOWANCE' ||
    code === 'FUEL' ||
    code === 'FUEL_ALW' ||
    name === 'FUEL ALLOWANCE'
  );
}

/**
 * Applies configured currency rounding rule consistently across fuel engine and manual adjustments.
 */
export function applyFuelRounding(amount: number, roundingRule: string): number {
  if (roundingRule === 'TWO_DECIMALS') {
    return Math.round(amount * 100) / 100;
  }
  if (roundingRule === 'CEIL') {
    return Math.ceil(amount);
  }
  if (roundingRule === 'FLOOR') {
    return Math.floor(amount);
  }
  return Math.round(amount);
}

export function toIsoDate(val: string | Date | null | undefined): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString().substring(0, 10);
  return String(val).substring(0, 10);
}

export function parseUtcMs(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function countDaysInclusiveUtc(startStr: string, endStr: string): number {
  if (endStr < startStr) return 0;
  const diff = Math.round((parseUtcMs(endStr) - parseUtcMs(startStr)) / 86400000) + 1;
  return Math.max(0, diff);
}

export function enumerateDatesUtc(startStr: string, endStr: string): string[] {
  const result: string[] = [];
  if (endStr < startStr) return result;
  let curMs = parseUtcMs(startStr);
  const endMs = parseUtcMs(endStr);
  while (curMs <= endMs) {
    result.push(new Date(curMs).toISOString().substring(0, 10));
    curMs += 86400000;
  }
  return result;
}

export interface FuelEmploymentSpan {
  periodDaysCount: number;
  effectiveStartStr: string;
  effectiveEndStr: string;
  unEmployedDays: number;
  joinedAfterPeriod: boolean;
}

export function resolveFuelEmploymentSpan(params: {
  periodStartDate: string;
  periodEndDate: string;
  empJoiningDate?: string | Date | null;
  empExitDate?: string | Date | null;
}): FuelEmploymentSpan {
  const pStartStr = toIsoDate(params.periodStartDate)!;
  const pEndStr = toIsoDate(params.periodEndDate)!;
  const [, endMonth] = pEndStr.split('-').map(Number);
  const [endYear] = pEndStr.split('-').map(Number);
  const monthDaysCount = new Date(endYear, endMonth, 0).getDate();
  const periodDaysCount = countDaysInclusiveUtc(pStartStr, pEndStr) || monthDaysCount;

  const empJoiningDateStr = toIsoDate(params.empJoiningDate);
  const empExitDateStr = toIsoDate(params.empExitDate);

  if (empJoiningDateStr && empJoiningDateStr > pEndStr) {
    return {
      periodDaysCount,
      effectiveStartStr: pStartStr,
      effectiveEndStr: pEndStr,
      unEmployedDays: periodDaysCount,
      joinedAfterPeriod: true,
    };
  }

  let effectiveStartStr = pStartStr;
  let effectiveEndStr = pEndStr;
  let unEmployedDays = 0;

  if (empJoiningDateStr && empJoiningDateStr > pStartStr) {
    effectiveStartStr = empJoiningDateStr;
    unEmployedDays += countDaysInclusiveUtc(pStartStr, empJoiningDateStr) - 1;
  }
  if (empExitDateStr && empExitDateStr < pStartStr) {
    unEmployedDays = periodDaysCount;
  } else if (empExitDateStr && empExitDateStr < pEndStr) {
    effectiveEndStr = empExitDateStr;
    unEmployedDays += countDaysInclusiveUtc(empExitDateStr, pEndStr) - 1;
  }

  unEmployedDays = Math.min(periodDaysCount, Math.max(0, unEmployedDays));
  return {
    periodDaysCount,
    effectiveStartStr,
    effectiveEndStr,
    unEmployedDays,
    joinedAfterPeriod: false,
  };
}

export interface FuelPayableComputationInput {
  allocatedLitres: number;
  ratePerLitre: number;
  roundingRule: string;
  prorationBasis: string;
  includeApprovedLeaveInPayableDays: boolean;
  includeWeeklyOffsInPayableDays: boolean;
  includeHolidaysInPayableDays: boolean;
  missingAttendancePolicy: string;
  periodDaysCount: number;
  unEmployedDays: number;
  empJoiningDateStr: string | null;
  empExitDateStr: string | null;
  attendanceRecords: any[];
  hasAttendanceLogs: boolean;
  unpaidLeaveUnitsByDate: Map<string, number>;
  explicitUnloggedLwpDays: number;
  totalLwpDaysFromLeaves: number;
  unloggedWeeklyOffDays: number;
  unloggedHolidayDays: number;
  scheduledWorkingDaysCount?: number;
  adjustmentAmount: number;
  usedFallbackRate?: boolean;
}

export interface FuelPayableComputationResult {
  fullMonthlyAllowance: number;
  calendarDays: number;
  eligiblePayableDays: number;
  absentDaysDeducted: number;
  unroundedPayableAllowance: number;
  finalPayableAllowance: number;
  calculationStatus: 'CALCULATED' | 'FLAGGED_FOR_REVIEW';
  flagReason: string | null;
  explanation: string;
}

export function computeFuelAttendanceAndPayable(
  input: FuelPayableComputationInput
): FuelPayableComputationResult {
  const {
    allocatedLitres,
    ratePerLitre,
    roundingRule,
    prorationBasis,
    includeApprovedLeaveInPayableDays,
    includeWeeklyOffsInPayableDays,
    includeHolidaysInPayableDays,
    missingAttendancePolicy,
    periodDaysCount,
    unEmployedDays,
    empJoiningDateStr,
    empExitDateStr,
    attendanceRecords,
    hasAttendanceLogs,
    unpaidLeaveUnitsByDate,
    explicitUnloggedLwpDays,
    totalLwpDaysFromLeaves,
    unloggedWeeklyOffDays,
    unloggedHolidayDays,
    scheduledWorkingDaysCount,
    adjustmentAmount,
    usedFallbackRate,
  } = input;

  const summary = summarizePayrollAttendance({
    records: attendanceRecords,
    totalPeriodDays: periodDaysCount,
    empJoiningDateStr,
    empExitDateStr,
    unEmployedDays,
    unpaidLeaveUnitsByDate,
    explicitUnloggedLwpDays,
    totalLwpDaysFromLeaves,
    isOvertimeEligible: false,
    hasAttendanceLogs,
    missingAttendancePolicy,
    unloggedWeeklyOffDays,
    unloggedHolidayDays,
  });

  let flagReason: string | null = null;
  let calculationStatus: 'CALCULATED' | 'FLAGGED_FOR_REVIEW' = 'CALCULATED';

  let workedDays = summary.workedDays;
  let absentDays = summary.absentDays;
  const totalLwpDays = summary.lwpDays;

  if (unEmployedDays >= periodDaysCount) {
    workedDays = 0;
    absentDays = 0;
  } else if (!hasAttendanceLogs) {
    if (missingAttendancePolicy === 'ZERO_PAY_ON_MISSING_ATTENDANCE') {
      absentDays = Math.max(0, periodDaysCount - unEmployedDays - totalLwpDays);
      workedDays = 0;
      calculationStatus = 'FLAGGED_FOR_REVIEW';
      flagReason = 'ZERO_PAY_ON_MISSING_ATTENDANCE: No daily attendance logs found for period';
    } else {
      workedDays = Math.max(0, periodDaysCount - unEmployedDays - totalLwpDays);
      absentDays = 0;
      calculationStatus = 'FLAGGED_FOR_REVIEW';
      flagReason = 'NO_ATTENDANCE_LOGS_FOUND: Defaulted by ASSUME_PRESENT_WITH_WARNING policy';
    }
  }

  if (usedFallbackRate && !flagReason) {
    calculationStatus = 'FLAGGED_FOR_REVIEW';
    flagReason = `NO_APPROVED_FUEL_RATE: Fallback Rs. ${ratePerLitre}/L applied`;
  }

  let denominatorDays = periodDaysCount;
  let eligiblePayableDays = workedDays;

  if (prorationBasis === 'WORKING_DAYS') {
    denominatorDays = Math.max(1, scheduledWorkingDaysCount ?? periodDaysCount);
    if (unEmployedDays >= periodDaysCount) {
      eligiblePayableDays = 0;
    } else if (!hasAttendanceLogs) {
      eligiblePayableDays =
        missingAttendancePolicy === 'ZERO_PAY_ON_MISSING_ATTENDANCE'
          ? 0
          : Math.max(0, Math.round((denominatorDays - totalLwpDays - unEmployedDays) * 10) / 10);
    } else {
      const workedHalfDaysTotal =
        summary.paidHalfDays + summary.unpaidHalfDays + summary.lwpHalfDays;
      const workedOnDutyDays =
        summary.presentDays +
        summary.offDayWorkedDays +
        summary.holidayWorkedDays +
        workedHalfDaysTotal * 0.5 +
        (includeApprovedLeaveInPayableDays ? summary.paidLeaves : 0);
      eligiblePayableDays = Math.max(
        0,
        Math.min(denominatorDays, Math.round(workedOnDutyDays * 10) / 10)
      );
    }
  } else {
    denominatorDays = periodDaysCount;
    eligiblePayableDays = workedDays;

    if (!includeWeeklyOffsInPayableDays) {
      eligiblePayableDays = Math.max(0, eligiblePayableDays - summary.weeklyOffDays);
    }
    if (!includeHolidaysInPayableDays) {
      eligiblePayableDays = Math.max(0, eligiblePayableDays - summary.holidayDays);
    }
    if (!includeApprovedLeaveInPayableDays) {
      eligiblePayableDays = Math.max(0, eligiblePayableDays - summary.paidLeaves);
    }

    eligiblePayableDays = Math.max(
      0,
      Math.min(denominatorDays, Math.round(eligiblePayableDays * 10) / 10)
    );
  }

  const absentDaysDeducted = Math.max(
    0,
    Math.round((denominatorDays - eligiblePayableDays) * 10) / 10
  );

  const fullMonthlyAllowance =
    roundingRule === 'TWO_DECIMALS'
      ? Math.round(allocatedLitres * ratePerLitre * 100) / 100
      : Math.round(allocatedLitres * ratePerLitre);

  const unroundedPayableAllowance =
    denominatorDays > 0 ? (fullMonthlyAllowance * eligiblePayableDays) / denominatorDays : 0;

  const baseRoundedPayable = applyFuelRounding(unroundedPayableAllowance, roundingRule);
  const finalPayableAllowance = Math.max(
    0,
    applyFuelRounding(baseRoundedPayable + Number(adjustmentAmount || 0), roundingRule)
  );

  const deductedHalfDaysCount =
    summary.unpaidHalfDays +
    summary.lwpHalfDays +
    (includeApprovedLeaveInPayableDays ? 0 : summary.paidHalfDays);

  const basisLabel = prorationBasis === 'WORKING_DAYS' ? 'working days' : 'payable days';
  const detailParts: string[] = [];
  if (absentDays > 0) detailParts.push(`${absentDays} absent`);
  if (deductedHalfDaysCount > 0 && eligiblePayableDays < denominatorDays) {
    detailParts.push(`${deductedHalfDaysCount} half-day(s)`);
  }
  if (totalLwpDays > 0) detailParts.push(`${totalLwpDays} LWP`);
  if (unEmployedDays > 0) detailParts.push(`${unEmployedDays} non-employed`);
  const detailSuffix =
    detailParts.length > 0
      ? `deducted: ${absentDaysDeducted} day(s) [${detailParts.join(', ')}]`
      : `absent deducted: ${absentDaysDeducted} day(s)`;

  const explanation = `${allocatedLitres} Litres @ Rs. ${ratePerLitre}/L = Rs. ${fullMonthlyAllowance.toLocaleString()} x ${eligiblePayableDays}/${denominatorDays} ${basisLabel} = Rs. ${finalPayableAllowance.toLocaleString()} (${detailSuffix})`;

  return {
    fullMonthlyAllowance,
    calendarDays: denominatorDays,
    eligiblePayableDays,
    absentDaysDeducted,
    unroundedPayableAllowance,
    finalPayableAllowance,
    calculationStatus,
    flagReason,
    explanation,
  };
}

export interface ModuleFuelTaxInput {
  earnedGrossSalary: number;
  proratedNonTaxableAllowances: number;
  nonRecurringTaxableAllowances: number;
  otherOneOffEarnings: number;
  moduleFuelAllowanceAmount: number;
  isFuelTaxable: boolean;
  isFuelRecurring: boolean;
}

export interface ModuleFuelTaxResult {
  moduleFuelRecurringTaxable: number;
  moduleFuelNonRecurringTaxable: number;
  moduleFuelNonTaxable: number;
  baseRecurringMonthlyTaxable: number;
  oneOffTaxableAdditions: number;
}

/**
 * Incorporates Benefit-module Fuel Allowance cleanly into FBR taxable income bases.
 * Note: earnedGrossSalary only reflects Step 2 compensation components, so:
 * - Taxable recurring module fuel MUST be added to baseRecurringMonthlyTaxable.
 * - Taxable non-recurring module fuel MUST be added to oneOffTaxableAdditions.
 * - Tax-exempt module fuel MUST NOT reduce earnedGrossSalary's taxable income.
 */
export function calculateModuleFuelTaxAdjustments(
  input: ModuleFuelTaxInput
): ModuleFuelTaxResult {
  const fuelAmt = Math.max(0, Math.round(Number(input.moduleFuelAllowanceAmount || 0)));
  let moduleFuelRecurringTaxable = 0;
  let moduleFuelNonRecurringTaxable = 0;
  let moduleFuelNonTaxable = 0;

  if (fuelAmt > 0) {
    if (input.isFuelTaxable) {
      if (input.isFuelRecurring) {
        moduleFuelRecurringTaxable = fuelAmt;
      } else {
        moduleFuelNonRecurringTaxable = fuelAmt;
      }
    } else {
      moduleFuelNonTaxable = fuelAmt;
    }
  }

  const baseRecurringMonthlyTaxable = Math.max(
    0,
    Math.round(
      Math.max(0, input.earnedGrossSalary) -
        Math.max(0, input.proratedNonTaxableAllowances) +
        moduleFuelRecurringTaxable
    )
  );

  const oneOffTaxableAdditions = Math.max(
    0,
    Math.round(
      Math.max(0, input.nonRecurringTaxableAllowances) +
        moduleFuelNonRecurringTaxable +
        Math.max(0, input.otherOneOffEarnings)
    )
  );

  return {
    moduleFuelRecurringTaxable,
    moduleFuelNonRecurringTaxable,
    moduleFuelNonTaxable,
    baseRecurringMonthlyTaxable,
    oneOffTaxableAdditions,
  };
}
