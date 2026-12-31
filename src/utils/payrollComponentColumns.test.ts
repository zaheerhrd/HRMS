import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPayrollComponentColumns,
  classifyManualDeductionAdjustment,
  classifyManualEarningAdjustment,
  combineIncomeTaxDeductions,
  getBonusArrearsExcludingItemizedAdjustments,
  getGrossEarningsDisplayAmount,
  getOvertimeAmountIncludingItemizedAdjustments,
  SystemSalaryComponentDef,
} from './payrollComponentColumns';

const baseSystemComponents: SystemSalaryComponentDef[] = [
  { id: 'c-basic', componentCode: 'BASIC', componentName: 'Basic Salary', componentType: 'EARNING', status: 'ACTIVE' },
  { id: 'c-hra', componentCode: 'HRA', componentName: 'House Rent Allowance', componentType: 'EARNING', status: 'ACTIVE' },
  { id: 'c-med', componentCode: 'MED', componentName: 'Medical Allowance', componentType: 'EARNING', status: 'ACTIVE' },
  { id: 'c-conv', componentCode: 'CONV', componentName: 'Conveyance Allowance', componentType: 'EARNING', status: 'ACTIVE' },
  { id: 'c-util', componentCode: 'UTIL', componentName: 'Utility Allowance', componentType: 'EARNING', status: 'ACTIVE' },
  { id: 'c-mobile', componentCode: 'MOBILE', componentName: 'Mobile Allowance', componentType: 'EARNING', status: 'ACTIVE' },
  { id: 'c-site', componentCode: 'SITE_ALLOW', componentName: 'Site Allowance', componentType: 'EARNING', status: 'ACTIVE' },
  { id: 'c-fuel', componentCode: 'FUEL_ALLOWANCE', componentName: 'Fuel Allowance', componentType: 'EARNING', status: 'ACTIVE' },
  { id: 'c-inactive', componentCode: 'OLD_ALLOW', componentName: 'Retired Allowance', componentType: 'EARNING', status: 'INACTIVE' },
  { id: 'c-tax', componentCode: 'TAX', componentName: 'Income Tax', componentType: 'DEDUCTION', status: 'ACTIVE' },
  { id: 'c-eobi', componentCode: 'EOBI', componentName: 'EOBI', componentType: 'DEDUCTION', status: 'ACTIVE' },
  { id: 'c-pessi', componentCode: 'PESSI', componentName: 'PESSI', componentType: 'DEDUCTION', status: 'ACTIVE' },
  { id: 'c-pf', componentCode: 'PF_EMP', componentName: 'Provident Fund', componentType: 'DEDUCTION', status: 'ACTIVE' },
  { id: 'c-canteen', componentCode: 'CANTEEN', componentName: 'Canteen Deduction', componentType: 'DEDUCTION', status: 'ACTIVE' },
  { id: 'c-welfare', componentCode: 'WELFARE', componentName: 'Welfare Fund', componentType: 'DEDUCTION', status: 'ACTIVE' },
];

