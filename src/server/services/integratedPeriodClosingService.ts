import { and, desc, eq, gte, lte, ne, or, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  fiscalYears,
  payrollPeriods,
  payrollEmployeeResults,
  attendancePeriods,
  dailyAttendance,
} from '../../db/schema.ts';
import { logAudit } from '../../middleware/audit.ts';
import { type PeriodClosingPreflight } from '../../types/fiscalYear.ts';

/**
 * Checks whether an attendance date falls within a CLOSED payroll/attendance period.
 * Upcoming and currently Open payroll months remain unlocked for attendance entry and device sync;
 * attendance is locked only after the payroll month has been closed.
 */
export async function isAttendanceDateLocked(
  companyId: string,
  dateStr: string
): Promise<{ isLocked: boolean; periodName?: string; periodId?: string }> {
  try {
    const [matchingPayrollPeriod] = await db
      .select({
        id: payrollPeriods.id,
        periodName: payrollPeriods.periodName,
        status: payrollPeriods.status,
        operationalStatus: payrollPeriods.operationalStatus,
        attendanceStatus: payrollPeriods.attendanceStatus,
        isLocked: payrollPeriods.isLocked,
      })
      .from(payrollPeriods)
      .where(
        and(
          eq(payrollPeriods.companyId, companyId),
          lte(payrollPeriods.startDate, dateStr),
          gte(payrollPeriods.endDate, dateStr)
        )
      )
      .limit(1);

    if (matchingPayrollPeriod) {
      const payrollClosed =
        matchingPayrollPeriod.operationalStatus === 'CLOSED' ||
        matchingPayrollPeriod.status === 'CLOSED' ||
        matchingPayrollPeriod.attendanceStatus === 'CLOSED' ||
        matchingPayrollPeriod.isLocked === true;

      if (payrollClosed) {
        return {
          isLocked: true,
          periodName: matchingPayrollPeriod.periodName,
          periodId: matchingPayrollPeriod.id,
        };
      }
      return { isLocked: false };
    }

    const [closedAttPeriod] = await db
      .select({
        id: attendancePeriods.id,
        periodName: attendancePeriods.periodName,
      })
      .from(attendancePeriods)
      .where(
        and(
          eq(attendancePeriods.companyId, companyId),
          lte(attendancePeriods.startDate, dateStr),
          gte(attendancePeriods.endDate, dateStr),
          eq(attendancePeriods.status, 'CLOSED')
        )
      )
      .limit(1);

    if (closedAttPeriod) {
      return {
        isLocked: true,
        periodName: closedAttPeriod.periodName,
        periodId: closedAttPeriod.id,
      };
    }
  } catch (err) {
    console.warn('[AttendanceLockCheck] Error verifying lock status:', err);
  }
  return { isLocked: false };
}

/**
 * Generates comprehensive preflight evaluation for closing a monthly period.
 */
