/**
 * Pure calculation, classification, and aggregation helpers for the 6 Loan & Advance
 * Crystal Reports:
 *   - HR-LON-04: Salary Advance Register
 *   - HR-LON-05: Salary Advance Recovery Report
 *   - HR-LON-06: Loan Settlement Report
 *   - HR-LON-07: Loan Adjustment Report
 *   - HR-LON-08: Skipped Instalment Report
 *   - HR-LON-09: Loan Closure Register
 */

export function toNum(value: unknown): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function matchesDateRange(
  dateStr: string | null | undefined,
  fromDate?: string | null,
  toDate?: string | null
): boolean {
  const hasFrom = Boolean(fromDate && fromDate.trim());
  const hasTo = Boolean(toDate && toDate.trim());
  if (!hasFrom && !hasTo) return true;
  if (!dateStr) return false;
  const iso = String(dateStr).slice(0, 10);
  if (hasFrom && iso < String(fromDate).trim().slice(0, 10)) return false;
  if (hasTo && iso > String(toDate).trim().slice(0, 10)) return false;
  return true;
}

export function daysBetweenIso(fromIso: string | null | undefined, toIso: string): number {
  if (!fromIso) return 0;
  const a = Date.parse(`${String(fromIso).slice(0, 10)}T00:00:00Z`);
  const b = Date.parse(`${String(toIso).slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return 0;
  return Math.floor((b - a) / 86_400_000);
}

export type SkippedInstalmentCategory =
  | 'SUSPENDED'
  | 'OVERDUE'
  | 'PARTIALLY_PAID'
  | 'WAIVED'
  | 'REVERSED'
  | 'CANCELLED';

export interface SuspensionWindow {
  loanId: string;
  startMonth: string;
  endMonth: string;
  requestNumber?: string | null;
  reason?: string | null;
}

export function isMonthWithinRange(
  month: string | null | undefined,
  startMonth: string | null | undefined,
  endMonth: string | null | undefined
): boolean {
  if (!month || !startMonth) return false;
  const m = String(month).slice(0, 7);
  const start = String(startMonth).slice(0, 7);
  const end = String(endMonth || startMonth).slice(0, 7);
  return m >= start && m <= end;
}

export function classifySkippedInstalment(input: {
  loanId: string;
  dueDate: string;
  dueMonth: string;
  status: string;
  totalInstallmentAmount: number;
  paidAmount: number;
  outstandingAmount: number;
  asOfDate: string;
  suspensions?: SuspensionWindow[];
}): {
  category: SkippedInstalmentCategory;
  shortfallAmount: number;
  daysOverdue: number;
  suspensionRef: string | null;
  suspensionReason: string | null;
} | null {
  const statusUpper = String(input.status || '').toUpperCase();
  const total = toNum(input.totalInstallmentAmount);
  const paid = toNum(input.paidAmount);
  const outstanding = toNum(input.outstandingAmount) || Math.max(0, round2(total - paid));
  const dueIso = String(input.dueDate || '').slice(0, 10);
  const asOfIso = String(input.asOfDate || '').slice(0, 10);

  if (statusUpper === 'PAID') return null;

  const matchedSuspension = (input.suspensions || []).find(
    (s) => s.loanId === input.loanId && isMonthWithinRange(input.dueMonth, s.startMonth, s.endMonth)
  );

  if (matchedSuspension) {
    return {
      category: 'SUSPENDED',
      shortfallAmount: round2(outstanding > 0 ? outstanding : total),
      daysOverdue: daysBetweenIso(dueIso, asOfIso),
      suspensionRef: matchedSuspension.requestNumber || null,
      suspensionReason: matchedSuspension.reason || null,
    };
  }

  if (statusUpper === 'WAIVED') {
    return {
      category: 'WAIVED',
      shortfallAmount: round2(outstanding > 0 ? outstanding : Math.max(0, total - paid)),
      daysOverdue: 0,
      suspensionRef: null,
      suspensionReason: null,
    };
  }

  if (statusUpper === 'REVERSED') {
    return {
      category: 'REVERSED',
      shortfallAmount: round2(outstanding > 0 ? outstanding : total),
      daysOverdue: daysBetweenIso(dueIso, asOfIso),
      suspensionRef: null,
      suspensionReason: null,
    };
  }

  if (statusUpper === 'CANCELLED') {
    return {
      category: 'CANCELLED',
      shortfallAmount: round2(outstanding > 0 ? outstanding : total),
      daysOverdue: 0,
      suspensionRef: null,
      suspensionReason: null,
    };
  }

  if (statusUpper === 'PARTIALLY_PAID' && outstanding > 0) {
    return {
      category: 'PARTIALLY_PAID',
      shortfallAmount: round2(outstanding),
      daysOverdue: daysBetweenIso(dueIso, asOfIso),
      suspensionRef: null,
      suspensionReason: null,
    };
  }

  const isPastDue = Boolean(dueIso && asOfIso && dueIso < asOfIso);
  if (
    statusUpper === 'OVERDUE' ||
    ((statusUpper === 'SCHEDULED' || statusUpper === 'DUE') && isPastDue && outstanding > 0)
  ) {
    return {
      category: 'OVERDUE',
      shortfallAmount: round2(outstanding),
      daysOverdue: daysBetweenIso(dueIso, asOfIso),
      suspensionRef: null,
      suspensionReason: null,
    };
  }

  return null;
}

export function resolveLoanClosureMode(input: {
  loanStatus?: string | null;
  settlementType?: string | null;
  totalWaived?: number | null;
}): string {
  const st = String(input.settlementType || '').toUpperCase();
  if (st === 'EARLY_SETTLEMENT') return 'EARLY_SETTLEMENT';
  if (st === 'SEPARATION_SETTLEMENT') return 'SEPARATION_SETTLEMENT';
  if (st === 'WRITE_OFF') return 'WRITE_OFF';
  if (toNum(input.totalWaived) > 0 && st) return st;
  const ls = String(input.loanStatus || '').toUpperCase();
  if (ls === 'SETTLED') return 'EARLY_SETTLEMENT';
  return 'REGULAR_COMPLETION';
}

export function computeSalaryAdvanceRegisterSummary(
  rows: Array<{
    requestedAmount: number;
    approvedAmount: number;
    disbursedAmount: number;
    recoveredAmount: number;
    balanceAmount: number;
    status: string;
  }>
) {
  let totalRequested = 0;
  let totalApproved = 0;
  let totalDisbursed = 0;
  let totalRecovered = 0;
  let totalBalance = 0;
  let pendingCount = 0;
  let activeCount = 0;
  let recoveredCount = 0;

  for (const r of rows) {
    totalRequested += toNum(r.requestedAmount);
    totalApproved += toNum(r.approvedAmount);
    totalDisbursed += toNum(r.disbursedAmount);
    totalRecovered += toNum(r.recoveredAmount);
    totalBalance += toNum(r.balanceAmount);
    const s = String(r.status || '').toUpperCase();
    if (s === 'PENDING' || s === 'APPROVAL_PENDING') pendingCount++;
    else if (s === 'RECOVERED') recoveredCount++;
    else if (s === 'DISBURSED' || s === 'APPROVED' || s === 'PARTIALLY_RECOVERED') activeCount++;
  }

  return {
    totalCount: rows.length,
    pendingCount,
    activeCount,
    recoveredCount,
    totalRequested: round2(totalRequested),
    totalApproved: round2(totalApproved),
    totalDisbursed: round2(totalDisbursed),
    totalRecovered: round2(totalRecovered),
    totalBalance: round2(totalBalance),
  };
}

export function computeSalaryAdvanceRecoverySummary(
  rows: Array<{
    salaryAdvanceId?: string | null;
    totalRecoveredAmount: number;
    remainingBalance: number;
    recoveryType: string;
    status: string;
  }>
) {
  let totalRecovered = 0;
  let payrollRecovered = 0;
  let manualRecovered = 0;
  const distinctBalances = new Map<string, number>();
  let ungroupedBalance = 0;

  for (const r of rows) {
    const amt = toNum(r.totalRecoveredAmount);
    totalRecovered += amt;
    if (String(r.recoveryType || '').toUpperCase() === 'PAYROLL_DEDUCTION') {
      payrollRecovered += amt;
    } else {
      manualRecovered += amt;
    }
    if (r.salaryAdvanceId) {
      if (!distinctBalances.has(r.salaryAdvanceId)) {
        distinctBalances.set(r.salaryAdvanceId, toNum(r.remainingBalance));
      }
    } else {
      ungroupedBalance += toNum(r.remainingBalance);
    }
  }

  let totalRemaining = ungroupedBalance;
  for (const bal of distinctBalances.values()) {
    totalRemaining += bal;
  }

  return {
    totalCount: rows.length,
    totalRecovered: round2(totalRecovered),
    payrollRecovered: round2(payrollRecovered),
    manualRecovered: round2(manualRecovered),
    totalRemainingReported: round2(totalRemaining),
  };
}

export function computeLoanSettlementSummary(
  rows: Array<{
    unpaidPrincipal: number;
    unpaidInterest: number;
    unpaidCharges: number;
    waiverDiscountAmount: number;
    netSettlementAmount: number;
    amountPaid: number;
    settlementType: string;
  }>
) {
  let totalUnpaidPrincipal = 0;
  let totalUnpaidInterest = 0;
  let totalUnpaidCharges = 0;
  let totalWaiver = 0;
  let totalNetSettlement = 0;
  let totalPaid = 0;
  let earlyCount = 0;
  let separationCount = 0;
  let writeOffCount = 0;

  for (const r of rows) {
    totalUnpaidPrincipal += toNum(r.unpaidPrincipal);
    totalUnpaidInterest += toNum(r.unpaidInterest);
    totalUnpaidCharges += toNum(r.unpaidCharges);
    totalWaiver += toNum(r.waiverDiscountAmount);
    totalNetSettlement += toNum(r.netSettlementAmount);
    totalPaid += toNum(r.amountPaid);
    const t = String(r.settlementType || '').toUpperCase();
    if (t === 'EARLY_SETTLEMENT') earlyCount++;
    else if (t === 'SEPARATION_SETTLEMENT') separationCount++;
    else if (t === 'WRITE_OFF') writeOffCount++;
  }

  return {
    totalCount: rows.length,
    earlyCount,
    separationCount,
    writeOffCount,
    totalUnpaidPrincipal: round2(totalUnpaidPrincipal),
    totalUnpaidInterest: round2(totalUnpaidInterest),
    totalUnpaidCharges: round2(totalUnpaidCharges),
    totalWaiver: round2(totalWaiver),
    totalNetSettlement: round2(totalNetSettlement),
    totalPaid: round2(totalPaid),
  };
}

export function computeLoanAdjustmentSummary(
  rows: Array<{
    source: 'ADJUSTMENT' | 'REQUEST';
    amount: number;
    status: string;
    previousBalance: number;
    newBalance: number;
  }>
) {
  let totalAmount = 0;
  let appliedCount = 0;
  let pendingCount = 0;
  let rejectedCount = 0;
  let requestCount = 0;
  let ledgerCount = 0;

  for (const r of rows) {
    totalAmount += toNum(r.amount);
    if (r.source === 'REQUEST') requestCount++;
    else ledgerCount++;
    const s = String(r.status || '').toUpperCase();
    if (s === 'APPLIED' || s === 'APPROVED') appliedCount++;
    else if (s === 'REJECTED') rejectedCount++;
    else pendingCount++;
  }

  return {
    totalCount: rows.length,
    ledgerCount,
    requestCount,
    appliedCount,
    pendingCount,
    rejectedCount,
    totalAmount: round2(totalAmount),
  };
}

export function computeSkippedInstalmentSummary(
  rows: Array<{
    category: SkippedInstalmentCategory;
    totalInstallmentAmount: number;
    paidAmount: number;
    shortfallAmount: number;
  }>
) {
  let totalScheduled = 0;
  let totalPaid = 0;
  let totalShortfall = 0;
  let overdueCount = 0;
  let suspendedCount = 0;
  let partialCount = 0;
  let waivedOrCancelledCount = 0;

  for (const r of rows) {
    totalScheduled += toNum(r.totalInstallmentAmount);
    totalPaid += toNum(r.paidAmount);
    totalShortfall += toNum(r.shortfallAmount);
    if (r.category === 'OVERDUE' || r.category === 'REVERSED') overdueCount++;
    else if (r.category === 'SUSPENDED') suspendedCount++;
    else if (r.category === 'PARTIALLY_PAID') partialCount++;
    else waivedOrCancelledCount++;
  }

  return {
    totalCount: rows.length,
    overdueCount,
    suspendedCount,
    partialCount,
    waivedOrCancelledCount,
    totalScheduled: round2(totalScheduled),
    totalPaid: round2(totalPaid),
    totalShortfall: round2(totalShortfall),
  };
}

export function computeLoanClosureSummary(
  rows: Array<{
    approvedAmount: number;
    totalPayable: number;
    totalRecovered: number;
    totalWaived: number;
    settlementAmount: number;
    closureMode: string;
  }>
) {
  let totalSanctioned = 0;
  let totalPayable = 0;
  let totalRecovered = 0;
  let totalWaived = 0;
  let totalSettlementAmount = 0;
  let regularCount = 0;
  let earlyCount = 0;
  let separationCount = 0;
  let writeOffCount = 0;

  for (const r of rows) {
    totalSanctioned += toNum(r.approvedAmount);
    totalPayable += toNum(r.totalPayable);
    totalRecovered += toNum(r.totalRecovered);
    totalWaived += toNum(r.totalWaived);
    totalSettlementAmount += toNum(r.settlementAmount);
    const m = String(r.closureMode || '').toUpperCase();
    if (m === 'EARLY_SETTLEMENT') earlyCount++;
    else if (m === 'SEPARATION_SETTLEMENT') separationCount++;
    else if (m === 'WRITE_OFF') writeOffCount++;
    else regularCount++;
  }

  return {
    totalCount: rows.length,
    regularCount,
    earlyCount,
    separationCount,
    writeOffCount,
    totalSanctioned: round2(totalSanctioned),
    totalPayable: round2(totalPayable),
    totalRecovered: round2(totalRecovered),
    totalWaived: round2(totalWaived),
    totalSettlementAmount: round2(totalSettlementAmount),
  };
}
