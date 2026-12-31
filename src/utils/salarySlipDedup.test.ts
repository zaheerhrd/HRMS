import test from 'node:test';
import assert from 'node:assert/strict';
import { deduplicateSalarySlips } from './salarySlipDedup';

test('deduplicateSalarySlips collapses identical slip rows and preserves order', () => {
  const slips = [
    { id: '1', payrollPeriodId: 'p-1', employeeId: 'e-1', slipNumber: 'SLIP-2026-07-DC6B77', createdAt: '2026-07-31T10:00:00Z', netSalary: '295020.00' },
    { id: '2', payrollPeriodId: 'p-1', employeeId: 'e-2', slipNumber: 'SLIP-2026-07-AAAAAA', createdAt: '2026-07-31T10:00:00Z', netSalary: '150000.00' },
    { id: '3', payrollPeriodId: 'p-1', employeeId: 'e-1', slipNumber: 'SLIP-2026-07-DC6B77', createdAt: '2026-08-01T08:00:00Z', netSalary: '295500.00' },
  ];

  const deduped = deduplicateSalarySlips(
    slips,
    (s) => `${s.payrollPeriodId}::${s.employeeId}`,
    (s) => s.createdAt
  );

  assert.equal(deduped.length, 2);
  assert.equal(deduped[0].id, '3');
  assert.equal(deduped[0].netSalary, '295500.00');
  assert.equal(deduped[1].id, '2');
});

test('deduplicateSalarySlips keeps newer record even when older appears later in array', () => {
  const slips = [
    { id: 'new', key: 'k1', ts: '2026-08-02T00:00:00Z' },
    { id: 'old', key: 'k1', ts: '2026-08-01T00:00:00Z' },
  ];

  const deduped = deduplicateSalarySlips(slips, (s) => s.key, (s) => s.ts);
  assert.equal(deduped.length, 1);
  assert.equal(deduped[0].id, 'new');
});

test('deduplicateSalarySlips keeps separate periods for the same employee', () => {
  const slips = [
    { id: '1', payrollPeriodId: 'p-1', employeeId: 'e-1', createdAt: '2026-07-31T10:00:00Z' },
    { id: '2', payrollPeriodId: 'p-2', employeeId: 'e-1', createdAt: '2026-08-31T10:00:00Z' },
  ];

  const deduped = deduplicateSalarySlips(
    slips,
    (s) => `${s.payrollPeriodId}::${s.employeeId}`,
    (s) => s.createdAt
  );
  assert.equal(deduped.length, 2);
});
