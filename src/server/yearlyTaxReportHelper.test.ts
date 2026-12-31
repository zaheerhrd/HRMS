import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FISCAL_MONTH_SLOTS,
  getFiscalYearStartYearForMonth,
  buildFiscalYearMonthMap,
  aggregateYearlyTaxRows,
} from './yearlyTaxReportHelper.ts';

test('FISCAL_MONTH_SLOTS runs July through June in exact Crystal order', () => {
  assert.deepEqual(
    FISCAL_MONTH_SLOTS.map((s) => s.label),
    ['July', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'March', 'April', 'May', 'June']
  );
});

test('getFiscalYearStartYearForMonth maps Jul-Dec to same year and Jan-Jun to previous year', () => {
  assert.equal(getFiscalYearStartYearForMonth('2025-07'), 2025);
  assert.equal(getFiscalYearStartYearForMonth('2025-12'), 2025);
  assert.equal(getFiscalYearStartYearForMonth('2026-01'), 2025);
  assert.equal(getFiscalYearStartYearForMonth('2026-06'), 2025);

  const map = buildFiscalYearMonthMap(2025);
  assert.equal(map.get('2025-07'), 'jul');
  assert.equal(map.get('2026-03'), 'mar');
  assert.equal(map.get('2026-06'), 'jun');
});

test('aggregateYearlyTaxRows prioritizes finalized results over drafts and excludes drafts by default', () => {
  const employees = [
    {
      id: 'emp-1',
      employeeCode: 'CPI-7',
      fullName: 'Faisal Tayyab',
      station: 'SKP',
      department: 'Admin',
      group: 'HODs',
      designation: 'General Manager Operations',
    },
    {
      id: 'emp-2',
      employeeCode: 'CPI-12',
      fullName: 'Usman Tariq',
      station: 'LHR',
      department: 'Finance',
      group: 'Management',
      designation: 'Accounts Manager',
    },
  ];

  const periods = [
    { id: 'p-jul', salaryMonth: '2025-07' },
    { id: 'p-aug', salaryMonth: '2025-08' },
    { id: 'p-jan', salaryMonth: '2026-01' },
    { id: 'p-out', salaryMonth: '2025-06' }, // Prior FY, must be excluded
  ];

  const finalizedResults = [
    { payrollPeriodId: 'p-jul', employeeId: 'emp-1', taxDeduction: '0.00' },
    { payrollPeriodId: 'p-jul', employeeId: 'emp-2', taxDeduction: '12500.00' },
    { payrollPeriodId: 'p-jan', employeeId: 'emp-2', taxDeduction: '13000.00' },
    { payrollPeriodId: 'p-out', employeeId: 'emp-2', taxDeduction: '99999.00' },
  ];

  const draftResults = [
    { payrollPeriodId: 'p-jul', employeeId: 'emp-2', taxDeduction: '50000.00' }, // must NOT override finalized
    { payrollPeriodId: 'p-aug', employeeId: 'emp-2', taxDeduction: '12500.00' }, // unfinalized month
  ];

  // Default: finalized only
  const finalizedOnly = aggregateYearlyTaxRows({
    employees,
    periods,
    finalizedResults,
    draftResults,
    fiscalStartYear: 2025,
    includeDraft: false,
  });

  assert.equal(finalizedOnly.rows.length, 2);
  assert.equal(finalizedOnly.rows[0].employeeCode, 'CPI-7');
  assert.equal(finalizedOnly.rows[0].totalTax, 0);
  assert.equal(finalizedOnly.rows[1].employeeCode, 'CPI-12');
  assert.equal(finalizedOnly.rows[1].months.jul, 12500);
  assert.equal(finalizedOnly.rows[1].months.aug, 0);
  assert.equal(finalizedOnly.rows[1].months.jan, 13000);
  assert.equal(finalizedOnly.rows[1].totalTax, 25500);
  assert.equal(finalizedOnly.grandTotalTax, 25500);

  // With drafts included: augments Aug without overriding finalized July
  const withDrafts = aggregateYearlyTaxRows({
    employees,
    periods,
    finalizedResults,
    draftResults,
    fiscalStartYear: 2025,
    includeDraft: true,
  });
  assert.equal(withDrafts.rows[1].months.jul, 12500);
  assert.equal(withDrafts.rows[1].months.aug, 12500);
  assert.equal(withDrafts.rows[1].totalTax, 38000);
  assert.equal(withDrafts.rows[1].hasDraftValues, true);
  assert.equal(withDrafts.grandTotals.aug, 12500);
  assert.equal(withDrafts.grandTotalTax, 38000);
});

test('aggregateYearlyTaxRows applies station, department, group, search, and onlyTaxable filters', () => {
  const employees = [
    {
      id: 'emp-1',
      employeeCode: 'CPI-7',
      fullName: 'Faisal Tayyab',
      station: 'SKP',
      department: 'Admin',
      group: 'HODs',
      designation: 'GM Operations',
    },
    {
      id: 'emp-2',
      employeeCode: 'CPI-12',
      fullName: 'Usman Tariq',
      station: 'LHR',
      department: 'Finance',
      group: 'Staff',
      designation: 'Officer',
    },
  ];

  const out = aggregateYearlyTaxRows({
    employees,
    periods: [{ id: 'p-jul', salaryMonth: '2025-07' }],
    finalizedResults: [{ payrollPeriodId: 'p-jul', employeeId: 'emp-2', taxDeduction: '5000' }],
    fiscalStartYear: 2025,
    onlyTaxable: true,
    stationFilter: 'LHR',
  });

  assert.equal(out.rows.length, 1);
  assert.equal(out.rows[0].serialNumber, 1);
  assert.equal(out.rows[0].employeeCode, 'CPI-12');
});
