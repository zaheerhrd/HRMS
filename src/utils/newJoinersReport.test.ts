import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildNewJoinersExcelMatrix,
  buildNewJoinersReport,
  buildNewJoinersSummaryExcelMatrix,
  formatEmploymentStatusLabel,
  formatJoinDate,
  formatJoinMonth,
  getDefaultNewJoinersRange,
  isJoiningDateInRange,
} from './newJoinersReport.ts';

test('formatJoinDate, formatJoinMonth, and formatEmploymentStatusLabel format cleanly', () => {
  assert.equal(formatJoinDate('2026-07-15'), '15 Jul 2026');
  assert.equal(formatJoinMonth('2026-11'), 'Nov 2026');
  assert.equal(formatEmploymentStatusLabel('NOTICE_PERIOD'), 'Notice Period');
  assert.equal(formatEmploymentStatusLabel('PROBATION'), 'Probation');
});

test('getDefaultNewJoinersRange uses July 1 fiscal year start', () => {
  assert.deepEqual(getDefaultNewJoinersRange('2026-12-20'), {
    fromDate: '2026-07-01',
    toDate: '2026-12-20',
  });
  assert.deepEqual(getDefaultNewJoinersRange('2027-02-10'), {
    fromDate: '2026-07-01',
    toDate: '2027-02-10',
  });
});

test('isJoiningDateInRange handles inclusive bounds accurately', () => {
  assert.equal(isJoiningDateInRange('2026-07-01', '2026-07-01', '2026-12-31'), true);
  assert.equal(isJoiningDateInRange('2026-12-31', '2026-07-01', '2026-12-31'), true);
  assert.equal(isJoiningDateInRange('2026-06-30', '2026-07-01', '2026-12-31'), false);
  assert.equal(isJoiningDateInRange('2027-01-01', '2026-07-01', '2026-12-31'), false);
});

test('buildNewJoinersReport sorts chronologically and computes summary counts', () => {
  const { rows, summary } = buildNewJoinersReport([
    {
      id: '2',
      employeeId: 'C-1002',
      fullName: 'Sara Khan',
      fatherName: 'Imran Khan',
      gender: 'Female',
      cnic: '35202-2222222-2',
      mobileNumber: '03001112222',
      joiningDate: '2026-09-10',
      employmentStatus: 'CONFIRMED',
      companyId: 'c1',
      departmentName: 'HR',
      basicSalary: 60000,
      grossSalary: 100000,
    },
    {
      id: '1',
      employeeId: 'C-1001',
      fullName: 'Ali Raza',
      fatherName: 'Ahmed Raza',
      gender: 'Male',
      cnic: '35202-1111111-1',
      mobileNumber: '03009998888',
      joiningDate: '2026-07-15',
      employmentStatus: 'PROBATION',
      companyId: 'c1',
      departmentName: 'Production',
      basicSalary: 40000,
      grossSalary: 60000,
    },
    {
      id: '3',
      employeeId: 'C-1003',
      fullName: 'Usman Tariq',
      fatherName: 'Tariq Mahmood',
      gender: 'Male',
      cnic: '35202-3333333-3',
      mobileNumber: '03005556666',
      joiningDate: '2026-09-25',
      employmentStatus: 'RESIGNED',
      companyId: 'c1',
      departmentName: 'Production',
      basicSalary: 30000,
      grossSalary: 50000,
    },
  ]);

  assert.deepEqual(
    rows.map((r) => r.empId),
    ['C-1001', 'C-1002', 'C-1003']
  );
  assert.equal(summary.totalJoiners, 3);
  assert.equal(summary.probationCount, 1);
  assert.equal(summary.confirmedOrActiveCount, 1);
  assert.equal(summary.separatedCount, 1);
  assert.equal(summary.maleCount, 2);
  assert.equal(summary.femaleCount, 1);
  assert.equal(summary.departmentCount, 2);
  assert.equal(summary.totalBasicSalary, 130000);
  assert.equal(summary.totalGrossSalary, 210000);
  assert.equal(summary.averageGrossSalary, 70000);
  assert.deepEqual(summary.byDepartment, [
    { label: 'Production', count: 2 },
    { label: 'HR', count: 1 },
  ]);
  assert.deepEqual(summary.byMonth, [
    { label: 'Jul 2026', count: 1 },
    { label: 'Sep 2026', count: 2 },
  ]);
});

test('buildNewJoinersExcelMatrix toggles salary columns and builds summary sheet', () => {
  const { rows, summary } = buildNewJoinersReport([
    {
      id: '1',
      employeeId: 'C-1001',
      fullName: 'Ali Raza',
      fatherName: 'Ahmed Raza',
      gender: 'Male',
      cnic: '35202-1111111-1',
      mobileNumber: '03009998888',
      joiningDate: '2026-07-15',
      employmentStatus: 'PROBATION',
      companyId: 'c1',
      departmentName: 'Production',
      basicSalary: 40000,
      grossSalary: 60000,
    },
  ]);

  const noSal = buildNewJoinersExcelMatrix('Continental Plastics', 'New Joiners', rows, summary, false);
  assert.equal(noSal[2].length, 16);
  assert.equal(noSal[2].includes('Gross Salary (PKR)'), false);

  const withSal = buildNewJoinersExcelMatrix('Continental Plastics', 'New Joiners', rows, summary, true);
  assert.equal(withSal[2].length, 18);
  assert.equal(withSal[2][17], 'Gross Salary (PKR)');
  assert.equal(withSal[4][17], 60000);

  const sumMatrix = buildNewJoinersSummaryExcelMatrix('Continental Plastics', 'Summary', summary);
  assert.equal(sumMatrix[0][0], 'CONTINENTAL PLASTICS');
  assert.equal(sumMatrix[3][1], 1);
});
