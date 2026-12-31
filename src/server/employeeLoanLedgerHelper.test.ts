import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregateEmployeeLoanLedger } from './employeeLoanLedgerHelper.ts';

const EMPLOYEES = [
  {
    id: 'emp-1',
    employeeCode: 'C-10007',
    fullName: 'Muhammad Bilal',
    department: 'Production',
    departmentId: 'dept-prod',
    designation: 'Machine Operator',
    station: 'Lahore Plant',
    companyName: 'Continental Plastic Industries (Pvt) Ltd.',
  },
  {
    id: 'emp-2',
    employeeCode: 'C-10012',
    fullName: 'Tariq Mahmood',
    department: 'Accounts',
    departmentId: 'dept-acc',
    designation: 'Senior Accountant',
    station: 'Head Office',
    companyName: 'Continental Plastic Industries (Pvt) Ltd.',
  },
  {
    id: 'emp-3',
    employeeCode: 'C-10099',
    fullName: 'Saima Noor',
    department: 'HR',
    departmentId: 'dept-hr',
    designation: 'HR Executive',
    station: 'Head Office',
    companyName: 'Continental Plastic Industries (Pvt) Ltd.',
  },
];

test('aggregateEmployeeLoanLedger aggregates monthly actual recoveries and upcoming scheduled deductions without double-counting', () => {
  const out = aggregateEmployeeLoanLedger({
    employees: EMPLOYEES,
    loans: [
      {
        id: 'loan-1',
        employeeId: 'emp-1',
        loanNumber: 'LN-2025-0001',
        instrumentName: 'Personal Loan',
        disbursementDate: '2025-07-05',
        disbursedAmount: 60000,
        approvedAmount: 60000,
        totalRecovered: 20000,
        outstandingBalance: 40000,
        installmentAmount: 5000,
        loanStatus: 'ACTIVE',
      },
      {
        id: 'loan-2',
        employeeId: 'emp-1',
        loanNumber: 'LN-2025-0002',
        instrumentName: 'Emergency Loan',
        disbursementDate: '2025-09-01',
        disbursedAmount: 12000,
        approvedAmount: 12000,
        totalRecovered: 3000,
        outstandingBalance: 9000,
        installmentAmount: 3000,
        loanStatus: 'ACTIVE',
      },
    ],
    schedules: [
      { id: 's1', loanId: 'loan-1', installmentNumber: 1, dueMonth: '2025-08', totalInstallmentAmount: 5000, paidAmount: 5000, status: 'PAID' },
      { id: 's2', loanId: 'loan-1', installmentNumber: 2, dueMonth: '2025-09', totalInstallmentAmount: 5000, paidAmount: 0, status: 'SCHEDULED' },
      { id: 's3', loanId: 'loan-1', installmentNumber: 3, dueMonth: '2025-10', totalInstallmentAmount: 5000, paidAmount: 0, status: 'SCHEDULED' },
      { id: 's4', loanId: 'loan-2', installmentNumber: 1, dueMonth: '2025-09', totalInstallmentAmount: 3000, paidAmount: 0, status: 'SCHEDULED' },
    ],
    advances: [
      {
        id: 'adv-1',
        employeeId: 'emp-1',
        advanceNumber: 'ADV-2025-0004',
        disbursementDate: '2025-10-03',
        disbursedAmount: 8000,
        approvedAmount: 8000,
        requestedAmount: 8000,
        recoveredAmount: 0,
        balanceAmount: 8000,
        recoveryMonth: '2025-10',
        status: 'DISBURSED',
      },
    ],
    recoveries: [
      {
        id: 'rec-1',
        employeeId: 'emp-1',
        loanId: 'loan-1',
        recoveryType: 'PAYROLL_DEDUCTION',
        recoveryDate: '2025-08-31',
        salaryMonth: '2025-08',
        amount: 5000,
        status: 'POSTED',
      },
    ],
    payrollResults: [
      // Same payroll deduction also exists in payroll_employee_results for 2025-08 -> must NOT double count!
      { employeeId: 'emp-1', salaryMonth: '2025-08', loanDeduction: 5000, isDraft: false },
    ],
    fiscalStartYear: 2025,
    deductionMode: 'ACTUAL_AND_SCHEDULED',
  });

  // emp-3 has zero loans/advances and should be excluded by default
  assert.equal(out.rows.length, 1);
  const row = out.rows[0];
  assert.equal(row.employeeCode, 'C-10007');
  assert.equal(row.loanCount, 2);
  assert.equal(row.advanceCount, 1);
  assert.equal(row.totalSanctioned, 80000);
  assert.equal(row.totalRecoveredAllTime, 23000);
  assert.equal(row.currentOutstanding, 57000);

  // Aug 2025: 5000 actual (not 10000!)
  assert.equal(row.months.aug.amount, 5000);
  assert.equal(row.months.aug.actualAmount, 5000);
  assert.equal(row.months.aug.scheduledAmount, 0);
  assert.equal(row.months.aug.kind, 'ACTUAL');

  // Sep 2025: 5000 (loan-1) + 3000 (loan-2) scheduled = 8000
  assert.equal(row.months.sep.amount, 8000);
  assert.equal(row.months.sep.scheduledAmount, 8000);
  assert.equal(row.months.sep.kind, 'SCHEDULED');

  // Oct 2025: 5000 (loan-1) + 8000 (adv-1) scheduled = 13000
  assert.equal(row.months.oct.amount, 13000);
  assert.equal(row.fyTotalDeduction, 26000);
  assert.equal(row.fyActualDeduction, 5000);
  assert.equal(row.fyScheduledDeduction, 21000);
  assert.equal(row.instruments.length, 3);
});

