import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifySkippedInstalment,
  computeLoanAdjustmentSummary,
  computeLoanClosureSummary,
  computeLoanSettlementSummary,
  computeSalaryAdvanceRecoverySummary,
  computeSalaryAdvanceRegisterSummary,
  computeSkippedInstalmentSummary,
  daysBetweenIso,
  isMonthWithinRange,
  matchesDateRange,
  resolveLoanClosureMode,
} from './loanReportsHelper';

test('matchesDateRange and daysBetweenIso handle inclusive ranges and overdue counts', () => {
  assert.equal(matchesDateRange('2026-06-15', '2026-06-01', '2026-06-30'), true);
  assert.equal(matchesDateRange('2026-05-31', '2026-06-01', '2026-06-30'), false);
  assert.equal(matchesDateRange(null, '2026-06-01', '2026-06-30'), false);
  assert.equal(matchesDateRange(null, '', ''), true);
  assert.equal(daysBetweenIso('2026-06-01', '2026-06-16'), 15);
  assert.equal(daysBetweenIso('2026-06-20', '2026-06-16'), 0);
  assert.equal(isMonthWithinRange('2026-05', '2026-04', '2026-06'), true);
  assert.equal(isMonthWithinRange('2026-07', '2026-04', '2026-06'), false);
});

test('classifySkippedInstalment distinguishes suspended, overdue, partial, waived, and paid rows', () => {
  assert.equal(
    classifySkippedInstalment({
      loanId: 'L1',
      dueDate: '2026-05-01',
      dueMonth: '2026-05',
      status: 'PAID',
      totalInstallmentAmount: 10000,
      paidAmount: 10000,
      outstandingAmount: 0,
      asOfDate: '2026-06-15',
    }),
    null
  );

  const suspended = classifySkippedInstalment({
    loanId: 'L1',
    dueDate: '2026-05-01',
    dueMonth: '2026-05',
    status: 'OVERDUE',
    totalInstallmentAmount: 10000,
    paidAmount: 0,
    outstandingAmount: 10000,
    asOfDate: '2026-06-15',
    suspensions: [
      { loanId: 'L1', startMonth: '2026-05', endMonth: '2026-06', requestNumber: 'ADJ-001', reason: 'Medical' },
    ],
  });
  assert.equal(suspended?.category, 'SUSPENDED');
  assert.equal(suspended?.suspensionRef, 'ADJ-001');
  assert.equal(suspended?.shortfallAmount, 10000);

  const overdue = classifySkippedInstalment({
    loanId: 'L2',
    dueDate: '2026-05-01',
    dueMonth: '2026-05',
    status: 'SCHEDULED',
    totalInstallmentAmount: 12000,
    paidAmount: 0,
    outstandingAmount: 12000,
    asOfDate: '2026-05-11',
  });
  assert.equal(overdue?.category, 'OVERDUE');
  assert.equal(overdue?.daysOverdue, 10);

  const partial = classifySkippedInstalment({
    loanId: 'L3',
    dueDate: '2026-05-01',
    dueMonth: '2026-05',
    status: 'PARTIALLY_PAID',
    totalInstallmentAmount: 15000,
    paidAmount: 5000,
    outstandingAmount: 10000,
    asOfDate: '2026-05-15',
  });
  assert.equal(partial?.category, 'PARTIALLY_PAID');
  assert.equal(partial?.shortfallAmount, 10000);

  const waived = classifySkippedInstalment({
    loanId: 'L4',
    dueDate: '2026-05-01',
    dueMonth: '2026-05',
    status: 'WAIVED',
    totalInstallmentAmount: 8000,
    paidAmount: 0,
    outstandingAmount: 8000,
    asOfDate: '2026-06-01',
  });
  assert.equal(waived?.category, 'WAIVED');
  assert.equal(waived?.daysOverdue, 0);

  assert.equal(
    classifySkippedInstalment({
      loanId: 'L5',
      dueDate: '2026-12-01',
      dueMonth: '2026-12',
      status: 'SCHEDULED',
      totalInstallmentAmount: 10000,
      paidAmount: 0,
      outstandingAmount: 10000,
      asOfDate: '2026-06-01',
    }),
    null
  );
});

