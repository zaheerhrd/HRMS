import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAttendanceStatementDetailMatrix,
  buildAttendanceStatementSummaryMatrix,
  buildEmployeeAttendanceStatement,
  extractTimeLabel,
  resolveStatementEmployee,
} from './employeeAttendanceStatementReport.ts';

test('extractTimeLabel extracts HH:MM from timestamps and strings', () => {
  assert.equal(extractTimeLabel('2026-12-01T09:14:00Z'), '09:14');
  assert.equal(extractTimeLabel('08:30:00'), '08:30');
  assert.equal(extractTimeLabel(null), '');
});

test('buildEmployeeAttendanceStatement computes accurate day rows and KPI totals', () => {
  const { rows, summary } = buildEmployeeAttendanceStatement([
    {
      attendanceDate: '2026-12-02',
      shiftName: 'Morning',
      actualIn: '09:20',
      actualOut: '17:00',
      attendanceStatus: 'LATE',
      workedHours: 7.67,
      lateMinutes: 20,
      isLate: true,
    },
    {
      attendanceDate: '2026-12-01',
      shiftName: 'Morning',
      actualIn: '09:00',
      actualOut: '18:00',
      attendanceStatus: 'PRESENT',
      workedHours: 9,
      overtimeMinutes: 60,
    },
    {
      attendanceDate: '2026-12-03',
      shiftName: 'Morning',
      actualIn: '09:05',
      actualOut: null,
      attendanceStatus: 'MISSING_PUNCH',
      workedHours: 0,
    },
    {
      attendanceDate: '2026-12-04',
      shiftName: 'Morning',
      attendanceStatus: 'ON_LEAVE',
      leaveTypeCode: 'CL',
      isLeave: true,
    },
  ]);

  assert.equal(rows[0].attendanceDate, '2026-12-01');
  assert.equal(rows[0].dayName, 'Tuesday');
  assert.equal(rows[3].statusLabel, 'Leave (CL)');
  assert.equal(summary.totalDays, 4);
  assert.equal(summary.presentDays, 2);
  assert.equal(summary.lateDays, 1);
  assert.equal(summary.missingPunchDays, 1);
  assert.equal(summary.leaveDays, 1);
  assert.equal(summary.totalWorkedHours, 16.67);
  assert.equal(summary.totalLateMinutes, 20);
  assert.equal(summary.totalOvertimeMinutes, 60);

  const detail = buildAttendanceStatementDetailMatrix('CPI', 'Dec 2026', rows, summary);
  assert.equal(detail.length, 3 + rows.length + 1);
  const sum = buildAttendanceStatementSummaryMatrix('CPI', 'Dec 2026', summary);
  assert.equal(sum.length, 3 + 13);
});

test('resolveStatementEmployee resolves by UUID or employee code without wrong fallback', () => {
  const list = [
    { id: '11111111-1111-4111-8111-111111111111', employeeId: 'C-10001', fullName: 'Faisal Tayyab' },
    { id: '22222222-2222-4222-8222-222222222222', employeeId: 'C-10163', fullName: 'Muhammad Waqas' },
  ];

  // Matches employee code case-insensitively with whitespace
  const byCode = resolveStatementEmployee(list, '  c-10163  ');
  assert.equal(byCode.notFound, false);
  assert.equal(byCode.employee?.fullName, 'Muhammad Waqas');

  // Matches UUID case-insensitively
  const byUuid = resolveStatementEmployee(list, '22222222-2222-4222-8222-222222222222'.toUpperCase());
  assert.equal(byUuid.notFound, false);
  assert.equal(byUuid.employee?.employeeId, 'C-10163');

  // Never silently falls back to list[0] when an explicit selector is missing
  const missing = resolveStatementEmployee(list, 'C-99999');
  assert.equal(missing.notFound, true);
  assert.equal(missing.employee, null);

  // Falls back to list[0] only when no selector is provided
  const empty = resolveStatementEmployee(list, '');
  assert.equal(empty.notFound, false);
  assert.equal(empty.employee?.fullName, 'Faisal Tayyab');

  // Empty employee list returns null cleanly
  const noRows = resolveStatementEmployee([], '');
  assert.equal(noRows.notFound, false);
  assert.equal(noRows.employee, null);
});
