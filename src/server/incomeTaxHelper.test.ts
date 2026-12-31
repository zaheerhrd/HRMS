import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEmployeeIncomeTax,
  computeMonthlyIncomeTaxFromAnnualized,
  computeTaxOnAnnualizedIncome,
  DEFAULT_FBR_FY2026_SLABS,
  selectApplicableTaxRule,
  TaxRuleDefinition,
} from './incomeTaxHelper.ts';

test('selectApplicableTaxRule prefers active rule over inactive overlapping date rule and respects explicit UUID', () => {
  const inactiveRuleId = '11111111-1111-4111-8111-111111111111';
  const activeRuleId = '22222222-2222-4222-8222-222222222222';
  const rules: TaxRuleDefinition[] = [
    {
      id: inactiveRuleId,
      taxYearCode: 'FY 2025-26',
      startDate: '2025-07-01',
      endDate: '2027-06-30',
      isActive: false,
      slabs: DEFAULT_FBR_FY2026_SLABS,
    },
    {
      id: activeRuleId,
      taxYearCode: 'FY 2026-27',
      startDate: '2026-07-01',
      endDate: '2027-06-30',
      isActive: true,
      slabs: DEFAULT_FBR_FY2026_SLABS,
    },
  ];

  assert.equal(selectApplicableTaxRule(rules, '2026-10-01')?.id, activeRuleId);
  assert.equal(selectApplicableTaxRule(rules, inactiveRuleId)?.id, inactiveRuleId);
});

test('computes exact FBR FY 2026-27 slab taxes across all 8 brackets including open-ended 99.9M sentinel', () => {
  assert.equal(computeMonthlyIncomeTaxFromAnnualized(50000).monthlyTax, 0);
  assert.equal(computeMonthlyIncomeTaxFromAnnualized(70000).monthlyTax, 200);
  assert.equal(computeMonthlyIncomeTaxFromAnnualized(125000).monthlyTax, 3250);
  assert.equal(computeMonthlyIncomeTaxFromAnnualized(129500).monthlyTax, 3745);
  assert.equal(computeMonthlyIncomeTaxFromAnnualized(250000).monthlyTax, 23000);
  assert.equal(computeMonthlyIncomeTaxFromAnnualized(300000).monthlyTax, 34667);
  assert.equal(computeMonthlyIncomeTaxFromAnnualized(400000).monthlyTax, 62000);
  assert.equal(computeMonthlyIncomeTaxFromAnnualized(500000).monthlyTax, 92000);
  assert.equal(computeMonthlyIncomeTaxFromAnnualized(700000).monthlyTax, 159500);

  const presetWithSentinel = DEFAULT_FBR_FY2026_SLABS.map((s) =>
    s.slabOrder === 8 ? { ...s, maxTaxableIncome: 99900000 } : s
  );
  const executiveTax = computeTaxOnAnnualizedIncome(120000000, presetWithSentinel);
  assert.equal(executiveTax.annualTax, 1424000 + (120000000 - 7000000) * 0.35);
});

test('satisfies the exact 4-row Income Tax Matrix (Formula + Manual Adjustment)', () => {
  const baseInput = {
    proratedGrossNonTaxableAllowances: 0,
    earnedGrossNonRecurringTaxable: 0,
    recurringTaxableOutsideGross: 0,
    nonRecurringTaxableOutsideGross: 0,
    nonModuleOneOffEarnings: 0,
    nonTaxableManualEarnings: 0,
    moduleFuelAllowanceAmount: 0,
    isFuelTaxable: true,
    isFuelRecurring: true,
    enableIncomeTax: true,
    isCashTaxExemptedByPolicy: false,
    effectiveCashExemption: 0,
  };

  const row1 = computeEmployeeIncomeTax({ ...baseInput, earnedGrossSalary: 70000, manualTaxAdjustment: 0 });
  assert.equal(row1.formulaTax, 200);
  assert.equal(row1.combinedTaxDeduction, 200);

  const row2 = computeEmployeeIncomeTax({ ...baseInput, earnedGrossSalary: 70000, manualTaxAdjustment: 100 });
  assert.equal(row2.formulaTax, 200);
  assert.equal(row2.combinedTaxDeduction, 300);

  const row3 = computeEmployeeIncomeTax({ ...baseInput, earnedGrossSalary: 45000, manualTaxAdjustment: 100 });
  assert.equal(row3.formulaTax, 0);
  assert.equal(row3.combinedTaxDeduction, 100);

  const row4 = computeEmployeeIncomeTax({ ...baseInput, earnedGrossSalary: 45000, manualTaxAdjustment: 0 });
  assert.equal(row4.formulaTax, 0);
  assert.equal(row4.combinedTaxDeduction, 0);
});

