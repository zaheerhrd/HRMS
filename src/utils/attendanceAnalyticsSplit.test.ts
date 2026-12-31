import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAttendanceAndAbsenceRates,
  buildAbsenteeismOverview,
} from './attendanceAnalyticsSplit';

test('calculateAttendanceAndAbsenceRates returns zeros when no scheduled working shifts exist', () => {
  const result = calculateAttendanceAndAbsenceRates({
    presentCount: 0,
    absentCount: 0,
    lateCount: 0,
    halfDayCount: 0,
  });
  assert.deepEqual(result, {
    scheduledWorkingDays: 0,
    attendanceRate: 0,
    unplannedAbsenceRate: 0,
    lateRate: 0,
  });
});

test('calculateAttendanceAndAbsenceRates computes accurate attendance, absence, and late rates', () => {
  const result = calculateAttendanceAndAbsenceRates({
    presentCount: 70,
    absentCount: 10,
    lateCount: 15,
    halfDayCount: 5,
  });
  assert.equal(result.scheduledWorkingDays, 100);
  assert.equal(result.attendanceRate, 85);
  assert.equal(result.unplannedAbsenceRate, 10);
  assert.equal(result.lateRate, 15);
});

test('buildAbsenteeismOverview sorts hotspot departments highest absence rate first and flags tolerance breaches', () => {
  const overview = buildAbsenteeismOverview({
    unplannedAbsenceRate: 6.2,
    departmentBreakdown: [
      {
        departmentId: 'd-admin',
        departmentName: 'Administration',
        scheduled: 100,
        present: 98,
        absent: 1,
        late: 1,
        attendanceRate: 99,
        unplannedAbsenceRate: 1,
      },
      {
        departmentId: 'd-prod',
        departmentName: 'CSD Preform',
        scheduled: 200,
        present: 150,
        absent: 30,
        late: 20,
        attendanceRate: 85,
        unplannedAbsenceRate: 15,
      },
    ],
    repeatedAbsenteeism: [
      {
        employeeId: 'e-1',
        employeeCode: 'CPI-001',
        fullName: 'Ali Raza',
        departmentName: 'CSD Preform',
        absentDays: 5,
        consecutiveDays: 3,
        unapprovedDays: 4,
      },
      {
        employeeId: 'e-2',
        employeeCode: 'CPI-002',
        fullName: 'Usman Tariq',
        departmentName: 'CSD Preform',
        absentDays: 4,
        consecutiveDays: 4,
        unapprovedDays: 2,
      },
    ],
  });

  assert.equal(overview.exceedsTolerance, true);
  assert.equal(overview.hotspotCount, 1);
  assert.equal(overview.hotspotDepartments[0].departmentName, 'CSD Preform');
  assert.equal(overview.hotspotDepartments[0].exceedsTolerance, true);
  assert.equal(overview.hotspotDepartments[1].exceedsTolerance, false);
  assert.equal(overview.maxConsecutiveStreak, 4);
  assert.equal(overview.totalUnapprovedDays, 6);
});
