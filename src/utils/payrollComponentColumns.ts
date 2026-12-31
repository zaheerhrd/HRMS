export interface SystemSalaryComponentDef {
  id?: string;
  componentCode: string;
  componentName: string;
  componentType: string;
  status?: string | null;
}

export interface PayrollItemizedComponent {
  componentId?: string | null;
  componentCode?: string | null;
  componentName?: string | null;
  componentType?: string | null;
  sourceModule?: string | null;
  amount?: number | string | null;
}

export interface PayrollComponentColumn {
  key: string;
  code: string;
  label: string;
  componentId?: string;
  getter: (row: any) => number;
}

const norm = (val: string | null | undefined): string =>
  String(val || '').toUpperCase().trim();

const EXCLUDED_EARNING_CODES = new Set([
  'BASIC',
  'OVERTIME',
  'OT',
  'BONUS',
  'INCENTIVE',
  'COMMISSION',
  'ARREARS',
  'GROSS',
  'GROSS_SALARY',
]);

const GENERIC_ALLOWANCE_CODES = new Set([
  'OTHER',
  'OTHER_ALLOW',
  'OTHER_ALLOWANCE',
  'OTHER_ALLOWANCES',
]);

const GENERIC_DEDUCTION_CODES = new Set([
  'OTHER_DED',
  'OTHER_DEDUCTION',
  'OTHER_DEDUCTIONS',
  'OTHER',
  'ADJ_DED',
]);

const HIDDEN_WHEN_EMPTY_DEDUCTION_CODES = new Set([
  'ADJ_DED',
]);

export const isTaxComponentRef = (c: { componentCode?: string | null; componentName?: string | null }): boolean => {
  const code = norm(c.componentCode);
  const name = norm(c.componentName);
  const compactCode = code.replace(/[^A-Z0-9]/g, '');
  const compactName = name.replace(/[^A-Z0-9]/g, '');
  return (
    code === 'TAX' ||
    code === 'INCOME_TAX' ||
    code === 'INCOMETAX' ||
    code === 'INC_TAX' ||
    code === 'IT_DED' ||
    code === 'FBR_TAX' ||
    code === 'WITHHOLDING_TAX' ||
    code === 'WHT' ||
    code === 'I_TAX' ||
    code === 'MANUAL_TAX' ||
    code === 'TAX_ADJUSTMENT' ||
    compactCode === 'INCOMETAX' ||
    compactCode === 'ITAX' ||
    name === 'TAX' ||
    compactName === 'INCOMETAX' ||
    compactName === 'ITAX' ||
    name.includes('INCOME TAX') ||
    name.includes('TAX DEDUCTION') ||
    name.includes('FBR WITHHOLDING') ||
    name.includes('WITHHOLDING TAX') ||
    name.includes('FBR TAX') ||
    name.includes('TAX ADJUSTMENT')
  );
};

export const isEobiComponentRef = (c: { componentCode?: string | null; componentName?: string | null }): boolean => {
  const code = norm(c.componentCode);
  const name = norm(c.componentName);
  return code.includes('EOBI') || name.includes('EOBI');
};

export const isPessiComponentRef = (c: { componentCode?: string | null; componentName?: string | null }): boolean => {
  const code = norm(c.componentCode);
  const name = norm(c.componentName);
  return (
    code.includes('PESSI') ||
    code.includes('SESSI') ||
    name.includes('PESSI') ||
    name.includes('SESSI') ||
    name.includes('SOCIAL SECURITY')
  );
};

export const isAttendanceDeductionRef = (c: { componentCode?: string | null }): boolean => {
  const code = norm(c.componentCode);
  return code === 'ATT_DED' || code === 'ABSENT_DED' || code === 'LATE_DED';
};

export const isLwpDeductionRef = (c: { componentCode?: string | null; componentName?: string | null }): boolean => {
  const code = norm(c.componentCode);
  const name = norm(c.componentName);
  return code === 'LWP_DED' || name.includes('LEAVE WITHOUT PAY');
};

