import { Router, type Request, type Response, type NextFunction } from 'express';
import { randomUUID } from 'crypto';
import { db } from '../db/index.ts';
import {
  loanTypes,
  loanPolicies,
  loanApplications,
  loanApprovals,
  employeeLoans,
  loanDisbursements,
  loanRepaymentSchedules,
  salaryAdvances,
  loanRecoveries,
  loanAdjustments,
  loanAdjustmentRequests,
  loanSettlements,
  loanSettings,
  employees,
  companies,
  departments,
  designations,
  users,
  notifications,
  payrollPeriods,
  payrollEmployeeResults,
  draftPayrollBatches,
  draftPayrollEmployeeResults,
  payrollLoanDeductions,
  locations,
  fiscalYears,
  loanFiscalYearOpeningBalances,
} from '../db/schema.ts';
import { eq, and, desc, sql, inArray, or, ilike, isNull, isNotNull, asc, ne } from 'drizzle-orm';
import { type AuthRequest } from '../middleware/auth.ts';
import { logAudit } from '../middleware/audit.ts';
import { syncAllPostedPeriodsLoanRecoveries } from './payrollLoanRecoveryService.ts';
import { buildLoanAdjustmentInsertValues } from './loanAdjustmentHelper.ts';
import { aggregateEmployeeLoanLedger, type LedgerDeductionMode } from './employeeLoanLedgerHelper.ts';
import { FISCAL_MONTH_SLOTS, getFiscalYearStartYearForMonth } from './yearlyTaxReportHelper.ts';
import {
  buildBalancedRepaymentSchedulePlan,
  reconcileExistingLoanSchedules,
  capPayrollLoanDeduction,
  roundLoanAmount,
} from './loanScheduleHelper.ts';
import { validateInstallmentScheduleInputs } from '../utils/loanInstallmentPlan.ts';
import {
  classifySkippedInstalment,
  computeLoanAdjustmentSummary,
  computeLoanClosureSummary,
  computeLoanSettlementSummary,
  computeSalaryAdvanceRecoverySummary,
  computeSalaryAdvanceRegisterSummary,
  computeSkippedInstalmentSummary,
  matchesDateRange,
  resolveLoanClosureMode,
  round2,
  type SuspensionWindow,
  toNum,
} from '../utils/loanReportsHelper.ts';

export const loanRouter = Router();

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const cleanUuid = (val: any): string | null => (typeof val === 'string' && UUID_REGEX.test(val.trim()) ? val.trim() : null);

async function generateUniqueSequence(
  prefix: string,
  table: any,
  column: any
): Promise<string> {
  const year = new Date().getFullYear();
  const pattern = `${prefix}-${year}-%`;

  const rows = await db
    .select({ code: column })
    .from(table)
    .where(sql`${column} LIKE ${pattern}`);

  let maxSeq = 0;
  for (const r of rows) {
    const val = String(r.code || '');
    const parts = val.split('-');
    const num = parseInt(parts[parts.length - 1], 10);
    if (!isNaN(num) && num < 9000) {
      if (num > maxSeq) maxSeq = num;
    }
  }

  let nextSeq = maxSeq + 1;
  let code = `${prefix}-${year}-${String(nextSeq).padStart(4, '0')}`;

  while (true) {
    const [existing] = await db.select({ id: table.id }).from(table).where(eq(column, code));
    if (!existing) break;
    nextSeq += 1;
    code = `${prefix}-${year}-${String(nextSeq).padStart(4, '0')}`;
  }
  return code;
}

// Helper: Add months to YYYY-MM mathematically
function shiftYearMonth(yearMonth: string, monthsToAdd: number): string {
  const parts = yearMonth.split('-');
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  const totalMonths = y * 12 + (m - 1) + monthsToAdd;
  const newY = Math.floor(totalMonths / 12);
  const newM = (totalMonths % 12) + 1;
  return `${newY}-${String(newM).padStart(2, '0')}`;
}

