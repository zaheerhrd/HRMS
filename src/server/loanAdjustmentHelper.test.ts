import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLoanAdjustmentInsertValues } from './loanAdjustmentHelper';
import {
  derivePlanFromMonthlyInstallment,
  derivePlanFromRemainingMonths,
  derivePlanFromLastInstallment,
  validateInstallmentScheduleInputs,
} from '../utils/loanInstallmentPlan';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const sampleLoan = {
  id: 'edfa470e-87e3-4d88-a0fc-161afeced84f',
  companyId: '17cb01f6-1d12-4e81-b6e3-1657381ec3c8',
  employeeId: 'c7181b3c-cf48-462c-bec0-8f53be98d2fe',
  outstandingBalance: '100000',
  installmentAmount: '25000',
  remainingInstallments: 4,
  loanStatus: 'ACTIVE',
};

test('buildLoanAdjustmentInsertValues populates explicit UUID id, timestamps, and revised tenure for INSTALLMENT_REVISION', () => {
  const fixedNow = new Date('2026-12-09T11:00:00.000Z');
  const res = buildLoanAdjustmentInsertValues(
    sampleLoan,
    'LAR-2026-0001',
    {
      requestType: 'INSTALLMENT_REVISION',
      initiatedBy: 'EMPLOYEE',
      requestedBy: '81f8a4e3-5588-4d39-8c32-317c062dd258',
      reason: 'Double installment to clear balance faster',
      effectiveMonth: '2026-08',
      proposedInstallment: '50000',
    },
    fixedNow
  );

  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.match(res.values.id, UUID_REGEX);
  assert.equal(res.values.createdAt.toISOString(), '2026-12-09T11:00:00.000Z');
  assert.equal(res.values.updatedAt.toISOString(), '2026-12-09T11:00:00.000Z');
  assert.equal(res.values.currentInstallment, '25000');
  assert.equal(res.values.proposedInstallment, '50000');
  assert.equal(res.values.currentTenureMonths, 4);
  assert.equal(res.values.revisedTenureMonths, 2);
  assert.equal(res.values.newOutstandingBalance, '100000');
  assert.equal(res.values.status, 'PENDING');
});

test('buildLoanAdjustmentInsertValues validates FULL_SETTLEMENT and ADDITIONAL_PAYMENT boundaries', () => {
  const full = buildLoanAdjustmentInsertValues(sampleLoan, 'LAR-2026-0002', {
    requestType: 'FULL_SETTLEMENT',
    reason: 'Early settlement via bank transfer',
    paymentMethod: 'BANK_TRANSFER',
  });
  assert.equal(full.ok, true);
  if (full.ok) {
    assert.match(full.values.id, UUID_REGEX);
    assert.equal(full.values.paymentAmount, '100000');
    assert.equal(full.values.newOutstandingBalance, '0');
    assert.equal(full.values.revisedTenureMonths, 0);
  }

  const invalidPartial = buildLoanAdjustmentInsertValues(sampleLoan, 'LAR-2026-0003', {
    requestType: 'ADDITIONAL_PAYMENT',
    reason: 'Pay entire balance',
    paymentAmount: '100000',
  });
  assert.equal(invalidPartial.ok, false);
});

test('Flexible installment planner handles Imran Kamal (33,720 @ 2 months -> 16,666 + 17,054) and arbitrary amounts', () => {
  // User enters arbitrary monthly amounts like 12546, 16660, 47814
  assert.deepEqual(derivePlanFromMonthlyInstallment(33720, 12546), {
    monthlyInstallment: 12546,
    remainingMonths: 3,
    lastInstallment: 8628,
  });
  assert.deepEqual(derivePlanFromMonthlyInstallment(33720, 47814), {
    monthlyInstallment: 47814,
    remainingMonths: 1,
    lastInstallment: 33720,
  });

  // User sets Remaining Months = 2 while Monthly Installment = 16666 -> folds 388 into Last Installment = 17,054
  assert.deepEqual(derivePlanFromRemainingMonths(33720, 16666, 2), {
    monthlyInstallment: 16666,
    remainingMonths: 2,
    lastInstallment: 17054,
  });

  // User edits Last Installment directly to 17054 for 2 months -> solves Monthly Installment = 16666
  const fromLast = derivePlanFromLastInstallment(33720, 2, 17054);
  assert.equal(fromLast.valid, true);
  assert.equal(fromLast.monthlyInstallment, 16666);

  // Adjustment request builder saves exact 2-month plan cleanly
  const imranLoan = {
    ...sampleLoan,
    outstandingBalance: '33720',
    installmentAmount: '16666',
    remainingInstallments: 3,
  };
  const rev = buildLoanAdjustmentInsertValues(imranLoan, 'LAR-2026-0099', {
    requestType: 'INSTALLMENT_REVISION',
    reason: 'Fold 388 tail into month 2',
    proposedInstallment: 16666,
    revisedTenureMonths: 2,
    lastInstallmentAmount: 17054,
  });
  assert.equal(rev.ok, true);
  if (rev.ok) {
    assert.equal(rev.values.proposedInstallment, '16666');
    assert.equal(rev.values.revisedTenureMonths, 2);
  }

  // Rejects mismatched last installment total
  const badCheck = validateInstallmentScheduleInputs({
    balance: 33720,
    monthlyInstallment: 16666,
    remainingMonths: 2,
    lastInstallment: 15000,
  });
  assert.equal(badCheck.ok, false);
});

