import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCnicExpiryDetailMatrix,
  buildCnicExpiryReport,
  buildCnicExpirySummaryMatrix,
  classifyCnicExpiry,
  computeDaysUntil,
} from './cnicExpiryReport.ts';

test('computeDaysUntil computes exact UTC day differences', () => {
  assert.equal(computeDaysUntil('2026-12-30', '2026-12-20'), 10);
  assert.equal(computeDaysUntil('2026-12-15', '2026-12-20'), -5);
  assert.equal(computeDaysUntil(null, '2026-12-20'), null);
});

test('classifyCnicExpiry classifies expired, 30/60/90, valid, and missing buckets', () => {
  assert.equal(classifyCnicExpiry('', '2027-01-01', '2026-12-20').status, 'MISSING_CNIC');
  assert.equal(classifyCnicExpiry('35202-1234567-1', null, '2026-12-20').status, 'MISSING_EXPIRY');
  assert.equal(classifyCnicExpiry('35202-1234567-1', '2026-12-19', '2026-12-20').status, 'EXPIRED');
  assert.equal(classifyCnicExpiry('35202-1234567-1', '2027-01-10', '2026-12-20').status, 'EXPIRING_30');
  assert.equal(classifyCnicExpiry('35202-1234567-1', '2027-02-05', '2026-12-20').status, 'EXPIRING_60');
  assert.equal(classifyCnicExpiry('35202-1234567-1', '2027-03-10', '2026-12-20').status, 'EXPIRING_90');
  assert.equal(classifyCnicExpiry('35202-1234567-1', '2028-06-01', '2026-12-20').status, 'VALID');
});

test('buildCnicExpiryReport sorts urgent records first and aggregates summary accurately', () => {
  const { rows, summary } = buildCnicExpiryReport(
    [
      { id: '1', employeeId: 'E001', fullName: 'Valid Emp', departmentName: 'IT', cnicNumber: '35202-1111111-1', expiryDate: '2029-01-01' },
      { id: '2', employeeId: 'E002', fullName: 'Expired Emp', departmentName: 'HR', cnicNumber: '35202-2222222-1', expiryDate: '2026-12-01' },
      { id: '3', employeeId: 'E003', fullName: 'Soon Emp', departmentName: 'HR', cnicNumber: '35202-3333333-1', expiryDate: '2027-01-05' },
      { id: '4', employeeId: 'E004', fullName: 'Missing Emp', departmentName: 'IT', cnicNumber: '', expiryDate: null },
    ],
    { referenceDate: '2026-12-20' }
  );

  assert.equal(rows[0].employeeId, 'E002');
  assert.equal(rows[1].employeeId, 'E003');
  assert.equal(rows[2].employeeId, 'E004');
  assert.equal(rows[3].employeeId, 'E001');
  assert.equal(summary.expiredCount, 1);
  assert.equal(summary.expiring30Count, 1);
  assert.equal(summary.missingCnicCount, 1);
  assert.equal(summary.validCount, 1);
  assert.equal(summary.actionRequiredCount, 3);

  const detail = buildCnicExpiryDetailMatrix('CPI', 'As of 20-Dec-2026', rows);
  assert.equal(detail.length, 3 + rows.length + 1);

  const sumMatrix = buildCnicExpirySummaryMatrix('CPI', 'As of 20-Dec-2026', summary);
  assert.equal(sumMatrix.length, 3 + summary.byDepartment.length + 1);
});

test('buildCnicExpiryReport filters ACTION_REQUIRED properly', () => {
  const { rows } = buildCnicExpiryReport(
    [
      { id: '1', employeeId: 'E001', fullName: 'Valid Emp', cnicNumber: '35202-1111111-1', expiryDate: '2029-01-01' },
      { id: '2', employeeId: 'E002', fullName: 'Expired Emp', cnicNumber: '35202-2222222-1', expiryDate: '2026-12-01' },
    ],
    { referenceDate: '2026-12-20', statusFilter: 'ACTION_REQUIRED' }
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].employeeId, 'E002');
});
