import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getCountryOptions,
  getProvinceOptions,
  getCityOptions,
  resolveLocationOnCityChange,
  resolveLocationOnProvinceChange,
  resolveLocationOnCountryChange,
  GeoProvinceOption,
  GeoCityOption,
} from './geoCascade.ts';

const SAMPLE_PROVINCES: GeoProvinceOption[] = [
  { id: 'p-sindh', name: 'Sindh', country: 'Pakistan', isActive: true },
  { id: 'p-punjab', name: 'Punjab', country: 'Pakistan', isActive: true },
  { id: 'p-dubai', name: 'Dubai', country: 'UAE', isActive: true },
  { id: 'p-inactive', name: 'Old Territory', country: 'Pakistan', isActive: false },
];

const SAMPLE_CITIES: GeoCityOption[] = [
  { id: 'c-khi', name: 'Karachi', provinceId: 'p-sindh', provinceName: 'Sindh', country: 'Pakistan', isActive: true },
  { id: 'c-hyd', name: 'Hyderabad', provinceId: 'p-sindh', provinceName: 'Sindh', country: 'Pakistan', isActive: true },
  { id: 'c-lhr', name: 'Lahore', provinceId: 'p-punjab', provinceName: 'Punjab', country: 'Pakistan', isActive: true },
  { id: 'c-dxb', name: 'Dubai City', provinceId: 'p-dubai', provinceName: 'Dubai', country: 'UAE', isActive: true },
  { id: 'c-old', name: 'Ghost Town', provinceId: 'p-sindh', provinceName: 'Sindh', country: 'Pakistan', isActive: false },
];

describe('geoCascade helpers', () => {
  it('extracts unique active countries with Pakistan first and keeps legacy value', () => {
    const countries = getCountryOptions(SAMPLE_PROVINCES, SAMPLE_CITIES, 'United Kingdom');
    assert.deepEqual(countries, ['Pakistan', 'UAE', 'United Kingdom']);
  });

  it('filters active provinces by country and appends legacy province if missing', () => {
    const pkProvinces = getProvinceOptions(SAMPLE_PROVINCES, 'Pakistan', '');
    assert.deepEqual(pkProvinces.map((p) => p.name), ['Sindh', 'Punjab']);

    const withLegacy = getProvinceOptions(SAMPLE_PROVINCES, 'Pakistan', 'Balochistan');
    assert.deepEqual(withLegacy.map((p) => p.name), ['Sindh', 'Punjab', 'Balochistan']);
    assert.equal(withLegacy[2]?.isLegacy, true);
  });

  it('filters active cities by selected province and falls back cleanly', () => {
    const sindhCities = getCityOptions(SAMPLE_CITIES, SAMPLE_PROVINCES, 'Pakistan', 'Sindh', '');
    assert.deepEqual(sindhCities.map((c) => c.name), ['Karachi', 'Hyderabad']);

    const withLegacyCity = getCityOptions(SAMPLE_CITIES, SAMPLE_PROVINCES, 'Pakistan', 'Sindh', 'Sukkur');
    assert.deepEqual(withLegacyCity.map((c) => c.name), ['Karachi', 'Hyderabad', 'Sukkur']);
    assert.equal(withLegacyCity[2]?.isLegacy, true);
  });

  it('auto-fills province and country when choosing a city', () => {
    const resolved = resolveLocationOnCityChange('Lahore', SAMPLE_CITIES, SAMPLE_PROVINCES, '', '');
    assert.deepEqual(resolved, {
      city: 'Lahore',
      province: 'Punjab',
      country: 'Pakistan',
    });

    const resolvedUae = resolveLocationOnCityChange('Dubai City', SAMPLE_CITIES, SAMPLE_PROVINCES, '', 'Pakistan');
    assert.deepEqual(resolvedUae, {
      city: 'Dubai City',
      province: 'Dubai',
      country: 'UAE',
    });
  });

  it('clears mismatched city when switching province and preserves valid city', () => {
    const cleared = resolveLocationOnProvinceChange('Punjab', SAMPLE_PROVINCES, SAMPLE_CITIES, 'Karachi', 'Pakistan');
    assert.deepEqual(cleared, {
      city: '',
      province: 'Punjab',
      country: 'Pakistan',
    });

    const kept = resolveLocationOnProvinceChange('Sindh', SAMPLE_PROVINCES, SAMPLE_CITIES, 'Karachi', 'Pakistan');
    assert.deepEqual(kept, {
      city: 'Karachi',
      province: 'Sindh',
      country: 'Pakistan',
    });
  });

  it('clears mismatched province and city when switching country', () => {
    const switched = resolveLocationOnCountryChange('UAE', SAMPLE_PROVINCES, SAMPLE_CITIES, 'Sindh', 'Karachi');
    assert.deepEqual(switched, {
      country: 'UAE',
      province: '',
      city: '',
    });
  });
});
