import { and, desc, eq, gte, inArray, lte, or, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  employeeLoans,
  fiscalYears,
  loanFiscalYearOpeningBalances,
  loanRecoveries,
  loanRepaymentSchedules,
  payrollComponentResults,
  payrollPeriods,
  salaryAdvances,
} from '../db/schema.ts';

/**
 * Generate unique formatted sequence for loan recoveries (e.g., REC-PAY-2026-0001)
 */
async function generateRecoveryNumber(prefix: string, client: any = db): Promise<string> {
  const year = new Date().getFullYear();
  const pattern = `${prefix}-${year}-%`;

  const rows = await client
    .select({ code: loanRecoveries.recoveryNumber })
    .from(loanRecoveries)
    .where(sql`${loanRecoveries.recoveryNumber} LIKE ${pattern}`);

  let maxSeq = 0;
  for (const r of rows) {
    const val = String(r.code || '');
    const parts = val.split('-');
    const num = parseInt(parts[parts.length - 1], 10);
    if (!isNaN(num) && num < 9999) {
      if (num > maxSeq) maxSeq = num;
    }
  }

  let nextSeq = maxSeq + 1;
  let code = `${prefix}-${year}-${String(nextSeq).padStart(4, '0')}`;

  while (true) {
    const [existing] = await client
      .select({ id: loanRecoveries.id })
      .from(loanRecoveries)
      .where(eq(loanRecoveries.recoveryNumber, code));
    if (!existing) break;
    nextSeq += 1;
    code = `${prefix}-${year}-${String(nextSeq).padStart(4, '0')}`;
  }

  return code;
}

/**
 * Applies loan & salary advance recoveries from official payroll deductions.
 * Creates `loan_recoveries` entries and decreases `employee_loans` and `salary_advances` balances.
 */