test('emits every exact active system-defined allowance and deduction without generic catch-all buckets', () => {
  const empRow = {
    employeeId: 'e1',
    basicSalary: '40000',
    hraAllowance: '18000',
    medicalAllowance: '4000',
    conveyanceAllowance: '3000',
    utilityAllowance: '4000',
    specialAllowance: '0',
    otherAllowances: '5000',
    fuelAllowance: '6000',
    otherEarnings: '0',
    attendanceDeduction: '500',
    lwpDeduction: '0',
    loanDeduction: '2000',
    taxDeduction: '1500',
    eobiDeduction: '400',
    pessiDeduction: '420',
    otherDeductions: '2300',
    components: [
      { componentId: 'c-hra', componentCode: 'HRA', componentName: 'House Rent Allowance', componentType: 'EARNING', amount: '18000', sourceModule: 'SALARY_STRUCTURE' },
      { componentId: 'c-med', componentCode: 'MED', componentName: 'Medical Allowance', componentType: 'EARNING', amount: '4000', sourceModule: 'SALARY_STRUCTURE' },
      { componentId: 'c-conv', componentCode: 'CONV', componentName: 'Conveyance Allowance', componentType: 'EARNING', amount: '3000', sourceModule: 'SALARY_STRUCTURE' },
      { componentId: 'c-util', componentCode: 'UTIL', componentName: 'Utility Allowance', componentType: 'EARNING', amount: '4000', sourceModule: 'SALARY_STRUCTURE' },
      { componentId: 'c-mobile', componentCode: 'MOBILE', componentName: 'Mobile Allowance', componentType: 'EARNING', amount: '2000', sourceModule: 'SALARY_STRUCTURE' },
      { componentId: 'c-site', componentCode: 'SITE_ALLOW', componentName: 'Site Allowance', componentType: 'EARNING', amount: '3000', sourceModule: 'EMPLOYEE_COMPENSATION' },
      { componentId: 'c-fuel', componentCode: 'FUEL_ALLOWANCE', componentName: 'Fuel Allowance', componentType: 'EARNING', amount: '6000', sourceModule: 'FUEL_ALLOWANCE' },
      { componentId: 'c-tax', componentCode: 'TAX', componentName: 'Income Tax', componentType: 'DEDUCTION', amount: '1500', sourceModule: 'FBR_TAX' },
      { componentId: 'c-eobi', componentCode: 'EOBI', componentName: 'EOBI', componentType: 'DEDUCTION', amount: '400', sourceModule: 'EOBI' },
      { componentId: 'c-pessi', componentCode: 'PESSI', componentName: 'PESSI', componentType: 'DEDUCTION', amount: '420', sourceModule: 'PESSI' },
      { componentId: 'c-pf', componentCode: 'PF_EMP', componentName: 'Provident Fund', componentType: 'DEDUCTION', amount: '1500', sourceModule: 'EMPLOYEE_COMPENSATION' },
      { componentId: 'c-canteen', componentCode: 'CANTEEN', componentName: 'Canteen Deduction', componentType: 'DEDUCTION', amount: '800', sourceModule: 'MANUAL_ADJUSTMENT' },
    ],
  };

  const { allowanceCols, deductionCols } = buildPayrollComponentColumns([empRow], baseSystemComponents);

  const allowLabels = allowanceCols.map((c) => c.label);
  const dedLabels = deductionCols.map((c) => c.label);

  assert.ok(!allowLabels.includes('Other Allow.'));
  assert.ok(!allowLabels.includes('Other Allowances'));
  assert.ok(!allowLabels.includes('Basic Salary'));
  assert.ok(!allowLabels.includes('Retired Allowance'));
  assert.ok(allowLabels.includes('Mobile Allowance'));
  assert.ok(allowLabels.includes('Site Allowance'));
  assert.ok(allowLabels.includes('Fuel Allowance'));

  assert.ok(!dedLabels.includes('Other Ded'));
  assert.ok(!dedLabels.includes('Other Ded.'));
  assert.ok(dedLabels.includes('Provident Fund'));
  assert.ok(dedLabels.includes('Canteen Deduction'));
  assert.ok(dedLabels.includes('Welfare Fund'));

  const mobileCol = allowanceCols.find((c) => c.label === 'Mobile Allowance')!;
  const siteCol = allowanceCols.find((c) => c.label === 'Site Allowance')!;
  const pfCol = deductionCols.find((c) => c.label === 'Provident Fund')!;
  const canteenCol = deductionCols.find((c) => c.label === 'Canteen Deduction')!;
  const welfareCol = deductionCols.find((c) => c.label === 'Welfare Fund')!;

  assert.equal(mobileCol.getter(empRow), 2000);
  assert.equal(siteCol.getter(empRow), 3000);
  assert.equal(pfCol.getter(empRow), 1500);
  assert.equal(canteenCol.getter(empRow), 800);
  assert.equal(welfareCol.getter(empRow), 0);

  // Sum of exact allowance columns equals all itemized allowances (no missing/duplicated rupee)
  const totalAllowCols = allowanceCols.reduce((sum, c) => sum + c.getter(empRow), 0);
  assert.equal(totalAllowCols, 18000 + 4000 + 3000 + 4000 + 2000 + 3000 + 6000);

  // Sum of exact deduction columns equals all itemized + statutory deductions
  const totalDedCols = deductionCols.reduce((sum, c) => sum + c.getter(empRow), 0);
  assert.equal(totalDedCols, 500 + 0 + 2000 + 1500 + 400 + 420 + 1500 + 800);
});

