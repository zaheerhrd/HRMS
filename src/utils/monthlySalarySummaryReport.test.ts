import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDepartmentSummaryExcelMatrix,
  buildMonthlySalarySummary,
  buildSalaryRegisterExcelMatrix,
  formatPaymentMethodLabel,
  formatSalaryMonthTitle,
  type SalarySummaryInputRow,
} from './monthlySalarySummaryReport.ts';

const sampleInputs: SalarySummaryInputRow[] = [
  {
    employeeDbId: 'e-1',
    employeeCode: 'CPI-104',
    employeeName: 'Abdul Ghafoor',
    fatherName: 'Manzoor Ahmed',
    departmentId: 'd-prod',
    departmentName: 'Production',
    designationName: 'Operator',
    paymentMethod: 'CASH',
    totalDays: 30,
    workedDays: 30,
    paidLeaves: 0,
    lwpDays: 0,
    absentDays: 0,
    basicSalary: 24000,
    hraAllowance: 8000,
    medicalAllowance: 2000,
    conveyanceAllowance: 0,
    utilityAllowance: 2000,
    specialAllowance: 0,
    otherAllowances: 0,
    fuelAllowance: 0,
    allowancesTotal: 12000,
    grossSalary: 36000,
    overtimeAmount: 3000,
    bonusAmount: 0,
    incentiveAmount: 1000,
    commissionAmount: 0,
    arrearsAmount: 0,
    otherEarnings: 0,
    totalEarnings: 40000,
    attendanceDeduction: 0,
    lwpDeduction: 0,
    loanDeduction: 2000,
    taxDeduction: 0,
    eobiDeduction: 400,
    pessiDeduction: 420,
    otherDeductions: 500,
    totalDeductions: 3320,
    netSalary: 36680,
    cashSalaryPayable: 36680,
    bankTransferPayable: 0,
    eobiEmployerAmount: 2000,
    pessiEmployerAmount: 2100,
    totalEmployerCost: 44100,
    source: 'FINALIZED',
  },
  {
    employeeDbId: 'e-2',
    employeeCode: 'CPI-101',
    employeeName: 'Bilal Tariq',
    fatherName: 'Tariq Saeed',
    departmentId: 'd-admin',
    departmentName: 'Admin',
    designationName: 'HR Officer',
    paymentMethod: 'SPLIT',
    totalDays: 30,
    workedDays: 29,
    paidLeaves: 1,
    lwpDays: 0,
    absentDays: 0,
    basicSalary: 60000,
    hraAllowance: 20000,
    medicalAllowance: 5000,
    conveyanceAllowance: 0,
    utilityAllowance: 5000,
    specialAllowance: 0,
    otherAllowances: 0,
    fuelAllowance: 0,
    allowancesTotal: 30000,
    grossSalary: 90000,
    overtimeAmount: 0,
    bonusAmount: 5000,
    incentiveAmount: 0,
    commissionAmount: 0,
    arrearsAmount: 0,
    otherEarnings: 0,
    totalEarnings: 95000,
    attendanceDeduction: 1000,
    lwpDeduction: 0,
    loanDeduction: 0,
    taxDeduction: 2500,
    eobiDeduction: 400,
    pessiDeduction: 0,
    otherDeductions: 0,
    totalDeductions: 3900,
    netSalary: 91100,
    cashSalaryPayable: 30000,
    bankTransferPayable: 61100,
    eobiEmployerAmount: 2000,
    pessiEmployerAmount: 0,
    totalEmployerCost: 97000,
    source: 'FINALIZED',
  },
];

test('formatSalaryMonthTitle and formatPaymentMethodLabel format cleanly', () => {
  assert.equal(formatSalaryMonthTitle('2026-11'), 'Monthly Salary Summary for November 2026');
  assert.equal(formatSalaryMonthTitle('2026-11', 'Monthly Salary Report'), 'Monthly Salary Report for November 2026');
  assert.equal(formatPaymentMethodLabel('ONLINE_TRANSFER'), 'Bank');
  assert.equal(formatPaymentMethodLabel('CASH'), 'Cash');
  assert.equal(formatPaymentMethodLabel('SPLIT'), 'Split');
});

test('buildMonthlySalarySummary aggregates department totals, employee rows, and grand totals', () => {
  const { employeeRows, departmentRows, totals } = buildMonthlySalarySummary(sampleInputs);

  assert.equal(employeeRows.length, 2);
  assert.deepEqual(employeeRows.map((r) => r.departmentName), ['Admin', 'Production']);

  assert.equal(departmentRows.length, 2);
  assert.equal(departmentRows[0].departmentName, 'Admin');
  assert.equal(departmentRows[0].headcount, 1);
  assert.equal(departmentRows[0].netSalary, 91100);
  assert.equal(departmentRows[1].departmentName, 'Production');
  assert.equal(departmentRows[1].variableAdditions, 1000);
  assert.equal(departmentRows[1].totalEmployerCost, 44100);

  assert.equal(totals.headcount, 2);
  assert.equal(totals.departmentCount, 2);
  assert.equal(totals.totalEarnings, 135000);
  assert.equal(totals.totalDeductions, 7220);
  assert.equal(totals.netSalary, 127780);
  assert.equal(totals.cashPayable, 66680);
  assert.equal(totals.bankPayable, 61100);
  assert.equal(totals.eobiEmployer, 4000);
  assert.equal(totals.pessiEmployer, 2100);
  assert.equal(totals.totalEmployerCost, 141100);
});

test('Excel matrix builders toggle employer cost columns and align totals', () => {
  const { employeeRows, departmentRows, totals } = buildMonthlySalarySummary(sampleInputs);

  const deptWith = buildDepartmentSummaryExcelMatrix('CPI', 'Nov 2026', departmentRows, totals, true);
  assert.equal(deptWith[2].length, 22);
  assert.equal(deptWith[deptWith.length - 1][16], 127780);
  assert.equal(deptWith[deptWith.length - 1][21], 141100);

  const deptWithout = buildDepartmentSummaryExcelMatrix('CPI', 'Nov 2026', departmentRows, totals, false);
  assert.equal(deptWithout[2].length, 19);

  const regWith = buildSalaryRegisterExcelMatrix('CPI', 'Nov 2026', employeeRows, totals, true);
  assert.equal(regWith[2].length, 28);
  assert.equal(regWith[3][1], 'CPI-101');
  assert.equal(regWith[regWith.length - 1][20], 127780);
});
