import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAnnualSalaryCertificate,
  buildCertificateMonthlyMatrix,
  buildCertificateRefNo,
  buildCertificateSummaryMatrix,
  buildFiscalYearSlots,
  formatFiscalYearLabel,
} from './annualSalaryCertificateReport.ts';

test('buildFiscalYearSlots starts at Jul - 2026 and ends at Jun - 2027', () => {
  const slots = buildFiscalYearSlots(2026);
  assert.equal(slots.length, 12);
  assert.equal(slots[0].salaryMonth, '2026-07');
  assert.equal(slots[0].monthLabel, 'Jul - 2026');
  assert.equal(slots[5].salaryMonth, '2026-12');
  assert.equal(slots[6].salaryMonth, '2027-01');
  assert.equal(slots[11].salaryMonth, '2027-06');
  assert.equal(slots[11].monthLabel, 'Jun - 2027');
  assert.equal(formatFiscalYearLabel(2026), 'FY 2026-2027 (Jul - 2026 to Jun - 2027)');
  assert.equal(buildCertificateRefNo('CPI-104', 2026), 'ASC-202627-CPI104');
});

test('buildAnnualSalaryCertificate prefers finalized over draft for same month and totals accurately', () => {
  const { monthlyRows, totals } = buildAnnualSalaryCertificate(2026, [
    {
      salaryMonth: '2026-07',
      basicSalary: 50000,
      hraAllowance: 25000,
      medicalAllowance: 5000,
      conveyanceAllowance: 5000,
      utilityAllowance: 0,
      specialAllowance: 0,
      fuelAllowance: 10000,
      otherAllowances: 0,
      allowancesTotal: 45000,
      grossSalary: 95000,
      overtimeAmount: 0,
      bonusAmount: 0,
      incentiveAmount: 0,
      commissionAmount: 0,
      arrearsAmount: 0,
      otherEarnings: 0,
      totalEarnings: 95000,
      attendanceDeduction: 0,
      lwpDeduction: 0,
      loanDeduction: 0,
      taxDeduction: 1000,
      eobiDeduction: 400,
      pessiDeduction: 0,
      otherDeductions: 0,
      totalDeductions: 1400,
      netSalary: 93600,
      eobiEmployerAmount: 2000,
      pessiEmployerAmount: 0,
      source: 'DRAFT',
    },
    {
      salaryMonth: '2026-07',
      basicSalary: 55000,
      hraAllowance: 25000,
      medicalAllowance: 5000,
      conveyanceAllowance: 5000,
      utilityAllowance: 0,
      specialAllowance: 0,
      fuelAllowance: 10000,
      otherAllowances: 0,
      allowancesTotal: 45000,
      grossSalary: 100000,
      overtimeAmount: 2000,
      bonusAmount: 0,
      incentiveAmount: 0,
      commissionAmount: 0,
      arrearsAmount: 0,
      otherEarnings: 0,
      totalEarnings: 102000,
      attendanceDeduction: 0,
      lwpDeduction: 0,
      loanDeduction: 5000,
      taxDeduction: 2000,
      eobiDeduction: 400,
      pessiDeduction: 0,
      otherDeductions: 0,
      totalDeductions: 7400,
      netSalary: 94600,
      eobiEmployerAmount: 2000,
      pessiEmployerAmount: 0,
      source: 'FINALIZED',
    },
    {
      salaryMonth: '2026-08',
      basicSalary: 55000,
      hraAllowance: 25000,
      medicalAllowance: 5000,
      conveyanceAllowance: 5000,
      utilityAllowance: 0,
      specialAllowance: 0,
      fuelAllowance: 10000,
      otherAllowances: 0,
      allowancesTotal: 45000,
      grossSalary: 100000,
      overtimeAmount: 0,
      bonusAmount: 10000,
      incentiveAmount: 0,
      commissionAmount: 0,
      arrearsAmount: 0,
      otherEarnings: 0,
      totalEarnings: 110000,
      attendanceDeduction: 0,
      lwpDeduction: 0,
      loanDeduction: 5000,
      taxDeduction: 2500,
      eobiDeduction: 400,
      pessiDeduction: 0,
      otherDeductions: 0,
      totalDeductions: 7900,
      netSalary: 102100,
      eobiEmployerAmount: 2000,
      pessiEmployerAmount: 0,
      source: 'FINALIZED',
    },
  ]);

  assert.equal(monthlyRows.length, 12);
  assert.equal(monthlyRows[0].source, 'FINALIZED');
  assert.equal(monthlyRows[0].basicSalary, 55000);
  assert.equal(monthlyRows[2].source, 'NONE');
  assert.equal(totals.monthsWithPayroll, 2);
  assert.equal(totals.grossEarnings, 212000);
  assert.equal(totals.taxDeduction, 4500);
  assert.equal(totals.loanDeduction, 10000);
  assert.equal(totals.netSalary, 196700);
  assert.equal(totals.averageMonthlyGross, 106000);

  const summary = buildCertificateSummaryMatrix(
    'CPI',
    'FY 2026-2027',
    'ASC-202627-CPI104',
    {
      empId: 'CPI-104',
      fullName: 'Abdul Ghafoor',
      fatherName: 'Manzoor Ahmed',
      cnic: '35202-3432965-9',
      ntn: '1234567-8',
      designationName: 'Operator',
      departmentName: 'Production',
      joiningDate: '2025-12-01',
    },
    totals
  );
  assert.ok(summary.length > 20);

  const monthly = buildCertificateMonthlyMatrix('CPI', 'FY 2026-2027', monthlyRows, totals);
  assert.equal(monthly.length, 16);
});
