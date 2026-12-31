import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAttendanceExceptionReport,
  buildExceptionDetailMatrix,
  buildExceptionSummaryMatrix,
  classifyMissingPunch,
} from './attendanceExceptionReport.ts';

test('classifyMissingPunch accurately classifies single and both missing punches', () => {
  assert.equal(classifyMissingPunch('09:00', '', 'MISSING_PUNCH'), 'MISSING_OUT');
  assert.equal(classifyMissingPunch('', '17:30', 'PRESENT'), 'MISSING_IN');
  assert.equal(classifyMissingPunch('', '', 'MISSING_PUNCH'), 'BOTH_MISSING');
  assert.equal(classifyMissingPunch('', '', 'ABSENT'), 'NONE');
  assert.equal(classifyMissingPunch('09:00', '17:00', 'PRESENT'), 'NONE');
});

test('buildAttendanceExceptionReport handles LATE, EARLY, and MISSING_PUNCH variants', () => {
  const sample = [
    {
      id: '1',
      attendanceDate: '2026-12-01',
      employeeDbId: 'e1',
      employeeCode: 'E001',
      fullName: 'Tariq',
      departmentName: 'Production',
      actualIn: '09:30',
      actualOut: '17:00',
      lateMinutes: 30,
      isLate: true,
      attendanceStatus: 'LATE',
    },
    {
      id: '2',
      attendanceDate: '2026-12-02',
      employeeDbId: 'e1',
      employeeCode: 'E001',
      fullName: 'Tariq',
      departmentName: 'Production',
      actualIn: '09:05',
      actualOut: '16:15',
      lateMinutes: 5,
      earlyDepartureMinutes: 45,
      attendanceStatus: 'PRESENT',
    },
    {
      id: '3',
      attendanceDate: '2026-12-03',
      employeeDbId: 'e2',
      employeeCode: 'E002',
      fullName: 'Zain',
      departmentName: 'QA',
      actualIn: '09:00',
      actualOut: '',
      attendanceStatus: 'MISSING_PUNCH',
    },
  ];

  const late = buildAttendanceExceptionReport(sample, 'LATE', { minMinutes: 10 });
  assert.equal(late.rows.length, 1);
  assert.equal(late.totals.totalMinutes, 30);

  const early = buildAttendanceExceptionReport(sample, 'EARLY');
  assert.equal(early.rows.length, 1);
  assert.equal(early.totals.totalMinutes, 45);

  const missing = buildAttendanceExceptionReport(sample, 'MISSING_PUNCH', { missingTypeFilter: 'MISSING_OUT' });
  assert.equal(missing.rows.length, 1);
  assert.equal(missing.totals.missingOutCount, 1);

  const detailMatrix = buildExceptionDetailMatrix('CPI', 'Late', 'LATE', late.rows, late.totals);
  assert.equal(detailMatrix.length, 3 + 1 + 1);
  assert.equal(detailMatrix[3][1], '01-12-2026');

  const summaryMatrix = buildExceptionSummaryMatrix('CPI', 'Missing', 'MISSING_PUNCH', missing.employeeSummaries, missing.totals);
  assert.equal(summaryMatrix.length, 3 + 1 + 1);
  assert.equal(summaryMatrix[3][9], '03-12-2026');
});
