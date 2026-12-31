import test from 'node:test';
import assert from 'node:assert/strict';
import {
  shouldAutoCloseVacancy,
  computeVacancyHeadcountSummary,
  canApplyToVacancy,
  canConvertToVacancy,
  shouldAutoCloseRequisition,
  isValidVacancyStatus,
} from './vacancyLifecycleHelper';

test('shouldAutoCloseVacancy triggers CLOSED when joined candidates meet or exceed approved headcount', () => {
  assert.equal(shouldAutoCloseVacancy({ currentStatus: 'OPEN', approvedHeadcount: 1, joinedCount: 1 }), true);
  assert.equal(shouldAutoCloseVacancy({ currentStatus: 'ON_HOLD', approvedHeadcount: 2, joinedCount: 2 }), true);
  assert.equal(shouldAutoCloseVacancy({ currentStatus: 'OPEN', approvedHeadcount: 2, joinedCount: 1 }), false);
  assert.equal(shouldAutoCloseVacancy({ currentStatus: 'CLOSED', approvedHeadcount: 1, joinedCount: 1 }), false);
});

test('computeVacancyHeadcountSummary computes filled status, remaining seats, and effective CLOSED status', () => {
  const filledVac = computeVacancyHeadcountSummary({
    approvedHeadcount: 1,
    joinedCount: 1,
    activeAssignedCount: 1,
    candidatesInProcessCount: 1,
    status: 'OPEN',
  });

  assert.equal(filledVac.status, 'CLOSED');
  assert.equal(filledVac.isFilled, true);
  assert.equal(filledVac.availableVacancies, 0);
  assert.equal(filledVac.currentFilledHeadcount, 1);
  assert.equal(filledVac.candidatesInProcess, 1);

  const partialVac = computeVacancyHeadcountSummary({
    approvedHeadcount: 3,
    joinedCount: 1,
    activeAssignedCount: 1,
    candidatesInProcessCount: 2,
    status: 'OPEN',
  });
  assert.equal(partialVac.status, 'OPEN');
  assert.equal(partialVac.isFilled, false);
  assert.equal(partialVac.availableVacancies, 2);
});

test('canApplyToVacancy and canConvertToVacancy block closed, cancelled, and full vacancies', () => {
  assert.equal(canApplyToVacancy({ status: 'OPEN', approvedHeadcount: 2, joinedCount: 1 }).allowed, true);
  assert.equal(canApplyToVacancy({ status: 'CLOSED', approvedHeadcount: 1, joinedCount: 1 }).allowed, false);
  assert.equal(canApplyToVacancy({ status: 'OPEN', approvedHeadcount: 1, joinedCount: 1 }).allowed, false);
  assert.equal(canApplyToVacancy({ status: 'ON_HOLD', approvedHeadcount: 1, joinedCount: 0 }).allowed, false);

  assert.equal(canConvertToVacancy({ status: 'OPEN', approvedHeadcount: 1, joinedCount: 0 }).allowed, true);
  assert.equal(canConvertToVacancy({ status: 'CLOSED', approvedHeadcount: 1, joinedCount: 1 }).allowed, false);
  assert.equal(canConvertToVacancy({ status: 'CANCELLED', approvedHeadcount: 1, joinedCount: 0 }).allowed, false);
});

test('shouldAutoCloseRequisition closes approved requisition when all linked vacancies are closed/cancelled', () => {
  assert.equal(
    shouldAutoCloseRequisition({
      requisitionStatus: 'APPROVED',
      linkedVacancies: [{ status: 'CLOSED' }],
    }),
    true
  );
  assert.equal(
    shouldAutoCloseRequisition({
      requisitionStatus: 'APPROVED',
      linkedVacancies: [{ status: 'CLOSED' }, { status: 'OPEN' }],
    }),
    false
  );
  assert.equal(
    shouldAutoCloseRequisition({
      requisitionStatus: 'DRAFT',
      linkedVacancies: [{ status: 'CLOSED' }],
    }),
    false
  );
  assert.equal(isValidVacancyStatus('CLOSED'), true);
  assert.equal(isValidVacancyStatus('INVALID'), false);
});
