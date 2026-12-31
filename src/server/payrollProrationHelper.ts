export interface EarningComponentProrationInput {
  componentCode: string;
  componentName: string;
  amount: number;
  inGrossSalary?: boolean | null;
  isTaxable?: boolean | null;
  isRecurring?: boolean | null;
  isProratable?: boolean | null;
}

export interface ReconciledPackageTotals {
  effectiveGrossSalary: number;
  allowancesTotal: number;
  itemizedGrossTotal: number;
  remainingAllowance: number;
  proratableGrossSalary: number;
  nonProratableGrossAllowances: number;
  proratableNonTaxableAllowances: number;
  fixedNonTaxableAllowances: number;
  proratableGrossNonRecurringTaxable: number;
  fixedGrossNonRecurringTaxable: number;
}

export interface AttendanceDeductionCalculationInput {
  effectiveGrossSalary: number;
  proratableGrossSalary: number;
  nonProratableGrossAllowances: number;
  totalPeriodDays: number;
  lwpDivisor: number;
  totalUnworkedAbsentDays: number;
  lwpDays: number;
  hasAnyPayableService: boolean;
  proratableNonTaxableAllowances: number;
  fixedNonTaxableAllowances: number;
  proratableGrossNonRecurringTaxable?: number;
  fixedGrossNonRecurringTaxable?: number;
}

export interface AttendanceDeductionCalculationResult {
  absentBaseSalary: number;
  lwpBaseSalary: number;
  absentRate: number;
  lwpRate: number;
  absentPenalty: number;
  lwpDeduction: number;
  earnedGrossBeforeLate: number;
  proratedNonTaxableAllowances: number;
  earnedGrossNonRecurringTaxable: number;
}

export const roundPayrollFigure = (val: number | string | undefined | null): number => {
  const n = Number(val);
  if (isNaN(n) || !isFinite(n)) return 0;
  return Math.round(n);
};

/**
 * Reconciles contracted gross salary against itemized earnings and splits
 * gross salary into working-days-linked (proratable) vs fixed (non-proratable) bases.
 *
 * Guarantees that:
 * 1) Adding allowances to an employee salary package never leaves effectiveGrossSalary
 *    lower than Basic + Gross-includable Allowances.
 * 2) Allowances marked `isProratable === false` remain in `nonProratableGrossAllowances`
 *    so they are paid in full when the employee has payable service days.
 * 3) Only allowances inside Gross (`inGrossSalary !== false`) contribute to
 *    `proratableNonTaxableAllowances`, `fixedNonTaxableAllowances`, and
 *    gross non-recurring taxable tracking so outside-gross allowances never subtract from Gross.
 */
export function reconcilePackageAndProrationBases(input: {
  recordedGrossSalary: number;
  basicSalary: number;
  earningComponents: EarningComponentProrationInput[];
}): ReconciledPackageTotals {
  const basic = Math.max(0, roundPayrollFigure(input.basicSalary));
  const recordedGross = Math.max(0, roundPayrollFigure(input.recordedGrossSalary));

  let sumGrossAllowances = 0;
  let sumAllAllowances = 0;
  let proratableAllowances = 0;
  let nonProratableGrossAllowances = 0;
  let proratableNonTaxableAllowances = 0;
  let fixedNonTaxableAllowances = 0;
  let proratableGrossNonRecurringTaxable = 0;
  let fixedGrossNonRecurringTaxable = 0;

  for (const comp of input.earningComponents) {
    const codeUpper = (comp.componentCode || '').toUpperCase().trim();
    if (codeUpper === 'BASIC' || codeUpper === 'GROSS') continue;

    const amt = Math.max(0, roundPayrollFigure(comp.amount));
    if (amt <= 0) continue;

    sumAllAllowances += amt;

    const includedInGross = comp.inGrossSalary !== false;
    const isProratable = comp.isProratable !== false;
    const isTaxable = comp.isTaxable !== false;
    const isRecurring = comp.isRecurring !== false;

    if (includedInGross) {
      sumGrossAllowances += amt;
      if (isProratable) {
        proratableAllowances += amt;
      } else {
        nonProratableGrossAllowances += amt;
      }

      if (!isTaxable) {
        if (isProratable) {
          proratableNonTaxableAllowances += amt;
        } else {
          fixedNonTaxableAllowances += amt;
        }
      } else if (!isRecurring) {
        if (isProratable) {
          proratableGrossNonRecurringTaxable += amt;
        } else {
          fixedGrossNonRecurringTaxable += amt;
        }
      }
    }
  }

  const itemizedGrossTotal = roundPayrollFigure(basic + sumGrossAllowances);
  const effectiveGrossSalary = Math.max(recordedGross, itemizedGrossTotal);
  const remainingAllowance = Math.max(0, roundPayrollFigure(effectiveGrossSalary - itemizedGrossTotal));

  const proratableGrossSalary = roundPayrollFigure(basic + proratableAllowances + remainingAllowance);

  return {
    effectiveGrossSalary,
    allowancesTotal: roundPayrollFigure(sumAllAllowances + remainingAllowance),
    itemizedGrossTotal,
    remainingAllowance,
    proratableGrossSalary,
    nonProratableGrossAllowances: roundPayrollFigure(nonProratableGrossAllowances),
    proratableNonTaxableAllowances: roundPayrollFigure(proratableNonTaxableAllowances),
    fixedNonTaxableAllowances: roundPayrollFigure(fixedNonTaxableAllowances),
    proratableGrossNonRecurringTaxable: roundPayrollFigure(proratableGrossNonRecurringTaxable),
    fixedGrossNonRecurringTaxable: roundPayrollFigure(fixedGrossNonRecurringTaxable),
  };
}

