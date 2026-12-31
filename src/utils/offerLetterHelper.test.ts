import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGenerateOfferPayload,
  validateGenerateOfferInput,
  nextOfferSequenceNumber,
  type OfferFormState,
} from './offerLetterHelper';

const baseForm: OfferFormState = {
  applicationId: 'app-1',
  positionId: 'pos-1',
  designationId: 'desig-1',
  gradeId: 'grade-1',
  baseSalary: 120000,
  houseRentAllowance: 45000,
  utilityAllowance: 10000,
  conveyanceAllowance: 15000,
  grossSalary: 190000,
  benefitsSummary: 'Medical OPD/IPD',
  joiningDate: '2027-01-12',
  expiryDate: '2026-12-20',
};

test('buildGenerateOfferPayload attaches candidateId and allowancesBreakdown cleanly', () => {
  const payload = buildGenerateOfferPayload(baseForm, [
    { id: 'app-1', candidateId: 'cand-99' },
  ]);

  assert.equal(payload.candidateId, 'cand-99');
  assert.deepEqual(payload.allowancesBreakdown, {
    houseRent: 45000,
    utility: 10000,
    conveyance: 15000,
  });
  assert.equal(validateGenerateOfferInput(payload), null);
});

test('validateGenerateOfferInput catches missing gradeId and invalid salary', () => {
  assert.equal(
    validateGenerateOfferInput({ ...baseForm, gradeId: '' }),
    'Please select a Grade.'
  );
  assert.equal(
    validateGenerateOfferInput({ ...baseForm, grossSalary: 0 }),
    'Gross monthly salary must be greater than zero.'
  );
});

test('nextOfferSequenceNumber increments past highest existing sequence even with gaps', () => {
  assert.equal(nextOfferSequenceNumber([], 2026), 'OFF-2026-0001');
  assert.equal(
    nextOfferSequenceNumber(['OFF-2025-0010', 'OFF-2026-0002', 'OFF-2026-0005'], 2026),
    'OFF-2026-0006'
  );
});
