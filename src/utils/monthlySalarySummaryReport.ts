/**
 * Pure aggregation, sorting, formatting, and Excel matrix builders for
 * Monthly Salary Summary (HR-MSS-01) and Monthly Salary Report (HR-MSR-01).
 */

export interface SalarySummaryInputRow {
  employeeDbId: string;
  employeeCode: string;
  employeeName: string;
  fatherName?: string | null;
  departmentId?: string | null;
  departmentName?: string | null;
  designationName?: string | null;
  paymentMethod?: string | null;
  totalDays: number;
  workedDays: number;
  paidLeaves: number;
  lwpDays: number;
  absentDays: number;
  basicSalary: number;
  hraAllowance: number;
  medicalAllowance: number;
  conveyanceAllowance: number;
  utilityAllowance: number;
  specialAllowance: number;
  otherAllowances: number;
  fuelAllowance: number;
  allowancesTotal: number;
  grossSalary: number;
  overtimeAmount: number;
  bonusAmount: number;
  incentiveAmount: number;
  commissionAmount: number;
  arrearsAmount: number;
  otherEarnings: number;
  totalEarnings: number;
  attendanceDeduction: number;
  lwpDeduction: number;
  loanDeduction: number;
  taxDeduction: number;
  eobiDeduction: number;
  pessiDeduction: number;
  otherDeductions: number;
  totalDeductions: number;
  netSalary: number;
  cashSalaryPayable: number;
  bankTransferPayable: number;
  eobiEmployerAmount: number;
  pessiEmployerAmount: number;
  totalEmployerCost: number;
  source?: 'FINALIZED' | 'DRAFT';
  paymentStatus?: string | null;
}

export interface SalaryRegisterEmployeeRow {
  srNo: number;
  employeeDbId: string;
  empId: string;
  employeeName: string;
  fatherName: string;
  departmentId: string;
  departmentName: string;
  designationName: string;
  paymentMethod: string;
  totalDays: number;
  workedDays: number;
  paidLeaves: number;
  absentOrLwpDays: number;
  basicSalary: number;
  allowancesTotal: number;
  grossSalary: number;
  overtimeAmount: number;
  variableAdditions: number; // bonus + incentive + commission + arrears + otherEarnings
  totalEarnings: number;
  taxDeduction: number;
  loanDeduction: number;
  eobiDeduction: number;
  pessiDeduction: number;
  attendanceAndLwpDeduction: number;
  otherDeductions: number;
  totalDeductions: number;
  netSalary: number;
  cashPayable: number;
  bankPayable: number;
  eobiEmployer: number;
  pessiEmployer: number;
  totalEmployerCost: number;
  source: 'FINALIZED' | 'DRAFT';
  paymentStatus: string;
}

export interface SalaryDepartmentSummaryRow {
  srNo: number;
  departmentKey: string;
  departmentName: string;
  headcount: number;
  basicSalary: number;
  allowancesTotal: number;
  grossSalary: number;
  overtimeAmount: number;
  variableAdditions: number;
  totalEarnings: number;
  taxDeduction: number;
  loanDeduction: number;
  eobiDeduction: number;
  pessiDeduction: number;
  attendanceAndLwpDeduction: number;
  otherDeductions: number;
  totalDeductions: number;
  netSalary: number;
  cashPayable: number;
  bankPayable: number;
  eobiEmployer: number;
  pessiEmployer: number;
  totalEmployerCost: number;
}