export async function applyPayrollLoanRecoveries(
  payrollPeriodId: string,
  client: any = db
): Promise<{ success: boolean; appliedCount: number; totalRecovered: number; details: any[] }> {
  const [period] = await client
    .select()
    .from(payrollPeriods)
    .where(eq(payrollPeriods.id, payrollPeriodId));

  if (!period) {
    return { success: false, appliedCount: 0, totalRecovered: 0, details: [] };
  }

  // Resolve Fiscal Year for recovery transactions
  let fyId: string | null = period.fiscalYearId || null;
  let fyCode: string | null = null;

  if (fyId) {
    const [fy] = await client
      .select({ fiscalYearCode: fiscalYears.fiscalYearCode })
      .from(fiscalYears)
      .where(eq(fiscalYears.id, fyId));
    if (fy) fyCode = fy.fiscalYearCode;
  }

  if (!fyId) {
    const [curFy] = await client
      .select({ id: fiscalYears.id, fiscalYearCode: fiscalYears.fiscalYearCode })
      .from(fiscalYears)
      .where(and(eq(fiscalYears.companyId, period.companyId), eq(fiscalYears.isCurrent, true)));
    if (curFy) {
      fyId = curFy.id;
      fyCode = curFy.fiscalYearCode;
    }
  }

  // Fetch all loan and advance deduction components for this period
  const deductions = await client
    .select()
    .from(payrollComponentResults)
    .where(
      and(
        eq(payrollComponentResults.payrollPeriodId, payrollPeriodId),
        or(
          eq(payrollComponentResults.componentCode, 'LOAN_DED'),
          eq(payrollComponentResults.componentCode, 'SALARY_ADVANCE_DED'),
          eq(payrollComponentResults.sourceModule, 'LOAN_MODULE'),
          eq(payrollComponentResults.sourceModule, 'SALARY_ADVANCE_MODULE')
        )
      )
    );

  let appliedCount = 0;
  let totalRecovered = 0;
  const details: any[] = [];
  const recoveryDate = period.endDate || new Date().toISOString().slice(0, 10);

  for (const comp of deductions) {
    const deductAmount = parseFloat(String(comp.amount || '0'));
    if (deductAmount <= 0) continue;

    const isAdvance =
      comp.componentCode === 'SALARY_ADVANCE_DED' ||
      comp.sourceModule === 'SALARY_ADVANCE_MODULE';

    if (isAdvance) {
      // 1. SALARY ADVANCE RECOVERY
      let advId = comp.sourceRecordId;
      let adv = null;

      if (advId) {
        const [a] = await client.select().from(salaryAdvances).where(eq(salaryAdvances.id, advId));
        adv = a;
      }

      if (!adv) {
        // Fallback: match advance by employee and recoveryMonth
        const [a] = await client
          .select()
          .from(salaryAdvances)
          .where(
            and(
              eq(salaryAdvances.employeeId, comp.employeeId),
              eq(salaryAdvances.recoveryMonth, period.salaryMonth),
              inArray(salaryAdvances.status, ['DISBURSED', 'PARTIALLY_RECOVERED'])
            )
          );
        adv = a;
      }

      if (adv) {
        // Prevent duplicate recovery entry for the same advance and payroll period
        const [existingRec] = await client
          .select()
          .from(loanRecoveries)
          .where(
            and(
              eq(loanRecoveries.payrollPeriodId, payrollPeriodId),
              eq(loanRecoveries.salaryAdvanceId, adv.id),
              eq(loanRecoveries.status, 'POSTED')
            )
          );

        if (!existingRec) {
          const recNumber = await generateRecoveryNumber('REC-ADV', client);

          await client.insert(loanRecoveries).values({
            companyId: period.companyId,
            recoveryNumber: recNumber,
            employeeId: comp.employeeId,
            salaryAdvanceId: adv.id,
            recoveryType: 'PAYROLL_DEDUCTION',
            recoveryDate,
            payrollPeriodId: period.id,
            payrollPeriodCode: period.periodName || period.salaryMonth,
            fiscalYearId: fyId,
            fiscalYearCode: fyCode,
            principalRecovered: deductAmount.toFixed(2),
            totalRecoveredAmount: deductAmount.toFixed(2),
            paymentReference: `Payroll Period: ${period.periodName}`,
            remarks: `Payroll salary advance recovery for ${period.periodName}`,
            status: 'POSTED',
            processedBy: period.processedBy || null,
          });

          const curRec = parseFloat(String(adv.recoveredAmount || '0'));
          const curBal = parseFloat(String(adv.balanceAmount || '0'));
          const newRec = curRec + deductAmount;
          const newBal = Math.max(0, curBal - deductAmount);
          const newStatus = newBal === 0 ? 'RECOVERED' : 'PARTIALLY_RECOVERED';

          await client
            .update(salaryAdvances)
            .set({
              recoveredAmount: newRec.toFixed(2),
              balanceAmount: newBal.toFixed(2),
              status: newStatus,
              payrollPeriodId: period.id,
              updatedAt: new Date(),
            })
            .where(eq(salaryAdvances.id, adv.id));

          appliedCount++;
          totalRecovered += deductAmount;
          details.push({
            type: 'SALARY_ADVANCE',
            advanceNumber: adv.advanceNumber,
            employeeId: comp.employeeId,
            amount: deductAmount,
            newBalance: newBal,
          });
        }
      }
    } else {
      // 2. COMPANY LOAN INSTALLMENT RECOVERY
      let schedule = null;
      let loan = null;

      if (comp.sourceRecordId) {
        const [sch] = await client
          .select()
          .from(loanRepaymentSchedules)
          .where(eq(loanRepaymentSchedules.id, comp.sourceRecordId));
        if (sch) {
          schedule = sch;
          const [l] = await client
            .select()
            .from(employeeLoans)
            .where(eq(employeeLoans.id, sch.loanId));
          loan = l;
        }
      }

      if (!loan) {
        // Fallback: match by employee and active loan or schedule due in this month
        const [sch] = await client
          .select()
          .from(loanRepaymentSchedules)
          .innerJoin(employeeLoans, eq(loanRepaymentSchedules.loanId, employeeLoans.id))
          .where(
            and(
              eq(employeeLoans.employeeId, comp.employeeId),
              or(
                eq(loanRepaymentSchedules.dueMonth, period.salaryMonth),
                and(
                  gte(loanRepaymentSchedules.dueDate, period.startDate),
                  lte(loanRepaymentSchedules.dueDate, period.endDate)
                )
              ),
              eq(employeeLoans.loanStatus, 'ACTIVE')
            )
          );

        if (sch) {
          schedule = sch.loan_repayment_schedules;
          loan = sch.employee_loans;
        } else {
          // Direct fallback to first active loan with balance > 0
          const [l] = await client
            .select()
            .from(employeeLoans)
            .where(
              and(
                eq(employeeLoans.employeeId, comp.employeeId),
                eq(employeeLoans.loanStatus, 'ACTIVE'),
                sql`CAST(${employeeLoans.outstandingBalance} AS NUMERIC) > 0`
              )
            );
          loan = l;
        }
      }

      if (loan) {
        // Prevent duplicate recovery entry for the same loan / schedule and payroll period
        const conds = [
          eq(loanRecoveries.payrollPeriodId, payrollPeriodId),
          eq(loanRecoveries.loanId, loan.id),
          eq(loanRecoveries.status, 'POSTED'),
        ];
        if (schedule) {
          conds.push(eq(loanRecoveries.scheduleId, schedule.id));
        }

        const [existingRec] = await client.select().from(loanRecoveries).where(and(...conds));

        if (!existingRec) {
          const recNumber = await generateRecoveryNumber('REC-PAY', client);

          await client.insert(loanRecoveries).values({
            companyId: period.companyId,
            recoveryNumber: recNumber,
            employeeId: comp.employeeId,
            loanId: loan.id,
            scheduleId: schedule?.id || null,
            recoveryType: 'PAYROLL_DEDUCTION',
            recoveryDate,
            payrollPeriodId: period.id,
            payrollPeriodCode: period.periodName || period.salaryMonth,
            fiscalYearId: fyId,
            fiscalYearCode: fyCode,
            principalRecovered: deductAmount.toFixed(2),
            totalRecoveredAmount: deductAmount.toFixed(2),
            paymentReference: `Payroll Period: ${period.periodName}`,
            remarks: `Payroll deduction recovery for ${period.periodName}`,
            status: 'POSTED',
            processedBy: period.processedBy || null,
          });

          // Update employeeLoans balances & installment counters
          const curRecovered = parseFloat(String(loan.totalRecovered || '0'));
          const curOutstanding = parseFloat(String(loan.outstandingBalance || '0'));
          const curRemainingPrincipal = parseFloat(String(loan.remainingPrincipal || loan.outstandingBalance || '0'));
          const newRecovered = curRecovered + deductAmount;
          const newOutstanding = Math.max(0, curOutstanding - deductAmount);
          const newRemainingPrincipal = Math.max(0, curRemainingPrincipal - deductAmount);
          const newPaidInstallments = (loan.paidInstallments || 0) + 1;
          const newRemainingInstallments = Math.max(0, (loan.remainingInstallments || 1) - 1);
          const newStatus = newOutstanding === 0 ? 'SETTLED' : loan.loanStatus;

          await client
            .update(employeeLoans)
            .set({
              totalRecovered: newRecovered.toFixed(2),
              outstandingBalance: newOutstanding.toFixed(2),
              remainingPrincipal: newRemainingPrincipal.toFixed(2),
              paidInstallments: newPaidInstallments,
              remainingInstallments: newRemainingInstallments,
              totalPaid: newRecovered.toFixed(2),
              balanceAmount: newOutstanding.toFixed(2),
              loanStatus: newStatus,
              settlementStatus: newOutstanding === 0 ? 'SETTLED' : loan.settlementStatus,
              updatedAt: new Date(),
            })
            .where(eq(employeeLoans.id, loan.id));

          // Update repayment schedule if attached
          if (schedule) {
            await client
              .update(loanRepaymentSchedules)
              .set({
                paidAmount: deductAmount.toFixed(2),
                paidPrincipal: deductAmount.toFixed(2),
                totalPaidAmount: deductAmount.toFixed(2),
                outstandingAmount: '0.00',
                status: 'PAID',
                paymentDate: recoveryDate,
                payrollPeriodId: period.id,
                payrollDeductionReference: `Payroll ${period.periodName}`,
                updatedAt: new Date(),
              })
              .where(eq(loanRepaymentSchedules.id, schedule.id));
          }

          // Update current FY recovery in loanFiscalYearOpeningBalances if exists
          if (fyId) {
            const [openingRec] = await client
              .select()
              .from(loanFiscalYearOpeningBalances)
              .where(
                and(
                  eq(loanFiscalYearOpeningBalances.loanId, loan.id),
                  eq(loanFiscalYearOpeningBalances.fiscalYearId, fyId)
                )
              );

            if (openingRec) {
              const newFyRec = parseFloat(String(openingRec.currentFyRecovered || '0')) + deductAmount;
              const newCloseBal = Math.max(
                0,
                parseFloat(String(openingRec.openingOutstandingBalance || '0')) - newFyRec
              );
              await client
                .update(loanFiscalYearOpeningBalances)
                .set({
                  currentFyRecovered: newFyRec.toFixed(2),
                  closingOutstandingBalance: newCloseBal.toFixed(2),
                  updatedAt: new Date(),
                })
                .where(eq(loanFiscalYearOpeningBalances.id, openingRec.id));
            }
          }

          appliedCount++;
          totalRecovered += deductAmount;
          details.push({
            type: 'LOAN',
            loanNumber: loan.loanNumber,
            employeeId: comp.employeeId,
            amount: deductAmount,
            newBalance: newOutstanding,
          });
        }
      }
    }
  }

  return { success: true, appliedCount, totalRecovered, details };
}

