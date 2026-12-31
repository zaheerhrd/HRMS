import type { SalaryComponent, SalaryStructure } from '../types/payroll.ts';

export interface AssignedComponentRow {
  componentId: string;
  componentName: string;
  componentCode: string;
  componentType: string;
  isRecurring: boolean;
  isTaxable: boolean;
  inGrossSalary?: boolean;
  isProratable: boolean;
  isProratableCustomized?: boolean;
  calculationType?: string;
  defaultValue?: number;
  amount: number | string;
}

export function roundCurrency(value: number): number {
  return Math.round((Number(value) || 0) * 100) / 100;
}

export function computePackageBreakdown(
  rows: AssignedComponentRow[],
  fallbackBasicVal: number = 0
): { basic: number; totalAllowances: number; packageTotal: number } {
  const basicRow = rows.find((r) => r.componentCode === 'BASIC');
  const basic = basicRow ? roundCurrency(Number(basicRow.amount) || 0) : roundCurrency(fallbackBasicVal);
  const totalAllowances = roundCurrency(
    rows
      .filter(
        (r) =>
          r.componentCode !== 'BASIC' &&
          r.componentCode !== 'GROSS' &&
          r.componentType === 'EARNING' &&
          r.inGrossSalary !== false
      )
      .reduce((acc, r) => acc + (Number(r.amount) || 0), 0)
  );
  return {
    basic,
    totalAllowances,
    packageTotal: roundCurrency(basic + totalAllowances),
  };
}

function resolveComponentRule(
  component: SalaryComponent,
  structure?: SalaryStructure
): { calculationType: string; defaultValue: number } {
  const structLink = structure?.components?.find((sc) => sc.component.id === component.id)?.link;
  if (structLink) {
    const defVal = Number(structLink.defaultValue) || 0;
    const isFixed =
      component.calculationMethod === 'FIXED' ||
      structLink.calculationType === 'FIXED' ||
      defVal > 100;
    return {
      calculationType: isFixed ? 'FIXED' : structLink.calculationType,
      defaultValue: defVal,
    };
  }

  if (component.calculationMethod === 'PERCENTAGE') {
    return {
      calculationType:
        component.percentageBasedOn === 'GROSS' ? 'PERCENTAGE_OF_GROSS' : 'PERCENTAGE_OF_BASIC',
      defaultValue: Number(component.defaultPercentage) || 0,
    };
  }

  return {
    calculationType: 'FIXED',
    defaultValue: Number(component.defaultAmount) || 0,
  };
}

export function hydrateCompensationModalState(params: {
  recordedGrossSalary: string | number | null | undefined;
  recordedBasicSalary: string | number | null | undefined;
  recordComponents: Array<{
    link: { amount: string | number; isProratable?: boolean | null };
    component: SalaryComponent;
  }>;
  structure?: SalaryStructure;
}): {
  grossSalary: string;
  basicSalary: string;
  rows: AssignedComponentRow[];
} {
  const { recordedGrossSalary, recordedBasicSalary, recordComponents, structure } = params;

  const rows: AssignedComponentRow[] = recordComponents
    .filter((c) => c.component.componentCode !== 'GROSS')
    .map((c) => {
      const rule = resolveComponentRule(c.component, structure);
      return {
        componentId: c.component.id,
        componentName: c.component.componentName,
        componentCode: c.component.componentCode,
        componentType: c.component.componentType,
        isRecurring: c.component.isRecurring !== false,
        isTaxable: c.component.isTaxable !== false,
        inGrossSalary: c.component.inGrossSalary !== false,
        isProratable:
          c.link.isProratable !== null && c.link.isProratable !== undefined
            ? Boolean(c.link.isProratable)
            : c.component.isProratable !== false,
        isProratableCustomized: c.link.isProratable !== null && c.link.isProratable !== undefined,
        calculationType: rule.calculationType,
        defaultValue: rule.defaultValue,
        amount: Number(c.link.amount) || 0,
      };
    });

  const rawBasic = Number(recordedBasicSalary) || 0;
  const rawGross = Number(recordedGrossSalary) || 0;
  const { basic, packageTotal } = computePackageBreakdown(rows, rawBasic);

  const effectiveBasic = rows.some((r) => r.componentCode === 'BASIC') ? basic : rawBasic;
  const effectiveGross = Math.max(rawGross, packageTotal);

  return {
    grossSalary: effectiveGross > 0 ? String(effectiveGross) : String(recordedGrossSalary || ''),
    basicSalary: effectiveBasic > 0 ? String(effectiveBasic) : String(recordedBasicSalary || ''),
    rows,
  };
}

