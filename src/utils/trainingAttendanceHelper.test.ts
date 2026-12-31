import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBulkAttendancePayload,
  validateBulkAttendanceInput,
  resolveAttendanceStatusAndPct,
  mapAttendanceRecordForUi,
} from './trainingAttendanceHelper';

test('buildBulkAttendancePayload normalizes DD-MM-YYYY date and marks absent rows at 0.00 hours', () => {
  const payload = buildBulkAttendancePayload({
    sessionId: '11111111-1111-4111-8111-111111111111',
    attendanceDate: '13-12-2026',
    expectedSessionHours: 8,
    recordsMap: {
      'emp-1': { isPresent: false, hours: '8.00', remarks: 'On sick leave' },
      'emp-2': { isPresent: true, hours: '6.00', remarks: 'Left early' },
      'emp-3': { isPresent: true, hours: '8.00', remarks: '' },
    },
  });

  assert.equal(payload.attendanceDate, '2026-12-13');
  assert.equal(validateBulkAttendanceInput(payload), null);
  assert.deepEqual(payload.records, [
    {
      employeeId: 'emp-1',
      isPresent: false,
      attendanceStatus: 'ABSENT',
      hoursAttended: '0.00',
      remarks: 'On sick leave',
    },
    {
      employeeId: 'emp-2',
      isPresent: true,
      attendanceStatus: 'PARTIAL',
      hoursAttended: '6.00',
      remarks: 'Left early',
    },
    {
      employeeId: 'emp-3',
      isPresent: true,
      attendanceStatus: 'PRESENT',
      hoursAttended: '8.00',
      remarks: '',
    },
  ]);
});

test('validateBulkAttendanceInput catches missing sessionId, invalid date, and empty records', () => {
  assert.equal(
    validateBulkAttendanceInput({ sessionId: '', attendanceDate: '2026-12-13', records: [{ employeeId: 'e1', isPresent: true, attendanceStatus: 'PRESENT', hoursAttended: '8.00', remarks: '' }] }),
    'Please select a cohort batch.'
  );
  assert.equal(
    validateBulkAttendanceInput({ sessionId: 's1', attendanceDate: 'invalid', records: [{ employeeId: 'e1', isPresent: true, attendanceStatus: 'PRESENT', hoursAttended: '8.00', remarks: '' }] }),
    'Please select a valid session attendance date.'
  );
  assert.equal(
    validateBulkAttendanceInput({ sessionId: 's1', attendanceDate: '2026-12-13', records: [] }),
    'No participant attendance records to save.'
  );
});

test('resolveAttendanceStatusAndPct derives PRESENT, PARTIAL, ABSENT and participant sync statuses', () => {
  assert.deepEqual(resolveAttendanceStatusAndPct({ isPresent: false, hoursAttended: '8.00', expectedSessionHours: 8 }), {
    attendanceStatus: 'ABSENT',
    participantAttendanceStatus: 'ABSENT',
    attendancePercentage: '0.00',
    hoursAttended: '0.00',
  });
  assert.deepEqual(resolveAttendanceStatusAndPct({ isPresent: true, hoursAttended: '4.00', expectedSessionHours: 8 }), {
    attendanceStatus: 'PARTIAL',
    participantAttendanceStatus: 'PARTIALLY_ATTENDED',
    attendancePercentage: '50.00',
    hoursAttended: '4.00',
  });
  assert.deepEqual(resolveAttendanceStatusAndPct({ isPresent: true, hoursAttended: '8.00', expectedSessionHours: 8 }), {
    attendanceStatus: 'PRESENT',
    participantAttendanceStatus: 'ATTENDED',
    attendancePercentage: '100.00',
    hoursAttended: '8.00',
  });
});

test('mapAttendanceRecordForUi restores absent and partial states accurately', () => {
  assert.deepEqual(
    mapAttendanceRecordForUi({ attendanceStatus: 'ABSENT', attendancePercentage: '0.00', remarks: 'Absent' }, 8),
    { isPresent: false, hours: '0.00', remarks: 'Absent' }
  );
  assert.deepEqual(
    mapAttendanceRecordForUi({ attendanceStatus: 'PARTIAL', attendancePercentage: '75.00', remarks: 'Half day' }, 8),
    { isPresent: true, hours: '6.00', remarks: 'Half day' }
  );
});
