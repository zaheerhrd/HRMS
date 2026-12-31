export interface SchedulePlanRow {
  installmentNumber: number;
  dueMonth: string;
  dueDate: string;
  principalAmount: number;
  interestAmount: number;
  totalInstallmentAmount: number;
  outstandingAmount: number;
}

export interface ExistingScheduleInput {
  id: string;
  installmentNumber: number;
  dueMonth: string | null;
  dueDate: string | null;
  principalAmount: string | number | null;
  interestAmount?: string | number | null;
  totalInstallmentAmount: string | number | null;
  totalPaidAmount?: string | number | null;
  paidAmount?: string | number | null;
  outstandingAmount: string | number | null;
  status: string | null;
}

export interface ScheduleUpdatePatch {
  id: string;
  principalAmount: string;
  totalInstallmentAmount: string;
  installmentAmount: string;
  outstandingAmount: string;
  status?: string;
}

export function roundLoanAmount(val: string | number | null | undefined): number {
  const num = typeof val === 'number' ? val : parseFloat(String(val ?? '0'));
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100) / 100;
}

export function shiftLoanYearMonth(yearMonth: string, monthsToAdd: number): string {
  const parts = String(yearMonth || '').split('-');
  const y = parseInt(parts[0] || '', 10);
  const m = parseInt(parts[1] || '', 10);
  if (!Number.isFinite(y) || !Number.isFinite(m)) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }
  const totalMonths = y * 12 + (m - 1) + monthsToAdd;
  const newY = Math.floor(totalMonths / 12);
  const newM = (totalMonths % 12) + 1;
  return `${newY}-${String(newM).padStart(2, '0')}`;
}