test('excludes itemized MANUAL_ADJUSTMENT earning components from Bonus / Arrears to avoid double-counting', () => {
  const empRow = {
    bonusAmount: '5000',
    incentiveAmount: '1000',
    commissionAmount: '0',
    arrearsAmount: '2500',
    otherEarnings: '3500', // 3500 came from an itemized MANUAL_ADJUSTMENT for Mobile Allowance
    components: [
      {
        componentId: 'c-mobile',
        componentCode: 'MOBILE',
        componentName: 'Mobile Allowance',
        componentType: 'EARNING',
        sourceModule: 'MANUAL_ADJUSTMENT',
        amount: '3500',
      },
    ],
  };

  const { allowanceCols } = buildPayrollComponentColumns([empRow], baseSystemComponents);
  const mobileCol = allowanceCols.find((c) => c.label === 'Mobile Allowance')!;
  assert.equal(mobileCol.getter(empRow), 3500);
  assert.equal(getBonusArrearsExcludingItemizedAdjustments(empRow), 8500);
});

test('keeps BONUS / ARREARS manual adjustments inside Bonus / Arrears and out of allowance columns', () => {
  const empRow = {
    bonusAmount: '0',
    incentiveAmount: '0',
    commissionAmount: '0',
    arrearsAmount: '0',
    otherEarnings: '4000',
    components: [
      {
        componentCode: 'BONUS',
        componentName: 'Festival Bonus',
        componentType: 'EARNING',
        sourceModule: 'MANUAL_ADJUSTMENT',
        amount: '4000',
      },
    ],
  };

  const { allowanceCols } = buildPayrollComponentColumns([empRow], baseSystemComponents);
  assert.equal(allowanceCols.some((c) => c.code === 'BONUS'), false);
  assert.equal(getBonusArrearsExcludingItemizedAdjustments(empRow), 4000);
});

test('supports legacy batches missing itemized components without losing contracted or adjustment amounts', () => {
  const legacyRow = {
    hraAllowance: '10000',
    medicalAllowance: '2000',
    conveyanceAllowance: '1500',
    utilityAllowance: '1000',
    specialAllowance: '500',
    otherAllowances: '3000',
    fuelAllowance: '0',
    attendanceDeduction: '200',
    lwpDeduction: '0',
    loanDeduction: '1000',
    taxDeduction: '500',
    eobiDeduction: '400',
    pessiDeduction: '420',
    otherDeductions: '600',
    components: [],
  };

  const { allowanceCols, deductionCols } = buildPayrollComponentColumns([legacyRow], []);
  const allowTotal = allowanceCols.reduce((s, c) => s + c.getter(legacyRow), 0);
  const dedTotal = deductionCols.reduce((s, c) => s + c.getter(legacyRow), 0);

  assert.equal(allowTotal, 10000 + 2000 + 1500 + 1000 + 500 + 3000);
  assert.equal(dedTotal, 200 + 1000 + 500 + 400 + 420 + 600);
});

test('maps FUEL_ALW alias into the canonical Fuel Allowance column', () => {
  const catalogWithAlias: SystemSalaryComponentDef[] = [
    { id: 'c-fuel-alw', componentCode: 'FUEL_ALW', componentName: 'Fuel Allowance', componentType: 'EARNING', status: 'ACTIVE' },
  ];
  const empRow = {
    fuelAllowance: '33871',
    components: [
      { componentId: 'c-fuel-alw', componentCode: 'FUEL_ALW', componentName: 'Fuel Allowance', componentType: 'EARNING', amount: '33871', sourceModule: 'FUEL_ALLOWANCE' },
    ],
  };

  const { allowanceCols } = buildPayrollComponentColumns([empRow], catalogWithAlias);
  assert.equal(allowanceCols.length, 1);
  assert.equal(allowanceCols[0].label, 'Fuel Allowance');
  assert.equal(allowanceCols[0].getter(empRow), 33871);
});

test('classifies manual earning adjustments cleanly across OVERTIME, BONUS_ARREARS, and ALLOWANCE', () => {
  assert.equal(classifyManualEarningAdjustment({ componentCode: 'OVERTIME', componentName: 'Overtime' }), 'OVERTIME');
  assert.equal(classifyManualEarningAdjustment({ componentCode: 'CUSTOM_OT', componentName: 'Plant Overtime' }), 'OVERTIME');
  assert.equal(classifyManualEarningAdjustment({ componentCode: 'BONUS', componentName: 'Eid Bonus' }), 'BONUS_ARREARS');
  assert.equal(classifyManualEarningAdjustment({ componentCode: 'EDU_FEE', componentName: 'Edu. Fee' }), 'ALLOWANCE');
});

