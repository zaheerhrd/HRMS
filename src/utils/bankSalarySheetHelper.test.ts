import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBankTransferCsv,
  buildBankTransferWorkbookRows,
  BankSalaryItemRow,
} from './bankSalarySheetHelper';

const sampleBatch = {
  batchNumber: 'BNK-2026-08-1234',
  bankName: 'Habib Bank Limited (HBL)',
  periodName: 'August 2026',
  salaryMonth: '2026-08',
  companyAccountNumber: '0123-4567890123-01',
  totalEmployees: 2,
  totalNetAmount: '145500.00',
  status: 'GENERATED',
};

const sampleItems: BankSalaryItemRow[] = [
  {
    id: 'i-1',
    batchId: 'b-1',
    employeeId: 'emp-uuid-1',
    employeeCode: 'C-10099',
    employeeName: 'Shahzad Ali',
    departmentName: 'Production',
    bankName: 'Habib Bank Limited (HBL)',
    accountTitle: 'SHAHZAD ALI',
    accountNumber: '00427901234503',
    iban: 'PK36HABB0000427901234503',
    netSalary: '85500.00',
    paymentReference: 'SAL-BNK-2026-08-C-10099',
    status: 'PENDING',
  },
  {
    id: 'i-2',
    batchId: 'b-1',
    employeeId: 'emp-uuid-2',
    employeeCode: 'C-10100',
    employeeName: 'Abdul Ghafoor, Jr.',
    departmentName: 'Maintenance',
    bankName: 'Bank AL Habib Limited',
    accountTitle: 'ABDUL GHAFOOR',
    accountNumber: '1089008100123401',
    iban: '',
    netSalary: '60000.00',
    paymentReference: 'SAL-BNK-2026-08-C-10100',
    status: 'PENDING',
  },
];

test('buildBankTransferCsv outputs full employee transfer rows including Employee ID, Name, Account Number, and Amount', () => {
  const csv = buildBankTransferCsv(sampleBatch, sampleItems);
  const lines = csv.split('\n');

  assert.equal(lines.length, 4); // header + 2 employees + total
  assert.match(lines[0], /Employee ID,Employee Name,.*Bank Account Number,IBAN,Salary Amount to Transfer \(PKR\)/);
  assert.match(lines[1], /C-10099,Shahzad Ali,Production,Habib Bank Limited \(HBL\),SHAHZAD ALI,00427901234503,PK36HABB0000427901234503,85500\.00/);
  assert.match(lines[2], /C-10100,"Abdul Ghafoor, Jr\.",Maintenance,Bank AL Habib Limited,ABDUL GHAFOOR,1089008100123401,—,60000\.00/);
  assert.match(lines[3], /^TOTAL,2 Employees,.*,145500\.00,/);
});

test('buildBankTransferWorkbookRows builds structured Excel rows with total reconciliation', () => {
  const { sheetRows, totalAmount } = buildBankTransferWorkbookRows(sampleBatch, sampleItems, 'CPI Ltd.');
  assert.equal(totalAmount, 145500);
  // Header row at index 5
  assert.deepEqual(sheetRows[5], [
    'Sr. #',
    'Employee ID',
    'Employee Name',
    'Department',
    'Bank Name',
    'Account Title',
    'Bank Account Number',
    'IBAN',
    'Salary Amount to Transfer (PKR)',
    'Payment Reference',
    'Status',
  ]);
  // Employee 1
  assert.equal(sheetRows[6][1], 'C-10099');
  assert.equal(sheetRows[6][2], 'Shahzad Ali');
  assert.equal(sheetRows[6][6], '00427901234503');
  assert.equal(sheetRows[6][8], 85500);
  // Total row
  const lastRow = sheetRows[sheetRows.length - 1];
  assert.equal(lastRow[1], 'TOTAL');
  assert.equal(lastRow[8], 145500);
});
