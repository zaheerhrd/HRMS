import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatSalaryMonthHeader,
  formatFiscalYearGroupLabel,
  formatSalaryAmount,
  generateFiscalMonthList,
  buildEmployeeAnnualSalaryMatrix,
  buildAnnualSalaryExcelMatrix,
  normalizeSalaryBasis,
  type AnnualSalaryInputRecord,
} from './employeeAnnualSalaryReport';

test('formatSalaryMonthHeader formats YYYY-MM to MMM-YYYY matching screenshot', () => {
  assert.equal(formatSalaryMonthHeader('2025-04'), 'Apr-2025');
  assert.equal(formatSalaryMonthHeader('2025-05'), 'May-2025');
  assert.equal(formatSalaryMonthHeader('2025-06'), 'Jun-2025');
  assert.equal(formatSalaryMonthHeader('2025-12'), 'Dec-2025');
  assert.equal(formatSalaryMonthHeader('2026-01'), 'Jan-2026');
});

test('formatFiscalYearGroupLabel formats Fiscal Year YYYY - YYYY', () => {
  assert.equal(
    formatFiscalYearGroupLabel('2024-07-01', '2025-06-30', 'FY 2024-25'),
    'Fiscal Year 2024 - 2025'
  );
  assert.equal(
    formatFiscalYearGroupLabel(null, null, 'FY 2025–2026'),
    'Fiscal Year 2025 - 2026'
  );
});

test('formatSalaryAmount outputs comma-separated 2 decimals', () => {
  assert.equal(formatSalaryAmount(320589), '320,589.00');
  assert.equal(formatSalaryAmount(893467.5), '893,467.50');
  assert.equal(formatSalaryAmount(0), '0.00');
  assert.equal(formatSalaryAmount(null), '0.00');
});

test('generateFiscalMonthList generates ordered 12-month July–June span', () => {
  const months = generateFiscalMonthList('2024-07-01', '2025-06-30');
  assert.equal(months.length, 12);
  assert.equal(months[0], '2024-07');
  assert.equal(months[9], '2025-04');
  assert.equal(months[11], '2025-06');
});

test('normalizeSalaryBasis enforces single valid option (GROSS or NET)', () => {
  assert.equal(normalizeSalaryBasis('GROSS'), 'GROSS');
  assert.equal(normalizeSalaryBasis('gross'), 'GROSS');
  assert.equal(normalizeSalaryBasis('NET'), 'NET');
  assert.equal(normalizeSalaryBasis(''), 'NET');
  assert.equal(normalizeSalaryBasis('invalid'), 'NET');
});

const SAMPLE_RECORDS: AnnualSalaryInputRecord[] = [
  {
    employeeDbId: 'emp-1',
    employeeCode: '200800039',
    employeeName: 'Muhammad Sajjad',
    designationId: 'des-1',
    designationName: 'Chief Operating Officer',
    departmentId: 'dept-1',
    departmentName: 'Management',
    salaryMonth: '2025-04',
    grossSalary: 350000,
    netSalary: 320589,
    source: 'FINALIZED',
  },
  // Draft duplicate for same employee/month MUST be ignored in favor of FINALIZED
  {
    employeeDbId: 'emp-1',
    employeeCode: '200800039',
    employeeName: 'Muhammad Sajjad',
    designationId: 'des-1',
    designationName: 'Chief Operating Officer',
    departmentId: 'dept-1',
    departmentName: 'Management',
    salaryMonth: '2025-04',
    grossSalary: 999999,
    netSalary: 999999,
    source: 'DRAFT',
  },
  {
    employeeDbId: 'emp-1',
    employeeCode: '200800039',
    employeeName: 'Muhammad Sajjad',
    designationId: 'des-1',
    designationName: 'Chief Operating Officer',
    departmentId: 'dept-1',
    departmentName: 'Management',
    salaryMonth: '2025-05',
    grossSalary: 320000,
    netSalary: 288589,
    source: 'FINALIZED',
  },
  {
    employeeDbId: 'emp-1',
    employeeCode: '200800039',
    employeeName: 'Muhammad Sajjad',
    designationId: 'des-1',
    designationName: 'Chief Operating Officer',
    departmentId: 'dept-1',
    departmentName: 'Management',
    salaryMonth: '2025-06',
    grossSalary: 315000,
    netSalary: 284289,
    source: 'FINALIZED',
  },
  {
    employeeDbId: 'emp-2',
    employeeCode: '200800040',
    employeeName: 'Muhammad Islam',
    designationId: 'des-2',
    designationName: 'Manager Import',
    departmentId: 'dept-2',
    departmentName: 'Supply Chain',
    salaryMonth: '2025-04',
    grossSalary: 140000,
    netSalary: 116089,
    source: 'FINALIZED',
  },
  {
    employeeDbId: 'emp-2',
    employeeCode: '200800040',
    employeeName: 'Muhammad Islam',
    designationId: 'des-2',
    designationName: 'Manager Import',
    departmentId: 'dept-2',
    departmentName: 'Supply Chain',
    salaryMonth: '2025-05',
    grossSalary: 155000,
    netSalary: 133589,
    source: 'FINALIZED',
  },
  {
    employeeDbId: 'emp-2',
    employeeCode: '200800040',
    employeeName: 'Muhammad Islam',
    designationId: 'des-2',
    designationName: 'Manager Import',
    departmentId: 'dept-2',
    departmentName: 'Supply Chain',
    salaryMonth: '2025-06',
    grossSalary: 110000,
    netSalary: 91089,
    source: 'FINALIZED',
  },
];