// Helper: Get last day of month in YYYY-MM-DD
function getLastDayOfMonth(yearMonth: string): string {
  const [y, m] = yearMonth.split('-').map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  return `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
}

// Helper: Add months to YYYY-MM-DD
function shiftDateStr(dateStr: string, monthsToAdd: number): string {
  const ym = dateStr.slice(0, 7);
  const shiftedYM = shiftYearMonth(ym, monthsToAdd);
  const origDay = parseInt(dateStr.slice(8, 10), 10) || 1;
  const [y, m] = shiftedYM.split('-').map(Number);
  const maxDay = new Date(y, m, 0).getDate();
  const actualDay = Math.min(origDay, maxDay);
  return `${shiftedYM}-${String(actualDay).padStart(2, '0')}`;
}

// Centralized helper to generate missing repayment schedules for loans (historical or normal)
async function generateRepaymentScheduleForLoan(
  txOrDb: any,
  loan: {
    id: string;
    companyId: string;
    loanNumber: string;
    outstandingBalance: string | number;
    totalPrincipal?: string | number | null;
    disbursedAmount?: string | number | null;
    approvedAmount?: string | number | null;
    installmentAmount?: string | number | null;
    remainingInstallments?: number | null;
    totalInstallments?: number | null;
    paidInstallments?: number | null;
    deductionStartMonth?: string | null;
    disbursementDate?: string | null;
    openingBalanceDate?: string | null;
    isHistorical?: boolean | null;
  }
) {
  // Check if schedules already exist
  const existingSchedules = await txOrDb
    .select({ id: loanRepaymentSchedules.id })
    .from(loanRepaymentSchedules)
    .where(eq(loanRepaymentSchedules.loanId, loan.id));

  if (existingSchedules.length > 0) {
    return existingSchedules;
  }

  const balance = Math.max(0, roundLoanAmount(loan.outstandingBalance || 0));
  if (balance <= 0.005) return [];

  // Determine starting dueMonth
  let startMonth = loan.deductionStartMonth;
  if (!startMonth && loan.openingBalanceDate) {
    startMonth = String(loan.openingBalanceDate).slice(0, 7);
  }
  if (!startMonth && loan.disbursementDate) {
    startMonth = String(loan.disbursementDate).slice(0, 7);
  }
  if (!startMonth) {
    startMonth = new Date().toISOString().slice(0, 7);
  }

  const plan = buildBalancedRepaymentSchedulePlan({
    outstandingBalance: balance,
    installmentAmount: loan.installmentAmount,
    remainingInstallments: loan.remainingInstallments,
    startMonth,
    paidInstallmentsCount: loan.paidInstallments || 0,
  });

  if (plan.rows.length === 0) return [];

  const schedulesToInsert = plan.rows.map((row) => ({
    companyId: loan.companyId,
    loanId: loan.id,
    installmentNumber: row.installmentNumber,
    dueDate: row.dueDate,
    dueMonth: row.dueMonth,
    principalAmount: row.principalAmount.toFixed(2),
    interestAmount: '0.00',
    chargesAmount: '0.00',
    totalInstallmentAmount: row.totalInstallmentAmount.toFixed(2),
    installmentAmount: row.totalInstallmentAmount.toFixed(2),
    paidAmount: '0.00',
    paidPrincipal: '0.00',
    paidInterest: '0.00',
    paidCharges: '0.00',
    totalPaidAmount: '0.00',
    outstandingAmount: row.outstandingAmount.toFixed(2),
    status: 'SCHEDULED',
  }));

  if (schedulesToInsert.length > 0) {
    await txOrDb.insert(loanRepaymentSchedules).values(schedulesToInsert);
  }

  // Update employeeLoans with next installment info and sync totals
  const firstDueDate = schedulesToInsert[0]?.dueDate || getLastDayOfMonth(startMonth);
  const firstDueAmt = schedulesToInsert[0]?.totalInstallmentAmount || plan.effectiveInstallmentAmount.toFixed(2);
  const totalPrincipalVal = String(loan.totalPrincipal || loan.disbursedAmount || loan.approvedAmount || balance);

  await txOrDb
    .update(employeeLoans)
    .set({
      nextInstallmentDueDate: firstDueDate,
      nextInstallmentAmount: String(firstDueAmt),
      installmentAmount: plan.effectiveInstallmentAmount.toFixed(2),
      remainingInstallments: plan.effectiveInstallmentCount,
      totalInstallments: (loan.paidInstallments || 0) + plan.effectiveInstallmentCount,
      remainingPrincipal: balance.toFixed(2),
      outstandingBalance: balance.toFixed(2),
      totalPrincipal: totalPrincipalVal,
      disbursedAmount: totalPrincipalVal,
      deductionStartMonth: startMonth,
      updatedAt: new Date(),
    })
    .where(eq(employeeLoans.id, loan.id));

  // If this loan has no disbursement record in loanDisbursements, create one for reporting and disbursement tab completeness
  const [existingDisb] = await txOrDb
    .select({ id: loanDisbursements.id })
    .from(loanDisbursements)
    .where(eq(loanDisbursements.loanId, loan.id));

  if (!existingDisb) {
    try {
      const disbNumber = await generateUniqueSequence('DISB-HIST', loanDisbursements, loanDisbursements.disbursementNumber);
      const disbDate = loan.disbursementDate
        ? String(loan.disbursementDate).slice(0, 10)
        : (loan.openingBalanceDate ? String(loan.openingBalanceDate).slice(0, 10) : new Date().toISOString().slice(0, 10));

      await txOrDb.insert(loanDisbursements).values({
        companyId: loan.companyId,
        loanId: loan.id,
        disbursementNumber: disbNumber,
        approvedAmount: totalPrincipalVal,
        disbursedAmount: totalPrincipalVal,
        disbursementDate: disbDate,
        paymentMethod: 'CASH',
        transactionReference: 'Historical Opening Registration',
        voucherNumber: 'HIST-VOUCHER',
        status: 'DISBURSED',
        remarks: 'Historical pre-HRMS opening loan disbursement',
      });
    } catch (disbErr) {
      console.warn('Note: Could not auto-generate historical disbursement voucher:', disbErr);
    }
  }

  return schedulesToInsert;
}

/**
 * Reconciles a loan's existing repayment schedules against its authoritative outstandingBalance
 * and installmentAmount so stale/pre-adjustment installments never cause over-recovery.
 */
async function reconcileLoanSchedulesByLoanId(
  txOrDb: any,
  loanId: string,
  options?: { respectRemainingCount?: boolean }
) {
  const [loan] = await txOrDb
    .select()
    .from(employeeLoans)
    .where(eq(employeeLoans.id, loanId));
  if (!loan) return;

  const existingSchedules = await txOrDb
    .select()
    .from(loanRepaymentSchedules)
    .where(eq(loanRepaymentSchedules.loanId, loanId))
    .orderBy(asc(loanRepaymentSchedules.installmentNumber));

  const loanBalance = Math.max(0, roundLoanAmount(loan.outstandingBalance));
  const loanStatusUpper = String(loan.loanStatus || 'ACTIVE').toUpperCase();
  const isClosed =
    ['SETTLED', 'CLOSED', 'CANCELLED', 'REJECTED'].includes(loanStatusUpper) || loanBalance <= 0.005;

  if (existingSchedules.length === 0 && !isClosed) {
    const [openingRec] = await txOrDb
      .select({
        openingBalanceDate: loanFiscalYearOpeningBalances.openingBalanceDate,
        monthlyInstallment: loanFiscalYearOpeningBalances.monthlyInstallment,
        remainingInstallments: loanFiscalYearOpeningBalances.remainingInstallments,
        originalLoanAmount: loanFiscalYearOpeningBalances.originalLoanAmount,
      })
      .from(loanFiscalYearOpeningBalances)
      .where(eq(loanFiscalYearOpeningBalances.loanId, loan.id))
      .orderBy(desc(loanFiscalYearOpeningBalances.openingBalanceDate));

    await generateRepaymentScheduleForLoan(txOrDb, {
      ...loan,
      openingBalanceDate: openingRec?.openingBalanceDate,
      installmentAmount: loan.installmentAmount || openingRec?.monthlyInstallment,
      remainingInstallments: loan.remainingInstallments || openingRec?.remainingInstallments,
      totalPrincipal: loan.totalPrincipal || openingRec?.originalLoanAmount || loan.disbursedAmount,
    });
    return;
  }

  const startMonth =
    loan.deductionStartMonth ||
    (loan.disbursementDate ? String(loan.disbursementDate).slice(0, 7) : null) ||
    new Date().toISOString().slice(0, 7);

  const plan = reconcileExistingLoanSchedules({
    outstandingBalance: loan.outstandingBalance,
    installmentAmount: loan.installmentAmount,
    remainingInstallments: options?.respectRemainingCount === false ? undefined : loan.remainingInstallments,
    loanStatus: loan.loanStatus,
    schedules: existingSchedules,
    startMonth,
  });

  // If all schedules were PAID/WAIVED yet balance remains > 0, generate remaining tail rows
  const unpaidExisting = existingSchedules.filter(
    (s: any) => !['PAID', 'WAIVED', 'CANCELLED', 'REVERSED'].includes(String(s.status || 'SCHEDULED').toUpperCase())
  );
  if (!isClosed && unpaidExisting.length === 0 && loanBalance > 0.005) {
    const maxInstNum = existingSchedules.reduce((mx: number, s: any) => Math.max(mx, s.installmentNumber || 0), 0);
    const lastMonth = existingSchedules[existingSchedules.length - 1]?.dueMonth;
    const tailStart = lastMonth ? shiftYearMonth(lastMonth, 1) : startMonth;
    const tailPlan = buildBalancedRepaymentSchedulePlan({
      outstandingBalance: loanBalance,
      installmentAmount: loan.installmentAmount,
      remainingInstallments: 0,
      startMonth: tailStart,
      paidInstallmentsCount: maxInstNum,
    });
    if (tailPlan.rows.length > 0) {
      await txOrDb.insert(loanRepaymentSchedules).values(
        tailPlan.rows.map((r) => ({
          companyId: loan.companyId,
          loanId: loan.id,
          installmentNumber: r.installmentNumber,
          dueDate: r.dueDate,
          dueMonth: r.dueMonth,
          principalAmount: r.principalAmount.toFixed(2),
          interestAmount: '0.00',
          chargesAmount: '0.00',
          totalInstallmentAmount: r.totalInstallmentAmount.toFixed(2),
          installmentAmount: r.totalInstallmentAmount.toFixed(2),
          paidAmount: '0.00',
          paidPrincipal: '0.00',
          paidInterest: '0.00',
          paidCharges: '0.00',
          totalPaidAmount: '0.00',
          outstandingAmount: r.outstandingAmount.toFixed(2),
          status: 'SCHEDULED',
        }))
      );
      await txOrDb
        .update(employeeLoans)
        .set({
          remainingInstallments: tailPlan.effectiveInstallmentCount,
          totalInstallments: existingSchedules.length + tailPlan.effectiveInstallmentCount,
          nextInstallmentDueDate: tailPlan.rows[0].dueDate,
          nextInstallmentAmount: tailPlan.rows[0].totalInstallmentAmount.toFixed(2),
          updatedAt: new Date(),
        })
        .where(eq(employeeLoans.id, loan.id));
    }
    return;
  }

  if (plan.deleteIds.length > 0) {
    await txOrDb
      .delete(loanRepaymentSchedules)
      .where(inArray(loanRepaymentSchedules.id, plan.deleteIds));
  }

  for (const upd of plan.updates) {
    await txOrDb
      .update(loanRepaymentSchedules)
      .set({
        principalAmount: upd.principalAmount,
        totalInstallmentAmount: upd.totalInstallmentAmount,
        installmentAmount: upd.installmentAmount,
        outstandingAmount: upd.outstandingAmount,
        ...(upd.status ? { status: upd.status } : {}),
        updatedAt: new Date(),
      })
      .where(eq(loanRepaymentSchedules.id, upd.id));
  }

  if (plan.inserts.length > 0) {
    await txOrDb.insert(loanRepaymentSchedules).values(
      plan.inserts.map((r) => ({
        companyId: loan.companyId,
        loanId: loan.id,
        installmentNumber: r.installmentNumber,
        dueDate: r.dueDate,
        dueMonth: r.dueMonth,
        principalAmount: r.principalAmount.toFixed(2),
        interestAmount: '0.00',
        chargesAmount: '0.00',
        totalInstallmentAmount: r.totalInstallmentAmount.toFixed(2),
        installmentAmount: r.totalInstallmentAmount.toFixed(2),
        paidAmount: '0.00',
        paidPrincipal: '0.00',
        paidInterest: '0.00',
        paidCharges: '0.00',
        totalPaidAmount: '0.00',
        outstandingAmount: r.outstandingAmount.toFixed(2),
        status: 'SCHEDULED',
      }))
    );
  }

  const paidCount = existingSchedules.filter(
    (s: any) => String(s.status || '').toUpperCase() === 'PAID'
  ).length;
  const totalCount = paidCount + plan.effectiveRemainingInstallments;

  const needsLoanMetaUpdate =
    plan.needsSync ||
    Number(loan.remainingInstallments ?? -1) !== plan.effectiveRemainingInstallments ||
    Number(loan.totalInstallments ?? -1) !== totalCount;

  if (needsLoanMetaUpdate) {
    await txOrDb
      .update(employeeLoans)
      .set({
        remainingInstallments: plan.effectiveRemainingInstallments,
        totalInstallments: totalCount,
        nextInstallmentDueDate: plan.nextDueDate,
        nextInstallmentAmount: plan.nextDueAmount.toFixed(2),
        remainingPrincipal: loanBalance.toFixed(2),
        updatedAt: new Date(),
      })
      .where(eq(employeeLoans.id, loan.id));
  }
}

// Background self-healing sync to populate missing schedules AND reconcile stale/over-allocated schedules
async function syncMissingLoanSchedules(companyId?: string) {
  try {
    const loanConds: any[] = [
      inArray(employeeLoans.loanStatus, ['ACTIVE', 'DISBURSEMENT_PENDING', 'SETTLED', 'CLOSED', 'CANCELLED']),
    ];
    if (companyId) {
      loanConds.push(eq(employeeLoans.companyId, companyId));
    }

    const candidateLoans = await db
      .select({
        id: employeeLoans.id,
        companyId: employeeLoans.companyId,
        loanNumber: employeeLoans.loanNumber,
        loanStatus: employeeLoans.loanStatus,
        outstandingBalance: employeeLoans.outstandingBalance,
        totalPrincipal: employeeLoans.totalPrincipal,
        disbursedAmount: employeeLoans.disbursedAmount,
        approvedAmount: employeeLoans.approvedAmount,
        installmentAmount: employeeLoans.installmentAmount,
        remainingInstallments: employeeLoans.remainingInstallments,
        totalInstallments: employeeLoans.totalInstallments,
        paidInstallments: employeeLoans.paidInstallments,
        deductionStartMonth: employeeLoans.deductionStartMonth,
        disbursementDate: employeeLoans.disbursementDate,
        isHistorical: employeeLoans.isHistorical,
      })
      .from(employeeLoans)
      .where(and(...loanConds));

    if (candidateLoans.length === 0) return;

    const loanIds = candidateLoans.map((l) => l.id);
    const allSchedules = await db
      .select()
      .from(loanRepaymentSchedules)
      .where(inArray(loanRepaymentSchedules.loanId, loanIds))
      .orderBy(asc(loanRepaymentSchedules.installmentNumber));

    const schedulesByLoan = new Map<string, typeof allSchedules>();
    for (const s of allSchedules) {
      if (!schedulesByLoan.has(s.loanId)) schedulesByLoan.set(s.loanId, []);
      schedulesByLoan.get(s.loanId)!.push(s);
    }

    for (const l of candidateLoans) {
      const loanSchs = schedulesByLoan.get(l.id) || [];
      const bal = roundLoanAmount(l.outstandingBalance);
      const isClosed =
        ['SETTLED', 'CLOSED', 'CANCELLED', 'REJECTED'].includes(String(l.loanStatus || '').toUpperCase()) ||
        bal <= 0.005;

      if (loanSchs.length === 0 && !isClosed) {
        const [openingRec] = await db
          .select({
            openingBalanceDate: loanFiscalYearOpeningBalances.openingBalanceDate,
            monthlyInstallment: loanFiscalYearOpeningBalances.monthlyInstallment,
            remainingInstallments: loanFiscalYearOpeningBalances.remainingInstallments,
            originalLoanAmount: loanFiscalYearOpeningBalances.originalLoanAmount,
          })
          .from(loanFiscalYearOpeningBalances)
          .where(eq(loanFiscalYearOpeningBalances.loanId, l.id))
          .orderBy(desc(loanFiscalYearOpeningBalances.openingBalanceDate));

        await generateRepaymentScheduleForLoan(db, {
          ...l,
          openingBalanceDate: openingRec?.openingBalanceDate,
          installmentAmount: l.installmentAmount || openingRec?.monthlyInstallment,
          remainingInstallments: l.remainingInstallments || openingRec?.remainingInstallments,
          totalPrincipal: l.totalPrincipal || openingRec?.originalLoanAmount || l.disbursedAmount,
        });
        continue;
      }

      if (loanSchs.length > 0) {
        const startMonth =
          l.deductionStartMonth ||
          (l.disbursementDate ? String(l.disbursementDate).slice(0, 7) : null) ||
          new Date().toISOString().slice(0, 7);

        const plan = reconcileExistingLoanSchedules({
          outstandingBalance: l.outstandingBalance,
          installmentAmount: l.installmentAmount,
          remainingInstallments: l.remainingInstallments,
          loanStatus: l.loanStatus,
          schedules: loanSchs,
          startMonth,
        });

        const unpaidExisting = loanSchs.filter(
          (s) => !['PAID', 'WAIVED', 'CANCELLED', 'REVERSED'].includes(String(s.status || 'SCHEDULED').toUpperCase())
        );
        const missingTail = !isClosed && unpaidExisting.length === 0 && bal > 0.005;
        const staleMeta = !isClosed && Number(l.remainingInstallments ?? -1) !== plan.effectiveRemainingInstallments;

        if (plan.needsSync || missingTail || staleMeta) {
          await reconcileLoanSchedulesByLoanId(db, l.id);
        }
      }
    }
  } catch (err) {
    console.error('Error syncing missing loan schedules:', err);
  }
}

// ==========================================
// 1. DASHBOARD & STATS
// ==========================================
loanRouter.get('/stats', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    if (!companyId) return res.status(400).json({ error: 'Company ID is required' });

    await syncMissingLoanSchedules(companyId);

    const activeLoans = await db
      .select({
        id: employeeLoans.id,
        loanTypeId: employeeLoans.loanTypeId,
        loanStatus: employeeLoans.loanStatus,
        approvedAmount: employeeLoans.approvedAmount,
        disbursedAmount: employeeLoans.disbursedAmount,
        totalRecovered: employeeLoans.totalRecovered,
        outstandingBalance: employeeLoans.outstandingBalance,
        overdueAmount: employeeLoans.overdueAmount,
        departmentId: employees.departmentId,
        departmentName: departments.departmentName,
      })
      .from(employeeLoans)
      .innerJoin(employees, eq(employeeLoans.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(eq(employeeLoans.companyId, companyId));

    const totalActiveLoans = activeLoans.filter((l) => l.loanStatus === 'ACTIVE').length;
    const totalOutstandingAmount = activeLoans
      .filter((l) => l.loanStatus === 'ACTIVE')
      .reduce((sum, l) => sum + (parseFloat(l.outstandingBalance || '0') || 0), 0);
    const totalDisbursedAmount = activeLoans.reduce(
      (sum, l) => sum + (parseFloat(l.disbursedAmount || '0') || 0),
      0
    );
    const totalRecoveredAmount = activeLoans.reduce(
      (sum, l) => sum + (parseFloat(l.totalRecovered || '0') || 0),
      0
    );
    const overdueAmount = activeLoans.reduce(
      (sum, l) => sum + (parseFloat(l.overdueAmount || '0') || 0),
      0
    );

    const [pendingApps] = await db
      .select({ count: sql<number>`count(*)` })
      .from(loanApplications)
      .where(
        and(
          eq(loanApplications.companyId, companyId),
          inArray(loanApplications.status, ['SUBMITTED', 'UNDER_REVIEW', 'APPROVAL_PENDING'])
        )
      );

    const [pendingDisb] = await db
      .select({ count: sql<number>`count(*)` })
      .from(employeeLoans)
      .where(
        and(
          eq(employeeLoans.companyId, companyId),
          inArray(employeeLoans.loanStatus, ['APPROVED', 'DISBURSEMENT_PENDING'])
        )
      );

    const [advances] = await db
      .select({
        count: sql<number>`count(*)`,
        totalOutstanding: sql<number>`coalesce(sum(balance_amount), 0)`,
      })
      .from(salaryAdvances)
      .where(
        and(
          eq(salaryAdvances.companyId, companyId),
          inArray(salaryAdvances.status, ['DISBURSED', 'PARTIALLY_RECOVERED'])
        )
      );

    // Grouping by Loan Type
    const allTypes = await db
      .select({ id: loanTypes.id, typeName: loanTypes.typeName })
      .from(loanTypes)
      .where(eq(loanTypes.companyId, companyId));

    const byLoanType = allTypes.map((t) => {
      const match = activeLoans.filter((l) => l.loanTypeId === t.id && l.loanStatus === 'ACTIVE');
      return {
        typeId: t.id,
        typeName: t.typeName,
        count: match.length,
        outstanding: match.reduce(
          (sum, l) => sum + (parseFloat(l.outstandingBalance || '0') || 0),
          0
        ),
      };
    });

    res.json({
      totalActiveLoans,
      totalOutstandingAmount,
      totalDisbursedAmount,
      totalRecoveredAmount,
      pendingApplicationsCount: Number(pendingApps?.count || 0),
      pendingApprovalsCount: Number(pendingApps?.count || 0),
      pendingDisbursementsCount: Number(pendingDisb?.count || 0),
      upcomingInstallmentsCount: totalActiveLoans,
      upcomingInstallmentTotal: Math.round(totalOutstandingAmount * 0.08),
      overdueInstallmentsCount: overdueAmount > 0 ? 1 : 0,
      overdueAmount,
      activeSalaryAdvancesCount: Number(advances?.count || 0),
      advancesOutstandingAmount: parseFloat(String(advances?.totalOutstanding || '0')),
      settlementsThisMonth: activeLoans.filter((l) => l.loanStatus === 'SETTLED').length,
      byLoanType,
    });
  } catch (error: any) {
    console.error('Error fetching loan dashboard stats:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 2. LOAN SETTINGS
// ==========================================
loanRouter.get('/settings', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    if (!companyId) return res.status(400).json({ error: 'Company ID is required' });

    let [settings] = await db
      .select()
      .from(loanSettings)
      .where(eq(loanSettings.companyId, companyId))
      .limit(1);

    if (!settings) {
      [settings] = await db
        .insert(loanSettings)
        .values({ companyId })
        .returning();
    }

    res.json(settings);
  } catch (error: any) {
    console.error('Error fetching loan settings:', error);
    res.status(500).json({ error: error.message });
  }
});

loanRouter.put('/settings', async (req: AuthRequest, res) => {
  try {
    const { companyId, ...data } = req.body;
    if (!companyId) return res.status(400).json({ error: 'Company ID is required' });

    const [updated] = await db
      .insert(loanSettings)
      .values({ companyId, ...data, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: loanSettings.companyId,
        set: { ...data, updatedAt: new Date() },
      })
      .returning();

    res.json(updated);
  } catch (error: any) {
    console.error('Error saving loan settings:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 3. LOAN TYPES
// ==========================================
loanRouter.get('/types', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const cond = companyId ? eq(loanTypes.companyId, companyId) : undefined;

    const list = await db
      .select()
      .from(loanTypes)
      .where(cond)
      .orderBy(asc(loanTypes.typeCode));

    res.json(list);
  } catch (error: any) {
    console.error('Error fetching loan types:', error);
    res.status(500).json({ error: error.message });
  }
});

loanRouter.post('/types', async (req: AuthRequest, res) => {
  try {
    const data = req.body;
    if (!data.companyId || !data.typeCode || !data.typeName) {
      return res.status(400).json({ error: 'Company ID, Type Code, and Type Name are required' });
    }

    const [created] = await db.insert(loanTypes).values(data).returning();
    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'LOANS',
      tableName: 'loan_types',
      recordId: created.id,
      newState: created,
    });

    res.status(201).json(created);
  } catch (error: any) {
    console.error('Error creating loan type:', error);
    res.status(500).json({ error: error.message });
  }
});

loanRouter.put('/types/:id', async (req: AuthRequest, res, next) => {
  try {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) return next();

    const updateData = { ...req.body, updatedAt: new Date() };
    delete updateData.id;

    const [updated] = await db
      .update(loanTypes)
      .set(updateData)
      .where(eq(loanTypes.id, id))
      .returning();

    res.json(updated);
  } catch (error: any) {
    console.error('Error updating loan type:', error);
    res.status(500).json({ error: error.message });
  }
});

loanRouter.delete('/types/:id', async (req: AuthRequest, res, next) => {
  try {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) return next();

    await db.delete(loanTypes).where(eq(loanTypes.id, id));
    res.json({ message: 'Loan type deleted successfully' });
  } catch (error: any) {
    console.error('Error deleting loan type:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 4. LOAN POLICIES
// ==========================================
loanRouter.get('/policies', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const cond = companyId ? eq(loanPolicies.companyId, companyId) : undefined;

    const list = await db
      .select()
      .from(loanPolicies)
      .where(cond)
      .orderBy(desc(loanPolicies.effectiveFrom));

    res.json(list);
  } catch (error: any) {
    console.error('Error fetching loan policies:', error);
    res.status(500).json({ error: error.message });
  }
});

loanRouter.post('/policies', async (req: AuthRequest, res) => {
  try {
    const data = req.body;
    if (!data.companyId || !data.policyCode || !data.policyName) {
      return res.status(400).json({ error: 'Company ID, Policy Code, and Policy Name are required' });
    }

    const [created] = await db.insert(loanPolicies).values(data).returning();
    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'LOANS',
      tableName: 'loan_policies',
      recordId: created.id,
      newState: created,
    });

    res.status(201).json(created);
  } catch (error: any) {
    console.error('Error creating loan policy:', error);
    res.status(500).json({ error: error.message });
  }
});

loanRouter.put('/policies/:id', async (req: AuthRequest, res, next) => {
  try {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) return next();

    const updateData = { ...req.body, updatedAt: new Date() };
    delete updateData.id;

    const [updated] = await db
      .update(loanPolicies)
      .set(updateData)
      .where(eq(loanPolicies.id, id))
      .returning();

    res.json(updated);
  } catch (error: any) {
    console.error('Error updating loan policy:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 5. ELIGIBILITY ENGINE
// ==========================================
loanRouter.post('/eligibility/check', async (req: AuthRequest, res) => {
  try {
    const { companyId, employeeId, loanTypeId, requestedAmount, requestedTenureMonths } = req.body;

    if (!companyId || !employeeId || !loanTypeId) {
      return res.status(400).json({ error: 'Company ID, Employee ID, and Loan Type ID are required' });
    }

    // 1. Fetch Employee
    const [emp] = await db
      .select({
        id: employees.id,
        firstName: employees.firstName,
        lastName: employees.lastName,
        employeeCode: employees.employeeId,
        dateOfJoining: employees.joiningDate,
        status: employees.status,
      })
      .from(employees)
      .where(eq(employees.id, employeeId));

    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    // 2. Fetch Loan Type
    const [lType] = await db.select().from(loanTypes).where(eq(loanTypes.id, loanTypeId));
    if (!lType) return res.status(404).json({ error: 'Loan type not found' });

    // 3. Fetch Active Loan Policy
    let [policy] = await db
      .select()
      .from(loanPolicies)
      .where(and(eq(loanPolicies.companyId, companyId), eq(loanPolicies.status, 'ACTIVE')))
      .orderBy(desc(loanPolicies.isDefault))
      .limit(1);

    // Default fallbacks if no policy defined
    const maxActiveLoans = policy?.maxActiveLoansPerEmployee ?? 1;
    const minServiceMonths = lType.minServiceMonths ?? policy?.minServiceMonths ?? 6;
    const maxSalaryMultiple = parseFloat(String(lType.maxSalaryMultiple || '3.0'));
    const maxDtiRatio = parseFloat(String(policy?.maxDtiRatioPct || '40.0'));

    // Approximate employee gross salary (defaulting to demo standard 200,000 if not directly set)
    const grossSalary = 200000;

    // Calculate tenure of service in months
    const joinDate = emp.dateOfJoining ? new Date(emp.dateOfJoining) : new Date('2024-01-01');
    const now = new Date();
    const serviceMonths = Math.max(
      0,
      (now.getFullYear() - joinDate.getFullYear()) * 12 + (now.getMonth() - joinDate.getMonth())
    );

    // Active loans count
    const existingActiveLoans = await db
      .select()
      .from(employeeLoans)
      .where(and(eq(employeeLoans.employeeId, employeeId), eq(employeeLoans.loanStatus, 'ACTIVE')));

    const activeLoansCount = existingActiveLoans.length;
    const currentTotalOutstanding = existingActiveLoans.reduce(
      (sum, l) => sum + (parseFloat(l.outstandingBalance || '0') || 0),
      0
    );

    const rulesChecked: { ruleName: string; passed: boolean; detail: string }[] = [];
    const failureReasons: string[] = [];

    // Rule 1: Employee Active Status
    const isStatusActive = emp.status === 'ACTIVE';
    rulesChecked.push({
      ruleName: 'Employee Employment Status',
      passed: isStatusActive,
      detail: `Current status is ${emp.status || 'ACTIVE'}. Must be ACTIVE.`,
    });
    if (!isStatusActive) failureReasons.push('Employee is not in ACTIVE employment status.');

    // Rule 2: Minimum Service Period
    const meetsService = serviceMonths >= minServiceMonths;
    rulesChecked.push({
      ruleName: 'Minimum Service Tenure',
      passed: meetsService,
      detail: `Completed ${serviceMonths} months of service. Policy requires minimum ${minServiceMonths} months.`,
    });
    if (!meetsService) {
      failureReasons.push(
        `Service tenure (${serviceMonths} months) does not meet minimum requirement of ${minServiceMonths} months.`
      );
    }

    // Rule 3: Active Loans Cap
    const meetsActiveLoansCap = activeLoansCount < maxActiveLoans;
    rulesChecked.push({
      ruleName: 'Maximum Active Loans Cap',
      passed: meetsActiveLoansCap,
      detail: `Currently holds ${activeLoansCount} active loan(s). Limit is ${maxActiveLoans}.`,
    });
    if (!meetsActiveLoansCap) {
      failureReasons.push(
        `Employee already has ${activeLoansCount} active loan(s), which reaches or exceeds the maximum cap of ${maxActiveLoans}.`
      );
    }

    // Rule 4: Maximum Loan Amount Ceiling
    const maxAmountCeiling = lType.maxAmount ? parseFloat(String(lType.maxAmount)) : 2000000;
    const maxEligibleAmount = Math.min(grossSalary * maxSalaryMultiple, maxAmountCeiling);

    const reqAmt = parseFloat(String(requestedAmount || '0'));
    const meetsAmount = reqAmt <= maxEligibleAmount;
    rulesChecked.push({
      ruleName: 'Maximum Eligible Loan Amount',
      passed: meetsAmount,
      detail: `Requested PKR ${reqAmt.toLocaleString()} against maximum eligibility limit of PKR ${maxEligibleAmount.toLocaleString()} (${maxSalaryMultiple}x Gross Salary).`,
    });
    if (!meetsAmount) {
      failureReasons.push(
        `Requested amount of PKR ${reqAmt.toLocaleString()} exceeds eligible limit of PKR ${maxEligibleAmount.toLocaleString()}.`
      );
    }

    // Rule 5: Installment Debt-to-Income (DTI) Ratio per Corporate HR standard (Equal recoveries + final balance)
    const tenure = Math.max(1, requestedTenureMonths || lType.maxTenureMonths || 12);
    const regularInstallment = reqAmt > 0 ? Math.floor(reqAmt / tenure) : 0;
    const lastInstallment = reqAmt > 0 ? reqAmt - (regularInstallment * (tenure - 1)) : 0;

    const maxAllowedInstallment = (grossSalary * maxDtiRatio) / 100;
    const meetsDti = Math.max(regularInstallment, lastInstallment) <= maxAllowedInstallment;
    rulesChecked.push({
      ruleName: 'Monthly Debt-to-Income (DTI) Capacity',
      passed: meetsDti,
      detail: `Monthly installment PKR ${regularInstallment.toLocaleString()} (Final month: PKR ${lastInstallment.toLocaleString()}) is within ${maxDtiRatio}% gross salary capacity (Cap: PKR ${maxAllowedInstallment.toLocaleString()}).`,
    });
    if (!meetsDti) {
      failureReasons.push(
        `Monthly deduction (${regularInstallment.toLocaleString()}) exceeds the 40% salary debt ceiling.`
      );
    }

    const schedulePreview = [];
    if (tenure > 0 && reqAmt > 0) {
      for (let i = 1; i <= tenure; i++) {
        schedulePreview.push({
          installmentNumber: i,
          amount: i === tenure ? lastInstallment : regularInstallment,
          isLast: i === tenure,
        });
      }
    }

    const eligible = failureReasons.length === 0;

    res.json({
      eligible,
      employeeId,
      employeeName: `${emp.firstName} ${emp.lastName || ''}`.trim(),
      grossSalary,
      serviceMonths,
      activeLoansCount,
      currentTotalOutstanding,
      maxEligibleAmount,
      maxAllowedInstallment,
      calculatedMaxAllowedAmount: maxEligibleAmount,
      estimatedMonthlyInstallment: regularInstallment,
      regularInstallmentAmount: regularInstallment,
      finalInstallmentAmount: lastInstallment,
      tenureMonths: tenure,
      schedulePreview,
      conditions: rulesChecked.map((r) => ({
        ruleName: r.ruleName,
        passed: r.passed,
        message: r.detail,
      })),
      rulesChecked,
      failureReasons,
    });
  } catch (error: any) {
    console.error('Error running eligibility engine:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 6. LOAN APPLICATIONS
// ==========================================
loanRouter.get('/applications', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const status = req.query.status as string;

    const conditions = [];
    if (companyId) conditions.push(eq(loanApplications.companyId, companyId));
    if (status) conditions.push(eq(loanApplications.status, status));

    const list = await db
      .select({
        id: loanApplications.id,
        companyId: loanApplications.companyId,
        applicationNumber: loanApplications.applicationNumber,
        employeeId: loanApplications.employeeId,
        employeeName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        employeeCode: employees.employeeId,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
        loanTypeId: loanApplications.loanTypeId,
        loanTypeName: loanTypes.typeName,
        policyId: loanApplications.policyId,
        requestedAmount: loanApplications.requestedAmount,
        requestedTenureMonths: loanApplications.requestedTenureMonths,
        preferredInstallmentAmount: loanApplications.preferredInstallmentAmount,
        purpose: loanApplications.purpose,
        applicationDate: loanApplications.applicationDate,
        requiredDate: loanApplications.requiredDate,
        currentGrossSalary: loanApplications.currentGrossSalary,
        currentNetSalary: loanApplications.currentNetSalary,
        eligibilityCheckResult: loanApplications.eligibilityCheckResult,
        guarantorEmployeeId: loanApplications.guarantorEmployeeId,
        guarantorConsentStatus: loanApplications.guarantorConsentStatus,
        supportingDocuments: loanApplications.supportingDocuments,
        remarks: loanApplications.remarks,
        status: loanApplications.status,
        currentApproverLevel: loanApplications.currentApproverLevel,
        submittedAt: loanApplications.submittedAt,
        createdAt: loanApplications.createdAt,
        updatedAt: loanApplications.updatedAt,
      })
      .from(loanApplications)
      .innerJoin(employees, eq(loanApplications.employeeId, employees.id))
      .innerJoin(loanTypes, eq(loanApplications.loanTypeId, loanTypes.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(loanApplications.applicationDate));

    res.json(list);
  } catch (error: any) {
    console.error('Error fetching loan applications:', error);
    res.status(500).json({ error: error.message });
  }
});

loanRouter.post('/applications', async (req: AuthRequest, res) => {
  try {
    const data = req.body;
    if (!data.companyId || !data.employeeId || !data.loanTypeId || !data.requestedAmount) {
      return res.status(400).json({ error: 'Company, Employee, Loan Type and Amount are required' });
    }

    // Generate Application Number ensuring global uniqueness
    const applicationNumber = await generateUniqueSequence('APP-LON', loanApplications, loanApplications.applicationNumber);

    const [created] = await db
      .insert(loanApplications)
      .values({
        companyId: data.companyId,
        employeeId: data.employeeId,
        loanTypeId: data.loanTypeId,
        applicationNumber,
        policyId: cleanUuid(data.policyId),
        requestedAmount: String(data.requestedAmount),
        requestedTenureMonths: Number(data.requestedTenureMonths || data.requestedInstallments || 12),
        requestedInstallments: Number(data.requestedInstallments || data.requestedTenureMonths || 12),
        preferredInstallmentAmount: data.preferredInstallmentAmount ? String(data.preferredInstallmentAmount) : null,
        purpose: data.purpose,
        applicationDate: data.applicationDate || new Date().toISOString().slice(0, 10),
        requiredDate: data.requiredDate || null,
        currentGrossSalary: data.currentGrossSalary ? String(data.currentGrossSalary) : null,
        currentNetSalary: data.currentNetSalary ? String(data.currentNetSalary) : null,
        eligibilityCheckResult: data.eligibilityCheckResult || null,
        guarantorEmployeeId: cleanUuid(data.guarantorEmployeeId),
        guarantorConsentStatus: data.guarantorConsentStatus || 'NOT_REQUIRED',
        supportingDocuments: data.supportingDocuments && Object.keys(data.supportingDocuments).length > 0 ? data.supportingDocuments : null,
        remarks: data.remarks?.trim() ? data.remarks.trim() : null,
        status: 'APPROVAL_PENDING',
        currentApproverLevel: 1,
      })
      .returning();

    // Initialize 3-tier Approval Workflow: Supervisor -> HR -> Finance
    const approvalSteps = [
      { levelOrder: 1, levelName: 'Line Manager Review', approverRole: 'Supervisor' },
      { levelOrder: 2, levelName: 'HR Compliance Verification', approverRole: 'HR' },
      { levelOrder: 3, levelName: 'Finance Disbursement Sanction', approverRole: 'Finance' },
    ];

    for (const step of approvalSteps) {
      await db.insert(loanApprovals).values({
        applicationId: created.id,
        levelOrder: step.levelOrder,
        levelName: step.levelName,
        approverRole: step.approverRole,
        action: 'PENDING',
      });
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'LOANS',
      tableName: 'loan_applications',
      recordId: created.id,
      newState: created,
    });

    res.status(201).json(created);
  } catch (error: any) {
    console.error('Error creating loan application:', error);
    res.status(500).json({ error: error.message });
  }
});

// Approvals Queue
loanRouter.get('/approvals/pending', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    if (!companyId) return res.status(400).json({ error: 'Company ID is required' });

    const list = await db
      .select({
        approvalId: loanApprovals.id,
        applicationId: loanApplications.id,
        applicationNumber: loanApplications.applicationNumber,
        employeeName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        employeeCode: employees.employeeId,
        departmentName: departments.departmentName,
        loanTypeName: loanTypes.typeName,
        requestedAmount: loanApplications.requestedAmount,
        requestedTenureMonths: loanApplications.requestedTenureMonths,
        purpose: loanApplications.purpose,
        applicationDate: loanApplications.applicationDate,
        levelOrder: loanApprovals.levelOrder,
        levelName: loanApprovals.levelName,
        approverRole: loanApprovals.approverRole,
        currentStatus: loanApplications.status,
        supportingDocuments: loanApplications.supportingDocuments,
      })
      .from(loanApprovals)
      .innerJoin(loanApplications, eq(loanApprovals.applicationId, loanApplications.id))
      .innerJoin(employees, eq(loanApplications.employeeId, employees.id))
      .innerJoin(loanTypes, eq(loanApplications.loanTypeId, loanTypes.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(
        and(
          eq(loanApplications.companyId, companyId),
          eq(loanApprovals.action, 'PENDING'),
          eq(loanApplications.currentApproverLevel, loanApprovals.levelOrder)
        )
      )
      .orderBy(asc(loanApplications.applicationDate));

    res.json(list);
  } catch (error: any) {
    console.error('Error fetching pending loan approvals:', error);
    res.status(500).json({ error: error.message });
  }
});

// Approve Application Action
loanRouter.post('/applications/:id/approve', async (req: AuthRequest, res, next) => {
  try {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) return next();
    const { comments } = req.body;

    const [app] = await db
      .select()
      .from(loanApplications)
      .where(eq(loanApplications.id, id));

    if (!app) return res.status(404).json({ error: 'Application not found' });

    const currentLvl = app.currentApproverLevel ?? 1;

    // Update current approval level
    await db
      .update(loanApprovals)
      .set({
        action: 'APPROVED',
        approverUserId: req.dbUser?.id || null,
        comments: comments || 'Approved',
        actionDate: new Date(),
      })
      .where(
        and(
          eq(loanApprovals.applicationId, id),
          eq(loanApprovals.levelOrder, currentLvl)
        )
      );

    // Check if there is a next level
    const [nextStep] = await db
      .select()
      .from(loanApprovals)
      .where(
        and(
          eq(loanApprovals.applicationId, id),
          eq(loanApprovals.levelOrder, currentLvl + 1)
        )
      );

    if (nextStep) {
      // Advance to next approval tier
      await db
        .update(loanApplications)
        .set({
          currentApproverLevel: currentLvl + 1,
          updatedAt: new Date(),
        })
        .where(eq(loanApplications.id, id));

      return res.json({ message: `Level ${currentLvl} approved. Advanced to Level ${currentLvl + 1}` });
    }

    // Final Level Approved! Create Approved Employee Loan Record
    await db
      .update(loanApplications)
      .set({
        status: 'APPROVED',
        updatedAt: new Date(),
      })
      .where(eq(loanApplications.id, id));

    // Generate Loan Number ensuring global uniqueness
    const nextLoanNum = await generateUniqueSequence('LON', employeeLoans, employeeLoans.loanNumber);

    const principal = parseFloat(String(app.requestedAmount));
    const tenure = Math.max(1, app.requestedTenureMonths || 12);
    const regularInstallment = Math.floor(principal / tenure);

    const now = new Date();
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const deductionStartMonth = `${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, '0')}`;

    const [createdLoan] = await db
      .insert(employeeLoans)
      .values({
        companyId: app.companyId,
        loanNumber: nextLoanNum,
        applicationId: cleanUuid(app.id) || app.id,
        employeeId: app.employeeId,
        loanTypeId: app.loanTypeId,
        policyId: cleanUuid(app.policyId),
        guarantorEmployeeId: cleanUuid(app.guarantorEmployeeId),
        approvedAmount: String(principal),
        disbursedAmount: '0.00',
        interestMethod: 'NO_INTEREST',
        interestRate: '0.00',
        processingFee: '0.00',
        totalPrincipal: String(principal),
        totalInterest: '0.00',
        totalCharges: '0.00',
        totalPayable: String(principal),
        totalRecovered: '0.00',
        totalWaived: '0.00',
        remainingPrincipal: String(principal),
        remainingInterest: '0.00',
        remainingCharges: '0.00',
        outstandingBalance: String(principal),
        deductionStartMonth,
        // Legacy column compatibility for PostgreSQL tables with legacy NOT NULL constraints
        principalAmount: String(principal),
        balanceAmount: String(principal),
        interestAmount: '0.00',
        totalPaid: '0.00',
        tenureMonths: tenure,
        installmentAmount: String(regularInstallment.toFixed(2)),
        totalInstallments: tenure,
        paidInstallments: 0,
        remainingInstallments: tenure,
        loanStatus: 'APPROVED',
        approvedBy: cleanUuid(req.dbUser?.id || (req.user as any)?.uid),
        approvedAt: new Date(),
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'LOANS',
      tableName: 'loan_applications',
      recordId: id,
      newState: { status: 'APPROVED', loanId: createdLoan.id },
    });

    res.json({ message: 'Application fully approved and loan account established', loan: createdLoan });
  } catch (error: any) {
    console.error('Error approving loan application:', error);
    res.status(500).json({ error: error.message });
  }
});

// Reject Application Action
loanRouter.post('/applications/:id/reject', async (req: AuthRequest, res, next) => {
  try {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) return next();
    const { comments } = req.body;

    await db
      .update(loanApplications)
      .set({
        status: 'REJECTED',
        remarks: comments || 'Rejected by approval authority',
        updatedAt: new Date(),
      })
      .where(eq(loanApplications.id, id));

    res.json({ message: 'Application rejected' });
  } catch (error: any) {
    console.error('Error rejecting loan application:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 7. APPROVED LOANS & LISTING
// ==========================================
loanRouter.get('/loans', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const status = req.query.status as string;

    // Self-healing: synchronize any posted payroll deduction recoveries and reconcile stale schedules
    if (companyId) {
      await syncAllPostedPeriodsLoanRecoveries(companyId);
      await syncMissingLoanSchedules(companyId);
    }

    const conditions = [];
    if (companyId) conditions.push(eq(employeeLoans.companyId, companyId));
    if (status) conditions.push(eq(employeeLoans.loanStatus, status));

    const list = await db
      .select({
        id: employeeLoans.id,
        companyId: employeeLoans.companyId,
        loanNumber: employeeLoans.loanNumber,
        applicationId: employeeLoans.applicationId,
        employeeId: employeeLoans.employeeId,
        employeeName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        employeeCode: employees.employeeId,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
        loanTypeId: employeeLoans.loanTypeId,
        loanTypeName: loanTypes.typeName,
        approvedAmount: employeeLoans.approvedAmount,
        disbursedAmount: employeeLoans.disbursedAmount,
        interestMethod: employeeLoans.interestMethod,
        interestRate: employeeLoans.interestRate,
        processingFee: employeeLoans.processingFee,
        totalPrincipal: employeeLoans.totalPrincipal,
        totalInterest: employeeLoans.totalInterest,
        totalCharges: employeeLoans.totalCharges,
        totalPayable: employeeLoans.totalPayable,
        totalRecovered: employeeLoans.totalRecovered,
        totalWaived: employeeLoans.totalWaived,
        remainingPrincipal: employeeLoans.remainingPrincipal,
        remainingInterest: employeeLoans.remainingInterest,
        remainingCharges: employeeLoans.remainingCharges,
        outstandingBalance: employeeLoans.outstandingBalance,
        tenureMonths: employeeLoans.tenureMonths,
        installmentAmount: employeeLoans.installmentAmount,
        totalInstallments: employeeLoans.totalInstallments,
        paidInstallments: employeeLoans.paidInstallments,
        remainingInstallments: employeeLoans.remainingInstallments,
        disbursementDate: employeeLoans.disbursementDate,
        disbursementMethod: employeeLoans.disbursementMethod,
        disbursementReference: employeeLoans.disbursementReference,
        deductionStartMonth: employeeLoans.deductionStartMonth,
        nextInstallmentDueDate: employeeLoans.nextInstallmentDueDate,
        nextInstallmentAmount: employeeLoans.nextInstallmentAmount,
        overdueAmount: employeeLoans.overdueAmount,
        overdueInstallmentsCount: employeeLoans.overdueInstallmentsCount,
        settlementStatus: employeeLoans.settlementStatus,
        settlementDate: employeeLoans.settlementDate,
        settlementAmount: employeeLoans.settlementAmount,
        loanStatus: employeeLoans.loanStatus,
        createdAt: employeeLoans.createdAt,
        updatedAt: employeeLoans.updatedAt,
      })
      .from(employeeLoans)
      .innerJoin(employees, eq(employeeLoans.employeeId, employees.id))
      .innerJoin(loanTypes, eq(employeeLoans.loanTypeId, loanTypes.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(employeeLoans.createdAt));

    res.json(list);
  } catch (error: any) {
    console.error('Error fetching employee loans:', error);
    res.status(500).json({ error: error.message });
  }
});

loanRouter.get('/loans/:id', async (req: AuthRequest, res, next) => {
  try {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) return next();

    const [loan] = await db
      .select({
        id: employeeLoans.id,
        companyId: employeeLoans.companyId,
        loanNumber: employeeLoans.loanNumber,
        employeeId: employeeLoans.employeeId,
        employeeName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        employeeCode: employees.employeeId,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
        loanTypeId: employeeLoans.loanTypeId,
        loanTypeName: loanTypes.typeName,
        approvedAmount: employeeLoans.approvedAmount,
        disbursedAmount: employeeLoans.disbursedAmount,
        totalPrincipal: employeeLoans.totalPrincipal,
        totalInterest: employeeLoans.totalInterest,
        totalCharges: employeeLoans.totalCharges,
        totalPayable: employeeLoans.totalPayable,
        totalRecovered: employeeLoans.totalRecovered,
        outstandingBalance: employeeLoans.outstandingBalance,
        tenureMonths: employeeLoans.tenureMonths,
        installmentAmount: employeeLoans.installmentAmount,
        totalInstallments: employeeLoans.totalInstallments,
        paidInstallments: employeeLoans.paidInstallments,
        remainingInstallments: employeeLoans.remainingInstallments,
        disbursementDate: employeeLoans.disbursementDate,
        loanStatus: employeeLoans.loanStatus,
        createdAt: employeeLoans.createdAt,
      })
      .from(employeeLoans)
      .innerJoin(employees, eq(employeeLoans.employeeId, employees.id))
      .innerJoin(loanTypes, eq(employeeLoans.loanTypeId, loanTypes.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .where(eq(employeeLoans.id, id));

    if (!loan) return res.status(404).json({ error: 'Loan not found' });

    // Fetch schedules
    const schedules = await db
      .select()
      .from(loanRepaymentSchedules)
      .where(eq(loanRepaymentSchedules.loanId, id))
      .orderBy(asc(loanRepaymentSchedules.installmentNumber));

    // Fetch recoveries
    const recoveries = await db
      .select()
      .from(loanRecoveries)
      .where(eq(loanRecoveries.loanId, id))
      .orderBy(desc(loanRecoveries.recoveryDate));

    res.json({
      ...loan,
      schedules,
      recoveries,
    });
  } catch (error: any) {
    console.error('Error fetching loan detail:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 8. DISBURSEMENTS & SCHEDULE GENERATOR
// ==========================================
loanRouter.get('/disbursements', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const cond = companyId ? eq(loanDisbursements.companyId, companyId) : undefined;

    const list = await db
      .select({
        id: loanDisbursements.id,
        disbursementNumber: loanDisbursements.disbursementNumber,
        loanId: loanDisbursements.loanId,
        loanNumber: employeeLoans.loanNumber,
        employeeName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        employeeCode: employees.employeeId,
        disbursedAmount: loanDisbursements.disbursedAmount,
        disbursementAmount: loanDisbursements.disbursedAmount,
        disbursementDate: loanDisbursements.disbursementDate,
        paymentMethod: loanDisbursements.paymentMethod,
        bankName: loanDisbursements.bankName,
        accountNumber: loanDisbursements.bankAccountNumber,
        transactionReference: loanDisbursements.transactionReference,
        referenceNumber: loanDisbursements.transactionReference,
        voucherNumber: loanDisbursements.voucherNumber,
        status: loanDisbursements.status,
        remarks: loanDisbursements.remarks,
        createdAt: loanDisbursements.createdAt,
      })
      .from(loanDisbursements)
      .innerJoin(employeeLoans, eq(loanDisbursements.loanId, employeeLoans.id))
      .innerJoin(employees, eq(employeeLoans.employeeId, employees.id))
      .where(cond)
      .orderBy(desc(loanDisbursements.disbursementDate));

    res.json(list);
  } catch (error: any) {
    console.error('Error fetching disbursements:', error);
    res.status(500).json({ error: error.message });
  }
});

loanRouter.post('/disbursements', async (req: AuthRequest, res) => {
  try {
    const {
      loanId,
      disbursementAmount,
      disbursementDate,
      paymentMethod,
      bankName,
      bankAccountNumber,
      transactionReference,
      voucherNumber,
      remarks,
    } = req.body;

    if (!loanId || !disbursementAmount || !paymentMethod) {
      return res.status(400).json({ error: 'Loan ID, disbursement amount and payment method are required' });
    }

    const amountNum = parseFloat(String(disbursementAmount));
    const disbDate = disbursementDate || new Date().toISOString().slice(0, 10);

    const [loan] = await db
      .select()
      .from(employeeLoans)
      .where(eq(employeeLoans.id, loanId));

    if (loan.loanStatus === 'ACTIVE' || loan.loanStatus === 'SETTLED' || loan.loanStatus === 'CLOSED') {
      return res.status(400).json({
        error: `Loan ${loan.loanNumber} has already been disbursed and is currently in '${loan.loanStatus}' status.`,
      });
    }

    const [existingDisb] = await db
      .select({ id: loanDisbursements.id, disbursementNumber: loanDisbursements.disbursementNumber })
      .from(loanDisbursements)
      .where(eq(loanDisbursements.loanId, loanId));

    if (existingDisb) {
      await db
        .update(employeeLoans)
        .set({
          loanStatus: 'ACTIVE',
          disbursedAmount: String(amountNum),
          updatedAt: new Date(),
        })
        .where(eq(employeeLoans.id, loanId));

      return res.status(400).json({
        error: `Disbursement voucher ${existingDisb.disbursementNumber} already exists for this loan. Loan status has been updated to ACTIVE.`,
      });
    }

    // Generate disbursement number
    const disbursementNumber = await generateUniqueSequence('DISB', loanDisbursements, loanDisbursements.disbursementNumber);

    const tenure = Math.max(1, loan.tenureMonths || 12);
    const regularInstallment = Math.floor(amountNum / tenure);
    const lastInstallment = amountNum - (regularInstallment * (tenure - 1));

    // Execute Disbursement, Schedules, and Status Update in an Atomic Database Transaction
    const { disb, updatedLoan } = await db.transaction(async (tx) => {
      // 1. Insert Disbursement Record
      const [disb] = await tx
        .insert(loanDisbursements)
        .values({
          companyId: loan.companyId,
          loanId,
          disbursementNumber,
          approvedAmount: loan.approvedAmount,
          disbursedAmount: String(amountNum),
          disbursementDate: disbDate,
          paymentMethod,
          bankName: bankName || null,
          bankAccountNumber: bankAccountNumber || (req.body as any).accountNumber || null,
          transactionReference: transactionReference || (req.body as any).referenceNumber || null,
          voucherNumber: voucherNumber || null,
          disbursedBy: req.dbUser?.id || null,
          remarks: remarks || null,
          status: 'DISBURSED',
        })
        .returning();

      // 2. Generate Centralized Installment Schedule per Corporate HR/Payroll standard
      await tx.delete(loanRepaymentSchedules).where(eq(loanRepaymentSchedules.loanId, loanId));

      const startMonth =
        (req.body.deductionStartMonth as string) ||
        (loan.deductionStartMonth && loan.deductionStartMonth <= disbDate.slice(0, 7) ? loan.deductionStartMonth : null) ||
        disbDate.slice(0, 7);

      let runningBal = amountNum;
      for (let i = 1; i <= tenure; i++) {
        const dueMonthStr = shiftYearMonth(startMonth, i - 1);
        const dueDateStr = getLastDayOfMonth(dueMonthStr);
        const installmentAmount = i === tenure ? lastInstallment : regularInstallment;
        runningBal = Math.max(0, runningBal - installmentAmount);

        await tx.insert(loanRepaymentSchedules).values({
          companyId: loan.companyId,
          loanId,
          installmentNumber: i,
          dueDate: dueDateStr,
          dueMonth: dueMonthStr,
          principalAmount: installmentAmount.toFixed(2),
          interestAmount: '0.00',
          chargesAmount: '0.00',
          totalInstallmentAmount: installmentAmount.toFixed(2),
          installmentAmount: installmentAmount.toFixed(2),
          paidAmount: '0.00',
          paidPrincipal: '0.00',
          paidInterest: '0.00',
          paidCharges: '0.00',
          totalPaidAmount: '0.00',
          outstandingAmount: runningBal.toFixed(2),
          status: 'SCHEDULED',
        });
      }

      // 3. Update Loan Status to ACTIVE
      const nextDue = getLastDayOfMonth(startMonth);

      const [updatedLoan] = await tx
        .update(employeeLoans)
        .set({
          disbursedAmount: String(amountNum),
          loanStatus: 'ACTIVE',
          disbursementDate: disbDate,
          disbursementMethod: paymentMethod,
          disbursementReference: transactionReference || voucherNumber || null,
          nextInstallmentDueDate: nextDue,
          nextInstallmentAmount: regularInstallment.toFixed(2),
          installmentAmount: regularInstallment.toFixed(2),
          deductionStartMonth: startMonth,
          remainingInstallments: tenure,
          totalInstallments: tenure,
          remainingPrincipal: String(amountNum),
          outstandingBalance: String(amountNum),
          totalPrincipal: String(amountNum),
          updatedAt: new Date(),
        })
        .where(eq(employeeLoans.id, loanId))
        .returning();

      return { disb, updatedLoan };
    });

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'LOANS',
      tableName: 'employee_loans',
      recordId: loanId,
      newState: { status: 'ACTIVE', disbursedAmount: amountNum },
    });

    res.status(201).json({ disbursement: disb, loan: updatedLoan });
  } catch (error: any) {
    console.error('Error disbursing loan:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 9. INSTALLMENT SCHEDULES API
// ==========================================
loanRouter.get('/schedules', async (req: AuthRequest, res) => {
  try {
    const loanId = req.query.loanId as string;
    const dueMonth = req.query.dueMonth as string;
    const companyId = req.query.companyId as string;

    // Self-healing: Ensure any active loans (historical or normal) have their schedules generated
    await syncMissingLoanSchedules(companyId);

    const conditions = [];
    if (loanId) conditions.push(eq(loanRepaymentSchedules.loanId, loanId));
    if (dueMonth) conditions.push(eq(loanRepaymentSchedules.dueMonth, dueMonth));
    if (companyId) conditions.push(eq(loanRepaymentSchedules.companyId, companyId));

    const list = await db
      .select({
        id: loanRepaymentSchedules.id,
        loanId: loanRepaymentSchedules.loanId,
        loanNumber: employeeLoans.loanNumber,
        employeeName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        employeeCode: employees.employeeId,
        installmentNumber: loanRepaymentSchedules.installmentNumber,
        dueDate: loanRepaymentSchedules.dueDate,
        dueMonth: loanRepaymentSchedules.dueMonth,
        principalAmount: loanRepaymentSchedules.principalAmount,
        interestAmount: loanRepaymentSchedules.interestAmount,
        totalInstallmentAmount: loanRepaymentSchedules.totalInstallmentAmount,
        totalPaidAmount: loanRepaymentSchedules.totalPaidAmount,
        outstandingAmount: loanRepaymentSchedules.outstandingAmount,
        status: loanRepaymentSchedules.status,
        paymentDate: loanRepaymentSchedules.paymentDate,
      })
      .from(loanRepaymentSchedules)
      .innerJoin(employeeLoans, eq(loanRepaymentSchedules.loanId, employeeLoans.id))
      .innerJoin(employees, eq(employeeLoans.employeeId, employees.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(asc(loanRepaymentSchedules.installmentNumber));

    res.json(list);
  } catch (error: any) {
    console.error('Error fetching schedules:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 10. SALARY ADVANCES
// ==========================================
loanRouter.get('/advances', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    if (companyId) {
      await syncAllPostedPeriodsLoanRecoveries(companyId);
    }
    const cond = companyId ? eq(salaryAdvances.companyId, companyId) : undefined;

    const list = await db
      .select({
        id: salaryAdvances.id,
        companyId: salaryAdvances.companyId,
        advanceNumber: salaryAdvances.advanceNumber,
        employeeId: salaryAdvances.employeeId,
        employeeName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        employeeCode: employees.employeeId,
        departmentName: departments.departmentName,
        requestedAmount: salaryAdvances.requestedAmount,
        eligibleAmount: salaryAdvances.eligibleAmount,
        approvedAmount: salaryAdvances.approvedAmount,
        disbursedAmount: salaryAdvances.disbursedAmount,
        applicationDate: salaryAdvances.applicationDate,
        disbursementDate: salaryAdvances.disbursementDate,
        recoveryMonth: salaryAdvances.recoveryMonth,
        salaryPeriodMonth: salaryAdvances.recoveryMonth,
        recoveryMethod: salaryAdvances.recoveryMethod,
        installmentsCount: salaryAdvances.installmentsCount,
        recoveredAmount: salaryAdvances.recoveredAmount,
        balanceAmount: salaryAdvances.balanceAmount,
        reason: salaryAdvances.reason,
        status: salaryAdvances.status,
        createdAt: salaryAdvances.createdAt,
      })
      .from(salaryAdvances)
      .innerJoin(employees, eq(salaryAdvances.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(cond)
      .orderBy(desc(salaryAdvances.applicationDate));

    res.json(list);
  } catch (error: any) {
    console.error('Error fetching salary advances:', error);
    res.status(500).json({ error: error.message });
  }
});

loanRouter.post('/advances', async (req: AuthRequest, res) => {
  try {
    const { companyId, employeeId, requestedAmount, reason, recoveryMethod, installmentsCount } = req.body;
    const recoveryMonth = req.body.recoveryMonth || req.body.salaryPeriodMonth || req.body.targetSalaryMonth;

    if (!companyId || !employeeId || !requestedAmount || !recoveryMonth) {
      return res.status(400).json({ error: 'Company, Employee, Amount and Recovery Month are required' });
    }

    const advanceNumber = await generateUniqueSequence('ADV', salaryAdvances, salaryAdvances.advanceNumber);

    const amountNum = parseFloat(String(requestedAmount));

    const [created] = await db
      .insert(salaryAdvances)
      .values({
        companyId,
        employeeId,
        advanceNumber,
        requestedAmount: String(amountNum),
        eligibleAmount: String(amountNum * 1.5),
        approvedAmount: String(amountNum),
        disbursedAmount: '0.00',
        applicationDate: req.body.applicationDate || new Date().toISOString().slice(0, 10),
        recoveryMonth,
        recoveryMethod: recoveryMethod || 'NEXT_PAYROLL_FULL',
        installmentsCount: Number(installmentsCount || 1),
        recoveredAmount: '0.00',
        balanceAmount: String(amountNum),
        reason: reason || 'Advance against upcoming salary',
        status: 'PENDING',
      })
      .returning();

    res.status(201).json(created);
  } catch (error: any) {
    console.error('Error creating salary advance:', error);
    res.status(500).json({ error: error.message });
  }
});

loanRouter.post('/advances/:id/approve', async (req: AuthRequest, res, next) => {
  try {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) return next();

    const [adv] = await db
      .update(salaryAdvances)
      .set({
        status: 'APPROVED',
        approvedBy: req.dbUser?.id || null,
        approvedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(salaryAdvances.id, id))
      .returning();

    res.json(adv);
  } catch (error: any) {
    console.error('Error approving advance:', error);
    res.status(500).json({ error: error.message });
  }
});

loanRouter.post('/advances/:id/disburse', async (req: AuthRequest, res, next) => {
  try {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) return next();

    const [adv] = await db
      .select()
      .from(salaryAdvances)
      .where(eq(salaryAdvances.id, id));

    if (!adv) return res.status(404).json({ error: 'Advance not found' });

    const [updated] = await db
      .update(salaryAdvances)
      .set({
        status: 'DISBURSED',
        disbursedAmount: adv.approvedAmount || adv.requestedAmount,
        disbursementDate: new Date().toISOString().slice(0, 10),
        updatedAt: new Date(),
      })
      .where(eq(salaryAdvances.id, id))
      .returning();

    res.json(updated);
  } catch (error: any) {
    console.error('Error disbursing advance:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 11. RECOVERIES & SALARY DEDUCTIONS
// ==========================================
loanRouter.get('/recoveries', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    if (companyId) {
      await syncAllPostedPeriodsLoanRecoveries(companyId);
    }
    const cond = companyId ? eq(loanRecoveries.companyId, companyId) : undefined;

    const list = await db
      .select({
        id: loanRecoveries.id,
        recoveryNumber: loanRecoveries.recoveryNumber,
        employeeId: loanRecoveries.employeeId,
        employeeName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        employeeCode: employees.employeeId,
        loanId: loanRecoveries.loanId,
        loanNumber: employeeLoans.loanNumber,
        salaryAdvanceId: loanRecoveries.salaryAdvanceId,
        advanceNumber: salaryAdvances.advanceNumber,
        recoveryType: loanRecoveries.recoveryType,
        recoveryDate: loanRecoveries.recoveryDate,
        principalRecovered: loanRecoveries.principalRecovered,
        totalRecoveredAmount: loanRecoveries.totalRecoveredAmount,
        paymentReference: loanRecoveries.paymentReference,
        status: loanRecoveries.status,
        remarks: loanRecoveries.remarks,
        createdAt: loanRecoveries.createdAt,
      })
      .from(loanRecoveries)
      .innerJoin(employees, eq(loanRecoveries.employeeId, employees.id))
      .leftJoin(employeeLoans, eq(loanRecoveries.loanId, employeeLoans.id))
      .leftJoin(salaryAdvances, eq(loanRecoveries.salaryAdvanceId, salaryAdvances.id))
      .where(cond)
      .orderBy(desc(loanRecoveries.recoveryDate));

    res.json(list);
  } catch (error: any) {
    console.error('Error fetching recoveries:', error);
    res.status(500).json({ error: error.message });
  }
});

loanRouter.post('/recoveries', async (req: AuthRequest, res) => {
  try {
    const {
      companyId,
      employeeId,
      loanId,
      scheduleId,
      salaryAdvanceId,
      recoveryType,
      recoveryDate,
      amount,
      paymentReference,
      remarks,
    } = req.body;

    if (!companyId || !employeeId || !amount || (!loanId && !salaryAdvanceId)) {
      return res.status(400).json({ error: 'Company, Employee, Amount and Loan/Advance reference are required' });
    }

    const recAmount = parseFloat(String(amount));
    if (recAmount <= 0) {
      return res.status(400).json({ error: 'Recovery amount must be greater than zero' });
    }

    const recoveryNumber = await generateUniqueSequence('REC', loanRecoveries, loanRecoveries.recoveryNumber);

    // Resolve Fiscal Year for this recovery
    let fyId: string | null = req.body.fiscalYearId || null;
    let fyCode: string | null = req.body.fiscalYearCode || null;

    if (!fyId && req.body.payrollPeriodId) {
      const [pp] = await db
        .select({ fiscalYearId: payrollPeriods.fiscalYearId })
        .from(payrollPeriods)
        .where(eq(payrollPeriods.id, req.body.payrollPeriodId));
      if (pp?.fiscalYearId) fyId = pp.fiscalYearId;
    }

    if (fyId && !fyCode) {
      const [fy] = await db
        .select({ fiscalYearCode: fiscalYears.fiscalYearCode })
        .from(fiscalYears)
        .where(eq(fiscalYears.id, fyId));
      if (fy) fyCode = fy.fiscalYearCode;
    }

    if (!fyId) {
      const [curFy] = await db
        .select({ id: fiscalYears.id, fiscalYearCode: fiscalYears.fiscalYearCode })
        .from(fiscalYears)
        .where(and(eq(fiscalYears.companyId, companyId), eq(fiscalYears.isCurrent, true)));
      if (curFy) {
        fyId = curFy.id;
        fyCode = curFy.fiscalYearCode;
      }
    }

    // 1. Insert Recovery Transaction
    const [rec] = await db
      .insert(loanRecoveries)
      .values({
        companyId,
        recoveryNumber,
        employeeId,
        loanId: loanId || null,
        scheduleId: scheduleId || null,
        salaryAdvanceId: salaryAdvanceId || null,
        recoveryType: recoveryType || 'DIRECT_BANK',
        recoveryDate: recoveryDate || new Date().toISOString().slice(0, 10),
        payrollPeriodId: req.body.payrollPeriodId || null,
        payrollPeriodCode: req.body.payrollPeriodCode || null,
        fiscalYearId: fyId,
        fiscalYearCode: fyCode,
        principalRecovered: String(recAmount),
        totalRecoveredAmount: String(recAmount),
        paymentReference: paymentReference || null,
        remarks: remarks || null,
        status: 'POSTED',
        processedBy: req.dbUser?.id || null,
      })
      .returning();

    // 2. If it is a Loan Recovery, update Loan & Schedule & Fiscal Year Opening Balance
    if (loanId) {
      const [loan] = await db.select().from(employeeLoans).where(eq(employeeLoans.id, loanId));
      if (loan) {
        const curRecovered = parseFloat(loan.totalRecovered || '0');
        const curOutstanding = parseFloat(loan.outstandingBalance || '0');
        const newRecovered = curRecovered + recAmount;
        const newOutstanding = Math.max(0, curOutstanding - recAmount);
        const newStatus = newOutstanding === 0 ? 'SETTLED' : loan.loanStatus;

        await db
          .update(employeeLoans)
          .set({
            totalRecovered: newRecovered.toFixed(2),
            outstandingBalance: newOutstanding.toFixed(2),
            paidInstallments: (loan.paidInstallments || 0) + 1,
            remainingInstallments: Math.max(0, (loan.remainingInstallments || 1) - 1),
            loanStatus: newStatus,
            settlementStatus: newOutstanding === 0 ? 'SETTLED' : loan.settlementStatus,
            updatedAt: new Date(),
          })
          .where(eq(employeeLoans.id, loanId));

        // Update current FY recovery on loanFiscalYearOpeningBalances if exists
        if (fyId) {
          const [openingRec] = await db
            .select()
            .from(loanFiscalYearOpeningBalances)
            .where(
              and(
                eq(loanFiscalYearOpeningBalances.loanId, loanId),
                eq(loanFiscalYearOpeningBalances.fiscalYearId, fyId)
              )
            );
          if (openingRec) {
            const newFyRec = parseFloat(openingRec.currentFyRecovered || '0') + recAmount;
            const newCloseBal = Math.max(0, parseFloat(openingRec.openingOutstandingBalance || '0') - newFyRec);
            await db
              .update(loanFiscalYearOpeningBalances)
              .set({
                currentFyRecovered: newFyRec.toFixed(2),
                closingOutstandingBalance: newCloseBal.toFixed(2),
                updatedAt: new Date(),
              })
              .where(eq(loanFiscalYearOpeningBalances.id, openingRec.id));
          }
        }
      }

      if (scheduleId) {
        await db
          .update(loanRepaymentSchedules)
          .set({
            paidPrincipal: String(recAmount),
            totalPaidAmount: String(recAmount),
            outstandingAmount: '0.00',
            status: 'PAID',
            paymentDate: recoveryDate || new Date().toISOString().slice(0, 10),
            updatedAt: new Date(),
          })
          .where(eq(loanRepaymentSchedules.id, scheduleId));
      }

      // Reconcile remaining unpaid schedules against updated outstandingBalance
      await reconcileLoanSchedulesByLoanId(db, loanId, { respectRemainingCount: false });
    }

    // 3. If Salary Advance Recovery
    if (salaryAdvanceId) {
      const [adv] = await db.select().from(salaryAdvances).where(eq(salaryAdvances.id, salaryAdvanceId));
      if (adv) {
        const curRec = parseFloat(adv.recoveredAmount || '0');
        const curBal = parseFloat(adv.balanceAmount || '0');
        const newRec = curRec + recAmount;
        const newBal = Math.max(0, curBal - recAmount);
        const newStatus = newBal === 0 ? 'RECOVERED' : 'PARTIALLY_RECOVERED';

        await db
          .update(salaryAdvances)
          .set({
            recoveredAmount: newRec.toFixed(2),
            balanceAmount: newBal.toFixed(2),
            status: newStatus,
            updatedAt: new Date(),
          })
          .where(eq(salaryAdvances.id, salaryAdvanceId));
      }
    }

    res.status(201).json(rec);
  } catch (error: any) {
    console.error('Error posting recovery:', error);
    res.status(500).json({ error: error.message });
  }
});

// Payroll Deduction Integration Endpoint: pulls all active loan installments & advances due for payroll
loanRouter.get('/deductions/upcoming', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const reqMonth = req.query.month as string | undefined;

    if (!companyId) return res.status(400).json({ error: 'Company ID is required' });

    // Self-healing: Ensure any active loans have accurate, balanced repayment schedules
    await syncMissingLoanSchedules(companyId);

    const loanConds: any[] = [
      eq(loanRepaymentSchedules.companyId, companyId),
      eq(employeeLoans.loanStatus, 'ACTIVE'),
      sql`CAST(${employeeLoans.outstandingBalance} AS NUMERIC) > 0`,
      inArray(loanRepaymentSchedules.status, ['SCHEDULED', 'DUE', 'PARTIALLY_PAID', 'SENT_TO_PAYROLL', 'PENDING']),
    ];
    if (reqMonth && reqMonth !== 'ALL') {
      loanConds.push(
        or(
          eq(loanRepaymentSchedules.dueMonth, reqMonth),
          sql`TO_CHAR(${loanRepaymentSchedules.dueDate}, 'YYYY-MM') = ${reqMonth}`
        )
      );
    }

    // Loan installments due
    const rawLoanDeductions = await db
      .select({
        scheduleId: loanRepaymentSchedules.id,
        loanId: employeeLoans.id,
        loanNumber: employeeLoans.loanNumber,
        employeeId: employeeLoans.employeeId,
        employeeName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        employeeCode: employees.employeeId,
        departmentName: departments.departmentName,
        installmentNumber: loanRepaymentSchedules.installmentNumber,
        dueDate: loanRepaymentSchedules.dueDate,
        dueMonth: loanRepaymentSchedules.dueMonth,
        principalDeduction: loanRepaymentSchedules.principalAmount,
        interestDeduction: loanRepaymentSchedules.interestAmount,
        totalDeduction: loanRepaymentSchedules.totalInstallmentAmount,
        totalPaidAmount: loanRepaymentSchedules.totalPaidAmount,
        installmentAmount: loanRepaymentSchedules.totalInstallmentAmount,
        outstandingAmount: loanRepaymentSchedules.outstandingAmount,
        loanOutstandingBalance: employeeLoans.outstandingBalance,
        status: loanRepaymentSchedules.status,
        deductionStatus: loanRepaymentSchedules.status,
      })
      .from(loanRepaymentSchedules)
      .innerJoin(employeeLoans, eq(loanRepaymentSchedules.loanId, employeeLoans.id))
      .innerJoin(employees, eq(employeeLoans.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(and(...loanConds))
      .orderBy(asc(loanRepaymentSchedules.dueMonth), asc(loanRepaymentSchedules.installmentNumber));

    // Cap progressive deductions per loan by authoritative employeeLoans.outstandingBalance
    const remainingByLoan = new Map<string, number>();
    const loanDeductions = rawLoanDeductions
      .map((d) => {
        const currentRemaining = remainingByLoan.has(d.loanId)
          ? remainingByLoan.get(d.loanId)!
          : roundLoanAmount(d.loanOutstandingBalance);
        const { deductionAmount, remainingAfter } = capPayrollLoanDeduction({
          scheduledAmount: d.totalDeduction,
          paidAmount: d.totalPaidAmount,
          remainingLoanBalance: currentRemaining,
        });
        remainingByLoan.set(d.loanId, remainingAfter);
        return {
          ...d,
          principalDeduction: deductionAmount.toFixed(2),
          totalDeduction: deductionAmount.toFixed(2),
          installmentAmount: deductionAmount.toFixed(2),
          outstandingAmount: remainingAfter.toFixed(2),
          deductionNum: deductionAmount,
        };
      })
      .filter((d) => d.deductionNum > 0);

    const advConds = [
      eq(salaryAdvances.companyId, companyId),
      inArray(salaryAdvances.status, ['DISBURSED', 'PARTIALLY_RECOVERED']),
    ];
    if (reqMonth && reqMonth !== 'ALL') {
      advConds.push(eq(salaryAdvances.recoveryMonth, reqMonth));
    }

    // Salary advances scheduled for recovery
    const advanceDeductions = await db
      .select({
        advanceId: salaryAdvances.id,
        advanceNumber: salaryAdvances.advanceNumber,
        employeeId: salaryAdvances.employeeId,
        employeeName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        employeeCode: employees.employeeId,
        departmentName: departments.departmentName,
        recoveryMonth: salaryAdvances.recoveryMonth,
        balanceAmount: salaryAdvances.balanceAmount,
        status: salaryAdvances.status,
      })
      .from(salaryAdvances)
      .innerJoin(employees, eq(salaryAdvances.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(and(...advConds));

    const formattedAdvanceItems = advanceDeductions.map((a) => ({
      scheduleId: a.advanceId,
      loanId: a.advanceId,
      loanNumber: a.advanceNumber,
      employeeId: a.employeeId,
      employeeName: a.employeeName,
      employeeCode: a.employeeCode,
      departmentName: a.departmentName || 'General',
      installmentNumber: 1,
      dueDate: `${a.recoveryMonth}-28`,
      dueMonth: a.recoveryMonth,
      principalDeduction: a.balanceAmount,
      interestDeduction: '0.00',
      totalDeduction: a.balanceAmount,
      installmentAmount: a.balanceAmount,
      outstandingAmount: a.balanceAmount,
      status: a.status,
      deductionStatus: a.status,
      isAdvance: true,
    }));

    const combinedDeductions = [...loanDeductions, ...formattedAdvanceItems];

    const totalLoanDeductions = loanDeductions.reduce(
      (sum, d) => sum + parseFloat(String(d.totalDeduction || '0')),
      0
    );
    const totalAdvanceDeductions = advanceDeductions.reduce(
      (sum, a) => sum + parseFloat(String(a.balanceAmount || '0')),
      0
    );

    if (req.query.format === 'array') {
      return res.json(combinedDeductions);
    }

    res.json({
      month: reqMonth || 'ALL',
      deductions: combinedDeductions,
      loanDeductions,
      advanceDeductions: formattedAdvanceItems,
      totalLoanDeductions,
      totalAdvanceDeductions,
      totalCombinedDeductions: totalLoanDeductions + totalAdvanceDeductions,
    });
  } catch (error: any) {
    console.error('Error fetching upcoming deductions:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 12. OUTSTANDING BALANCES API
// ==========================================
loanRouter.get('/balances', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    if (!companyId) return res.status(400).json({ error: 'Company ID is required' });

    // Self-healing: ensure any posted payroll deductions are synchronized into loan recoveries
    await syncAllPostedPeriodsLoanRecoveries(companyId);

    // Self-healing: Ensure any active loans (historical or normal) have their schedules generated
    await syncMissingLoanSchedules(companyId);

    const activeList = await db
      .select({
        loanId: employeeLoans.id,
        loanNumber: employeeLoans.loanNumber,
        employeeId: employeeLoans.employeeId,
        employeeName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        employeeCode: employees.employeeId,
        departmentName: departments.departmentName,
        typeName: loanTypes.typeName,
        loanTypeName: loanTypes.typeName,
        totalPrincipal: sql<string>`coalesce(${employeeLoans.totalPrincipal}, ${employeeLoans.disbursedAmount}, ${employeeLoans.approvedAmount}, '0.00')`,
        remainingPrincipal: sql<string>`coalesce(${employeeLoans.remainingPrincipal}, ${employeeLoans.outstandingBalance}, '0.00')`,
        approvedAmount: employeeLoans.approvedAmount,
        disbursedAmount: sql<string>`coalesce(${employeeLoans.disbursedAmount}, ${employeeLoans.totalPrincipal}, ${employeeLoans.approvedAmount}, '0.00')`,
        totalRecovered: employeeLoans.totalRecovered,
        outstandingBalance: employeeLoans.outstandingBalance,
        totalInstallments: employeeLoans.totalInstallments,
        paidInstallments: employeeLoans.paidInstallments,
        remainingInstallments: employeeLoans.remainingInstallments,
        nextInstallmentDueDate: employeeLoans.nextInstallmentDueDate,
        nextInstallmentAmount: sql<string>`coalesce(${employeeLoans.nextInstallmentAmount}, ${employeeLoans.installmentAmount}, '0.00')`,
        overdueAmount: employeeLoans.overdueAmount,
        loanStatus: employeeLoans.loanStatus,
      })
      .from(employeeLoans)
      .innerJoin(employees, eq(employeeLoans.employeeId, employees.id))
      .innerJoin(loanTypes, eq(employeeLoans.loanTypeId, loanTypes.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(and(eq(employeeLoans.companyId, companyId), eq(employeeLoans.loanStatus, 'ACTIVE')))
      .orderBy(desc(employeeLoans.outstandingBalance));

    res.json(activeList);
  } catch (error: any) {
    console.error('Error fetching outstanding balances:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 13. EARLY SETTLEMENT & SEPARATION CHECK
// ==========================================
loanRouter.get('/settlements', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const cond = companyId ? eq(loanSettlements.companyId, companyId) : undefined;

    const list = await db
      .select({
        id: loanSettlements.id,
        settlementNumber: loanSettlements.settlementNumber,
        loanId: loanSettlements.loanId,
        loanNumber: employeeLoans.loanNumber,
        employeeName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        employeeCode: employees.employeeId,
        settlementType: loanSettlements.settlementType,
        settlementDate: loanSettlements.settlementDate,
        unpaidPrincipal: loanSettlements.unpaidPrincipal,
        waiverDiscountAmount: loanSettlements.waiverDiscountAmount,
        netSettlementAmount: loanSettlements.netSettlementAmount,
        amountPaid: loanSettlements.amountPaid,
        paymentMethod: loanSettlements.paymentMethod,
        status: loanSettlements.status,
        remarks: loanSettlements.remarks,
        createdAt: loanSettlements.createdAt,
      })
      .from(loanSettlements)
      .innerJoin(employeeLoans, eq(loanSettlements.loanId, employeeLoans.id))
      .innerJoin(employees, eq(loanSettlements.employeeId, employees.id))
      .where(cond)
      .orderBy(desc(loanSettlements.settlementDate));

    res.json(list);
  } catch (error: any) {
    console.error('Error fetching settlements:', error);
    res.status(500).json({ error: error.message });
  }
});

loanRouter.post('/settlements', async (req: AuthRequest, res) => {
  try {
    const { loanId, settlementType, settlementDate, amountPaid, paymentMethod, paymentReference, remarks } = req.body;

    if (!loanId || !amountPaid || !paymentMethod) {
      return res.status(400).json({ error: 'Loan ID, amount paid and payment method are required' });
    }

    const [loan] = await db.select().from(employeeLoans).where(eq(employeeLoans.id, loanId));
    if (!loan) return res.status(404).json({ error: 'Loan not found' });

    const settlementNumber = await generateUniqueSequence('SET', loanSettlements, loanSettlements.settlementNumber);

    const unpaidPrincipal = parseFloat(loan.outstandingBalance || '0');
    const paidNum = parseFloat(String(amountPaid));
    const waiver = Math.max(0, unpaidPrincipal - paidNum);

    const [settlement] = await db
      .insert(loanSettlements)
      .values({
        companyId: loan.companyId,
        settlementNumber,
        loanId,
        employeeId: loan.employeeId,
        settlementType: settlementType || 'EARLY_SETTLEMENT',
        settlementDate: settlementDate || new Date().toISOString().slice(0, 10),
        unpaidPrincipal: String(unpaidPrincipal),
        unpaidInterest: '0.00',
        unpaidCharges: '0.00',
        waiverDiscountAmount: String(waiver),
        netSettlementAmount: String(paidNum),
        amountPaid: String(paidNum),
        paymentMethod,
        paymentReference: paymentReference || null,
        status: 'SETTLED',
        approvedBy: req.dbUser?.id || null,
        remarks: remarks || 'Early loan settlement completed',
      })
      .returning();

    // Settle loan & cancel future schedules
    await db
      .update(employeeLoans)
      .set({
        outstandingBalance: '0.00',
        remainingPrincipal: '0.00',
        totalRecovered: (parseFloat(loan.totalRecovered || '0') + paidNum).toFixed(2),
        totalWaived: (parseFloat(loan.totalWaived || '0') + waiver).toFixed(2),
        loanStatus: 'SETTLED',
        settlementStatus: 'SETTLED',
        settlementDate: settlementDate || new Date().toISOString().slice(0, 10),
        settlementAmount: String(paidNum),
        updatedAt: new Date(),
      })
      .where(eq(employeeLoans.id, loanId));

    // Cancel remaining schedules
    await db
      .update(loanRepaymentSchedules)
      .set({
        status: 'WAIVED',
        outstandingAmount: '0.00',
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(loanRepaymentSchedules.loanId, loanId),
          inArray(loanRepaymentSchedules.status, ['SCHEDULED', 'DUE'])
        )
      );

    res.status(201).json(settlement);
  } catch (error: any) {
    console.error('Error processing settlement:', error);
    res.status(500).json({ error: error.message });
  }
});

// Separation Module Integration API
loanRouter.get('/separation/check/:employeeId', async (req: AuthRequest, res, next) => {
  try {
    const { employeeId } = req.params;
    if (!UUID_REGEX.test(employeeId)) return next();

    const activeLoans = await db
      .select({
        id: employeeLoans.id,
        loanNumber: employeeLoans.loanNumber,
        loanTypeName: loanTypes.typeName,
        outstandingBalance: employeeLoans.outstandingBalance,
        totalPrincipal: employeeLoans.totalPrincipal,
        totalRecovered: employeeLoans.totalRecovered,
        loanStatus: employeeLoans.loanStatus,
      })
      .from(employeeLoans)
      .innerJoin(loanTypes, eq(employeeLoans.loanTypeId, loanTypes.id))
      .where(and(eq(employeeLoans.employeeId, employeeId), eq(employeeLoans.loanStatus, 'ACTIVE')));

    const activeAdvances = await db
      .select()
      .from(salaryAdvances)
      .where(
        and(
          eq(salaryAdvances.employeeId, employeeId),
          inArray(salaryAdvances.status, ['DISBURSED', 'PARTIALLY_RECOVERED'])
        )
      );

    const totalLoansOutstanding = activeLoans.reduce(
      (sum, l) => sum + parseFloat(l.outstandingBalance || '0'),
      0
    );
    const totalAdvancesOutstanding = activeAdvances.reduce(
      (sum, a) => sum + parseFloat(a.balanceAmount || '0'),
      0
    );
    const totalPayableRecovery = totalLoansOutstanding + totalAdvancesOutstanding;

    res.json({
      employeeId,
      hasPendingClearance: totalPayableRecovery > 0,
      totalPayableRecovery,
      activeLoans,
      activeAdvances,
    });
  } catch (error: any) {
    console.error('Error checking employee separation loans:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 14. ADJUSTMENTS (WAIVERS / CORRECTIONS)
// ==========================================
loanRouter.get('/adjustments', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const cond = companyId ? eq(loanAdjustments.companyId, companyId) : undefined;

    const list = await db
      .select({
        id: loanAdjustments.id,
        adjustmentNumber: loanAdjustments.adjustmentNumber,
        loanId: loanAdjustments.loanId,
        loanNumber: employeeLoans.loanNumber,
        employeeName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        adjustmentType: loanAdjustments.adjustmentType,
        amount: loanAdjustments.amount,
        previousBalance: loanAdjustments.previousBalance,
        newBalance: loanAdjustments.newBalance,
        reason: loanAdjustments.reason,
        status: loanAdjustments.status,
        createdAt: loanAdjustments.createdAt,
      })
      .from(loanAdjustments)
      .innerJoin(employeeLoans, eq(loanAdjustments.loanId, employeeLoans.id))
      .innerJoin(employees, eq(employeeLoans.employeeId, employees.id))
      .where(cond)
      .orderBy(desc(loanAdjustments.createdAt));

    res.json(list);
  } catch (error: any) {
    console.error('Error fetching loan adjustments:', error);
    res.status(500).json({ error: error.message });
  }
});

loanRouter.post('/adjustments', async (req: AuthRequest, res) => {
  try {
    const { loanId, adjustmentType, amount, reason } = req.body;
    if (!loanId || !amount || !reason) {
      return res.status(400).json({ error: 'Loan ID, amount and reason are required' });
    }

    const [loan] = await db.select().from(employeeLoans).where(eq(employeeLoans.id, loanId));
    if (!loan) return res.status(404).json({ error: 'Loan not found' });

    const prevBal = parseFloat(loan.outstandingBalance || '0');
    const adjAmt = parseFloat(String(amount));
    const newBal = Math.max(0, prevBal - adjAmt);

    const adjustmentNumber = await generateUniqueSequence('ADJ', loanAdjustments, loanAdjustments.adjustmentNumber);

    const [adj] = await db
      .insert(loanAdjustments)
      .values({
        companyId: loan.companyId,
        adjustmentNumber,
        loanId,
        adjustmentType: adjustmentType || 'PRINCIPAL_WAIVER',
        amount: String(adjAmt),
        previousBalance: String(prevBal),
        newBalance: String(newBal),
        reason,
        requestedBy: req.dbUser?.id || null,
        approvedBy: req.dbUser?.id || null,
        status: 'APPLIED',
      })
      .returning();

    await db
      .update(employeeLoans)
      .set({
        outstandingBalance: String(newBal),
        remainingPrincipal: String(newBal),
        loanStatus: newBal <= 0 ? 'SETTLED' : loan.loanStatus,
        settlementStatus: newBal <= 0 ? 'SETTLED' : loan.settlementStatus,
        totalWaived: (parseFloat(loan.totalWaived || '0') + adjAmt).toFixed(2),
        updatedAt: new Date(),
      })
      .where(eq(employeeLoans.id, loanId));

    await reconcileLoanSchedulesByLoanId(db, loanId, { respectRemainingCount: false });

    res.status(201).json(adj);
  } catch (error: any) {
    console.error('Error creating adjustment:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 14A. LOAN ADJUSTMENTS & REPAYMENT REQUESTS
// (Installment Revision, Suspension, Repayment)
// ==========================================

// GET /adjustment-requests/stats
loanRouter.get('/adjustment-requests/stats', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const cond = companyId ? eq(loanAdjustmentRequests.companyId, companyId) : sql`TRUE`;

    const all = await db
      .select({
        status: loanAdjustmentRequests.status,
        requestType: loanAdjustmentRequests.requestType,
        paymentAmount: loanAdjustmentRequests.paymentAmount,
      })
      .from(loanAdjustmentRequests)
      .where(cond);

    const stats = {
      totalRequests: all.length,
      pendingRequests: all.filter((r) => r.status === 'PENDING').length,
      approvedRequests: all.filter((r) => r.status === 'APPROVED').length,
      rejectedRequests: all.filter((r) => r.status === 'REJECTED').length,
      installmentRevisions: all.filter((r) => r.requestType === 'INSTALLMENT_REVISION').length,
      temporarySuspensions: all.filter((r) => r.requestType === 'TEMPORARY_SUSPENSION').length,
      settlementsAndPrepayments: all.filter(
        (r) => r.requestType === 'ADDITIONAL_PAYMENT' || r.requestType === 'FULL_SETTLEMENT'
      ).length,
      totalRepaidAmount: all
        .filter((r) => r.status === 'APPROVED' && (r.requestType === 'ADDITIONAL_PAYMENT' || r.requestType === 'FULL_SETTLEMENT'))
        .reduce((sum, r) => sum + parseFloat(String(r.paymentAmount || '0')), 0),
    };

    res.json(stats);
  } catch (error: any) {
    console.error('Error fetching adjustment stats:', error);
    res.status(500).json({ error: error.message });
  }
});

// GET /adjustment-requests
loanRouter.get('/adjustment-requests', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const loanId = req.query.loanId as string;
    const employeeId = req.query.employeeId as string;
    const status = req.query.status as string;
    const requestType = req.query.requestType as string;

    const conditions = [];
    if (companyId) conditions.push(eq(loanAdjustmentRequests.companyId, companyId));
    if (loanId) conditions.push(eq(loanAdjustmentRequests.loanId, loanId));
    if (employeeId) conditions.push(eq(loanAdjustmentRequests.employeeId, employeeId));
    if (status) conditions.push(eq(loanAdjustmentRequests.status, status));
    if (requestType) conditions.push(eq(loanAdjustmentRequests.requestType, requestType));

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const list = await db
      .select({
        id: loanAdjustmentRequests.id,
        companyId: loanAdjustmentRequests.companyId,
        requestNumber: loanAdjustmentRequests.requestNumber,
        loanId: loanAdjustmentRequests.loanId,
        loanNumber: employeeLoans.loanNumber,
        employeeId: loanAdjustmentRequests.employeeId,
        employeeName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        employeeCode: employees.employeeId,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
        requestType: loanAdjustmentRequests.requestType,
        initiatedBy: loanAdjustmentRequests.initiatedBy,
        requestedBy: loanAdjustmentRequests.requestedBy,
        requestedByName: sql<string>`concat(${users.firstName}, ' ', coalesce(${users.lastName}, ''))`,
        reason: loanAdjustmentRequests.reason,
        effectiveMonth: loanAdjustmentRequests.effectiveMonth,
        effectiveDate: loanAdjustmentRequests.effectiveDate,
        currentInstallment: loanAdjustmentRequests.currentInstallment,
        proposedInstallment: loanAdjustmentRequests.proposedInstallment,
        currentTenureMonths: loanAdjustmentRequests.currentTenureMonths,
        revisedTenureMonths: loanAdjustmentRequests.revisedTenureMonths,
        suspensionStartMonth: loanAdjustmentRequests.suspensionStartMonth,
        suspensionEndMonth: loanAdjustmentRequests.suspensionEndMonth,
        suspensionMonths: loanAdjustmentRequests.suspensionMonths,
        paymentAmount: loanAdjustmentRequests.paymentAmount,
        paymentMethod: loanAdjustmentRequests.paymentMethod,
        paymentReference: loanAdjustmentRequests.paymentReference,
        supportingDocumentUrl: loanAdjustmentRequests.supportingDocumentUrl,
        currentOutstandingBalance: loanAdjustmentRequests.currentOutstandingBalance,
        newOutstandingBalance: loanAdjustmentRequests.newOutstandingBalance,
        status: loanAdjustmentRequests.status,
        approvalAction: loanAdjustmentRequests.approvalAction,
        approvedBy: loanAdjustmentRequests.approvedBy,
        approvedAt: loanAdjustmentRequests.approvedAt,
        approverRemarks: loanAdjustmentRequests.approverRemarks,
        rejectionReason: loanAdjustmentRequests.rejectionReason,
        appliedAt: loanAdjustmentRequests.appliedAt,
        createdAt: loanAdjustmentRequests.createdAt,
        updatedAt: loanAdjustmentRequests.updatedAt,
      })
      .from(loanAdjustmentRequests)
      .innerJoin(employeeLoans, eq(loanAdjustmentRequests.loanId, employeeLoans.id))
      .innerJoin(employees, eq(loanAdjustmentRequests.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(users, eq(loanAdjustmentRequests.requestedBy, users.id))
      .where(whereClause)
      .orderBy(desc(loanAdjustmentRequests.createdAt));

    res.json(list);
  } catch (error: any) {
    console.error('Error fetching loan adjustment requests:', error);
    res.status(500).json({ error: error.message });
  }
});

// POST /adjustment-requests
loanRouter.post('/adjustment-requests', async (req: AuthRequest, res) => {
  try {
    const {
      loanId,
      requestType,
      initiatedBy = 'HR_FINANCE',
      reason,
      effectiveMonth,
      effectiveDate,
      proposedInstallment,
      revisedTenureMonths,
      lastInstallmentAmount,
      suspensionStartMonth,
      suspensionEndMonth,
      suspensionMonths,
      paymentAmount,
      paymentMethod,
      paymentReference,
      supportingDocumentUrl,
    } = req.body;

    const validLoanId = cleanUuid(loanId);
    if (!validLoanId || !requestType || !String(reason || '').trim()) {
      return res.status(400).json({ error: 'Valid Loan ID, request type, and reason are required' });
    }

    const [loan] = await db
      .select({
        id: employeeLoans.id,
        companyId: employeeLoans.companyId,
        employeeId: employeeLoans.employeeId,
        loanNumber: employeeLoans.loanNumber,
        outstandingBalance: employeeLoans.outstandingBalance,
        installmentAmount: employeeLoans.installmentAmount,
        remainingInstallments: employeeLoans.remainingInstallments,
        tenureMonths: employeeLoans.tenureMonths,
        loanStatus: employeeLoans.loanStatus,
      })
      .from(employeeLoans)
      .where(eq(employeeLoans.id, validLoanId));

    if (!loan) return res.status(404).json({ error: 'Loan not found' });
    if (loan.loanStatus !== 'ACTIVE') {
      return res.status(400).json({ error: `Cannot adjust a loan with status '${loan.loanStatus}'. Must be ACTIVE.` });
    }

    const requestNumber = await generateUniqueSequence('LAR', loanAdjustmentRequests, loanAdjustmentRequests.requestNumber);

    const built = buildLoanAdjustmentInsertValues(loan, requestNumber, {
      requestType,
      initiatedBy,
      requestedBy: cleanUuid(req.dbUser?.id),
      reason: String(reason).trim(),
      effectiveMonth,
      effectiveDate,
      proposedInstallment,
      revisedTenureMonths,
      lastInstallmentAmount,
      suspensionStartMonth,
      suspensionEndMonth,
      suspensionMonths,
      paymentAmount,
      paymentMethod,
      paymentReference,
      supportingDocumentUrl,
    });

    if (!built.ok) {
      return res.status(built.status).json({ error: built.error });
    }

    const [created] = await db
      .insert(loanAdjustmentRequests)
      .values(built.values)
      .returning();

    // Log audit
    await logAudit({
      userId: req.dbUser?.id,
      module: 'LOANS',
      action: 'CREATE',
      tableName: 'loan_adjustment_requests',
      recordId: created.id,
      newState: { requestNumber, loanNumber: loan.loanNumber, requestType },
    });

    res.status(201).json(created);
  } catch (error: any) {
    console.error('Error creating loan adjustment request:', error);
    res.status(500).json({ error: 'Failed to submit loan adjustment request. Please try again.' });
  }
});

// POST /adjustment-requests/:id/action (Single-step direct approval by HR/Finance)
loanRouter.post('/adjustment-requests/:id/action', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { action, remarks, rejectionReason } = req.body;

    if (!['APPROVE', 'REJECT', 'REQUEST_CLARIFICATION'].includes(action)) {
      return res.status(400).json({ error: 'Action must be APPROVE, REJECT, or REQUEST_CLARIFICATION' });
    }

    const [reqRecord] = await db
      .select()
      .from(loanAdjustmentRequests)
      .where(eq(loanAdjustmentRequests.id, id));

    if (!reqRecord) return res.status(404).json({ error: 'Adjustment request not found' });
    if (reqRecord.status !== 'PENDING' && reqRecord.status !== 'CLARIFICATION_REQUESTED') {
      return res.status(400).json({ error: `Request is already in '${reqRecord.status}' state` });
    }

    const [loan] = await db
      .select()
      .from(employeeLoans)
      .where(eq(employeeLoans.id, reqRecord.loanId));

    if (!loan) return res.status(404).json({ error: 'Associated loan record not found' });

    if (action === 'REJECT') {
      const [updated] = await db
        .update(loanAdjustmentRequests)
        .set({
          status: 'REJECTED',
          approvalAction: 'REJECTED',
          approvedBy: req.dbUser?.id || null,
          approvedAt: new Date(),
          approverRemarks: remarks || null,
          rejectionReason: rejectionReason || remarks || 'Request rejected by HR/Finance authority',
          updatedAt: new Date(),
        })
        .where(eq(loanAdjustmentRequests.id, id))
        .returning();

      return res.json(updated);
    }

    if (action === 'REQUEST_CLARIFICATION') {
      const [updated] = await db
        .update(loanAdjustmentRequests)
        .set({
          status: 'CLARIFICATION_REQUESTED',
          approverRemarks: remarks || 'Additional documentation or clarification required',
          updatedAt: new Date(),
        })
        .where(eq(loanAdjustmentRequests.id, id))
        .returning();

      return res.json(updated);
    }

    // ACTION === 'APPROVE' (Single-step direct approval)
    const today = new Date().toISOString().slice(0, 10);
    const curBalance = parseFloat(String(loan.outstandingBalance || '0'));
    const curInst = parseFloat(String(loan.installmentAmount || '0'));

    if (reqRecord.requestType === 'INSTALLMENT_REVISION') {
      const newInst = Math.max(0.01, roundLoanAmount(reqRecord.proposedInstallment || curInst));
      const minMonthsForInst = Math.max(1, Math.ceil((curBalance - 0.005) / newInst));
      const requestedRevMonths = Math.max(0, Math.floor(Number(reqRecord.revisedTenureMonths || 0)));
      const newRemaining =
        requestedRevMonths > 0 &&
        requestedRevMonths < minMonthsForInst &&
        (requestedRevMonths === 1 || newInst * (requestedRevMonths - 1) < curBalance - 0.005)
          ? requestedRevMonths
          : minMonthsForInst;

      const finalMonthAmount =
        newRemaining <= 1
          ? roundLoanAmount(curBalance)
          : roundLoanAmount(curBalance - newInst * (newRemaining - 1));

      // 1. Update loan master
      await db
        .update(employeeLoans)
        .set({
          installmentAmount: (newRemaining === 1 ? curBalance : newInst).toFixed(2),
          remainingInstallments: newRemaining,
          updatedAt: new Date(),
        })
        .where(eq(employeeLoans.id, loan.id));

      // 2. Reconcile unpaid schedules starting from effectiveMonth (deleting redundant rows or appending tail rows cleanly)
      const unpaidSchedules = await db
        .select()
        .from(loanRepaymentSchedules)
        .where(
          and(
            eq(loanRepaymentSchedules.loanId, loan.id),
            inArray(loanRepaymentSchedules.status, ['SCHEDULED', 'DUE', 'PARTIALLY_PAID'])
          )
        )
        .orderBy(asc(loanRepaymentSchedules.installmentNumber));

      const effMonth = reqRecord.effectiveMonth || new Date().toISOString().slice(0, 7);
      const beforeEff = unpaidSchedules.filter((s) => s.dueMonth < effMonth);
      const beforeSum = beforeEff.reduce(
        (sum, s) => sum + Math.max(0, roundLoanAmount(s.totalInstallmentAmount) - roundLoanAmount(s.totalPaidAmount)),
        0
      );
      const balAfterPreEff = Math.max(0, roundLoanAmount(curBalance - beforeSum));
      const fromEff = unpaidSchedules.filter((s) => s.dueMonth >= effMonth);

      if (beforeEff.length === 0) {
        await reconcileLoanSchedulesByLoanId(db, loan.id, { respectRemainingCount: true });
      } else if (fromEff.length > 0) {
        const effTargetFromHere = Math.max(1, newRemaining - beforeEff.length);
        const effPlan = reconcileExistingLoanSchedules({
          outstandingBalance: balAfterPreEff,
          installmentAmount: newInst,
          remainingInstallments: effTargetFromHere,
          loanStatus: loan.loanStatus,
          schedules: fromEff,
          startMonth: effMonth,
        });
        if (effPlan.deleteIds.length > 0) {
          await db.delete(loanRepaymentSchedules).where(inArray(loanRepaymentSchedules.id, effPlan.deleteIds));
        }
        for (const upd of effPlan.updates) {
          await db
            .update(loanRepaymentSchedules)
            .set({
              principalAmount: upd.principalAmount,
              totalInstallmentAmount: upd.totalInstallmentAmount,
              installmentAmount: upd.installmentAmount,
              outstandingAmount: upd.outstandingAmount,
              ...(upd.status ? { status: upd.status } : {}),
              updatedAt: new Date(),
            })
            .where(eq(loanRepaymentSchedules.id, upd.id));
        }
        if (effPlan.inserts.length > 0) {
          await db.insert(loanRepaymentSchedules).values(
            effPlan.inserts.map((r) => ({
              companyId: loan.companyId,
              loanId: loan.id,
              installmentNumber: r.installmentNumber,
              dueDate: r.dueDate,
              dueMonth: r.dueMonth,
              principalAmount: r.principalAmount.toFixed(2),
              interestAmount: '0.00',
              chargesAmount: '0.00',
              totalInstallmentAmount: r.totalInstallmentAmount.toFixed(2),
              installmentAmount: r.totalInstallmentAmount.toFixed(2),
              paidAmount: '0.00',
              paidPrincipal: '0.00',
              paidInterest: '0.00',
              paidCharges: '0.00',
              totalPaidAmount: '0.00',
              outstandingAmount: r.outstandingAmount.toFixed(2),
              status: 'SCHEDULED',
            }))
          );
        }
        await db
          .update(employeeLoans)
          .set({
            remainingInstallments: beforeEff.length + effPlan.effectiveRemainingInstallments,
            updatedAt: new Date(),
          })
          .where(eq(employeeLoans.id, loan.id));
      }

      // 3. Write audit in loanAdjustments
      const adjNumber = await generateUniqueSequence('ADJ-REV', loanAdjustments, loanAdjustments.adjustmentNumber);

      await db.insert(loanAdjustments).values({
        id: randomUUID(),
        companyId: loan.companyId,
        adjustmentNumber: adjNumber,
        loanId: loan.id,
        adjustmentType: 'RESCHEDULE',
        amount: String(Math.abs(newInst - curInst)),
        previousBalance: String(curBalance),
        newBalance: String(curBalance),
        reason: `Installment revised from Rs.${curInst} to Rs.${newInst}/month (${newRemaining} mos, final Rs.${finalMonthAmount}). Ref: ${reqRecord.requestNumber}. ${reqRecord.reason}`,
        requestedBy: reqRecord.requestedBy,
        approvedBy: req.dbUser?.id || null,
        approvedAt: new Date(),
        status: 'APPLIED',
        createdAt: new Date(),
      });
    } else if (reqRecord.requestType === 'TEMPORARY_SUSPENSION') {
      // User decision: Extend tenure by the suspended months
      const suspMonths = reqRecord.suspensionMonths || 1;
      const startMonth = reqRecord.suspensionStartMonth || new Date().toISOString().slice(0, 7);

      // Shift due dates of all unpaid schedules from startMonth forward by suspMonths
      const unpaidSchedules = await db
        .select()
        .from(loanRepaymentSchedules)
        .where(
          and(
            eq(loanRepaymentSchedules.loanId, loan.id),
            inArray(loanRepaymentSchedules.status, ['SCHEDULED', 'DUE'])
          )
        )
        .orderBy(asc(loanRepaymentSchedules.installmentNumber));

      for (const sch of unpaidSchedules) {
        if (sch.dueMonth >= startMonth) {
          const shiftedMonth = shiftYearMonth(sch.dueMonth, suspMonths);
          const shiftedDueDate = shiftDateStr(sch.dueDate, suspMonths);

          await db
            .update(loanRepaymentSchedules)
            .set({
              dueMonth: shiftedMonth,
              dueDate: shiftedDueDate,
              updatedAt: new Date(),
            })
            .where(eq(loanRepaymentSchedules.id, sch.id));
        }
      }

      // Update loan next due date if affected
      if (unpaidSchedules[0] && unpaidSchedules[0].dueMonth >= startMonth) {
        const nextDate = shiftDateStr(unpaidSchedules[0].dueDate, suspMonths);
        await db
          .update(employeeLoans)
          .set({
            nextInstallmentDueDate: nextDate,
            updatedAt: new Date(),
          })
          .where(eq(employeeLoans.id, loan.id));
      }

      // Record audit adjustment
      const adjNumber = await generateUniqueSequence('ADJ-SUSP', loanAdjustments, loanAdjustments.adjustmentNumber);

      await db.insert(loanAdjustments).values({
        id: randomUUID(),
        companyId: loan.companyId,
        adjustmentNumber: adjNumber,
        loanId: loan.id,
        adjustmentType: 'RESCHEDULE',
        amount: '0.00',
        previousBalance: String(curBalance),
        newBalance: String(curBalance),
        reason: `Deduction suspended for ${suspMonths} months (${reqRecord.suspensionStartMonth} to ${reqRecord.suspensionEndMonth}). Tenure extended. Ref: ${reqRecord.requestNumber}. ${reqRecord.reason}`,
        requestedBy: reqRecord.requestedBy,
        approvedBy: req.dbUser?.id || null,
        approvedAt: new Date(),
        status: 'APPLIED',
        createdAt: new Date(),
      });
    } else if (reqRecord.requestType === 'ADDITIONAL_PAYMENT') {
      // User decision: Maintain monthly installment and reduce remaining tenure without over-recovering final month
      const payAmt = parseFloat(String(reqRecord.paymentAmount || '0'));
      const newBal = Math.max(0, roundLoanAmount(curBalance - payAmt));
      const newRemaining = newBal <= 0 ? 0 : Math.max(1, Math.ceil(newBal / (curInst || 1)));

      // 1. Update loan master
      await db
        .update(employeeLoans)
        .set({
          outstandingBalance: newBal.toFixed(2),
          remainingPrincipal: newBal.toFixed(2),
          totalRecovered: (parseFloat(String(loan.totalRecovered || '0')) + payAmt).toFixed(2),
          remainingInstallments: newRemaining,
          loanStatus: newBal <= 0 ? 'SETTLED' : loan.loanStatus,
          settlementStatus: newBal <= 0 ? 'SETTLED' : loan.settlementStatus,
          updatedAt: new Date(),
        })
        .where(eq(employeeLoans.id, loan.id));

      // 2. Fully reconcile unpaid schedules (deletes extra rows, caps last installment to exact remaining balance, and updates running balances)
      await reconcileLoanSchedulesByLoanId(db, loan.id, { respectRemainingCount: false });

      // 3. Post to loan recoveries ledger
      const recNumber = await generateUniqueSequence('REC-PREPAY', loanRecoveries, loanRecoveries.recoveryNumber);

      await db.insert(loanRecoveries).values({
        id: randomUUID(),
        companyId: loan.companyId,
        recoveryNumber: recNumber,
        employeeId: loan.employeeId,
        loanId: loan.id,
        recoveryType: reqRecord.paymentMethod === 'CASH' ? 'MANUAL_CASH' : 'BANK_TRANSFER',
        recoveryDate: today,
        principalRecovered: String(payAmt),
        interestRecovered: '0.00',
        chargesRecovered: '0.00',
        totalRecoveredAmount: String(payAmt),
        paymentReference: reqRecord.paymentReference || reqRecord.requestNumber,
        remarks: `Partial Prepayment Ref: ${reqRecord.requestNumber}. Remaining Tenure reduced to ${newRemaining} months.`,
        status: 'POSTED',
        processedBy: req.dbUser?.id || null,
        createdAt: new Date(),
      });

      // 4. Audit entry
      const adjNumber = await generateUniqueSequence('ADJ-PAY', loanAdjustments, loanAdjustments.adjustmentNumber);

      await db.insert(loanAdjustments).values({
        id: randomUUID(),
        companyId: loan.companyId,
        adjustmentNumber: adjNumber,
        loanId: loan.id,
        adjustmentType: 'PRINCIPAL_WAIVER',
        amount: String(payAmt),
        previousBalance: String(curBalance),
        newBalance: String(newBal),
        reason: `Partial payment of Rs.${payAmt} via ${reqRecord.paymentMethod}. Ref: ${reqRecord.requestNumber}`,
        requestedBy: reqRecord.requestedBy,
        approvedBy: req.dbUser?.id || null,
        approvedAt: new Date(),
        status: 'APPLIED',
        createdAt: new Date(),
      });
    } else if (reqRecord.requestType === 'FULL_SETTLEMENT') {
      const payAmt = curBalance;

      // 1. Update loan master to SETTLED
      await db
        .update(employeeLoans)
        .set({
          outstandingBalance: '0.00',
          loanStatus: 'SETTLED',
          settlementStatus: 'SETTLED',
          settlementDate: today,
          settlementAmount: String(payAmt),
          remainingInstallments: 0,
          totalRecovered: (parseFloat(String(loan.totalRecovered || '0')) + payAmt).toFixed(2),
          updatedAt: new Date(),
        })
        .where(eq(employeeLoans.id, loan.id));

      // 2. Mark remaining unpaid schedules as PAID
      await db
        .update(loanRepaymentSchedules)
        .set({
          status: 'PAID',
          totalPaidAmount: loanRepaymentSchedules.totalInstallmentAmount,
          outstandingAmount: '0.00',
          paymentDate: today,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(loanRepaymentSchedules.loanId, loan.id),
            inArray(loanRepaymentSchedules.status, ['SCHEDULED', 'DUE'])
          )
        );

      // 3. Post to loan recoveries ledger
      const recNumber = await generateUniqueSequence('REC-SETTLE', loanRecoveries, loanRecoveries.recoveryNumber);

      await db.insert(loanRecoveries).values({
        id: randomUUID(),
        companyId: loan.companyId,
        recoveryNumber: recNumber,
        employeeId: loan.employeeId,
        loanId: loan.id,
        recoveryType: reqRecord.paymentMethod === 'CASH' ? 'MANUAL_CASH' : 'BANK_TRANSFER',
        recoveryDate: today,
        principalRecovered: String(payAmt),
        interestRecovered: '0.00',
        chargesRecovered: '0.00',
        totalRecoveredAmount: String(payAmt),
        paymentReference: reqRecord.paymentReference || reqRecord.requestNumber,
        remarks: `Full Early Loan Settlement Ref: ${reqRecord.requestNumber}. Account closed.`,
        status: 'POSTED',
        processedBy: req.dbUser?.id || null,
        createdAt: new Date(),
      });

      // 4. Record in loanSettlements
      const setlNumber = await generateUniqueSequence('SETL', loanSettlements, loanSettlements.settlementNumber);

      await db.insert(loanSettlements).values({
        id: randomUUID(),
        companyId: loan.companyId,
        settlementNumber: setlNumber,
        loanId: loan.id,
        employeeId: loan.employeeId,
        settlementType: 'EARLY_SETTLEMENT',
        settlementDate: today,
        unpaidPrincipal: String(payAmt),
        unpaidInterest: '0.00',
        unpaidCharges: '0.00',
        waiverDiscountAmount: '0.00',
        netSettlementAmount: String(payAmt),
        amountPaid: String(payAmt),
        paymentMethod: reqRecord.paymentMethod || 'BANK_TRANSFER',
        paymentReference: reqRecord.paymentReference || null,
        status: 'SETTLED',
        approvedBy: req.dbUser?.id || null,
        remarks: `Approved full early settlement under request ${reqRecord.requestNumber}`,
        createdAt: new Date(),
      });
    }

    // Finally, update the adjustment request status to APPROVED
    const [approvedRequest] = await db
      .update(loanAdjustmentRequests)
      .set({
        status: 'APPROVED',
        approvalAction: 'APPROVED',
        approvedBy: req.dbUser?.id || null,
        approvedAt: new Date(),
        appliedAt: new Date(),
        approverRemarks: remarks || 'Approved by HR/Finance Department',
        updatedAt: new Date(),
      })
      .where(eq(loanAdjustmentRequests.id, id))
      .returning();

    // Audit log
    await logAudit({
      userId: req.dbUser?.id,
      module: 'LOANS',
      action: 'UPDATE',
      tableName: 'loan_adjustment_requests',
      recordId: id,
      newState: { requestNumber: reqRecord.requestNumber, action: 'APPROVE' },
    });

    res.json({ message: 'Request approved and applied successfully', request: approvedRequest });
  } catch (error: any) {
    console.error('Error acting on loan adjustment request:', error);
    res.status(500).json({ error: error.message });
  }
});

// GET /adjustment-requests/:id/receipt
loanRouter.get('/adjustment-requests/:id/receipt', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;

    const [record] = await db
      .select({
        id: loanAdjustmentRequests.id,
        requestNumber: loanAdjustmentRequests.requestNumber,
        requestType: loanAdjustmentRequests.requestType,
        status: loanAdjustmentRequests.status,
        reason: loanAdjustmentRequests.reason,
        effectiveMonth: loanAdjustmentRequests.effectiveMonth,
        effectiveDate: loanAdjustmentRequests.effectiveDate,
        currentInstallment: loanAdjustmentRequests.currentInstallment,
        proposedInstallment: loanAdjustmentRequests.proposedInstallment,
        currentTenureMonths: loanAdjustmentRequests.currentTenureMonths,
        revisedTenureMonths: loanAdjustmentRequests.revisedTenureMonths,
        suspensionStartMonth: loanAdjustmentRequests.suspensionStartMonth,
        suspensionEndMonth: loanAdjustmentRequests.suspensionEndMonth,
        suspensionMonths: loanAdjustmentRequests.suspensionMonths,
        paymentAmount: loanAdjustmentRequests.paymentAmount,
        paymentMethod: loanAdjustmentRequests.paymentMethod,
        paymentReference: loanAdjustmentRequests.paymentReference,
        currentOutstandingBalance: loanAdjustmentRequests.currentOutstandingBalance,
        newOutstandingBalance: loanAdjustmentRequests.newOutstandingBalance,
        approvedAt: loanAdjustmentRequests.approvedAt,
        approverRemarks: loanAdjustmentRequests.approverRemarks,
        createdAt: loanAdjustmentRequests.createdAt,
        // Joined details
        companyName: companies.companyName,
        companyCode: companies.companyCode,
        employeeName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        employeeCode: employees.employeeId,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
        loanNumber: employeeLoans.loanNumber,
        loanApprovedAmount: employeeLoans.approvedAmount,
        approverName: sql<string>`concat(${users.firstName}, ' ', coalesce(${users.lastName}, ''))`,
      })
      .from(loanAdjustmentRequests)
      .innerJoin(employeeLoans, eq(loanAdjustmentRequests.loanId, employeeLoans.id))
      .innerJoin(employees, eq(loanAdjustmentRequests.employeeId, employees.id))
      .innerJoin(companies, eq(loanAdjustmentRequests.companyId, companies.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(users, eq(loanAdjustmentRequests.approvedBy, users.id))
      .where(eq(loanAdjustmentRequests.id, id));

    if (!record) return res.status(404).json({ error: 'Receipt not found' });

    res.json(record);
  } catch (error: any) {
    console.error('Error fetching adjustment receipt:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 14B. FISCAL YEARS & ACTIVE RUNNING LOANS
// ==========================================
loanRouter.get('/fiscal-years', async (req: AuthRequest, res) => {
  try {
    const rawCompanyId = req.query.companyId as string;
    const companyId = cleanUuid(rawCompanyId);
    if (!companyId) return res.status(400).json({ error: 'Valid Company ID is required' });

    let list = await db
      .select({
        id: fiscalYears.id,
        fiscalYearCode: fiscalYears.fiscalYearCode,
        fiscalYearName: fiscalYears.fiscalYearName,
        startDate: fiscalYears.startDate,
        endDate: fiscalYears.endDate,
        status: fiscalYears.status,
        isCurrent: fiscalYears.isCurrent,
      })
      .from(fiscalYears)
      .where(eq(fiscalYears.companyId, companyId))
      .orderBy(desc(fiscalYears.startDate));

    // If company doesn't have any fiscal years yet, auto-provision standard Pakistan FY-2026-27 and FY-2025-26
    if (list.length === 0) {
      try {
        await db.insert(fiscalYears).values([
          {
            companyId,
            fiscalYearCode: 'FY-2025-26',
            fiscalYearName: 'FY 2025–2026',
            startDate: '2025-07-01',
            endDate: '2026-06-30',
            numberOfPeriods: 12,
            status: 'CLOSED',
            isCurrent: false,
            remarks: 'Pre-Go-Live Prior Financial Year',
          },
          {
            companyId,
            fiscalYearCode: 'FY-2026-27',
            fiscalYearName: 'FY 2026–2027',
            startDate: '2026-07-01',
            endDate: '2027-06-30',
            numberOfPeriods: 12,
            status: 'OPEN',
            isCurrent: true,
            remarks: 'Pakistan Standard Financial Year (July 2026 to June 2027)',
          },
        ]);

        list = await db
          .select({
            id: fiscalYears.id,
            fiscalYearCode: fiscalYears.fiscalYearCode,
            fiscalYearName: fiscalYears.fiscalYearName,
            startDate: fiscalYears.startDate,
            endDate: fiscalYears.endDate,
            status: fiscalYears.status,
            isCurrent: fiscalYears.isCurrent,
          })
          .from(fiscalYears)
          .where(eq(fiscalYears.companyId, companyId))
          .orderBy(desc(fiscalYears.startDate));
      } catch (seedErr) {
        console.warn('Notice auto-provisioning fiscal years:', seedErr);
      }
    }

    res.json(list);
  } catch (error: any) {
    console.error('Error fetching loan fiscal years:', error);
    res.status(500).json({ error: error.message });
  }
});

loanRouter.get('/active-running', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    if (!companyId) return res.status(400).json({ error: 'Company ID is required' });

    // Self-healing: Ensure running loans have active repayment schedules
    await syncMissingLoanSchedules(companyId);

    const list = await db
      .select({
        id: employeeLoans.id,
        loanNumber: employeeLoans.loanNumber,
        employeeId: employeeLoans.employeeId,
        employeeName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        employeeCode: employees.employeeId,
        departmentName: departments.departmentName,
        loanTypeId: employeeLoans.loanTypeId,
        loanTypeName: loanTypes.typeName,
        approvedAmount: employeeLoans.approvedAmount,
        disbursedAmount: employeeLoans.disbursedAmount,
        totalRecovered: employeeLoans.totalRecovered,
        outstandingBalance: employeeLoans.outstandingBalance,
        installmentAmount: employeeLoans.installmentAmount,
        remainingInstallments: employeeLoans.remainingInstallments,
        disbursementDate: employeeLoans.disbursementDate,
        disbursementReference: employeeLoans.disbursementReference,
        loanStatus: employeeLoans.loanStatus,
        isHistorical: employeeLoans.isHistorical,
        historicalRecoveriesBeforeGoLive: employeeLoans.historicalRecoveriesBeforeGoLive,
        initialOpeningBalance: employeeLoans.initialOpeningBalance,
      })
      .from(employeeLoans)
      .innerJoin(employees, eq(employeeLoans.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .innerJoin(loanTypes, eq(employeeLoans.loanTypeId, loanTypes.id))
      .where(
        and(
          eq(employeeLoans.companyId, companyId),
          inArray(employeeLoans.loanStatus, ['ACTIVE', 'DISBURSEMENT_PENDING', 'APPROVED'])
        )
      )
      .orderBy(desc(employeeLoans.createdAt));

    res.json(list);
  } catch (error: any) {
    console.error('Error fetching active running loans:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 14C. LOAN OPENING BALANCES & CARRY-FORWARD API
// ==========================================
loanRouter.get('/opening-balances', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const fiscalYearId = req.query.fiscalYearId as string | undefined;
    const employeeId = req.query.employeeId as string | undefined;
    const status = req.query.status as string | undefined;

    if (!companyId) return res.status(400).json({ error: 'Company ID is required' });

    await syncMissingLoanSchedules(companyId);

    const conditions = [eq(loanFiscalYearOpeningBalances.companyId, companyId)];
    if (fiscalYearId) conditions.push(eq(loanFiscalYearOpeningBalances.fiscalYearId, fiscalYearId));
    if (employeeId) conditions.push(eq(loanFiscalYearOpeningBalances.employeeId, employeeId));
    if (status) conditions.push(eq(loanFiscalYearOpeningBalances.status, status));

    const list = await db
      .select({
        id: loanFiscalYearOpeningBalances.id,
        companyId: loanFiscalYearOpeningBalances.companyId,
        loanId: loanFiscalYearOpeningBalances.loanId,
        employeeId: loanFiscalYearOpeningBalances.employeeId,
        employeeName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        employeeCode: employees.employeeId,
        departmentName: departments.departmentName,
        loanNumber: employeeLoans.loanNumber,
        loanStatus: employeeLoans.loanStatus,
        loanTypeName: loanTypes.typeName,
        fiscalYearId: loanFiscalYearOpeningBalances.fiscalYearId,
        fiscalYearCode: fiscalYears.fiscalYearCode,
        fiscalYearName: fiscalYears.fiscalYearName,
        previousFiscalYearId: loanFiscalYearOpeningBalances.previousFiscalYearId,
        originalLoanAmount: loanFiscalYearOpeningBalances.originalLoanAmount,
        originalLoanDate: loanFiscalYearOpeningBalances.originalLoanDate,
        originalDisbursementReference: loanFiscalYearOpeningBalances.originalDisbursementReference,
        totalRecoveredPrior: loanFiscalYearOpeningBalances.totalRecoveredPrior,
        openingOutstandingBalance: loanFiscalYearOpeningBalances.openingOutstandingBalance,
        openingBalanceDate: loanFiscalYearOpeningBalances.openingBalanceDate,
        monthlyInstallment: loanFiscalYearOpeningBalances.monthlyInstallment,
        remainingInstallments: loanFiscalYearOpeningBalances.remainingInstallments,
        currentFyRecovered: loanFiscalYearOpeningBalances.currentFyRecovered,
        closingOutstandingBalance: loanFiscalYearOpeningBalances.closingOutstandingBalance,
        entryType: loanFiscalYearOpeningBalances.entryType,
        carryForwardStatus: loanFiscalYearOpeningBalances.carryForwardStatus,
        status: loanFiscalYearOpeningBalances.status,
        isVerified: loanFiscalYearOpeningBalances.isVerified,
        discrepancyNote: loanFiscalYearOpeningBalances.discrepancyNote,
        remarks: loanFiscalYearOpeningBalances.remarks,
        supportingDocumentUrl: loanFiscalYearOpeningBalances.supportingDocumentUrl,
        enteredBy: loanFiscalYearOpeningBalances.enteredBy,
        enteredAt: loanFiscalYearOpeningBalances.enteredAt,
        approvedBy: loanFiscalYearOpeningBalances.approvedBy,
        approvedAt: loanFiscalYearOpeningBalances.approvedAt,
        createdAt: loanFiscalYearOpeningBalances.createdAt,
        updatedAt: loanFiscalYearOpeningBalances.updatedAt,
      })
      .from(loanFiscalYearOpeningBalances)
      .innerJoin(employeeLoans, eq(loanFiscalYearOpeningBalances.loanId, employeeLoans.id))
      .innerJoin(employees, eq(loanFiscalYearOpeningBalances.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .innerJoin(loanTypes, eq(employeeLoans.loanTypeId, loanTypes.id))
      .innerJoin(fiscalYears, eq(loanFiscalYearOpeningBalances.fiscalYearId, fiscalYears.id))
      .where(and(...conditions))
      .orderBy(desc(loanFiscalYearOpeningBalances.openingBalanceDate));

    res.json(list);
  } catch (error: any) {
    console.error('Error fetching loan opening balances:', error);
    res.status(500).json({ error: error.message });
  }
});

loanRouter.post('/opening-balances', async (req: AuthRequest, res) => {
  try {
    const {
      originalLoanAmount,
      originalLoanDate,
      originalDisbursementReference,
      totalRecoveredPrior,
      openingOutstandingBalance,
      openingBalanceDate,
      monthlyInstallment,
      remainingInstallments,
      lastInstallmentAmount,
      remarks,
      supportingDocumentUrl,
      isVerified,
      discrepancyNote,
    } = req.body;

    const companyId = cleanUuid(req.body.companyId);
    const employeeId = cleanUuid(req.body.employeeId);
    let fiscalYearId = cleanUuid(req.body.fiscalYearId);
    const previousFiscalYearId = cleanUuid(req.body.previousFiscalYearId);
    let loanTypeId = cleanUuid(req.body.loanTypeId);
    const existingLoanId = cleanUuid(req.body.existingLoanId);

    if (!companyId) {
      return res.status(400).json({ error: 'Valid Company ID is required' });
    }
    if (!employeeId) {
      return res.status(400).json({ error: 'Valid Employee ID is required' });
    }

    // Verify employee belongs to company
    const [emp] = await db
      .select({ id: employees.id, firstName: employees.firstName })
      .from(employees)
      .where(and(eq(employees.id, employeeId), eq(employees.companyId, companyId)))
      .limit(1);

    if (!emp) {
      return res.status(400).json({ error: 'Selected employee does not exist in this company.' });
    }

    // Resolve or auto-ensure target Fiscal Year for this company
    let fyRecord = null;
    if (fiscalYearId) {
      [fyRecord] = await db
        .select()
        .from(fiscalYears)
        .where(and(eq(fiscalYears.id, fiscalYearId), eq(fiscalYears.companyId, companyId)))
        .limit(1);
    }
    if (!fyRecord) {
      // Find current active fiscal year for company
      [fyRecord] = await db
        .select()
        .from(fiscalYears)
        .where(and(eq(fiscalYears.companyId, companyId), eq(fiscalYears.isCurrent, true)))
        .limit(1);

      if (!fyRecord) {
        // Auto-provision standard fiscal year for company
        const [newFY] = await db
          .insert(fiscalYears)
          .values({
            companyId,
            fiscalYearCode: 'FY-2026-27',
            fiscalYearName: 'FY 2026–2027',
            startDate: '2026-07-01',
            endDate: '2027-06-30',
            numberOfPeriods: 12,
            status: 'OPEN',
            isCurrent: true,
            remarks: 'Pakistan Standard Financial Year (July 2026 to June 2027)',
          })
          .returning();
        fyRecord = newFY;
      }
      fiscalYearId = fyRecord.id;
    }

    const origAmt = parseFloat(String(originalLoanAmount || '0'));
    const prevRec = parseFloat(String(totalRecoveredPrior || '0'));
    const openBal = parseFloat(String(openingOutstandingBalance || '0'));
    let monthlyInst = parseFloat(String(monthlyInstallment || '0'));
    let remInst = parseInt(String(remainingInstallments || '0'), 10);

    if (origAmt <= 0) {
      return res.status(400).json({ error: 'Original loan amount must be greater than zero' });
    }
    if (prevRec < 0) {
      return res.status(400).json({ error: 'Previous recovery amount cannot be negative' });
    }
    if (openBal < 0) {
      return res.status(400).json({ error: 'Opening outstanding balance cannot be negative' });
    }
    if (
      openBal > 0.005 &&
      remInst > 0 &&
      lastInstallmentAmount !== undefined &&
      lastInstallmentAmount !== null &&
      String(lastInstallmentAmount).trim() !== ''
    ) {
      const check = validateInstallmentScheduleInputs({
        balance: openBal,
        monthlyInstallment: monthlyInst,
        remainingMonths: remInst,
        lastInstallment: lastInstallmentAmount,
      });
      if (!check.ok) {
        return res.status(400).json({ error: check.error });
      }
      monthlyInst = check.effectiveMonthly;
      remInst = check.effectiveMonths;
    }

    // Mathematical Validation per Requirement 4:
    // Opening Outstanding Balance = Original Loan Amount − Total Recoveries Before Opening
    const expectedOpening = Math.round((origAmt - prevRec) * 100) / 100;
    const actualOpening = Math.round(openBal * 100) / 100;
    const isMathConsistent = Math.abs(expectedOpening - actualOpening) <= 0.01;

    if (!isMathConsistent && (!isVerified || !discrepancyNote)) {
      return res.status(400).json({
        error: `Mathematical inconsistency: Original Loan (${origAmt.toLocaleString()}) − Total Recoveries (${prevRec.toLocaleString()}) = ${expectedOpening.toLocaleString()}, but entered Opening Outstanding is ${actualOpening.toLocaleString()}. Please correct the numbers or explicitly confirm authorization with a discrepancy justification note.`,
        code: 'MATHEMATICAL_MISMATCH',
        expectedOpening,
      });
    }

    // For historical loans, ensure valid loanTypeId
    if (!existingLoanId) {
      let validLt = null;
      if (loanTypeId) {
        [validLt] = await db
          .select()
          .from(loanTypes)
          .where(and(eq(loanTypes.id, loanTypeId), or(eq(loanTypes.companyId, companyId), isNull(loanTypes.companyId))))
          .limit(1);
      }
      if (!validLt) {
        [validLt] = await db
          .select()
          .from(loanTypes)
          .where(or(eq(loanTypes.companyId, companyId), isNull(loanTypes.companyId)))
          .limit(1);
      }
      if (!validLt) {
        const [createdLt] = await db
          .insert(loanTypes)
          .values({
            companyId: companyId!,
            typeCode: 'PERS-LOAN',
            typeName: 'Personal Need Loan',
            description: 'Personal Need Loan',
            maxTenureMonths: 36,
            requiresGuarantor: false,
            status: 'ACTIVE',
          })
          .returning();
        validLt = createdLt;
      }
      loanTypeId = validLt.id;
    }

    // Check if opening position already exists for existing loan & fiscal year
    if (existingLoanId) {
      const [existingOpening] = await db
        .select()
        .from(loanFiscalYearOpeningBalances)
        .where(
          and(
            eq(loanFiscalYearOpeningBalances.loanId, existingLoanId),
            eq(loanFiscalYearOpeningBalances.fiscalYearId, fiscalYearId!)
          )
        );
      if (existingOpening) {
        return res.status(400).json({
          error: 'An opening balance record for this loan already exists in the selected fiscal year.',
        });
      }
    }

    // Clean user UUID for foreign key references to users table
    const safeUserId = cleanUuid(req.dbUser?.id);

    // Execute loan creation and opening balance registration atomically in a transaction
    const openingEntry = await db.transaction(async (tx) => {
      let targetLoanId = existingLoanId;
      const balanceAmount = String(openBal || openingOutstandingBalance || '0.00');
      const origAmtStr = String(origAmt || originalLoanAmount || '0.00');
      const prevRecStr = String(prevRec || totalRecoveredPrior || '0.00');
      const monthlyInstStr = String(monthlyInst || monthlyInstallment || '0.00');
      const origDateStr = originalLoanDate ? String(originalLoanDate).slice(0, 10) : null;
      const openDateStr = openingBalanceDate ? String(openingBalanceDate).slice(0, 10) : new Date().toISOString().slice(0, 10);

      if (!targetLoanId) {
        const loanNumber = await generateUniqueSequence('LON-HIST', employeeLoans, employeeLoans.loanNumber);
        const defaultDedMonth = openingBalanceDate?.slice(0, 7) || new Date().toISOString().slice(0, 7);

        const [newLoan] = await tx
          .insert(employeeLoans)
          .values({
            companyId,
            loanNumber,
            employeeId,
            loanTypeId: loanTypeId!,
            approvedAmount: String(origAmt),
            disbursedAmount: String(origAmt),
            totalPrincipal: String(origAmt),
            totalPayable: String(origAmt),
            totalRecovered: String(prevRec),
            historicalRecoveriesBeforeGoLive: String(prevRec),
            initialOpeningBalance: String(openBal),
            openingFiscalYearId: fiscalYearId,
            remainingPrincipal: String(openBal),
            outstandingBalance: String(openBal),
            deductionStartMonth: defaultDedMonth,
            principalAmount: String(origAmt),
            balanceAmount: String(openBal),
            interestAmount: '0.00',
            totalPaid: String(prevRec),
            tenureMonths: remInst || 12,
            installmentAmount: String(monthlyInst),
            totalInstallments: remInst || 12,
            paidInstallments: 0,
            remainingInstallments: remInst,
            disbursementDate: originalLoanDate || new Date().toISOString().slice(0, 10),
            disbursementReference: originalDisbursementReference || 'Historical Opening Registration',
            loanStatus: openBal === 0 ? 'SETTLED' : 'ACTIVE',
            isHistorical: true,
            approvedBy: safeUserId,
            approvedAt: new Date(),
          })
          .returning();

        targetLoanId = newLoan.id;

        // Immediately generate active repayment schedule and disbursement voucher
        await generateRepaymentScheduleForLoan(tx, {
          id: newLoan.id,
          companyId,
          loanNumber: newLoan.loanNumber,
          outstandingBalance: openBal,
          totalPrincipal: origAmt,
          disbursedAmount: origAmt,
          approvedAmount: origAmt,
          installmentAmount: monthlyInst,
          remainingInstallments: remInst,
          deductionStartMonth: defaultDedMonth,
          openingBalanceDate: openDateStr,
          disbursementDate: origDateStr || openDateStr,
          isHistorical: true,
        });
      } else {
        await tx
          .update(employeeLoans)
          .set({
            outstandingBalance: String(openBal),
            remainingPrincipal: String(openBal),
            openingFiscalYearId: fiscalYearId,
            remainingInstallments: remInst,
            installmentAmount: monthlyInst > 0 ? String(monthlyInst) : undefined,
            loanStatus: openBal === 0 ? 'SETTLED' : 'ACTIVE',
            updatedAt: new Date(),
          })
          .where(eq(employeeLoans.id, targetLoanId));

        // Reconcile existing schedules or generate missing ones cleanly
        await reconcileLoanSchedulesByLoanId(tx, targetLoanId);
      }

      const [updatedLoanState] = await tx
        .select({ remainingInstallments: employeeLoans.remainingInstallments })
        .from(employeeLoans)
        .where(eq(employeeLoans.id, targetLoanId));
      const effectiveRemInst = updatedLoanState?.remainingInstallments ?? remInst;

      const [entry] = await tx
        .insert(loanFiscalYearOpeningBalances)
        .values({
          companyId,
          loanId: targetLoanId,
          employeeId,
          fiscalYearId: fiscalYearId!,
          previousFiscalYearId: previousFiscalYearId || null,
          originalLoanAmount: origAmtStr,
          originalLoanDate: origDateStr,
          originalDisbursementReference: originalDisbursementReference || null,
          totalRecoveredPrior: prevRecStr,
          openingOutstandingBalance: balanceAmount,
          openingBalance: balanceAmount,
          openingPrincipal: balanceAmount,
          openingInterest: '0.00',
          openingBalanceDate: openDateStr,
          monthlyInstallment: monthlyInstStr,
          remainingInstallments: effectiveRemInst,
          currentFyRecovered: '0.00',
          closingOutstandingBalance: balanceAmount,
          entryType: existingLoanId ? 'GO_LIVE_MIGRATION' : 'HISTORICAL_REGISTRATION',
          carryForwardStatus: 'ACTIVE',
          status: 'APPROVED',
          isVerified: Boolean(isVerified),
          discrepancyNote: discrepancyNote || null,
          remarks: remarks || null,
          supportingDocumentUrl: supportingDocumentUrl || null,
          enteredBy: safeUserId || null,
          approvedBy: safeUserId || null,
          approvedAt: new Date(),
        })
        .returning();

      return entry;
    });

    await logAudit({
      userId: safeUserId || undefined,
      action: 'CREATE',
      module: 'Loans & Advances',
      tableName: 'loan_fiscal_year_opening_balances',
      recordId: String((openingEntry as any)?.id || ''),
      newState: openingEntry,
    });

    res.status(201).json(openingEntry);
  } catch (error: any) {
    console.error('Error creating loan opening balance:', error);
    const errorMsg = error.detail || error.message || 'Failed to record loan opening balance';
    res.status(500).json({ error: errorMsg });
  }
});

loanRouter.put('/opening-balances/:id', async (req: AuthRequest, res) => {
  try {
    const id = cleanUuid(req.params.id);
    if (!id) return res.status(400).json({ error: 'Valid opening balance ID is required' });

    const [existing] = await db
      .select()
      .from(loanFiscalYearOpeningBalances)
      .where(eq(loanFiscalYearOpeningBalances.id, id));
    if (!existing) return res.status(404).json({ error: 'Opening balance record not found' });

    const {
      originalLoanAmount,
      originalLoanDate,
      originalDisbursementReference,
      totalRecoveredPrior,
      openingOutstandingBalance,
      openingBalanceDate,
      monthlyInstallment,
      remainingInstallments,
      lastInstallmentAmount,
      remarks,
      isVerified,
      discrepancyNote,
    } = req.body;

    const origAmt = roundLoanAmount(originalLoanAmount ?? existing.originalLoanAmount);
    const prevRec = roundLoanAmount(totalRecoveredPrior ?? existing.totalRecoveredPrior);
    const openBal = roundLoanAmount(openingOutstandingBalance ?? existing.openingOutstandingBalance);
    let monthlyInst = roundLoanAmount(monthlyInstallment ?? existing.monthlyInstallment);
    let reqRemInst = Math.max(0, parseInt(String(remainingInstallments ?? existing.remainingInstallments ?? '0'), 10) || 0);

    if (origAmt <= 0) {
      return res.status(400).json({ error: 'Original loan amount must be greater than zero' });
    }
    if (prevRec < 0 || openBal < 0 || monthlyInst < 0) {
      return res.status(400).json({ error: 'Recoveries, opening balance, and installment amount cannot be negative' });
    }

    const expectedOpening = roundLoanAmount(origAmt - prevRec);
    const isMathConsistent = Math.abs(expectedOpening - openBal) <= 0.01;
    if (!isMathConsistent && (!isVerified || !String(discrepancyNote || '').trim())) {
      return res.status(400).json({
        error: `Mathematical inconsistency: Original Loan (${origAmt.toLocaleString()}) − Total Recoveries (${prevRec.toLocaleString()}) = ${expectedOpening.toLocaleString()}, but entered Opening Outstanding is ${openBal.toLocaleString()}. Please correct the numbers or provide discrepancy justification.`,
        code: 'MATHEMATICAL_MISMATCH',
        expectedOpening,
      });
    }

    const safeUserId = cleanUuid(req.dbUser?.id);
    const curFyRec = roundLoanAmount(existing.currentFyRecovered || 0);
    const newClosingBalance = Math.max(0, roundLoanAmount(openBal - curFyRec));
    const newTotalRecovered = roundLoanAmount(prevRec + curFyRec);
    const openDateStr = openingBalanceDate ? String(openingBalanceDate).slice(0, 10) : existing.openingBalanceDate;
    const origDateStr = originalLoanDate ? String(originalLoanDate).slice(0, 10) : existing.originalLoanDate;

    if (
      newClosingBalance > 0.005 &&
      reqRemInst > 0 &&
      lastInstallmentAmount !== undefined &&
      lastInstallmentAmount !== null &&
      String(lastInstallmentAmount).trim() !== ''
    ) {
      const check = validateInstallmentScheduleInputs({
        balance: newClosingBalance,
        monthlyInstallment: monthlyInst,
        remainingMonths: reqRemInst,
        lastInstallment: lastInstallmentAmount,
      });
      if (!check.ok) {
        return res.status(400).json({ error: check.error });
      }
      monthlyInst = check.effectiveMonthly;
      reqRemInst = check.effectiveMonths;
    }

    const updatedEntry = await db.transaction(async (tx) => {
      await tx
        .update(employeeLoans)
        .set({
          approvedAmount: origAmt.toFixed(2),
          disbursedAmount: origAmt.toFixed(2),
          totalPrincipal: origAmt.toFixed(2),
          totalPayable: origAmt.toFixed(2),
          principalAmount: origAmt.toFixed(2),
          historicalRecoveriesBeforeGoLive: prevRec.toFixed(2),
          totalRecovered: newTotalRecovered.toFixed(2),
          totalPaid: newTotalRecovered.toFixed(2),
          initialOpeningBalance: openBal.toFixed(2),
          outstandingBalance: newClosingBalance.toFixed(2),
          remainingPrincipal: newClosingBalance.toFixed(2),
          balanceAmount: newClosingBalance.toFixed(2),
          installmentAmount: monthlyInst.toFixed(2),
          remainingInstallments: reqRemInst,
          disbursementDate: origDateStr || openDateStr,
          deductionStartMonth: String(openDateStr || '').slice(0, 7) || undefined,
          loanStatus: newClosingBalance <= 0.005 ? 'SETTLED' : 'ACTIVE',
          settlementStatus: newClosingBalance <= 0.005 ? 'SETTLED' : 'PENDING',
          updatedAt: new Date(),
        })
        .where(eq(employeeLoans.id, existing.loanId));

      await reconcileLoanSchedulesByLoanId(tx, existing.loanId);

      const [reconciledLoan] = await tx
        .select({ remainingInstallments: employeeLoans.remainingInstallments })
        .from(employeeLoans)
        .where(eq(employeeLoans.id, existing.loanId));

      const [entry] = await tx
        .update(loanFiscalYearOpeningBalances)
        .set({
          originalLoanAmount: origAmt.toFixed(2),
          originalLoanDate: origDateStr || null,
          originalDisbursementReference: originalDisbursementReference ?? existing.originalDisbursementReference,
          totalRecoveredPrior: prevRec.toFixed(2),
          openingOutstandingBalance: openBal.toFixed(2),
          openingBalance: openBal.toFixed(2),
          openingPrincipal: openBal.toFixed(2),
          openingBalanceDate: openDateStr,
          monthlyInstallment: monthlyInst.toFixed(2),
          remainingInstallments: reconciledLoan?.remainingInstallments ?? reqRemInst,
          closingOutstandingBalance: newClosingBalance.toFixed(2),
          isVerified: Boolean(isVerified),
          discrepancyNote: isMathConsistent ? null : String(discrepancyNote || '').trim(),
          remarks: remarks !== undefined ? String(remarks) : existing.remarks,
          updatedAt: new Date(),
        })
        .where(eq(loanFiscalYearOpeningBalances.id, id))
        .returning();

      return entry;
    });

    await logAudit({
      userId: safeUserId || undefined,
      action: 'UPDATE',
      module: 'Loans & Advances',
      tableName: 'loan_fiscal_year_opening_balances',
      recordId: id,
      previousState: existing,
      newState: updatedEntry,
    });

    res.json(updatedEntry);
  } catch (error: any) {
    console.error('Error updating loan opening balance:', error);
    res.status(500).json({ error: error.message || 'Failed to update loan opening balance' });
  }
});

loanRouter.post('/opening-balances/:id/approve', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const [entry] = await db
      .update(loanFiscalYearOpeningBalances)
      .set({
        status: 'APPROVED',
        carryForwardStatus: 'ACTIVE',
        approvedBy: req.dbUser?.id || null,
        approvedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(loanFiscalYearOpeningBalances.id, id))
      .returning();

    if (!entry) return res.status(404).json({ error: 'Opening balance record not found' });

    res.json(entry);
  } catch (error: any) {
    console.error('Error approving opening balance:', error);
    res.status(500).json({ error: error.message });
  }
});

// Automated Fiscal Year Carry-Forward Endpoint
loanRouter.post('/carry-forward', async (req: AuthRequest, res) => {
  try {
    const { companyId, sourceFiscalYearId, targetFiscalYearId, openingBalanceDate } = req.body;

    if (!companyId || !targetFiscalYearId) {
      return res.status(400).json({ error: 'Company ID and Target Fiscal Year ID are required' });
    }

    const [targetFY] = await db.select().from(fiscalYears).where(eq(fiscalYears.id, targetFiscalYearId));
    if (!targetFY) return res.status(404).json({ error: 'Target Fiscal Year not found' });

    // Fetch all active loans with outstandingBalance > 0
    const activeLoans = await db
      .select()
      .from(employeeLoans)
      .where(
        and(
          eq(employeeLoans.companyId, companyId),
          inArray(employeeLoans.loanStatus, ['ACTIVE', 'DISBURSEMENT_PENDING']),
          sql`CAST(${employeeLoans.outstandingBalance} AS NUMERIC) > 0`
        )
      );

    const carriedRecords: any[] = [];
    let skippedCount = 0;

    for (const loan of activeLoans) {
      // Check if opening balance for this loan in target fiscal year already exists
      const [existing] = await db
        .select()
        .from(loanFiscalYearOpeningBalances)
        .where(
          and(
            eq(loanFiscalYearOpeningBalances.loanId, loan.id),
            eq(loanFiscalYearOpeningBalances.fiscalYearId, targetFiscalYearId)
          )
        );

      if (existing) {
        skippedCount++;
        continue;
      }

      const origAmt = parseFloat(loan.approvedAmount || loan.totalPayable || '0');
      const totalRecToDate = parseFloat(loan.totalRecovered || '0');
      const closingOutstanding = parseFloat(loan.outstandingBalance || '0');
      const monthlyInst = parseFloat(loan.installmentAmount || '0');
      const remInst = loan.remainingInstallments || 0;

      const carriedBalStr = String(closingOutstanding || '0.00');
      const origAmtStr = String(origAmt || '0.00');
      const totalRecStr = String(totalRecToDate || '0.00');
      const monthlyInstStr = String(monthlyInst || '0.00');
      const origDateStr = loan.disbursementDate ? String(loan.disbursementDate).slice(0, 10) : null;
      const openDateStr = openingBalanceDate || targetFY.startDate || new Date().toISOString().slice(0, 10);

      const [carried] = await db
        .insert(loanFiscalYearOpeningBalances)
        .values({
          companyId,
          loanId: loan.id,
          employeeId: loan.employeeId,
          fiscalYearId: targetFiscalYearId,
          previousFiscalYearId: sourceFiscalYearId || null,
          originalLoanAmount: origAmtStr,
          originalLoanDate: origDateStr,
          originalDisbursementReference: loan.disbursementReference || null,
          totalRecoveredPrior: totalRecStr,
          openingOutstandingBalance: carriedBalStr,
          openingBalance: carriedBalStr,
          openingPrincipal: carriedBalStr,
          openingInterest: '0.00',
          openingBalanceDate: openDateStr,
          monthlyInstallment: monthlyInstStr,
          remainingInstallments: remInst,
          currentFyRecovered: '0.00',
          closingOutstandingBalance: carriedBalStr,
          entryType: 'YEAR_END_CARRY_FORWARD',
          carryForwardStatus: 'ACTIVE',
          status: 'APPROVED',
          isVerified: true,
          remarks: `Automated carry-forward into ${targetFY.fiscalYearName || targetFY.fiscalYearCode}. Original loan Rs. ${origAmt.toLocaleString()} maintained.`,
          enteredBy: cleanUuid(req.dbUser?.id) || null,
          approvedBy: cleanUuid(req.dbUser?.id) || null,
          approvedAt: new Date(),
        })
        .returning();

      carriedRecords.push(carried);
    }

    res.json({
      success: true,
      targetFiscalYearCode: targetFY.fiscalYearCode,
      totalActiveLoans: activeLoans.length,
      carriedForwardCount: carriedRecords.length,
      skippedCount,
      totalOpeningBalanceCarried: carriedRecords.reduce(
        (sum, r) => sum + parseFloat(String(r.openingOutstandingBalance || '0')),
        0
      ),
      records: carriedRecords,
    });
  } catch (error: any) {
    console.error('Error executing loan carry forward:', error);
    res.status(500).json({ error: error.message });
  }
});

// Comprehensive Lifetime Loan Ledger API
loanRouter.get('/ledger/:loanId', async (req: AuthRequest, res, next) => {
  try {
    const { loanId } = req.params;
    if (!UUID_REGEX.test(loanId)) return next();

    const [loan] = await db
      .select({
        id: employeeLoans.id,
        loanNumber: employeeLoans.loanNumber,
        employeeId: employeeLoans.employeeId,
        employeeName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        employeeCode: employees.employeeId,
        departmentName: departments.departmentName,
        loanTypeName: loanTypes.typeName,
        approvedAmount: employeeLoans.approvedAmount,
        disbursedAmount: employeeLoans.disbursedAmount,
        totalRecovered: employeeLoans.totalRecovered,
        historicalRecoveriesBeforeGoLive: employeeLoans.historicalRecoveriesBeforeGoLive,
        initialOpeningBalance: employeeLoans.initialOpeningBalance,
        outstandingBalance: employeeLoans.outstandingBalance,
        installmentAmount: employeeLoans.installmentAmount,
        totalInstallments: employeeLoans.totalInstallments,
        paidInstallments: employeeLoans.paidInstallments,
        remainingInstallments: employeeLoans.remainingInstallments,
        disbursementDate: employeeLoans.disbursementDate,
        disbursementReference: employeeLoans.disbursementReference,
        loanStatus: employeeLoans.loanStatus,
        isHistorical: employeeLoans.isHistorical,
        createdAt: employeeLoans.createdAt,
      })
      .from(employeeLoans)
      .innerJoin(employees, eq(employeeLoans.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .innerJoin(loanTypes, eq(employeeLoans.loanTypeId, loanTypes.id))
      .where(eq(employeeLoans.id, loanId));

    if (!loan) return res.status(404).json({ error: 'Loan not found' });

    // Fetch opening balance positions across fiscal years
    const openingBalances = await db
      .select({
        id: loanFiscalYearOpeningBalances.id,
        fiscalYearCode: fiscalYears.fiscalYearCode,
        fiscalYearName: fiscalYears.fiscalYearName,
        originalLoanAmount: loanFiscalYearOpeningBalances.originalLoanAmount,
        totalRecoveredPrior: loanFiscalYearOpeningBalances.totalRecoveredPrior,
        openingOutstandingBalance: loanFiscalYearOpeningBalances.openingOutstandingBalance,
        openingBalanceDate: loanFiscalYearOpeningBalances.openingBalanceDate,
        monthlyInstallment: loanFiscalYearOpeningBalances.monthlyInstallment,
        currentFyRecovered: loanFiscalYearOpeningBalances.currentFyRecovered,
        closingOutstandingBalance: loanFiscalYearOpeningBalances.closingOutstandingBalance,
        entryType: loanFiscalYearOpeningBalances.entryType,
        remarks: loanFiscalYearOpeningBalances.remarks,
      })
      .from(loanFiscalYearOpeningBalances)
      .innerJoin(fiscalYears, eq(loanFiscalYearOpeningBalances.fiscalYearId, fiscalYears.id))
      .where(eq(loanFiscalYearOpeningBalances.loanId, loanId))
      .orderBy(asc(loanFiscalYearOpeningBalances.openingBalanceDate));

    // Fetch all recoveries
    const recoveries = await db
      .select({
        id: loanRecoveries.id,
        recoveryNumber: loanRecoveries.recoveryNumber,
        recoveryType: loanRecoveries.recoveryType,
        recoveryDate: loanRecoveries.recoveryDate,
        payrollPeriodCode: loanRecoveries.payrollPeriodCode,
        fiscalYearCode: loanRecoveries.fiscalYearCode,
        principalRecovered: loanRecoveries.principalRecovered,
        totalRecoveredAmount: loanRecoveries.totalRecoveredAmount,
        paymentReference: loanRecoveries.paymentReference,
        remarks: loanRecoveries.remarks,
      })
      .from(loanRecoveries)
      .where(eq(loanRecoveries.loanId, loanId))
      .orderBy(asc(loanRecoveries.recoveryDate));

    // Fetch adjustments
    const adjustments = await db
      .select()
      .from(loanAdjustments)
      .where(eq(loanAdjustments.loanId, loanId))
      .orderBy(asc(loanAdjustments.createdAt));

    // Build Chronological Ledger Entries
    const entries: any[] = [];
    const origAmount = parseFloat(loan.approvedAmount || loan.disbursedAmount || '0');
    let runningBalance = 0;

    // 1. Initial Disbursement / Loan Grant
    runningBalance += origAmount;
    entries.push({
      id: `DISB-${loan.id}`,
      transactionDate: loan.disbursementDate || (loan.createdAt ? new Date(loan.createdAt).toISOString().slice(0, 10) : '2025-01-01'),
      eventType: 'ORIGINAL_DISBURSEMENT',
      eventDescription: loan.isHistorical ? 'Original Historical Loan Disbursement (Pre-HRMS)' : 'Loan Disbursed to Employee',
      referenceNumber: loan.loanNumber,
      debit: origAmount,
      credit: 0,
      runningOutstandingBalance: runningBalance,
      remarks: loan.disbursementReference || 'Authoritative Loan Agreement',
    });

    // 2. Pre-Go-Live Recoveries (if historical)
    const histRecovered = parseFloat(loan.historicalRecoveriesBeforeGoLive || '0');
    if (histRecovered > 0) {
      runningBalance = Math.max(0, runningBalance - histRecovered);
      entries.push({
        id: `HIST-REC-${loan.id}`,
        transactionDate: openingBalances[0]?.openingBalanceDate || '2026-06-30',
        eventType: 'HISTORICAL_RECOVERY',
        eventDescription: 'Total Verified Historical Recoveries Prior to Go-Live',
        referenceNumber: 'PRE-GOLIVE',
        debit: 0,
        credit: histRecovered,
        runningOutstandingBalance: runningBalance,
        remarks: 'Recovered prior to new fiscal year start',
      });
    }

    // 3. Fiscal Year Opening Balance Positions
    openingBalances.forEach((ob) => {
      entries.push({
        id: `OB-${ob.id}`,
        transactionDate: ob.openingBalanceDate,
        eventType: 'FY_OPENING_BALANCE',
        eventDescription: `Opening Position ${ob.fiscalYearCode || ''} (Carried Forward)`,
        fiscalYearCode: ob.fiscalYearCode,
        referenceNumber: ob.entryType,
        debit: 0,
        credit: 0,
        runningOutstandingBalance: runningBalance,
        remarks: `Opening Outstanding: Rs. ${parseFloat(String(ob.openingOutstandingBalance)).toLocaleString()} (Original Rs. ${origAmount.toLocaleString()} preserved)`,
      });
    });

    // 4. Recoveries
    recoveries.forEach((r) => {
      const recAmt = parseFloat(r.totalRecoveredAmount || r.principalRecovered || '0');
      runningBalance = Math.max(0, runningBalance - recAmt);
      entries.push({
        id: r.id,
        transactionDate: r.recoveryDate,
        eventType: r.recoveryType === 'PAYROLL_DEDUCTION' ? 'PAYROLL_RECOVERY' : 'DIRECT_RECOVERY',
        eventDescription: `Recovery Deduction (${r.recoveryType.replace('_', ' ')})`,
        fiscalYearCode: r.fiscalYearCode || undefined,
        payrollPeriodCode: r.payrollPeriodCode || undefined,
        referenceNumber: r.recoveryNumber,
        debit: 0,
        credit: recAmt,
        runningOutstandingBalance: runningBalance,
        remarks: r.remarks || r.paymentReference || 'Payroll deduction posted',
      });
    });

    // 5. Adjustments / Waivers
    adjustments.forEach((adj) => {
      const adjAmt = parseFloat(adj.amount || '0');
      runningBalance = Math.max(0, runningBalance - adjAmt);
      entries.push({
        id: adj.id,
        transactionDate: adj.createdAt ? new Date(adj.createdAt).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
        eventType: 'ADJUSTMENT',
        eventDescription: `Adjustment (${adj.adjustmentType.replace('_', ' ')})`,
        referenceNumber: adj.adjustmentNumber,
        debit: 0,
        credit: adjAmt,
        runningOutstandingBalance: runningBalance,
        remarks: adj.reason,
      });
    });

    // Sort all entries chronologically
    entries.sort((a, b) => new Date(a.transactionDate).getTime() - new Date(b.transactionDate).getTime());

    const latestOpening = openingBalances[openingBalances.length - 1];
    const currentFyRecoveries = recoveries
      .filter((r) => !latestOpening?.fiscalYearCode || r.fiscalYearCode === latestOpening.fiscalYearCode)
      .reduce((sum, r) => sum + parseFloat(r.totalRecoveredAmount || '0'), 0);

    const summary: any = {
      loanId: loan.id,
      loanNumber: loan.loanNumber,
      employeeId: loan.employeeId,
      employeeName: loan.employeeName,
      employeeCode: loan.employeeCode,
      departmentName: loan.departmentName,
      loanTypeName: loan.loanTypeName,
      originalLoanAmount: origAmount,
      originalDisbursementDate: loan.disbursementDate,
      historicalRecoveriesBeforeGoLive: histRecovered,
      fiscalYearOpeningBalance: latestOpening ? parseFloat(String(latestOpening.openingOutstandingBalance)) : (origAmount - histRecovered),
      openingFiscalYearCode: latestOpening?.fiscalYearCode,
      currentFiscalYearRecoveries: currentFyRecoveries,
      totalLifetimeRecovered: parseFloat(loan.totalRecovered || '0'),
      currentOutstandingBalance: parseFloat(loan.outstandingBalance || '0'),
      monthlyInstallment: parseFloat(loan.installmentAmount || '0'),
      remainingInstallments: loan.remainingInstallments || 0,
      loanStatus: loan.loanStatus,
      ledgerEntries: entries,
    };

    res.json(summary);
  } catch (error: any) {
    console.error('Error fetching loan ledger:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 15. EMPLOYEE PROFILE LOANS HISTORY
// ==========================================
loanRouter.get('/history/:employeeId', async (req: AuthRequest, res, next) => {
  try {
    const { employeeId } = req.params;
    if (!UUID_REGEX.test(employeeId)) return next();

    const [emp] = await db
      .select({
        id: employees.id,
        employeeId: employees.employeeId,
        firstName: employees.firstName,
        middleName: employees.middleName,
        lastName: employees.lastName,
        fullName: employees.fullName,
        joiningDate: employees.joiningDate,
        departmentId: employees.departmentId,
        designationId: employees.designationId,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
      })
      .from(employees)
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .where(eq(employees.id, employeeId))
      .limit(1);

    const loansList = await db
      .select({
        id: employeeLoans.id,
        loanNumber: employeeLoans.loanNumber,
        loanTypeName: loanTypes.typeName,
        approvedAmount: employeeLoans.approvedAmount,
        disbursedAmount: employeeLoans.disbursedAmount,
        totalRecovered: employeeLoans.totalRecovered,
        historicalRecoveriesBeforeGoLive: employeeLoans.historicalRecoveriesBeforeGoLive,
        initialOpeningBalance: employeeLoans.initialOpeningBalance,
        isHistorical: employeeLoans.isHistorical,
        outstandingBalance: employeeLoans.outstandingBalance,
        totalInstallments: employeeLoans.totalInstallments,
        paidInstallments: employeeLoans.paidInstallments,
        remainingInstallments: employeeLoans.remainingInstallments,
        installmentAmount: employeeLoans.installmentAmount,
        disbursementDate: employeeLoans.disbursementDate,
        loanStatus: employeeLoans.loanStatus,
      })
      .from(employeeLoans)
      .innerJoin(loanTypes, eq(employeeLoans.loanTypeId, loanTypes.id))
      .where(eq(employeeLoans.employeeId, employeeId))
      .orderBy(desc(employeeLoans.createdAt));

    const openingBalancesList = await db
      .select({
        id: loanFiscalYearOpeningBalances.id,
        loanId: loanFiscalYearOpeningBalances.loanId,
        fiscalYearId: loanFiscalYearOpeningBalances.fiscalYearId,
        fiscalYearCode: fiscalYears.fiscalYearCode,
        fiscalYearName: fiscalYears.fiscalYearName,
        originalLoanAmount: loanFiscalYearOpeningBalances.originalLoanAmount,
        totalRecoveredPrior: loanFiscalYearOpeningBalances.totalRecoveredPrior,
        openingOutstandingBalance: loanFiscalYearOpeningBalances.openingOutstandingBalance,
        openingBalanceDate: loanFiscalYearOpeningBalances.openingBalanceDate,
        monthlyInstallment: loanFiscalYearOpeningBalances.monthlyInstallment,
        remainingInstallments: loanFiscalYearOpeningBalances.remainingInstallments,
        currentFyRecovered: loanFiscalYearOpeningBalances.currentFyRecovered,
        closingOutstandingBalance: loanFiscalYearOpeningBalances.closingOutstandingBalance,
        status: loanFiscalYearOpeningBalances.status,
      })
      .from(loanFiscalYearOpeningBalances)
      .innerJoin(fiscalYears, eq(loanFiscalYearOpeningBalances.fiscalYearId, fiscalYears.id))
      .where(eq(loanFiscalYearOpeningBalances.employeeId, employeeId))
      .orderBy(desc(loanFiscalYearOpeningBalances.openingBalanceDate));

    const advancesList = await db
      .select()
      .from(salaryAdvances)
      .where(eq(salaryAdvances.employeeId, employeeId))
      .orderBy(desc(salaryAdvances.applicationDate));

    const recoveriesList = await db
      .select({
        id: loanRecoveries.id,
        recoveryNumber: loanRecoveries.recoveryNumber,
        loanId: loanRecoveries.loanId,
        recoveryType: loanRecoveries.recoveryType,
        recoveryDate: loanRecoveries.recoveryDate,
        payrollPeriodCode: loanRecoveries.payrollPeriodCode,
        fiscalYearCode: loanRecoveries.fiscalYearCode,
        principalRecovered: loanRecoveries.principalRecovered,
        totalRecoveredAmount: loanRecoveries.totalRecoveredAmount,
        paymentReference: loanRecoveries.paymentReference,
        status: loanRecoveries.status,
        remarks: loanRecoveries.remarks,
      })
      .from(loanRecoveries)
      .where(eq(loanRecoveries.employeeId, employeeId))
      .orderBy(desc(loanRecoveries.recoveryDate));

    res.json({
      employee: emp || null,
      loans: loansList,
      openingBalances: openingBalancesList,
      advances: advancesList,
      recoveries: recoveriesList,
    });
  } catch (error: any) {
    console.error('Error fetching employee loan history:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 16. SEED DEMO DATA FOR PHASE 12
// ==========================================
loanRouter.post('/seed-demo', async (_req, res) => {
  return res.status(410).json({ error: 'Seed demo endpoints have been permanently decommissioned.' });
  try {
    const { companyId } = req.body;
    if (!companyId) return res.status(400).json({ error: 'Company ID is required' });

    // 1. Seed Loan Types
    const sampleTypes = [
      {
        companyId,
        typeCode: 'LT-PERS',
        typeName: 'Personal Need Loan',
        description: 'Interest-free general personal welfare loan for verified domestic needs.',
        minServiceMonths: 6,
        maxAmount: '300000.00',
        maxSalaryMultiple: '2.5',
        maxTenureMonths: 24,
        minInstallmentAmount: '5000.00',
        interestApplicable: false,
        interestMethod: 'NO_INTEREST',
        interestRate: '0.00',
        requiresGuarantor: false,
        requiresDocuments: true,
        status: 'ACTIVE',
      },
      {
        companyId,
        typeCode: 'LT-VEH',
        typeName: 'Vehicle & Motorcycle Finance',
        description: 'Assisted transportation financing scheme for employees with easy monthly payroll deduction.',
        minServiceMonths: 12,
        maxAmount: '800000.00',
        maxSalaryMultiple: '4.0',
        maxTenureMonths: 36,
        minInstallmentAmount: '10000.00',
        interestApplicable: false,
        interestMethod: 'NO_INTEREST',
        interestRate: '0.00',
        requiresGuarantor: true,
        requiresDocuments: true,
        status: 'ACTIVE',
      },
      {
        companyId,
        typeCode: 'LT-EMRG',
        typeName: 'Medical & Emergency Loan',
        description: 'Urgent medical treatment or family hospitalization support with immediate priority disbursement.',
        minServiceMonths: 3,
        maxAmount: '250000.00',
        maxSalaryMultiple: '2.0',
        maxTenureMonths: 18,
        minInstallmentAmount: '4000.00',
        interestApplicable: false,
        interestMethod: 'NO_INTEREST',
        interestRate: '0.00',
        requiresGuarantor: false,
        requiresDocuments: true,
        status: 'ACTIVE',
      },
      {
        companyId,
        typeCode: 'LT-HSE',
        typeName: 'House Building & Renovation',
        description: 'Long-term home improvement and relocation loan facility.',
        minServiceMonths: 24,
        maxAmount: '1200000.00',
        maxSalaryMultiple: '5.0',
        maxTenureMonths: 48,
        minInstallmentAmount: '15000.00',
        interestApplicable: false,
        interestMethod: 'NO_INTEREST',
        interestRate: '0.00',
        requiresGuarantor: true,
        requiresDocuments: true,
        status: 'ACTIVE',
      },
      {
        companyId,
        typeCode: 'LT-ADV',
        typeName: 'Salary Advance Loan',
        description: 'Short-term cash advance recoverable from subsequent salary pay cycles.',
        minServiceMonths: 1,
        maxAmount: '100000.00',
        maxSalaryMultiple: '1.0',
        maxTenureMonths: 3,
        minInstallmentAmount: '15000.00',
        interestApplicable: false,
        interestMethod: 'NO_INTEREST',
        interestRate: '0.00',
        requiresGuarantor: false,
        requiresDocuments: false,
        status: 'ACTIVE',
      },
    ];

    for (const st of sampleTypes) {
      await db
        .insert(loanTypes)
        .values(st)
        .onConflictDoNothing();
    }

    // 2. Seed Loan Policy
    const [policy] = await db
      .insert(loanPolicies)
      .values({
        companyId,
        policyCode: 'POL-LON-CORP-2026',
        policyName: 'Corporate Employee Welfare Loan Policy 2026',
        description: 'Standard enterprise rules governing loan limits, DTI ceilings (40%), guarantor requirements, and separation recovery locks.',
        maxActiveLoansPerEmployee: 1,
        minServiceMonths: 6,
        maxDtiRatioPct: '40.00',
        coolingPeriodMonths: 3,
        allowEarlySettlement: true,
        earlySettlementRebatePct: '0.00',
        requireClearanceOnSeparation: true,
        effectiveFrom: '2026-01-01',
        isDefault: true,
        status: 'ACTIVE',
      })
      .onConflictDoNothing()
      .returning();

    // 3. Fetch Company Employees & Loan Types
    const emps = await db
      .select()
      .from(employees)
      .where(eq(employees.companyId, companyId))
      .limit(4);

    const types = await db
      .select()
      .from(loanTypes)
      .where(eq(loanTypes.companyId, companyId));

    if (emps.length >= 2 && types.length >= 2) {
      const emp1 = emps[0];
      const emp2 = emps[1];
      const emp3 = emps[2] || emp1;
      const typePers = types.find((t) => t.typeCode === 'LT-PERS') || types[0];
      const typeVeh = types.find((t) => t.typeCode === 'LT-VEH') || types[1];

      // Seed an Active Disbursed Loan with Installments
      const [loan1] = await db
        .insert(employeeLoans)
        .values({
          companyId,
          loanNumber: 'LON-2026-0001',
          employeeId: emp1.id,
          loanTypeId: typeVeh.id,
          policyId: policy?.id || null,
          approvedAmount: '480000.00',
          disbursedAmount: '480000.00',
          interestMethod: 'NO_INTEREST',
          interestRate: '0.00',
          processingFee: '0.00',
          totalPrincipal: '480000.00',
          totalInterest: '0.00',
          totalCharges: '0.00',
          totalPayable: '480000.00',
          totalRecovered: '80000.00',
          totalWaived: '0.00',
          remainingPrincipal: '400000.00',
          remainingInterest: '0.00',
          remainingCharges: '0.00',
          outstandingBalance: '400000.00',
          deductionStartMonth: '2026-07',
          // Legacy column compatibility
          principalAmount: '480000.00',
          balanceAmount: '400000.00',
          interestAmount: '0.00',
          totalPaid: '80000.00',
          tenureMonths: 24,
          installmentAmount: '20000.00',
          totalInstallments: 24,
          paidInstallments: 4,
          remainingInstallments: 20,
          disbursementDate: '2026-06-01',
          disbursementMethod: 'BANK_TRANSFER',
          disbursementReference: 'HBL-FT-991204',
          nextInstallmentDueDate: '2026-11-01',
          nextInstallmentAmount: '20000.00',
          loanStatus: 'ACTIVE',
        })
        .onConflictDoNothing()
        .returning();

      if (loan1) {
        // Seed first 6 schedules for loan 1
        for (let i = 1; i <= 6; i++) {
          const monthStr = `2026-${String(6 + i).padStart(2, '0')}`;
          const isPaid = i <= 4;
          await db
            .insert(loanRepaymentSchedules)
            .values({
              companyId,
              loanId: loan1.id,
              installmentNumber: i,
              dueDate: `2026-${String(6 + i).padStart(2, '0')}-01`,
              dueMonth: monthStr,
              principalAmount: '20000.00',
              interestAmount: '0.00',
              chargesAmount: '0.00',
              totalInstallmentAmount: '20000.00',
              installmentAmount: '20000.00',
              paidAmount: isPaid ? '20000.00' : '0.00',
              paidPrincipal: isPaid ? '20000.00' : '0.00',
              paidInterest: '0.00',
              paidCharges: '0.00',
              totalPaidAmount: isPaid ? '20000.00' : '0.00',
              outstandingAmount: isPaid ? '0.00' : '20000.00',
              status: isPaid ? 'PAID' : i === 5 ? 'DUE' : 'SCHEDULED',
              paymentDate: isPaid ? `2026-${String(6 + i).padStart(2, '0')}-05` : null,
            })
            .onConflictDoNothing();
        }

        // Seed sample recovery transaction
        await db
          .insert(loanRecoveries)
          .values({
            companyId,
            recoveryNumber: 'REC-2026-0001',
            employeeId: emp1.id,
            loanId: loan1.id,
            recoveryType: 'PAYROLL_DEDUCTION',
            recoveryDate: '2026-10-01',
            principalRecovered: '20000.00',
            totalRecoveredAmount: '20000.00',
            paymentReference: 'PAYROLL-OCT-2026',
            remarks: 'October payroll monthly salary deduction',
            status: 'POSTED',
          })
          .onConflictDoNothing();
      }

      // Seed a Pending Loan Application
      const [app1] = await db
        .insert(loanApplications)
        .values({
          companyId,
          applicationNumber: 'APP-LON-2026-0001',
          employeeId: emp2.id,
          loanTypeId: typePers.id,
          policyId: policy?.id || null,
          requestedAmount: '180000.00',
          requestedTenureMonths: 12,
          preferredInstallmentAmount: '15000.00',
          purpose: 'Home renovation and winter supplies procurement for family residence.',
          applicationDate: '2026-10-02',
          requiredDate: '2026-10-15',
          currentGrossSalary: '160000.00',
          currentNetSalary: '135000.00',
          guarantorConsentStatus: 'NOT_REQUIRED',
          status: 'APPROVAL_PENDING',
          currentApproverLevel: 1,
        })
        .onConflictDoNothing()
        .returning();

      if (app1) {
        await db
          .insert(loanApprovals)
          .values([
            {
              applicationId: app1.id,
              levelOrder: 1,
              levelName: 'Line Manager Review',
              approverRole: 'Supervisor',
              action: 'PENDING',
            },
            {
              applicationId: app1.id,
              levelOrder: 2,
              levelName: 'HR Compliance Verification',
              approverRole: 'HR',
              action: 'PENDING',
            },
            {
              applicationId: app1.id,
              levelOrder: 3,
              levelName: 'Finance Disbursement Sanction',
              approverRole: 'Finance',
              action: 'PENDING',
            },
          ])
          .onConflictDoNothing();
      }

      // Seed a Salary Advance
      await db
        .insert(salaryAdvances)
        .values({
          companyId,
          advanceNumber: 'ADV-2026-0001',
          employeeId: emp3.id,
          requestedAmount: '45000.00',
          eligibleAmount: '70000.00',
          approvedAmount: '45000.00',
          disbursedAmount: '45000.00',
          applicationDate: '2026-09-28',
          disbursementDate: '2026-09-29',
          recoveryMonth: '2026-10',
          recoveryMethod: 'NEXT_PAYROLL_FULL',
          installmentsCount: 1,
          recoveredAmount: '0.00',
          balanceAmount: '45000.00',
          reason: 'Emergency travel expense for family wedding ceremony.',
          status: 'DISBURSED',
        })
        .onConflictDoNothing();
    }

    res.json({ message: 'Phase 12 demo loan types, policies, applications, and advances seeded successfully!' });
  } catch (error: any) {
    console.error('Error seeding loan demo data:', error);
    res.status(500).json({ error: error.message });
  }
});

// ============================================================================
// CRYSTAL REPORT: Staff Loan & Advance Recovery Ledger (HR-LON-02 / FIN-REC-01)
// Authoritative single-source-of-truth loan disbursement, amortization schedule,
// payroll deduction, and net outstanding liability audit ledger.
// ============================================================================
loanRouter.get('/recovery-ledger', async (req: AuthRequest, res) => {
  try {
    const companyId = cleanUuid(req.query.companyId as string);
    const departmentId = cleanUuid(req.query.departmentId as string);
    const instrumentType = (req.query.type as string || 'ALL').toUpperCase(); // ALL, LOAN, ADVANCE
    const statusFilter = (req.query.status as string || 'ALL').toUpperCase(); // ALL, ACTIVE, SETTLED, OVERDUE
    const targetPeriod = (req.query.period as string) || ''; // e.g. '2026-11'

    // 1. Synchronize any posted payroll deductions & reconcile stale loan schedules if company is supplied
    if (companyId) {
      await syncAllPostedPeriodsLoanRecoveries(companyId).catch(() => {});
      await syncMissingLoanSchedules(companyId).catch(() => {});
    }

    // 2. Query company info
    let targetCompany = null;
    if (companyId) {
      const [comp] = await db.select().from(companies).where(eq(companies.id, companyId)).limit(1);
      targetCompany = comp;
    }
    if (!targetCompany) {
      const [comp] = await db.select().from(companies).limit(1);
      targetCompany = comp;
    }

    // 3. Query all Employee Loans
    const loanConditions: any[] = [];
    if (companyId) loanConditions.push(eq(employeeLoans.companyId, companyId));
    if (departmentId) loanConditions.push(eq(employees.departmentId, departmentId));
    if (statusFilter === 'ACTIVE') {
      loanConditions.push(inArray(employeeLoans.loanStatus, ['ACTIVE', 'DISBURSED', 'APPROVED']));
    } else if (statusFilter === 'SETTLED') {
      loanConditions.push(inArray(employeeLoans.loanStatus, ['SETTLED', 'CLOSED']));
    } else if (statusFilter === 'OVERDUE') {
      loanConditions.push(eq(employeeLoans.loanStatus, 'DEFAULTED'));
    }

    const loansList = (instrumentType === 'ADVANCE') ? [] : await db
      .select({
        id: employeeLoans.id,
        loanNumber: employeeLoans.loanNumber,
        employeeId: employeeLoans.employeeId,
        employeeCode: employees.employeeId,
        firstName: employees.firstName,
        lastName: employees.lastName,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
        companyName: companies.companyName,
        loanTypeName: loanTypes.typeName,
        loanTypeCode: loanTypes.typeCode,
        approvedAmount: employeeLoans.approvedAmount,
        disbursedAmount: employeeLoans.disbursedAmount,
        totalPayable: employeeLoans.totalPayable,
        totalRecovered: employeeLoans.totalRecovered,
        outstandingBalance: employeeLoans.outstandingBalance,
        tenureMonths: employeeLoans.tenureMonths,
        installmentAmount: employeeLoans.installmentAmount,
        totalInstallments: employeeLoans.totalInstallments,
        paidInstallments: employeeLoans.paidInstallments,
        remainingInstallments: employeeLoans.remainingInstallments,
        disbursementDate: employeeLoans.disbursementDate,
        disbursementMethod: employeeLoans.disbursementMethod,
        deductionStartMonth: employeeLoans.deductionStartMonth,
        nextInstallmentDueDate: employeeLoans.nextInstallmentDueDate,
        nextInstallmentAmount: employeeLoans.nextInstallmentAmount,
        overdueAmount: employeeLoans.overdueAmount,
        loanStatus: employeeLoans.loanStatus,
      })
      .from(employeeLoans)
      .leftJoin(employees, eq(employeeLoans.employeeId, employees.id))
      .leftJoin(loanTypes, eq(employeeLoans.loanTypeId, loanTypes.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(companies, eq(employeeLoans.companyId, companies.id))
      .where(loanConditions.length ? and(...loanConditions) : undefined)
      .orderBy(desc(employeeLoans.disbursementDate), desc(employeeLoans.createdAt));

    // 4. Query all Salary Advances
    const advanceConditions: any[] = [];
    if (companyId) advanceConditions.push(eq(salaryAdvances.companyId, companyId));
    if (departmentId) advanceConditions.push(eq(employees.departmentId, departmentId));
    if (statusFilter === 'ACTIVE') {
      advanceConditions.push(inArray(salaryAdvances.status, ['DISBURSED', 'PARTIALLY_RECOVERED', 'APPROVED']));
    } else if (statusFilter === 'SETTLED') {
      advanceConditions.push(inArray(salaryAdvances.status, ['RECOVERED', 'SETTLED']));
    } else if (statusFilter === 'OVERDUE') {
      const currentMonthStr = targetPeriod || new Date().toISOString().slice(0, 7);
      advanceConditions.push(inArray(salaryAdvances.status, ['DISBURSED', 'PARTIALLY_RECOVERED']));
      advanceConditions.push(sql`COALESCE(${salaryAdvances.balanceAmount}::numeric, 0) > 0`);
      advanceConditions.push(sql`${salaryAdvances.recoveryMonth} < ${currentMonthStr}`);
    }

    const advancesList = (instrumentType === 'LOAN') ? [] : await db
      .select({
        id: salaryAdvances.id,
        advanceNumber: salaryAdvances.advanceNumber,
        employeeId: salaryAdvances.employeeId,
        employeeCode: employees.employeeId,
        firstName: employees.firstName,
        lastName: employees.lastName,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
        companyName: companies.companyName,
        requestedAmount: salaryAdvances.requestedAmount,
        approvedAmount: salaryAdvances.approvedAmount,
        disbursedAmount: salaryAdvances.disbursedAmount,
        recoveredAmount: salaryAdvances.recoveredAmount,
        balanceAmount: salaryAdvances.balanceAmount,
        applicationDate: salaryAdvances.applicationDate,
        disbursementDate: salaryAdvances.disbursementDate,
        recoveryMonth: salaryAdvances.recoveryMonth,
        recoveryMethod: salaryAdvances.recoveryMethod,
        installmentsCount: salaryAdvances.installmentsCount,
        reason: salaryAdvances.reason,
        status: salaryAdvances.status,
      })
      .from(salaryAdvances)
      .leftJoin(employees, eq(salaryAdvances.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(companies, eq(salaryAdvances.companyId, companies.id))
      .where(advanceConditions.length ? and(...advanceConditions) : undefined)
      .orderBy(desc(salaryAdvances.disbursementDate), desc(salaryAdvances.createdAt));

    // 5. Fetch schedules and recoveries for these loans
    const loanIds = loansList.map((l) => l.id);
    let allSchedules: any[] = [];
    let allRecoveries: any[] = [];

    if (loanIds.length > 0) {
      allSchedules = await db
        .select()
        .from(loanRepaymentSchedules)
        .where(inArray(loanRepaymentSchedules.loanId, loanIds))
        .orderBy(asc(loanRepaymentSchedules.installmentNumber));

      allRecoveries = await db
        .select()
        .from(loanRecoveries)
        .where(inArray(loanRecoveries.loanId, loanIds))
        .orderBy(desc(loanRecoveries.recoveryDate));
    }

    // Map schedules and recoveries by loanId
    const schedulesByLoan = new Map<string, any[]>();
    for (const sch of allSchedules) {
      if (!schedulesByLoan.has(sch.loanId)) schedulesByLoan.set(sch.loanId, []);
      schedulesByLoan.get(sch.loanId)!.push(sch);
    }

    const recoveriesByLoan = new Map<string, any[]>();
    for (const rec of allRecoveries) {
      if (!recoveriesByLoan.has(rec.loanId)) recoveriesByLoan.set(rec.loanId, []);
      recoveriesByLoan.get(rec.loanId)!.push(rec);
    }

    // 6. Assemble Unified Ledger Items
    const items: any[] = [];

    // Map Loans into items
    for (const l of loansList) {
      const schs = schedulesByLoan.get(l.id) || [];
      const recs = recoveriesByLoan.get(l.id) || [];

      const outstandingVal = Number(l.outstandingBalance || 0);
      const statusUpper = (l.loanStatus || 'ACTIVE').toUpperCase();
      const isSettledLoan = statusUpper === 'SETTLED' || statusUpper === 'CLOSED' || outstandingVal <= 0;

      // Determine current month recovery or deduction (capped by authoritative remaining balance)
      const scheduledForPeriod = schs.find((s) => targetPeriod && s.dueMonth === targetPeriod)?.totalInstallmentAmount;
      const rawCurrentDeduction = Number(scheduledForPeriod ?? l.installmentAmount ?? 0);
      const currentMonthDeduction = isSettledLoan
        ? 0
        : roundLoanAmount(Math.min(outstandingVal, Math.max(0, rawCurrentDeduction)));

      items.push({
        id: l.id,
        itemType: 'LOAN',
        instrumentName: l.loanTypeName || 'Staff Loan',
        referenceNumber: l.loanNumber,
        employeeId: l.employeeId,
        employeeCode: l.employeeCode || 'N/A',
        employeeName: `${l.firstName || ''} ${l.lastName || ''}`.trim() || 'Employee',
        departmentName: l.departmentName || 'General',
        designationName: l.designationName || 'Staff',
        companyName: l.companyName || targetCompany?.companyName || 'Continental Plastic Industries (Pvt) Ltd.',
        disbursementDate: l.disbursementDate || '—',
        disbursedAmount: Number(l.disbursedAmount || l.approvedAmount || 0),
        tenureMonths: l.tenureMonths || l.totalInstallments || 12,
        monthlyInstallment: Number(l.installmentAmount || 0),
        totalInstallments: l.totalInstallments || 12,
        paidInstallments: l.paidInstallments || 0,
        remainingInstallments: l.remainingInstallments || 0,
        totalRecovered: Number(l.totalRecovered || 0),
        outstandingBalance: Number(l.outstandingBalance || 0),
        currentMonthDeduction: Number(currentMonthDeduction || 0),
        status: (l.loanStatus || 'ACTIVE').toUpperCase(),
        repaymentMethod: l.disbursementMethod || 'PAYROLL_DEDUCTION',
        schedules: schs.map((s) => ({
          installmentNumber: s.installmentNumber,
          dueMonth: s.dueMonth,
          dueDate: s.dueDate,
          amount: Number(s.totalInstallmentAmount || s.installmentAmount || 0),
          paidAmount: Number(s.paidAmount || s.totalPaidAmount || 0),
          outstandingAmount: Number(s.outstandingAmount || 0),
          status: s.status,
          paymentDate: s.paymentDate,
        })),
        recoveries: recs.map((r) => ({
          recoveryNumber: r.recoveryNumber,
          recoveryDate: r.recoveryDate,
          recoveryType: r.recoveryType,
          amount: Number(r.principalRecovered || r.totalRecovered || 0),
          payrollPeriodCode: r.payrollPeriodCode,
        })),
      });
    }

    // Map Salary Advances into items
    for (const a of advancesList) {
      items.push({
        id: a.id,
        itemType: 'ADVANCE',
        instrumentName: 'Salary Advance',
        referenceNumber: a.advanceNumber,
        employeeId: a.employeeId,
        employeeCode: a.employeeCode || 'N/A',
        employeeName: `${a.firstName || ''} ${a.lastName || ''}`.trim() || 'Employee',
        departmentName: a.departmentName || 'General',
        designationName: a.designationName || 'Staff',
        companyName: a.companyName || targetCompany?.companyName || 'Continental Plastic Industries (Pvt) Ltd.',
        disbursementDate: a.disbursementDate || a.applicationDate || '—',
        disbursedAmount: Number(a.disbursedAmount || a.approvedAmount || a.requestedAmount || 0),
        tenureMonths: a.installmentsCount || 1,
        monthlyInstallment: Number(a.balanceAmount || a.disbursedAmount || 0),
        totalInstallments: a.installmentsCount || 1,
        paidInstallments: (a.status === 'RECOVERED' || a.status === 'SETTLED') ? 1 : 0,
        remainingInstallments: (a.status === 'RECOVERED' || a.status === 'SETTLED') ? 0 : 1,
        totalRecovered: Number(a.recoveredAmount || 0),
        outstandingBalance: Number(a.balanceAmount || 0),
        currentMonthDeduction: Number(a.balanceAmount || 0),
        status: (a.status || 'DISBURSED').toUpperCase(),
        repaymentMethod: a.recoveryMethod || 'NEXT_PAYROLL_FULL',
        schedules: [
          {
            installmentNumber: 1,
            dueMonth: a.recoveryMonth,
            dueDate: a.recoveryMonth ? `${a.recoveryMonth}-28` : '—',
            amount: Number(a.disbursedAmount || a.approvedAmount || 0),
            paidAmount: Number(a.recoveredAmount || 0),
            outstandingAmount: Number(a.balanceAmount || 0),
            status: a.status === 'RECOVERED' ? 'PAID' : 'DUE',
            paymentDate: a.status === 'RECOVERED' ? a.recoveryMonth : null,
          },
        ],
        recoveries: [],
      });
    }

    // Sort items: Active first, then by employeeCode
    items.sort((a, b) => {
      if (a.status === 'ACTIVE' && b.status !== 'ACTIVE') return -1;
      if (a.status !== 'ACTIVE' && b.status === 'ACTIVE') return 1;
      return (a.employeeCode || '').localeCompare(b.employeeCode || '');
    });

    // 7. Calculate Grand Totals and KPIs
    const totalAccounts = items.length;
    const totalDisbursed = items.reduce((sum, i) => sum + i.disbursedAmount, 0);
    const totalRecovered = items.reduce((sum, i) => sum + i.totalRecovered, 0);
    const totalOutstanding = items.reduce((sum, i) => sum + i.outstandingBalance, 0);
    const totalCurrentMonthDeductions = items.reduce((sum, i) => sum + i.currentMonthDeduction, 0);

    const loansOnly = items.filter((i) => i.itemType === 'LOAN');
    const advancesOnly = items.filter((i) => i.itemType === 'ADVANCE');

    const totalLoansDisbursed = loansOnly.reduce((sum, i) => sum + i.disbursedAmount, 0);
    const totalLoansRecovered = loansOnly.reduce((sum, i) => sum + i.totalRecovered, 0);
    const totalLoansOutstanding = loansOnly.reduce((sum, i) => sum + i.outstandingBalance, 0);

    const totalAdvancesDisbursed = advancesOnly.reduce((sum, i) => sum + i.disbursedAmount, 0);
    const totalAdvancesRecovered = advancesOnly.reduce((sum, i) => sum + i.totalRecovered, 0);
    const totalAdvancesOutstanding = advancesOnly.reduce((sum, i) => sum + i.outstandingBalance, 0);

    const recoveryRate = totalDisbursed > 0 ? Number(((totalRecovered / totalDisbursed) * 100).toFixed(1)) : 0;

    // Lookups for filters
    const allDepartments = await db.select({ id: departments.id, name: departments.departmentName }).from(departments);
    const allCompanies = await db.select({ id: companies.id, name: companies.companyName, code: companies.companyCode }).from(companies);
    const allLoanTypes = await db.select({ id: loanTypes.id, name: loanTypes.typeName, code: loanTypes.typeCode }).from(loanTypes);

    res.json({
      company: {
        id: targetCompany?.id,
        name: targetCompany?.companyName || 'Continental Plastic Industries (Pvt) Ltd.',
        code: targetCompany?.companyCode || 'CPI',
        legalName: targetCompany?.legalName || 'Continental Plastic Industries (Pvt) Ltd.',
      },
      period: targetPeriod || new Date().toISOString().slice(0, 7),
      generatedAt: new Date().toISOString(),
      summary: {
        totalAccounts,
        activeAccounts: items.filter((i) => i.status === 'ACTIVE' || i.status === 'DISBURSED').length,
        settledAccounts: items.filter((i) => i.status === 'SETTLED' || i.status === 'RECOVERED' || i.status === 'CLOSED').length,
        totalDisbursed,
        totalRecovered,
        totalOutstanding,
        totalCurrentMonthDeductions,
        totalLoansDisbursed,
        totalLoansRecovered,
        totalLoansOutstanding,
        totalAdvancesDisbursed,
        totalAdvancesRecovered,
        totalAdvancesOutstanding,
        recoveryRate,
      },
      items,
      lookups: {
        departments: allDepartments,
        companies: allCompanies,
        loanTypes: allLoanTypes,
      },
    });
  } catch (error: any) {
    console.error('Error generating loan recovery ledger:', error);
    res.status(500).json({ error: error.message });
  }
});

// ============================================================================
// CRYSTAL REPORT: Employee Loan Ledger (HR-LON-03)
// Per-employee monthly loan & advance deduction matrix across the Fiscal Year
// (July - June) reconciling posted payroll recoveries, direct settlements,
// and scheduled/upcoming installments without double-counting.
// ============================================================================
loanRouter.get('/employee-ledger', async (req: AuthRequest, res) => {
  try {
    const requestedCompanyId = cleanUuid(req.query.companyId as string);
    const userScopeCompanyId =
      req.user && !req.user.isSuperAdmin && req.user.dataScope !== 'ALL' && req.user.companyId
        ? req.user.companyId
        : null;
    const effectiveCompanyId = requestedCompanyId || userScopeCompanyId;

    const departmentParam = (req.query.departmentId as string) || 'ALL';
    const employeeParam = (req.query.employeeId as string) || '';
    const instrumentType = ((req.query.type as string) || 'ALL').toUpperCase();
    const statusFilter = ((req.query.status as string) || 'ALL').toUpperCase();
    const deductionModeRaw = ((req.query.deductionMode as string) || 'ACTUAL_AND_SCHEDULED').toUpperCase();
    const deductionMode: LedgerDeductionMode =
      deductionModeRaw === 'ACTUAL_ONLY' ? 'ACTUAL_ONLY' : 'ACTUAL_AND_SCHEDULED';
    const fiscalYearIdParam = cleanUuid(req.query.fiscalYearId as string);
    const fiscalStartYearParam = req.query.fiscalStartYear
      ? parseInt(String(req.query.fiscalStartYear), 10)
      : undefined;
    const searchQuery = String(req.query.search || '').slice(0, 120);
    const includeDraft = String(req.query.includeDraft || 'false').toLowerCase() === 'true';
    const includeZeroEmployees = String(req.query.includeZeroEmployees || 'false').toLowerCase() === 'true';

    // 1. Sync any finalized payroll loan recoveries and reconcile stale schedules first
    if (effectiveCompanyId) {
      await syncAllPostedPeriodsLoanRecoveries(effectiveCompanyId).catch(() => {});
      await syncMissingLoanSchedules(effectiveCompanyId).catch(() => {});
    }

    // 2. Resolve target company info
    const [targetCompany] = effectiveCompanyId
      ? await db.select().from(companies).where(eq(companies.id, effectiveCompanyId)).limit(1)
      : await db.select().from(companies).limit(1);
    const targetCompId = targetCompany?.id || effectiveCompanyId || null;

    // 3. Load base company datasets in parallel
    const [
      dbFiscalYears,
      allPeriods,
      companyDepts,
      empRows,
      loansRows,
      advancesRows,
      recoveriesRows,
      manualDeductionsRows,
      loanTypesList,
    ] = await Promise.all([
      db
        .select()
        .from(fiscalYears)
        .where(targetCompId ? eq(fiscalYears.companyId, targetCompId) : sql`TRUE`)
        .orderBy(desc(fiscalYears.startDate)),
      db
        .select()
        .from(payrollPeriods)
        .where(targetCompId ? eq(payrollPeriods.companyId, targetCompId) : sql`TRUE`)
        .orderBy(desc(payrollPeriods.salaryMonth)),
      db
        .select()
        .from(departments)
        .where(targetCompId ? or(eq(departments.companyId, targetCompId), isNull(departments.companyId)) : sql`TRUE`)
        .orderBy(asc(departments.departmentName)),
      db
        .select({
          emp: employees,
          dept: departments,
          desig: designations,
          loc: locations,
          comp: companies,
        })
        .from(employees)
        .leftJoin(departments, eq(employees.departmentId, departments.id))
        .leftJoin(designations, eq(employees.designationId, designations.id))
        .leftJoin(locations, eq(employees.locationId, locations.id))
        .leftJoin(companies, eq(employees.companyId, companies.id))
        .where(targetCompId ? eq(employees.companyId, targetCompId) : sql`TRUE`)
        .orderBy(asc(employees.employeeId)),
      db
        .select({
          loan: employeeLoans,
          loanTypeName: loanTypes.typeName,
        })
        .from(employeeLoans)
        .leftJoin(loanTypes, eq(employeeLoans.loanTypeId, loanTypes.id))
        .where(targetCompId ? eq(employeeLoans.companyId, targetCompId) : sql`TRUE`),
      db
        .select()
        .from(salaryAdvances)
        .where(targetCompId ? eq(salaryAdvances.companyId, targetCompId) : sql`TRUE`),
      db
        .select()
        .from(loanRecoveries)
        .where(targetCompId ? eq(loanRecoveries.companyId, targetCompId) : sql`TRUE`),
      db
        .select()
        .from(payrollLoanDeductions)
        .where(targetCompId ? eq(payrollLoanDeductions.companyId, targetCompId) : sql`TRUE`),
      db.select({ id: loanTypes.id, name: loanTypes.typeName }).from(loanTypes),
    ]);

    const loanIds = loansRows.map((r) => r.loan.id);
    const [schedulesRows, approvedSuspensions] =
      loanIds.length > 0
        ? await Promise.all([
            db
              .select()
              .from(loanRepaymentSchedules)
              .where(inArray(loanRepaymentSchedules.loanId, loanIds))
              .orderBy(asc(loanRepaymentSchedules.installmentNumber)),
            db
              .select({
                loanId: loanAdjustmentRequests.loanId,
                startMonth: loanAdjustmentRequests.suspensionStartMonth,
                endMonth: loanAdjustmentRequests.suspensionEndMonth,
              })
              .from(loanAdjustmentRequests)
              .where(
                and(
                  inArray(loanAdjustmentRequests.loanId, loanIds),
                  eq(loanAdjustmentRequests.requestType, 'TEMPORARY_SUSPENSION'),
                  eq(loanAdjustmentRequests.status, 'APPROVED')
                )
              ),
          ])
        : [[], []];

    // 4. Build Fiscal Year options (from fiscalYears + payrollPeriods + loan schedules + recoveries + advances)
    const fyByStartYear = new Map<
      number,
      {
        id: string;
        fiscalYearCode: string;
        fiscalYearName: string;
        startYear: number;
        endYear: number;
        startDate: string;
        endDate: string;
        status: string;
        isCurrent: boolean;
      }
    >();

    const registerMonthForFy = (ym: string | null | undefined, markCurrent = false) => {
      const m = String(ym || '').trim().slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(m)) return;
      const sy = getFiscalYearStartYearForMonth(m);
      if (!fyByStartYear.has(sy)) {
        fyByStartYear.set(sy, {
          id: `fy-${sy}`,
          fiscalYearCode: `FY-${sy}-${String(sy + 1).slice(-2)}`,
          fiscalYearName: `FY ${sy}–${sy + 1}`,
          startYear: sy,
          endYear: sy + 1,
          startDate: `${sy}-07-01`,
          endDate: `${sy + 1}-06-30`,
          status: 'OPEN',
          isCurrent: markCurrent,
        });
      }
    };

    for (const fy of dbFiscalYears) {
      const sy = parseInt(String(fy.startDate || '').slice(0, 4), 10);
      if (Number.isFinite(sy)) {
        fyByStartYear.set(sy, {
          id: fy.id,
          fiscalYearCode: fy.fiscalYearCode,
          fiscalYearName: fy.fiscalYearName,
          startYear: sy,
          endYear: sy + 1,
          startDate: String(fy.startDate),
          endDate: String(fy.endDate),
          status: fy.status,
          isCurrent: Boolean(fy.isCurrent),
        });
      }
    }

    for (const p of allPeriods) registerMonthForFy(p.salaryMonth);
    for (const s of schedulesRows) registerMonthForFy(s.dueMonth || s.dueDate);
    for (const r of recoveriesRows) registerMonthForFy(r.recoveryDate);
    for (const a of advancesRows) registerMonthForFy(a.recoveryMonth);
    registerMonthForFy(new Date().toISOString().slice(0, 7), fyByStartYear.size === 0);

    const fiscalYearOptions = Array.from(fyByStartYear.values()).sort((a, b) => b.startYear - a.startYear);
    const selectedFy =
      (fiscalYearIdParam ? fiscalYearOptions.find((f) => f.id === fiscalYearIdParam) : undefined) ||
      (fiscalStartYearParam && Number.isFinite(fiscalStartYearParam)
        ? fiscalYearOptions.find((f) => f.startYear === fiscalStartYearParam)
        : undefined) ||
      fiscalYearOptions.find((f) => f.isCurrent) ||
      fiscalYearOptions[0];

    const resolvedStartYear =
      fiscalStartYearParam && Number.isFinite(fiscalStartYearParam)
        ? fiscalStartYearParam
        : selectedFy.startYear;
    const resolvedFyId = selectedFy && selectedFy.startYear === resolvedStartYear ? selectedFy.id : null;

    // 5. Fetch Finalized & Optional Draft payroll loan deductions
    const periodMap = new Map(allPeriods.map((p) => [p.id, p]));
    const finalizedPeriodIds = allPeriods
      .filter((p) => ['REVIEW', 'APPROVAL_PENDING', 'APPROVED', 'FINALIZED', 'CLOSED'].includes(String(p.status || '').toUpperCase()))
      .map((p) => p.id);

    const payrollResultsInput: Array<{
      employeeId: string;
      salaryMonth: string;
      loanDeduction: number;
      isDraft: boolean;
    }> = [];

    if (finalizedPeriodIds.length > 0) {
      const finRows = await db
        .select({
          payrollPeriodId: payrollEmployeeResults.payrollPeriodId,
          employeeId: payrollEmployeeResults.employeeId,
          loanDeduction: payrollEmployeeResults.loanDeduction,
        })
        .from(payrollEmployeeResults)
        .where(inArray(payrollEmployeeResults.payrollPeriodId, finalizedPeriodIds));

      for (const fr of finRows) {
        const per = periodMap.get(fr.payrollPeriodId);
        if (!per?.salaryMonth) continue;
        payrollResultsInput.push({
          employeeId: fr.employeeId,
          salaryMonth: per.salaryMonth,
          loanDeduction: Number(fr.loanDeduction || 0),
          isDraft: false,
        });
      }
    }

    if (includeDraft && allPeriods.length > 0) {
      const periodIds = allPeriods.map((p) => p.id);
      const currentBatches = await db
        .select({ id: draftPayrollBatches.id })
        .from(draftPayrollBatches)
        .where(
          and(
            inArray(draftPayrollBatches.payrollPeriodId, periodIds),
            eq(draftPayrollBatches.isCurrent, true),
            ne(draftPayrollBatches.status, 'DRAFT_DISCARDED')
          )
        );
      const batchIds = currentBatches.map((b) => b.id);
      if (batchIds.length > 0) {
        const draftRows = await db
          .select({
            payrollPeriodId: draftPayrollEmployeeResults.payrollPeriodId,
            employeeId: draftPayrollEmployeeResults.employeeId,
            loanDeduction: draftPayrollEmployeeResults.loanDeduction,
          })
          .from(draftPayrollEmployeeResults)
          .where(inArray(draftPayrollEmployeeResults.draftBatchId, batchIds));

        for (const dr of draftRows) {
          const per = periodMap.get(dr.payrollPeriodId);
          if (!per?.salaryMonth) continue;
          payrollResultsInput.push({
            employeeId: dr.employeeId,
            salaryMonth: per.salaryMonth,
            loanDeduction: Number(dr.loanDeduction || 0),
            isDraft: true,
          });
        }
      }
    }

    // 6. Aggregate Employee Loan Ledger
    const ledgerOutput = aggregateEmployeeLoanLedger({
      employees: empRows.map((r) => ({
        id: r.emp.id,
        employeeCode: r.emp.employeeId,
        fullName: r.emp.fullName,
        department: r.dept?.departmentName || 'General',
        departmentId: r.emp.departmentId,
        designation: r.desig?.designationName || 'Staff',
        station: r.loc?.locationCode || r.loc?.locationName || '—',
        stationId: r.emp.locationId,
        companyName: r.comp?.companyName || targetCompany?.companyName || 'Continental Plastic Industries (Pvt) Ltd.',
        status: r.emp.status,
      })),
      loans: loansRows.map((r) => ({
        id: r.loan.id,
        employeeId: r.loan.employeeId,
        loanNumber: r.loan.loanNumber,
        instrumentName: r.loanTypeName || 'Staff Loan',
        disbursementDate: r.loan.disbursementDate,
        disbursedAmount: Number(r.loan.disbursedAmount || r.loan.approvedAmount || 0),
        approvedAmount: Number(r.loan.approvedAmount || 0),
        totalRecovered: Number(r.loan.totalRecovered || 0),
        outstandingBalance: Number(r.loan.outstandingBalance || 0),
        installmentAmount: Number(r.loan.installmentAmount || 0),
        loanStatus: r.loan.loanStatus,
      })),
      schedules: schedulesRows.map((s) => ({
        id: s.id,
        loanId: s.loanId,
        installmentNumber: s.installmentNumber,
        dueMonth: s.dueMonth,
        dueDate: s.dueDate,
        totalInstallmentAmount: Number(s.totalInstallmentAmount || s.installmentAmount || 0),
        paidAmount: Number(s.totalPaidAmount || s.paidAmount || 0),
        status: s.status,
      })),
      advances: advancesRows.map((a) => ({
        id: a.id,
        employeeId: a.employeeId,
        advanceNumber: a.advanceNumber,
        disbursementDate: a.disbursementDate,
        applicationDate: a.applicationDate,
        disbursedAmount: Number(a.disbursedAmount || a.approvedAmount || a.requestedAmount || 0),
        approvedAmount: Number(a.approvedAmount || 0),
        requestedAmount: Number(a.requestedAmount || 0),
        recoveredAmount: Number(a.recoveredAmount || 0),
        balanceAmount: Number(a.balanceAmount || 0),
        recoveryMonth: a.recoveryMonth,
        status: a.status,
      })),
      recoveries: recoveriesRows.map((r) => ({
        id: r.id,
        employeeId: r.employeeId,
        loanId: r.loanId,
        salaryAdvanceId: r.salaryAdvanceId,
        recoveryType: r.recoveryType,
        recoveryDate: r.recoveryDate,
        payrollPeriodId: r.payrollPeriodId,
        salaryMonth: r.payrollPeriodId ? periodMap.get(r.payrollPeriodId)?.salaryMonth || null : null,
        amount: Number(r.totalRecoveredAmount || r.principalRecovered || 0),
        status: r.status,
      })),
      suspensions: approvedSuspensions
        .filter((sp) => sp.startMonth && sp.endMonth)
        .map((sp) => ({
          loanId: sp.loanId,
          startMonth: sp.startMonth!,
          endMonth: sp.endMonth!,
        })),
      payrollResults: payrollResultsInput,
      manualPayrollDeductions: manualDeductionsRows.map((m) => ({
        id: m.id,
        employeeId: m.employeeId,
        loanReference: m.loanReference,
        deductionType: m.deductionType,
        installmentAmount: Number(m.installmentAmount || 0),
        deductionMonth: m.deductionMonth,
        status: m.status,
      })),
      fiscalStartYear: resolvedStartYear,
      instrumentType,
      statusFilter,
      deductionMode,
      departmentFilter: departmentParam,
      employeeIdFilter: employeeParam,
      searchQuery,
      includeDraft,
      includeZeroEmployees,
    });

    const fullCompanyName = targetCompany?.companyName || 'Continental Plastic Industries (Pvt) Ltd.';
    const companyCode = targetCompany?.companyCode || 'CPI';

    res.json({
      meta: {
        companyId: targetCompId,
        companyName: fullCompanyName,
        companyCode,
        legalName: targetCompany?.legalName || fullCompanyName,
        fiscalYearId: resolvedFyId,
        fiscalStartYear: ledgerOutput.fiscalStartYear,
        fiscalEndYear: ledgerOutput.fiscalEndYear,
        fiscalLabel: ledgerOutput.fiscalLabel,
        startDate: `${ledgerOutput.fiscalStartYear}-07-01`,
        endDate: `${ledgerOutput.fiscalEndYear}-06-30`,
        instrumentType,
        statusFilter,
        deductionMode,
        includeDraft,
        generatedAt: new Date().toISOString(),
      },
      fiscalYears: fiscalYearOptions,
      departments: companyDepts.map((d) => ({
        id: d.id,
        name: d.departmentName,
      })),
      employeesLookup: empRows.map((r) => ({
        id: r.emp.id,
        employeeCode: r.emp.employeeId,
        fullName: r.emp.fullName,
        departmentName: r.dept?.departmentName || 'General',
        departmentId: r.emp.departmentId,
      })),
      loanTypes: loanTypesList,
      monthSlots: FISCAL_MONTH_SLOTS,
      rows: ledgerOutput.rows,
      grandTotals: ledgerOutput.grandTotals,
    });
  } catch (error: any) {
    console.error('Error generating Employee Loan Ledger:', error);
    res.status(500).json({ error: error.message || 'Failed to generate Employee Loan Ledger' });
  }
});

// ============================================================================
// LOAN & ADVANCE CRYSTAL REPORT SUITE (HR-LON-04 .. HR-LON-09)
// ============================================================================

async function loadLoanReportLookups(companyId: string | null) {
  const companyRows = await db
    .select({
      id: companies.id,
      companyName: companies.companyName,
      companyCode: companies.companyCode,
      legalName: companies.legalName,
    })
    .from(companies)
    .orderBy(asc(companies.companyName));

  const targetCompany =
    (companyId ? companyRows.find((c) => c.id === companyId) : companyRows[0]) ||
    companyRows[0] ||
    null;

  const deptConditions: any[] = [];
  if (companyId) deptConditions.push(or(eq(departments.companyId, companyId), isNull(departments.companyId)));
  const deptRows = await db
    .select({
      id: departments.id,
      departmentName: departments.departmentName,
      companyId: departments.companyId,
    })
    .from(departments)
    .where(deptConditions.length ? and(...deptConditions) : undefined)
    .orderBy(asc(departments.departmentName));

  const typeConditions: any[] = [];
  if (companyId) typeConditions.push(eq(loanTypes.companyId, companyId));
  const loanTypeRows = await db
    .select({
      id: loanTypes.id,
      typeCode: loanTypes.typeCode,
      typeName: loanTypes.typeName,
      companyId: loanTypes.companyId,
    })
    .from(loanTypes)
    .where(typeConditions.length ? and(...typeConditions) : undefined)
    .orderBy(asc(loanTypes.typeName));

  return {
    targetCompany,
    companyOptions: companyRows.map((c) => ({
      id: c.id,
      companyName: c.companyName,
      companyCode: c.companyCode,
    })),
    departmentOptions: deptRows.map((d) => ({
      id: d.id,
      departmentName: d.departmentName,
      companyId: d.companyId,
    })),
    loanTypeOptions: loanTypeRows.map((t) => ({
      id: t.id,
      typeCode: t.typeCode,
      typeName: t.typeName,
      companyId: t.companyId,
    })),
  };
}

async function loadUserDisplayMap(): Promise<Map<string, string>> {
  const userRows = await db
    .select({
      id: users.id,
      firstName: users.firstName,
      lastName: users.lastName,
      email: users.email,
    })
    .from(users);
  const map = new Map<string, string>();
  for (const u of userRows) {
    const fullName = `${u.firstName || ''} ${u.lastName || ''}`.trim();
    map.set(u.id, fullName || u.email || 'System User');
  }
  return map;
}

function resolveActorDisplayName(req: AuthRequest): string {
  const dbName = `${req.dbUser?.firstName || ''} ${req.dbUser?.lastName || ''}`.trim();
  return dbName || req.dbUser?.fullName || req.dbUser?.email || req.user?.username || req.user?.email || 'HR Officer';
}

function matchesLoanSearch(search: string, fields: Array<string | null | undefined>): boolean {
  const q = search.trim().toLowerCase();
  if (!q) return true;
  return fields.some((f) => String(f || '').toLowerCase().includes(q));
}

function fullEmpName(fullName?: string | null, firstName?: string | null, lastName?: string | null): string {
  const combined = `${firstName || ''} ${lastName || ''}`.trim();
  return (fullName || combined || 'Unknown Employee').trim();
}

function normalizeQueryString(val: unknown): string {
  return typeof val === 'string' ? val.trim() : '';
}

// 1. HR-LON-04: Salary Advance Register
loanRouter.get('/reports/salary-advance-register', async (req: AuthRequest, res) => {
  try {
    const companyId = cleanUuid(normalizeQueryString(req.query.companyId));
    const departmentId = cleanUuid(normalizeQueryString(req.query.departmentId));
    const search = normalizeQueryString(req.query.employee || req.query.search);
    const fromDate = normalizeQueryString(req.query.fromDate);
    const toDate = normalizeQueryString(req.query.toDate);
    const statusFilter = normalizeQueryString(req.query.status || 'ALL').toUpperCase();
    const recoveryMethod = normalizeQueryString(req.query.recoveryMethod || 'ALL').toUpperCase();

    if (companyId) {
      await syncAllPostedPeriodsLoanRecoveries(companyId).catch(() => {});
    }

    const [{ targetCompany, companyOptions, departmentOptions }, userMap] = await Promise.all([
      loadLoanReportLookups(companyId),
      loadUserDisplayMap(),
    ]);

    const conditions: any[] = [];
    if (companyId) conditions.push(eq(salaryAdvances.companyId, companyId));
    if (departmentId) conditions.push(eq(employees.departmentId, departmentId));

    const records = await db
      .select({
        adv: salaryAdvances,
        employeeCode: employees.employeeId,
        employeeFullName: employees.fullName,
        employeeFirstName: employees.firstName,
        employeeLastName: employees.lastName,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
        companyName: companies.companyName,
      })
      .from(salaryAdvances)
      .leftJoin(employees, eq(salaryAdvances.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(companies, eq(salaryAdvances.companyId, companies.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(salaryAdvances.applicationDate), desc(salaryAdvances.createdAt));

    const rows = records
      .map((r) => ({
        id: r.adv.id,
        advanceNumber: r.adv.advanceNumber,
        employeeId: r.adv.employeeId,
        employeeCode: r.employeeCode || '—',
        employeeName: fullEmpName(r.employeeFullName, r.employeeFirstName, r.employeeLastName),
        companyName: r.companyName || targetCompany?.companyName || '—',
        departmentName: r.departmentName || 'General',
        designationName: r.designationName || '—',
        applicationDate: r.adv.applicationDate,
        disbursementDate: r.adv.disbursementDate,
        recoveryMonth: r.adv.recoveryMonth,
        recoveryMethod: r.adv.recoveryMethod || 'NEXT_PAYROLL_FULL',
        installmentsCount: r.adv.installmentsCount ?? 1,
        requestedAmount: round2(toNum(r.adv.requestedAmount)),
        eligibleAmount: round2(toNum(r.adv.eligibleAmount)),
        approvedAmount: round2(toNum(r.adv.approvedAmount)),
        disbursedAmount: round2(toNum(r.adv.disbursedAmount)),
        recoveredAmount: round2(toNum(r.adv.recoveredAmount)),
        balanceAmount: round2(toNum(r.adv.balanceAmount)),
        reason: r.adv.reason || '—',
        status: r.adv.status || 'PENDING',
        approvedByName: r.adv.approvedBy ? userMap.get(r.adv.approvedBy) || '—' : '—',
        approvedAt: r.adv.approvedAt ? new Date(r.adv.approvedAt).toISOString() : null,
      }))
      .filter((row) => matchesDateRange(row.applicationDate, fromDate, toDate))
      .filter((row) => (statusFilter === 'ALL' ? true : String(row.status).toUpperCase() === statusFilter))
      .filter((row) =>
        recoveryMethod === 'ALL' ? true : String(row.recoveryMethod).toUpperCase() === recoveryMethod
      )
      .filter((row) =>
        matchesLoanSearch(search, [
          row.advanceNumber,
          row.employeeCode,
          row.employeeName,
          row.departmentName,
          row.designationName,
          row.reason,
        ])
      );

    res.json({
      meta: {
        formCode: 'HR-LON-04',
        companyId: companyId || 'ALL',
        companyName: targetCompany?.companyName || 'All Operating Companies',
        fromDate: fromDate || null,
        toDate: toDate || null,
        status: statusFilter,
        recoveryMethod,
        generatedAt: new Date().toISOString(),
        generatedBy: resolveActorDisplayName(req),
      },
      companies: companyOptions,
      departments: departmentOptions,
      rows,
      summary: computeSalaryAdvanceRegisterSummary(rows),
    });
  } catch (error: any) {
    console.error('Error generating Salary Advance Register:', error);
    res.status(500).json({ error: error.message || 'Failed to generate Salary Advance Register' });
  }
});

// 2. HR-LON-05: Salary Advance Recovery Report
loanRouter.get('/reports/salary-advance-recovery', async (req: AuthRequest, res) => {
  try {
    const companyId = cleanUuid(normalizeQueryString(req.query.companyId));
    const departmentId = cleanUuid(normalizeQueryString(req.query.departmentId));
    const search = normalizeQueryString(req.query.employee || req.query.search);
    const fromDate = normalizeQueryString(req.query.fromDate);
    const toDate = normalizeQueryString(req.query.toDate);
    const statusFilter = normalizeQueryString(req.query.status || 'ALL').toUpperCase();
    const recoveryType = normalizeQueryString(req.query.recoveryType || 'ALL').toUpperCase();

    if (companyId) {
      await syncAllPostedPeriodsLoanRecoveries(companyId).catch(() => {});
    }

    const [{ targetCompany, companyOptions, departmentOptions }, userMap] = await Promise.all([
      loadLoanReportLookups(companyId),
      loadUserDisplayMap(),
    ]);

    const conditions: any[] = [isNotNull(loanRecoveries.salaryAdvanceId)];
    if (companyId) conditions.push(eq(loanRecoveries.companyId, companyId));
    if (departmentId) conditions.push(eq(employees.departmentId, departmentId));

    const records = await db
      .select({
        rec: loanRecoveries,
        advanceNumber: salaryAdvances.advanceNumber,
        advanceAmount: salaryAdvances.approvedAmount,
        advanceDisbursed: salaryAdvances.disbursedAmount,
        advanceRequested: salaryAdvances.requestedAmount,
        advanceRecovered: salaryAdvances.recoveredAmount,
        advanceBalance: salaryAdvances.balanceAmount,
        recoveryMonth: salaryAdvances.recoveryMonth,
        employeeCode: employees.employeeId,
        employeeFullName: employees.fullName,
        employeeFirstName: employees.firstName,
        employeeLastName: employees.lastName,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
        companyName: companies.companyName,
      })
      .from(loanRecoveries)
      .leftJoin(salaryAdvances, eq(loanRecoveries.salaryAdvanceId, salaryAdvances.id))
      .leftJoin(employees, eq(loanRecoveries.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(companies, eq(loanRecoveries.companyId, companies.id))
      .where(and(...conditions))
      .orderBy(desc(loanRecoveries.recoveryDate), desc(loanRecoveries.createdAt));

    const rows = records
      .map((r) => {
        const baseAdvanceAmount =
          toNum(r.advanceDisbursed) || toNum(r.advanceAmount) || toNum(r.advanceRequested);
        return {
          id: r.rec.id,
          recoveryNumber: r.rec.recoveryNumber,
          salaryAdvanceId: r.rec.salaryAdvanceId,
          advanceNumber: r.advanceNumber || '—',
          employeeId: r.rec.employeeId,
          employeeCode: r.employeeCode || '—',
          employeeName: fullEmpName(r.employeeFullName, r.employeeFirstName, r.employeeLastName),
          companyName: r.companyName || targetCompany?.companyName || '—',
          departmentName: r.departmentName || 'General',
          designationName: r.designationName || '—',
          recoveryDate: r.rec.recoveryDate,
          recoveryMonth: r.recoveryMonth || r.rec.payrollPeriodCode || String(r.rec.recoveryDate || '').slice(0, 7),
          payrollPeriodCode: r.rec.payrollPeriodCode || '—',
          recoveryType: r.rec.recoveryType || 'PAYROLL_DEDUCTION',
          advanceAmount: round2(baseAdvanceAmount),
          totalRecoveredAmount: round2(toNum(r.rec.totalRecoveredAmount)),
          cumulativeRecovered: round2(toNum(r.advanceRecovered)),
          remainingBalance: round2(toNum(r.advanceBalance)),
          paymentReference: r.rec.paymentReference || '—',
          remarks: r.rec.remarks || '—',
          status: r.rec.status || 'POSTED',
          processedByName: r.rec.processedBy ? userMap.get(r.rec.processedBy) || '—' : '—',
        };
      })
      .filter((row) => matchesDateRange(row.recoveryDate, fromDate, toDate))
      .filter((row) => (statusFilter === 'ALL' ? true : String(row.status).toUpperCase() === statusFilter))
      .filter((row) =>
        recoveryType === 'ALL' ? true : String(row.recoveryType).toUpperCase() === recoveryType
      )
      .filter((row) =>
        matchesLoanSearch(search, [
          row.recoveryNumber,
          row.advanceNumber,
          row.employeeCode,
          row.employeeName,
          row.departmentName,
          row.payrollPeriodCode,
          row.paymentReference,
        ])
      );

    res.json({
      meta: {
        formCode: 'HR-LON-05',
        companyId: companyId || 'ALL',
        companyName: targetCompany?.companyName || 'All Operating Companies',
        fromDate: fromDate || null,
        toDate: toDate || null,
        status: statusFilter,
        recoveryType,
        generatedAt: new Date().toISOString(),
        generatedBy: resolveActorDisplayName(req),
      },
      companies: companyOptions,
      departments: departmentOptions,
      rows,
      summary: computeSalaryAdvanceRecoverySummary(rows),
    });
  } catch (error: any) {
    console.error('Error generating Salary Advance Recovery Report:', error);
    res.status(500).json({ error: error.message || 'Failed to generate Salary Advance Recovery Report' });
  }
});

// 3. HR-LON-06: Loan Settlement Report
loanRouter.get('/reports/loan-settlement', async (req: AuthRequest, res) => {
  try {
    const companyId = cleanUuid(normalizeQueryString(req.query.companyId));
    const departmentId = cleanUuid(normalizeQueryString(req.query.departmentId));
    const search = normalizeQueryString(req.query.employee || req.query.search);
    const fromDate = normalizeQueryString(req.query.fromDate);
    const toDate = normalizeQueryString(req.query.toDate);
    const statusFilter = normalizeQueryString(req.query.status || 'ALL').toUpperCase();
    const settlementType = normalizeQueryString(req.query.settlementType || 'ALL').toUpperCase();

    const [{ targetCompany, companyOptions, departmentOptions, loanTypeOptions }, userMap] =
      await Promise.all([loadLoanReportLookups(companyId), loadUserDisplayMap()]);

    const conditions: any[] = [];
    if (companyId) conditions.push(eq(loanSettlements.companyId, companyId));
    if (departmentId) conditions.push(eq(employees.departmentId, departmentId));

    const records = await db
      .select({
        settle: loanSettlements,
        loanNumber: employeeLoans.loanNumber,
        loanTypeName: loanTypes.typeName,
        employeeCode: employees.employeeId,
        employeeFullName: employees.fullName,
        employeeFirstName: employees.firstName,
        employeeLastName: employees.lastName,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
        companyName: companies.companyName,
      })
      .from(loanSettlements)
      .leftJoin(employeeLoans, eq(loanSettlements.loanId, employeeLoans.id))
      .leftJoin(loanTypes, eq(employeeLoans.loanTypeId, loanTypes.id))
      .leftJoin(employees, eq(loanSettlements.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(companies, eq(loanSettlements.companyId, companies.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(loanSettlements.settlementDate), desc(loanSettlements.createdAt));

    const rows = records
      .map((r) => ({
        id: r.settle.id,
        settlementNumber: r.settle.settlementNumber,
        loanId: r.settle.loanId,
        loanNumber: r.loanNumber || '—',
        loanTypeName: r.loanTypeName || 'Staff Loan',
        employeeId: r.settle.employeeId,
        employeeCode: r.employeeCode || '—',
        employeeName: fullEmpName(r.employeeFullName, r.employeeFirstName, r.employeeLastName),
        companyName: r.companyName || targetCompany?.companyName || '—',
        departmentName: r.departmentName || 'General',
        designationName: r.designationName || '—',
        settlementType: r.settle.settlementType || 'EARLY_SETTLEMENT',
        settlementDate: r.settle.settlementDate,
        unpaidPrincipal: round2(toNum(r.settle.unpaidPrincipal)),
        unpaidInterest: round2(toNum(r.settle.unpaidInterest)),
        unpaidCharges: round2(toNum(r.settle.unpaidCharges)),
        waiverDiscountAmount: round2(toNum(r.settle.waiverDiscountAmount)),
        netSettlementAmount: round2(toNum(r.settle.netSettlementAmount)),
        amountPaid: round2(toNum(r.settle.amountPaid)),
        paymentMethod: r.settle.paymentMethod || '—',
        paymentReference: r.settle.paymentReference || '—',
        status: r.settle.status || 'SETTLED',
        approvedByName: r.settle.approvedBy ? userMap.get(r.settle.approvedBy) || '—' : '—',
        remarks: r.settle.remarks || '—',
      }))
      .filter((row) => matchesDateRange(row.settlementDate, fromDate, toDate))
      .filter((row) => (statusFilter === 'ALL' ? true : String(row.status).toUpperCase() === statusFilter))
      .filter((row) =>
        settlementType === 'ALL' ? true : String(row.settlementType).toUpperCase() === settlementType
      )
      .filter((row) =>
        matchesLoanSearch(search, [
          row.settlementNumber,
          row.loanNumber,
          row.employeeCode,
          row.employeeName,
          row.departmentName,
          row.loanTypeName,
          row.paymentReference,
        ])
      );

    res.json({
      meta: {
        formCode: 'HR-LON-06',
        companyId: companyId || 'ALL',
        companyName: targetCompany?.companyName || 'All Operating Companies',
        fromDate: fromDate || null,
        toDate: toDate || null,
        status: statusFilter,
        settlementType,
        generatedAt: new Date().toISOString(),
        generatedBy: resolveActorDisplayName(req),
      },
      companies: companyOptions,
      departments: departmentOptions,
      loanTypes: loanTypeOptions,
      rows,
      summary: computeLoanSettlementSummary(rows),
    });
  } catch (error: any) {
    console.error('Error generating Loan Settlement Report:', error);
    res.status(500).json({ error: error.message || 'Failed to generate Loan Settlement Report' });
  }
});

// 4. HR-LON-07: Loan Adjustment Report
loanRouter.get('/reports/loan-adjustment', async (req: AuthRequest, res) => {
  try {
    const companyId = cleanUuid(normalizeQueryString(req.query.companyId));
    const departmentId = cleanUuid(normalizeQueryString(req.query.departmentId));
    const search = normalizeQueryString(req.query.employee || req.query.search);
    const fromDate = normalizeQueryString(req.query.fromDate);
    const toDate = normalizeQueryString(req.query.toDate);
    const statusFilter = normalizeQueryString(req.query.status || 'ALL').toUpperCase();
    const adjustmentSource = normalizeQueryString(req.query.adjustmentSource || 'ALL').toUpperCase();
    const adjustmentType = normalizeQueryString(req.query.adjustmentType || 'ALL').toUpperCase();

    const [{ targetCompany, companyOptions, departmentOptions, loanTypeOptions }, userMap] =
      await Promise.all([loadLoanReportLookups(companyId), loadUserDisplayMap()]);

    const adjConditions: any[] = [];
    if (companyId) adjConditions.push(eq(loanAdjustments.companyId, companyId));
    if (departmentId) adjConditions.push(eq(employees.departmentId, departmentId));

    const reqConditions: any[] = [];
    if (companyId) reqConditions.push(eq(loanAdjustmentRequests.companyId, companyId));
    if (departmentId) reqConditions.push(eq(employees.departmentId, departmentId));

    const [ledgerRows, requestRows] = await Promise.all([
      adjustmentSource === 'REQUEST'
        ? Promise.resolve([])
        : db
            .select({
              adj: loanAdjustments,
              loanNumber: employeeLoans.loanNumber,
              loanTypeName: loanTypes.typeName,
              employeeId: employeeLoans.employeeId,
              employeeCode: employees.employeeId,
              employeeFullName: employees.fullName,
              employeeFirstName: employees.firstName,
              employeeLastName: employees.lastName,
              departmentName: departments.departmentName,
              designationName: designations.designationName,
              companyName: companies.companyName,
            })
            .from(loanAdjustments)
            .leftJoin(employeeLoans, eq(loanAdjustments.loanId, employeeLoans.id))
            .leftJoin(loanTypes, eq(employeeLoans.loanTypeId, loanTypes.id))
            .leftJoin(employees, eq(employeeLoans.employeeId, employees.id))
            .leftJoin(departments, eq(employees.departmentId, departments.id))
            .leftJoin(designations, eq(employees.designationId, designations.id))
            .leftJoin(companies, eq(loanAdjustments.companyId, companies.id))
            .where(adjConditions.length ? and(...adjConditions) : undefined)
            .orderBy(desc(loanAdjustments.createdAt)),
      adjustmentSource === 'ADJUSTMENT'
        ? Promise.resolve([])
        : db
            .select({
              reqRow: loanAdjustmentRequests,
              loanNumber: employeeLoans.loanNumber,
              loanTypeName: loanTypes.typeName,
              employeeCode: employees.employeeId,
              employeeFullName: employees.fullName,
              employeeFirstName: employees.firstName,
              employeeLastName: employees.lastName,
              departmentName: departments.departmentName,
              designationName: designations.designationName,
              companyName: companies.companyName,
            })
            .from(loanAdjustmentRequests)
            .leftJoin(employeeLoans, eq(loanAdjustmentRequests.loanId, employeeLoans.id))
            .leftJoin(loanTypes, eq(employeeLoans.loanTypeId, loanTypes.id))
            .leftJoin(employees, eq(loanAdjustmentRequests.employeeId, employees.id))
            .leftJoin(departments, eq(employees.departmentId, departments.id))
            .leftJoin(designations, eq(employees.designationId, designations.id))
            .leftJoin(companies, eq(loanAdjustmentRequests.companyId, companies.id))
            .where(reqConditions.length ? and(...reqConditions) : undefined)
            .orderBy(desc(loanAdjustmentRequests.createdAt)),
    ]);

    const normalizedLedger = ledgerRows.map((r) => ({
      id: `adj-${r.adj.id}`,
      source: 'ADJUSTMENT' as const,
      referenceNumber: r.adj.adjustmentNumber,
      loanId: r.adj.loanId,
      loanNumber: r.loanNumber || '—',
      loanTypeName: r.loanTypeName || 'Staff Loan',
      employeeId: r.employeeId || '',
      employeeCode: r.employeeCode || '—',
      employeeName: fullEmpName(r.employeeFullName, r.employeeFirstName, r.employeeLastName),
      companyName: r.companyName || targetCompany?.companyName || '—',
      departmentName: r.departmentName || 'General',
      designationName: r.designationName || '—',
      adjustmentType: r.adj.adjustmentType || 'CORRECTION',
      effectiveDate: r.adj.approvedAt
        ? new Date(r.adj.approvedAt).toISOString().slice(0, 10)
        : r.adj.createdAt
        ? new Date(r.adj.createdAt).toISOString().slice(0, 10)
        : null,
      amount: round2(toNum(r.adj.amount)),
      previousBalance: round2(toNum(r.adj.previousBalance)),
      newBalance: round2(toNum(r.adj.newBalance)),
      detailSummary: r.adj.reason || '—',
      reason: r.adj.reason || '—',
      status: r.adj.status || 'APPLIED',
      requestedByName: r.adj.requestedBy ? userMap.get(r.adj.requestedBy) || '—' : '—',
      approvedByName: r.adj.approvedBy ? userMap.get(r.adj.approvedBy) || '—' : '—',
      createdAt: r.adj.createdAt ? new Date(r.adj.createdAt).toISOString() : null,
    }));

    const normalizedRequests = requestRows.map((r) => {
      const rr = r.reqRow;
      let detailSummary = rr.reason || '—';
      if (rr.requestType === 'INSTALLMENT_REVISION') {
        detailSummary = `Installment ${toNum(rr.currentInstallment).toLocaleString()} → ${toNum(rr.proposedInstallment).toLocaleString()}${
          rr.revisedTenureMonths ? ` (${rr.revisedTenureMonths} mo)` : ''
        }`;
      } else if (rr.requestType === 'TEMPORARY_SUSPENSION') {
        detailSummary = `Suspended ${rr.suspensionStartMonth || '—'} to ${rr.suspensionEndMonth || '—'}${
          rr.suspensionMonths ? ` (${rr.suspensionMonths} mo)` : ''
        }`;
      } else if (rr.requestType === 'ADDITIONAL_PAYMENT') {
        detailSummary = `Extra payment via ${rr.paymentMethod || 'N/A'}${
          rr.paymentReference ? ` • ${rr.paymentReference}` : ''
        }`;
      } else if (rr.requestType === 'FULL_SETTLEMENT') {
        detailSummary = `Full settlement request${rr.effectiveMonth ? ` (${rr.effectiveMonth})` : ''}`;
      }

      const amount =
        rr.requestType === 'ADDITIONAL_PAYMENT'
          ? round2(toNum(rr.paymentAmount))
          : rr.requestType === 'INSTALLMENT_REVISION'
          ? round2(toNum(rr.proposedInstallment))
          : round2(toNum(rr.paymentAmount) || Math.abs(toNum(rr.currentOutstandingBalance) - toNum(rr.newOutstandingBalance)));

      return {
        id: `req-${rr.id}`,
        source: 'REQUEST' as const,
        referenceNumber: rr.requestNumber,
        loanId: rr.loanId,
        loanNumber: r.loanNumber || '—',
        loanTypeName: r.loanTypeName || 'Staff Loan',
        employeeId: rr.employeeId,
        employeeCode: r.employeeCode || '—',
        employeeName: fullEmpName(r.employeeFullName, r.employeeFirstName, r.employeeLastName),
        companyName: r.companyName || targetCompany?.companyName || '—',
        departmentName: r.departmentName || 'General',
        designationName: r.designationName || '—',
        adjustmentType: rr.requestType || 'INSTALLMENT_REVISION',
        effectiveDate:
          rr.effectiveDate ||
          (rr.effectiveMonth ? `${rr.effectiveMonth}-01` : null) ||
          (rr.createdAt ? new Date(rr.createdAt).toISOString().slice(0, 10) : null),
        amount,
        previousBalance: round2(toNum(rr.currentOutstandingBalance)),
        newBalance: round2(toNum(rr.newOutstandingBalance ?? rr.currentOutstandingBalance)),
        detailSummary,
        reason: rr.reason || rr.approverRemarks || rr.rejectionReason || '—',
        status: rr.status || 'PENDING',
        requestedByName: rr.requestedBy ? userMap.get(rr.requestedBy) || '—' : '—',
        approvedByName: rr.approvedBy ? userMap.get(rr.approvedBy) || '—' : '—',
        createdAt: rr.createdAt ? new Date(rr.createdAt).toISOString() : null,
      };
    });

    const rows = [...normalizedLedger, ...normalizedRequests]
      .sort((a, b) => String(b.effectiveDate || b.createdAt || '').localeCompare(String(a.effectiveDate || a.createdAt || '')))
      .filter((row) => matchesDateRange(row.effectiveDate, fromDate, toDate))
      .filter((row) => (statusFilter === 'ALL' ? true : String(row.status).toUpperCase() === statusFilter))
      .filter((row) =>
        adjustmentType === 'ALL' ? true : String(row.adjustmentType).toUpperCase() === adjustmentType
      )
      .filter((row) =>
        matchesLoanSearch(search, [
          row.referenceNumber,
          row.loanNumber,
          row.employeeCode,
          row.employeeName,
          row.departmentName,
          row.loanTypeName,
          row.detailSummary,
          row.reason,
        ])
      );

    res.json({
      meta: {
        formCode: 'HR-LON-07',
        companyId: companyId || 'ALL',
        companyName: targetCompany?.companyName || 'All Operating Companies',
        fromDate: fromDate || null,
        toDate: toDate || null,
        status: statusFilter,
        adjustmentSource,
        adjustmentType,
        generatedAt: new Date().toISOString(),
        generatedBy: resolveActorDisplayName(req),
      },
      companies: companyOptions,
      departments: departmentOptions,
      loanTypes: loanTypeOptions,
      rows,
      summary: computeLoanAdjustmentSummary(rows),
    });
  } catch (error: any) {
    console.error('Error generating Loan Adjustment Report:', error);
    res.status(500).json({ error: error.message || 'Failed to generate Loan Adjustment Report' });
  }
});

// 5. HR-LON-08: Skipped Instalment Report
loanRouter.get('/reports/skipped-instalment', async (req: AuthRequest, res) => {
  try {
    const companyId = cleanUuid(normalizeQueryString(req.query.companyId));
    const departmentId = cleanUuid(normalizeQueryString(req.query.departmentId));
    const search = normalizeQueryString(req.query.employee || req.query.search);
    const fromDate = normalizeQueryString(req.query.fromDate);
    const toDate = normalizeQueryString(req.query.toDate);
    const asOfDate = normalizeQueryString(req.query.asOfDate) || new Date().toISOString().slice(0, 10);
    const categoryFilter = normalizeQueryString(req.query.category || 'ALL').toUpperCase();

    if (companyId) {
      await syncAllPostedPeriodsLoanRecoveries(companyId).catch(() => {});
    }

    const { targetCompany, companyOptions, departmentOptions, loanTypeOptions } =
      await loadLoanReportLookups(companyId);

    const conditions: any[] = [];
    if (companyId) conditions.push(eq(employeeLoans.companyId, companyId));
    if (departmentId) conditions.push(eq(employees.departmentId, departmentId));

    const suspConditions: any[] = [
      eq(loanAdjustmentRequests.requestType, 'TEMPORARY_SUSPENSION'),
      eq(loanAdjustmentRequests.status, 'APPROVED'),
    ];
    if (companyId) suspConditions.push(eq(loanAdjustmentRequests.companyId, companyId));

    const [schedules, suspensionRows] = await Promise.all([
      db
        .select({
          sch: loanRepaymentSchedules,
          loanNumber: employeeLoans.loanNumber,
          loanStatus: employeeLoans.loanStatus,
          loanTypeName: loanTypes.typeName,
          employeeId: employeeLoans.employeeId,
          employeeCode: employees.employeeId,
          employeeFullName: employees.fullName,
          employeeFirstName: employees.firstName,
          employeeLastName: employees.lastName,
          departmentName: departments.departmentName,
          designationName: designations.designationName,
          companyName: companies.companyName,
        })
        .from(loanRepaymentSchedules)
        .innerJoin(employeeLoans, eq(loanRepaymentSchedules.loanId, employeeLoans.id))
        .leftJoin(loanTypes, eq(employeeLoans.loanTypeId, loanTypes.id))
        .leftJoin(employees, eq(employeeLoans.employeeId, employees.id))
        .leftJoin(departments, eq(employees.departmentId, departments.id))
        .leftJoin(designations, eq(employees.designationId, designations.id))
        .leftJoin(companies, eq(employeeLoans.companyId, companies.id))
        .where(conditions.length ? and(...conditions) : undefined)
        .orderBy(asc(loanRepaymentSchedules.dueDate), asc(loanRepaymentSchedules.installmentNumber)),
      db
        .select({
          loanId: loanAdjustmentRequests.loanId,
          suspensionStartMonth: loanAdjustmentRequests.suspensionStartMonth,
          suspensionEndMonth: loanAdjustmentRequests.suspensionEndMonth,
          requestNumber: loanAdjustmentRequests.requestNumber,
          reason: loanAdjustmentRequests.reason,
        })
        .from(loanAdjustmentRequests)
        .where(and(...suspConditions)),
    ]);

    const suspensions: SuspensionWindow[] = suspensionRows
      .filter((s) => Boolean(s.suspensionStartMonth))
      .map((s) => ({
        loanId: s.loanId,
        startMonth: s.suspensionStartMonth as string,
        endMonth: s.suspensionEndMonth || (s.suspensionStartMonth as string),
        requestNumber: s.requestNumber,
        reason: s.reason,
      }));

    const rows = schedules
      .map((r) => {
        const sch = r.sch;
        const totalInstallmentAmount = round2(toNum(sch.totalInstallmentAmount || sch.installmentAmount));
        const paidAmount = round2(toNum(sch.totalPaidAmount || sch.paidAmount));
        const outstandingAmount = round2(
          toNum(sch.outstandingAmount) || Math.max(0, totalInstallmentAmount - paidAmount)
        );
        const classified = classifySkippedInstalment({
          loanId: sch.loanId,
          dueDate: sch.dueDate,
          dueMonth: sch.dueMonth,
          status: sch.status || 'SCHEDULED',
          totalInstallmentAmount,
          paidAmount,
          outstandingAmount,
          asOfDate,
          suspensions,
        });
        if (!classified) return null;

        const loanStatUpper = String(r.loanStatus || '').toUpperCase();
        if (
          (loanStatUpper === 'CLOSED' || loanStatUpper === 'SETTLED') &&
          classified.category === 'OVERDUE'
        ) {
          return null;
        }

        return {
          id: sch.id,
          loanId: sch.loanId,
          loanNumber: r.loanNumber || '—',
          loanTypeName: r.loanTypeName || 'Staff Loan',
          loanStatus: r.loanStatus || 'ACTIVE',
          employeeId: r.employeeId,
          employeeCode: r.employeeCode || '—',
          employeeName: fullEmpName(r.employeeFullName, r.employeeFirstName, r.employeeLastName),
          companyName: r.companyName || targetCompany?.companyName || '—',
          departmentName: r.departmentName || 'General',
          designationName: r.designationName || '—',
          installmentNumber: sch.installmentNumber,
          dueDate: sch.dueDate,
          dueMonth: sch.dueMonth,
          totalInstallmentAmount,
          paidAmount,
          shortfallAmount: classified.shortfallAmount,
          daysOverdue: classified.daysOverdue,
          scheduleStatus: sch.status || 'SCHEDULED',
          category: classified.category,
          suspensionRef: classified.suspensionRef,
          suspensionReason: classified.suspensionReason,
          remarks: classified.suspensionReason || (classified.category === 'OVERDUE' ? `${classified.daysOverdue} day(s) past due` : '—'),
        };
      })
      .filter((row): row is NonNullable<typeof row> => Boolean(row))
      .filter((row) => matchesDateRange(row.dueDate, fromDate, toDate))
      .filter((row) => (categoryFilter === 'ALL' ? true : row.category === categoryFilter))
      .filter((row) =>
        matchesLoanSearch(search, [
          row.loanNumber,
          row.employeeCode,
          row.employeeName,
          row.departmentName,
          row.loanTypeName,
          row.suspensionRef,
          row.dueMonth,
        ])
      );

    res.json({
      meta: {
        formCode: 'HR-LON-08',
        companyId: companyId || 'ALL',
        companyName: targetCompany?.companyName || 'All Operating Companies',
        fromDate: fromDate || null,
        toDate: toDate || null,
        asOfDate,
        category: categoryFilter,
        generatedAt: new Date().toISOString(),
        generatedBy: resolveActorDisplayName(req),
      },
      companies: companyOptions,
      departments: departmentOptions,
      loanTypes: loanTypeOptions,
      rows,
      summary: computeSkippedInstalmentSummary(rows),
    });
  } catch (error: any) {
    console.error('Error generating Skipped Instalment Report:', error);
    res.status(500).json({ error: error.message || 'Failed to generate Skipped Instalment Report' });
  }
});

// 6. HR-LON-09: Loan Closure Register
loanRouter.get('/reports/loan-closure-register', async (req: AuthRequest, res) => {
  try {
    const companyId = cleanUuid(normalizeQueryString(req.query.companyId));
    const departmentId = cleanUuid(normalizeQueryString(req.query.departmentId));
    const loanTypeId = cleanUuid(normalizeQueryString(req.query.loanTypeId));
    const search = normalizeQueryString(req.query.employee || req.query.search);
    const fromDate = normalizeQueryString(req.query.fromDate);
    const toDate = normalizeQueryString(req.query.toDate);
    const closureModeFilter = normalizeQueryString(req.query.closureMode || 'ALL').toUpperCase();

    const [{ targetCompany, companyOptions, departmentOptions, loanTypeOptions }, settlementsList, paidSchedules] =
      await Promise.all([
        loadLoanReportLookups(companyId),
        db
          .select()
          .from(loanSettlements)
          .orderBy(desc(loanSettlements.settlementDate), desc(loanSettlements.createdAt)),
        db
          .select({
            loanId: loanRepaymentSchedules.loanId,
            paymentDate: loanRepaymentSchedules.paymentDate,
          })
          .from(loanRepaymentSchedules)
          .where(and(eq(loanRepaymentSchedules.status, 'PAID'), isNotNull(loanRepaymentSchedules.paymentDate))),
      ]);

    const latestSettlementByLoan = new Map<string, typeof settlementsList[number]>();
    for (const s of settlementsList) {
      if (!latestSettlementByLoan.has(s.loanId)) {
        latestSettlementByLoan.set(s.loanId, s);
      }
    }

    const lastPaymentDateByLoan = new Map<string, string>();
    for (const ps of paidSchedules) {
      if (!ps.paymentDate) continue;
      const prev = lastPaymentDateByLoan.get(ps.loanId);
      if (!prev || ps.paymentDate > prev) {
        lastPaymentDateByLoan.set(ps.loanId, ps.paymentDate);
      }
    }

    const conditions: any[] = [
      or(
        inArray(employeeLoans.loanStatus, ['SETTLED', 'CLOSED']),
        sql`COALESCE(${employeeLoans.outstandingBalance}, 0) <= 0`
      ),
      ne(employeeLoans.loanStatus, 'CANCELLED'),
      ne(employeeLoans.loanStatus, 'REJECTED'),
    ];
    if (companyId) conditions.push(eq(employeeLoans.companyId, companyId));
    if (departmentId) conditions.push(eq(employees.departmentId, departmentId));
    if (loanTypeId) conditions.push(eq(employeeLoans.loanTypeId, loanTypeId));

    const records = await db
      .select({
        loan: employeeLoans,
        loanTypeName: loanTypes.typeName,
        loanTypeCode: loanTypes.typeCode,
        employeeCode: employees.employeeId,
        employeeFullName: employees.fullName,
        employeeFirstName: employees.firstName,
        employeeLastName: employees.lastName,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
        companyName: companies.companyName,
      })
      .from(employeeLoans)
      .leftJoin(loanTypes, eq(employeeLoans.loanTypeId, loanTypes.id))
      .leftJoin(employees, eq(employeeLoans.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(companies, eq(employeeLoans.companyId, companies.id))
      .where(and(...conditions))
      .orderBy(desc(employeeLoans.settlementDate), desc(employeeLoans.updatedAt));

    const rows = records
      .map((r) => {
        const loan = r.loan;
        const latestSettle = latestSettlementByLoan.get(loan.id) || null;
        const totalWaived = round2(
          toNum(loan.totalWaived) || toNum(latestSettle?.waiverDiscountAmount)
        );
        const closureMode = resolveLoanClosureMode({
          loanStatus: loan.loanStatus,
          settlementType: latestSettle?.settlementType || loan.settlementStatus,
          totalWaived,
        });
        const closureDate =
          loan.settlementDate ||
          latestSettle?.settlementDate ||
          lastPaymentDateByLoan.get(loan.id) ||
          (loan.updatedAt ? new Date(loan.updatedAt).toISOString().slice(0, 10) : null);

        return {
          id: loan.id,
          loanNumber: loan.loanNumber,
          settlementNumber: latestSettle?.settlementNumber || '—',
          loanTypeId: loan.loanTypeId,
          loanTypeName: r.loanTypeName || 'Staff Loan',
          employeeId: loan.employeeId,
          employeeCode: r.employeeCode || '—',
          employeeName: fullEmpName(r.employeeFullName, r.employeeFirstName, r.employeeLastName),
          companyName: r.companyName || targetCompany?.companyName || '—',
          departmentName: r.departmentName || 'General',
          designationName: r.designationName || '—',
          disbursementDate: loan.disbursementDate,
          closureDate,
          tenureMonths: loan.tenureMonths,
          paidInstallments: loan.paidInstallments ?? 0,
          totalInstallments: loan.totalInstallments ?? loan.tenureMonths,
          approvedAmount: round2(toNum(loan.approvedAmount)),
          totalPayable: round2(toNum(loan.totalPayable)),
          totalRecovered: round2(toNum(loan.totalRecovered)),
          totalWaived,
          settlementAmount: round2(toNum(loan.settlementAmount ?? latestSettle?.amountPaid)),
          outstandingBalance: round2(toNum(loan.outstandingBalance)),
          paymentMethod: latestSettle?.paymentMethod || loan.disbursementMethod || '—',
          paymentReference: latestSettle?.paymentReference || '—',
          closureMode,
          loanStatus: loan.loanStatus || 'CLOSED',
        };
      })
      .filter((row) => matchesDateRange(row.closureDate, fromDate, toDate))
      .filter((row) =>
        closureModeFilter === 'ALL' ? true : String(row.closureMode).toUpperCase() === closureModeFilter
      )
      .filter((row) =>
        matchesLoanSearch(search, [
          row.loanNumber,
          row.settlementNumber,
          row.employeeCode,
          row.employeeName,
          row.departmentName,
          row.loanTypeName,
          row.paymentReference,
        ])
      );

    res.json({
      meta: {
        formCode: 'HR-LON-09',
        companyId: companyId || 'ALL',
        companyName: targetCompany?.companyName || 'All Operating Companies',
        fromDate: fromDate || null,
        toDate: toDate || null,
        closureMode: closureModeFilter,
        loanTypeId: loanTypeId || 'ALL',
        generatedAt: new Date().toISOString(),
        generatedBy: resolveActorDisplayName(req),
      },
      companies: companyOptions,
      departments: departmentOptions,
      loanTypes: loanTypeOptions,
      rows,
      summary: computeLoanClosureSummary(rows),
    });
  } catch (error: any) {
    console.error('Error generating Loan Closure Register:', error);
    res.status(500).json({ error: error.message || 'Failed to generate Loan Closure Register' });
  }
});
