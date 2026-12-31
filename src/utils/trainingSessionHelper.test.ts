import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTrainingSessionPayload,
  validateTrainingSessionInput,
  type TrainingSessionFormState,
} from './trainingSessionHelper';

const baseForm: TrainingSessionFormState = {
  batchNumber: 'batch-2026-01',
  sessionTitle: 'Outlook',
  programId: 'prog-uuid-1',
  trainerId: 'trainer-uuid-1',
  deliveryMode: 'CLASSROOM',
  venueName: 'Main Training Room - Level 2',
  virtualMeetingUrl: '',
  startDate: '2026-12-14',
  endDate: '2026-12-14',
  dailyStartTime: '09:00',
  dailyEndTime: '17:00',
  totalDurationHours: '8',
  maxCapacity: 30,
  budgetAllocated: '2000.00',
  passingScorePercentage: '75.00',
  notes: '',
};

test('buildTrainingSessionPayload derives sessionCode, companyId from program fallback, and session aliases', () => {
  const payload = buildTrainingSessionPayload(baseForm, '', [
    { id: 'prog-uuid-1', companyId: 'comp-uuid-99' },
  ]);

  assert.equal(payload.companyId, 'comp-uuid-99');
  assert.equal(payload.sessionCode, 'BATCH-2026-01');
  assert.equal(payload.batchNumber, 'BATCH-2026-01');
  assert.equal(payload.sessionType, 'CLASSROOM');
  assert.equal(payload.startTime, '09:00');
  assert.equal(payload.endTime, '17:00');
  assert.equal(payload.venue, 'Main Training Room - Level 2');
  assert.equal(payload.capacity, 30);
  assert.equal(validateTrainingSessionInput(payload), null);
});

test('buildTrainingSessionPayload uses virtualMeetingUrl as venue in VIRTUAL mode', () => {
  const payload = buildTrainingSessionPayload(
    {
      ...baseForm,
      deliveryMode: 'VIRTUAL',
      virtualMeetingUrl: 'https://meet.google.com/abc-defg-hij',
    },
    'comp-uuid-1',
    []
  );

  assert.equal(payload.companyId, 'comp-uuid-1');
  assert.equal(payload.venue, 'https://meet.google.com/abc-defg-hij');
});

test('validateTrainingSessionInput catches missing fields and invalid date ranges', () => {
  assert.equal(
    validateTrainingSessionInput({
      companyId: '',
      programId: 'p1',
      sessionCode: 'B1',
      sessionTitle: 'Outlook',
      startDate: '2026-12-14',
      endDate: '2026-12-14',
    }),
    'Company could not be determined for this batch. Please select a company or program.'
  );
  assert.equal(
    validateTrainingSessionInput({
      companyId: 'c1',
      programId: 'p1',
      sessionCode: 'B1',
      sessionTitle: 'Outlook',
      startDate: '2026-12-15',
      endDate: '2026-12-14',
    }),
    'End Date cannot be earlier than Start Date.'
  );
});