export function getLastDayOfLoanMonth(yearMonth: string): string {
  const [yStr, mStr] = String(yearMonth || '').split('-');
  const y = parseInt(yStr || '', 10);
  const m = parseInt(mStr || '', 10);
  if (!Number.isFinite(y) || !Number.isFinite(m)) {
    return new Date().toISOString().slice(0, 10);
  }
  const lastDay = new Date(y, m, 0).getDate();
  return `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
}

/**
 * Builds a balanced repayment schedule whose total installment amounts ALWAYS equal
 * the loan's outstandingBalance (never over-recovering on stale or oversized tenures).
 */
export function buildBalancedRepaymentSchedulePlan(params: {
  outstandingBalance: string | number;
  installmentAmount?: string | number | null;
  remainingInstallments?: number | null;
  startMonth: string;
  paidInstallmentsCount?: number;
}): {
  rows: SchedulePlanRow[];
  effectiveInstallmentCount: number;
  effectiveInstallmentAmount: number;
} {
  const balance = Math.max(0, roundLoanAmount(params.outstandingBalance));
  if (balance <= 0.005) {
    return {
      rows: [],
      effectiveInstallmentCount: 0,
      effectiveInstallmentAmount: 0,
    };
  }

  let instAmt = Math.max(0, roundLoanAmount(params.installmentAmount));
  let remCount = Math.max(0, Math.floor(Number(params.remainingInstallments || 0)));

  if (instAmt > 0) {
    const minMonthsForInst = Math.max(1, Math.ceil((balance - 0.005) / instAmt));
    if (remCount <= 0) {
      remCount = minMonthsForInst;
    } else if (remCount > minMonthsForInst) {
      // Never generate extra installments after the balance is already paid off
      remCount = minMonthsForInst;
    } else if (remCount < minMonthsForInst) {
      // Allow explicit shorter tenure (combining remainder into Last Installment, e.g. 2 months: 16,666 + 17,054)
      // as long as the preceding (remCount - 1) regular installments do not already cover/exceed the balance.
      if (remCount > 1 && instAmt * (remCount - 1) >= balance - 0.005) {
        remCount = minMonthsForInst;
      }
    }
  } else {
    remCount = remCount > 0 ? remCount : 12;
    instAmt = roundLoanAmount(balance / remCount);
  }

  const paidOffset = Math.max(0, Math.floor(Number(params.paidInstallmentsCount || 0)));
  const rows: SchedulePlanRow[] = [];
  let runningBal = balance;

  for (let i = 1; i <= remCount && runningBal > 0.005; i++) {
    const dueMonth = shiftLoanYearMonth(params.startMonth, i - 1);
    const dueDate = getLastDayOfLoanMonth(dueMonth);
    const currentAmount =
      i === remCount
        ? roundLoanAmount(runningBal)
        : roundLoanAmount(Math.min(runningBal, instAmt));

    if (currentAmount <= 0.005) break;

    runningBal = Math.max(0, roundLoanAmount(runningBal - currentAmount));

    rows.push({
      installmentNumber: paidOffset + i,
      dueMonth,
      dueDate,
      principalAmount: currentAmount,
      interestAmount: 0,
      totalInstallmentAmount: currentAmount,
      outstandingAmount: runningBal,
    });
  }

  return {
    rows,
    effectiveInstallmentCount: rows.length,
    effectiveInstallmentAmount: instAmt,
  };
}

const SETTLED_SCHEDULE_STATUSES = new Set(['PAID', 'WAIVED', 'CANCELLED', 'REVERSED']);

/**
 * Reconciles existing unpaid repayment schedules against the loan's authoritative
 * outstandingBalance so future payroll runs never over-deduct (e.g. after prepayments,
 * adjustments, waivers, or opening-balance edits).
 */
export function reconcileExistingLoanSchedules(params: {
  outstandingBalance: string | number;
  installmentAmount?: string | number | null;
  remainingInstallments?: number | null;
  loanStatus?: string | null;
  schedules: ExistingScheduleInput[];
  startMonth: string;
}): {
  needsSync: boolean;
  updates: ScheduleUpdatePatch[];
  deleteIds: string[];
  inserts: SchedulePlanRow[];
  effectiveRemainingInstallments: number;
  nextDueDate: string | null;
  nextDueAmount: number;
} {
  const sorted = [...params.schedules].sort((a, b) => a.installmentNumber - b.installmentNumber);
  const unpaidRows = sorted.filter(
    (s) => !SETTLED_SCHEDULE_STATUSES.has(String(s.status || 'SCHEDULED').toUpperCase())
  );

  const loanStatusUpper = String(params.loanStatus || 'ACTIVE').toUpperCase();
  const loanBalance = Math.max(0, roundLoanAmount(params.outstandingBalance));
  const isClosedLoan =
    loanStatusUpper === 'SETTLED' ||
    loanStatusUpper === 'CLOSED' ||
    loanStatusUpper === 'CANCELLED' ||
    loanStatusUpper === 'REJECTED' ||
    loanBalance <= 0.005;

  const updates: ScheduleUpdatePatch[] = [];
  const deleteIds: string[] = [];
  const inserts: SchedulePlanRow[] = [];

  if (isClosedLoan) {
    for (const row of unpaidRows) {
      const paidOnRow = roundLoanAmount(row.totalPaidAmount ?? row.paidAmount ?? 0);
      if (paidOnRow > 0.005) {
        updates.push({
          id: row.id,
          principalAmount: paidOnRow.toFixed(2),
          totalInstallmentAmount: paidOnRow.toFixed(2),
          installmentAmount: paidOnRow.toFixed(2),
          outstandingAmount: '0.00',
          status: 'PAID',
        });
      } else {
        updates.push({
          id: row.id,
          principalAmount: roundLoanAmount(row.principalAmount).toFixed(2),
          totalInstallmentAmount: roundLoanAmount(row.totalInstallmentAmount).toFixed(2),
          installmentAmount: roundLoanAmount(row.totalInstallmentAmount).toFixed(2),
          outstandingAmount: '0.00',
          status: 'WAIVED',
        });
      }
    }
    return {
      needsSync: updates.length > 0,
      updates,
      deleteIds,
      inserts,
      effectiveRemainingInstallments: 0,
      nextDueDate: null,
      nextDueAmount: 0,
    };
  }

  if (unpaidRows.length === 0) {
    // Let caller generate from scratch via buildBalancedRepaymentSchedulePlan
    return {
      needsSync: false,
      updates,
      deleteIds,
      inserts,
      effectiveRemainingInstallments: 0,
      nextDueDate: null,
      nextDueAmount: 0,
    };
  }

  const configuredInst = Math.max(0, roundLoanAmount(params.installmentAmount));
  const firstRowAmt = Math.max(0, roundLoanAmount(unpaidRows[0]?.totalInstallmentAmount));
  const unitInst = configuredInst > 0 ? configuredInst : (firstRowAmt > 0 ? firstRowAmt : loanBalance);

  const minMonthsForInst = unitInst > 0 ? Math.max(1, Math.ceil((loanBalance - 0.005) / unitInst)) : unpaidRows.length;
  const requestedRem = Math.max(0, Math.floor(Number(params.remainingInstallments || 0)));
  const targetRemainingCount =
    requestedRem > 0 &&
    requestedRem < minMonthsForInst &&
    (requestedRem === 1 || unitInst * (requestedRem - 1) < loanBalance - 0.005)
      ? requestedRem
      : null;

  let remainingToAllocate = loanBalance;
  let runningBal = loanBalance;
  const keptRows: Array<{
    dueMonth: string;
    dueDate: string;
    unpaidShare: number;
    totalInstallment: number;
  }> = [];

  for (let i = 0; i < unpaidRows.length; i++) {
    const row = unpaidRows[i];
    const paidOnRow = Math.max(0, roundLoanAmount(row.totalPaidAmount ?? row.paidAmount ?? 0));
    const currentTotal = roundLoanAmount(row.totalInstallmentAmount);
    const currentOut = roundLoanAmount(row.outstandingAmount);

    if (remainingToAllocate <= 0.005) {
      if (paidOnRow > 0.005) {
        if (
          Math.abs(currentTotal - paidOnRow) > 0.01 ||
          Math.abs(currentOut) > 0.01 ||
          String(row.status).toUpperCase() !== 'PAID'
        ) {
          updates.push({
            id: row.id,
            principalAmount: paidOnRow.toFixed(2),
            totalInstallmentAmount: paidOnRow.toFixed(2),
            installmentAmount: paidOnRow.toFixed(2),
            outstandingAmount: '0.00',
            status: 'PAID',
          });
        }
      } else {
        deleteIds.push(row.id);
      }
      continue;
    }

    const isDesignatedLastRow =
      targetRemainingCount !== null && keptRows.length + 1 === targetRemainingCount;

    const maxNewForRow =
      paidOnRow > 0.005
        ? Math.max(0, roundLoanAmount(unitInst - paidOnRow))
        : unitInst;

    const targetUnpaidShare = isDesignatedLastRow
      ? roundLoanAmount(remainingToAllocate)
      : maxNewForRow > 0.005
      ? roundLoanAmount(Math.min(remainingToAllocate, maxNewForRow))
      : roundLoanAmount(Math.min(remainingToAllocate, unitInst));

    const newTotalForRow = roundLoanAmount(paidOnRow + targetUnpaidShare);
    remainingToAllocate = Math.max(0, roundLoanAmount(remainingToAllocate - targetUnpaidShare));
    runningBal = Math.max(0, roundLoanAmount(runningBal - targetUnpaidShare));

    const resolvedMonth = row.dueMonth || params.startMonth;
    const resolvedDate = row.dueDate || getLastDayOfLoanMonth(resolvedMonth);
    keptRows.push({
      dueMonth: resolvedMonth,
      dueDate: resolvedDate,
      unpaidShare: targetUnpaidShare,
      totalInstallment: newTotalForRow,
    });

    if (
      Math.abs(currentTotal - newTotalForRow) > 0.01 ||
      Math.abs(roundLoanAmount(row.principalAmount) - newTotalForRow) > 0.01 ||
      Math.abs(currentOut - runningBal) > 0.01
    ) {
      updates.push({
        id: row.id,
        principalAmount: newTotalForRow.toFixed(2),
        totalInstallmentAmount: newTotalForRow.toFixed(2),
        installmentAmount: newTotalForRow.toFixed(2),
        outstandingAmount: runningBal.toFixed(2),
      });
    }
  }

  // If existing unpaid rows couldn't cover the full loanBalance (e.g. balance increased or tenure too short),
  // append tail installments starting after the last unpaid row.
  if (remainingToAllocate > 0.005) {
    const lastRow = unpaidRows[unpaidRows.length - 1];
    const lastInstNum = Math.max(...sorted.map((s) => s.installmentNumber), 0);
    const tailStartMonth = lastRow?.dueMonth
      ? shiftLoanYearMonth(lastRow.dueMonth, 1)
      : params.startMonth;

    const tailRemainingMonths =
      targetRemainingCount !== null
        ? Math.max(1, targetRemainingCount - keptRows.length)
        : 0;

    const tailPlan = buildBalancedRepaymentSchedulePlan({
      outstandingBalance: remainingToAllocate,
      installmentAmount: unitInst,
      remainingInstallments: tailRemainingMonths,
      startMonth: tailStartMonth,
      paidInstallmentsCount: lastInstNum,
    });

    for (const tailRow of tailPlan.rows) {
      inserts.push(tailRow);
      keptRows.push({
        dueMonth: tailRow.dueMonth,
        dueDate: tailRow.dueDate,
        unpaidShare: tailRow.totalInstallmentAmount,
        totalInstallment: tailRow.totalInstallmentAmount,
      });
    }
  }

  const needsSync = updates.length > 0 || deleteIds.length > 0 || inserts.length > 0;
  const firstKept = keptRows[0] || null;

  return {
    needsSync,
    updates,
    deleteIds,
    inserts,
    effectiveRemainingInstallments: keptRows.length,
    nextDueDate: firstKept ? firstKept.dueDate : null,
    nextDueAmount: firstKept ? firstKept.unpaidShare : 0,
  };
}

/**
 * Caps a payroll installment deduction by both the unpaid schedule remainder and the
 * loan's remaining outstanding balance so payroll can never over-recover a loan.
 */
export function capPayrollLoanDeduction(params: {
  scheduledAmount: string | number;
  paidAmount?: string | number | null;
  remainingLoanBalance: string | number;
}): {
  deductionAmount: number;
  remainingAfter: number;
} {
  const scheduled = Math.max(0, roundLoanAmount(params.scheduledAmount));
  const paid = Math.max(0, roundLoanAmount(params.paidAmount));
  const unpaidOnRow = Math.max(0, roundLoanAmount(scheduled - paid));
  const availBalance = Math.max(0, roundLoanAmount(params.remainingLoanBalance));
  const deductionAmount = Math.max(0, roundLoanAmount(Math.min(unpaidOnRow, availBalance)));
  const remainingAfter = Math.max(0, roundLoanAmount(availBalance - deductionAmount));
  return { deductionAmount, remainingAfter };
}