export const isLoanDeductionRef = (c: { componentCode?: string | null }): boolean => {
  const code = norm(c.componentCode);
  return code === 'LOAN_DED' || code === 'LOAN_DED_SUSP' || code === 'SALARY_ADVANCE_DED';
};

export const isFuelComponentRef = (c: { componentCode?: string | null; componentName?: string | null }): boolean => {
  const code = norm(c.componentCode);
  const name = norm(c.componentName);
  return (
    code === 'FUEL_ALLOWANCE' ||
    code === 'FUEL' ||
    code === 'FUEL_ALW' ||
    name === 'FUEL ALLOWANCE'
  );
};

type CanonicalAllowanceBucket = 'HRA' | 'MED' | 'CONV' | 'UTIL' | 'SPEC' | 'FUEL';

const detectCanonicalAllowanceBucket = (c: {
  componentCode?: string | null;
  componentName?: string | null;
}): CanonicalAllowanceBucket | null => {
  const code = norm(c.componentCode);
  const name = norm(c.componentName);
  if (code === 'HRA' || name.includes('HOUSE RENT')) return 'HRA';
  if (code === 'MED' || name.includes('MEDICAL')) return 'MED';
  if (code === 'CONV' || name.includes('CONVEYANCE')) return 'CONV';
  if (code === 'UTIL' || name.includes('UTILITY') || name.includes('UTILITIES')) return 'UTIL';
  if (code === 'SPEC' || name.includes('SPECIAL')) return 'SPEC';
  if (isFuelComponentRef(c)) return 'FUEL';
  return null;
};

const CANONICAL_ALLOWANCE_FALLBACK_FIELD: Record<CanonicalAllowanceBucket, string> = {
  HRA: 'hraAllowance',
  MED: 'medicalAllowance',
  CONV: 'conveyanceAllowance',
  UTIL: 'utilityAllowance',
  SPEC: 'specialAllowance',
  FUEL: 'fuelAllowance',
};

const getItemizedList = (row: any): PayrollItemizedComponent[] =>
  Array.isArray(row?.components) ? row.components : [];

function componentMatchesDef(
  item: PayrollItemizedComponent,
  def: { id?: string; componentCode?: string | null; componentName?: string | null }
): boolean {
  if (def.id && item.componentId && item.componentId === def.id) return true;
  const itemCode = norm(item.componentCode);
  const defCode = norm(def.componentCode);
  if (defCode && itemCode && itemCode === defCode) return true;
  const itemName = norm(item.componentName);
  const defName = norm(def.componentName);
  if (defName && itemName && itemName === defName) return true;
  return false;
}

export const isOvertimeComponentRef = (c: {
  componentCode?: string | null;
  componentName?: string | null;
}): boolean => {
  const code = norm(c.componentCode);
  const name = norm(c.componentName);
  return (
    code === 'OVERTIME' ||
    code === 'OT' ||
    code === 'OT_PAY' ||
    code === 'OVERTIME_PAY' ||
    name.includes('OVERTIME')
  );
};

export type ManualEarningAdjustmentBucket = 'OVERTIME' | 'BONUS_ARREARS' | 'ALLOWANCE';

export function classifyManualEarningAdjustment(c: {
  componentCode?: string | null;
  componentName?: string | null;
}): ManualEarningAdjustmentBucket {
  if (isOvertimeComponentRef(c)) return 'OVERTIME';
  const code = norm(c.componentCode);
  const name = norm(c.componentName);
  if (
    code === 'BONUS' ||
    code === 'INCENTIVE' ||
    code === 'COMMISSION' ||
    code === 'ARREARS' ||
    name.includes('BONUS') ||
    name.includes('INCENTIVE') ||
    name.includes('COMMISSION') ||
    name.includes('ARREAR')
  ) {
    return 'BONUS_ARREARS';
  }
  return 'ALLOWANCE';
}

export type ManualDeductionAdjustmentBucket = 'INCOME_TAX' | 'OTHER_DEDUCTION';

export function classifyManualDeductionAdjustment(c: {
  componentCode?: string | null;
  componentName?: string | null;
}): ManualDeductionAdjustmentBucket {
  if (isTaxComponentRef(c)) return 'INCOME_TAX';
  return 'OTHER_DEDUCTION';
}

