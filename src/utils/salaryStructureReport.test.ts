import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSalaryStructureDetailMatrix,
  buildSalaryStructureReport,
  buildSalaryStructureSummaryMatrix,
  classifyAllowanceBucket,
  compareDepartmentNames,
  computeStructureComponentDefaults,
  formatStructurePaymentMethod,
  pickBestCompensationRecord,
  resolveEffectiveDepartmentId,
  resolveSalaryStructure,
} from './salaryStructureReport.ts';

test('classifyAllowanceBucket maps common Pakistan payroll component names accurately', () => {
  assert.equal(classifyAllowanceBucket('House Rent Allowance', 'HRA'), 'hraAllowance');
  assert.equal(classifyAllowanceBucket('Medical Allowance', 'MED'), 'medicalAllowance');
  assert.equal(classifyAllowanceBucket('Conveyance Allowance', 'CONV'), 'conveyanceAllowance');
  assert.equal(classifyAllowanceBucket('Utilities Allowance', 'UTIL'), 'utilityAllowance');
  assert.equal(classifyAllowanceBucket('Fuel Allowance', 'POL'), 'fuelAllowance');
  assert.equal(classifyAllowanceBucket('Special Allowance', 'SPEC'), 'specialAllowance');
  assert.equal(classifyAllowanceBucket('Mobile Allowance', 'MOB'), 'otherAllowances');
});

test('formatStructurePaymentMethod normalizes modes concisely', () => {
  assert.equal(formatStructurePaymentMethod('ONLINE_TRANSFER'), 'Bank');
  assert.equal(formatStructurePaymentMethod('CASH'), 'Cash');
  assert.equal(formatStructurePaymentMethod('CROSS_CHEQUE'), 'Cheque');
  assert.equal(formatStructurePaymentMethod('SPLIT'), 'Split');
  assert.equal(formatStructurePaymentMethod(null), '—');
});

test('buildSalaryStructureReport aggregates department summaries and grand totals cleanly', () => {
  const { employeeRows, departmentRows, totals } = buildSalaryStructureReport([
    {
      employeeDbId: 'e1',
      employeeCode: 'CPI-10',
      employeeName: 'Bilal Ahmed',
      departmentId: 'd-prod',
      departmentName: 'Production',
      designationName: 'Supervisor',
      gradeName: 'G-3',
      structureName: 'Plant Staff',
      effectiveFrom: '2026-07-01',
      basicSalary: 50000,
      hraAllowance: 20000,
      medicalAllowance: 5000,
      conveyanceAllowance: 5000,
      utilityAllowance: 0,
      specialAllowance: 0,
      fuelAllowance: 10000,
      otherAllowances: 0,
      grossSalary: 90000,
      paymentMethod: 'ONLINE_TRANSFER',
      cashAllocation: 0,
      taxExemptCashAllocation: 0,
      isOvertimeEligible: true,
      hasActiveStructure: true,
    },
    {
      employeeDbId: 'e2',
      employeeCode: 'CPI-2',
      employeeName: 'Sana Tariq',
      departmentId: 'd-prod',
      departmentName: 'Production',
      designationName: 'Engineer',
      gradeName: 'G-4',
      structureName: 'Plant Staff',
      effectiveFrom: '2026-07-01',
      basicSalary: 70000,
      hraAllowance: 30000,
      medicalAllowance: 7000,
      conveyanceAllowance: 8000,
      utilityAllowance: 5000,
      specialAllowance: 0,
      fuelAllowance: 0,
      otherAllowances: 0,
      grossSalary: 120000,
      paymentMethod: 'SPLIT',
      cashAllocation: 20000,
      taxExemptCashAllocation: 0,
      isOvertimeEligible: false,
      hasActiveStructure: true,
    },
    {
      employeeDbId: 'e3',
      employeeCode: 'CPI-5',
      employeeName: 'Usman Ali',
      departmentId: 'd-acc',
      departmentName: 'Accounts',
      designationName: 'Manager',
      basicSalary: 100000,
      hraAllowance: 40000,
      medicalAllowance: 10000,
      conveyanceAllowance: 0,
      utilityAllowance: 10000,
      specialAllowance: 10000,
      fuelAllowance: 20000,
      otherAllowances: 0,
      grossSalary: 190000,
      paymentMethod: 'CASH',
      cashAllocation: 0,
      taxExemptCashAllocation: 0,
      isOvertimeEligible: false,
      hasActiveStructure: true,
    },
  ]);

  assert.equal(employeeRows.length, 3);
  assert.equal(employeeRows[0].empId, 'CPI-5'); // Accounts before Production
  assert.equal(employeeRows[1].empId, 'CPI-2'); // Numeric suffix sort 2 < 10
  assert.equal(employeeRows[2].empId, 'CPI-10');

  assert.equal(departmentRows.length, 2);
  assert.equal(totals.headcount, 3);
  assert.equal(totals.grossSalary, 400000);
  assert.equal(totals.basicSalary, 220000);
  assert.equal(totals.fuelAllowance, 30000);
  assert.equal(totals.cashAllocation, 210000); // 20k split + 190k cash
  assert.equal(totals.bankAllocation, 190000); // 90k + 100k
  assert.equal(totals.otEligibleCount, 1);

  const detailMatrix = buildSalaryStructureDetailMatrix('CPI', 'Active Structures', employeeRows, totals, true);
  assert.equal(detailMatrix.length, 7);
  assert.equal(detailMatrix[2].length, 24);

  const summaryMatrix = buildSalaryStructureSummaryMatrix('CPI', 'Dept Summary', departmentRows, totals);
  assert.equal(summaryMatrix.length, 6);
  assert.equal(summaryMatrix[2].length, 16);
});