test('routes legacy and newly calculated manual Overtime adjustment into Overtime instead of Bonus/Arrears or Allowances', () => {
  const sysComps: SystemSalaryComponentDef[] = [
    ...baseSystemComponents,
    { id: 'c-ot', componentCode: 'OT', componentName: 'Overtime', componentType: 'EARNING', status: 'ACTIVE' },
    { id: 'c-gross', componentCode: 'GROSS_SALARY', componentName: 'Gross Salary', componentType: 'EARNING', status: 'ACTIVE' },
  ];

  // Legacy saved draft row where manual OT (21026) sat inside otherEarnings
  const samranLegacy = {
    basicSalary: '22920',
    grossSalary: '38200',
    overtimeAmount: '0',
    bonusAmount: '0',
    otherEarnings: '21026',
    totalEarnings: '59226',
    components: [
      {
        componentId: 'c-ot',
        componentCode: 'OT',
        componentName: 'Overtime',
        componentType: 'EARNING',
        sourceModule: 'MANUAL_ADJUSTMENT',
        amount: '21026',
      },
    ],
  };

  const { allowanceCols } = buildPayrollComponentColumns([samranLegacy], sysComps);
  assert.equal(allowanceCols.some((c) => /overtime|gross/i.test(c.label)), false);
  assert.equal(getOvertimeAmountIncludingItemizedAdjustments(samranLegacy), 21026);
  assert.equal(getBonusArrearsExcludingItemizedAdjustments(samranLegacy), 0);

  // Newly calculated row where engine already routed manual OT into overtimeAmount (no double-counting!)
  const samranRecalculated = {
    basicSalary: '22920',
    grossSalary: '38200',
    overtimeAmount: '21026',
    bonusAmount: '0',
    otherEarnings: '0',
    totalEarnings: '59226',
    components: [
      {
        componentId: 'c-ot',
        componentCode: 'OT',
        componentName: 'Overtime',
        componentType: 'EARNING',
        sourceModule: 'MANUAL_ADJUSTMENT',
        amount: '21026',
      },
    ],
  };

  assert.equal(getOvertimeAmountIncludingItemizedAdjustments(samranRecalculated), 21026);
  assert.equal(getBonusArrearsExcludingItemizedAdjustments(samranRecalculated), 0);
});

test('handles combined attendance OT + manual OT + Festival Bonus + Mobile Allowance without double counting or leakage', () => {
  // Recalculated row: Attendance OT (5000) + Manual OT (21026) already in overtimeAmount = 26026,
  // while otherEarnings = Festival Bonus (4000) + Mobile Allowance (3500) = 7500
  const recalculatedCombined = {
    overtimeAmount: '26026',
    otherEarnings: '7500',
    components: [
      { componentCode: 'OVERTIME', componentName: 'Overtime Pay', componentType: 'EARNING', sourceModule: 'ATTENDANCE_OVERTIME', amount: '5000' },
      { componentCode: 'OT', componentName: 'Overtime', componentType: 'EARNING', sourceModule: 'MANUAL_ADJUSTMENT', amount: '21026' },
      { componentCode: 'BONUS', componentName: 'Festival Bonus', componentType: 'EARNING', sourceModule: 'MANUAL_ADJUSTMENT', amount: '4000' },
      { componentId: 'c-mobile', componentCode: 'MOBILE', componentName: 'Mobile Allowance', componentType: 'EARNING', sourceModule: 'MANUAL_ADJUSTMENT', amount: '3500' },
    ],
  };
  assert.equal(getOvertimeAmountIncludingItemizedAdjustments(recalculatedCombined), 26026);
  assert.equal(getBonusArrearsExcludingItemizedAdjustments(recalculatedCombined), 4000);

  // Legacy row: Attendance OT in overtimeAmount (5000), Manual OT (21026) + Festival Bonus (4000) + Mobile Allowance (3500) in otherEarnings = 28526
  const legacyCombined = {
    overtimeAmount: '5000',
    otherEarnings: '28526',
    components: recalculatedCombined.components,
  };
  assert.equal(getOvertimeAmountIncludingItemizedAdjustments(legacyCombined), 26026);
  assert.equal(getBonusArrearsExcludingItemizedAdjustments(legacyCombined), 4000);
});

