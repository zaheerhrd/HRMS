import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatAdjustmentAmountDisplay,
  formatAdjustmentSummaryTotal,
  formatPayrollDeductionCell,
} from './payrollDisplayFormatters';

test('formatAdjustmentAmountDisplay omits + and - prefixes for standard positive adjustments', () => {
  const earning = formatAdjustmentAmountDisplay('EARNING', 5275);
  assert.equal(earning.text, 'Rs. 5,275.00');
  assert.equal(earning.colorClass, 'text-emerald-700');
  assert.equal(earning.subLabel, null);

  const deduction = formatAdjustmentAmountDisplay('DEDUCTION', 2700);
  assert.equal(deduction.text, 'Rs. 2,700.00');
  assert.equal(deduction.colorClass, 'text-rose-700');
  assert.equal(deduction.subLabel, null);
});

test('formatAdjustmentAmountDisplay preserves negative value display without extra narration', () => {
  const negDed = formatAdjustmentAmountDisplay('DEDUCTION', -10);
  assert.equal(negDed.text, 'Rs. -10.00');
  assert.equal(negDed.colorClass, 'text-emerald-700');
  assert.equal(negDed.subLabel, null);
});

test('formatAdjustmentSummaryTotal and formatPayrollDeductionCell omit redundant +/- signs', () => {
  assert.equal(formatAdjustmentSummaryTotal(5275), 'Rs. 5,275');
  assert.equal(formatAdjustmentSummaryTotal(-10), 'Rs. -10');
  assert.equal(formatPayrollDeductionCell(56142), '56,142');
  assert.equal(formatPayrollDeductionCell(56142, 'PKR '), 'PKR 56,142');
  assert.equal(formatPayrollDeductionCell(56142, 'Rs. '), 'Rs. 56,142');
});
