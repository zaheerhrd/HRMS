import { randomUUID } from 'crypto';
import { db } from '../db/index.ts';
import {
  fuelAllowanceSettings,
  fuelRates,
  fuelAllocations,
  fuelCalculations,
  payrollPeriods,
  payrollSettings,
  dailyAttendance,
  employees,
  leaveApplications,
  leaveApplicationDays,
  leaveTypes,
} from '../db/schema.ts';
import { eq, and, gt, inArray, lt, lte, gte, or, sql, desc, isNull } from 'drizzle-orm';
import {
  resolveEmployeeWeeklyOff,
  loadCompanyPeriodHolidayDates,
  resolveUnloggedPeriodOffAndHolidays,
  resolveEmployeeLastWorkingDate,
} from './attendanceEngine.ts';
import {
  applyFuelRounding,
  computeFuelAttendanceAndPayable,
  enumerateDatesUtc,
  parseUtcMs,
  resolveFuelEmploymentSpan,
  toIsoDate,
} from './fuelAllowanceHelper.ts';

export { applyFuelRounding };

export interface FuelCalculationParams {
  companyId: string;
  payrollPeriodId: string;
  employeeId?: string; // Optional: single employee calculation
  userId?: string;
}

export interface EmployeeFuelResult {
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  salaryMonth: string;
  payrollPeriodId: string;
  fuelAllocationId: string;
  fuelRateId: string;
  fuelType: string;
  allocatedLitres: number;
  ratePerLitre: number;
  fullMonthlyAllowance: number;
  calendarDays: number;
  eligiblePayableDays: number;
  absentDaysDeducted: number;
  unroundedPayableAllowance: number;
  finalPayableAllowance: number;
  adjustmentAmount: number;
  prorationBasis: string;
  autoIncludeInPayroll: boolean;
  calculationStatus: 'CALCULATED' | 'FLAGGED_FOR_REVIEW' | 'VERIFIED' | 'FINALIZED';
  flagReason?: string | null;
  explanation: string;
}

/**
 * Calculates fuel allowance for a specific employee in a specific payroll period.
 * Evaluates full attendance logs, missing/unpunched days (matching payrollEngine parity),
 * half days, LWP, joining/exit proration, and Fuel Settings (CALENDAR_DAYS vs WORKING_DAYS).
 */
