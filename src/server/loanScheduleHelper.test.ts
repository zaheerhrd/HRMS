import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBalancedRepaymentSchedulePlan,
  reconcileExistingLoanSchedules,
  capPayrollLoanDeduction,
} from './loanScheduleHelper.ts';

test('Imran Kamal historical loan (33,720 balance @ 16,666/mo) stops at 3 installments totaling exactly 33,720 even when tenure defaults higher', () => {
  const plan = buildBalancedRepaymentSchedulePlan({
    outstandingBalance: 33720,
    installmentAmount: 16666,
    remainingInstallments: 6, // e.g. stale UI default
    startMonth: '2026-07',
  });

  assert.equal(plan.effectiveInstallmentCount, 3);
  assert.deepEqual(
    plan.rows.map((r) => ({
      num: r.installmentNumber,
      month: r.dueMonth,
      amt: r.totalInstallmentAmount,
      bal: r.outstandingAmount,
    })),
    [
      { num: 1, month: '2026-07', amt: 16666, bal: 17054 },
      { num: 2, month: '2026-08', amt: 16666, bal: 388 },
      { num: 3, month: '2026-09', amt: 388, bal: 0 },
    ]
  );

  const totalScheduled = plan.rows.reduce((sum, r) => sum + r.totalInstallmentAmount, 0);
  assert.equal(totalScheduled, 33720);
});

test('reconcileExistingLoanSchedules fixes stale excess schedules (49,998 -> 33,720) and running balances (50,054/33,388/16,722 -> 17,054/388/0)', () => {
  const reconciled = reconcileExistingLoanSchedules({
    outstandingBalance: 33720,
    installmentAmount: 16666,
    loanStatus: 'ACTIVE',
    startMonth: '2026-07',
    schedules: [
      {
        id: 'sch-1',
        installmentNumber: 1,
        dueMonth: '2026-07',
        dueDate: '2026-07-31',
        principalAmount: '16666.00',
        totalInstallmentAmount: '16666.00',
        totalPaidAmount: '0.00',
        outstandingAmount: '50054.00',
        status: 'SCHEDULED',
      },
      {
        id: 'sch-2',
        installmentNumber: 2,
        dueMonth: '2026-08',
        dueDate: '2026-08-31',
        principalAmount: '16666.00',
        totalInstallmentAmount: '16666.00',
        totalPaidAmount: '0.00',
        outstandingAmount: '33388.00',
        status: 'SCHEDULED',
      },
      {
        id: 'sch-3',
        installmentNumber: 3,
        dueMonth: '2026-09',
        dueDate: '2026-09-30',
        principalAmount: '16666.00',
        totalInstallmentAmount: '16666.00',
        totalPaidAmount: '0.00',
        outstandingAmount: '16722.00',
        status: 'SCHEDULED',
      },
    ],
  });

  assert.equal(reconciled.needsSync, true);
  assert.equal(reconciled.deleteIds.length, 0);
  assert.equal(reconciled.inserts.length, 0);
  assert.equal(reconciled.effectiveRemainingInstallments, 3);
  assert.deepEqual(reconciled.updates, [
    {
      id: 'sch-1',
      principalAmount: '16666.00',
      totalInstallmentAmount: '16666.00',
      installmentAmount: '16666.00',
      outstandingAmount: '17054.00',
    },
    {
      id: 'sch-2',
      principalAmount: '16666.00',
      totalInstallmentAmount: '16666.00',
      installmentAmount: '16666.00',
      outstandingAmount: '388.00',
    },
    {
      id: 'sch-3',
      principalAmount: '388.00',
      totalInstallmentAmount: '388.00',
      installmentAmount: '388.00',
      outstandingAmount: '0.00',
    },
  ]);
});

test('reconcileExistingLoanSchedules preserves PAID rows, caps/deletes redundant unpaid rows, and settles closed loans', () => {
  const afterPartial = reconcileExistingLoanSchedules({
    outstandingBalance: 10000,
    installmentAmount: 10000,
    loanStatus: 'ACTIVE',
    startMonth: '2026-07',
    schedules: [
      {
        id: 's1',
        installmentNumber: 1,
        dueMonth: '2026-07',
        dueDate: '2026-07-31',
        principalAmount: '10000.00',
        totalInstallmentAmount: '10000.00',
        totalPaidAmount: '10000.00',
        outstandingAmount: '0.00',
        status: 'PAID',
      },
      {
        id: 's2',
        installmentNumber: 2,
        dueMonth: '2026-08',
        dueDate: '2026-08-31',
        principalAmount: '10000.00',
        totalInstallmentAmount: '10000.00',
        totalPaidAmount: '0.00',
        outstandingAmount: '10000.00',
        status: 'SCHEDULED',
      },
      {
        id: 's3',
        installmentNumber: 3,
        dueMonth: '2026-09',
        dueDate: '2026-09-30',
        principalAmount: '10000.00',
        totalInstallmentAmount: '10000.00',
        totalPaidAmount: '0.00',
        outstandingAmount: '0.00',
        status: 'SCHEDULED',
      },
    ],
  });

  assert.equal(afterPartial.needsSync, true);
  assert.deepEqual(afterPartial.deleteIds, ['s3']);
  assert.equal(afterPartial.updates.length, 1);
  assert.equal(afterPartial.updates[0].id, 's2');
  assert.equal(afterPartial.updates[0].outstandingAmount, '0.00');
  assert.equal(afterPartial.effectiveRemainingInstallments, 1);
});