test('Unassigned departments always sort after assigned departments', () => {
  assert.ok(compareDepartmentNames('Production', 'Unassigned') < 0);
  assert.ok(compareDepartmentNames('Zebra', 'Unassigned') < 0);
  assert.ok(compareDepartmentNames('Unassigned', 'Accounts') > 0);
  assert.equal(compareDepartmentNames('Unassigned', 'unassigned'), 0);

  const { employeeRows, departmentRows } = buildSalaryStructureReport([
    {
      employeeDbId: 'u1',
      employeeCode: 'L-101',
      employeeName: 'Ahsan Ashfaq',
      departmentName: 'Unassigned',
      basicSalary: 19200,
      hraAllowance: 9600,
      medicalAllowance: 0,
      conveyanceAllowance: 0,
      utilityAllowance: 3200,
      specialAllowance: 0,
      fuelAllowance: 0,
      otherAllowances: 0,
      grossSalary: 32000,
      cashAllocation: 32000,
      taxExemptCashAllocation: 0,
      hasActiveStructure: true,
    },
    {
      employeeDbId: 'p1',
      employeeCode: 'C-101',
      employeeName: 'Bilal',
      departmentName: 'Utilities',
      basicSalary: 20000,
      hraAllowance: 10000,
      medicalAllowance: 0,
      conveyanceAllowance: 0,
      utilityAllowance: 0,
      specialAllowance: 0,
      fuelAllowance: 0,
      otherAllowances: 0,
      grossSalary: 30000,
      cashAllocation: 0,
      taxExemptCashAllocation: 0,
      hasActiveStructure: true,
    },
  ]);

  assert.equal(employeeRows[0].departmentName, 'Utilities');
  assert.equal(employeeRows[1].departmentName, 'Unassigned');
  assert.equal(departmentRows[0].departmentName, 'Utilities');
  assert.equal(departmentRows[1].departmentName, 'Unassigned');
});

test('resolveEffectiveDepartmentId falls back from missing/invalid employee dept to finalized and draft payroll dept', () => {
  const validDepts = new Set(['dept-bottle', 'dept-closure']);
  assert.equal(
    resolveEffectiveDepartmentId('stale-id', 'DEPT-BOTTLE', 'dept-closure', validDepts),
    'DEPT-BOTTLE'
  );
  assert.equal(
    resolveEffectiveDepartmentId(null, null, 'dept-closure', validDepts),
    'dept-closure'
  );
  assert.equal(
    resolveEffectiveDepartmentId('dept-bottle', 'dept-closure', null, validDepts),
    'dept-bottle'
  );
  assert.equal(resolveEffectiveDepartmentId(null, 'unknown', null, validDepts), '');
});

