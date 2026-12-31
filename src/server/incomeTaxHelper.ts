export interface TaxSlabDefinition {
  id?: string;
  slabOrder: number;
  minTaxableIncome: string | number;
  maxTaxableIncome: string | number | null;
  fixedTaxAmount: string | number;
  taxRatePercent: string | number;
  description?: string | null;
}

export interface TaxRuleDefinition {
  id: string;
  taxYearCode: string;
  description?: string | null;
  startDate: string;
  endDate: string;
  isActive: boolean;
  slabs?: TaxSlabDefinition[];
}

export interface AnnualizedTaxResult {
  annualTax: number;
  slabApplied: string;
  effectiveRatePct: number;
  ruleUsed?: { id: string; taxYearCode: string; description: string | null };
}

export interface MonthlyTaxResult extends AnnualizedTaxResult {
  monthlyTax: number;
}

export interface MonthlyTaxableBasesInput {
  earnedGrossSalary: number;
  proratedGrossNonTaxableAllowances: number;
  earnedGrossNonRecurringTaxable: number;
  recurringTaxableOutsideGross: number;
  nonRecurringTaxableOutsideGross: number;
  nonModuleOneOffEarnings: number;
  nonTaxableManualEarnings: number;
  moduleFuelAllowanceAmount: number;
  isFuelTaxable: boolean;
  isFuelRecurring: boolean;
}

export interface MonthlyTaxableBasesResult {
  baseRecurringMonthlyTaxable: number;
  oneOffTaxableAdditions: number;
  totalMonthlyTaxable: number;
  moduleFuelRecurringTaxable: number;
  moduleFuelNonRecurringTaxable: number;
  moduleFuelNonTaxable: number;
}

export interface EmployeeIncomeTaxInput extends MonthlyTaxableBasesInput {
  enableIncomeTax: boolean;
  isCashTaxExemptedByPolicy: boolean;
  effectiveCashExemption: number;
  taxExemptApprovalRef?: string | null;
  manualTaxAdjustment: number;
  taxRuleIdOrDate?: string;
  rules?: TaxRuleDefinition[];
}

export interface EmployeeIncomeTaxResult extends MonthlyTaxableBasesResult {
  taxableIncomeBeforeExemption: number;
  approvedTaxExemptAmount: number;
  finalTaxableIncome: number;
  taxExemptionAudit: string;
  formulaTax: number;
  manualTaxAdjustment: number;
  combinedTaxDeduction: number;
  marginalOneOffTax: number;
  baseRecurringMonthlyAfterExempt: number;
  annualizedRecurring: number;
  oneOffTaxableAfterExempt: number;
  slabApplied: string;
  ruleUsed?: { id: string; taxYearCode: string; description: string | null };
}

export const roundTaxFigure = (val: number | string | undefined | null): number => {
  const n = Number(val);
  if (isNaN(n) || !isFinite(n)) return 0;
  return Math.round(n);
};

// Complete FBR Pakistan Salaried Tax Slabs (FY 2026-27 schedule matching StatutoryComplianceView preset)
export const DEFAULT_FBR_FY2026_SLABS: TaxSlabDefinition[] = [
  {
    slabOrder: 1,
    minTaxableIncome: 0,
    maxTaxableIncome: 600000,
    fixedTaxAmount: 0,
    taxRatePercent: 0,
    description: 'Where taxable income does not exceed PKR 600,000 (0% Tax)',
  },
  {
    slabOrder: 2,
    minTaxableIncome: 600001,
    maxTaxableIncome: 1200000,
    fixedTaxAmount: 0,
    taxRatePercent: 1.0,
    description: 'PKR 600,001 to 1,200,000 (1% of amount exceeding PKR 600,000)',
  },
  {
    slabOrder: 3,
    minTaxableIncome: 1200001,
    maxTaxableIncome: 2200000,
    fixedTaxAmount: 6000,
    taxRatePercent: 11.0,
    description: 'PKR 1,200,001 to 2,200,000 (PKR 6,000 + 11% of amount exceeding PKR 1,200,000)',
  },
  {
    slabOrder: 4,
    minTaxableIncome: 2200001,
    maxTaxableIncome: 3200000,
    fixedTaxAmount: 116000,
    taxRatePercent: 20.0,
    description: 'PKR 2,200,001 to 3,200,000 (PKR 116,000 + 20% of amount exceeding PKR 2,200,000)',
  },
  {
    slabOrder: 5,
    minTaxableIncome: 3200001,
    maxTaxableIncome: 4100000,
    fixedTaxAmount: 316000,
    taxRatePercent: 25.0,
    description: 'PKR 3,200,001 to 4,100,000 (PKR 316,000 + 25% of amount exceeding PKR 3,200,000)',
  },
  {
    slabOrder: 6,
    minTaxableIncome: 4100001,
    maxTaxableIncome: 5600000,
    fixedTaxAmount: 541000,
    taxRatePercent: 29.0,
    description: 'PKR 4,100,001 to 5,600,000 (PKR 541,000 + 29% of amount exceeding PKR 4,100,000)',
  },
  {
    slabOrder: 7,
    minTaxableIncome: 5600001,
    maxTaxableIncome: 7000000,
    fixedTaxAmount: 976000,
    taxRatePercent: 32.0,
    description: 'PKR 5,600,001 to 7,000,000 (PKR 976,000 + 32% of amount exceeding PKR 5,600,000)',
  },
  {
    slabOrder: 8,
    minTaxableIncome: 7000001,
    maxTaxableIncome: null,
    fixedTaxAmount: 1424000,
    taxRatePercent: 35.0,
    description: 'Exceeding PKR 7,000,000 (PKR 1,424,000 + 35% of amount exceeding PKR 7,000,000)',
  },
];