test('capPayrollLoanDeduction ensures payroll never deducts more than remaining loan balance', () => {
  const month1 = capPayrollLoanDeduction({
    scheduledAmount: 16666,
    paidAmount: 0,
    remainingLoanBalance: 33720,
  });
  assert.deepEqual(month1, { deductionAmount: 16666, remainingAfter: 17054 });

  const month2 = capPayrollLoanDeduction({
    scheduledAmount: 16666,
    paidAmount: 0,
    remainingLoanBalance: month1.remainingAfter,
  });
  assert.deepEqual(month2, { deductionAmount: 16666, remainingAfter: 388 });

  // Even if schedule row #3 still erroneously says 16,666, payroll caps it to 388!
  const month3 = capPayrollLoanDeduction({
    scheduledAmount: 16666,
    paidAmount: 0,
    remainingLoanBalance: month2.remainingAfter,
  });
  assert.deepEqual(month3, { deductionAmount: 388, remainingAfter: 0 });
});

test('buildBalancedRepaymentSchedulePlan handles small tail adjustment when remainingInstallments is explicitly matched', () => {
  // e.g. Zaheer Ishfaq: 20,440 balance, 4,080/mo, 5 installments (4*4080 + 4120 = 20440)
  const plan = buildBalancedRepaymentSchedulePlan({
    outstandingBalance: 20440,
    installmentAmount: 4080,
    remainingInstallments: 5,
    startMonth: '2026-07',
  });
  assert.equal(plan.effectiveInstallmentCount, 5);
  assert.equal(plan.rows[4].totalInstallmentAmount, 4120);
  assert.equal(plan.rows[4].outstandingAmount, 0);
  assert.equal(
    plan.rows.reduce((s, r) => s + r.totalInstallmentAmount, 0),
    20440
  );
});

test('Imran Kamal 2-month combined Last Installment plan (16,666 + 17,054 = 33,720) reconciles and stays stable', () => {
  const plan = buildBalancedRepaymentSchedulePlan({
    outstandingBalance: 33720,
    installmentAmount: 16666,
    remainingInstallments: 2,
    startMonth: '2026-07',
  });

  assert.equal(plan.effectiveInstallmentCount, 2);
  assert.deepEqual(
    plan.rows.map((r) => ({ amt: r.totalInstallmentAmount, bal: r.outstandingAmount })),
    [
      { amt: 16666, bal: 17054 },
      { amt: 17054, bal: 0 },
    ]
  );

  // Reconcile from existing 3 rows (16666 / 16666 / 388) down to 2 rows (16666 / 17054)
  const resized = reconcileExistingLoanSchedules({
    outstandingBalance: 33720,
    installmentAmount: 16666,
    remainingInstallments: 2,
    loanStatus: 'ACTIVE',
    startMonth: '2026-07',
    schedules: [
      {
        id: 'r1',
        installmentNumber: 1,
        dueMonth: '2026-07',
        dueDate: '2026-07-31',
        principalAmount: '16666.00',
        totalInstallmentAmount: '16666.00',
        totalPaidAmount: '0.00',
        outstandingAmount: '17054.00',
        status: 'SCHEDULED',
      },
      {
        id: 'r2',
        installmentNumber: 2,
        dueMonth: '2026-08',
        dueDate: '2026-08-31',
        principalAmount: '16666.00',
        totalInstallmentAmount: '16666.00',
        totalPaidAmount: '0.00',
        outstandingAmount: '388.00',
        status: 'SCHEDULED',
      },
      {
        id: 'r3',
        installmentNumber: 3,
        dueMonth: '2026-09',
        dueDate: '2026-09-30',
        principalAmount: '388.00',
        totalInstallmentAmount: '388.00',
        totalPaidAmount: '0.00',
        outstandingAmount: '0.00',
        status: 'SCHEDULED',
      },
    ],
  });

  assert.equal(resized.needsSync, true);
  assert.deepEqual(resized.deleteIds, ['r3']);
  assert.equal(resized.effectiveRemainingInstallments, 2);
  assert.deepEqual(resized.updates, [
    {
      id: 'r2',
      principalAmount: '17054.00',
      totalInstallmentAmount: '17054.00',
      installmentAmount: '17054.00',
      outstandingAmount: '0.00',
    },
  ]);

  // Subsequent background sync must keep 2 rows and NOT split back into 3 rows
  const stable = reconcileExistingLoanSchedules({
    outstandingBalance: 33720,
    installmentAmount: 16666,
    remainingInstallments: 2,
    loanStatus: 'ACTIVE',
    startMonth: '2026-07',
    schedules: [
      {
        id: 'r1',
        installmentNumber: 1,
        dueMonth: '2026-07',
        dueDate: '2026-07-31',
        principalAmount: '16666.00',
        totalInstallmentAmount: '16666.00',
        totalPaidAmount: '0.00',
        outstandingAmount: '17054.00',
        status: 'SCHEDULED',
      },
      {
        id: 'r2',
        installmentNumber: 2,
        dueMonth: '2026-08',
        dueDate: '2026-08-31',
        principalAmount: '17054.00',
        totalInstallmentAmount: '17054.00',
        totalPaidAmount: '0.00',
        outstandingAmount: '0.00',
        status: 'SCHEDULED',
      },
    ],
  });
  assert.equal(stable.needsSync, false);
  assert.equal(stable.effectiveRemainingInstallments, 2);
});

