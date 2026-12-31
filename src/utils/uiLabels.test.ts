import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatSalarySlipDeductionLabel,
  formatStatusLabel,
  formatActionLabel,
  formatTableNameLabel,
  formatModuleLabel,
} from './uiLabels';

test('formatSalarySlipDeductionLabel strips loan installment numbers and references', () => {
  assert.equal(
    formatSalarySlipDeductionLabel('Loan Installment #1 (LON-HIST-2026-0006)'),
    'Loan Installment'
  );
  assert.equal(
    formatSalarySlipDeductionLabel('Loan Installment #12 (LN-2026-0001)'),
    'Loan Installment'
  );
  assert.equal(
    formatSalarySlipDeductionLabel('Loan Installment (LON-123)'),
    'Loan Installment'
  );
  assert.equal(formatSalarySlipDeductionLabel('Loan Installment'), 'Loan Installment');
});

test('formatSalarySlipDeductionLabel strips FBR withholding suffix from Income Tax', () => {
  assert.equal(formatSalarySlipDeductionLabel('Income Tax (FBR Withholding)'), 'Income Tax');
  assert.equal(formatSalarySlipDeductionLabel('Income Tax (FBR / WHT)'), 'Income Tax');
  assert.equal(formatSalarySlipDeductionLabel('Income Tax'), 'Income Tax');
});

test('formatSalarySlipDeductionLabel preserves other deduction labels and handles blanks', () => {
  assert.equal(formatSalarySlipDeductionLabel('EOBI'), 'EOBI');
  assert.equal(formatSalarySlipDeductionLabel('PESSI Social Security'), 'PESSI Social Security');
  assert.equal(formatSalarySlipDeductionLabel('Leave Without Pay'), 'Leave Without Pay');
  assert.equal(formatSalarySlipDeductionLabel('  '), 'Deduction');
  assert.equal(formatSalarySlipDeductionLabel(null), 'Deduction');
});

test('formatActionLabel humanizes audit and workflow action codes', () => {
  assert.equal(formatActionLabel('LOGIN_SUCCESS'), 'Login Successful');
  assert.equal(formatActionLabel('ADMIN_SETUP'), 'Admin Setup');
  assert.equal(formatActionLabel('PERMISSION_CHANGE'), 'Permission Change');
  assert.equal(formatActionLabel('ACCOUNT_UNLOCK'), 'Account Unlocked');
  assert.equal(formatActionLabel('CREATE'), 'Created');
  assert.equal(formatActionLabel('UPDATE'), 'Updated');
  assert.equal(formatActionLabel('DELETE'), 'Deleted');
  assert.equal(formatActionLabel('CUSTOM_AUDIT_EVENT'), 'Custom Audit Event');
  assert.equal(formatActionLabel(''), '—');
  assert.equal(formatActionLabel(undefined), '—');
});

test('formatTableNameLabel humanizes snake_case database table names', () => {
  assert.equal(formatTableNameLabel('user_sessions'), 'User Sessions');
  assert.equal(formatTableNameLabel('users'), 'Users');
  assert.equal(formatTableNameLabel('employee_movement_requests'), 'Employee Movement Requests');
  assert.equal(formatTableNameLabel('eobi_records'), 'EOBI Records');
  assert.equal(formatTableNameLabel('hr_letters_archive'), 'HR Letters Archive');
  assert.equal(formatTableNameLabel(null), '—');
});

test('formatModuleLabel humanizes codes while preserving readable titles', () => {
  assert.equal(formatModuleLabel('Security & Authentication'), 'Security & Authentication');
  assert.equal(formatModuleLabel('payroll'), 'Payroll');
  assert.equal(formatModuleLabel('EMPLOYEE_RELATIONS'), 'Employee Relations');
  assert.equal(formatModuleLabel('hr_letters'), 'HR Letters');
  assert.equal(formatModuleLabel('audit_logs'), 'Audit Logs');
  assert.equal(formatModuleLabel('  '), '—');
});

test('formatStatusLabel preserves acronyms and formats enum codes', () => {
  assert.equal(formatStatusLabel('PENDING_APPROVAL'), 'Pending Approval');
  assert.equal(formatStatusLabel('FIRST_HALF'), 'First Half');
  assert.equal(formatStatusLabel('CNIC_VERIFIED'), 'CNIC Verified');
  assert.equal(formatStatusLabel('MISSING_OUT'), 'Missing Check-Out');
  assert.equal(formatStatusLabel('DRAFT_WITH_EXCEPTIONS'), 'Draft With Exceptions');
});
