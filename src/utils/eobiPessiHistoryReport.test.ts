import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isMonthWithinDateRange,
  getDefaultFiscalRange,
  formatShortMonth,
  formatDisplayDate,
  buildEobiPessiHistory,
  buildHistoryDetailExcelMatrix,
  buildHistorySummaryExcelMatrix,
} from './eobiPessiHistoryReport.ts';

test('isMonthWithinDateRange filters payroll months inclusively by from/to dates', () => {
  assert.equal(isMonthWithinDateRange('2026-07', '2026-07-15', '2026-10-01'), true);
  assert.equal(isMonthWithinDateRange('2026-10', '2026-07-15', '2026-10-01'), true);
  assert.equal(isMonthWithinDateRange('2026-06', '2026-07-01', '2026-12-31'), false);
  assert.equal(isMonthWithinDateRange('2027-01', '2026-07-01', '2026-12-31'), false);
  assert.equal(isMonthWithinDateRange('2026-09', '', ''), true);
});

test('getDefaultFiscalRange starts on July 1 of current Pakistan fiscal year', () => {
  assert.deepEqual(getDefaultFiscalRange('2026-12-20'), {
    fromDate: '2026-07-01',
    toDate: '2026-12-20',
  });
  assert.deepEqual(getDefaultFiscalRange('2027-02-10'), {
    fromDate: '2026-07-01',
    toDate: '2027-02-10',
  });
});

test('formatShortMonth and formatDisplayDate output readable labels', () => {
  assert.equal(formatShortMonth('2026-11'), 'Nov 2026');
  assert.equal(formatDisplayDate('2026-07-01'), '01 Jul 2026');
});

test('buildEobiPessiHistory computes detail rows, employee summaries, totals, and type filtering', () => {
  const sample = [
    {
      employeeDbId: 'e1',
      employeeCode: 'C-1002',
      employeeName: 'Abdul Ghafoor',
      fatherName: 'Manzoor Ahmad',
      departmentName: 'Production',
      cnic: '35202-3432965-9',
      eobiNumber: '3500B539419',
      periodId: 'p2',
      periodName: 'Nov 2026',
      salaryMonth: '2026-11',
      eobiEmployee: 400,
      eobiEmployer: 2000,
      pessiEmployee: 420,
      pessiEmployer: 2520,
      source: 'FINALIZED' as const,
    },
    {
      employeeDbId: 'e1',
      employeeCode: 'C-1002',
      employeeName: 'Abdul Ghafoor',
      fatherName: 'Manzoor Ahmad',
      departmentName: 'Production',
      cnic: '35202-3432965-9',
      eobiNumber: '3500B539419',
      periodId: 'p1',
      periodName: 'Oct 2026',
      salaryMonth: '2026-10',
      eobiEmployee: 400,
      eobiEmployer: 2000,
      pessiEmployee: 420,
      pessiEmployer: 2520,
      source: 'FINALIZED' as const,
    },
    {
      employeeDbId: 'e2',
      employeeCode: 'C-1015',
      employeeName: 'Kausar Mai',
      fatherName: 'Rab Nawaz',
      departmentName: 'Packing',
      cnic: '36602-9033790-2',
      eobiNumber: '',
      periodId: 'p2',
      periodName: 'Nov 2026',
      salaryMonth: '2026-11',
      eobiEmployee: 0,
      eobiEmployer: 0,
      pessiEmployee: 400,
      pessiEmployer: 2400,
      source: 'DRAFT' as const,
    },
    {
      employeeDbId: 'e3',
      employeeCode: 'C-1099',
      employeeName: 'Zero Staff',
      fatherName: 'None',
      departmentName: 'Admin',
      periodId: 'p2',
      periodName: 'Nov 2026',
      salaryMonth: '2026-11',
      eobiEmployee: 0,
      eobiEmployer: 0,
      pessiEmployee: 0,
      pessiEmployer: 0,
    },
  ];

  const all = buildEobiPessiHistory(sample, { contributionType: 'ALL', onlyWithContributions: true });
  assert.equal(all.detailRows.length, 3);
  assert.equal(all.detailRows[0].salaryMonth, '2026-10'); // sorted chronologically within employee
  assert.equal(all.detailRows[1].salaryMonth, '2026-11');
  assert.equal(all.summaryRows.length, 2);
  assert.equal(all.summaryRows[0].monthsCount, 2);
  assert.equal(all.summaryRows[0].eobiTotal, 4800);
  assert.equal(all.summaryRows[0].pessiTotal, 5880);
  assert.equal(all.summaryRows[0].grandTotal, 10680);
  assert.equal(all.totals.employeeCount, 2);
  assert.equal(all.totals.periodCount, 2);
  assert.equal(all.totals.totalEobi, 4800);
  assert.equal(all.totals.totalPessi, 8680);
  assert.equal(all.totals.grandTotal, 13480);

  const eobiOnly = buildEobiPessiHistory(sample, { contributionType: 'EOBI', onlyWithContributions: true });
  assert.equal(eobiOnly.summaryRows.length, 1);
  assert.equal(eobiOnly.totals.totalPessi, 0);

  const detailMatrix = buildHistoryDetailExcelMatrix('CPI', 'History', eobiOnly.detailRows, eobiOnly.totals, 'EOBI');
  assert.ok(!detailMatrix[2].includes('PESSI (Emp)'));
  assert.equal(detailMatrix.length, 3 + eobiOnly.detailRows.length + 1);

  const summaryMatrix = buildHistorySummaryExcelMatrix('CPI', 'Summary', all.summaryRows, all.totals, 'ALL');
  assert.equal(summaryMatrix.length, 3 + all.summaryRows.length + 1);
  assert.ok(summaryMatrix[2].includes('EOBI Total'));
  assert.ok(summaryMatrix[2].includes('PESSI Total'));
});

test('buildEobiPessiHistory summary row retains non-empty trimmed EOBI number when another month is blank', () => {
  const result = buildEobiPessiHistory(
    [
      {
        employeeDbId: 'e10',
        employeeCode: 'C-2001',
        employeeName: 'Tariq Mahmood',
        fatherName: 'Rafiq Ahmad',
        departmentName: 'Production',
        cnic: '   ',
        eobiNumber: '   ',
        periodId: 'p1',
        periodName: 'Oct 2026',
        salaryMonth: '2026-10',
        eobiEmployee: 400,
        eobiEmployer: 2000,
        pessiEmployee: 0,
        pessiEmployer: 0,
      },
      {
        employeeDbId: 'e10',
        employeeCode: 'C-2001',
        employeeName: 'Tariq Mahmood',
        fatherName: 'Rafiq Ahmad',
        departmentName: 'Production',
        cnic: '35202-1111111-1',
        eobiNumber: ' 3500I516341 ',
        periodId: 'p2',
        periodName: 'Nov 2026',
        salaryMonth: '2026-11',
        eobiEmployee: 400,
        eobiEmployer: 2000,
        pessiEmployee: 0,
        pessiEmployer: 0,
      },
    ],
    { contributionType: 'EOBI', onlyWithContributions: true }
  );

  assert.equal(result.summaryRows.length, 1);
  assert.equal(result.summaryRows[0].eobiNo, '3500I516341');
  assert.equal(result.summaryRows[0].cnic, '35202-1111111-1');
  assert.equal(result.detailRows[1].eobiNo, '3500I516341');
});

