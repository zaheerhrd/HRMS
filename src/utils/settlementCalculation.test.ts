import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSettlementDraftFromRecord,
  normalizeSettlementCalculations,
} from './settlementCalculation';

test('normalizeSettlementCalculations computes totals accurately from CalculateSettlementModal payload', () => {
  const result = normalizeSettlementCalculations({
    basicSalary: 51000,
    grossSalary: 85000,
    salaryPayableUpToLwd: 100,
    leaveEncashmentDays: 5,
    leaveEncashmentAmount: 100,
    overtimePayable: 100,
    gratuityAmount: 100,
    noticePayableByCompany: 100,
    loanOutstandingBalance: 1,
    salaryAdvanceBalance: 1,
    noticeShortfallRecovery: 1,
    assetDamageRecovery: 1,
    taxDeductions: 1,
    status: 'VERIFIED_BY_HR',
  });

  assert.equal(result.totalPayablesAmount, 500);
  assert.equal(result.totalDeductionsAmount, 5);
  assert.equal(result.netSettlementAmount, 495);
  assert.equal(result.status, 'VERIFIED_BY_HR');
});

test('normalizeSettlementCalculations preserves negative recoverable balances and falls back invalid statuses to DRAFT', () => {
  const result = normalizeSettlementCalculations({
    salaryPayableUpToLwd: 1000,
    loanOutstandingBalance: 5000,
    status: 'INVALID_STATUS',
  });

  assert.equal(result.totalPayablesAmount, 1000);
  assert.equal(result.totalDeductionsAmount, 5000);
  assert.equal(result.netSettlementAmount, -4000);
  assert.equal(result.status, 'DRAFT');
});

test('buildSettlementDraftFromRecord maps database columns cleanly to UI modal draft shape', () => {
  const draft = buildSettlementDraftFromRecord({
    basicSalaryRate: '60000.00',
    grossSalaryRate: '100000.00',
    payableDays: 15,
    salaryPayableAmount: '50000.00',
    leaveEncashmentDays: '8.50',
    leaveEncashmentAmount: '28333.33',
    overtimeAmount: '0.00',
    bonusGratuityAmount: '0.00',
    noticePayableAmount: '0.00',
    outstandingLoanDeduction: '12000.00',
    salaryAdvanceDeduction: '0.00',
    noticeShortfallRecovery: '0.00',
    assetDamageRecovery: '2500.00',
    unpaidAbsenceDeduction: '0.00',
    taxDeduction: '3916.67',
  });

  assert.equal(draft.salaryPayableUpToLwd, 50000);
  assert.equal(draft.leaveEncashmentAmount, 28333.33);
  assert.equal(draft.loanOutstandingBalance, 12000);
  assert.equal(draft.assetDamageRecovery, 2500);
  assert.equal(draft.taxDeductions, 3916.67);
  assert.equal(draft.totalPayables, 78333.33);
  assert.equal(draft.totalDeductions, 18416.67);
  assert.equal(draft.netPayable, 59916.66);
});
