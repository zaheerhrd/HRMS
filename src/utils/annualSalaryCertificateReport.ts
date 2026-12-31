/**
 * Pure fiscal-year slot builder, aggregation, and Excel matrix builders for
 * Annual Salary Certificate (HR-ASC-01).
 */

export interface CertificateMonthInput {
  salaryMonth: string; // 'YYYY-MM'
  periodName?: string | null;
  basicSalary: number;
  hraAllowance: number;
  medicalAllowance: number;
  conveyanceAllowance: number;
  utilityAllowance: number;
  specialAllowance: number;
  fuelAllowance: number;
  otherAllowances: number;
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
  eobiEmployerAmount: number;
  pessiEmployerAmount: number;
  source: 'FINALIZED' | 'DRAFT';
}

export interface CertificateMonthRow {
  srNo: number;
  salaryMonth: string;
  monthLabel: string; // 'Jul - 2026'
  hasPayroll: boolean;
  source: 'FINALIZED' | 'DRAFT' | 'NONE';
  basicSalary: number;
  allowancesTotal: number;
  overtimeAmount: number;
  variableAdditions: number;
  grossEarnings: number;
  taxDeduction: number;
  eobiDeduction: number;
  pessiDeduction: number;
  loanDeduction: number;
  attendanceAndLwpDeduction: number;
  otherDeductions: number;
  totalDeductions: number;
  netSalary: number;
  eobiEmployer: number;
  pessiEmployer: number;
}

