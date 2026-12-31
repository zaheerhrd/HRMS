import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEvaluationPayload,
  validateEvaluationInput,
  encodeKeyTakeaways,
  decodeKeyTakeaways,
  normalizeEvaluationRecord,
  computeAverageOverallScore,
  isDuplicateEvaluationError,
  buildEvaluationsQueryUrl,
  parseStrictRating,
} from './trainingEvaluationHelper';

test('buildEvaluationPayload trims text and validates ratings', () => {
  const payload = buildEvaluationPayload({
    sessionId: ' 11111111-1111-4111-8111-111111111111 ',
    employeeId: ' 22222222-2222-4222-8222-222222222222 ',
    evaluationLevel: 'LEVEL_1_REACTION',
    trainerRating: 4,
    contentRating: 3,
    facilitiesRating: 5,
    overallRating: 2,
    keyLearnings: ' v good ',
    applicabilityToWork: ' learned a lot ',
    recommendToColleagues: true,
    feedbackComments: ' should be followed. ',
  });

  assert.equal(payload.sessionId, '11111111-1111-4111-8111-111111111111');
  assert.equal(payload.employeeId, '22222222-2222-4222-8222-222222222222');
  assert.equal(payload.keyLearnings, 'v good');
  assert.equal(payload.applicabilityToWork, 'learned a lot');
  assert.equal(payload.feedbackComments, 'should be followed.');
  assert.equal(validateEvaluationInput(payload), null);
});

test('validateEvaluationInput catches missing sessionId, employeeId, and out-of-range ratings', () => {
  assert.equal(
    validateEvaluationInput({ sessionId: '', employeeId: 'e1', trainerRating: 4, contentRating: 4, facilitiesRating: 4, overallRating: 4 }),
    'Please select a Cohort Batch.'
  );
  assert.equal(
    validateEvaluationInput({ sessionId: 's1', employeeId: '', trainerRating: 4, contentRating: 4, facilitiesRating: 4, overallRating: 4 }),
    'Please select an Employee Participant.'
  );
  assert.equal(
    validateEvaluationInput({ sessionId: 's1', employeeId: 'e1', trainerRating: 6, contentRating: 4, facilitiesRating: 4, overallRating: 4 }),
    'Trainer rating must be between 1 and 5.'
  );
});

test('encodeKeyTakeaways & decodeKeyTakeaways round-trip keyLearnings and applicabilityToWork losslessly', () => {
  const encoded = encodeKeyTakeaways('v good', 'learned a lot');
  assert.deepEqual(decodeKeyTakeaways(encoded), {
    keyLearnings: 'v good',
    applicabilityToWork: 'learned a lot',
  });

  const onlyApplicability = encodeKeyTakeaways('', 'daily line checks');
  assert.deepEqual(decodeKeyTakeaways(onlyApplicability), {
    keyLearnings: '',
    applicabilityToWork: 'daily line checks',
  });
});

test('normalizeEvaluationRecord maps DB columns to numeric UI fields and computes averages accurately', () => {
  const rec1 = normalizeEvaluationRecord({
    id: 'ev-1',
    employeeFullName: 'Faisal Tayyab',
    evaluatorType: 'LEVEL_1_REACTION',
    trainerRating: '4.0',
    contentRating: '3.0',
    logisticsRating: '5.0',
    overallSatisfaction: '2.0',
    recommendationScore: '5.0',
    keyTakeaways: encodeKeyTakeaways('v good', 'learned a lot'),
    comments: 'should be followed.',
    feedbackDate: '2026-12-14',
  });

  assert.equal(rec1.employeeName, 'Faisal Tayyab');
  assert.equal(rec1.facilitiesRating, 5);
  assert.equal(rec1.overallRating, 2);
  assert.equal(rec1.keyLearnings, 'v good');
  assert.equal(rec1.applicabilityToWork, 'learned a lot');
  assert.equal(rec1.feedbackComments, 'should be followed.');
  assert.equal(rec1.recommendToColleagues, true);

  assert.equal(computeAverageOverallScore([rec1, { overallRating: 4 }]), '3.0');
  assert.equal(computeAverageOverallScore([]), '0.0');
});

test('isDuplicateEvaluationError catches PG 23505 on err or err.cause', () => {
  assert.equal(isDuplicateEvaluationError({ cause: { code: '23505' } }), true);
  assert.equal(
    isDuplicateEvaluationError({ message: 'duplicate key value violates unique constraint "uq_session_emp_eval_type"' }),
    true
  );
});

test('buildEvaluationsQueryUrl and parseStrictRating handle ALL filter and rating bounds cleanly', () => {
  assert.equal(
    buildEvaluationsQueryUrl('ALL', 'comp-1'),
    '/api/training/evaluations?sessionId=ALL&companyId=comp-1'
  );
  assert.equal(
    buildEvaluationsQueryUrl('sess-1'),
    '/api/training/evaluations?sessionId=sess-1'
  );
  assert.deepEqual(parseStrictRating(4, 5, 'Trainer'), { value: '4.0' });
  assert.equal(parseStrictRating(0, 5, 'Trainer').error, 'Trainer rating must be between 1 and 5.');
  assert.equal(parseStrictRating(7, 5, 'Overall').error, 'Overall rating must be between 1 and 5.');
});

