import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EOBI_PORTAL_HEADERS,
  formatEobiDate,
  formatEobiReturnTitle,
  getDaysInSalaryMonth,
  buildEobiRegistrationMap,
  buildMonthlyEobiRows,
  buildEobiExcelMatrix,
} from './eobiReport.ts';

test('EOBI_PORTAL_HEADERS matches the exact 14 online EOBI portal headings in order', () => {
  assert.deepEqual([...EOBI_PORTAL_HEADERS], [
    'Sr. No.',
    'Emp. ID',
    'NAME',
    "FATHER'S NAME",
    'EOBI NO.',
    'CNIC',
    'NIC',
    'DATE OF BIRTH',
    'DATE OF JOINING',
    'DOE',
    'NO. OF DAYS WORKED',
    "Employer's Contribution",
    "Employee's Contribution",
    'Total',
  ]);
});

test('formatEobiDate outputs DD-MM-YY without timezone shifts', () => {
  assert.equal(formatEobiDate('1989-03-02'), '02-03-89');
  assert.equal(formatEobiDate('2025-12-01'), '01-12-25');
  assert.equal(formatEobiDate('2019-10-14T00:00:00.000Z'), '14-10-19');
  assert.equal(formatEobiDate(null), '');
  assert.equal(formatEobiDate(''), '');
});

test('getDaysInSalaryMonth and formatEobiReturnTitle handle month boundaries cleanly', () => {
  assert.equal(getDaysInSalaryMonth('2026-11'), 30);
  assert.equal(getDaysInSalaryMonth('2026-07'), 31);
  assert.equal(getDaysInSalaryMonth('2024-02'), 29);
  assert.equal(getDaysInSalaryMonth('2026-02'), 28);
  assert.equal(
    formatEobiReturnTitle('2026-11'),
    'Monthly EOBI Return for the month of November - 2026'
  );
});

test('buildMonthlyEobiRows sorts naturally by employee code, computes totals, and filters non-EOBI rows when enabled', () => {
  const result = buildMonthlyEobiRows(
    [
      {
        employeeDbId: 'e2',
        employeeCode: 'CPI-1182',
        employeeName: 'Asif Shahzad',
        fatherName: 'Bashir Ahmad',
        eobiNumber: '3500A550084',
        cnic: '35401-6529826-1',
        dateOfBirth: '1995-10-05',
        dateOfJoining: '2019-10-14',
        daysWorked: 30,
        employerContribution: 2000,
        employeeContribution: 400,
      },
      {
        employeeDbId: 'e1',
        employeeCode: 'CPI-104',
        employeeName: 'Abdul Ghafoor',
        fatherName: 'Manzoor Ahmed',
        eobiNumber: '3500B539419',
        cnic: '35202-3432965-9',
        dateOfBirth: '1989-03-02',
        dateOfJoining: '2025-12-01',
        daysWorked: 30,
        employerContribution: 2000,
        employeeContribution: 400,
      },
      {
        employeeDbId: 'e3',
        employeeCode: 'CPI-999',
        employeeName: 'Exempt Person',
        fatherName: 'Father',
        daysWorked: 30,
        employerContribution: 0,
        employeeContribution: 0,
      },
    ],
    { onlyWithEobiContribution: true }
  );

  assert.equal(result.rows.length, 2);
  assert.equal(result.rows[0].srNo, 1);
  assert.equal(result.rows[0].empId, 'CPI-104');
  assert.equal(result.rows[0].total, 2400);
  assert.equal(result.rows[1].srNo, 2);
  assert.equal(result.rows[1].empId, 'CPI-1182');
  assert.equal(result.rows[1].dateOfBirth, '05-10-95');
  assert.equal(result.rows[1].dateOfJoining, '14-10-19');
  assert.equal(result.rows[1].nic, '');
  assert.equal(result.rows[1].doe, '');
  assert.deepEqual(result.totals, {
    employeeCount: 2,
    totalEmployerContribution: 4000,
    totalEmployeeContribution: 800,
    grandTotal: 4800,
  });

  const matrix = buildEobiExcelMatrix('Continental Plastic Industries (Pvt) Ltd.', '2026-11', result.rows);
  assert.equal(matrix[0][0], 'CONTINENTAL PLASTIC INDUSTRIES (PVT) LTD.');
  assert.equal(matrix[1][0], 'Monthly EOBI Return for the month of November - 2026');
  assert.deepEqual(matrix[2], [...EOBI_PORTAL_HEADERS]);
  assert.equal(matrix.length, 5);
  assert.equal(matrix[3][1], 'CPI-104');
  assert.equal(matrix[3][11], 2000);
  assert.equal(matrix[3][12], 400);
  assert.equal(matrix[3][13], 2400);
});

test('buildEobiRegistrationMap trims numbers, skips blank/whitespace rows, normalizes UUIDs, and prefers active non-expired records', () => {
  const map = buildEobiRegistrationMap(
    [
      // Whitespace-only newer row with null effectiveFrom must NOT shadow valid row
      {
        employeeId: '2BCD560E-61E5-4BDF-AA92-43F8053C8001',
        eobiRegistrationNumber: '   ',
        eobiStatus: 'Registered',
        effectiveFrom: null,
        createdAt: '2026-12-01T00:00:00Z',
      },
      {
        employeeId: '2bcd560e-61e5-4bdf-aa92-43f8053c8001',
        eobiRegistrationNumber: ' 3500I516341 ',
        eobiStatus: 'Registered',
        effectiveFrom: '2025-01-01',
        createdAt: '2025-01-01T00:00:00Z',
      },
      // Inactive newer row should lose to Registered non-expired row
      {
        employeeId: 'b87a33ee-d121-4ce7-a099-cd0f77ea4002',
        eobiRegistrationNumber: '2700F070031',
        eobiStatus: 'Registered',
        effectiveFrom: '2024-06-01',
        effectiveTo: null,
      },
      {
        employeeId: 'b87a33ee-d121-4ce7-a099-cd0f77ea4002',
        eobiRegistrationNumber: 'OLD-INACTIVE',
        eobiStatus: 'Inactive',
        effectiveFrom: '2026-06-01',
      },
      // Expired row should lose to non-expired row
      {
        employeeId: 'c75578c7-5246-4be4-85a9-28f33ce01003',
        eobiRegistrationNumber: 'EXPIRED-001',
        eobiStatus: 'Registered',
        effectiveFrom: '2025-01-01',
        effectiveTo: '2025-12-31',
      },
      {
        employeeId: 'c75578c7-5246-4be4-85a9-28f33ce01003',
        eobiRegistrationNumber: '3500G562695',
        eobiStatus: 'Registered',
        effectiveFrom: '2024-01-01',
        effectiveTo: null,
      },
      // Minimal fallback row (only employeeId + eobiRegistrationNumber + null registrationDate)
      {
        employeeId: 'a145604b-1468-4342-a54c-d66331d10004',
        eobiRegistrationNumber: '3500I547229',
        registrationDate: null,
      },
    ],
    '2026-12-20'
  );

  assert.equal(map.get('2bcd560e-61e5-4bdf-aa92-43f8053c8001'), '3500I516341');
  assert.equal(map.get('b87a33ee-d121-4ce7-a099-cd0f77ea4002'), '2700F070031');
  assert.equal(map.get('c75578c7-5246-4be4-85a9-28f33ce01003'), '3500G562695');
  assert.equal(map.get('a145604b-1468-4342-a54c-d66331d10004'), '3500I547229');
  assert.equal(map.size, 4);
});