export interface CertificateTotals {
  monthsWithPayroll: number;
  finalizedMonths: number;
  draftMonths: number;
  basicSalary: number;
  hraAllowance: number;
  medicalAllowance: number;
  conveyanceAllowance: number;
  utilityAllowance: number;
  specialAllowance: number;
  fuelAllowance: number;
  otherAllowances: number;
  allowancesTotal: number;
  overtimeAmount: number;
  bonusAmount: number;
  incentiveAmount: number;
  commissionAmount: number;
  arrearsAmount: number;
  otherEarnings: number;
  variableAdditions: number;
  grossEarnings: number;
  taxDeduction: number;
  eobiDeduction: number;
  pessiDeduction: number;
  loanDeduction: number;
  attendanceAndLwpDeduction: number;
  otherDeductions: number;
  totalDeductions: number;
  netSalary: number;
  eobiEmployer: number;
  pessiEmployer: number;
  averageMonthlyGross: number;
  averageMonthlyNet: number;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function round2(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

function num(v: number | null | undefined): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export function buildFiscalYearSlots(fiscalStartYear: number): { salaryMonth: string; monthLabel: string }[] {
  const slots: { salaryMonth: string; monthLabel: string }[] = [];
  for (let i = 0; i < 12; i++) {
    const monthIndex = (6 + i) % 12; // 6=Jul .. 11=Dec, 0=Jan .. 5=Jun
    const year = monthIndex >= 6 ? fiscalStartYear : fiscalStartYear + 1;
    const mm = String(monthIndex + 1).padStart(2, '0');
    slots.push({
      salaryMonth: `${year}-${mm}`,
      monthLabel: `${SHORT_MONTHS[monthIndex]} - ${year}`,
    });
  }
  return slots;
}

export function formatFiscalYearLabel(fiscalStartYear: number): string {
  return `FY ${fiscalStartYear}-${fiscalStartYear + 1} (Jul - ${fiscalStartYear} to Jun - ${fiscalStartYear + 1})`;
}

export function buildCertificateRefNo(empId: string, fiscalStartYear: number): string {
  const safeEmp = String(empId || 'EMP').replace(/[^A-Za-z0-9]/g, '').toUpperCase() || 'EMP';
  return `ASC-${fiscalStartYear}${String(fiscalStartYear + 1).slice(-2)}-${safeEmp}`;
}

export function buildAnnualSalaryCertificate(
  fiscalStartYear: number,
  inputs: CertificateMonthInput[]
): {
  monthlyRows: CertificateMonthRow[];
  totals: CertificateTotals;
} {
  // Keep finalized row if both finalized and draft exist for the same month
  const byMonth = new Map<string, CertificateMonthInput>();
  for (const row of inputs) {
    const key = String(row.salaryMonth || '').slice(0, 7);
    if (!key) continue;
    const existing = byMonth.get(key);
    if (!existing || (existing.source === 'DRAFT' && row.source === 'FINALIZED')) {
      byMonth.set(key, row);
    }
  }

  const slots = buildFiscalYearSlots(fiscalStartYear);
  const monthlyRows: CertificateMonthRow[] = [];

  const totals: CertificateTotals = {
    monthsWithPayroll: 0,
    finalizedMonths: 0,
    draftMonths: 0,
    basicSalary: 0,
    hraAllowance: 0,
    medicalAllowance: 0,
    conveyanceAllowance: 0,
    utilityAllowance: 0,
    specialAllowance: 0,
    fuelAllowance: 0,
    otherAllowances: 0,
    allowancesTotal: 0,
    overtimeAmount: 0,
    bonusAmount: 0,
    incentiveAmount: 0,
    commissionAmount: 0,
    arrearsAmount: 0,
    otherEarnings: 0,
    variableAdditions: 0,
    grossEarnings: 0,
    taxDeduction: 0,
    eobiDeduction: 0,
    pessiDeduction: 0,
    loanDeduction: 0,
    attendanceAndLwpDeduction: 0,
    otherDeductions: 0,
    totalDeductions: 0,
    netSalary: 0,
    eobiEmployer: 0,
    pessiEmployer: 0,
    averageMonthlyGross: 0,
    averageMonthlyNet: 0,
  };

  slots.forEach((slot, idx) => {
    const r = byMonth.get(slot.salaryMonth);
    if (!r) {
      monthlyRows.push({
        srNo: idx + 1,
        salaryMonth: slot.salaryMonth,
        monthLabel: slot.monthLabel,
        hasPayroll: false,
        source: 'NONE',
        basicSalary: 0,
        allowancesTotal: 0,
        overtimeAmount: 0,
        variableAdditions: 0,
        grossEarnings: 0,
        taxDeduction: 0,
        eobiDeduction: 0,
        pessiDeduction: 0,
        loanDeduction: 0,
        attendanceAndLwpDeduction: 0,
        otherDeductions: 0,
        totalDeductions: 0,
        netSalary: 0,
        eobiEmployer: 0,
        pessiEmployer: 0,
      });
      return;
    }

    const basicSalary = round2(num(r.basicSalary));
    const hraAllowance = round2(num(r.hraAllowance));
    const medicalAllowance = round2(num(r.medicalAllowance));
    const conveyanceAllowance = round2(num(r.conveyanceAllowance));
    const utilityAllowance = round2(num(r.utilityAllowance));
    const specialAllowance = round2(num(r.specialAllowance));
    const fuelAllowance = round2(num(r.fuelAllowance));
    const otherAllowances = round2(num(r.otherAllowances));
    const allowancesSum = round2(
      hraAllowance +
        medicalAllowance +
        conveyanceAllowance +
        utilityAllowance +
        specialAllowance +
        fuelAllowance +
        otherAllowances
    );
    const allowancesTotal = round2(num(r.allowancesTotal) > 0 ? num(r.allowancesTotal) : allowancesSum);
    const overtimeAmount = round2(num(r.overtimeAmount));
    const bonusAmount = round2(num(r.bonusAmount));
    const incentiveAmount = round2(num(r.incentiveAmount));
    const commissionAmount = round2(num(r.commissionAmount));
    const arrearsAmount = round2(num(r.arrearsAmount));
    const otherEarnings = round2(num(r.otherEarnings));
    const variableAdditions = round2(bonusAmount + incentiveAmount + commissionAmount + arrearsAmount + otherEarnings);
    const grossEarnings = round2(
      num(r.totalEarnings) > 0
        ? num(r.totalEarnings)
        : num(r.grossSalary) > 0
        ? num(r.grossSalary) + overtimeAmount + variableAdditions
        : basicSalary + allowancesTotal + overtimeAmount + variableAdditions
    );
    const taxDeduction = round2(num(r.taxDeduction));
    const eobiDeduction = round2(num(r.eobiDeduction));
    const pessiDeduction = round2(num(r.pessiDeduction));
    const loanDeduction = round2(num(r.loanDeduction));
    const attendanceAndLwpDeduction = round2(num(r.attendanceDeduction) + num(r.lwpDeduction));
    const otherDeductions = round2(num(r.otherDeductions));
    const dedSum = round2(
      taxDeduction + eobiDeduction + pessiDeduction + loanDeduction + attendanceAndLwpDeduction + otherDeductions
    );
    const totalDeductions = round2(num(r.totalDeductions) > 0 ? num(r.totalDeductions) : dedSum);
    const netSalary = round2(num(r.netSalary) !== 0 ? num(r.netSalary) : grossEarnings - totalDeductions);
    const eobiEmployer = round2(num(r.eobiEmployerAmount));
    const pessiEmployer = round2(num(r.pessiEmployerAmount));

    monthlyRows.push({
      srNo: idx + 1,
      salaryMonth: slot.salaryMonth,
      monthLabel: slot.monthLabel,
      hasPayroll: true,
      source: r.source,
      basicSalary,
      allowancesTotal,
      overtimeAmount,
      variableAdditions,
      grossEarnings,
      taxDeduction,
      eobiDeduction,
      pessiDeduction,
      loanDeduction,
      attendanceAndLwpDeduction,
      otherDeductions,
      totalDeductions,
      netSalary,
      eobiEmployer,
      pessiEmployer,
    });

    totals.monthsWithPayroll += 1;
    if (r.source === 'FINALIZED') totals.finalizedMonths += 1;
    else totals.draftMonths += 1;
    totals.basicSalary = round2(totals.basicSalary + basicSalary);
    totals.hraAllowance = round2(totals.hraAllowance + hraAllowance);
    totals.medicalAllowance = round2(totals.medicalAllowance + medicalAllowance);
    totals.conveyanceAllowance = round2(totals.conveyanceAllowance + conveyanceAllowance);
    totals.utilityAllowance = round2(totals.utilityAllowance + utilityAllowance);
    totals.specialAllowance = round2(totals.specialAllowance + specialAllowance);
    totals.fuelAllowance = round2(totals.fuelAllowance + fuelAllowance);
    totals.otherAllowances = round2(totals.otherAllowances + otherAllowances);
    totals.allowancesTotal = round2(totals.allowancesTotal + allowancesTotal);
    totals.overtimeAmount = round2(totals.overtimeAmount + overtimeAmount);
    totals.bonusAmount = round2(totals.bonusAmount + bonusAmount);
    totals.incentiveAmount = round2(totals.incentiveAmount + incentiveAmount);
    totals.commissionAmount = round2(totals.commissionAmount + commissionAmount);
    totals.arrearsAmount = round2(totals.arrearsAmount + arrearsAmount);
    totals.otherEarnings = round2(totals.otherEarnings + otherEarnings);
    totals.variableAdditions = round2(totals.variableAdditions + variableAdditions);
    totals.grossEarnings = round2(totals.grossEarnings + grossEarnings);
    totals.taxDeduction = round2(totals.taxDeduction + taxDeduction);
    totals.eobiDeduction = round2(totals.eobiDeduction + eobiDeduction);
    totals.pessiDeduction = round2(totals.pessiDeduction + pessiDeduction);
    totals.loanDeduction = round2(totals.loanDeduction + loanDeduction);
    totals.attendanceAndLwpDeduction = round2(totals.attendanceAndLwpDeduction + attendanceAndLwpDeduction);
    totals.otherDeductions = round2(totals.otherDeductions + otherDeductions);
    totals.totalDeductions = round2(totals.totalDeductions + totalDeductions);
    totals.netSalary = round2(totals.netSalary + netSalary);
    totals.eobiEmployer = round2(totals.eobiEmployer + eobiEmployer);
    totals.pessiEmployer = round2(totals.pessiEmployer + pessiEmployer);
  });

  totals.averageMonthlyGross =
    totals.monthsWithPayroll > 0 ? round2(totals.grossEarnings / totals.monthsWithPayroll) : 0;
  totals.averageMonthlyNet =
    totals.monthsWithPayroll > 0 ? round2(totals.netSalary / totals.monthsWithPayroll) : 0;

  return { monthlyRows, totals };
}

export function buildCertificateSummaryMatrix(
  companyName: string,
  subtitle: string,
  refNo: string,
  employee: {
    empId: string;
    fullName: string;
    fatherName: string;
    cnic: string;
    ntn: string;
    designationName: string;
    departmentName: string;
    joiningDate: string;
  },
  totals: CertificateTotals
): (string | number)[][] {
  return [
    [companyName],
    [subtitle],
    ['Certificate Reference', refNo],
    ['Employee ID', employee.empId],
    ['Employee Name', employee.fullName],
    ["Father's Name", employee.fatherName],
    ['CNIC', employee.cnic],
    ['NTN', employee.ntn],
    ['Designation', employee.designationName],
    ['Department', employee.departmentName],
    ['Date of Joining', employee.joiningDate],
    ['Months Covered', totals.monthsWithPayroll],
    [],
    ['Component', 'Annual Amount (PKR)'],
    ['Basic Salary', totals.basicSalary],
    ['Total Allowances', totals.allowancesTotal],
    ['Overtime', totals.overtimeAmount],
    ['Bonus / Incentives / Arrears', totals.variableAdditions],
    ['Gross Annual Earnings', totals.grossEarnings],
    ['Income Tax Withheld', totals.taxDeduction],
    ['EOBI (Employee)', totals.eobiDeduction],
    ['PESSI (Employee)', totals.pessiDeduction],
    ['Loan / Advance Recovery', totals.loanDeduction],
    ['Attendance / LWP Deductions', totals.attendanceAndLwpDeduction],
    ['Other Deductions', totals.otherDeductions],
    ['Total Deductions', totals.totalDeductions],
    ['Net Annual Salary Paid', totals.netSalary],
  ];
}

export function buildCertificateMonthlyMatrix(
  companyName: string,
  subtitle: string,
  rows: CertificateMonthRow[],
  totals: CertificateTotals
): (string | number)[][] {
  return [
    [companyName],
    [subtitle],
    [
      'Sr.',
      'Month',
      'Basic',
      'Allowances',
      'Overtime',
      'Additions',
      'Gross',
      'Tax',
      'EOBI',
      'PESSI',
      'Loan',
      'Att./LWP',
      'Other Ded.',
      'Total Ded.',
      'Net Pay',
      'Status',
    ],
    ...rows.map((r) => [
      r.srNo,
      r.monthLabel,
      r.basicSalary,
      r.allowancesTotal,
      r.overtimeAmount,
      r.variableAdditions,
      r.grossEarnings,
      r.taxDeduction,
      r.eobiDeduction,
      r.pessiDeduction,
      r.loanDeduction,
      r.attendanceAndLwpDeduction,
      r.otherDeductions,
      r.totalDeductions,
      r.netSalary,
      r.source === 'NONE' ? 'No Payroll' : r.source,
    ]),
    [
      '',
      'ANNUAL TOTAL',
      totals.basicSalary,
      totals.allowancesTotal,
      totals.overtimeAmount,
      totals.variableAdditions,
      totals.grossEarnings,
      totals.taxDeduction,
      totals.eobiDeduction,
      totals.pessiDeduction,
      totals.loanDeduction,
      totals.attendanceAndLwpDeduction,
      totals.otherDeductions,
      totals.totalDeductions,
      totals.netSalary,
      `${totals.monthsWithPayroll} Mo.`,
    ],
  ];
}