export async function getPeriodClosingPreflight(
  fiscalYearId: string,
  periodId: string
): Promise<PeriodClosingPreflight> {
  const [period] = await db
    .select()
    .from(payrollPeriods)
    .where(
      and(
        eq(payrollPeriods.id, periodId),
        fiscalYearId ? eq(payrollPeriods.fiscalYearId, fiscalYearId) : sql`TRUE`
      )
    );

  if (!period) {
    throw new Error('Monthly period not found');
  }

  const effectiveFiscalYearId = period.fiscalYearId || fiscalYearId;
  const blockers: string[] = [];
  const warnings: string[] = [];

  // 1. Operational status validation
  if (period.status === 'CLOSED' || period.operationalStatus === 'CLOSED') {
    blockers.push(`Period #${period.sequenceNumber} (${period.periodName}) is already CLOSED.`);
  }

  // 2. Sequential closing validation: all previous periods in FY must be CLOSED
  let sequentialEligible = true;
  let sequentialError: string | null = null;
  let previousPeriodInfo = null;

  if (period.sequenceNumber && period.sequenceNumber > 1 && effectiveFiscalYearId) {
    const priorPeriods = await db
      .select()
      .from(payrollPeriods)
      .where(
        and(
          eq(payrollPeriods.fiscalYearId, effectiveFiscalYearId),
          sql`${payrollPeriods.sequenceNumber} < ${period.sequenceNumber}`
        )
      )
      .orderBy(desc(payrollPeriods.sequenceNumber));

    if (priorPeriods.length > 0) {
      const immediatePrior = priorPeriods[0];
      previousPeriodInfo = {
        sequenceNumber: immediatePrior.sequenceNumber || 1,
        periodName: immediatePrior.periodName,
        status: immediatePrior.status,
        isClosed: immediatePrior.status === 'CLOSED' || immediatePrior.operationalStatus === 'CLOSED',
      };

      const priorUnclosed = priorPeriods.filter(
        (p) => p.status !== 'CLOSED' && p.operationalStatus !== 'CLOSED'
      );
      if (priorUnclosed.length > 0) {
        sequentialEligible = false;
        sequentialError = `Sequential Closing Violation: Cannot close Period #${period.sequenceNumber} (${period.periodName}) because preceding Period #${priorUnclosed[0].sequenceNumber} (${priorUnclosed[0].periodName}) is still in '${priorUnclosed[0].status}' status.`;
        blockers.push(sequentialError);
      }
    }
  }

  // 3. Count daily attendance records that will be auto-locked
  const [dailyAttAgg] = await db
    .select({ count: sql<number>`count(*)` })
    .from(dailyAttendance)
    .where(
      and(
        eq(dailyAttendance.companyId, period.companyId),
        gte(dailyAttendance.attendanceDate, period.startDate),
        lte(dailyAttendance.attendanceDate, period.endDate)
      )
    );

  const attendanceRecordsCount = Number(dailyAttAgg?.count || 0);

  // 4. Payroll calculation, finalization & payment check
  const periodResults = await db
    .select({
      id: payrollEmployeeResults.id,
      netSalary: payrollEmployeeResults.netSalary,
      paymentStatus: payrollEmployeeResults.paymentStatus,
      bankTransferPayable: payrollEmployeeResults.bankTransferPayable,
      cashSalaryPayable: payrollEmployeeResults.cashSalaryPayable,
      bankPaymentStatus: payrollEmployeeResults.bankPaymentStatus,
      cashPaymentStatus: payrollEmployeeResults.cashPaymentStatus,
    })
    .from(payrollEmployeeResults)
    .where(eq(payrollEmployeeResults.payrollPeriodId, periodId));

  const totalProcessedEmployees = periodResults.length;
  const isFinalized =
    period.status === 'FINALIZED' || period.status === 'PAID' || period.status === 'CLOSED';
  const isApproved = isFinalized || period.status === 'APPROVED';

  const payableResults = periodResults.filter((r) => Number(r.netSalary || 0) > 0);
  const paidEmployees = payableResults.filter((r) => {
    const bankOk = Number(r.bankTransferPayable || 0) <= 0 || r.bankPaymentStatus === 'PAID';
    const cashOk = Number(r.cashSalaryPayable || 0) <= 0 || r.cashPaymentStatus === 'PAID';
    return r.paymentStatus === 'PAID' || (bankOk && cashOk);
  }).length;
  const unpaidEmployees = Math.max(0, payableResults.length - paidEmployees);
  const isPaid =
    period.status === 'PAID' || (payableResults.length > 0 && unpaidEmployees === 0);

  if (totalProcessedEmployees === 0) {
    blockers.push('No employee payroll calculations found. Payroll must be calculated before closing.');
  } else {
    if (!isFinalized) {
      warnings.push(
        `Payroll is in '${period.status}' status. Finalize payroll and settle salary payments before closing so slips and disbursement registers stay reconciled.`
      );
    }
    if (!isPaid && unpaidEmployees > 0) {
      warnings.push(
        `${unpaidEmployees} of ${payableResults.length} employee(s) have not yet been marked as PAID via bank/cash disbursement.`
      );
    }
  }

  // 5. Statutory deduction totals
  const [statutoryAgg] = await db
    .select({
      taxSum: sql<string>`coalesce(sum(cast(tax_deduction as numeric)), 0)`,
      eobiSum: sql<string>`coalesce(sum(cast(eobi_deduction as numeric)), 0)`,
      pessiSum: sql<string>`coalesce(sum(cast(pessi_deduction as numeric)), 0)`,
    })
    .from(payrollEmployeeResults)
    .where(eq(payrollEmployeeResults.payrollPeriodId, periodId));

  // 6. Next sequential period information
  let nextPeriodToOpen: {
    id: string;
    sequenceNumber: number;
    periodName: string;
    salaryMonth: string;
  } | null = null;
  let isLastPeriodOfYear = false;

  if (period.sequenceNumber && effectiveFiscalYearId) {
    const nextSeq = period.sequenceNumber + 1;
    const [nextP] = await db
      .select({
        id: payrollPeriods.id,
        sequenceNumber: payrollPeriods.sequenceNumber,
        periodName: payrollPeriods.periodName,
        salaryMonth: payrollPeriods.salaryMonth,
      })
      .from(payrollPeriods)
      .where(
        and(
          eq(payrollPeriods.fiscalYearId, effectiveFiscalYearId),
          eq(payrollPeriods.sequenceNumber, nextSeq)
        )
      );

    if (nextP && nextP.sequenceNumber) {
      nextPeriodToOpen = {
        id: nextP.id,
        sequenceNumber: nextP.sequenceNumber,
        periodName: nextP.periodName,
        salaryMonth: nextP.salaryMonth,
      };
    } else {
      isLastPeriodOfYear = true;
    }
  }

  return {
    periodId: period.id,
    periodName: period.periodName,
    sequenceNumber: period.sequenceNumber || 1,
    salaryMonth: period.salaryMonth,
    operationalStatus: (period.operationalStatus as any) || 'OPEN',
    targetOperationalStatus: 'CLOSED',
    status: period.status,
    attendanceStatus: period.attendanceStatus || 'OPEN',
    isLocked: period.isLocked,
    canClose: blockers.length === 0,
    sequentialEligible,
    sequentialError,
    previousPeriod: previousPeriodInfo,
    attendanceRecordsCount,
    nextPeriodToOpen,
    isLastPeriodOfYear,
    attendanceCheck: {
      status: period.attendanceStatus || 'OPEN',
      isClosed: period.attendanceStatus === 'CLOSED',
      totalPunchDays: attendanceRecordsCount,
      description: `Integrated Closing: ${attendanceRecordsCount} daily attendance records in [${period.startDate} to ${period.endDate}] will be closed & locked automatically while subsequent months' attendance stays open.`,
    },
    payrollCheck: {
      status: period.status,
      isCalculated: totalProcessedEmployees > 0,
      isApproved,
      totalEmployees: totalProcessedEmployees,
      grossPayroll: period.grossPayroll || '0.00',
      netPayroll: period.netPayroll || '0.00',
      description: isPaid
        ? `${totalProcessedEmployees} employee salaries finalized and fully paid.`
        : isFinalized
        ? `${totalProcessedEmployees} employee salaries finalized (${paidEmployees}/${payableResults.length} paid).`
        : `${totalProcessedEmployees} employee records calculated (status: ${period.status}). Closing will automatically seal payroll and close attendance.`,
    },
    paymentCheck: {
      isFinalized,
      isPaid,
      paidEmployees,
      unpaidEmployees,
      description: isPaid
        ? `All ${payableResults.length} payable employee salaries have been disbursed.`
        : `${paidEmployees}/${payableResults.length} payable employee salaries marked PAID (${unpaidEmployees} pending disbursement).`,
    },
    statutoryCheck: {
      eobiConfigured: true,
      pessiConfigured: true,
      taxDeductionsTotal: statutoryAgg?.taxSum || '0.00',
      description: `Income Tax: PKR ${Number(statutoryAgg?.taxSum || 0).toLocaleString()} • EOBI: PKR ${Number(statutoryAgg?.eobiSum || 0).toLocaleString()} • PESSI: PKR ${Number(statutoryAgg?.pessiSum || 0).toLocaleString()}`,
    },
    blockers,
    warnings,
  };
}