test('pickBestCompensationRecord prefers current active record with salaryStructureId on ties', () => {
  const picked = pickBestCompensationRecord([
    {
      id: 'c-no-struct',
      salaryStructureId: null,
      isCurrent: true,
      status: 'ACTIVE',
      effectiveFrom: '2026-07-01',
      createdAt: '2026-07-02T00:00:00Z',
    },
    {
      id: 'c-with-struct',
      salaryStructureId: 's-plant',
      isCurrent: true,
      status: 'ACTIVE',
      effectiveFrom: '2026-06-01',
      createdAt: '2026-06-01T00:00:00Z',
    },
    {
      id: 'c-old',
      salaryStructureId: 's-old',
      isCurrent: false,
      status: 'SUPERSEDED',
      effectiveFrom: '2025-07-01',
      createdAt: '2025-07-01T00:00:00Z',
    },
  ]);
  assert.equal(picked?.id, 'c-with-struct');
});

test('resolveSalaryStructure matches global/cross-company IDs and falls back to grade-linked active structure', () => {
  const structures = [
    { id: 'S-GLOBAL', companyId: null, gradeId: 'g-1', status: 'ACTIVE', structureName: 'Global Staff' },
    { id: 's-other', companyId: 'comp-2', gradeId: 'g-2', status: 'ACTIVE', structureName: 'Group Workers' },
    { id: 's-comp1-g2', companyId: 'comp-1', gradeId: 'g-2', status: 'ACTIVE', structureName: 'Plant Operators' },
    { id: 's-inactive', companyId: 'comp-1', gradeId: 'g-3', status: 'INACTIVE', structureName: 'Deprecated' },
  ];
  const map = new Map(structures.map((s) => [s.id.toLowerCase(), s]));

  // Direct lowercase/uppercase match to global structure
  assert.equal(resolveSalaryStructure('s-global', null, 'comp-1', structures, map)?.structureName, 'Global Staff');
  // Direct cross-company match
  assert.equal(resolveSalaryStructure('s-other', null, 'comp-1', structures, map)?.structureName, 'Group Workers');
  // Null salaryStructureId falls back to active company+grade structure
  assert.equal(resolveSalaryStructure(null, 'g-2', 'comp-1', structures, map)?.structureName, 'Plant Operators');
  // Null salaryStructureId falls back to global grade structure
  assert.equal(resolveSalaryStructure(null, 'g-1', 'comp-1', structures, map)?.structureName, 'Global Staff');
  // Inactive grade structure is ignored
  assert.equal(resolveSalaryStructure(null, 'g-3', 'comp-1', structures, map), undefined);
});

test('computeStructureComponentDefaults computes FIXED, PERCENTAGE_OF_BASIC, and PERCENTAGE_OF_GROSS buckets', () => {
  const buckets = computeStructureComponentDefaults(
    [
      { componentCode: 'BASIC', componentName: 'Basic Salary', componentType: 'EARNING', calculationType: 'PERCENTAGE_OF_GROSS', defaultValue: 60 },
      { componentCode: 'HRA', componentName: 'House Rent Allowance', componentType: 'EARNING', calculationMethod: 'PERCENTAGE', calculationType: 'PERCENTAGE_OF_BASIC', defaultValue: 50 },
      { componentCode: 'UTIL', componentName: 'Utilities Allowance', componentType: 'EARNING', calculationMethod: 'PERCENTAGE', calculationType: 'PERCENTAGE_OF_GROSS', defaultValue: 10 },
      { componentCode: 'FUEL', componentName: 'Fuel Allowance', componentType: 'EARNING', calculationMethod: 'FIXED', calculationType: 'FIXED', defaultValue: 5000 },
      { componentCode: 'EOBI', componentName: 'EOBI Deduction', componentType: 'DEDUCTION', calculationType: 'FIXED', defaultValue: 370 },
    ],
    32000,
    19200
  );

  assert.equal(buckets.hraAllowance, 9600);
  assert.equal(buckets.utilityAllowance, 3200);
  assert.equal(buckets.fuelAllowance, 5000);
  assert.equal(buckets.otherAllowances, 0);
});

