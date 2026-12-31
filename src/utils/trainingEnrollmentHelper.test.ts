import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEnrollmentPayload,
  validateEnrollmentInput,
  isValidUuid,
  normalizeParticipantRecord,
  isDuplicateParticipantError,
} from './trainingEnrollmentHelper';

test('buildEnrollmentPayload trims inputs and sets both nominationType and nominationSource', () => {
  const payload = buildEnrollmentPayload({
    sessionId: ' 11111111-1111-4111-8111-111111111111 ',
    employeeId: ' 22222222-2222-4222-8222-222222222222 ',
    nominationType: 'MANAGER',
    remarks: ' Priority onboarding ',
  });

  assert.equal(payload.sessionId, '11111111-1111-4111-8111-111111111111');
  assert.equal(payload.employeeId, '22222222-2222-4222-8222-222222222222');
  assert.equal(payload.nominationType, 'MANAGER');
  assert.equal(payload.nominationSource, 'MANAGER');
  assert.equal(payload.remarks, 'Priority onboarding');
  assert.equal(validateEnrollmentInput(payload), null);
});

test('validateEnrollmentInput catches missing sessionId or employeeId', () => {
  assert.equal(
    validateEnrollmentInput({ sessionId: '', employeeId: '22222222-2222-4222-8222-222222222222' }),
    'Please select a Target Batch.'
  );
  assert.equal(
    validateEnrollmentInput({ sessionId: '11111111-1111-4111-8111-111111111111', employeeId: '' }),
    'Please select an Employee to enroll.'
  );
});

test('isValidUuid rejects ALL or invalid identifiers and accepts standard UUIDs', () => {
  assert.equal(isValidUuid('ALL'), false);
  assert.equal(isValidUuid(''), false);
  assert.equal(isValidUuid('11111111-1111-4111-8111-111111111111'), true);
});

test('normalizeParticipantRecord aliases employeeFullName/employeeName and nominationSource/nominationType', () => {
  const row = normalizeParticipantRecord({
    id: 'p-1',
    employeeFullName: 'Muhammad Nadeem',
    nominationSource: 'MANAGER',
  });
  assert.equal(row.employeeName, 'Muhammad Nadeem');
  assert.equal(row.employeeFullName, 'Muhammad Nadeem');
  assert.equal(row.nominationType, 'MANAGER');
  assert.equal(row.nominationSource, 'MANAGER');
});

test('isDuplicateParticipantError detects PostgreSQL 23505 on err or err.cause', () => {
  assert.equal(isDuplicateParticipantError({ cause: { code: '23505' } }), true);
  assert.equal(
    isDuplicateParticipantError({ message: 'duplicate key value violates unique constraint "uq_session_employee_participant"' }),
    true
  );
  assert.equal(isDuplicateParticipantError({ code: '22P02' }), false);
});