export function buildStructureBreakdown(params: {
  structure: SalaryStructure;
  grossSalaryStr: string;
  basicSalaryStr: string;
}): {
  grossSalary: string;
  basicSalary: string;
  rows: AssignedComponentRow[];
} {
  const { structure, grossSalaryStr, basicSalaryStr } = params;
  const gross = Number(grossSalaryStr) || 0;
  let effectiveBasic = Number(basicSalaryStr) || 0;

  const basicComp = structure.components?.find((c) => c.component.componentCode === 'BASIC');
  if (basicComp && gross > 0) {
    const defVal = Number(basicComp.link.defaultValue) || 0;
    if (basicComp.link.calculationType === 'PERCENTAGE_OF_GROSS' && defVal <= 100) {
      effectiveBasic = roundCurrency((gross * defVal) / 100);
    } else if (basicComp.link.calculationType === 'FIXED') {
      effectiveBasic = defVal;
    }
  } else if (gross > 0 && effectiveBasic === 0) {
    effectiveBasic = roundCurrency(gross * 0.6);
  }

  const rows: AssignedComponentRow[] = (structure.components || [])
    .filter((c) => c.component.componentCode !== 'GROSS')
    .map((c) => {
      const defVal = Number(c.link.defaultValue) || 0;
      const isFixed =
        c.component.calculationMethod === 'FIXED' ||
        c.link.calculationType === 'FIXED' ||
        defVal > 100;

      let calculatedAmt = 0;
      if (c.component.componentCode === 'BASIC') {
        calculatedAmt = effectiveBasic;
      } else if (!isFixed && c.link.calculationType === 'PERCENTAGE_OF_BASIC') {
        calculatedAmt = roundCurrency((effectiveBasic * defVal) / 100);
      } else if (!isFixed && c.link.calculationType === 'PERCENTAGE_OF_GROSS') {
        calculatedAmt = roundCurrency((gross * defVal) / 100);
      } else {
        calculatedAmt = defVal || Number(c.component.defaultAmount || 0);
      }

      return {
        componentId: c.component.id,
        componentName: c.component.componentName,
        componentCode: c.component.componentCode,
        componentType: c.component.componentType,
        isRecurring: c.component.isRecurring !== false,
        isTaxable: c.component.isTaxable !== false,
        inGrossSalary: c.component.inGrossSalary !== false,
        isProratable: c.component.isProratable !== false,
        isProratableCustomized: false,
        calculationType: isFixed ? 'FIXED' : c.link.calculationType,
        defaultValue: defVal,
        amount: calculatedAmt,
      };
    });

  const { packageTotal } = computePackageBreakdown(rows, effectiveBasic);
  const nextGrossStr = gross <= 0 && packageTotal > 0 ? String(packageTotal) : grossSalaryStr;

  return {
    grossSalary: nextGrossStr,
    basicSalary: effectiveBasic > 0 ? String(effectiveBasic) : basicSalaryStr,
    rows,
  };
}