export async function calculateSingleEmployeeFuel(
  employeeId: string,
  payrollPeriodId: string
): Promise<EmployeeFuelResult | null> {
  // 1. Fetch Payroll Period
  const [period] = await db
    .select()
    .from(payrollPeriods)
    .where(eq(payrollPeriods.id, payrollPeriodId));

  if (!period) throw new Error(`Payroll period ${payrollPeriodId} not found`);

  // 2. Fetch Employee
  const [emp] = await db
    .select()
    .from(employees)
    .where(eq(employees.id, employeeId));

  if (!emp) throw new Error(`Employee ${employeeId} not found`);

  // 3. Fetch Company Fuel Settings & Payroll Settings
  const [settings] = await db
    .select()
    .from(fuelAllowanceSettings)
    .where(eq(fuelAllowanceSettings.companyId, period.companyId));

  const [companyPayrollSettings] = await db
    .select()
    .from(payrollSettings)
    .where(eq(payrollSettings.companyId, period.companyId));

  const roundingRule = settings?.roundingRule || 'NEAREST_WHOLE_RUPEE';
  const prorationBasis = settings?.prorationBasis || 'CALENDAR_DAYS';
  const includeApprovedLeaveInPayableDays = settings?.includeApprovedLeaveInPayableDays !== false;
  const includeWeeklyOffsInPayableDays = settings?.includeWeeklyOffsInPayableDays !== false;
  const includeHolidaysInPayableDays = settings?.includeHolidaysInPayableDays !== false;
  const autoIncludeInPayroll = settings?.autoIncludeInPayroll !== false;
  const requireApprovalForRate = Boolean(settings?.requireApprovalForRate);
  const missingAttendancePolicy =
    companyPayrollSettings?.missingAttendancePolicy || 'ZERO_PAY_ON_MISSING_ATTENDANCE';

  // 4. Determine Effective Fuel Allocation for the Employee
  const [allocation] = await db
    .select()
    .from(fuelAllocations)
    .where(
      and(
        eq(fuelAllocations.employeeId, employeeId),
        eq(fuelAllocations.status, 'ACTIVE'),
        lte(fuelAllocations.effectiveFrom, period.endDate),
        or(isNull(fuelAllocations.effectiveTo), gte(fuelAllocations.effectiveTo, period.startDate))
      )
    )
    .orderBy(desc(fuelAllocations.effectiveFrom))
    .limit(1);

  if (!allocation) {
    return null;
  }

  const fuelType = allocation.fuelType || settings?.defaultFuelType || 'PETROL';
  const allocatedLitres = Number(allocation.allocatedLitres);

  // 5. Fetch Applicable Fuel Rate for this specific Payroll Period / Month
  const allowedRateStatuses = requireApprovalForRate ? ['APPROVED'] : ['APPROVED', 'ACTIVE'];

  let [rate] = await db
    .select()
    .from(fuelRates)
    .where(
      and(
        eq(fuelRates.companyId, period.companyId),
        eq(fuelRates.payrollPeriodId, payrollPeriodId),
        eq(fuelRates.fuelType, fuelType),
        inArray(fuelRates.status, allowedRateStatuses)
      )
    )
    .orderBy(desc(fuelRates.effectiveDate))
    .limit(1);

  if (!rate) {
    const [companyMonthRate] = await db
      .select()
      .from(fuelRates)
      .where(
        and(
          eq(fuelRates.companyId, period.companyId),
          eq(fuelRates.salaryMonth, period.salaryMonth),
          eq(fuelRates.fuelType, fuelType),
          inArray(fuelRates.status, allowedRateStatuses)
        )
      )
      .orderBy(desc(fuelRates.effectiveDate))
      .limit(1);
    if (companyMonthRate) rate = companyMonthRate;
  }

  if (!rate) {
    const [fallbackRate] = await db
      .select()
      .from(fuelRates)
      .where(
        and(
          eq(fuelRates.salaryMonth, period.salaryMonth),
          eq(fuelRates.fuelType, fuelType),
          inArray(fuelRates.status, allowedRateStatuses)
        )
      )
      .orderBy(desc(fuelRates.effectiveDate))
      .limit(1);
    if (fallbackRate) rate = fallbackRate;
  }

  if (!rate) {
    const [latestApproved] = await db
      .select()
      .from(fuelRates)
      .where(
        and(
          eq(fuelRates.companyId, period.companyId),
          eq(fuelRates.fuelType, fuelType),
          inArray(fuelRates.status, allowedRateStatuses)
        )
      )
      .orderBy(desc(fuelRates.salaryMonth), desc(fuelRates.effectiveDate))
      .limit(1);
    if (latestApproved) rate = latestApproved;
  }

  if (!rate) {
    const [anyLatest] = await db
      .select()
      .from(fuelRates)
      .where(and(eq(fuelRates.fuelType, fuelType), inArray(fuelRates.status, allowedRateStatuses)))
      .orderBy(desc(fuelRates.salaryMonth), desc(fuelRates.effectiveDate))
      .limit(1);
    if (anyLatest) rate = anyLatest;
  }

  const usedFallbackRate = !rate || Number(rate.ratePerLitre) <= 0;
  const ratePerLitre = !usedFallbackRate ? Number(rate.ratePerLitre) : 350.0;

  // 6. Period Calendar Boundaries & Employment Span
  const pStartStr = toIsoDate(period.startDate)!;
  const pEndStr = toIsoDate(period.endDate)!;
  const empJoiningDateStr = toIsoDate(emp.joiningDate);
  const empExitDateStr = await resolveEmployeeLastWorkingDate(employeeId, emp.lastWorkingDate);

  const span = resolveFuelEmploymentSpan({
    periodStartDate: pStartStr,
    periodEndDate: pEndStr,
    empJoiningDate: empJoiningDateStr,
    empExitDate: empExitDateStr,
  });

  if (span.joinedAfterPeriod) {
    return null;
  }

  const { periodDaysCount, effectiveStartStr, effectiveEndStr, unEmployedDays } = span;

  // 7. Fetch Daily Attendance & Approved Unpaid Leave (LWP)
  const rawAttendance = await db
    .select()
    .from(dailyAttendance)
    .where(
      and(
        eq(dailyAttendance.employeeId, employeeId),
        gte(dailyAttendance.attendanceDate, pStartStr),
        lte(dailyAttendance.attendanceDate, pEndStr)
      )
    );

  // Deduplicate by attendanceDate and keep strictly active employment span
  const attendanceByDate = new Map<string, (typeof rawAttendance)[number]>();
  if (unEmployedDays < periodDaysCount) {
    for (const att of rawAttendance) {
      const dStr = toIsoDate(att.attendanceDate);
      if (!dStr || dStr < effectiveStartStr || dStr > effectiveEndStr) continue;
      if (String(att.attendanceStatus || '').toUpperCase() === 'NOT_SCHEDULED') continue;
      const existing = attendanceByDate.get(dStr);
      if (!existing) {
        attendanceByDate.set(dStr, att);
      } else {
        const attHasWork = Number(att.workedHours || 0) > 0 || Boolean(att.actualIn);
        const extHasWork = Number(existing.workedHours || 0) > 0 || Boolean(existing.actualIn);
        if (attHasWork && !extHasWork) {
          attendanceByDate.set(dStr, att);
        }
      }
    }
  }

  const unpaidLeaves = await db
    .select({
      app: leaveApplications,
      lt: leaveTypes,
    })
    .from(leaveApplications)
    .innerJoin(leaveTypes, eq(leaveApplications.leaveTypeId, leaveTypes.id))
    .where(
      and(
        eq(leaveApplications.employeeId, employeeId),
        eq(leaveApplications.status, 'APPROVED'),
        eq(leaveTypes.paidOrUnpaid, 'UNPAID'),
        lte(leaveApplications.fromDate, pEndStr),
        gte(leaveApplications.toDate, pStartStr)
      )
    );

  const unpaidLeaveUnitsByDate = new Map<string, number>();
  let totalLwpDaysFromLeaves = 0;

  for (const ul of unpaidLeaves) {
    const appDays = await db
      .select()
      .from(leaveApplicationDays)
      .where(
        and(
          eq(leaveApplicationDays.applicationId, ul.app.id),
          eq(leaveApplicationDays.isCounted, true)
        )
      );

    if (appDays.length > 0) {
      for (const dRow of appDays) {
        const dStr = toIsoDate(dRow.leaveDate);
        if (!dStr || dStr < effectiveStartStr || dStr > effectiveEndStr) continue;
        const unit = String(dRow.dayType || '').includes('HALF')
          ? 0.5
          : Number(dRow.leaveUnits || 1);
        unpaidLeaveUnitsByDate.set(dStr, (unpaidLeaveUnitsByDate.get(dStr) || 0) + unit);
        totalLwpDaysFromLeaves += unit;
      }
    } else {
      const lFrom = toIsoDate(ul.app.fromDate) || pStartStr;
      const lTo = toIsoDate(ul.app.toDate) || pEndStr;
      if (empExitDateStr && lFrom > empExitDateStr) continue;
      const clampedFrom = lFrom < effectiveStartStr ? effectiveStartStr : lFrom;
      const clampedTo = lTo > effectiveEndStr ? effectiveEndStr : lTo;
      if (clampedTo >= clampedFrom) {
        const datesInLeave = enumerateDatesUtc(clampedFrom, clampedTo);
        if (ul.app.isHalfDay && datesInLeave.length === 1) {
          const dStr = datesInLeave[0];
          unpaidLeaveUnitsByDate.set(dStr, (unpaidLeaveUnitsByDate.get(dStr) || 0) + 0.5);
          totalLwpDaysFromLeaves += 0.5;
        } else {
          const spanDays =
            Math.round((parseUtcMs(clampedTo) - parseUtcMs(clampedFrom)) / 86400000) + 1;
          const deducted =
            clampedFrom === lFrom && clampedTo === lTo
              ? Number(ul.app.workingDaysDeducted || ul.app.totalCalendarDays || spanDays)
              : spanDays;
          totalLwpDaysFromLeaves += deducted;
          for (const d of datesInLeave) {
            unpaidLeaveUnitsByDate.set(d, 1);
          }
        }
      }
    }
  }

  const hasAttendanceLogs = attendanceByDate.size > 0;
  const periodHolidaySet =
    unEmployedDays < periodDaysCount && (hasAttendanceLogs || prorationBasis === 'WORKING_DAYS')
      ? await loadCompanyPeriodHolidayDates(period.companyId, pStartStr, pEndStr)
      : new Set<string>();

  let unloggedWeeklyOffDays = 0;
  let unloggedHolidayDays = 0;
  if (hasAttendanceLogs && unEmployedDays < periodDaysCount && effectiveStartStr <= effectiveEndStr) {
    const recordedOrLwpDates = new Set<string>([
      ...attendanceByDate.keys(),
      ...unpaidLeaveUnitsByDate.keys(),
    ]);
    const unloggedSchedule = await resolveUnloggedPeriodOffAndHolidays({
      employeeId,
      companyId: period.companyId,
      assignedShiftId: emp.shiftId,
      startDateStr: effectiveStartStr,
      endDateStr: effectiveEndStr,
      lastWorkingDate: empExitDateStr,
      recordedDates: recordedOrLwpDates,
      holidayDates: periodHolidaySet,
    });
    unloggedWeeklyOffDays = unloggedSchedule.unloggedWeeklyOffDays;
    unloggedHolidayDays = unloggedSchedule.unloggedHolidayDays;
  }

  const explicitUnloggedLwpDays = Array.from(unpaidLeaveUnitsByDate.keys()).filter(
    (dStr) => dStr >= effectiveStartStr && dStr <= effectiveEndStr && !attendanceByDate.has(dStr)
  ).length;

  let scheduledWorkingDaysCount: number | undefined = undefined;
  if (prorationBasis === 'WORKING_DAYS') {
    const allDates = enumerateDatesUtc(pStartStr, pEndStr);
    let workingCount = 0;
    for (const dStr of allDates) {
      const att = attendanceByDate.get(dStr);
      const isAttHoliday = att?.attendanceStatus === 'HOLIDAY' || periodHolidaySet.has(dStr);
      if (isAttHoliday) continue;
      if (att?.attendanceStatus === 'WEEKLY_OFF' || att?.attendanceStatus === 'REST_DAY') continue;
      if (!att && (emp.shiftId || period.companyId)) {
        const wOff = await resolveEmployeeWeeklyOff(emp.id, dStr, emp.shiftId, period.companyId);
        if (wOff.isWeeklyOff) continue;
      }
      workingCount += 1;
    }
    scheduledWorkingDaysCount = Math.max(1, workingCount);
  }

  // Check existing fuel calculation to preserve manual adjustments if any
  const [existingCalc] = await db
    .select()
    .from(fuelCalculations)
    .where(
      and(
        eq(fuelCalculations.payrollPeriodId, payrollPeriodId),
        eq(fuelCalculations.employeeId, employeeId)
      )
    );

  const adjustmentAmount = existingCalc ? Number(existingCalc.adjustmentAmount || 0) : 0;

  const computed = computeFuelAttendanceAndPayable({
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
    attendanceRecords: Array.from(attendanceByDate.values()),
    hasAttendanceLogs,
    unpaidLeaveUnitsByDate,
    explicitUnloggedLwpDays,
    totalLwpDaysFromLeaves,
    unloggedWeeklyOffDays,
    unloggedHolidayDays,
    scheduledWorkingDaysCount,
    adjustmentAmount,
    usedFallbackRate,
  });

  return {
    employeeId,
    employeeCode: emp.employeeId,
    employeeName: emp.fullName,
    salaryMonth: period.salaryMonth,
    payrollPeriodId,
    fuelAllocationId: allocation.id,
    fuelRateId: rate ? rate.id : (null as any),
    fuelType,
    allocatedLitres,
    ratePerLitre,
    fullMonthlyAllowance: computed.fullMonthlyAllowance,
    calendarDays: computed.calendarDays,
    eligiblePayableDays: computed.eligiblePayableDays,
    absentDaysDeducted: computed.absentDaysDeducted,
    unroundedPayableAllowance: computed.unroundedPayableAllowance,
    finalPayableAllowance: computed.finalPayableAllowance,
    adjustmentAmount,
    prorationBasis,
    autoIncludeInPayroll,
    calculationStatus: computed.calculationStatus,
    flagReason: computed.flagReason,
    explanation: computed.explanation,
  };
}