/**
 * Reverts loan & salary advance recoveries when a payroll cycle is rejected back to draft or unposted.
 * Restores original loan and advance balances and marks/removes recoveries.
 */
export async function revertPayrollLoanRecoveries(
  payrollPeriodId: string,
  client: any = db
): Promise<{ success: boolean; revertedCount: number }> {
  // Find all posted payroll deduction recoveries for this period
  const recoveries = await client
    .select()
    .from(loanRecoveries)
    .where(
      and(
        eq(loanRecoveries.payrollPeriodId, payrollPeriodId),
        eq(loanRecoveries.recoveryType, 'PAYROLL_DEDUCTION'),
        eq(loanRecoveries.status, 'POSTED')
      )
    );

  let revertedCount = 0;

  for (const rec of recoveries) {
    const recAmt = parseFloat(String(rec.totalRecoveredAmount || '0'));

    if (rec.loanId) {
      const [loan] = await client
        .select()
        .from(employeeLoans)
        .where(eq(employeeLoans.id, rec.loanId));

      if (loan) {
        const curRecovered = parseFloat(String(loan.totalRecovered || '0'));
        const curOutstanding = parseFloat(String(loan.outstandingBalance || '0'));
        const curRemainingPrincipal = parseFloat(String(loan.remainingPrincipal || loan.outstandingBalance || '0'));
        const restoredRecovered = Math.max(0, curRecovered - recAmt);
        const restoredOutstanding = curOutstanding + recAmt;
        const restoredRemainingPrincipal = curRemainingPrincipal + recAmt;
        const restoredPaidInstallments = Math.max(0, (loan.paidInstallments || 1) - 1);
        const restoredRemainingInstallments = (loan.remainingInstallments || 0) + 1;

        await client
          .update(employeeLoans)
          .set({
            totalRecovered: restoredRecovered.toFixed(2),
            outstandingBalance: restoredOutstanding.toFixed(2),
            remainingPrincipal: restoredRemainingPrincipal.toFixed(2),
            paidInstallments: restoredPaidInstallments,
            remainingInstallments: restoredRemainingInstallments,
            totalPaid: restoredRecovered.toFixed(2),
            balanceAmount: restoredOutstanding.toFixed(2),
            loanStatus: 'ACTIVE',
            settlementStatus: null,
            updatedAt: new Date(),
          })
          .where(eq(employeeLoans.id, loan.id));
      }

      if (rec.scheduleId) {
        const [sch] = await client
          .select()
          .from(loanRepaymentSchedules)
          .where(eq(loanRepaymentSchedules.id, rec.scheduleId));

        if (sch) {
          await client
            .update(loanRepaymentSchedules)
            .set({
              paidAmount: '0.00',
              paidPrincipal: '0.00',
              totalPaidAmount: '0.00',
              outstandingAmount: sch.totalInstallmentAmount,
              status: 'SCHEDULED',
              paymentDate: null,
              payrollPeriodId: null,
              payrollDeductionReference: null,
              updatedAt: new Date(),
            })
            .where(eq(loanRepaymentSchedules.id, rec.scheduleId));
        }
      }

      if (rec.fiscalYearId) {
        const [openingRec] = await client
          .select()
          .from(loanFiscalYearOpeningBalances)
          .where(
            and(
              eq(loanFiscalYearOpeningBalances.loanId, rec.loanId),
              eq(loanFiscalYearOpeningBalances.fiscalYearId, rec.fiscalYearId)
            )
          );

        if (openingRec) {
          const newFyRec = Math.max(0, parseFloat(String(openingRec.currentFyRecovered || '0')) - recAmt);
          const newCloseBal = parseFloat(String(openingRec.openingOutstandingBalance || '0')) - newFyRec;
          await client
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

    if (rec.salaryAdvanceId) {
      const [adv] = await client
        .select()
        .from(salaryAdvances)
        .where(eq(salaryAdvances.id, rec.salaryAdvanceId));

      if (adv) {
        const curRec = parseFloat(String(adv.recoveredAmount || '0'));
        const curBal = parseFloat(String(adv.balanceAmount || '0'));
        const restoredRec = Math.max(0, curRec - recAmt);
        const restoredBal = curBal + recAmt;

        await client
          .update(salaryAdvances)
          .set({
            recoveredAmount: restoredRec.toFixed(2),
            balanceAmount: restoredBal.toFixed(2),
            status: 'DISBURSED',
            payrollPeriodId: null,
            updatedAt: new Date(),
          })
          .where(eq(salaryAdvances.id, adv.id));
      }
    }

    // Delete the recovery transaction
    await client.delete(loanRecoveries).where(eq(loanRecoveries.id, rec.id));
    revertedCount++;
  }

  return { success: true, revertedCount };
}

/**
 * Self-healing / reconciliation: Scans all posted / approved / finalized payroll periods
 * and applies any missing loan recoveries.
 */
export async function syncAllPostedPeriodsLoanRecoveries(
  companyId?: string,
  client: any = db
): Promise<{ processedPeriods: number; appliedTotal: number }> {
  const conds = [inArray(payrollPeriods.status, ['REVIEW', 'APPROVAL_PENDING', 'APPROVED', 'FINALIZED', 'CLOSED'])];
  if (companyId) {
    conds.push(eq(payrollPeriods.companyId, companyId));
  }

  const postedPeriods = await client
    .select({ id: payrollPeriods.id, periodName: payrollPeriods.periodName })
    .from(payrollPeriods)
    .where(and(...conds));

  let processedPeriods = 0;
  let appliedTotal = 0;

  for (const p of postedPeriods) {
    const res = await applyPayrollLoanRecoveries(p.id, client);
    if (res.appliedCount > 0) {
      processedPeriods++;
      appliedTotal += res.totalRecovered;
      console.log(
        `[LoanPayrollSync] Synced ${res.appliedCount} recovery/recoveries for period "${p.periodName}": PKR ${res.totalRecovered.toLocaleString()}`
      );
    }
  }

  return { processedPeriods, appliedTotal };
}