test('aggregateEmployeeLoanLedger ACTUAL_ONLY omits pending future schedules and honors suspensions', () => {
  const actualOnly = aggregateEmployeeLoanLedger({
    employees: EMPLOYEES,
    loans: [
      {
        id: 'loan-10',
        employeeId: 'emp-2',
        loanNumber: 'LN-2025-0010',
        instrumentName: 'Car Loan',
        disbursementDate: '2025-07-01',
        disbursedAmount: 100000,
        approvedAmount: 100000,
        totalRecovered: 10000,
        outstandingBalance: 90000,
        installmentAmount: 10000,
        loanStatus: 'ACTIVE',
      },
    ],
    schedules: [
      { id: 's10', loanId: 'loan-10', installmentNumber: 1, dueMonth: '2025-08', totalInstallmentAmount: 10000, paidAmount: 10000, status: 'PAID' },
      { id: 's11', loanId: 'loan-10', installmentNumber: 2, dueMonth: '2025-09', totalInstallmentAmount: 10000, paidAmount: 0, status: 'SCHEDULED' },
      { id: 's12', loanId: 'loan-10', installmentNumber: 3, dueMonth: '2025-10', totalInstallmentAmount: 10000, paidAmount: 0, status: 'SCHEDULED' },
    ],
    advances: [],
    recoveries: [
      {
        id: 'rec-10',
        employeeId: 'emp-2',
        loanId: 'loan-10',
        recoveryType: 'DIRECT_BANK',
        recoveryDate: '2025-08-15',
        amount: 10000,
        status: 'POSTED',
      },
    ],
    suspensions: [{ loanId: 'loan-10', startMonth: '2025-09', endMonth: '2025-09' }],
    fiscalStartYear: 2025,
    deductionMode: 'ACTUAL_ONLY',
  });

  assert.equal(actualOnly.rows.length, 1);
  assert.equal(actualOnly.rows[0].months.aug.amount, 10000);
  assert.equal(actualOnly.rows[0].months.sep.amount, 0);
  assert.equal(actualOnly.rows[0].months.oct.amount, 0);
  assert.equal(actualOnly.rows[0].fyTotalDeduction, 10000);

  // Now check ACTUAL_AND_SCHEDULED skips suspended September while including October
  const withScheduled = aggregateEmployeeLoanLedger({
    employees: EMPLOYEES,
    loans: [
      {
        id: 'loan-10',
        employeeId: 'emp-2',
        loanNumber: 'LN-2025-0010',
        instrumentName: 'Car Loan',
        disbursementDate: '2025-07-01',
        disbursedAmount: 100000,
        approvedAmount: 100000,
        totalRecovered: 10000,
        outstandingBalance: 90000,
        installmentAmount: 10000,
        loanStatus: 'ACTIVE',
      },
    ],
    schedules: [
      { id: 's10', loanId: 'loan-10', installmentNumber: 1, dueMonth: '2025-08', totalInstallmentAmount: 10000, paidAmount: 10000, status: 'PAID' },
      { id: 's11', loanId: 'loan-10', installmentNumber: 2, dueMonth: '2025-09', totalInstallmentAmount: 10000, paidAmount: 0, status: 'SCHEDULED' },
      { id: 's12', loanId: 'loan-10', installmentNumber: 3, dueMonth: '2025-10', totalInstallmentAmount: 10000, paidAmount: 0, status: 'SCHEDULED' },
    ],
    advances: [],
    recoveries: [
      {
        id: 'rec-10',
        employeeId: 'emp-2',
        loanId: 'loan-10',
        recoveryType: 'DIRECT_BANK',
        recoveryDate: '2025-08-15',
        amount: 10000,
        status: 'POSTED',
      },
    ],
    suspensions: [{ loanId: 'loan-10', startMonth: '2025-09', endMonth: '2025-09' }],
    fiscalStartYear: 2025,
    deductionMode: 'ACTUAL_AND_SCHEDULED',
  });

  assert.equal(withScheduled.rows[0].months.sep.amount, 0);
  assert.equal(withScheduled.rows[0].months.oct.amount, 10000);
  assert.equal(withScheduled.rows[0].fyTotalDeduction, 20000);
});