export function combineIncomeTaxDeductions(params: {
  formulaTax: number;
  manualTaxAdjustment: number;
}): {
  formulaTax: number;
  manualTaxAdjustment: number;
  combinedTax: number;
} {
  const formulaTax = Math.max(0, Math.round(Number(params.formulaTax || 0)));
  const manualTaxAdjustment = Math.round(Number(params.manualTaxAdjustment || 0));
  return {
    formulaTax,
    manualTaxAdjustment,
    combinedTax: Math.max(0, Math.round(formulaTax + manualTaxAdjustment)),
  };
}

export function getLegacyUnroutedManualOvertimeAmount(emp: any): number {
  const rawOtherEarnings = Number(emp?.otherEarnings || 0);
  if (rawOtherEarnings <= 0) return 0;

  const comps = getItemizedList(emp);
  const manualOtItems = comps
    .filter(
      (c) =>
        norm(c.componentType) === 'EARNING' &&
        norm(c.sourceModule) === 'MANUAL_ADJUSTMENT' &&
        isOvertimeComponentRef(c)
    )
    .reduce((sum, c) => sum + Number(c.amount || 0), 0);

  if (manualOtItems <= 0) return 0;

  const nonOtManualEarnings = comps
    .filter(
      (c) =>
        norm(c.componentType) === 'EARNING' &&
        norm(c.sourceModule) === 'MANUAL_ADJUSTMENT' &&
        !isOvertimeComponentRef(c) &&
        norm(c.componentCode) !== 'BASIC'
    )
    .reduce((sum, c) => sum + Number(c.amount || 0), 0);

  const remainingOtherAfterNonOt = Math.max(0, Math.round(rawOtherEarnings - nonOtManualEarnings));
  return Math.min(Math.round(manualOtItems), remainingOtherAfterNonOt);
}

export function getOvertimeAmountIncludingItemizedAdjustments(emp: any): number {
  const baseOvertime = Number(emp?.overtimeAmount || 0);
  const legacyManualOt = getLegacyUnroutedManualOvertimeAmount(emp);
  return baseOvertime + legacyManualOt;
}

export function getGrossEarningsDisplayAmount(emp: any): number {
  const totalEarnings = Number(emp?.totalEarnings || 0);
  if (totalEarnings > 0) return totalEarnings;
  return (
    Number(emp?.grossSalary || 0) +
    Number(emp?.overtimeAmount || 0) +
    Number(emp?.bonusAmount || 0) +
    Number(emp?.incentiveAmount || 0) +
    Number(emp?.commissionAmount || 0) +
    Number(emp?.arrearsAmount || 0) +
    Number(emp?.otherEarnings || 0)
  );
}

export function getBonusArrearsExcludingItemizedAdjustments(emp: any): number {
  const baseBonusArrears =
    Number(emp?.bonusAmount || 0) +
    Number(emp?.incentiveAmount || 0) +
    Number(emp?.commissionAmount || 0) +
    Number(emp?.arrearsAmount || 0);
  const rawOtherEarnings = Number(emp?.otherEarnings || 0);
  if (rawOtherEarnings <= 0) return baseBonusArrears;

  const comps = getItemizedList(emp);
  const itemizedManualAllowances = comps
    .filter(
      (c) =>
        norm(c.componentType) === 'EARNING' &&
        norm(c.sourceModule) === 'MANUAL_ADJUSTMENT' &&
        !EXCLUDED_EARNING_CODES.has(norm(c.componentCode)) &&
        !isOvertimeComponentRef(c)
    )
    .reduce((sum, c) => sum + Number(c.amount || 0), 0);

  const legacyManualOt = getLegacyUnroutedManualOvertimeAmount(emp);
  const unmappedOtherEarnings = Math.max(
    0,
    rawOtherEarnings - itemizedManualAllowances - legacyManualOt
  );
  return baseBonusArrears + unmappedOtherEarnings;
}

