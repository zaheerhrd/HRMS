import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isPayrollAuthorized,
  isPayrollFinalizedOrClosed,
  getPayrollApprovalDossierBadge,
  getPayrollStatusPillClass,
} from './payrollPeriodStatus';

test('isPayrollAuthorized recognizes APPROVED, FINALIZED, PAID, and CLOSED', () => {
  for (const s of ['APPROVED', 'FINALIZED', 'PAID', 'CLOSED', 'finalized']) {
    assert.equal(isPayrollAuthorized(s), true, `Expected ${s} to be authorized`);
  }
  for (const s of ['DRAFT', 'REVIEW', 'APPROVAL_PENDING', 'REJECTED', '', null, undefined]) {
    assert.equal(isPayrollAuthorized(s), false, `Expected ${String(s)} not to be authorized`);
  }
});

test('isPayrollFinalizedOrClosed excludes APPROVED and pre-approval states', () => {
  for (const s of ['FINALIZED', 'PAID', 'CLOSED']) {
    assert.equal(isPayrollFinalizedOrClosed(s), true);
  }
  for (const s of ['APPROVED', 'APPROVAL_PENDING', 'REVIEW', 'DRAFT']) {
    assert.equal(isPayrollFinalizedOrClosed(s), false);
  }
});

test('getPayrollApprovalDossierBadge never shows awaiting sign-off for post-approval states', () => {
  assert.deepEqual(getPayrollApprovalDossierBadge('APPROVED'), {
    tone: 'emerald',
    label: 'AUTHORIZED FOR DISBURSEMENT',
  });
  assert.deepEqual(getPayrollApprovalDossierBadge('FINALIZED'), {
    tone: 'emerald',
    label: 'APPROVED & FINALIZED',
  });
  assert.deepEqual(getPayrollApprovalDossierBadge('PAID'), {
    tone: 'emerald',
    label: 'APPROVED & DISBURSED',
  });
  assert.deepEqual(getPayrollApprovalDossierBadge('CLOSED'), {
    tone: 'emerald',
    label: 'APPROVED & CLOSED',
  });
  assert.deepEqual(getPayrollApprovalDossierBadge('APPROVAL_PENDING'), {
    tone: 'amber',
    label: 'AWAITING EXECUTIVE SIGN-OFF',
  });
  assert.deepEqual(getPayrollApprovalDossierBadge('REVIEW'), {
    tone: 'amber',
    label: 'AWAITING EXECUTIVE SIGN-OFF',
  });
});

test('getPayrollStatusPillClass applies emerald styling for FINALIZED, PAID, CLOSED, and APPROVED', () => {
  for (const s of ['APPROVED', 'FINALIZED', 'PAID', 'CLOSED']) {
    assert.match(getPayrollStatusPillClass(s, true), /bg-emerald-100/);
  }
  assert.match(getPayrollStatusPillClass('APPROVAL_PENDING', true), /bg-amber-100/);
  assert.match(getPayrollStatusPillClass('REVIEW', true), /bg-blue-100/);
});