test('buildEmployeeAnnualSalaryMatrix computes NET totals matching screenshot numbers', () => {
  const fiscalMonths = generateFiscalMonthList('2024-07-01', '2025-06-30');
  const result = buildEmployeeAnnualSalaryMatrix(SAMPLE_RECORDS, {
    salaryBasis: 'NET',
    allFiscalMonths: fiscalMonths,
    showEmptyMonths: false,
  });

  assert.deepEqual(
    result.months.map((m) => m.label),
    ['Apr-2025', 'May-2025', 'Jun-2025']
  );
  assert.equal(result.rows.length, 2);
  assert.equal(result.rows[0].employeeId, '200800039');
  assert.equal(result.rows[0].total, 893467);
  assert.equal(result.rows[1].employeeId, '200800040');
  assert.equal(result.rows[1].total, 340767);
  assert.equal(result.monthTotals['2025-04'], 436678);
  assert.equal(result.monthTotals['2025-05'], 422178);
  assert.equal(result.monthTotals['2025-06'], 375378);
  assert.equal(result.grandTotal, 1234234);
});

test('buildEmployeeAnnualSalaryMatrix switches cleanly to GROSS salary and supports showEmptyMonths & search', () => {
  const fiscalMonths = generateFiscalMonthList('2024-07-01', '2025-06-30');
  const grossResult = buildEmployeeAnnualSalaryMatrix(SAMPLE_RECORDS, {
    salaryBasis: 'GROSS',
    allFiscalMonths: fiscalMonths,
    showEmptyMonths: true,
    search: 'islam',
  });

  assert.equal(grossResult.months.length, 12);
  assert.equal(grossResult.rows.length, 1);
  assert.equal(grossResult.rows[0].employeeId, '200800040');
  assert.equal(grossResult.rows[0].amountsByMonth['2024-07'], 0);
  assert.equal(grossResult.rows[0].total, 405000);
  assert.equal(grossResult.grandTotal, 405000);
});

test('buildAnnualSalaryExcelMatrix produces 2-row merged header matching screenshot', () => {
  const fiscalMonths = generateFiscalMonthList('2024-07-01', '2025-06-30');
  const matrixData = buildEmployeeAnnualSalaryMatrix(SAMPLE_RECORDS, {
    salaryBasis: 'NET',
    allFiscalMonths: fiscalMonths,
    showEmptyMonths: false,
  });
  const spec = buildAnnualSalaryExcelMatrix({
    companyName: 'Continental Plastic Industries (Pvt) Ltd.',
    fiscalYearLabel: 'Fiscal Year 2024 - 2025',
    salaryBasis: 'NET',
    months: matrixData.months,
    rows: matrixData.rows,
    monthTotals: matrixData.monthTotals,
    grandTotal: matrixData.grandTotal,
  });

  assert.equal(spec.totalCols, 7);
  assert.equal(spec.matrix[2][0], 'Employee ID');
  assert.equal(spec.matrix[2][1], 'Employee Name');
  assert.equal(spec.matrix[2][2], 'Designation');
  assert.equal(spec.matrix[2][3], 'Fiscal Year 2024 - 2025');
  assert.deepEqual(spec.matrix[3], ['', '', '', 'Apr-2025', 'May-2025', 'Jun-2025', 'Total']);
  assert.equal(spec.matrix[4][6], 893467);
  assert.equal(spec.matrix[spec.matrix.length - 1][6], 1234234);
  assert.equal(spec.merges.length, 7);
});