export function buildPayrollComponentColumns(
  employees: any[],
  systemComponents: SystemSalaryComponentDef[] = []
): {
  allowanceCols: PayrollComponentColumn[];
  deductionCols: PayrollComponentColumn[];
} {
  const safeEmployees = Array.isArray(employees) ? employees : [];
  const activeSystemComps = (Array.isArray(systemComponents) ? systemComponents : []).filter(
    (c) => norm(c.status) !== 'INACTIVE'
  );

  // =========================================================================
  // 1. ALLOWANCE COLUMNS (Exact System-Defined Earnings)
  // =========================================================================
  const allowanceCols: PayrollComponentColumn[] = [];
  const matchedAllowanceDefs: Array<{
    id?: string;
    componentCode: string;
    componentName: string;
    canonicalBucket: CanonicalAllowanceBucket | null;
  }> = [];

  const isAllowanceAlreadyMatched = (item: {
    componentId?: string | null;
    componentCode?: string | null;
    componentName?: string | null;
  }): boolean => {
    const bucket = detectCanonicalAllowanceBucket(item);
    return matchedAllowanceDefs.some(
      (d) =>
        componentMatchesDef(item, d) ||
        (bucket !== null && d.canonicalBucket === bucket)
    );
  };

  const makeAllowanceGetter = (def: {
    id?: string;
    componentCode: string;
    componentName: string;
    canonicalBucket: CanonicalAllowanceBucket | null;
  }) => {
    return (emp: any): number => {
      const comps = getItemizedList(emp);
      let matchedCount = 0;
      let sum = 0;
      for (const item of comps) {
        const typeUpper = norm(item.componentType);
        if (typeUpper && typeUpper !== 'EARNING' && typeUpper !== 'REIMBURSEMENT') continue;
        if (EXCLUDED_EARNING_CODES.has(norm(item.componentCode)) || isOvertimeComponentRef(item)) continue;

        const itemBucket = detectCanonicalAllowanceBucket(item);
        const matches =
          componentMatchesDef(item, def) ||
          (def.canonicalBucket !== null && itemBucket === def.canonicalBucket);
        if (matches) {
          matchedCount += 1;
          sum += Number(item.amount || 0);
        }
      }
      if (matchedCount > 0) return sum;
      if (def.canonicalBucket) {
        const field = CANONICAL_ALLOWANCE_FALLBACK_FIELD[def.canonicalBucket];
        return Number(emp?.[field] || 0);
      }
      return 0;
    };
  };

  // Step 1A: Add every active system-defined EARNING / REIMBURSEMENT component
  for (const sysComp of activeSystemComps) {
    const typeUpper = norm(sysComp.componentType);
    if (typeUpper !== 'EARNING' && typeUpper !== 'REIMBURSEMENT') continue;
    const codeUpper = norm(sysComp.componentCode);
    if (!codeUpper || EXCLUDED_EARNING_CODES.has(codeUpper) || isOvertimeComponentRef(sysComp)) continue;
    if (isAllowanceAlreadyMatched(sysComp)) continue;

    const canonicalBucket = detectCanonicalAllowanceBucket(sysComp);
    const def = {
      id: sysComp.id,
      componentCode: sysComp.componentCode,
      componentName: sysComp.componentName,
      canonicalBucket,
    };
    const getter = makeAllowanceGetter(def);

    // Do not emit generic catch-all "OTHER" component unless an employee actually has a value on it
    if (GENERIC_ALLOWANCE_CODES.has(codeUpper)) {
      const hasAny = safeEmployees.some((e) => getter(e) > 0);
      if (!hasAny) continue;
    }

    matchedAllowanceDefs.push(def);
    allowanceCols.push({
      key: `ALLOW_${sysComp.id || codeUpper}`,
      code: sysComp.componentCode,
      label: sysComp.componentName,
      componentId: sysComp.id,
      getter,
    });
  }

  // Step 1B: Add any itemized earning components found in employee calculation results
  for (const emp of safeEmployees) {
    for (const item of getItemizedList(emp)) {
      const typeUpper = norm(item.componentType);
      if (typeUpper !== 'EARNING' && typeUpper !== 'REIMBURSEMENT') continue;
      const codeUpper = norm(item.componentCode);
      if (EXCLUDED_EARNING_CODES.has(codeUpper) || isOvertimeComponentRef(item)) continue;
      if (isAllowanceAlreadyMatched(item)) continue;

      const canonicalBucket = detectCanonicalAllowanceBucket(item);
      const compCode = item.componentCode || item.componentName || 'ALLOWANCE';
      const compName = item.componentName || item.componentCode || 'Allowance';
      const def = {
        id: item.componentId || undefined,
        componentCode: compCode,
        componentName: compName,
        canonicalBucket,
      };
      const getter = makeAllowanceGetter(def);

      if (GENERIC_ALLOWANCE_CODES.has(codeUpper)) {
        const hasAny = safeEmployees.some((e) => getter(e) > 0);
        if (!hasAny) continue;
      }

      matchedAllowanceDefs.push(def);
      allowanceCols.push({
        key: `ALLOW_ITEM_${item.componentId || norm(compCode) || norm(compName)}`,
        code: compCode,
        label: compName,
        componentId: item.componentId || undefined,
        getter,
      });
    }
  }

  // Step 1C: Fallback canonical columns if neither systemComponents nor itemized rows existed (e.g. legacy batch)
  const fallbackAllowances: Array<{ bucket: CanonicalAllowanceBucket; code: string; label: string }> = [
    { bucket: 'HRA', code: 'HRA', label: 'House Rent (HRA)' },
    { bucket: 'MED', code: 'MED', label: 'Medical' },
    { bucket: 'CONV', code: 'CONV', label: 'Conveyance' },
    { bucket: 'UTIL', code: 'UTIL', label: 'Utilities' },
    { bucket: 'SPEC', code: 'SPEC', label: 'Special Allow.' },
    { bucket: 'FUEL', code: 'FUEL_ALLOWANCE', label: 'Fuel Allowance' },
  ];

  for (const fb of fallbackAllowances) {
    const alreadyHasBucket = matchedAllowanceDefs.some((d) => d.canonicalBucket === fb.bucket);
    if (alreadyHasBucket) continue;
    const field = CANONICAL_ALLOWANCE_FALLBACK_FIELD[fb.bucket];
    const hasNoSystemCatalog = activeSystemComps.length === 0;
    const hasValue = safeEmployees.some((e) => Number(e?.[field] || 0) > 0);
    if (hasNoSystemCatalog || hasValue) {
      const def = {
        componentCode: fb.code,
        componentName: fb.label,
        canonicalBucket: fb.bucket,
      };
      matchedAllowanceDefs.push(def);
      allowanceCols.push({
        key: `ALLOW_FB_${fb.bucket}`,
        code: fb.code,
        label: fb.label,
        getter: makeAllowanceGetter(def),
      });
    }
  }

  // Step 1D: Only surface an unassigned legacy fallback column if a row has otherAllowances not backed by any itemized component
  const getUnmappedOtherAllowance = (emp: any): number => {
    const rawOther = Number(emp?.otherAllowances || 0);
    if (rawOther <= 0) return 0;
    const itemizedNonCanonical = getItemizedList(emp)
      .filter((c) => {
        const typeUpper = norm(c.componentType);
        if (typeUpper !== 'EARNING' && typeUpper !== 'REIMBURSEMENT') return false;
        const codeUpper = norm(c.componentCode);
        if (EXCLUDED_EARNING_CODES.has(codeUpper) || isOvertimeComponentRef(c)) return false;
        const srcUpper = norm(c.sourceModule);
        if (srcUpper === 'MANUAL_ADJUSTMENT' || srcUpper === 'FUEL_ALLOWANCE') return false;
        return detectCanonicalAllowanceBucket(c) === null;
      })
      .reduce((sum, c) => sum + Number(c.amount || 0), 0);
    return Math.max(0, Math.round(rawOther - itemizedNonCanonical));
  };
  if (safeEmployees.some((e) => getUnmappedOtherAllowance(e) > 0)) {
    allowanceCols.push({
      key: 'ALLOW_UNASSIGNED_LEGACY',
      code: 'UNASSIGNED_ALLOW',
      label: 'Contracted Allowance',
      getter: getUnmappedOtherAllowance,
    });
  }

  // =========================================================================
  // 2. DEDUCTION COLUMNS (Exact Statutory + System-Defined Deductions)
  // =========================================================================
  const deductionCols: PayrollComponentColumn[] = [];
  const customDeductionDefs: Array<{
    id?: string;
    componentCode: string;
    componentName: string;
  }> = [];

  const findSystemLabel = (
    predicate: (c: SystemSalaryComponentDef) => boolean,
    defaultLabel: string
  ): { label: string; componentId?: string; code?: string } => {
    const match = activeSystemComps.find(
      (c) => norm(c.componentType) === 'DEDUCTION' && predicate(c)
    );
    return {
      label: match?.componentName || defaultLabel,
      componentId: match?.id,
      code: match?.componentCode,
    };
  };

  const isStatutoryDeduction = (c: {
    componentCode?: string | null;
    componentName?: string | null;
  }): boolean =>
    isAttendanceDeductionRef(c) ||
    isLwpDeductionRef(c) ||
    isLoanDeductionRef(c) ||
    isTaxComponentRef(c) ||
    isEobiComponentRef(c) ||
    isPessiComponentRef(c);

  const makeStatutoryDeductionGetter = (
    predicate: (c: PayrollItemizedComponent) => boolean,
    fallbackField: string
  ) => {
    return (emp: any): number => {
      const comps = getItemizedList(emp);
      let matchedCount = 0;
      let sum = 0;
      for (const item of comps) {
        if (norm(item.componentType) !== 'DEDUCTION') continue;
        if (predicate(item)) {
          matchedCount += 1;
          sum += Number(item.amount || 0);
        }
      }
      if (matchedCount > 0) return Math.max(0, Math.round(sum));
      return Number(emp?.[fallbackField] || 0);
    };
  };

  const taxMeta = findSystemLabel(isTaxComponentRef, 'Income Tax');
  const eobiMeta = findSystemLabel(isEobiComponentRef, 'EOBI');
  const pessiMeta = findSystemLabel(isPessiComponentRef, 'PESSI');

  deductionCols.push(
    {
      key: 'DED_ATT_DED',
      code: 'ATT_DED',
      label: 'Att. Ded',
      getter: makeStatutoryDeductionGetter(isAttendanceDeductionRef, 'attendanceDeduction'),
    },
    {
      key: 'DED_LWP_DED',
      code: 'LWP_DED',
      label: 'LWP Ded',
      getter: makeStatutoryDeductionGetter(isLwpDeductionRef, 'lwpDeduction'),
    },
    {
      key: 'DED_LOAN_DED',
      code: 'LOAN_DED',
      label: 'Loan Ded',
      getter: makeStatutoryDeductionGetter(isLoanDeductionRef, 'loanDeduction'),
    },
    {
      key: 'DED_TAX',
      code: taxMeta.code || 'TAX',
      label: taxMeta.label,
      componentId: taxMeta.componentId,
      getter: makeStatutoryDeductionGetter(isTaxComponentRef, 'taxDeduction'),
    },
    {
      key: 'DED_EOBI',
      code: eobiMeta.code || 'EOBI',
      label: eobiMeta.label,
      componentId: eobiMeta.componentId,
      getter: makeStatutoryDeductionGetter(isEobiComponentRef, 'eobiDeduction'),
    },
    {
      key: 'DED_PESSI',
      code: pessiMeta.code || 'PESSI',
      label: pessiMeta.label,
      componentId: pessiMeta.componentId,
      getter: makeStatutoryDeductionGetter(isPessiComponentRef, 'pessiDeduction'),
    }
  );

  const isCustomDeductionAlreadyMatched = (item: {
    componentId?: string | null;
    componentCode?: string | null;
    componentName?: string | null;
  }): boolean => customDeductionDefs.some((d) => componentMatchesDef(item, d));

  const makeCustomDeductionGetter = (def: {
    id?: string;
    componentCode: string;
    componentName: string;
  }) => {
    return (emp: any): number => {
      const comps = getItemizedList(emp);
      let sum = 0;
      for (const item of comps) {
        if (norm(item.componentType) !== 'DEDUCTION') continue;
        if (isStatutoryDeduction(item)) continue;
        if (componentMatchesDef(item, def)) {
          sum += Number(item.amount || 0);
        }
      }
      return sum;
    };
  };

  // Step 2A: Add every active system-defined DEDUCTION component (e.g. Provident Fund, Canteen, Welfare, Union, etc.)
  for (const sysComp of activeSystemComps) {
    if (norm(sysComp.componentType) !== 'DEDUCTION') continue;
    if (isStatutoryDeduction(sysComp)) continue;
    if (isCustomDeductionAlreadyMatched(sysComp)) continue;

    const codeUpper = norm(sysComp.componentCode);
    const def = {
      id: sysComp.id,
      componentCode: sysComp.componentCode,
      componentName: sysComp.componentName,
    };
    const getter = makeCustomDeductionGetter(def);

    if (HIDDEN_WHEN_EMPTY_DEDUCTION_CODES.has(codeUpper)) {
      const hasAny = safeEmployees.some((e) => getter(e) > 0);
      if (!hasAny) continue;
    }

    customDeductionDefs.push(def);
    deductionCols.push({
      key: `DED_COMP_${sysComp.id || codeUpper}`,
      code: sysComp.componentCode,
      label: sysComp.componentName,
      componentId: sysComp.id,
      getter,
    });
  }

  // Step 2B: Add any itemized custom deduction components found in employee calculation results
  for (const emp of safeEmployees) {
    for (const item of getItemizedList(emp)) {
      if (norm(item.componentType) !== 'DEDUCTION') continue;
      if (isStatutoryDeduction(item)) continue;
      if (isCustomDeductionAlreadyMatched(item)) continue;

      const compCode = item.componentCode || item.componentName || 'DEDUCTION';
      const compName = item.componentName || item.componentCode || 'Deduction';
      const codeUpper = norm(compCode);
      const def = {
        id: item.componentId || undefined,
        componentCode: compCode,
        componentName: compName,
      };
      const getter = makeCustomDeductionGetter(def);

      if (HIDDEN_WHEN_EMPTY_DEDUCTION_CODES.has(codeUpper)) {
        const hasAny = safeEmployees.some((e) => getter(e) > 0);
        if (!hasAny) continue;
      }

      customDeductionDefs.push(def);
      deductionCols.push({
        key: `DED_ITEM_${item.componentId || norm(compCode) || norm(compName)}`,
        code: compCode,
        label: compName,
        componentId: item.componentId || undefined,
        getter,
      });
    }
  }

  // Step 2C: Do NOT emit an "Adjustment Deduction" column; if a legacy batch has zero itemized
  // components and non-zero otherDeductions, preserve it under Other Deduction when not already mapped.
  const hasLegacyUnitemizedOtherDed = safeEmployees.some(
    (e) => getItemizedList(e).length === 0 && Number(e?.otherDeductions || 0) > 0
  );
  if (hasLegacyUnitemizedOtherDed) {
    const existingOtherCol = deductionCols.find((c) => GENERIC_DEDUCTION_CODES.has(norm(c.code)));
    if (existingOtherCol) {
      const baseGetter = existingOtherCol.getter;
      existingOtherCol.getter = (emp: any): number =>
        getItemizedList(emp).length === 0 ? Math.round(Number(emp?.otherDeductions || 0)) : baseGetter(emp);
    } else {
      deductionCols.push({
        key: 'DED_LEGACY_OTHER',
        code: 'OTHER_DED',
        label: 'Other Deduction',
        getter: (emp: any): number =>
          getItemizedList(emp).length === 0 ? Math.round(Number(emp?.otherDeductions || 0)) : 0,
      });
    }
  }

  return { allowanceCols, deductionCols };
}