/**
 * Executes the integrated monthly closing process:
 * 1. Marks current payroll month as CLOSED (operationalStatus = 'CLOSED', isLocked = true).
 * 2. Locks all attendance records for this month.
 * 3. Locks corresponding payroll records.
 * 4. Automatically marks the next sequential month of the Fiscal Year as OPEN (operationalStatus = 'OPEN').
 * 5. Keeps every subsequent month as UPCOMING.
 */
export async function executeIntegratedPeriodClosing(
  fiscalYearId: string | null | undefined,
  periodId: string,
  userId?: string,
  closingRemarks?: string
) {
  const [period] = await db
    .select()
    .from(payrollPeriods)
    .where(
      and(
        eq(payrollPeriods.id, periodId),
        fiscalYearId ? eq(payrollPeriods.fiscalYearId, fiscalYearId) : sql`TRUE`
      )
    );

  if (!period) {
    throw new Error('Monthly period not found');
  }

  if (period.status === 'CLOSED' || period.operationalStatus === 'CLOSED') {
    throw new Error(`Period ${period.periodName} is already closed.`);
  }

  const effectiveFiscalYearId = period.fiscalYearId || fiscalYearId;

  // Sequential closing enforcement
  if (period.sequenceNumber && period.sequenceNumber > 1 && effectiveFiscalYearId) {
    const priorUnclosed = await db
      .select()
      .from(payrollPeriods)
      .where(
        and(
          eq(payrollPeriods.fiscalYearId, effectiveFiscalYearId),
          sql`${payrollPeriods.sequenceNumber} < ${period.sequenceNumber}`,
          ne(payrollPeriods.status, 'CLOSED')
        )
      )
      .orderBy(payrollPeriods.sequenceNumber);

    if (priorUnclosed.length > 0) {
      const firstUnclosed = priorUnclosed[0];
      throw new Error(
        `Sequential Closing Violation: Cannot close Period #${period.sequenceNumber} (${period.periodName}) because preceding Period #${firstUnclosed.sequenceNumber} (${firstUnclosed.periodName}) is still in '${firstUnclosed.status}' status.`
      );
    }
  }

  // 1. Lock daily attendance records for this period
  const lockedDailyAtt = await db
    .update(dailyAttendance)
    .set({
      isLocked: true,
      lockedAt: new Date(),
      lockedBy: userId || null,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(dailyAttendance.companyId, period.companyId),
        gte(dailyAttendance.attendanceDate, period.startDate),
        lte(dailyAttendance.attendanceDate, period.endDate)
      )
    )
    .returning({ id: dailyAttendance.id });

  // 2. Auto-close matching attendance period (update if present, or create CLOSED attendance cycle for audit)
  const [existingClosedAttPeriod] = await db
    .select()
    .from(attendancePeriods)
    .where(
      and(
        eq(attendancePeriods.companyId, period.companyId),
        eq(attendancePeriods.startDate, period.startDate),
        eq(attendancePeriods.endDate, period.endDate)
      )
    )
    .limit(1);

  const closingAttRemarks = `Auto-closed on Payroll Month Closing for Period #${period.sequenceNumber || ''} (${period.periodName})`;
  if (existingClosedAttPeriod) {
    await db
      .update(attendancePeriods)
      .set({
        status: 'CLOSED',
        closedAt: new Date(),
        closedBy: userId || null,
        remarks: closingAttRemarks,
        updatedAt: new Date(),
      })
      .where(eq(attendancePeriods.id, existingClosedAttPeriod.id));
  } else {
    await db.insert(attendancePeriods).values({
      companyId: period.companyId,
      periodName: `${period.periodName} Attendance`,
      periodCode: `ATT-${period.salaryMonth}-${period.companyId.slice(0, 6).toUpperCase()}`,
      startDate: period.startDate,
      endDate: period.endDate,
      status: 'CLOSED',
      closedAt: new Date(),
      closedBy: userId || null,
      remarks: closingAttRemarks,
    });
  }

  // 3. Lock employee payroll results
  await db
    .update(payrollEmployeeResults)
    .set({ finalizedStatus: 'FINALIZED' })
    .where(eq(payrollEmployeeResults.payrollPeriodId, periodId));

  // 4. Lock and close the current payroll period
  const [closedPeriod] = await db
    .update(payrollPeriods)
    .set({
      operationalStatus: 'CLOSED',
      status: 'CLOSED',
      attendanceStatus: 'CLOSED',
      isLocked: true,
      lockedAt: new Date(),
      lockedBy: userId || null,
      closedDate: new Date(),
      remarks: closingRemarks
        ? `${period.remarks || ''}\nClosed: ${closingRemarks}`
        : period.remarks,
      updatedAt: new Date(),
    })
    .where(eq(payrollPeriods.id, periodId))
    .returning();

  // 5. AUTOMATIC NEXT MONTH OPENING & SUBSEQUENT UPCOMING STAGING
  let nextOpenedPeriod = null;
  let isLastMonthOfFiscalYear = false;

  if (period.sequenceNumber && effectiveFiscalYearId) {
    const nextSeq = period.sequenceNumber + 1;
    const [nextP] = await db
      .select()
      .from(payrollPeriods)
      .where(
        and(
          eq(payrollPeriods.fiscalYearId, effectiveFiscalYearId),
          eq(payrollPeriods.sequenceNumber, nextSeq)
        )
      );

    if (nextP) {
      // 5a. Automatically mark next month as OPEN
      const [opened] = await db
        .update(payrollPeriods)
        .set({
          operationalStatus: 'OPEN',
          status: 'OPEN',
          attendanceStatus: 'OPEN',
          isLocked: false,
          updatedAt: new Date(),
        })
        .where(eq(payrollPeriods.id, nextP.id))
        .returning();

      nextOpenedPeriod = opened;

      // Ensure matching attendance period for the newly opened month is active
      const [existingNextAtt] = await db
        .select()
        .from(attendancePeriods)
        .where(
          and(
            eq(attendancePeriods.companyId, nextP.companyId),
            eq(attendancePeriods.startDate, nextP.startDate),
            eq(attendancePeriods.endDate, nextP.endDate)
          )
        );

      if (existingNextAtt) {
        await db
          .update(attendancePeriods)
          .set({ status: 'OPEN', updatedAt: new Date() })
          .where(eq(attendancePeriods.id, existingNextAtt.id));
      } else {
        await db.insert(attendancePeriods).values({
          companyId: nextP.companyId,
          periodName: `${nextP.periodName} Attendance`,
          periodCode: nextP.periodCode || `ATT-${nextP.salaryMonth}`,
          startDate: nextP.startDate,
          endDate: nextP.endDate,
          status: 'OPEN',
        });
      }

      // 5b. Keep every subsequent payroll month as UPCOMING while keeping attendance OPEN
      await db
        .update(payrollPeriods)
        .set({
          operationalStatus: 'UPCOMING',
          status: 'UPCOMING',
          attendanceStatus: 'OPEN',
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(payrollPeriods.fiscalYearId, effectiveFiscalYearId),
            sql`${payrollPeriods.sequenceNumber} > ${nextSeq}`,
            ne(payrollPeriods.status, 'CLOSED')
          )
        );
    } else {
      isLastMonthOfFiscalYear = true;
      // If Month 12 is closed, check if all periods are closed in this FY
      const unclosedInFY = await db
        .select()
        .from(payrollPeriods)
        .where(
          and(
            eq(payrollPeriods.fiscalYearId, effectiveFiscalYearId),
            ne(payrollPeriods.status, 'CLOSED')
          )
        );

      if (unclosedInFY.length === 0) {
        await db
          .update(fiscalYears)
          .set({ status: 'CLOSING', updatedAt: new Date() })
          .where(eq(fiscalYears.id, effectiveFiscalYearId));
      }
    }
  }

  await logAudit({
    userId,
    action: 'UPDATE',
    module: 'payroll',
    tableName: 'payroll_periods',
    recordId: periodId,
    newState: {
      action: 'INTEGRATED_PAYROLL_MONTH_CLOSING',
      closedPeriodId: closedPeriod.id,
      sequenceNumber: closedPeriod.sequenceNumber,
      operationalStatus: 'CLOSED',
      lockedAttendanceRecords: lockedDailyAtt.length,
      nextOpenedPeriodId: nextOpenedPeriod?.id || null,
      nextOpenedSequence: nextOpenedPeriod?.sequenceNumber || null,
    },
  });

  return {
    closedPeriod,
    nextOpenedPeriod,
    lockedAttendanceCount: lockedDailyAtt.length,
    isLastMonthOfFiscalYear,
    message: nextOpenedPeriod
      ? `Month #${closedPeriod.sequenceNumber} (${closedPeriod.periodName}) successfully CLOSED. ${lockedDailyAtt.length} daily attendance records locked. Next month #${nextOpenedPeriod.sequenceNumber} (${nextOpenedPeriod.periodName}) is now automatically OPEN.`
      : `Month #${closedPeriod.sequenceNumber} (${closedPeriod.periodName}) successfully CLOSED. ${lockedDailyAtt.length} attendance records locked. All 12 monthly periods are now closed and Fiscal Year is ready for Annual Year-End Closing.`,
  };
}
