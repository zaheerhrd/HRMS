import test from 'node:test';
import assert from 'node:assert/strict';
import {
  consolidateClearanceTasksByDepartment,
  formatChecklistSummary,
  parseChecklistJson,
  resolveConsolidatedStatus,
} from './clearanceConsolidation';

test('parseChecklistJson extracts array items cleanly', () => {
  const json =
    '["Outstanding company loan balance verified","Salary advances verified & balanced","Petty cash & travel expense imprests settled","Final tax adjustment computed"]';
  assert.deepEqual(parseChecklistJson(json), [
    'Outstanding company loan balance verified',
    'Salary advances verified & balanced',
    'Petty cash & travel expense imprests settled',
    'Final tax adjustment computed',
  ]);
});

test('formatChecklistSummary deduplicates items and drops generic placeholder when real items exist', () => {
  const summary = formatChecklistSummary([
    'Standard handover task',
    'Outstanding company loan balance verified',
    'Salary advances verified & balanced',
    'outstanding company loan balance verified',
  ]);
  assert.equal(
    summary,
    'Outstanding company loan balance verified • Salary advances verified & balanced'
  );
});

test('resolveConsolidatedStatus resolves pending, partial, issue, and cleared states accurately', () => {
  assert.equal(resolveConsolidatedStatus(['PENDING', 'PENDING']), 'PENDING');
  assert.equal(resolveConsolidatedStatus(['CLEARED', 'CLEARED', 'WAIVED']), 'CLEARED');
  assert.equal(resolveConsolidatedStatus(['CLEARED', 'PENDING']), 'IN_PROGRESS');
  assert.equal(resolveConsolidatedStatus(['CLEARED', 'ISSUE_REPORTED']), 'ISSUE_REPORTED');
  assert.equal(resolveConsolidatedStatus(['WAIVED', 'WAIVED']), 'WAIVED');
});

test('consolidateClearanceTasksByDepartment collapses 4 duplicate department tasks into 1 consolidated task per case', () => {
  const rawTasks = [
    {
      id: 'fin-1',
      caseId: 'case-1',
      departmentCode: 'FINANCE_ACCOUNTS',
      departmentName: 'Finance & Accounts',
      taskDescription: 'Outstanding company loan balance verified',
      status: 'PENDING',
      recoveryAmountAssessed: '0.00',
    },
    {
      id: 'fin-2',
      caseId: 'case-1',
      departmentCode: 'FINANCE_ACCOUNTS',
      departmentName: 'Finance & Accounts',
      taskDescription: 'Salary advances verified & balanced',
      status: 'PENDING',
      recoveryAmountAssessed: '0.00',
    },
    {
      id: 'fin-3',
      caseId: 'case-1',
      departmentCode: 'FINANCE_ACCOUNTS',
      departmentName: 'Finance & Accounts',
      taskDescription: 'Petty cash & travel expense imprests settled',
      status: 'CLEARED',
      recoveryAmountAssessed: '1500.00',
      remarks: 'Petty cash settled',
    },
    {
      id: 'fin-4',
      caseId: 'case-1',
      departmentCode: 'FINANCE_ACCOUNTS',
      departmentName: 'Finance & Accounts',
      taskDescription: 'Final tax adjustment computed',
      status: 'PENDING',
      recoveryAmountAssessed: '500.00',
    },
    {
      id: 'it-1',
      caseId: 'case-1',
      departmentCode: 'IT',
      departmentName: 'Information Technology',
      taskDescription: 'Laptop & credentials revoked',
      status: 'CLEARED',
      recoveryAmountAssessed: '0.00',
    },
    {
      id: 'fin-case-2',
      caseId: 'case-2',
      departmentCode: 'FINANCE_ACCOUNTS',
      departmentName: 'Finance & Accounts',
      taskDescription: 'Outstanding company loan balance verified',
      status: 'PENDING',
      recoveryAmountAssessed: '0.00',
    },
  ];

  const consolidated = consolidateClearanceTasksByDepartment(rawTasks);
  assert.equal(consolidated.length, 3);

  const finCase1 = consolidated[0];
  assert.equal(finCase1.departmentCode, 'FINANCE_ACCOUNTS');
  assert.equal(finCase1.status, 'IN_PROGRESS');
  assert.equal(finCase1.recoveryAmountAssessed, '2000.00');
  assert.equal(finCase1.taskCount, 4);
  assert.deepEqual(finCase1.siblingTaskIds, ['fin-1', 'fin-2', 'fin-3', 'fin-4']);
  assert.equal(
    finCase1.taskDescription,
    'Outstanding company loan balance verified • Salary advances verified & balanced • Petty cash & travel expense imprests settled • Final tax adjustment computed'
  );
  assert.equal(consolidated[1].departmentCode, 'IT');
  assert.equal(consolidated[1].status, 'CLEARED');
  assert.equal(consolidated[2].caseId, 'case-2');
});
