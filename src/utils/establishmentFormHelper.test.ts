import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPrefillFromLocation,
  filterLocationsForCompany,
  getLocationDisplayName,
  normalizeLocationsPayload,
} from './establishmentFormHelper.ts';

test('normalizeLocationsPayload handles raw /api/locations arrays and wrapped responses', () => {
  const raw = [{ id: '1', locationName: 'SKP Plant', companyId: 'c1' }];
  assert.equal(normalizeLocationsPayload(raw).length, 1);
  assert.equal(normalizeLocationsPayload({ locations: raw }).length, 1);
  assert.equal(normalizeLocationsPayload({ data: raw }).length, 1);
  assert.equal(normalizeLocationsPayload(null).length, 0);
});

test('filterLocationsForCompany includes selected company locations plus shared locations', () => {
  const all = [
    { id: 'l1', companyId: 'c1', locationName: 'GPI Plant 1', status: 'ACTIVE' },
    { id: 'l2', companyId: 'c2', locationName: 'CPI Plant 1', status: 'ACTIVE' },
    { id: 'l3', companyId: null, locationName: 'Shared Regional Office', status: 'ACTIVE' },
    { id: 'l4', companyId: 'c1', locationName: 'Old Inactive', status: 'INACTIVE' },
  ];

  const filtered = filterLocationsForCompany(all, 'c1');
  assert.deepEqual(filtered.map((l) => l.id), ['l1', 'l3']);
  assert.equal(getLocationDisplayName(filtered[0]), 'GPI Plant 1');
});

test('buildPrefillFromLocation resolves code, type, jurisdiction, and company NTN', () => {
  const prefill = buildPrefillFromLocation({
    location: {
      id: 'l1',
      companyId: 'c1',
      locationCode: 'GPI-SKP-01',
      locationName: 'Sheikhupura Plant',
      locationType: 'Plant',
      city: 'Sheikhupura',
      province: 'Punjab',
    },
    company: {
      id: 'c1',
      companyName: 'Gifto Plastic Industries',
      ntn: '4100221-8',
      strn: '3277001122334',
      province: 'Punjab',
    },
  });

  assert.equal(prefill.establishmentCode, 'GPI-SKP-01');
  assert.equal(prefill.establishmentName, 'Gifto Plastic Industries — Sheikhupura Plant');
  assert.equal(prefill.establishmentType, 'MANUFACTURING_PLANT');
  assert.equal(prefill.jurisdictionCode, 'PUNJAB');
  assert.equal(prefill.factoryActApplicable, true);
  assert.equal(prefill.shopsActApplicable, false);
  assert.equal(prefill.fbrNtn, '4100221-8');
});