test('aggregateEmployeeLoanLedger shows selected employee even when zero deductions exist and handles draft fallback', () => {
  const out = aggregateEmployeeLoanLedger({
    employees: EMPLOYEES,
    loans: [],
    schedules: [],
    advances: [],
    recoveries: [],
    payrollResults: [
      { employeeId: 'emp-3', salaryMonth: '2026-01', loanDeduction: 2500, isDraft: true },
    ],
    fiscalStartYear: 2025,
    employeeIdFilter: 'emp-3',
    includeDraft: true,
  });

  assert.equal(out.rows.length, 1);
  assert.equal(out.rows[0].employeeCode, 'C-10099');
  assert.equal(out.rows[0].months.jan.amount, 2500);
  assert.equal(out.rows[0].months.jan.kind, 'DRAFT');

  const zeroOut = aggregateEmployeeLoanLedger({
    employees: EMPLOYEES,
    loans: [],
    schedules: [],
    advances: [],
    recoveries: [],
    fiscalStartYear: 2025,
    employeeIdFilter: 'emp-3',
  });
  assert.equal(zeroOut.rows.length, 1);
  assert.equal(zeroOut.rows[0].fyTotalDeduction, 0);
});

test('aggregateEmployeeLoanLedger caps stale excess scheduled installments by loan outstandingBalance (Imran Kamal case)', () => {
  const out = aggregateEmployeeLoanLedger({
    employees: [
      {
        id: 'emp-imran',
        employeeCode: 'C-20132',
        fullName: 'Imran Kamal',
        department: 'Production',
        departmentId: 'dept-prod',
        designation: 'Senior Supervisor',
        station: 'Plant',
        companyName: 'Continental Plastic Industries (Pvt) Ltd.',
      },
    ],
    loans: [
      {
        id: 'loan-imran',
        employeeId: 'emp-imran',
        loanNumber: 'LON-HIST-2026-0003',
        instrumentName: 'Personal Need Loan',
        disbursementDate: '2025-07-01',
        disbursedAmount: 200000,
        approvedAmount: 200000,
        totalRecovered: 166280,
        outstandingBalance: 33720,
        installmentAmount: 16666,
        loanStatus: 'ACTIVE',
      },
    ],
    // Even if DB still had 3 un-reconciled 16,666 rows totaling 49,998, HR-LON-03 caps at 33,720!
    schedules: [
      { id: 'si1', loanId: 'loan-imran', installmentNumber: 1, dueMonth: '2026-07', totalInstallmentAmount: 16666, paidAmount: 0, status: 'SCHEDULED' },
      { id: 'si2', loanId: 'loan-imran', installmentNumber: 2, dueMonth: '2026-08', totalInstallmentAmount: 16666, paidAmount: 0, status: 'SCHEDULED' },
      { id: 'si3', loanId: 'loan-imran', installmentNumber: 3, dueMonth: '2026-09', totalInstallmentAmount: 16666, paidAmount: 0, status: 'SCHEDULED' },
    ],
    advances: [],
    recoveries: [],
    fiscalStartYear: 2026,
    deductionMode: 'ACTUAL_AND_SCHEDULED',
  });

  assert.equal(out.rows.length, 1);
  const row = out.rows[0];
  assert.equal(row.currentOutstanding, 33720);
  assert.equal(row.months.jul.amount, 16666);
  assert.equal(row.months.aug.amount, 16666);
  assert.equal(row.months.sep.amount, 388);
  assert.equal(row.fyScheduledDeduction, 33720);
  assert.equal(row.fyTotalDeduction, 33720);
});