test('summary helpers aggregate totals, deduplicate advance balances, and classify statuses accurately', () => {
  const adv = computeSalaryAdvanceRegisterSummary([
    { requestedAmount: 20000, approvedAmount: 20000, disbursedAmount: 20000, recoveredAmount: 20000, balanceAmount: 0, status: 'RECOVERED' },
    { requestedAmount: 15000, approvedAmount: 10000, disbursedAmount: 10000, recoveredAmount: 2500, balanceAmount: 7500, status: 'PARTIALLY_RECOVERED' },
    { requestedAmount: 5000, approvedAmount: 0, disbursedAmount: 0, recoveredAmount: 0, balanceAmount: 5000, status: 'PENDING' },
  ]);
  assert.equal(adv.totalCount, 3);
  assert.equal(adv.totalRequested, 40000);
  assert.equal(adv.totalRecovered, 22500);
  assert.equal(adv.totalBalance, 12500);
  assert.equal(adv.pendingCount, 1);
  assert.equal(adv.activeCount, 1);
  assert.equal(adv.recoveredCount, 1);

  const rec = computeSalaryAdvanceRecoverySummary([
    { salaryAdvanceId: 'A1', totalRecoveredAmount: 10000, remainingBalance: 5000, recoveryType: 'PAYROLL_DEDUCTION', status: 'POSTED' },
    { salaryAdvanceId: 'A1', totalRecoveredAmount: 5000, remainingBalance: 5000, recoveryType: 'CASH', status: 'POSTED' },
    { salaryAdvanceId: 'A2', totalRecoveredAmount: 2000, remainingBalance: 3000, recoveryType: 'PAYROLL_DEDUCTION', status: 'POSTED' },
  ]);
  assert.equal(rec.totalRecovered, 17000);
  assert.equal(rec.payrollRecovered, 12000);
  assert.equal(rec.manualRecovered, 5000);
  assert.equal(rec.totalRemainingReported, 8000);

  const set = computeLoanSettlementSummary([
    { unpaidPrincipal: 50000, unpaidInterest: 2000, unpaidCharges: 500, waiverDiscountAmount: 2500, netSettlementAmount: 50000, amountPaid: 50000, settlementType: 'EARLY_SETTLEMENT' },
    { unpaidPrincipal: 30000, unpaidInterest: 0, unpaidCharges: 0, waiverDiscountAmount: 0, netSettlementAmount: 30000, amountPaid: 30000, settlementType: 'SEPARATION_SETTLEMENT' },
  ]);
  assert.equal(set.totalPaid, 80000);
  assert.equal(set.totalWaiver, 2500);
  assert.equal(set.earlyCount, 1);
  assert.equal(set.separationCount, 1);

  const adj = computeLoanAdjustmentSummary([
    { source: 'ADJUSTMENT', amount: 10000, status: 'APPLIED', previousBalance: 50000, newBalance: 40000 },
    { source: 'REQUEST', amount: 5000, status: 'PENDING', previousBalance: 40000, newBalance: 35000 },
  ]);
  assert.equal(adj.ledgerCount, 1);
  assert.equal(adj.requestCount, 1);
  assert.equal(adj.appliedCount, 1);
  assert.equal(adj.pendingCount, 1);
  assert.equal(adj.totalAmount, 15000);

  const skp = computeSkippedInstalmentSummary([
    { category: 'OVERDUE', totalInstallmentAmount: 10000, paidAmount: 0, shortfallAmount: 10000 },
    { category: 'SUSPENDED', totalInstallmentAmount: 10000, paidAmount: 0, shortfallAmount: 10000 },
    { category: 'PARTIALLY_PAID', totalInstallmentAmount: 10000, paidAmount: 4000, shortfallAmount: 6000 },
  ]);
  assert.equal(skp.overdueCount, 1);
  assert.equal(skp.suspendedCount, 1);
  assert.equal(skp.partialCount, 1);
  assert.equal(skp.totalShortfall, 26000);

  assert.equal(resolveLoanClosureMode({ loanStatus: 'CLOSED', settlementType: null }), 'REGULAR_COMPLETION');
  assert.equal(resolveLoanClosureMode({ loanStatus: 'SETTLED', settlementType: 'SEPARATION_SETTLEMENT' }), 'SEPARATION_SETTLEMENT');

  const cls = computeLoanClosureSummary([
    { approvedAmount: 100000, totalPayable: 100000, totalRecovered: 100000, totalWaived: 0, settlementAmount: 0, closureMode: 'REGULAR_COMPLETION' },
    { approvedAmount: 50000, totalPayable: 50000, totalRecovered: 45000, totalWaived: 5000, settlementAmount: 20000, closureMode: 'EARLY_SETTLEMENT' },
  ]);
  assert.equal(cls.totalCount, 2);
  assert.equal(cls.regularCount, 1);
  assert.equal(cls.earlyCount, 1);
  assert.equal(cls.totalWaived, 5000);
});
