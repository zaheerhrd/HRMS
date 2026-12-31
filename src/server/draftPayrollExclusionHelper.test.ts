import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateExclusionPayload,
  filterExcludedEmployees,
  recomputeDraftBatchTotals,
  checkPeriodAndBatchEditable,
} from './draftPayrollExclusionHelper';

test('validateExclusionPayload validates type, reason length, and defaults', () => {
  const valid = validateExclusionPayload({
    exclusionType: 'LONG_ABSENCE',
    reason: 'Absent whole month with prior HR intimation',
    deferLoans: true,
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.value.exclusionType, 'LONG_ABSENCE');
    assert.equal(valid.value.reason, 'Absent whole month with prior HR intimation');
    assert.equal(valid.value.deferLoans, true);
  }

  const defaulted = validateExclusionPayload({
    reason: 'Approved LWP for 45 days',
  });
  assert.equal(defaulted.ok, true);
  if (defaulted.ok) {
    assert.equal(defaulted.value.exclusionType, 'LONG_ABSENCE');
    assert.equal(defaulted.value.deferLoans, false);
  }

  const emptyReason = validateExclusionPayload({
    exclusionType: 'UNPAID_LEAVE',
    reason: '  ',
  });
  assert.equal(emptyReason.ok, false);

  const badType = validateExclusionPayload({
    exclusionType: 'TERMINATE',
    reason: 'Invalid category',
  });
  assert.equal(badType.ok, false);
});

test('filterExcludedEmployees removes only ACTIVE exclusions for that period', () => {
  const emps = [
    { id: 'emp-1', fullName: 'Ali Khan' },
    { id: 'emp-2', fullName: 'Bilal Ahmed' },
    { id: 'emp-3', fullName: 'Zainab Tariq' },
  ];

  const { included, excludedIds } = filterExcludedEmployees(emps, [
    { employeeId: 'emp-2', status: 'ACTIVE' },
    { employeeId: 'emp-3', status: 'RELEASED' },
  ]);

  assert.equal(excludedIds.size, 1);
  assert.equal(excludedIds.has('emp-2'), true);
  assert.deepEqual(
    included.map((e) => e.id),
    ['emp-1', 'emp-3']
  );
});

test('recomputeDraftBatchTotals removes negative net salary blocker when absent employee is held', () => {
  const cleanEmployee = {
    employeeId: 'emp-1',
    employeeCode: 'C-1001',
    totalEarnings: '100000.00',
    allowancesTotal: '30000.00',
    totalDeductions: '5000.00',
    taxDeduction: '2000.00',
    fuelAllowance: '0.00',
    loanDeduction: '2630.00',
    eobiDeduction: '370.00',
    eobiEmployerAmount: '1850.00',
    pessiEmployerAmount: '0.00',
    netSalary: '95000.00',
    cashSalaryPayable: '0.00',
    bankTransferPayable: '95000.00',
    isNegativeSalary: false,
    exceptionFlags: null,
    warningFlags: null,
    calculationStatus: 'CALCULATED',
  };

  const negativeAbsentEmployee = {
    employeeId: 'emp-2',
    employeeCode: 'C-1002',
    totalEarnings: '0.00',
    allowancesTotal: '0.00',
    totalDeductions: '5370.00',
    taxDeduction: '0.00',
    fuelAllowance: '0.00',
    loanDeduction: '5000.00',
    eobiDeduction: '370.00',
    eobiEmployerAmount: '1850.00',
    pessiEmployerAmount: '0.00',
    netSalary: '-5370.00',
    cashSalaryPayable: '0.00',
    bankTransferPayable: '0.00',
    isNegativeSalary: true,
    exceptionFlags: 'NEGATIVE_NET_SALARY',
    warningFlags: 'NEGATIVE_NET_SALARY',
    calculationStatus: 'CALCULATED',
  };

  const beforeHold = recomputeDraftBatchTotals([cleanEmployee, negativeAbsentEmployee]);
  assert.equal(beforeHold.status, 'DRAFT_WITH_EXCEPTIONS');
  assert.equal(beforeHold.totalEmployees, 2);
  assert.equal(beforeHold.exceptionsCount, 1);
  assert.equal(beforeHold.totalNetSalary, '89630.00');

  const afterHold = recomputeDraftBatchTotals([cleanEmployee]);
  assert.equal(afterHold.status, 'DRAFT_READY');
  assert.equal(afterHold.totalEmployees, 1);
  assert.equal(afterHold.exceptionsCount, 0);
  assert.equal(afterHold.exceptionsSummary, '{}');
  assert.equal(afterHold.totalGrossSalary, '100000.00');
  assert.equal(afterHold.totalDeductions, '5000.00');
  assert.equal(afterHold.totalLoanDeductions, '2630.00');
  assert.equal(afterHold.totalEobiEmployee, '370.00');
  assert.equal(afterHold.totalNetSalary, '95000.00');
  assert.equal(afterHold.totalBankPayable, '95000.00');
});

test('checkPeriodAndBatchEditable blocks finalized, locked, closed, or posted runs', () => {
  assert.equal(checkPeriodAndBatchEditable({ status: 'OPEN', operationalStatus: 'OPEN', isLocked: false }).ok, true);
  assert.equal(checkPeriodAndBatchEditable({ status: 'FINALIZED', isLocked: false }).ok, false);
  assert.equal(checkPeriodAndBatchEditable({ status: 'DRAFT', isLocked: true }).ok, false);
  assert.equal(checkPeriodAndBatchEditable({ status: 'DRAFT', operationalStatus: 'CLOSED', isLocked: false }).ok, false);
  assert.equal(
    checkPeriodAndBatchEditable({ status: 'REVIEW', isLocked: false }, { status: 'POSTED' }).ok,
    false
  );
  assert.equal(
    checkPeriodAndBatchEditable({ status: 'DRAFT', isLocked: false }, { status: 'DRAFT_WITH_EXCEPTIONS' }).ok,
    true
  );
});