/**
 * Calculates LWP and Absence deductions respecting non-proratable (fixed) allowances.
 * When `hasAnyPayableService` is true (e.g., employee worked 15 days or had paid leave),
 * absence and LWP per-day deductions apply strictly to `proratableGrossSalary`,
 * preserving 100% of `nonProratableGrossAllowances`.
 */
export function calculateAttendanceAndLwpDeductions(
  input: AttendanceDeductionCalculationInput
): AttendanceDeductionCalculationResult {
  const effectiveGross = Math.max(0, roundPayrollFigure(input.effectiveGrossSalary));
  const proratableBase = Math.max(0, roundPayrollFigure(input.proratableGrossSalary));
  const totalPeriodDays = Math.max(1, Number(input.totalPeriodDays) || 30);
  const lwpDivisor = Math.max(1, Number(input.lwpDivisor) || totalPeriodDays);
  const absentDays = Math.max(0, Number(input.totalUnworkedAbsentDays) || 0);
  const lwpDays = Math.max(0, Number(input.lwpDays) || 0);

  const lwpBaseSalary = input.hasAnyPayableService ? proratableBase : effectiveGross;
  const absentBaseSalary = input.hasAnyPayableService ? proratableBase : effectiveGross;

  const lwpRate = lwpBaseSalary / lwpDivisor;
  const absentRate = absentBaseSalary / totalPeriodDays;

  const rawLwpDed = lwpDays > 0 ? roundPayrollFigure(lwpDays * lwpRate) : 0;
  const rawAbsentDed = absentDays > 0 ? roundPayrollFigure(absentDays * absentRate) : 0;

  // Never let working-day deductions eat into fixed non-proratable allowances when employee has payable service
  const capBase = input.hasAnyPayableService ? proratableBase : effectiveGross;
  const lwpDeduction = Math.min(capBase, rawLwpDed);
  const absentPenalty = Math.min(Math.max(0, capBase - lwpDeduction), rawAbsentDed);

  const earnedGrossBeforeLate = Math.max(0, roundPayrollFigure(effectiveGross - absentPenalty - lwpDeduction));
  const proratableGrossNonRec = Math.max(0, roundPayrollFigure(input.proratableGrossNonRecurringTaxable || 0));
  const fixedGrossNonRec = Math.max(0, roundPayrollFigure(input.fixedGrossNonRecurringTaxable || 0));

  let proratedNonTaxableAllowances = 0;
  let earnedGrossNonRecurringTaxable = 0;
  if (input.hasAnyPayableService) {
    const earnedProratable = Math.max(0, proratableBase - absentPenalty - lwpDeduction);
    const prorateRatio = proratableBase > 0 ? Math.min(1.0, earnedProratable / proratableBase) : 1.0;
    proratedNonTaxableAllowances = roundPayrollFigure(
      input.proratableNonTaxableAllowances * prorateRatio + input.fixedNonTaxableAllowances
    );
    earnedGrossNonRecurringTaxable = roundPayrollFigure(
      proratableGrossNonRec * prorateRatio + fixedGrossNonRec
    );
  } else {
    const overallRatio = effectiveGross > 0 ? Math.min(1.0, earnedGrossBeforeLate / effectiveGross) : 0;
    proratedNonTaxableAllowances = roundPayrollFigure(
      (input.proratableNonTaxableAllowances + input.fixedNonTaxableAllowances) * overallRatio
    );
    earnedGrossNonRecurringTaxable = roundPayrollFigure(
      (proratableGrossNonRec + fixedGrossNonRec) * overallRatio
    );
  }

  return {
    absentBaseSalary,
    lwpBaseSalary,
    absentRate,
    lwpRate,
    absentPenalty,
    lwpDeduction,
    earnedGrossBeforeLate,
    proratedNonTaxableAllowances,
    earnedGrossNonRecurringTaxable,
  };
}
