import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidUuid,
  toUuidOrNull,
  isUnsetOrDefaultCompanyId,
  buildNextReference,
  buildIncidentInsertPayload,
} from './safetyPayloadHelpers';

const VALID_UUID = '162cd40f-6ffa-4292-b535-4ffe4926dd28';
const VALID_UUID_2 = 'a81bc81b-dead-4e5e-abff-986572112345';

test('toUuidOrNull rejects "default", empty strings, and invalid UUIDs', () => {
  assert.equal(toUuidOrNull('default'), null);
  assert.equal(toUuidOrNull(''), null);
  assert.equal(toUuidOrNull('   '), null);
  assert.equal(toUuidOrNull(null), null);
  assert.equal(toUuidOrNull(undefined), null);
  assert.equal(toUuidOrNull('not-a-uuid'), null);
  assert.equal(toUuidOrNull(`  ${VALID_UUID}  `), VALID_UUID);
  assert.equal(isValidUuid(VALID_UUID), true);
  assert.equal(isValidUuid('default'), false);
});

test('isUnsetOrDefaultCompanyId identifies sentinel and missing values', () => {
  assert.equal(isUnsetOrDefaultCompanyId('default'), true);
  assert.equal(isUnsetOrDefaultCompanyId('DEFAULT'), true);
  assert.equal(isUnsetOrDefaultCompanyId('all'), true);
  assert.equal(isUnsetOrDefaultCompanyId(''), true);
  assert.equal(isUnsetOrDefaultCompanyId(undefined), true);
  assert.equal(isUnsetOrDefaultCompanyId(null), true);
  assert.equal(isUnsetOrDefaultCompanyId(VALID_UUID), false);
});

test('buildNextReference avoids collisions after deletions by incrementing max existing suffix', () => {
  assert.equal(buildNextReference('INC-2026', [], 3), 'INC-2026-001');
  assert.equal(
    buildNextReference('INC-2026', ['INC-2026-001', 'INC-2026-003'], 3),
    'INC-2026-004'
  );
  assert.equal(
    buildNextReference('INC-2026', ['INC-2025-099', 'INC-2026-009'], 3),
    'INC-2026-010'
  );
});

test('buildIncidentInsertPayload normalizes UUIDs and trims/sanitizes fields', () => {
  const payload = buildIncidentInsertPayload(
    {
      companyId: 'default',
      locationId: '',
      departmentId: 'invalid-dept',
      reportedByEmployeeId: VALID_UUID_2,
      title: '  handcut  ',
      description: 'helsfsjfsd ',
      immediateActionTaken: 'asddljflksjfklas',
      incidentCategory: 'MACHINERY_PINCH',
      incidentSeverity: 'FIRST_AID_ONLY',
      incidentDate: '2026-02-01',
      incidentTime: '10:30',
      specificArea: 'Injection Moulding Hall Bay 2',
      reportedByName: 'Safety Shift Inspector',
      equipmentMachineryInvolved: 'KraussMaffei 500T Press',
      supervisorInCharge: 'Zahid Iqbal (Shift In-charge)',
      isInjuryInvolved: true,
      isLostTimeInjury: false,
      lostWorkDays: 0,
    },
    VALID_UUID,
    'INC-2026-002'
  );

  assert.equal(payload.companyId, VALID_UUID);
  assert.equal(payload.locationId, null);
  assert.equal(payload.departmentId, null);
  assert.equal(payload.reportedByEmployeeId, VALID_UUID_2);
  assert.equal(payload.incidentReference, 'INC-2026-002');
  assert.equal(payload.title, 'handcut');
  assert.equal(payload.description, 'helsfsjfsd');
  assert.equal(payload.incidentDate, '2026-02-01');
  assert.equal(payload.lostWorkDays, 0);
});