test('displays totalEarnings for Gross Pay so non-gross allowances and deductions reconcile cleanly (Mohsin Khan scenario)', () => {
  const mohsin = {
    basicSalary: '26400',
    hraAllowance: '13200',
    utilityAllowance: '4400',
    otherAllowances: '4000', // Edu. Fee (inGrossSalary = false)
    grossSalary: '44000',
    totalEarnings: '48000',
    totalDeductions: '2020',
    netSalary: '45980',
  };

  const grossPay = getGrossEarningsDisplayAmount(mohsin);
  assert.equal(grossPay, 48000);
  assert.equal(grossPay - Number(mohsin.totalDeductions), Number(mohsin.netSalary));
});

test('classifies manual Income Tax adjustments separately from general deductions and combines with formula tax cleanly', () => {
  assert.equal(
    classifyManualDeductionAdjustment({ componentCode: 'TAX', componentName: 'Income Tax' }),
    'INCOME_TAX'
  );
  assert.equal(
    classifyManualDeductionAdjustment({ componentCode: 'MANUAL_TAX', componentName: 'Income Tax Adjustment' }),
    'INCOME_TAX'
  );
  assert.equal(
    classifyManualDeductionAdjustment({ componentCode: 'OTHER_DED', componentName: 'Other Deduction' }),
    'OTHER_DEDUCTION'
  );

  // Manual Income Tax only (formula = 0, manual = 100)
  assert.deepEqual(combineIncomeTaxDeductions({ formulaTax: 0, manualTaxAdjustment: 100 }), {
    formulaTax: 0,
    manualTaxAdjustment: 100,
    combinedTax: 100,
  });

  // Formula Tax + Manual Income Tax combined (formula = 1500, manual = 100 -> 1600)
  assert.deepEqual(combineIncomeTaxDeductions({ formulaTax: 1500, manualTaxAdjustment: 100 }), {
    formulaTax: 1500,
    manualTaxAdjustment: 100,
    combinedTax: 1600,
  });
});

test('never emits Adjustment Deduction column and combines formula + manual tax under Income Tax head', () => {
  const sysComps: SystemSalaryComponentDef[] = [
    ...baseSystemComponents,
    { id: 'c-other-ded', componentCode: 'OTHER_DED', componentName: 'Other Deduction', componentType: 'DEDUCTION', status: 'ACTIVE' },
    { id: 'c-adj-ded', componentCode: 'ADJ_DED', componentName: 'Adjustment Deduction (Debit)', componentType: 'DEDUCTION', status: 'ACTIVE' },
  ];

  // Case 1: Rizwan Iqbal — previously saved draft with TAX=100 in otherDeductions (1046) + Other Deduction (946)
  const rizwanLegacy = {
    basicSalary: '36000',
    grossSalary: '60000',
    totalEarnings: '60000',
    attendanceDeduction: '42581',
    taxDeduction: '0',
    otherDeductions: '1046',
    totalDeductions: '43627',
    netSalary: '16373',
    components: [
      { componentCode: 'ATT_DED', componentName: 'Attendance Deduction', componentType: 'DEDUCTION', amount: '42581' },
      { componentId: 'c-tax', componentCode: 'TAX', componentName: 'Income Tax', componentType: 'DEDUCTION', sourceModule: 'MANUAL_ADJUSTMENT', amount: '100' },
      { componentId: 'c-other-ded', componentCode: 'OTHER_DED', componentName: 'Other Deduction', componentType: 'DEDUCTION', amount: '946' },
    ],
  };

  // Case 2: Employee with BOTH formula tax (1500) + manual tax adjustment (100) combined (1600)
  const combinedTaxEmp = {
    basicSalary: '120000',
    grossSalary: '180000',
    totalEarnings: '180000',
    attendanceDeduction: '0',
    taxDeduction: '1600',
    otherDeductions: '946',
    totalDeductions: '2546',
    netSalary: '177454',
    components: [
      { componentId: 'c-tax', componentCode: 'TAX', componentName: 'Income Tax (FBR Withholding)', componentType: 'DEDUCTION', sourceModule: 'TAX_ENGINE', amount: '1500' },
      { componentId: 'c-tax', componentCode: 'TAX', componentName: 'Income Tax', componentType: 'DEDUCTION', sourceModule: 'MANUAL_ADJUSTMENT', amount: '100' },
      { componentId: 'c-other-ded', componentCode: 'OTHER_DED', componentName: 'Other Deduction', componentType: 'DEDUCTION', amount: '946' },
    ],
  };

  const { deductionCols } = buildPayrollComponentColumns([rizwanLegacy, combinedTaxEmp], sysComps);
  const labels = deductionCols.map((c) => c.label);

  assert.equal(labels.includes('Adjustment Deduction'), false);
  assert.equal(labels.includes('Adjustment Deduction (Debit)'), false);

  const taxCol = deductionCols.find((c) => c.key === 'DED_TAX')!;
  const otherDedCol = deductionCols.find((c) => c.code === 'OTHER_DED')!;

  assert.equal(taxCol.getter(rizwanLegacy), 100);
  assert.equal(otherDedCol.getter(rizwanLegacy), 946);
  assert.equal(taxCol.getter(combinedTaxEmp), 1600);
  assert.equal(otherDedCol.getter(combinedTaxEmp), 946);

  // Sum of deduction columns matches totalDeductions without any duplicate Adjustment Deduction column
  assert.equal(
    deductionCols.reduce((s, c) => s + c.getter(rizwanLegacy), 0),
    Number(rizwanLegacy.totalDeductions)
  );
  assert.equal(
    deductionCols.reduce((s, c) => s + c.getter(combinedTaxEmp), 0),
    Number(combinedTaxEmp.totalDeductions)
  );
});

