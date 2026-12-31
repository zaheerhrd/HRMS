import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCalculationScopeLabel,
  filterEmployeesByCalculationScope,
  isFullCompanyScope,
  sanitizeCalculationScope,
  type ScopedEmployeeCandidate,
} from './payrollCalculationScope';

const sampleEmployees: ScopedEmployeeCandidate[] = [
  {
    id: 'e1',
    employeeId: 'C-10101',
    fullName: 'Irfan Khan',
    departmentId: 'dept-prod',
    employeeCategoryId: 'cat-workers',
    employmentTypeId: 'type-perm',
    costCentreId: 'cc-plant',
    sectionId: 'sec-extrusion',
  },
  {
    id: 'e2',
    employeeId: 'C-10102',
    fullName: 'Ayesha Malik',
    departmentId: 'dept-prod',
    employeeCategoryId: 'cat-staff',
    employmentTypeId: 'type-perm',
    costCentreId: 'cc-plant',
    sectionId: 'sec-qa',
  },
  {
    id: 'e3',
    employeeId: 'C-10103',
    fullName: 'Bilal Ahmed',
    departmentId: 'dept-hr',
    employeeCategoryId: 'cat-staff',
    employmentTypeId: 'type-contract',
    costCentreId: 'cc-admin',
    sectionId: null,
  },
  {
    id: 'e4',
    employeeId: 'C-10104',
    fullName: 'Usman Tariq',
    departmentId: 'dept-sales',
    employeeCategoryId: 'cat-workers',
    employmentTypeId: 'type-contract',
    costCentreId: 'cc-sales',
    sectionId: null,
  },
];

test('isFullCompanyScope treats undefined and ALL mode as full company calculation', () => {
  assert.equal(isFullCompanyScope(undefined), true);
  assert.equal(isFullCompanyScope({ mode: 'ALL' }), true);
  assert.equal(isFullCompanyScope({ mode: 'DEPARTMENT', departmentIds: [] }), true);
  assert.equal(isFullCompanyScope({ mode: 'DEPARTMENT', departmentIds: ['dept-prod'] }), false);
});

test('filterEmployeesByCalculationScope filters department-wise cleanly', () => {
  const res = filterEmployeesByCalculationScope(sampleEmployees, {
    mode: 'DEPARTMENT',
    departmentIds: ['dept-prod'],
  });
  assert.deepEqual(res.map((e) => e.id), ['e1', 'e2']);
});

test('filterEmployeesByCalculationScope filters group-wise by category, type, cost centre, and section', () => {
  const workers = filterEmployeesByCalculationScope(sampleEmployees, {
    mode: 'GROUP',
    employeeCategoryIds: ['cat-workers'],
  });
  assert.deepEqual(workers.map((e) => e.id), ['e1', 'e4']);

  const permWorkers = filterEmployeesByCalculationScope(sampleEmployees, {
    mode: 'GROUP',
    combinationLogic: 'ALL',
    employeeCategoryIds: ['cat-workers'],
    employmentTypeIds: ['type-perm'],
  });
  assert.deepEqual(permWorkers.map((e) => e.id), ['e1']);
});

test('filterEmployeesByCalculationScope filters employee-wise for single or multiple employees', () => {
  const single = filterEmployeesByCalculationScope(sampleEmployees, {
    mode: 'EMPLOYEE',
    employeeIds: ['e3'],
  });
  assert.deepEqual(single.map((e) => e.id), ['e3']);
});

test('filterEmployeesByCalculationScope supports combination-wise intersection (ALL) and union (ANY)', () => {
  // Intersection: Staff in Production Department
  const staffInProd = filterEmployeesByCalculationScope(sampleEmployees, {
    mode: 'COMBINATION',
    combinationLogic: 'ALL',
    departmentIds: ['dept-prod'],
    employeeCategoryIds: ['cat-staff'],
  });
  assert.deepEqual(staffInProd.map((e) => e.id), ['e2']);

  // Union: Production Department OR Usman Tariq (e4)
  const prodPlusUsman = filterEmployeesByCalculationScope(sampleEmployees, {
    mode: 'COMBINATION',
    combinationLogic: 'ANY',
    departmentIds: ['dept-prod'],
    employeeIds: ['e4'],
  });
  assert.deepEqual(prodPlusUsman.map((e) => e.id), ['e1', 'e2', 'e4']);
});

test('sanitizeCalculationScope and buildCalculationScopeLabel normalize inputs and produce readable labels', () => {
  const clean = sanitizeCalculationScope({
    mode: 'combination',
    combinationLogic: 'any',
    departmentIds: [' dept-prod ', 'dept-prod', ''],
    employeeIds: ['e4'],
  });
  assert.equal(clean.mode, 'COMBINATION');
  assert.equal(clean.combinationLogic, 'ANY');
  assert.deepEqual(clean.departmentIds, ['dept-prod']);

  const label = buildCalculationScopeLabel(
    clean,
    {
      departments: [{ id: 'dept-prod', name: 'Production' }],
      employeeCategories: [],
      employmentTypes: [],
      costCentres: [],
      sections: [],
      employees: [
        { id: 'e4', employeeCode: 'C-10104', fullName: 'Usman Tariq' },
      ],
    },
    3
  );
  assert.ok(label.includes('Dept: Production'));
  assert.ok(label.includes('Usman Tariq (C-10104)'));
  assert.ok(label.includes('[3 matched]'));
});
