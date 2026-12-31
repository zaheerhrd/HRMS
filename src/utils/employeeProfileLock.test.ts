import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  FINAL_SEPARATED_EMPLOYMENT_STATUS,
  evaluateProfileMutationAccess,
  getFinalSeparatedEmploymentStatus,
  isEmployeeProfileLocked,
  isSeparatedEmploymentStatus,
  isSuperAdminUser,
} from './employeeProfileLock.ts';

describe('employeeProfileLock pure helpers', () => {
  it('treats active, confirmed, probation, and notice-period employees as unlocked', () => {
    assert.equal(isEmployeeProfileLocked({ status: 'ACTIVE', employmentStatus: 'ACTIVE' }), false);
    assert.equal(isEmployeeProfileLocked({ status: 'ACTIVE', employmentStatus: 'CONFIRMED' }), false);
    assert.equal(isEmployeeProfileLocked({ status: 'ACTIVE', employmentStatus: 'PROBATION' }), false);
    assert.equal(isEmployeeProfileLocked({ status: 'ACTIVE', employmentStatus: 'NOTICE_PERIOD' }), false);
  });

  it('returns INACTIVE as the final employment status for settled/closed separations', () => {
    assert.equal(FINAL_SEPARATED_EMPLOYMENT_STATUS, 'INACTIVE');
    assert.equal(getFinalSeparatedEmploymentStatus(), 'INACTIVE');
    assert.equal(isSeparatedEmploymentStatus('INACTIVE'), true);
  });

  it('locks employees when status is INACTIVE or employmentStatus is separated', () => {
    assert.equal(isEmployeeProfileLocked({ status: 'INACTIVE', employmentStatus: 'ACTIVE' }), true);
    assert.equal(isEmployeeProfileLocked({ status: 'ACTIVE', employmentStatus: 'RESIGNED' }), true);
    assert.equal(isEmployeeProfileLocked({ status: 'INACTIVE', employmentStatus: 'TERMINATED' }), true);
    assert.equal(isSeparatedEmploymentStatus('RETIRED'), true);
    assert.equal(isSeparatedEmploymentStatus('CONTRACT_EXPIRED'), true);
    assert.equal(isSeparatedEmploymentStatus('NOTICE_PERIOD'), false);
  });

  it('detects SUPER_ADMIN from isSuperAdmin flag or role arrays', () => {
    assert.equal(isSuperAdminUser({ isSuperAdmin: true }), true);
    assert.equal(isSuperAdminUser({ roles: [{ roleCode: 'SUPER_ADMIN' }] }), true);
    assert.equal(isSuperAdminUser({ roles: [{ roleCode: 'HR_ADMIN' }] }), false);
    assert.equal(isSuperAdminUser(null), false);
  });

  it('enforces read-only lock for non-super-admins and requires reason for SUPER_ADMIN override', () => {
    const resigned = { status: 'INACTIVE', employmentStatus: 'RESIGNED' };

    const active = evaluateProfileMutationAccess({
      employee: { status: 'ACTIVE', employmentStatus: 'CONFIRMED' },
      isSuperAdmin: false,
    });
    assert.deepEqual(active, { allowed: true, requiresAuditOverride: false });

    const nonAdmin = evaluateProfileMutationAccess({
      employee: resigned,
      isSuperAdmin: false,
      overrideReason: 'Fixing typo',
    });
    assert.equal(nonAdmin.allowed, false);
    if (!nonAdmin.allowed) assert.equal(nonAdmin.code, 'PROFILE_LOCKED');

    const adminNoReason = evaluateProfileMutationAccess({
      employee: resigned,
      isSuperAdmin: true,
      overrideReason: 'fix',
    });
    assert.equal(adminNoReason.allowed, false);
    if (!adminNoReason.allowed) assert.equal(adminNoReason.code, 'OVERRIDE_REASON_REQUIRED');

    const adminValid = evaluateProfileMutationAccess({
      employee: resigned,
      isSuperAdmin: true,
      overrideReason: 'Correcting LWD typo from 2027-07-19 to 2026-07-19',
    });
    assert.deepEqual(adminValid, { allowed: true, requiresAuditOverride: true });
  });
});
