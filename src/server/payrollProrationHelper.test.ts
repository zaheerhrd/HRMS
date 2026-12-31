import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAttendanceAndLwpDeductions,
  reconcilePackageAndProrationBases,
} from './payrollProrationHelper.ts';

describe('Payroll Proration & Allowance Gross Reconciliation', () => {
  it('reconciles grossSalary upward when a recurring allowance (Mobile Allowance) was added above recorded grossSalary', () => {
    const pkg = reconcilePackageAndProrationBases({
      recordedGrossSalary: 43500,
      basicSalary: 26100,
      earningComponents: [
        { componentCode: 'HRA', componentName: 'House Rent Allowance', amount: 13050, inGrossSalary: true, isProratable: true, isTaxable: true },
        { componentCode: 'UTIL', componentName: 'Utilities Allowance', amount: 4350, inGrossSalary: true, isProratable: true, isTaxable: true },
        { componentCode: 'MOBILE', componentName: 'Mobile Allowance', amount: 1000, inGrossSalary: true, isProratable: false, isTaxable: true },
      ],
    });

    assert.equal(pkg.effectiveGrossSalary, 44500);
    assert.equal(pkg.allowancesTotal, 18400);
    assert.equal(pkg.proratableGrossSalary, 43500);
    assert.equal(pkg.nonProratableGrossAllowances, 1000);
    assert.equal(pkg.remainingAllowance, 0);
  });

  it('pays non-proratable allowance in full when employee has 2 absent days in a 31-day month', () => {
    const pkg = reconcilePackageAndProrationBases({
      recordedGrossSalary: 43500,
      basicSalary: 26100,
      earningComponents: [
        { componentCode: 'HRA', componentName: 'House Rent Allowance', amount: 13050, inGrossSalary: true, isProratable: true },
        { componentCode: 'UTIL', componentName: 'Utilities Allowance', amount: 4350, inGrossSalary: true, isProratable: true },
        { componentCode: 'MOBILE', componentName: 'Mobile Allowance', amount: 1000, inGrossSalary: true, isProratable: false },
      ],
    });

    const ded = calculateAttendanceAndLwpDeductions({
      effectiveGrossSalary: pkg.effectiveGrossSalary,
      proratableGrossSalary: pkg.proratableGrossSalary,
      nonProratableGrossAllowances: pkg.nonProratableGrossAllowances,
      totalPeriodDays: 31,
      lwpDivisor: 31,
      totalUnworkedAbsentDays: 2,
      lwpDays: 0,
      hasAnyPayableService: true,
      proratableNonTaxableAllowances: pkg.proratableNonTaxableAllowances,
      fixedNonTaxableAllowances: pkg.fixedNonTaxableAllowances,
    });

    assert.equal(ded.absentBaseSalary, 43500);
    assert.equal(ded.absentPenalty, 2806); // round(43500 / 31 * 2) = 2806
    assert.equal(ded.earnedGrossBeforeLate, 41694); // 44500 - 2806 = 41694 (includes full Rs. 1,000 mobile allowance)
  });

  it('pays non-proratable allowance in FULL amount when employee works only 15 days out of 30', () => {
    const pkg = reconcilePackageAndProrationBases({
      recordedGrossSalary: 44500,
      basicSalary: 26100,
      earningComponents: [
        { componentCode: 'HRA', componentName: 'House Rent Allowance', amount: 13050, inGrossSalary: true, isProratable: true, isTaxable: false },
        { componentCode: 'UTIL', componentName: 'Utilities Allowance', amount: 4350, inGrossSalary: true, isProratable: true, isTaxable: true },
        { componentCode: 'MOBILE', componentName: 'Mobile Allowance', amount: 1000, inGrossSalary: true, isProratable: false, isTaxable: false },
      ],
    });

    const ded = calculateAttendanceAndLwpDeductions({
      effectiveGrossSalary: pkg.effectiveGrossSalary,
      proratableGrossSalary: pkg.proratableGrossSalary,
      nonProratableGrossAllowances: pkg.nonProratableGrossAllowances,
      totalPeriodDays: 30,
      lwpDivisor: 30,
      totalUnworkedAbsentDays: 15,
      lwpDays: 0,
      hasAnyPayableService: true,
      proratableNonTaxableAllowances: pkg.proratableNonTaxableAllowances,
      fixedNonTaxableAllowances: pkg.fixedNonTaxableAllowances,
    });

    // 43,500 / 30 * 15 = 21,750 deducted; 21,750 earned prorated + 1,000 Mobile Allowance = 22,750
    assert.equal(ded.absentPenalty, 21750);
    assert.equal(ded.earnedGrossBeforeLate, 22750);
    // HRA (13050) prorated 50% = 6525 + Mobile Allowance (1000) full = 7525
    assert.equal(ded.proratedNonTaxableAllowances, 7525);
  });

  it('withholds full salary including non-proratable allowances when employee has zero payable days', () => {
    const ded = calculateAttendanceAndLwpDeductions({
      effectiveGrossSalary: 44500,
      proratableGrossSalary: 43500,
      nonProratableGrossAllowances: 1000,
      totalPeriodDays: 30,
      lwpDivisor: 30,
      totalUnworkedAbsentDays: 30,
      lwpDays: 0,
      hasAnyPayableService: false,
      proratableNonTaxableAllowances: 0,
      fixedNonTaxableAllowances: 0,
    });

    assert.equal(ded.absentPenalty, 44500);
    assert.equal(ded.earnedGrossBeforeLate, 0);
  });

  it('excludes non-gross tax-exempt allowances from proratableNonTaxableAllowances and tracks gross non-recurring taxable allowances', () => {
    const pkg = reconcilePackageAndProrationBases({
      recordedGrossSalary: 70000,
      basicSalary: 50000,
      earningComponents: [
        { componentCode: 'HRA', componentName: 'House Rent', amount: 15000, inGrossSalary: true, isProratable: true, isTaxable: true, isRecurring: true },
        { componentCode: 'SPECIAL_BONUS', componentName: 'One-Time Spot Allowance', amount: 5000, inGrossSalary: true, isProratable: false, isTaxable: true, isRecurring: false },
        { componentCode: 'EDU_FEE', componentName: 'Education Fee', amount: 10000, inGrossSalary: false, isProratable: false, isTaxable: false, isRecurring: true },
      ],
    });

    assert.equal(pkg.effectiveGrossSalary, 70000);
    assert.equal(pkg.proratableNonTaxableAllowances, 0);
    assert.equal(pkg.fixedNonTaxableAllowances, 0);
    assert.equal(pkg.fixedGrossNonRecurringTaxable, 5000);
  });
});
