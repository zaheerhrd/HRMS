import test from 'node:test';
import assert from 'node:assert/strict';
import type { SalaryComponent, SalaryStructure } from '../types/payroll';
import {
  hydrateCompensationModalState,
  recalculateOnGrossChange,
  recalculateOnBasicChange,
  recalculateOnRowAmountChange,
  computePackageBreakdown,
} from './salaryBreakdownHelper';

function makeComp(overrides: Partial<SalaryComponent>): SalaryComponent {
  return {
    id: 'c-id',
    companyId: 'comp-1',
    componentCode: 'COMP',
    componentName: 'Component',
    componentType: 'EARNING',
    calculationMethod: 'PERCENTAGE',
    percentageBasedOn: 'BASIC',
    defaultPercentage: '0',
    isTaxable: true,
    isRecurring: true,
    inGrossSalary: true,
    inNetSalary: true,
    inOtBase: false,
    inEobiBase: false,
    inPessiBase: false,
    isProratable: true,
    status: 'ACTIVE',
    ...overrides,
  };
}

const compBasic = makeComp({ id: 'c-basic', componentCode: 'BASIC', componentName: 'Basic Salary', percentageBasedOn: 'GROSS', defaultPercentage: '60' });
const compHra = makeComp({ id: 'c-hra', componentCode: 'HRA', componentName: 'House Rent Allowance', percentageBasedOn: 'BASIC', defaultPercentage: '50' });
const compUtil = makeComp({ id: 'c-util', componentCode: 'UTIL', componentName: 'Utilities Allowance', percentageBasedOn: 'GROSS', defaultPercentage: '10' });
const compPessi = makeComp({ id: 'c-pessi', componentCode: 'PESSI', componentName: 'PESSI', componentType: 'DEDUCTION', calculationMethod: 'FIXED', defaultAmount: '420', isTaxable: false, inGrossSalary: false });
const compEobi = makeComp({ id: 'c-eobi', componentCode: 'EOBI', componentName: 'EOBI', componentType: 'DEDUCTION', calculationMethod: 'FIXED', defaultAmount: '400', isTaxable: false, inGrossSalary: false });

const sampleStructure: SalaryStructure = {
  id: 'str-1',
  companyId: 'comp-1',
  structureCode: 'STD',
  structureName: 'Standard Package',
  status: 'ACTIVE',
  components: [
    { link: { id: 'l1', calculationType: 'PERCENTAGE_OF_GROSS', defaultValue: '60', isMandatory: true, sortOrder: 1 }, component: compBasic },
    { link: { id: 'l2', calculationType: 'PERCENTAGE_OF_BASIC', defaultValue: '50', isMandatory: true, sortOrder: 2 }, component: compHra },
    { link: { id: 'l3', calculationType: 'PERCENTAGE_OF_GROSS', defaultValue: '10', isMandatory: true, sortOrder: 3 }, component: compUtil },
    { link: { id: 'l4', calculationType: 'FIXED', defaultValue: '420', isMandatory: true, sortOrder: 4 }, component: compPessi },
    { link: { id: 'l5', calculationType: 'FIXED', defaultValue: '400', isMandatory: true, sortOrder: 5 }, component: compEobi },
  ],
};

test('recalculateOnGrossChange updates Basic input, BASIC table row, HRA, and Utilities together so Gross Check stays Balanced', () => {
  const hydrated = hydrateCompensationModalState({
    recordedGrossSalary: '60700',
    recordedBasicSalary: '36420',
    structure: sampleStructure,
    recordComponents: [
      { link: { amount: '36420', isProratable: true }, component: compBasic },
      { link: { amount: '18210', isProratable: true }, component: compHra },
      { link: { amount: '6070', isProratable: true }, component: compUtil },
      { link: { amount: '420', isProratable: false }, component: compPessi },
      { link: { amount: '400', isProratable: false }, component: compEobi },
    ],
  });

  const next = recalculateOnGrossChange({
    newGrossStr: '63700',
    currentBasicStr: hydrated.basicSalary,
    structure: sampleStructure,
    rows: hydrated.rows,
  });

  assert.equal(next.basicSalary, '38220');
  assert.equal(next.rows.find((r) => r.componentCode === 'BASIC')?.amount, 38220);
  assert.equal(next.rows.find((r) => r.componentCode === 'HRA')?.amount, 19110);
  assert.equal(next.rows.find((r) => r.componentCode === 'UTIL')?.amount, 6370);
  assert.equal(next.rows.find((r) => r.componentCode === 'PESSI')?.amount, 420);
  assert.equal(next.rows.find((r) => r.componentCode === 'EOBI')?.amount, 400);

  const summary = computePackageBreakdown(next.rows, Number(next.basicSalary));
  assert.equal(summary.basic, 38220);
  assert.equal(summary.totalAllowances, 25480);
  assert.equal(summary.packageTotal, 63700);
});

test('recalculateOnBasicChange updates BASIC row, dependent allowances, and Gross Salary automatically', () => {
  const hydrated = hydrateCompensationModalState({
    recordedGrossSalary: '63700',
    recordedBasicSalary: '38220',
    structure: sampleStructure,
    recordComponents: [
      { link: { amount: '38220' }, component: compBasic },
      { link: { amount: '19110' }, component: compHra },
      { link: { amount: '6370' }, component: compUtil },
    ],
  });

  const next = recalculateOnBasicChange({
    newBasicStr: '40000',
    currentGrossStr: hydrated.grossSalary,
    rows: hydrated.rows,
  });

  assert.equal(next.rows.find((r) => r.componentCode === 'BASIC')?.amount, '40000');
  assert.equal(next.rows.find((r) => r.componentCode === 'HRA')?.amount, 20000);
  assert.equal(next.grossSalary, '66370');
});

test('recalculateOnRowAmountChange syncs top Basic + HRA + Gross when editing Basic row, and keeps Gross untouched for deductions', () => {
  const hydrated = hydrateCompensationModalState({
    recordedGrossSalary: '63700',
    recordedBasicSalary: '38220',
    structure: sampleStructure,
    recordComponents: [
      { link: { amount: '38220' }, component: compBasic },
      { link: { amount: '19110' }, component: compHra },
      { link: { amount: '6370' }, component: compUtil },
      { link: { amount: '420' }, component: compPessi },
    ],
  });

  const afterBasicRowEdit = recalculateOnRowAmountChange({
    index: 0,
    newAmountStr: '40000',
    currentBasicStr: hydrated.basicSalary,
    currentGrossStr: hydrated.grossSalary,
    rows: hydrated.rows,
  });
  assert.equal(afterBasicRowEdit.basicSalary, '40000');
  assert.equal(afterBasicRowEdit.rows.find((r) => r.componentCode === 'HRA')?.amount, 20000);
  assert.equal(afterBasicRowEdit.grossSalary, '66370');

  const afterDeductionEdit = recalculateOnRowAmountChange({
    index: 3,
    newAmountStr: '500',
    currentBasicStr: afterBasicRowEdit.basicSalary,
    currentGrossStr: afterBasicRowEdit.grossSalary,
    rows: afterBasicRowEdit.rows,
  });
  assert.equal(afterDeductionEdit.grossSalary, '66370');
});