test('handles Income Tax aliases and renders exact 4-row tax matrix in Draft Payroll columns', () => {
  assert.equal(
    classifyManualDeductionAdjustment({ componentCode: 'WHT', componentName: 'Withholding Tax' }),
    'INCOME_TAX'
  );
  assert.equal(
    classifyManualDeductionAdjustment({ componentCode: 'INC_TAX', componentName: 'I. Tax' }),
    'INCOME_TAX'
  );

  // Row 1: Formula 200 + Manual 0 = 200
  const row1 = {
    taxDeduction: '200',
    totalDeductions: '200',
    components: [
      { componentId: 'c-tax', componentCode: 'TAX', componentName: 'Income Tax (FBR Withholding)', componentType: 'DEDUCTION', sourceModule: 'TAX_ENGINE', amount: '200' },
    ],
  };
  // Row 2: Formula 200 + Manual 100 = 300
  const row2 = {
    taxDeduction: '300',
    totalDeductions: '300',
    components: [
      { componentId: 'c-tax', componentCode: 'TAX', componentName: 'Income Tax (FBR Withholding)', componentType: 'DEDUCTION', sourceModule: 'TAX_ENGINE', amount: '200' },
      { componentId: 'c-tax', componentCode: 'TAX', componentName: 'Income Tax', componentType: 'DEDUCTION', sourceModule: 'MANUAL_ADJUSTMENT', amount: '100' },
    ],
  };
  // Row 3: Formula 0 + Manual 100 = 100
  const row3 = {
    taxDeduction: '100',
    totalDeductions: '100',
    components: [
      { componentId: 'c-tax', componentCode: 'TAX', componentName: 'Income Tax', componentType: 'DEDUCTION', sourceModule: 'MANUAL_ADJUSTMENT', amount: '100' },
    ],
  };
  // Row 4: Formula 0 + Manual 0 = 0
  const row4 = {
    taxDeduction: '0',
    totalDeductions: '0',
    components: [],
  };

  const { deductionCols } = buildPayrollComponentColumns([row1, row2, row3, row4], baseSystemComponents);
  const taxCol = deductionCols.find((c) => c.key === 'DED_TAX')!;

  assert.equal(taxCol.getter(row1), 200);
  assert.equal(taxCol.getter(row2), 300);
  assert.equal(taxCol.getter(row3), 100);
  assert.equal(taxCol.getter(row4), 0);
});