const OPEN_ENDED_SENTINEL_MIN = 99900000;

/**
 * Deterministically selects the applicable FBR Tax Rule.
 * Priority:
 * 1) Explicit UUID match (used by Tax Simulator for previewing a specific fiscal year rule)
 * 2) Active rule matching period date -> any rule matching period date (latest startDate first)
 * 3) Currently active rule (latest startDate first)
 * 4) Latest rule overall by startDate descending
 */
export function selectApplicableTaxRule(
  rules: TaxRuleDefinition[],
  taxRuleIdOrDate?: string
): TaxRuleDefinition | null {
  if (!Array.isArray(rules) || rules.length === 0) return null;

  const trimmed = String(taxRuleIdOrDate || '').trim();
  if (trimmed.length === 36 && trimmed.includes('-')) {
    const byId = rules.find((r) => r.id === trimmed);
    if (byId) return byId;
  }

  const byStartDesc = [...rules].sort((a, b) =>
    String(b.startDate || '').localeCompare(String(a.startDate || ''))
  );

  if (trimmed && !trimmed.includes('undefined') && !trimmed.includes('null')) {
    const dateStr = trimmed.substring(0, 10);
    const matchingDate = byStartDesc.filter(
      (r) => String(r.startDate || '').substring(0, 10) <= dateStr && String(r.endDate || '').substring(0, 10) >= dateStr
    );
    if (matchingDate.length > 0) {
      return matchingDate.find((r) => r.isActive) || matchingDate[0];
    }
  }

  const activeRule = byStartDesc.find((r) => r.isActive);
  if (activeRule) return activeRule;

  return byStartDesc[0] || null;
}

export function computeTaxOnAnnualizedIncome(
  annualizedInput: number,
  slabsInput?: TaxSlabDefinition[],
  ruleMeta?: { id: string; taxYearCode: string; description?: string | null }
): AnnualizedTaxResult {
  const annualized = Math.max(0, Number(annualizedInput) || 0);
  if (annualized <= 0) {
    return { annualTax: 0, slabApplied: 'Zero income', effectiveRatePct: 0 };
  }

  const rawSlabs = Array.isArray(slabsInput) && slabsInput.length > 0 ? slabsInput : DEFAULT_FBR_FY2026_SLABS;
  const sortedSlabs = [...rawSlabs].sort((a, b) => Number(a.slabOrder || 0) - Number(b.slabOrder || 0));

  for (let i = 0; i < sortedSlabs.length; i++) {
    const slab = sortedSlabs[i];
    const rawMin = Number(slab.minTaxableIncome || 0);
    const isLastSlab = i === sortedSlabs.length - 1;
    const rawMax =
      slab.maxTaxableIncome !== null &&
      slab.maxTaxableIncome !== undefined &&
      slab.maxTaxableIncome !== ''
        ? Number(slab.maxTaxableIncome)
        : Infinity;
    const max = isLastSlab && rawMax >= OPEN_ENDED_SENTINEL_MIN ? Infinity : rawMax;

    const minExceedingBase = rawMin > 0 && rawMin % 10 === 1 ? rawMin - 1 : rawMin;
    const matchesRange =
      rawMin === 0 ? annualized <= max : annualized > minExceedingBase && annualized <= max;

    if (matchesRange) {
      const taxableOverMin = Math.max(0, annualized - minExceedingBase);
      const ratePct = Number(slab.taxRatePercent || 0) / 100;
      const fixed = Number(slab.fixedTaxAmount || 0);
      const annualTax = roundTaxFigure(fixed + taxableOverMin * ratePct);
      const effectiveRate = annualized > 0 ? Math.round((annualTax / annualized) * 10000) / 100 : 0;

      return {
        annualTax,
        slabApplied:
          slab.description ||
          `Slab ${slab.slabOrder}: PKR ${fixed.toLocaleString()} + ${slab.taxRatePercent}% of amount exceeding PKR ${minExceedingBase.toLocaleString()}`,
        effectiveRatePct: effectiveRate,
        ...(ruleMeta
          ? {
              ruleUsed: {
                id: ruleMeta.id,
                taxYearCode: ruleMeta.taxYearCode,
                description: ruleMeta.description ?? null,
              },
            }
          : {}),
      };
    }
  }

  return {
    annualTax: 0,
    slabApplied: 'Exempt under minimum threshold (PKR 600,000/yr)',
    effectiveRatePct: 0,
    ...(ruleMeta
      ? {
          ruleUsed: {
            id: ruleMeta.id,
            taxYearCode: ruleMeta.taxYearCode,
            description: ruleMeta.description ?? null,
          },
        }
      : {}),
  };
}

