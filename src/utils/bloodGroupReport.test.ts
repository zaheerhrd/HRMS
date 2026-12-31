import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBloodGroupDetailMatrix,
  buildBloodGroupReport,
  buildBloodGroupSummaryMatrix,
  normalizeBloodGroup,
} from './bloodGroupReport.ts';

test('normalizeBloodGroup standardizes common blood group formats', () => {
  assert.equal(normalizeBloodGroup('b positive'), 'B+');
  assert.equal(normalizeBloodGroup('o neg'), 'O-');
  assert.equal(normalizeBloodGroup('AB+ve'), 'AB+');
  assert.equal(normalizeBloodGroup(''), 'Not Recorded');
  assert.equal(normalizeBloodGroup('N/A'), 'Not Recorded');
});

test('buildBloodGroupReport groups, counts emergency contacts, and builds Excel matrices', () => {
  const { rows, summary } = buildBloodGroupReport([
    {
      id: '1',
      employeeId: 'E010',
      fullName: 'Ali',
      bloodGroup: 'o+',
      mobileNumber: '0300-1111111',
      emergencyContactName: 'Ahmed',
      emergencyContactRelation: 'Brother',
      emergencyContactPhone: '0300-9999999',
    },
    {
      id: '2',
      employeeId: 'E002',
      fullName: 'Sara',
      bloodGroup: 'A-',
      mobileNumber: '0301-2222222',
    },
    {
      id: '3',
      employeeId: 'E005',
      fullName: 'Usman',
      bloodGroup: null,
    },
  ]);

  assert.equal(rows[0].bloodGroup, 'A-');
  assert.equal(rows[1].bloodGroup, 'O+');
  assert.equal(rows[2].bloodGroup, 'Not Recorded');
  assert.equal(summary.totalEmployees, 3);
  assert.equal(summary.recordedCount, 2);
  assert.equal(summary.missingCount, 1);
  assert.equal(summary.withEmergencyContactCount, 1);

  const detail = buildBloodGroupDetailMatrix('CPI', 'Directory', rows);
  assert.equal(detail.length, 3 + rows.length + 1);

  const sumMatrix = buildBloodGroupSummaryMatrix('CPI', 'Summary', summary);
  assert.equal(sumMatrix.length, 3 + summary.breakdown.length + 1);
});

test('buildBloodGroupReport filters NOT_RECORDED and specific groups', () => {
  const list = [
    { id: '1', employeeId: 'E1', fullName: 'A', bloodGroup: 'B+' },
    { id: '2', employeeId: 'E2', fullName: 'B', bloodGroup: '' },
  ];
  assert.equal(buildBloodGroupReport(list, 'B+').rows.length, 1);
  assert.equal(buildBloodGroupReport(list, 'NOT_RECORDED').rows.length, 1);
});
