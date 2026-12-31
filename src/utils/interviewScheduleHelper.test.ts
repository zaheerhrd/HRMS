import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildScheduleInterviewPayload,
  validateScheduleInterviewInput,
  type ScheduleInterviewFormState,
} from './interviewScheduleHelper';

const baseForm: ScheduleInterviewFormState = {
  applicationId: 'app-uuid-1',
  roundNumber: 1,
  interviewType: 'Technical Interview',
  interviewMode: 'In-Person',
  scheduledDate: '2026-12-14',
  scheduledTime: '11:00',
  locationVenue: 'Head Office - Executive Conference Room 2',
  meetingLink: '',
  panelEmployeeIds: ['emp-uuid-1', 'emp-uuid-2'],
  remarks: '',
};

test('buildScheduleInterviewPayload attaches candidateId and vacancyId from matching application and maps panel members', () => {
  const payload = buildScheduleInterviewPayload(baseForm, [
    {
      id: 'app-uuid-1',
      candidateId: 'cand-uuid-99',
      vacancyId: 'vac-uuid-42',
    },
  ]);

  assert.equal(payload.applicationId, 'app-uuid-1');
  assert.equal(payload.candidateId, 'cand-uuid-99');
  assert.equal(payload.vacancyId, 'vac-uuid-42');
  assert.equal(payload.roundNumber, 1);
  assert.deepEqual(payload.panelMemberIds, ['emp-uuid-1', 'emp-uuid-2']);
  assert.deepEqual(payload.panelMembers, [
    { employeeId: 'emp-uuid-1', roleInInterview: 'Lead Interviewer', sequence: 1 },
    { employeeId: 'emp-uuid-2', roleInInterview: 'Panelist', sequence: 2 },
  ]);
});

test('buildScheduleInterviewPayload leaves candidateId/vacancyId undefined when application list is stale so server can resolve from DB', () => {
  const payload = buildScheduleInterviewPayload(
    { ...baseForm, roundNumber: 0 },
    []
  );

  assert.equal(payload.applicationId, 'app-uuid-1');
  assert.equal(payload.candidateId, undefined);
  assert.equal(payload.vacancyId, undefined);
  assert.equal(payload.roundNumber, 1);
  assert.equal(validateScheduleInterviewInput(payload), null);
});

test('validateScheduleInterviewInput requires applicationId, scheduledDate, and scheduledTime', () => {
  assert.equal(
    validateScheduleInterviewInput({ applicationId: '', scheduledDate: '2026-12-14', scheduledTime: '11:00' }),
    'Please select a candidate application.'
  );
  assert.equal(
    validateScheduleInterviewInput({ applicationId: 'app-1', scheduledDate: '', scheduledTime: '11:00' }),
    'Please select a scheduled interview date.'
  );
  assert.equal(
    validateScheduleInterviewInput({ applicationId: 'app-1', scheduledDate: '2026-12-14', scheduledTime: '' }),
    'Please select a scheduled interview time.'
  );
  assert.equal(
    validateScheduleInterviewInput({ applicationId: 'app-1', scheduledDate: '2026-12-14', scheduledTime: '11:00' }),
    null
  );
});