export function computeMonthlyIncomeTaxFromAnnualized(
  monthlyTaxableIncome: number,
  slabsInput?: TaxSlabDefinition[],
  ruleMeta?: { id: string; taxYearCode: string; description?: string | null }
): MonthlyTaxResult {
  if (monthlyTaxableIncome <= 0) {
    return { annualTax: 0, monthlyTax: 0, slabApplied: 'Zero income', effectiveRatePct: 0 };
  }
  const annualized = monthlyTaxableIncome * 12;
  const res = computeTaxOnAnnualizedIncome(annualized, slabsInput, ruleMeta);
  return {
    ...res,
    monthlyTax: roundTaxFigure(res.annualTax / 12),
  };
}

export function computeMonthlyTaxableBases(input: MonthlyTaxableBasesInput): MonthlyTaxableBasesResult {
  const fuelAmt = Math.max(0, roundTaxFigure(input.moduleFuelAllowanceAmount));
  let moduleFuelRecurringTaxable = 0;
  let moduleFuelNonRecurringTaxable = 0;
  let moduleFuelNonTaxable = 0;

  if (fuelAmt > 0) {
    if (input.isFuelTaxable) {
      if (input.isFuelRecurring) {
        moduleFuelRecurringTaxable = fuelAmt;
      } else {
        moduleFuelNonRecurringTaxable = fuelAmt;
      }
    } else {
      moduleFuelNonTaxable = fuelAmt;
    }
  }

  const baseRecurringMonthlyTaxable = Math.max(
    0,
    roundTaxFigure(
      Math.max(0, input.earnedGrossSalary) -
        Math.max(0, input.proratedGrossNonTaxableAllowances) -
        Math.max(0, input.earnedGrossNonRecurringTaxable) +
        Math.max(0, input.recurringTaxableOutsideGross) +
        moduleFuelRecurringTaxable
    )
  );

  const taxableManualAndOneOff = Math.max(
    0,
    roundTaxFigure(Math.max(0, input.nonModuleOneOffEarnings) - Math.max(0, input.nonTaxableManualEarnings))
  );

  const oneOffTaxableAdditions = Math.max(
    0,
    roundTaxFigure(
      Math.max(0, input.earnedGrossNonRecurringTaxable) +
        Math.max(0, input.nonRecurringTaxableOutsideGross) +
        moduleFuelNonRecurringTaxable +
        taxableManualAndOneOff
    )
  );

  const totalMonthlyTaxable = roundTaxFigure(baseRecurringMonthlyTaxable + oneOffTaxableAdditions);

  return {
    baseRecurringMonthlyTaxable,
    oneOffTaxableAdditions,
    totalMonthlyTaxable,
    moduleFuelRecurringTaxable,
    moduleFuelNonRecurringTaxable,
    moduleFuelNonTaxable,
  };
}

