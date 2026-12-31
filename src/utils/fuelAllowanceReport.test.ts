import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFuelAllowanceDetailMatrix,
  buildFuelAllowanceSummaryMatrix,
  buildMonthlyFuelAllowanceReport,
  formatFuelTypeLabel,
} from './fuelAllowanceReport.ts';

test('formatFuelTypeLabel formats fuel types cleanly', () => {
  assert.equal(formatFuelTypeLabel('PETROL'), 'Petrol');
  assert.equal(formatFuelTypeLabel('HIGH_OCTANE'), 'High Octane');
  assert.equal(formatFuelTypeLabel('DIESEL'), 'Diesel');
  assert.equal(formatFuelTypeLabel(''), '—');
});

test('buildMonthlyFuelAllowanceReport aggregates litres, adjustments, and net fuel payable', () => {
  const { employeeRows, departmentRows, totals } = buildMonthlyFuelAllowanceReport([
    {
      employeeDbId: 'e1',
      employeeCode: 'CPI-101',
      employeeName: 'Zeeshan Malik',
      departmentId: 'd-sales',
      departmentName: 'Sales',
      designationName: 'ASM',
      fuelType: 'PETROL',
      allocatedLitres: 100,
      ratePerLitre: 265,
      fullMonthlyAllowance: 26500,
      calendarDays: 30,
      eligiblePayableDays: 29,
      absentDaysDeducted: 1,
      unroundedPayableAllowance: 25616.67,
      adjustmentAmount: 500,
      finalPayableAllowance: 26117,
      calculationStatus: 'VERIFIED',
      isIncludedInPayroll: true,
      source: 'FUEL_CALC',
    },
    {
      employeeDbId: 'e2',
      employeeCode: 'CPI-12',
      employeeName: 'Kamran Shah',
      departmentId: 'd-sales',
      departmentName: 'Sales',
      designationName: 'Manager',
      fuelType: 'DIESEL',
      allocatedLitres: 150,
      ratePerLitre: 275,
      fullMonthlyAllowance: 41250,
      calendarDays: 30,
      eligiblePayableDays: 30,
      absentDaysDeducted: 0,
      unroundedPayableAllowance: 41250,
      adjustmentAmount: 0,
      finalPayableAllowance: 41250,
      calculationStatus: 'FLAGGED_FOR_REVIEW',
      isIncludedInPayroll: true,
      source: 'FUEL_CALC',
    },
    {
      employeeDbId: 'e3',
      employeeCode: 'CPI-200',
      employeeName: 'Zero User',
      departmentId: 'd-ops',
      departmentName: 'Operations',
      fuelType: 'PETROL',
      allocatedLitres: 0,
      ratePerLitre: 0,
      fullMonthlyAllowance: 0,
      calendarDays: 30,
      eligiblePayableDays: 30,
      absentDaysDeducted: 0,
      unroundedPayableAllowance: 0,
      adjustmentAmount: 0,
      finalPayableAllowance: 0,
      source: 'PAYROLL_FINALIZED',
    },
  ]);

  assert.equal(employeeRows.length, 2); // zero user filtered out
  assert.equal(employeeRows[0].empId, 'CPI-12');
  assert.equal(employeeRows[1].empId, 'CPI-101');
  assert.equal(departmentRows.length, 1);
  assert.equal(totals.allocatedLitres, 250);
  assert.equal(totals.fullMonthlyAllowance, 67750);
  assert.equal(totals.adjustmentAmount, 500);
  assert.equal(totals.finalPayableAllowance, 67367);
  assert.equal(totals.flaggedCount, 1);
  assert.equal(totals.petrolCount, 1);
  assert.equal(totals.dieselCount, 1);

  const detail = buildFuelAllowanceDetailMatrix('CPI', 'Nov 2026 Fuel', employeeRows, totals);
  assert.equal(detail.length, 6);
  assert.equal(detail[2].length, 16);

  const summary = buildFuelAllowanceSummaryMatrix('CPI', 'Nov 2026 Fuel Dept', departmentRows, totals);
  assert.equal(summary.length, 5);
  assert.equal(summary[2].length, 8);
});

test('buildMonthlyFuelAllowanceReport sorts Unassigned after named departments', () => {
  const { employeeRows, departmentRows } = buildMonthlyFuelAllowanceReport([
    {
      employeeDbId: 'e1',
      employeeCode: 'C-10',
      employeeName: 'No Dept',
      departmentName: 'Unassigned',
      fuelType: 'PETROL',
      allocatedLitres: 10,
      ratePerLitre: 300,
      fullMonthlyAllowance: 3000,
      calendarDays: 30,
      eligiblePayableDays: 30,
      absentDaysDeducted: 0,
      unroundedPayableAllowance: 3000,
      adjustmentAmount: 0,
      finalPayableAllowance: 3000,
      source: 'FUEL_CALC',
    },
    {
      employeeDbId: 'e2',
      employeeCode: 'C-11',
      employeeName: 'Has Dept',
      departmentName: 'Utilities',
      fuelType: 'PETROL',
      allocatedLitres: 20,
      ratePerLitre: 300,
      fullMonthlyAllowance: 6000,
      calendarDays: 30,
      eligiblePayableDays: 30,
      absentDaysDeducted: 0,
      unroundedPayableAllowance: 6000,
      adjustmentAmount: 0,
      finalPayableAllowance: 6000,
      source: 'FUEL_CALC',
    },
  ]);
  assert.equal(employeeRows[0].departmentName, 'Utilities');
  assert.equal(employeeRows[1].departmentName, 'Unassigned');
  assert.equal(departmentRows[0].departmentName, 'Utilities');
  assert.equal(departmentRows[1].departmentName, 'Unassigned');
});