export interface SalarySummaryTotals {
  headcount: number;
  departmentCount: number;
  basicSalary: number;
  allowancesTotal: number;
  grossSalary: number;
  overtimeAmount: number;
  variableAdditions: number;
  totalEarnings: number;
  taxDeduction: number;
  loanDeduction: number;
  eobiDeduction: number;
  pessiDeduction: number;
  attendanceAndLwpDeduction: number;
  otherDeductions: number;
  totalDeductions: number;
  netSalary: number;
  cashPayable: number;
  bankPayable: number;
  eobiEmployer: number;
  pessiEmployer: number;
  totalEmployerCost: number;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function r0(v: number | null | undefined): number {
  const n = Number(v || 0);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

function r1(v: number | null | undefined): number {
  const n = Number(v || 0);
  return Number.isFinite(n) ? Math.round(n * 10) / 10 : 0;
}

export function formatSalaryMonthTitle(salaryMonth: string | null | undefined, prefix = 'Monthly Salary Summary'): string {
  const m = String(salaryMonth || '').match(/^(\d{4})-(\d{2})/);
  if (!m) return salaryMonth ? `${prefix} — ${salaryMonth}` : prefix;
  const idx = Number(m[2]) - 1;
  const label = `${MONTH_NAMES[idx] || m[2]} ${m[1]}`;
  return `${prefix} for ${label}`;
}

export function formatPaymentMethodLabel(method: string | null | undefined): string {
  const m = String(method || '').trim().toUpperCase();
  if (m === 'ONLINE_TRANSFER' || m === 'BANK_TRANSFER' || m === 'BANK') return 'Bank';
  if (m === 'CASH') return 'Cash';
  if (m === 'CROSS_CHEQUE' || m === 'CHEQUE') return 'Cheque';
  if (m === 'SPLIT') return 'Split';
  return m ? m.replace(/_/g, ' ') : '—';
}

export function buildMonthlySalarySummary(inputs: SalarySummaryInputRow[]): {
  employeeRows: SalaryRegisterEmployeeRow[];
  departmentRows: SalaryDepartmentSummaryRow[];
  totals: SalarySummaryTotals;
} {
  const sorted = [...inputs].sort((a, b) => {
    const da = String(a.departmentName || 'Unassigned');
    const db = String(b.departmentName || 'Unassigned');
    const deptCmp = da.localeCompare(db, undefined, { sensitivity: 'base' });
    if (deptCmp !== 0) return deptCmp;
    return String(a.employeeCode || '').localeCompare(String(b.employeeCode || ''), undefined, {
      numeric: true,
      sensitivity: 'base',
    });
  });

  const deptMap = new Map<string, Omit<SalaryDepartmentSummaryRow, 'srNo'>>();
  const totals: SalarySummaryTotals = {
    headcount: 0,
    departmentCount: 0,
    basicSalary: 0,
    allowancesTotal: 0,
    grossSalary: 0,
    overtimeAmount: 0,
    variableAdditions: 0,
    totalEarnings: 0,
    taxDeduction: 0,
    loanDeduction: 0,
    eobiDeduction: 0,
    pessiDeduction: 0,
    attendanceAndLwpDeduction: 0,
    otherDeductions: 0,
    totalDeductions: 0,
    netSalary: 0,
    cashPayable: 0,
    bankPayable: 0,
    eobiEmployer: 0,
    pessiEmployer: 0,
    totalEmployerCost: 0,
  };

  const employeeRows: SalaryRegisterEmployeeRow[] = sorted.map((item, idx) => {
    const deptName = String(item.departmentName || '').trim() || 'Unassigned';
    const deptKey = item.departmentId || deptName.toLowerCase();

    const basicSalary = r0(item.basicSalary);
    const derivedAllowances =
      r0(item.allowancesTotal) ||
      r0(item.hraAllowance) +
        r0(item.medicalAllowance) +
        r0(item.conveyanceAllowance) +
        r0(item.utilityAllowance) +
        r0(item.specialAllowance) +
        r0(item.otherAllowances) +
        r0(item.fuelAllowance);
    const grossSalary = r0(item.grossSalary) || basicSalary + derivedAllowances;
    const overtimeAmount = r0(item.overtimeAmount);
    const variableAdditions =
      r0(item.bonusAmount) +
      r0(item.incentiveAmount) +
      r0(item.commissionAmount) +
      r0(item.arrearsAmount) +
      r0(item.otherEarnings);
    const totalEarnings = r0(item.totalEarnings) || grossSalary + overtimeAmount + variableAdditions;

    const taxDeduction = r0(item.taxDeduction);
    const loanDeduction = r0(item.loanDeduction);
    const eobiDeduction = r0(item.eobiDeduction);
    const pessiDeduction = r0(item.pessiDeduction);
    const attendanceAndLwpDeduction = r0(item.attendanceDeduction) + r0(item.lwpDeduction);
    const otherDeductions = r0(item.otherDeductions);
    const totalDeductions =
      r0(item.totalDeductions) ||
      taxDeduction + loanDeduction + eobiDeduction + pessiDeduction + attendanceAndLwpDeduction + otherDeductions;

    const netSalary = r0(item.netSalary);
    let cashPayable = r0(item.cashSalaryPayable);
    let bankPayable = r0(item.bankTransferPayable);
    if (cashPayable === 0 && bankPayable === 0 && netSalary > 0) {
      const pm = String(item.paymentMethod || '').toUpperCase();
      if (pm === 'CASH') cashPayable = netSalary;
      else bankPayable = netSalary;
    }

    const eobiEmployer = r0(item.eobiEmployerAmount);
    const pessiEmployer = r0(item.pessiEmployerAmount);
    const totalEmployerCost = r0(item.totalEmployerCost) || totalEarnings + eobiEmployer + pessiEmployer;

    totals.headcount += 1;
    totals.basicSalary += basicSalary;
    totals.allowancesTotal += derivedAllowances;
    totals.grossSalary += grossSalary;
    totals.overtimeAmount += overtimeAmount;
    totals.variableAdditions += variableAdditions;
    totals.totalEarnings += totalEarnings;
    totals.taxDeduction += taxDeduction;
    totals.loanDeduction += loanDeduction;
    totals.eobiDeduction += eobiDeduction;
    totals.pessiDeduction += pessiDeduction;
    totals.attendanceAndLwpDeduction += attendanceAndLwpDeduction;
    totals.otherDeductions += otherDeductions;
    totals.totalDeductions += totalDeductions;
    totals.netSalary += netSalary;
    totals.cashPayable += cashPayable;
    totals.bankPayable += bankPayable;
    totals.eobiEmployer += eobiEmployer;
    totals.pessiEmployer += pessiEmployer;
    totals.totalEmployerCost += totalEmployerCost;

    const existing = deptMap.get(deptKey);
    if (existing) {
      existing.headcount += 1;
      existing.basicSalary += basicSalary;
      existing.allowancesTotal += derivedAllowances;
      existing.grossSalary += grossSalary;
      existing.overtimeAmount += overtimeAmount;
      existing.variableAdditions += variableAdditions;
      existing.totalEarnings += totalEarnings;
      existing.taxDeduction += taxDeduction;
      existing.loanDeduction += loanDeduction;
      existing.eobiDeduction += eobiDeduction;
      existing.pessiDeduction += pessiDeduction;
      existing.attendanceAndLwpDeduction += attendanceAndLwpDeduction;
      existing.otherDeductions += otherDeductions;
      existing.totalDeductions += totalDeductions;
      existing.netSalary += netSalary;
      existing.cashPayable += cashPayable;
      existing.bankPayable += bankPayable;
      existing.eobiEmployer += eobiEmployer;
      existing.pessiEmployer += pessiEmployer;
      existing.totalEmployerCost += totalEmployerCost;
    } else {
      deptMap.set(deptKey, {
        departmentKey: deptKey,
        departmentName: deptName,
        headcount: 1,
        basicSalary,
        allowancesTotal: derivedAllowances,
        grossSalary,
        overtimeAmount,
        variableAdditions,
        totalEarnings,
        taxDeduction,
        loanDeduction,
        eobiDeduction,
        pessiDeduction,
        attendanceAndLwpDeduction,
        otherDeductions,
        totalDeductions,
        netSalary,
        cashPayable,
        bankPayable,
        eobiEmployer,
        pessiEmployer,
        totalEmployerCost,
      });
    }

    return {
      srNo: idx + 1,
      employeeDbId: item.employeeDbId,
      empId: String(item.employeeCode || '').trim(),
      employeeName: String(item.employeeName || '').trim(),
      fatherName: String(item.fatherName || '').trim(),
      departmentId: deptKey,
      departmentName: deptName,
      designationName: String(item.designationName || '').trim() || '—',
      paymentMethod: formatPaymentMethodLabel(item.paymentMethod),
      totalDays: r0(item.totalDays),
      workedDays: r1(item.workedDays),
      paidLeaves: r1(item.paidLeaves),
      absentOrLwpDays: r1(Number(item.absentDays || 0) + Number(item.lwpDays || 0)),
      basicSalary,
      allowancesTotal: derivedAllowances,
      grossSalary,
      overtimeAmount,
      variableAdditions,
      totalEarnings,
      taxDeduction,
      loanDeduction,
      eobiDeduction,
      pessiDeduction,
      attendanceAndLwpDeduction,
      otherDeductions,
      totalDeductions,
      netSalary,
      cashPayable,
      bankPayable,
      eobiEmployer,
      pessiEmployer,
      totalEmployerCost,
      source: item.source || 'FINALIZED',
      paymentStatus: String(item.paymentStatus || (item.source === 'DRAFT' ? 'DRAFT' : 'FINALIZED')).toUpperCase(),
    };
  });

  const departmentRows: SalaryDepartmentSummaryRow[] = Array.from(deptMap.values())
    .sort((a, b) => a.departmentName.localeCompare(b.departmentName, undefined, { sensitivity: 'base' }))
    .map((d, idx) => ({ srNo: idx + 1, ...d }));

  totals.departmentCount = departmentRows.length;

  return { employeeRows, departmentRows, totals };
}

export function buildDepartmentSummaryExcelMatrix(
  companyName: string,
  subtitle: string,
  rows: SalaryDepartmentSummaryRow[],
  totals: SalarySummaryTotals,
  showEmployerCost: boolean
): (string | number)[][] {
  const headers: (string | number)[] = [
    'Sr. No.',
    'Department',
    'Headcount',
    'Basic Salary',
    'Allowances',
    'Gross Salary',
    'Overtime',
    'Bonus / Arrears / Other',
    'Total Earnings',
    'Income Tax',
    'Loan Ded.',
    'EOBI (Emp)',
    'PESSI (Emp)',
    'Att. / LWP Ded.',
    'Other Ded.',
    'Total Deductions',
    'Net Salary',
    'Cash Payable',
    'Bank Transfer',
    ...(showEmployerCost ? ['EOBI (Empr)', 'PESSI (Empr)', 'Total Employer Cost'] : []),
  ];

  const dataRows: (string | number)[][] = rows.map((r) => [
    r.srNo,
    r.departmentName,
    r.headcount,
    r.basicSalary,
    r.allowancesTotal,
    r.grossSalary,
    r.overtimeAmount,
    r.variableAdditions,
    r.totalEarnings,
    r.taxDeduction,
    r.loanDeduction,
    r.eobiDeduction,
    r.pessiDeduction,
    r.attendanceAndLwpDeduction,
    r.otherDeductions,
    r.totalDeductions,
    r.netSalary,
    r.cashPayable,
    r.bankPayable,
    ...(showEmployerCost ? [r.eobiEmployer, r.pessiEmployer, r.totalEmployerCost] : []),
  ]);

  const totalRow: (string | number)[] = [
    '',
    `Grand Total (${totals.departmentCount} Departments)`,
    totals.headcount,
    totals.basicSalary,
    totals.allowancesTotal,
    totals.grossSalary,
    totals.overtimeAmount,
    totals.variableAdditions,
    totals.totalEarnings,
    totals.taxDeduction,
    totals.loanDeduction,
    totals.eobiDeduction,
    totals.pessiDeduction,
    totals.attendanceAndLwpDeduction,
    totals.otherDeductions,
    totals.totalDeductions,
    totals.netSalary,
    totals.cashPayable,
    totals.bankPayable,
    ...(showEmployerCost ? [totals.eobiEmployer, totals.pessiEmployer, totals.totalEmployerCost] : []),
  ];

  return [[companyName.toUpperCase()], [subtitle], headers, ...dataRows, totalRow];
}

export function buildSalaryRegisterExcelMatrix(
  companyName: string,
  subtitle: string,
  rows: SalaryRegisterEmployeeRow[],
  totals: SalarySummaryTotals,
  showEmployerCost: boolean
): (string | number)[][] {
  const headers: (string | number)[] = [
    'Sr. No.',
    'Emp. ID',
    'Employee Name',
    "Father's Name",
    'Department',
    'Designation',
    'Worked Days',
    'Basic Salary',
    'Allowances',
    'Gross Salary',
    'Overtime',
    'Bonus / Arrears / Other',
    'Total Earnings',
    'Income Tax',
    'Loan Ded.',
    'EOBI (Emp)',
    'PESSI (Emp)',
    'Att. / LWP Ded.',
    'Other Ded.',
    'Total Deductions',
    'Net Salary',
    'Cash Payable',
    'Bank Transfer',
    'Pay Mode',
    ...(showEmployerCost ? ['EOBI (Empr)', 'PESSI (Empr)', 'Total Employer Cost'] : []),
    'Status',
  ];

  const dataRows: (string | number)[][] = rows.map((r) => [
    r.srNo,
    r.empId,
    r.employeeName,
    r.fatherName,
    r.departmentName,
    r.designationName,
    r.workedDays,
    r.basicSalary,
    r.allowancesTotal,
    r.grossSalary,
    r.overtimeAmount,
    r.variableAdditions,
    r.totalEarnings,
    r.taxDeduction,
    r.loanDeduction,
    r.eobiDeduction,
    r.pessiDeduction,
    r.attendanceAndLwpDeduction,
    r.otherDeductions,
    r.totalDeductions,
    r.netSalary,
    r.cashPayable,
    r.bankPayable,
    r.paymentMethod,
    ...(showEmployerCost ? [r.eobiEmployer, r.pessiEmployer, r.totalEmployerCost] : []),
    r.source === 'DRAFT' ? 'DRAFT' : 'FINAL',
  ]);

  const totalRow: (string | number)[] = [
    '',
    '',
    `Total (${totals.headcount} Employees)`,
    '',
    '',
    '',
    '',
    totals.basicSalary,
    totals.allowancesTotal,
    totals.grossSalary,
    totals.overtimeAmount,
    totals.variableAdditions,
    totals.totalEarnings,
    totals.taxDeduction,
    totals.loanDeduction,
    totals.eobiDeduction,
    totals.pessiDeduction,
    totals.attendanceAndLwpDeduction,
    totals.otherDeductions,
    totals.totalDeductions,
    totals.netSalary,
    totals.cashPayable,
    totals.bankPayable,
    '',
    ...(showEmployerCost ? [totals.eobiEmployer, totals.pessiEmployer, totals.totalEmployerCost] : []),
    '',
  ];

  return [[companyName.toUpperCase()], [subtitle], headers, ...dataRows, totalRow];
}
