import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeMissingOrgEstablishments,
  mapLocationTypeToEstablishmentType,
  mapProvinceToJurisdiction,
} from './complianceEstablishmentSyncHelper.ts';

test('mapLocationTypeToEstablishmentType and mapProvinceToJurisdiction map HRMS fields accurately', () => {
  assert.equal(mapLocationTypeToEstablishmentType('Plant'), 'MANUFACTURING_PLANT');
  assert.equal(mapLocationTypeToEstablishmentType('Head Office'), 'OFFICE');
  assert.equal(mapLocationTypeToEstablishmentType('Warehouse'), 'WAREHOUSE');

  assert.equal(mapProvinceToJurisdiction('Punjab'), 'PUNJAB');
  assert.equal(mapProvinceToJurisdiction('Khyber Pakhtunkhwa'), 'KHYBER_PAKHTUNKHWA');
  assert.equal(mapProvinceToJurisdiction('Islamabad'), 'ISLAMABAD_CAPITAL_TERRITORY');
});

test('computeMissingOrgEstablishments auto-links missing company locations and companies without locations idempotently', () => {
  const companies = [
    {
      id: 'comp-cpi',
      companyCode: 'CPI',
      companyName: 'Continental Plastic Industries',
      legalName: 'Continental Plastic Industries (Pvt.) Ltd.',
      ntn: '2847192-4',
      strn: '3277876100119',
      province: 'Punjab',
      city: 'Lahore',
      status: 'ACTIVE',
    },
    {
      id: 'comp-gpi',
      companyCode: 'GPI',
      companyName: 'Gifto Plastic Industries',
      legalName: 'Gifto Plastic Industries (SMC-Private) Limited',
      ntn: '4100221-8',
      province: 'Punjab',
      city: 'Sheikhupura',
      status: 'ACTIVE',
    },
  ];

  const locations = [
    {
      id: 'loc-skp',
      companyId: 'comp-cpi',
      locationCode: 'SKP-PLT',
      locationName: 'Sheikhupura Plant',
      locationType: 'Plant',
      city: 'Sheikhupura',
      province: 'Punjab',
      status: 'ACTIVE',
    },
    {
      id: 'loc-gpi-fac',
      companyId: 'comp-gpi',
      locationCode: 'GPI-PLT-01',
      locationName: 'Gifto Polymer Factory',
      locationType: 'Plant',
      city: 'Sheikhupura',
      province: 'Khyber Pakhtunkhwa',
      status: 'ACTIVE',
    },
  ];

  const existingEstablishments = [
    {
      id: 'est-existing',
      companyId: 'comp-cpi',
      locationId: null,
      establishmentCode: 'SKP-PLT',
      establishmentName: 'CPI Sheikhupura Plant',
      fbrNtn: null,
      fbrStrn: null,
    },
  ];

  const firstPass = computeMissingOrgEstablishments({
    companies,
    locations,
    existingEstablishments,
  });

  // Backfills unlinked CPI establishment matching SKP-PLT
  assert.equal(firstPass.backfills.length, 1);
  assert.equal(firstPass.backfills[0].id, 'est-existing');
  assert.equal(firstPass.backfills[0].locationId, 'loc-skp');
  assert.equal(firstPass.backfills[0].fbrNtn, '2847192-4');

  // Creates establishment for GPI location
  assert.equal(firstPass.toInsert.length, 1);
  assert.equal(firstPass.toInsert[0].companyId, 'comp-gpi');
  assert.equal(firstPass.toInsert[0].locationId, 'loc-gpi-fac');
  assert.equal(firstPass.toInsert[0].establishmentType, 'MANUFACTURING_PLANT');
  assert.equal(firstPass.toInsert[0].jurisdictionCode, 'KHYBER_PAKHTUNKHWA');
  assert.equal(firstPass.toInsert[0].socialSecurityInstitution, 'KPK_ESSI');
  assert.equal(firstPass.toInsert[0].fbrNtn, '4100221-8');

  // Second pass once persisted creates nothing
  const secondPass = computeMissingOrgEstablishments({
    companies,
    locations,
    existingEstablishments: [
      { ...existingEstablishments[0], locationId: 'loc-skp', fbrNtn: '2847192-4' },
      {
        id: 'est-gpi-new',
        companyId: 'comp-gpi',
        locationId: 'loc-gpi-fac',
        establishmentCode: firstPass.toInsert[0].establishmentCode,
        establishmentName: firstPass.toInsert[0].establishmentName,
        fbrNtn: firstPass.toInsert[0].fbrNtn,
        fbrStrn: firstPass.toInsert[0].fbrStrn,
      },
    ],
  });
  assert.equal(secondPass.toInsert.length, 0);
  assert.equal(secondPass.backfills.length, 0);
});

test('computeMissingOrgEstablishments creates HQ fallback for active companies with zero locations', () => {
  const result = computeMissingOrgEstablishments({
    companies: [
      {
        id: 'comp-nex',
        companyCode: 'NEX',
        companyName: 'Nexa Polymers',
        legalName: 'Nexa Polymers (Pvt.) Ltd.',
        ntn: '7788991-2',
        province: 'Islamabad',
        city: 'Islamabad',
        status: 'ACTIVE',
      },
    ],
    locations: [],
    existingEstablishments: [],
  });

  assert.equal(result.toInsert.length, 1);
  assert.equal(result.toInsert[0].companyId, 'comp-nex');
  assert.equal(result.toInsert[0].locationId, null);
  assert.equal(result.toInsert[0].establishmentCode, 'NEX-HQ');
  assert.equal(result.toInsert[0].jurisdictionCode, 'ISLAMABAD_CAPITAL_TERRITORY');
});