test('does not reduce taxable earned gross for non-gross exempt allowances and avoids 12x annualizing one-offs', () => {
  const withNonGrossExempt = computeEmployeeIncomeTax({
    earnedGrossSalary: 70000,
    proratedGrossNonTaxableAllowances: 0,
    earnedGrossNonRecurringTaxable: 0,
    recurringTaxableOutsideGross: 0,
    nonRecurringTaxableOutsideGross: 0,
    nonModuleOneOffEarnings: 0,
    nonTaxableManualEarnings: 0,
    moduleFuelAllowanceAmount: 0,
    isFuelTaxable: true,
    isFuelRecurring: true,
    enableIncomeTax: true,
    isCashTaxExemptedByPolicy: false,
    effectiveCashExemption: 0,
    manualTaxAdjustment: 0,
  });
  assert.equal(withNonGrossExempt.baseRecurringMonthlyTaxable, 70000);
  assert.equal(withNonGrossExempt.formulaTax, 200);

  const withGrossNonRecurring = computeEmployeeIncomeTax({
    earnedGrossSalary: 90000,
    proratedGrossNonTaxableAllowances: 0,
    earnedGrossNonRecurringTaxable: 20000,
    recurringTaxableOutsideGross: 0,
    nonRecurringTaxableOutsideGross: 0,
    nonModuleOneOffEarnings: 0,
    nonTaxableManualEarnings: 0,
    moduleFuelAllowanceAmount: 0,
    isFuelTaxable: true,
    isFuelRecurring: true,
    enableIncomeTax: true,
    isCashTaxExemptedByPolicy: false,
    effectiveCashExemption: 0,
    manualTaxAdjustment: 0,
  });
  assert.equal(withGrossNonRecurring.baseRecurringMonthlyTaxable, 70000);
  assert.equal(withGrossNonRecurring.oneOffTaxableAdditions, 20000);
  assert.equal(withGrossNonRecurring.formulaTax, 400);
});

test('supports negative manual Income Tax adjustment to reduce system tax and floors combined tax at zero', () => {
  const baseInput = {
    proratedGrossNonTaxableAllowances: 0,
    earnedGrossNonRecurringTaxable: 0,
    recurringTaxableOutsideGross: 0,
    nonRecurringTaxableOutsideGross: 0,
    nonModuleOneOffEarnings: 0,
    nonTaxableManualEarnings: 0,
    moduleFuelAllowanceAmount: 0,
    isFuelTaxable: true,
    isFuelRecurring: true,
    enableIncomeTax: true,
    isCashTaxExemptedByPolicy: false,
    effectiveCashExemption: 0,
  };

  // System tax 200 with -10 manual adjustment -> 190
  const reduced = computeEmployeeIncomeTax({
    ...baseInput,
    earnedGrossSalary: 70000,
    manualTaxAdjustment: -10,
  });
  assert.equal(reduced.formulaTax, 200);
  assert.equal(reduced.manualTaxAdjustment, -10);
  assert.equal(reduced.combinedTaxDeduction, 190);

  // Over-reduction clamps combined tax cleanly at 0
  const floored = computeEmployeeIncomeTax({
    ...baseInput,
    earnedGrossSalary: 70000,
    manualTaxAdjustment: -500,
  });
  assert.equal(floored.formulaTax, 200);
  assert.equal(floored.combinedTaxDeduction, 0);
});
