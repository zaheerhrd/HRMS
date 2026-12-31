import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractEmployeeArray,
  normalizeEmployeeOptions,
  filterSelectableEmployees,
  filterAndRankEmployees,
  findSelectedEmployeeOption,
  isUuidLike,
  resolveEmployeeDisplayState,
} from './employeeSearch.ts';

describe('employeeSearch helpers', () => {
  const samplePayload = {
    employees: [
      {
        id: '162cd40f-6ffa-4292-b535-4ffe4926dd28',
        employeeId: 'C-10110',
        firstName: 'Muhammad',
        lastName: 'Asim',
        fullName: 'Muhammad Asim',
        departmentName: 'Quality',
        designationName: 'QC Inspector',
      },
      {
        id: '222cd40f-6ffa-4292-b535-4ffe4926dd29',
        employeeId: 'C-10111',
        firstName: 'Qurban',
        lastName: 'Ali',
        fullName: 'Qurban Ali',
        departmentName: 'CSD Preform',
        designationName: 'Junior Operator',
      },
    ],
    stats: { total: 2 },
  };

  it('extracts employee arrays from both raw arrays and wrapped API response objects', () => {
    assert.equal(extractEmployeeArray(samplePayload).length, 2);
    assert.equal(extractEmployeeArray({ data: samplePayload.employees }).length, 2);
    assert.equal(extractEmployeeArray(samplePayload.employees).length, 2);
    assert.deepEqual(extractEmployeeArray(null), []);
    assert.deepEqual(extractEmployeeArray({}), []);
  });

  it('normalizes options and finds selected option by id, employeeId, or code', () => {
    const options = normalizeEmployeeOptions(samplePayload);
    assert.equal(options.length, 2);
    assert.equal(options[0].code, 'C-10110');
    assert.equal(options[0].name, 'Muhammad Asim');

    assert.equal(
      findSelectedEmployeeOption(options, '162cd40f-6ffa-4292-b535-4ffe4926dd28')?.name,
      'Muhammad Asim'
    );
    assert.equal(findSelectedEmployeeOption(options, 'C-10111')?.name, 'Qurban Ali');
    assert.equal(findSelectedEmployeeOption(options, '99999999-9999-4999-8999-999999999999'), null);
  });

  it('never leaks raw UUIDs when selectedOption is missing or loading', () => {
    const staleUuid = '162cd40f-6ffa-4292-b535-4ffe4926dd28';
    assert.equal(isUuidLike(staleUuid), true);
    assert.equal(isUuidLike('C-10110'), false);

    const unresolved = resolveEmployeeDisplayState({
      selectedOption: null,
      value: staleUuid,
      placeholder: 'Search employee by ID or name...',
    });
    assert.equal(unresolved.displayLabel, 'Search employee by ID or name...');
    assert.equal(unresolved.isShowingPlaceholder, true);

    const unresolvedWithEmptyLabel = resolveEmployeeDisplayState({
      selectedOption: null,
      value: staleUuid,
      placeholder: 'Search employee...',
      emptyLabel: '-- Choose Employee from Master --',
    });
    assert.equal(unresolvedWithEmptyLabel.displayLabel, '-- Choose Employee from Master --');
    assert.equal(unresolvedWithEmptyLabel.isShowingPlaceholder, true);
  });

  it('formats resolved employee label cleanly and ranks searches', () => {
    const options = normalizeEmployeeOptions(samplePayload);
    const selected = findSelectedEmployeeOption(options, '162cd40f-6ffa-4292-b535-4ffe4926dd28');
    const state = resolveEmployeeDisplayState({
      selectedOption: selected,
      value: '162cd40f-6ffa-4292-b535-4ffe4926dd28',
      placeholder: 'Select Employee',
      includeDepartment: true,
    });
    assert.equal(state.displayLabel, 'C-10110 — Muhammad Asim (Quality)');
    assert.equal(state.isShowingPlaceholder, false);

    const ranked = filterAndRankEmployees(options, '10111');
    assert.equal(ranked.length, 1);
    assert.equal(ranked[0].name, 'Qurban Ali');
  });

  it('excludes inactive and separated employees from selectable lists unless includeInactive is true', () => {
    const mixed = [
      { id: '1', employeeId: 'E-01', fullName: 'Active Emp', status: 'ACTIVE', employmentStatus: 'CONFIRMED' },
      { id: '2', employeeId: 'E-02', fullName: 'Notice Emp', status: 'ACTIVE', employmentStatus: 'NOTICE_PERIOD' },
      { id: '3', employeeId: 'E-03', fullName: 'Inactive Emp', status: 'INACTIVE', employmentStatus: 'INACTIVE' },
      { id: '4', employeeId: 'E-04', fullName: 'Legacy Resigned', status: 'ACTIVE', employmentStatus: 'RESIGNED' },
      { id: '5', employeeId: 'E-05', fullName: 'No Status Loan Row' },
    ];

    const all = normalizeEmployeeOptions(mixed);
    assert.equal(all.length, 5);

    const activeOnly = filterSelectableEmployees(all, false);
    assert.deepEqual(
      activeOnly.map((o) => o.code || o.name),
      ['E-01', 'E-02', 'E-05']
    );

    const withInactive = filterSelectableEmployees(all, true);
    assert.equal(withInactive.length, 5);

    assert.equal(normalizeEmployeeOptions(mixed, undefined, { includeInactive: false }).length, 3);
  });
});
