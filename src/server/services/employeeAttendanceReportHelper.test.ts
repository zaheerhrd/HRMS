import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatEmployeeAttendancePunchColumns,
  appendEmployeeAttendanceReportColumns,
  isEmployeeDetailReportTarget,
} from './employeeAttendanceReportHelper';

test('formatEmployeeAttendancePunchColumns returns schema defaults when settings row is missing', () => {
  assert.deepEqual(formatEmployeeAttendancePunchColumns(null), {
    attendanceMachineId: 'N/A',
    webInAllowed: 'Allowed',
    webOutAllowed: 'Allowed',
    mobileInAllowed: 'Restricted',
  });
});

test('formatEmployeeAttendancePunchColumns maps explicit blocked/restricted/allowed flags and machine ID', () => {
  assert.deepEqual(
    formatEmployeeAttendancePunchColumns({
      attendanceMachineId: ' 10007 ',
      webInAllowed: false,
      webOutAllowed: false,
      mobileInAllowed: false,
    }),
    {
      attendanceMachineId: '10007',
      webInAllowed: 'Blocked',
      webOutAllowed: 'Blocked',
      mobileInAllowed: 'Restricted',
    }
  );

  assert.deepEqual(
    formatEmployeeAttendancePunchColumns({
      attendanceMachineId: '20455',
      webInAllowed: true,
      webOutAllowed: true,
      mobileInAllowed: true,
    }),
    {
      attendanceMachineId: '20455',
      webInAllowed: 'Allowed',
      webOutAllowed: 'Allowed',
      mobileInAllowed: 'Allowed',
    }
  );
});

test('isEmployeeDetailReportTarget matches Employee Detail and Employee Dossier on employees dataset only', () => {
  assert.equal(isEmployeeDetailReportTarget('Employee Detail Report', 'employees'), true);
  assert.equal(isEmployeeDetailReportTarget('Employee Dossier & Complete Profile Report', 'employees'), true);
  assert.equal(isEmployeeDetailReportTarget('Employee Detail Report', 'attendance'), false);
  assert.equal(isEmployeeDetailReportTarget('Monthly Salary Sheet', 'employees'), false);
});

test('appendEmployeeAttendanceReportColumns appends missing punch & biometric columns without duplicating or overriding custom aliases', () => {
  const initial = appendEmployeeAttendanceReportColumns({
    selectedColumns: ['employeeId', 'fullName', 'ntn'],
    columnOrder: ['employeeId', 'fullName', 'ntn'],
    columnAliases: { employeeId: 'Employee Code', fullName: 'Full Name' },
  });

  assert.equal(initial.changed, true);
  assert.deepEqual(initial.selectedColumns, [
    'employeeId',
    'fullName',
    'ntn',
    'webInAllowed',
    'webOutAllowed',
    'mobileInAllowed',
    'attendanceMachineId',
  ]);
  assert.equal(initial.columnAliases.attendanceMachineId, 'Biometric Machine ID');
  assert.equal(initial.columnAliases.webInAllowed, 'Web Check-In Allowed');

  // Regression case: report already had web/GPS added previously, but missed biometric ID
  const partialUpgrade = appendEmployeeAttendanceReportColumns({
    selectedColumns: ['employeeId', 'fullName', 'webInAllowed', 'webOutAllowed', 'mobileInAllowed'],
    columnOrder: ['employeeId', 'fullName', 'webInAllowed', 'webOutAllowed', 'mobileInAllowed'],
    columnAliases: { webInAllowed: 'Web In' },
  });

  assert.equal(partialUpgrade.changed, true);
  assert.deepEqual(partialUpgrade.selectedColumns, [
    'employeeId',
    'fullName',
    'webInAllowed',
    'webOutAllowed',
    'mobileInAllowed',
    'attendanceMachineId',
  ]);
  assert.deepEqual(partialUpgrade.columnOrder, [
    'employeeId',
    'fullName',
    'webInAllowed',
    'webOutAllowed',
    'mobileInAllowed',
    'attendanceMachineId',
  ]);
  assert.equal(partialUpgrade.columnAliases.webInAllowed, 'Web In');
  assert.equal(partialUpgrade.columnAliases.attendanceMachineId, 'Biometric Machine ID');

  // Already complete: should be a no-op and preserve custom aliases
  const complete = appendEmployeeAttendanceReportColumns({
    selectedColumns: ['employeeId', 'fullName', 'webInAllowed', 'webOutAllowed', 'mobileInAllowed', 'attendanceMachineId'],
    columnOrder: ['employeeId', 'fullName', 'webInAllowed', 'webOutAllowed', 'mobileInAllowed', 'attendanceMachineId'],
    columnAliases: { attendanceMachineId: 'Device ID' },
  });

  assert.equal(complete.changed, false);
  assert.deepEqual(complete.selectedColumns, [
    'employeeId',
    'fullName',
    'webInAllowed',
    'webOutAllowed',
    'mobileInAllowed',
    'attendanceMachineId',
  ]);
  assert.equal(complete.columnAliases.attendanceMachineId, 'Device ID');
});
