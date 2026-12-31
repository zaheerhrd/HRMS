import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deduplicateAndFilterPeriods,
  resolveNextSelectedPeriodId,
  PeriodLike,
} from './reportPeriodFilter';

const multiCompanyPeriods: PeriodLike[] = [
  { id: 'p-c1-jun27', companyId: 'comp-1', periodName: 'Jun - 2027', salaryMonth: '2027-06', status: 'OPEN' },
  { id: 'p-c2-jun27', companyId: 'comp-2', periodName: 'Jun - 2027', salaryMonth: '2027-06', status: 'OPEN' },
  { id: 'p-c3-jun27', companyId: 'comp-3', periodName: 'Jun - 2027', salaryMonth: '2027-06', status: 'OPEN' },
  { id: 'p-c4-jun27', companyId: 'comp-4', periodName: 'Jun - 2027', salaryMonth: '2027-06', status: 'OPEN' },
  { id: 'p-c1-may27', companyId: 'comp-1', periodName: 'May - 2027', salaryMonth: '2027-05', status: 'OPEN' },
  { id: 'p-c2-may27', companyId: 'comp-2', periodName: 'May - 2027', salaryMonth: '2027-05', status: 'FINALIZED' },
  { id: 'p-c3-may27', companyId: 'comp-3', periodName: 'May - 2027', salaryMonth: '2027-05', status: 'OPEN' },
  { id: 'p-c4-may27', companyId: 'comp-4', periodName: 'May - 2027', salaryMonth: '2027-05', status: 'OPEN' },
];

test('deduplicateAndFilterPeriods shows each month only once in chronological order when All Companies is selected', () => {
  const result = deduplicateAndFilterPeriods(multiCompanyPeriods, []);
  assert.equal(result.length, 2);
  assert.equal(result[0].salaryMonth, '2027-05');
  assert.equal(result[1].salaryMonth, '2027-06');
  // Prefers FINALIZED over OPEN for May 2027
  assert.equal(result[0].id, 'p-c2-may27');
});

test('deduplicateAndFilterPeriods returns periods for selected company only in chronological order', () => {
  const result = deduplicateAndFilterPeriods(multiCompanyPeriods, ['comp-3']);
  assert.equal(result.length, 2);
  assert.equal(result[0].id, 'p-c3-may27');
  assert.equal(result[1].id, 'p-c3-jun27');
});

test('resolveNextSelectedPeriodId maps same salaryMonth when switching company filter', () => {
  const comp3 = deduplicateAndFilterPeriods(multiCompanyPeriods, ['comp-3']);
  const nextId = resolveNextSelectedPeriodId(comp3, multiCompanyPeriods, 'p-c2-may27');
  assert.equal(nextId, 'p-c3-may27');
});
