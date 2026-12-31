export interface BankSalaryItemRow {
  id: string;
  batchId: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  departmentName?: string | null;
  designationName?: string | null;
  bankName: string;
  accountTitle: string;
  accountNumber: string;
  iban?: string | null;
  netSalary: string | number;
  paymentReference?: string | null;
  status: string;
}

export interface BankBatchSummaryLike {
  batchNumber: string;
  bankName: string;
  periodName?: string | null;
  salaryMonth?: string | null;
  companyAccountNumber?: string | null;
  totalEmployees?: number;
  totalNetAmount?: string | number;
  status?: string;
}

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * Formats an account/IBAN cell for CSV so Excel preserves leading zeros cleanly
 * while keeping standard printable text.
 */
function formatAccountCellForCsv(val: unknown): string {
  const raw = String(val ?? '').trim();
  if (!raw || raw === '—' || raw === '-') return '—';
  return escapeCsvCell(raw);
}

export function computeBankTransferTotal(items: BankSalaryItemRow[]): number {
  return Math.round(items.reduce((sum, item) => sum + Number(item.netSalary || 0), 0) * 100) / 100;
}

export function buildBankTransferCsv(
  batch: BankBatchSummaryLike,
  items: BankSalaryItemRow[]
): string {
  const headers = [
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
  ];

  const rows: string[][] = [headers.map(escapeCsvCell)];

  for (const item of items) {
    const amt = Number(item.netSalary || 0);
    rows.push([
      escapeCsvCell(item.employeeCode || ''),
      escapeCsvCell(item.employeeName || ''),
      escapeCsvCell(item.departmentName || '—'),
      escapeCsvCell(item.bankName || batch.bankName || ''),
      escapeCsvCell(item.accountTitle || item.employeeName || ''),
      formatAccountCellForCsv(item.accountNumber),
      formatAccountCellForCsv(item.iban),
      escapeCsvCell(amt.toFixed(2)),
      escapeCsvCell(item.paymentReference || ''),
      escapeCsvCell(item.status || 'PENDING'),
    ]);
  }

  const totalAmount = computeBankTransferTotal(items);
  rows.push([
    'TOTAL',
    `${items.length} Employees`,
    '',
    escapeCsvCell(batch.bankName || ''),
    '',
    '',
    '',
    escapeCsvCell(totalAmount.toFixed(2)),
    escapeCsvCell(batch.batchNumber || ''),
    escapeCsvCell(batch.status || ''),
  ]);

  return rows.map((r) => r.join(',')).join('\n');
}

export function buildBankTransferWorkbookRows(
  batch: BankBatchSummaryLike,
  items: BankSalaryItemRow[],
  companyName = 'Corporate Bank Salary Disbursement Advice'
): {
  sheetRows: (string | number)[][];
  totalAmount: number;
} {
  const totalAmount = computeBankTransferTotal(items);
  const sheetRows: (string | number)[][] = [
    [companyName],
    ['BANK SALARY TRANSFER ADVICE SHEET'],
    [
      `Batch #: ${batch.batchNumber}`,
      '',
      `Corporate Bank: ${batch.bankName || '—'}`,
      '',
      `Company Account #: ${batch.companyAccountNumber || '—'}`,
    ],
    [
      `Payroll Period: ${batch.periodName || batch.salaryMonth || '—'}`,
      '',
      `Employees: ${items.length}`,
      '',
      `Total Transfer Amount: PKR ${totalAmount.toLocaleString('en-PK', { minimumFractionDigits: 2 })}`,
    ],
    [],
    [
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
    ],
  ];

  items.forEach((item, idx) => {
    const amt = Math.round(Number(item.netSalary || 0) * 100) / 100;
    sheetRows.push([
      idx + 1,
      item.employeeCode || '',
      item.employeeName || '',
      item.departmentName || '—',
      item.bankName || batch.bankName || '',
      item.accountTitle || item.employeeName || '',
      item.accountNumber || '—',
      item.iban || '—',
      amt,
      item.paymentReference || '',
      item.status || 'PENDING',
    ]);
  });

  sheetRows.push([]);
  sheetRows.push([
    '',
    'TOTAL',
    `${items.length} Employees`,
    '',
    batch.bankName || '',
    '',
    '',
    '',
    totalAmount,
    batch.batchNumber || '',
    batch.status || '',
  ]);

  return { sheetRows, totalAmount };
}
