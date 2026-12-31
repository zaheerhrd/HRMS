import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PESSI_PORTAL_HEADERS,
  stripCnicDashes,
  resolvePessiSkillLevel,
  formatPessiGender,
  formatPessiReturnTitle,
  buildMonthlyPessiRows,
  buildPessiExcelMatrix,
} from './pessiReport.ts';

test('PESSI_PORTAL_HEADERS matches the exact 14 online PESSI portal headings in order', () => {
  assert.deepEqual([...PESSI_PORTAL_HEADERS], [
    'Sr_No',
    'Emp. ID',
    'Employee_Full_Name',
    'Father_Name',
    'CNIC_No',
    'Designation',
    'Employement_Type',
    'Skill_Level',
    'Employee_Salary (Daily/ Monthly)',
    'Working_Days',
    'Salary_to_Pay_Contribution',
    'Is_Employee_Separated',
    'Mobile_No',
    'Employee_Gender',
  ]);
});

test('stripCnicDashes removes hyphens and spaces while keeping digits intact', () => {
  assert.equal(stripCnicDashes('35202-3432965-9'), '3520234329659');
  assert.equal(stripCnicDashes(' 35401-6529826-1 '), '3540165298261');
  assert.equal(stripCnicDashes(''), '');
  assert.equal(stripCnicDashes(null), '');
});

test('resolvePessiSkillLevel maps 420 -> SK and 400 -> SS per portal rule', () => {
  assert.equal(resolvePessiSkillLevel(420), 'SK');
  assert.equal(resolvePessiSkillLevel(420.0), 'SK');
  assert.equal(resolvePessiSkillLevel(400), 'SS');
  assert.equal(resolvePessiSkillLevel(0), '');
  assert.equal(resolvePessiSkillLevel(500), '');
});

test('formatPessiGender converts gender strings to M or F', () => {
  assert.equal(formatPessiGender('Male'), 'M');
  assert.equal(formatPessiGender('female'), 'F');
  assert.equal(formatPessiGender('M'), 'M');
  assert.equal(formatPessiGender('F'), 'F');
  assert.equal(formatPessiGender(''), '');
});

test('formatPessiReturnTitle formats YYYY-MM cleanly', () => {
  assert.equal(
    formatPessiReturnTitle('2026-11'),
    'Monthly PESSI Return for the month of November - 2026'
  );
  assert.equal(formatPessiReturnTitle(''), 'Monthly PESSI Return');
});

test('buildMonthlyPessiRows applies PT, N, Skill_Level, CNIC stripping, sorting, and filtering', () => {
  const { rows, totals } = buildMonthlyPessiRows(
    [
      {
        employeeDbId: 'e2',
        employeeCode: 'C-1015',
        employeeName: 'Kausar Mai',
        fatherName: 'Rab Nawaz',
        cnic: '36602-9033790-2',
        designation: 'Helper',
        workingDays: 30,
        pessiContribution: 400,
        mobileNo: '0307-5180525',
        gender: 'Female',
      },
      {
        employeeDbId: 'e1',
        employeeCode: 'C-1002',
        employeeName: 'Abdul Ghafoor',
        fatherName: 'Manzoor Ahmad',
        cnic: '35202-3432965-9',
        designation: 'Operator',
        workingDays: 30,
        pessiContribution: 420,
        mobileNo: '0329-5529762',
        gender: 'Male',
      },
      {
        employeeDbId: 'e3',
        employeeCode: 'C-1099',
        employeeName: 'Non Contributor',
        fatherName: 'Test',
        cnic: '35202-0000000-1',
        designation: 'Manager',
        workingDays: 30,
        pessiContribution: 0,
        mobileNo: '0300-0000000',
        gender: 'Male',
      },
    ],
    { onlyWithPessiContribution: true }
  );

  assert.equal(rows.length, 2);
  assert.equal(rows[0].srNo, 1);
  assert.equal(rows[0].empId, 'C-1002');
  assert.equal(rows[0].cnicNo, '3520234329659');
  assert.equal(rows[0].employmentType, 'PT');
  assert.equal(rows[0].skillLevel, 'SK');
  assert.equal(rows[0].employeeSalaryContribution, 420);
  assert.equal(rows[0].salaryToPayContribution, 420);
  assert.equal(rows[0].isEmployeeSeparated, 'N');
  assert.equal(rows[0].employeeGender, 'M');

  assert.equal(rows[1].srNo, 2);
  assert.equal(rows[1].empId, 'C-1015');
  assert.equal(rows[1].skillLevel, 'SS');
  assert.equal(rows[1].employeeGender, 'F');

  assert.equal(totals.employeeCount, 2);
  assert.equal(totals.totalEmployeeSalaryContribution, 820);
  assert.equal(totals.totalSalaryToPayContribution, 820);

  const matrix = buildPessiExcelMatrix(rows);
  assert.equal(matrix.length, 3);
  assert.deepEqual(matrix[0], [...PESSI_PORTAL_HEADERS]);
  assert.equal(matrix[1][4], '3520234329659');
  assert.equal(matrix[1][6], 'PT');
  assert.equal(matrix[1][7], 'SK');
  assert.equal(matrix[1][11], 'N');
});