export function recalculateOnGrossChange(params: {
  newGrossStr: string;
  currentBasicStr: string;
  structure?: SalaryStructure;
  rows: AssignedComponentRow[];
}): {
  grossSalary: string;
  basicSalary: string;
  rows: AssignedComponentRow[];
} {
  const { newGrossStr, currentBasicStr, structure, rows } = params;
  const gross = Number(newGrossStr) || 0;
  let effectiveBasic = 0;

  const basicStructLink = structure?.components?.find((c) => c.component.componentCode === 'BASIC')?.link;
  const basicRow = rows.find((r) => r.componentCode === 'BASIC');

  if (gross > 0) {
    if (
      basicStructLink &&
      basicStructLink.calculationType === 'PERCENTAGE_OF_GROSS' &&
      Number(basicStructLink.defaultValue) > 0 &&
      Number(basicStructLink.defaultValue) <= 100
    ) {
      effectiveBasic = roundCurrency((gross * Number(basicStructLink.defaultValue)) / 100);
    } else if (basicStructLink && basicStructLink.calculationType === 'FIXED') {
      effectiveBasic = Number(basicStructLink.defaultValue) || Number(currentBasicStr) || 0;
    } else if (
      basicRow &&
      basicRow.calculationType === 'PERCENTAGE_OF_GROSS' &&
      Number(basicRow.defaultValue) > 0 &&
      Number(basicRow.defaultValue) <= 100
    ) {
      effectiveBasic = roundCurrency((gross * Number(basicRow.defaultValue)) / 100);
    } else if (basicRow && basicRow.calculationType === 'FIXED') {
      effectiveBasic = Number(basicRow.amount) || Number(currentBasicStr) || 0;
    } else {
      effectiveBasic = roundCurrency(gross * 0.6);
    }
  }

  const nextRows = rows.map((row) => {
    if (row.componentCode === 'BASIC') {
      return { ...row, amount: effectiveBasic };
    }
    if (
      row.calculationType === 'PERCENTAGE_OF_BASIC' &&
      row.defaultValue &&
      row.defaultValue > 0 &&
      row.defaultValue <= 100
    ) {
      return {
        ...row,
        amount: roundCurrency((effectiveBasic * row.defaultValue) / 100),
      };
    }
    if (
      row.calculationType === 'PERCENTAGE_OF_GROSS' &&
      row.defaultValue &&
      row.defaultValue > 0 &&
      row.defaultValue <= 100
    ) {
      return {
        ...row,
        amount: roundCurrency((gross * row.defaultValue) / 100),
      };
    }
    return row;
  });

  const nextBasicStr = effectiveBasic > 0 ? String(effectiveBasic) : gross === 0 ? '0' : currentBasicStr;

  return {
    grossSalary: newGrossStr,
    basicSalary: nextBasicStr,
    rows: nextRows,
  };
}

export function recalculateOnBasicChange(params: {
  newBasicStr: string;
  currentGrossStr: string;
  rows: AssignedComponentRow[];
}): {
  grossSalary: string;
  basicSalary: string;
  rows: AssignedComponentRow[];
} {
  const { newBasicStr, currentGrossStr, rows } = params;
  const basic = Number(newBasicStr) || 0;

  const nextRows = rows.map((row) => {
    if (row.componentCode === 'BASIC') {
      return { ...row, amount: newBasicStr };
    }
    if (
      row.calculationType === 'PERCENTAGE_OF_BASIC' &&
      row.defaultValue &&
      row.defaultValue > 0 &&
      row.defaultValue <= 100
    ) {
      return {
        ...row,
        amount: roundCurrency((basic * row.defaultValue) / 100),
      };
    }
    return row;
  });

  const { packageTotal } = computePackageBreakdown(nextRows, basic);
  const nextGrossStr =
    nextRows.some((r) => r.componentType === 'EARNING' && r.inGrossSalary !== false) || packageTotal > 0
      ? String(packageTotal)
      : currentGrossStr;

  return {
    grossSalary: nextGrossStr,
    basicSalary: newBasicStr,
    rows: nextRows,
  };
}

export function recalculateOnRowAmountChange(params: {
  index: number;
  newAmountStr: string;
  currentBasicStr: string;
  currentGrossStr: string;
  rows: AssignedComponentRow[];
}): {
  grossSalary: string;
  basicSalary: string;
  rows: AssignedComponentRow[];
} {
  const { index, newAmountStr, currentBasicStr, currentGrossStr, rows } = params;
  const targetRow = rows[index];
  if (!targetRow) {
    return { grossSalary: currentGrossStr, basicSalary: currentBasicStr, rows };
  }

  const isBasicRow = targetRow.componentCode === 'BASIC';
  const numericAmt = Number(newAmountStr) || 0;

  const nextRows = rows.map((row, idx) => {
    if (idx === index) {
      return { ...row, amount: newAmountStr };
    }
    if (
      isBasicRow &&
      row.calculationType === 'PERCENTAGE_OF_BASIC' &&
      row.defaultValue &&
      row.defaultValue > 0 &&
      row.defaultValue <= 100
    ) {
      return {
        ...row,
        amount: roundCurrency((numericAmt * row.defaultValue) / 100),
      };
    }
    return row;
  });

  const nextBasicStr = isBasicRow ? newAmountStr : currentBasicStr;
  const nextBasicNum = isBasicRow ? numericAmt : Number(currentBasicStr) || 0;

  const affectsGross = targetRow.componentType === 'EARNING' && targetRow.inGrossSalary !== false;
  const { packageTotal } = computePackageBreakdown(nextRows, nextBasicNum);

  return {
    grossSalary: affectsGross ? String(packageTotal) : currentGrossStr,
    basicSalary: nextBasicStr,
    rows: nextRows,
  };
}