/**
 * Persists or updates a single employee fuel calculation into `fuel_calculations`,
 * preserving manual adjustments and optional payroll linkage.
 */
export async function upsertEmployeeFuelCalculation(
  companyId: string,
  calc: EmployeeFuelResult,
  options?: { payrollEmployeeResultId?: string; isIncludedInPayroll?: boolean }
): Promise<void> {
  const [existing] = await db
    .select()
    .from(fuelCalculations)
    .where(
      and(
        eq(fuelCalculations.payrollPeriodId, calc.payrollPeriodId),
        eq(fuelCalculations.employeeId, calc.employeeId)
      )
    );

  if (existing) {
    await db
      .update(fuelCalculations)
      .set({
        fuelAllocationId: calc.fuelAllocationId,
        fuelRateId: calc.fuelRateId,
        salaryMonth: calc.salaryMonth,
        fuelType: calc.fuelType,
        allocatedLitres: calc.allocatedLitres.toFixed(2),
        ratePerLitre: calc.ratePerLitre.toFixed(2),
        fullMonthlyAllowance: calc.fullMonthlyAllowance.toFixed(2),
        calendarDays: calc.calendarDays,
        eligiblePayableDays: calc.eligiblePayableDays.toFixed(2),
        absentDaysDeducted: calc.absentDaysDeducted.toFixed(2),
        unroundedPayableAllowance: calc.unroundedPayableAllowance.toFixed(4),
        finalPayableAllowance: calc.finalPayableAllowance.toFixed(2),
        calculationStatus: calc.calculationStatus,
        flagReason: calc.flagReason,
        remarks: calc.explanation,
        ...(options?.payrollEmployeeResultId !== undefined
          ? { payrollEmployeeResultId: options.payrollEmployeeResultId }
          : {}),
        ...(options?.isIncludedInPayroll !== undefined
          ? { isIncludedInPayroll: options.isIncludedInPayroll }
          : {}),
        calculatedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(fuelCalculations.id, existing.id));
  } else {
    await db.insert(fuelCalculations).values({
      id: randomUUID(),
      companyId,
      payrollPeriodId: calc.payrollPeriodId,
      employeeId: calc.employeeId,
      fuelAllocationId: calc.fuelAllocationId,
      fuelRateId: calc.fuelRateId,
      salaryMonth: calc.salaryMonth,
      fuelType: calc.fuelType,
      allocatedLitres: calc.allocatedLitres.toFixed(2),
      ratePerLitre: calc.ratePerLitre.toFixed(2),
      fullMonthlyAllowance: calc.fullMonthlyAllowance.toFixed(2),
      calendarDays: calc.calendarDays,
      eligiblePayableDays: calc.eligiblePayableDays.toFixed(2),
      absentDaysDeducted: calc.absentDaysDeducted.toFixed(2),
      unroundedPayableAllowance: calc.unroundedPayableAllowance.toFixed(4),
      finalPayableAllowance: calc.finalPayableAllowance.toFixed(2),
      adjustmentAmount: '0.00',
      calculationStatus: calc.calculationStatus,
      flagReason: calc.flagReason,
      payrollEmployeeResultId: options?.payrollEmployeeResultId || null,
      isIncludedInPayroll: options?.isIncludedInPayroll ?? true,
      remarks: calc.explanation,
    });
  }
}

/**
 * Calculates and persists fuel allowances for all eligible employees for a given payroll period
 */
export async function calculatePeriodFuelAllowances(params: FuelCalculationParams) {
  const { companyId, payrollPeriodId, employeeId } = params;

  const [period] = await db
    .select()
    .from(payrollPeriods)
    .where(eq(payrollPeriods.id, payrollPeriodId));

  if (!period) throw new Error('Payroll period not found');

  // Purge any prior fuel calculation rows in this period for employees who joined after period.endDate or exited before period.startDate
  if (!employeeId) {
    const futureJoinersInFuel = await db
      .select({ id: fuelCalculations.id })
      .from(fuelCalculations)
      .innerJoin(employees, eq(fuelCalculations.employeeId, employees.id))
      .where(
        and(
          eq(fuelCalculations.payrollPeriodId, payrollPeriodId),
          or(
            gt(employees.joiningDate, period.endDate),
            lt(employees.lastWorkingDate, period.startDate)
          )
        )
      );
    if (futureJoinersInFuel.length > 0) {
      await db
        .delete(fuelCalculations)
        .where(inArray(fuelCalculations.id, futureJoinersInFuel.map((x) => x.id)));
    }
  }

  const allocations = await db
    .select({
      alloc: fuelAllocations,
      emp: employees,
    })
    .from(fuelAllocations)
    .innerJoin(employees, eq(fuelAllocations.employeeId, employees.id))
    .where(
      and(
        eq(fuelAllocations.companyId, companyId),
        eq(fuelAllocations.status, 'ACTIVE'),
        or(
          and(eq(employees.status, 'ACTIVE'), isNull(employees.lastWorkingDate)),
          gte(employees.lastWorkingDate, period.startDate)
        ),
        lte(employees.joiningDate, period.endDate),
        employeeId ? eq(fuelAllocations.employeeId, employeeId) : sql`TRUE`,
        lte(fuelAllocations.effectiveFrom, period.endDate),
        or(isNull(fuelAllocations.effectiveTo), gte(fuelAllocations.effectiveTo, period.startDate))
      )
    )
    .orderBy(desc(fuelAllocations.effectiveFrom));

  const seenEmployees = new Set<string>();
  const results: EmployeeFuelResult[] = [];

  for (const { emp } of allocations) {
    if (seenEmployees.has(emp.id)) continue;
    seenEmployees.add(emp.id);

    const calc = await calculateSingleEmployeeFuel(emp.id, payrollPeriodId);
    if (!calc) continue;

    results.push(calc);
    await upsertEmployeeFuelCalculation(companyId, calc);
  }

  return results;
}