test('reduces Income Tax cleanly when negative manual adjustment is added (100 + -10 = 90) and floors at 0', () => {
  assert.deepEqual(combineIncomeTaxDeductions({ formulaTax: 100, manualTaxAdjustment: -10 }), {
    formulaTax: 100,
    manualTaxAdjustment: -10,
    combinedTax: 90,
  });
  assert.deepEqual(combineIncomeTaxDeductions({ formulaTax: 5, manualTaxAdjustment: -10 }), {
    formulaTax: 5,
    manualTaxAdjustment: -10,
    combinedTax: 0,
  });

  const empReducedTax = {
    taxDeduction: '90',
    totalDeductions: '90',
    components: [
      { componentId: 'c-tax', componentCode: 'TAX', componentName: 'Income Tax (FBR Withholding)', componentType: 'DEDUCTION', sourceModule: 'TAX_ENGINE', amount: '100' },
      { componentId: 'c-tax', componentCode: 'TAX', componentName: 'Income Tax', componentType: 'DEDUCTION', sourceModule: 'MANUAL_ADJUSTMENT', amount: '-10' },
    ],
  };
  const empFlooredTax = {
    taxDeduction: '0',
    totalDeductions: '0',
    components: [
      { componentId: 'c-tax', componentCode: 'TAX', componentName: 'Income Tax', componentType: 'DEDUCTION', sourceModule: 'MANUAL_ADJUSTMENT', amount: '-10' },
    ],
  };

  const { deductionCols } = buildPayrollComponentColumns([empReducedTax, empFlooredTax], baseSystemComponents);
  const taxCol = deductionCols.find((c) => c.key === 'DED_TAX')!;

  assert.equal(taxCol.getter(empReducedTax), 90);
  assert.equal(taxCol.getter(empFlooredTax), 0);
});

test('keeps Other Deduction permanently visible even when all values are zero or negative, keeping column count fixed', () => {
  const sysComps: SystemSalaryComponentDef[] = [
    ...baseSystemComponents,
    { id: 'c-other-ded', componentCode: 'OTHER_DED', componentName: 'Other Deduction', componentType: 'DEDUCTION', status: 'ACTIVE' },
    { id: 'c-adj-ded', componentCode: 'ADJ_DED', componentName: 'Adjustment Deduction (Debit)', componentType: 'DEDUCTION', status: 'ACTIVE' },
  ];

  const allZeroEmp = {
    basicSalary: '50000',
    totalDeductions: '0',
    otherDeductions: '0',
    components: [],
  };

  const negativeOnlyEmp = {
    basicSalary: '50000',
    totalDeductions: '0',
    otherDeductions: '-200',
    components: [
      { componentId: 'c-other-ded', componentCode: 'OTHER_DED', componentName: 'Other Deduction', componentType: 'DEDUCTION', sourceModule: 'MANUAL_ADJUSTMENT', amount: '-200' },
    ],
  };

  const withPositiveEmp = {
    basicSalary: '50000',
    totalDeductions: '1000',
    otherDeductions: '1000',
    components: [
      { componentId: 'c-other-ded', componentCode: 'OTHER_DED', componentName: 'Other Deduction', componentType: 'DEDUCTION', sourceModule: 'MANUAL_ADJUSTMENT', amount: '1000' },
    ],
  };

  const before = buildPayrollComponentColumns([allZeroEmp], sysComps);
  const negativeOnly = buildPayrollComponentColumns([allZeroEmp, negativeOnlyEmp], sysComps);
  const after = buildPayrollComponentColumns([allZeroEmp, withPositiveEmp], sysComps);

  // Column count stays identical before and after adding a Rs. 1,000 Other Deduction adjustment
  assert.equal(before.deductionCols.length, after.deductionCols.length);
  assert.equal(negativeOnly.deductionCols.length, after.deductionCols.length);

  const beforeOther = before.deductionCols.find((c) => c.code === 'OTHER_DED');
  const negativeOther = negativeOnly.deductionCols.find((c) => c.code === 'OTHER_DED');
  const afterOther = after.deductionCols.find((c) => c.code === 'OTHER_DED');

  assert.ok(beforeOther, 'Other Deduction column must remain visible even when all employees are 0');
  assert.ok(negativeOther, 'Other Deduction column must remain visible when only negative values exist');
  assert.ok(afterOther, 'Other Deduction column must remain visible when positive values exist');

  assert.equal(beforeOther.getter(allZeroEmp), 0);
  assert.equal(negativeOther.getter(negativeOnlyEmp), -200);
  assert.equal(afterOther.getter(allZeroEmp), 0);
  assert.equal(afterOther.getter(withPositiveEmp), 1000);

  // ADJ_DED stays hidden when empty
  assert.equal(before.deductionCols.some((c) => c.code === 'ADJ_DED'), false);
  assert.equal(after.deductionCols.some((c) => c.code === 'ADJ_DED'), false);
});