export function computeEmployeeIncomeTax(input: EmployeeIncomeTaxInput): EmployeeIncomeTaxResult {
  const bases = computeMonthlyTaxableBases(input);
  const taxableIncomeBeforeExemption = bases.totalMonthlyTaxable;
  const manualTaxAdjustment = roundTaxFigure(input.manualTaxAdjustment);

  const matchedRule = input.rules ? selectApplicableTaxRule(input.rules, input.taxRuleIdOrDate) : null;
  const slabs = matchedRule?.slabs && matchedRule.slabs.length > 0 ? matchedRule.slabs : DEFAULT_FBR_FY2026_SLABS;
  const ruleMeta = matchedRule
    ? { id: matchedRule.id, taxYearCode: matchedRule.taxYearCode, description: matchedRule.description ?? null }
    : undefined;

  let approvedTaxExemptAmount = 0;
  let finalTaxableIncome = bases.totalMonthlyTaxable;
  let taxExemptionAudit = 'No tax exemption configured or applicable.';
  let formulaTax = 0;
  let marginalOneOffTax = 0;
  let baseRecurringMonthlyAfterExempt = bases.baseRecurringMonthlyTaxable;
  let oneOffTaxableAfterExempt = bases.oneOffTaxableAdditions;
  let annualizedRecurring = Math.max(0, roundTaxFigure(baseRecurringMonthlyAfterExempt * 12));
  let slabApplied = 'Zero income';
  let ruleUsed = ruleMeta
    ? { id: ruleMeta.id, taxYearCode: ruleMeta.taxYearCode, description: ruleMeta.description ?? null }
    : undefined;

  if (input.isCashTaxExemptedByPolicy) {
    approvedTaxExemptAmount = bases.totalMonthlyTaxable;
    finalTaxableIncome = 0;
    baseRecurringMonthlyAfterExempt = 0;
    oneOffTaxableAfterExempt = 0;
    annualizedRecurring = 0;
    formulaTax = 0;
    slabApplied = 'Exempt (Cash Policy)';
    taxExemptionAudit =
      'Exempt under Payroll Policy: Salary Disbursement / Payment Method is "Cash" (Income Tax excluded).';
  } else {
    const effectiveCashExemption = Math.max(0, roundTaxFigure(input.effectiveCashExemption));
    if (effectiveCashExemption > 0) {
      approvedTaxExemptAmount = roundTaxFigure(Math.min(effectiveCashExemption, bases.totalMonthlyTaxable));
      taxExemptionAudit = `Tax-Exempt Cash Salary: Rs.${approvedTaxExemptAmount.toLocaleString()} deducted from monthly taxable salary base${
        input.taxExemptApprovalRef ? ` (Ref: ${input.taxExemptApprovalRef})` : ''
      }.`;
    }

    finalTaxableIncome = Math.max(0, roundTaxFigure(bases.totalMonthlyTaxable - approvedTaxExemptAmount));
    const exemptUsedOnRecurring = Math.min(bases.baseRecurringMonthlyTaxable, approvedTaxExemptAmount);
    const remainingExemptForOneOff = Math.max(0, approvedTaxExemptAmount - exemptUsedOnRecurring);

    baseRecurringMonthlyAfterExempt = Math.max(
      0,
      roundTaxFigure(bases.baseRecurringMonthlyTaxable - exemptUsedOnRecurring)
    );
    oneOffTaxableAfterExempt = Math.max(
      0,
      roundTaxFigure(bases.oneOffTaxableAdditions - remainingExemptForOneOff)
    );
    annualizedRecurring = Math.max(0, roundTaxFigure(baseRecurringMonthlyAfterExempt * 12));

    if (input.enableIncomeTax) {
      const baseTaxRes = computeMonthlyIncomeTaxFromAnnualized(
        baseRecurringMonthlyAfterExempt,
        slabs,
        ruleMeta
      );
      slabApplied = baseTaxRes.slabApplied;
      ruleUsed = baseTaxRes.ruleUsed || ruleUsed;

      if (oneOffTaxableAfterExempt > 0) {
        const totalAnnualized = Math.max(0, annualizedRecurring + oneOffTaxableAfterExempt);
        const totalAnnualTaxRes = computeTaxOnAnnualizedIncome(totalAnnualized, slabs, ruleMeta);
        marginalOneOffTax = Math.max(0, roundTaxFigure(totalAnnualTaxRes.annualTax - baseTaxRes.annualTax));
        formulaTax = roundTaxFigure(baseTaxRes.monthlyTax + marginalOneOffTax);
        slabApplied = totalAnnualTaxRes.slabApplied;
        ruleUsed = totalAnnualTaxRes.ruleUsed || ruleUsed;
      } else {
        formulaTax = roundTaxFigure(baseTaxRes.monthlyTax);
      }
    } else {
      slabApplied = 'Income Tax Disabled';
    }
  }

  const combinedTaxDeduction = Math.max(0, roundTaxFigure(formulaTax + manualTaxAdjustment));

  return {
    ...bases,
    taxableIncomeBeforeExemption,
    approvedTaxExemptAmount,
    finalTaxableIncome,
    taxExemptionAudit,
    formulaTax,
    manualTaxAdjustment,
    combinedTaxDeduction,
    marginalOneOffTax,
    baseRecurringMonthlyAfterExempt,
    annualizedRecurring,
    oneOffTaxableAfterExempt,
    slabApplied,
    ruleUsed,
  };
}
