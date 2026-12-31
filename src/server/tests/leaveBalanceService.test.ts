import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEntitlementSummary,
  computeReconciledEntitlementState,
  formatLeaveDays,
} from '../../utils/leaveBalanceCalculations.ts';

test('Annual leave summary computes 21% used and 11 remaining without double-counting entitledDays + accrued', () => {
  const summary = computeEntitlementSummary({
    entitledDays: '14.00',
    openingBalance: '0.00',
    carriedForward: '0.00',
    accrued: '14.00',
    adjustment: '0.00',
    consumed: '3.00',
    pendingApproval: '0.00',
    encashed: '0.00',
    expired: '0.00',
    closingBalance: '11.00',
  });

  assert.equal(summary.totalQuota, 14);
  assert.equal(summary.consumed, 3);
  assert.equal(summary.closingBalance, 11);
  assert.equal(summary.availableAfterPending, 11);
  assert.equal(summary.percentageUsed, 21);
});

test('Reconciliation heals drifted consumed=11 / closing=3 when only 3 working days are approved', () => {
  const reconciled = computeReconciledEntitlementState({
    entitledDays: '14.00',
    openingBalance: '0.00',
    carriedForward: '0.00',
    accrued: '14.00',
    adjustment: '0.00',
    consumed: '11.00',
    pendingApproval: '0.00',
    encashed: '0.00',
    expired: '0.00',
    closingBalance: '3.00',
    approvedApplicationsTotal: 3,
    pendingApplicationsTotal: 0,
    standaloneLeaveUsedTotal: 0,
    accrualLedgerTotal: 14,
  });

  assert.equal(reconciled.needsUpdate, true);
  assert.equal(reconciled.normalizedDuplicateAccrual, false);
  assert.equal(reconciled.consumed, 3);
  assert.equal(reconciled.pendingApproval, 0);
  assert.equal(reconciled.closingBalance, 11);
  assert.equal(reconciled.totalQuota, 14);
  assert.equal(reconciled.percentageUsed, 21);
  assert.equal(reconciled.availableAfterPending, 11);
});

test('Reconciliation normalizes onboarding duplicate accrual when no accrual transactions exist', () => {
  const reconciled = computeReconciledEntitlementState({
    entitledDays: '14.00',
    openingBalance: '14.00',
    carriedForward: '0.00',
    accrued: '14.00',
    adjustment: '0.00',
    consumed: '0.00',
    pendingApproval: '0.00',
    encashed: '0.00',
    expired: '0.00',
    closingBalance: '14.00',
    approvedApplicationsTotal: 3,
    pendingApplicationsTotal: 0,
    standaloneLeaveUsedTotal: 0,
    accrualLedgerTotal: 0,
  });

  assert.equal(reconciled.needsUpdate, true);
  assert.equal(reconciled.normalizedDuplicateAccrual, true);
  assert.equal(reconciled.accrued, 0);
  assert.equal(reconciled.consumed, 3);
  assert.equal(reconciled.closingBalance, 11);
  assert.equal(reconciled.totalQuota, 14);
});

test('Reconciliation preserves carry-forward, adjustments, encashment, pending holds, and standalone manual usage', () => {
  const reconciled = computeReconciledEntitlementState({
    entitledDays: '14.00',
    openingBalance: '0.00',
    carriedForward: '4.00',
    accrued: '14.00',
    adjustment: '2.00',
    consumed: '2.00',
    pendingApproval: '5.00',
    encashed: '3.00',
    expired: '0.00',
    closingBalance: '15.00',
    approvedApplicationsTotal: 3,
    pendingApplicationsTotal: 2,
    standaloneLeaveUsedTotal: 1,
    accrualLedgerTotal: 14,
  });

  assert.equal(reconciled.needsUpdate, true);
  assert.equal(reconciled.totalQuota, 20);
  assert.equal(reconciled.consumed, 4);
  assert.equal(reconciled.pendingApproval, 2);
  assert.equal(reconciled.closingBalance, 13);
  assert.equal(reconciled.availableAfterPending, 11);
  assert.equal(reconciled.percentageUsed, 20);
});

test('Reconciliation reports no update needed when entitlement matches approved and pending leaves', () => {
  const reconciled = computeReconciledEntitlementState({
    entitledDays: '14.00',
    openingBalance: '14.00',
    carriedForward: '0.00',
    accrued: '0.00',
    adjustment: '0.00',
    consumed: '3.00',
    pendingApproval: '1.00',
    encashed: '0.00',
    expired: '0.00',
    closingBalance: '11.00',
    approvedApplicationsTotal: 3,
    pendingApplicationsTotal: 1,
    standaloneLeaveUsedTotal: 0,
    accrualLedgerTotal: 0,
  });

  assert.equal(reconciled.needsUpdate, false);
  assert.equal(reconciled.availableAfterPending, 10);
});

test('formatLeaveDays strips unnecessary .00 decimals while preserving half-days', () => {
  assert.equal(formatLeaveDays('11.00'), '11');
  assert.equal(formatLeaveDays(3), '3');
  assert.equal(formatLeaveDays('3.50'), '3.5');
  assert.equal(formatLeaveDays('2.25'), '2.25');
});
