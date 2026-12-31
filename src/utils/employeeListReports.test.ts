import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEmployeeListReport,
  buildEmployeeListExcelData,
  getSecondaryColumnsForGroup,
  normalizeEmployeeListGroupBy,
  type EmployeeListInput,
} from './employeeListReports.ts';

const SAMPLE: EmployeeListInput[] = [
  {
    id: '1',
    employeeId: 'EMP-0010',
    fullName: 'Bilal Ahmed',
    fatherName: 'Muhammad Tariq',
    gender: 'Male',
    joiningDate: '2024-03-05',
    cnic: '35202-1234567-1',
    mobileNumber: '0300-1111111',
    companyId: 'c1',
    companyName: 'Alpha Packaging',
    departmentId: 'd2',
    departmentName: 'Production',
    designationId: 'dg1',
    designationName: 'Machine Operator',
    locationId: 'l1',
    locationName: 'Lahore Plant',
    employmentStatus: 'CONFIRMED',
    status: 'ACTIVE',
  },
  {
    id: '2',
    employeeId: 'EMP-0002',
    fullName: 'Ayesha Khan',
    fatherName: 'Saeed Khan',
    gender: 'Female',
    joiningDate: '2025-01-15',
    cnic: '35202-2222222-2',
    mobileNumber: '0300-2222222',
    companyId: 'c1',
    companyName: 'Alpha Packaging',
    departmentId: 'd1',
    departmentName: 'Finance',
    designationId: 'dg2',
    designationName: 'Accountant',
    locationId: 'l2',
    locationName: 'Karachi Office',
    employmentStatus: 'PROBATION',
    status: 'ACTIVE',
  },
  {
    id: '3',
    employeeId: 'EMP-0005',
    fullName: 'Usman Raza',
    fatherName: 'Raza Ali',
    gender: 'Male',
    joiningDate: '2022-07-01',
    companyId: 'c2',
    companyName: 'Beta Printing',
    departmentId: null,
    departmentName: null,
    designationId: 'dg1',
    designationName: 'Machine Operator',
    locationId: 'l1',
    locationName: 'Lahore Plant',
    employmentStatus: 'RESIGNED',
    status: 'INACTIVE',
  },
];

test('normalizeEmployeeListGroupBy falls back to department for unknown values', () => {
  assert.equal(normalizeEmployeeListGroupBy('department'), 'department');
  assert.equal(normalizeEmployeeListGroupBy('DESIGNATION'), 'designation');
  assert.equal(normalizeEmployeeListGroupBy('Location'), 'location');
  assert.equal(normalizeEmployeeListGroupBy('company'), 'company');
  assert.equal(normalizeEmployeeListGroupBy('invalid'), 'department');
});

test('buildEmployeeListReport groups by department alphabetically with unassigned last and dd-mm-yyyy dates', () => {
  const res = buildEmployeeListReport(SAMPLE, 'department', { employmentStatus: 'ALL' });
  assert.equal(res.summary.totalEmployees, 3);
  assert.equal(res.summary.totalGroups, 3);
  assert.equal(res.summary.activeCount, 2);
  assert.equal(res.summary.inactiveCount, 1);
  assert.equal(res.summary.maleCount, 2);
  assert.equal(res.summary.femaleCount, 1);

  assert.deepEqual(
    res.groups.map((g) => g.groupName),
    ['Finance', 'Production', 'Unassigned Department']
  );

  assert.equal(res.rows[0].employeeId, 'EMP-0002');
  assert.equal(res.rows[0].joiningDateFormatted, '15-01-2025');
  assert.equal(res.rows[1].joiningDateFormatted, '05-03-2024');
  assert.equal(res.rows[2].joiningDateFormatted, '01-07-2022');
});

test('buildEmployeeListReport supports designation, location, company grouping and ACTIVE_ONLY filter', () => {
  const byDesig = buildEmployeeListReport(SAMPLE, 'designation', { employmentStatus: 'ALL' });
  assert.deepEqual(
    byDesig.groups.map((g) => [g.groupName, g.totalEmployees]),
    [
      ['Accountant', 1],
      ['Machine Operator', 2],
    ]
  );
  assert.deepEqual(
    byDesig.groups[1].employees.map((e) => e.employeeId),
    ['EMP-0005', 'EMP-0010']
  );

  const byLocActive = buildEmployeeListReport(SAMPLE, 'location', { employmentStatus: 'ACTIVE_ONLY' });
  assert.equal(byLocActive.summary.totalEmployees, 2);
  assert.deepEqual(
    byLocActive.groups.map((g) => g.groupName),
    ['Karachi Office', 'Lahore Plant']
  );

  const byCompany = buildEmployeeListReport(SAMPLE, 'company', { search: 'beta' });
  assert.equal(byCompany.summary.totalEmployees, 1);
  assert.equal(byCompany.groups[0].groupName, 'Beta Printing');
});

test('buildEmployeeListExcelData produces grouped detailed sheet and summary sheet without omitting any rows', () => {
  const res = buildEmployeeListReport(SAMPLE, 'company', { employmentStatus: 'ALL' });
  const excel = buildEmployeeListExcelData(res, {
    companyName: 'All Operating Entities',
    filtersText: 'Status: All',
    generatedAtLabel: '22-12-2026 04:50 PM',
  });

  assert.ok(excel.detailedRows.length >= 14);
  const allDetailedText = excel.detailedRows.flat().join(' ');
  assert.ok(allDetailedText.includes('EMP-0002'));
  assert.ok(allDetailedText.includes('EMP-0010'));
  assert.ok(allDetailedText.includes('EMP-0005'));
  assert.ok(allDetailedText.includes('15-01-2025'));
  assert.ok(allDetailedText.includes('GRAND TOTAL'));

  assert.equal(excel.summaryRows[excel.summaryRows.length - 1][2], 3);
  assert.equal(getSecondaryColumnsForGroup('department').map((c) => c.key).includes('departmentName'), false);
  assert.equal(getSecondaryColumnsForGroup('company').map((c) => c.key).includes('companyName'), false);
});
