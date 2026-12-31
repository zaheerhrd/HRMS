import test from 'node:test';
import assert from 'node:assert/strict';
import { formatDate, formatDateRange, formatDateTime, parseDateToDb } from './dateUtils';

test('formatDate always outputs dd-mm-yyyy across ISO strings, timestamps, and Dates', () => {
  assert.equal(formatDate('2026-06-30'), '30-06-2026');
  assert.equal(formatDate('2026-06-30T14:45:00.000Z'), '30-06-2026');
  assert.equal(formatDate('30/06/2026'), '30-06-2026');
  assert.equal(formatDate('05-12-2026'), '05-12-2026');
  assert.equal(formatDate(new Date(2026, 6, 13)), '13-07-2026');
  assert.equal(formatDate(null, '—'), '—');
});

test('formatDateRange formats start and end dates in dd-mm-yyyy', () => {
  assert.equal(formatDateRange('2026-06-30', '2027-06-30'), '30-06-2026 to 30-06-2027');
  assert.equal(formatDateRange('2026-07-13', '2026-07-15', ' → '), '13-07-2026 → 15-07-2026');
});

test('formatDateTime formats timestamp with dd-mm-yyyy date prefix', () => {
  const out = formatDateTime(new Date(2026, 11, 5, 9, 15));
  assert.equal(out, '05-12-2026 09:15 AM');
});

test('parseDateToDb normalizes dd-mm-yyyy into YYYY-MM-DD for API/DB storage', () => {
  assert.equal(parseDateToDb('30-06-2026'), '2026-06-30');
});
