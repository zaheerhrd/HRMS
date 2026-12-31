export interface PayrollPeriodInput {
  id: string;
  companyId?: string | null;
  periodName: string;
  salaryMonth: string;
  status: string;
  totalEmployees?: number | null;
  grossPayroll?: string | number | null;
  totalDeductions?: string | number | null;
  netPayroll?: string | number | null;
}

export interface DraftBatchInput {
  id: string;
  companyId?: string | null;
  payrollPeriodId: string;
  status: string;
  isCurrent: boolean;
  totalEmployees?: number | null;
  totalGrossSalary?: string | number | null;
  totalAllowances?: string | number | null;
  totalDeductions?: string | number | null;
  totalIncomeTax?: string | number | null;
  totalFuelAllowance?: string | number | null;
  totalLoanDeductions?: string | number | null;
  totalEobiEmployee?: string | number | null;
  totalEobiEmployer?: string | number | null;
  totalPessiEmployer?: string | number | null;
  totalNetSalary?: string | number | null;
  totalCashPayable?: string | number | null;
  totalBankPayable?: string | number | null;
}

export interface PayrollResultInput {
  payrollPeriodId: string;
  draftBatchId?: string | null;
  companyId?: string | null;
  employeeId: string;
  departmentId?: string | null;
  basicSalary?: string | number | null;
  allowancesTotal?: string | number | null;
  grossSalary?: string | number | null;
  fuelAllowance?: string | number | null;
  overtimeAmount?: string | number | null;
  bonusAmount?: string | number | null;
  incentiveAmount?: string | number | null;
  commissionAmount?: string | number | null;
  totalEarnings?: string | number | null;
  loanDeduction?: string | number | null;
  taxDeduction?: string | number | null;
  eobiDeduction?: string | number | null;
  pessiDeduction?: string | number | null;
  totalDeductions?: string | number | null;
  netSalary?: string | number | null;
  cashSalaryPayable?: string | number | null;
  bankTransferPayable?: string | number | null;
  eobiEmployerAmount?: string | number | null;
  pessiEmployerAmount?: string | number | null;
  totalEmployerCost?: string | number | null;
}

export interface DepartmentInput {
  id: string;
  departmentName: string;
}

export interface ComputedPeriodAggregation {
  periodId: string;
  periodName: string;
  salaryMonth: string;
  sourceStatus: 'FINALIZED' | 'DRAFT_CALCULATED';
  headcount: number;
  basicSalary: number;
  allowancesTotal: number;
  grossSalary: number;
  netSalary: number;
  totalEarnings: number;
  totalDeductions: number;
  incomeTax: number;
  employeeEOBI: number;
  employerEOBI: number;
  employeeSocialSecurity: number;
  employerSocialSecurity: number;
  loanRecoveries: number;
  fuelAllowance: number;
  overtimePayment: number;
  bonuses: number;
  employerContributions: number;
  employerManpowerCost: number;
  bankTransfer: number;
  cash: number;
  crossCheque: number;
  byDepartment: Array<{
    departmentId: string;
    departmentName: string;
    employeeCount: number;
    grossSalary: number;
    netSalary: number;
    taxWithheld: number;
    fuelAllowance: number;
    overtime: number;
    employerCost: number;
    costSharePercentage: number;
  }>;
}

function n(val: string | number | null | undefined): number {
  const num = Number(val ?? 0);
  return Number.isFinite(num) ? num : 0;
}

function aggregateRowsForPeriod(
  period: PayrollPeriodInput,
  sourceStatus: 'FINALIZED' | 'DRAFT_CALCULATED',
  rows: PayrollResultInput[],
  deptNameMap: Map<string, string>,
  fallbackEmployeeDeptMap?: Map<string, string>
): ComputedPeriodAggregation {
  let basicSalary = 0;
  let allowancesTotal = 0;
  let grossSalary = 0;
  let netSalary = 0;
  let totalEarnings = 0;
  let totalDeductions = 0;
  let incomeTax = 0;
  let employeeEOBI = 0;
  let employerEOBI = 0;
  let employeeSocialSecurity = 0;
  let employerSocialSecurity = 0;
  let loanRecoveries = 0;
  let fuelAllowance = 0;
  let overtimePayment = 0;
  let bonuses = 0;
  let employerManpowerCost = 0;
  let bankTransfer = 0;
  let cash = 0;

  const deptBuckets = new Map<
    string,
    {
      departmentId: string;
      departmentName: string;
      employeeCount: number;
      grossSalary: number;
      netSalary: number;
      taxWithheld: number;
      fuelAllowance: number;
      overtime: number;
      employerCost: number;
    }
  >();

  for (const r of rows) {
    const rowBasic = n(r.basicSalary);
    const rowAllow = n(r.allowancesTotal);
    const rowGross = n(r.grossSalary);
    const rowNet = n(r.netSalary);
    const rowEarnings = n(r.totalEarnings) || rowGross;
    const rowDed = n(r.totalDeductions);
    const rowTax = n(r.taxDeduction);
    const rowEobiEmp = n(r.eobiDeduction);
    const rowEobiEmpr = n(r.eobiEmployerAmount);
    const rowPessiEmp = n(r.pessiDeduction);
    const rowPessiEmpr = n(r.pessiEmployerAmount);
    const rowLoan = n(r.loanDeduction);
    const rowFuel = n(r.fuelAllowance);
    const rowOt = n(r.overtimeAmount);
    const rowBonus = n(r.bonusAmount) + n(r.incentiveAmount) + n(r.commissionAmount);
    const rowEmployerCost =
      n(r.totalEmployerCost) > 0
        ? n(r.totalEmployerCost)
        : rowEarnings + rowEobiEmpr + rowPessiEmpr;
    const rowBank = n(r.bankTransferPayable);
    const rowCash = n(r.cashSalaryPayable);

    basicSalary += rowBasic;
    allowancesTotal += rowAllow;
    grossSalary += rowGross;
    netSalary += rowNet;
    totalEarnings += rowEarnings;
    totalDeductions += rowDed;
    incomeTax += rowTax;
    employeeEOBI += rowEobiEmp;
    employerEOBI += rowEobiEmpr;
    employeeSocialSecurity += rowPessiEmp;
    employerSocialSecurity += rowPessiEmpr;
    loanRecoveries += rowLoan;
    fuelAllowance += rowFuel;
    overtimePayment += rowOt;
    bonuses += rowBonus;
    employerManpowerCost += rowEmployerCost;
    bankTransfer += rowBank;
    cash += rowCash;

    const rawDeptId = r.departmentId || fallbackEmployeeDeptMap?.get(r.employeeId) || '';
    const deptId = rawDeptId ? String(rawDeptId).trim() : 'unassigned';
    const deptLookupKey = deptId.toLowerCase();
    const deptName =
      deptId === 'unassigned'
        ? 'Unassigned'
        : deptNameMap.get(deptLookupKey) || deptNameMap.get(deptId) || 'Unassigned';

    const existing = deptBuckets.get(deptId) || {
      departmentId: deptId,
      departmentName: deptName,
      employeeCount: 0,
      grossSalary: 0,
      netSalary: 0,
      taxWithheld: 0,
      fuelAllowance: 0,
      overtime: 0,
      employerCost: 0,
    };

    existing.employeeCount += 1;
    existing.grossSalary += rowGross;
    existing.netSalary += rowNet;
    existing.taxWithheld += rowTax;
    existing.fuelAllowance += rowFuel;
    existing.overtime += rowOt;
    existing.employerCost += rowEmployerCost;
    deptBuckets.set(deptId, existing);
  }

  const employerContributions = employerEOBI + employerSocialSecurity;
  const allocatedPayments = bankTransfer + cash;
  const crossCheque =
    netSalary > allocatedPayments ? Number((netSalary - allocatedPayments).toFixed(2)) : 0;

  const byDepartment = Array.from(deptBuckets.values())
    .map((d) => ({
      ...d,
      grossSalary: Math.round(d.grossSalary),
      netSalary: Math.round(d.netSalary),
      taxWithheld: Math.round(d.taxWithheld),
      fuelAllowance: Math.round(d.fuelAllowance),
      overtime: Math.round(d.overtime),
      employerCost: Math.round(d.employerCost),
      costSharePercentage:
        employerManpowerCost > 0
          ? Number(((d.employerCost / employerManpowerCost) * 100).toFixed(1))
          : 0,
    }))
    .sort((a, b) => b.grossSalary - a.grossSalary);

  return {
    periodId: period.id,
    periodName: period.periodName,
    salaryMonth: period.salaryMonth,
    sourceStatus,
    headcount: rows.length,
    basicSalary: Math.round(basicSalary),
    allowancesTotal: Math.round(allowancesTotal),
    grossSalary: Math.round(grossSalary),
    netSalary: Math.round(netSalary),
    totalEarnings: Math.round(totalEarnings),
    totalDeductions: Math.round(totalDeductions),
    incomeTax: Math.round(incomeTax),
    employeeEOBI: Math.round(employeeEOBI),
    employerEOBI: Math.round(employerEOBI),
    employeeSocialSecurity: Math.round(employeeSocialSecurity),
    employerSocialSecurity: Math.round(employerSocialSecurity),
    loanRecoveries: Math.round(loanRecoveries),
    fuelAllowance: Math.round(fuelAllowance),
    overtimePayment: Math.round(overtimePayment),
    bonuses: Math.round(bonuses),
    employerContributions: Math.round(employerContributions),
    employerManpowerCost: Math.round(employerManpowerCost),
    bankTransfer: Math.round(bankTransfer),
    cash: Math.round(cash),
    crossCheque: Math.round(crossCheque),
    byDepartment,
  };
}

export function buildRealPayrollAnalytics(params: {
  periods: PayrollPeriodInput[];
  finalizedResults: PayrollResultInput[];
  draftBatches: DraftBatchInput[];
  draftResults: PayrollResultInput[];
  departments: DepartmentInput[];
  employeeDepartmentMap?: Map<string, string>;
}) {
  const { periods, finalizedResults, draftBatches, draftResults, departments, employeeDepartmentMap } = params;

  const deptNameMap = new Map<string, string>();
  for (const d of departments) {
    if (d.id) deptNameMap.set(String(d.id).trim().toLowerCase(), d.departmentName);
  }

  // Active non-discarded current draft batches per period
  const activeDraftBatchByPeriod = new Map<string, DraftBatchInput>();
  for (const b of draftBatches) {
    if (b.isCurrent && b.status !== 'DRAFT_DISCARDED') {
      activeDraftBatchByPeriod.set(b.payrollPeriodId, b);
    }
  }

  const finalizedByPeriod = new Map<string, PayrollResultInput[]>();
  for (const r of finalizedResults) {
    const arr = finalizedByPeriod.get(r.payrollPeriodId) || [];
    arr.push(r);
    finalizedByPeriod.set(r.payrollPeriodId, arr);
  }

  const draftByBatch = new Map<string, PayrollResultInput[]>();
  for (const r of draftResults) {
    if (!r.draftBatchId) continue;
    const arr = draftByBatch.get(r.draftBatchId) || [];
    arr.push(r);
    draftByBatch.set(r.draftBatchId, arr);
  }

  const sortedPeriods = [...periods].sort((a, b) =>
    (a.salaryMonth || '').localeCompare(b.salaryMonth || '')
  );

  const periodAggregations: ComputedPeriodAggregation[] = [];
  for (const p of sortedPeriods) {
    const finRows = finalizedByPeriod.get(p.id) || [];
    if (finRows.length > 0) {
      periodAggregations.push(
        aggregateRowsForPeriod(p, 'FINALIZED', finRows, deptNameMap, employeeDepartmentMap)
      );
      continue;
    }
    const activeDraft = activeDraftBatchByPeriod.get(p.id);
    if (activeDraft) {
      const dRows = draftByBatch.get(activeDraft.id) || [];
      if (dRows.length > 0) {
        periodAggregations.push(
          aggregateRowsForPeriod(p, 'DRAFT_CALCULATED', dRows, deptNameMap, employeeDepartmentMap)
        );
      }
    }
  }

  // Primary period: prefer latest finalized period, else latest draft-calculated period
  const finalizedPeriods = periodAggregations.filter((a) => a.sourceStatus === 'FINALIZED');
  const primary =
    finalizedPeriods[finalizedPeriods.length - 1] ||
    periodAggregations[periodAggregations.length - 1] ||
    null;

  if (!primary) {
    const latestConfiguredPeriod = sortedPeriods[sortedPeriods.length - 1];
    const emptyLabel = latestConfiguredPeriod
      ? `${latestConfiguredPeriod.periodName} (Not Calculated)`
      : 'No Payroll Finalized Yet';

    return {
      payrollSummary: {
        payrollPeriodLabel: emptyLabel,
        status: 'NOT_FINALIZED',
        totalGrossSalary: 0,
        totalNetSalary: 0,
        totalEarnings: 0,
        totalDeductions: 0,
        totalIncomeTax: 0,
        totalEmployeeEOBI: 0,
        totalEmployerEOBI: 0,
        totalEmployeeSocialSecurity: 0,
        totalEmployerSocialSecurity: 0,
        totalLoanRecoveries: 0,
        totalFuelAllowance: 0,
        totalOvertimePayment: 0,
        paymentModeBreakdown: {
          bankTransfer: 0,
          cash: 0,
          crossCheque: 0,
        },
        byDepartmentPayroll: [],
        monthOnMonthComparison: [],
      },
      manpowerCost: {
        currency: 'PKR',
        periodLabel: emptyLabel,
        totalGrossSalary: 0,
        totalNetSalaryPayable: 0,
        totalBasicSalary: 0,
        totalAllowances: 0,
        totalFuelAllowance: 0,
        totalOvertimePayment: 0,
        totalBonuses: 0,
        totalEmployerEOBI: 0,
        totalEmployerSocialSecurity: 0,
        totalEmployerProvidentFund: 0,
        totalInsuranceCost: 0,
        totalEmployerContributions: 0,
        totalEmployerManpowerCost: 0,
        totalEmployeeCount: 0,
        averageCostPerEmployee: 0,
        reconciliation: {
          grossPayroll: 0,
          plusEmployerContributions: 0,
          plusFuelAllowance: 0,
          equalsTotalManpowerCost: 0,
          netPayableReconciled: 0,
        },
        byDepartmentCost: [],
        monthlyTrend: [],
      },
      financialOverview: {
        grossPayroll: 0,
        netPayroll: 0,
        employerManpowerCost: 0,
        totalAllowances: 0,
        fuelAllowanceCost: 0,
        overtimeCost: 0,
        employerContributions: 0,
        averageCostPerEmployee: 0,
        costPerHead: 0,
        payrollStatus: 'NOT_FINALIZED',
        payrollPeriodLabel: emptyLabel,
      },
    };
  }

  const labelSuffix =
    primary.sourceStatus === 'FINALIZED' ? 'Finalized' : 'Draft Calculated (Unfinalized)';
  const periodLabel = `${primary.periodName} (${labelSuffix})`;

  const avgCostPerEmp =
    primary.headcount > 0 ? Math.round(primary.employerManpowerCost / primary.headcount) : 0;

  const recentPeriods = periodAggregations.slice(-12);

  return {
    payrollSummary: {
      payrollPeriodLabel: periodLabel,
      status: primary.sourceStatus,
      totalGrossSalary: primary.grossSalary,
      totalNetSalary: primary.netSalary,
      totalEarnings: primary.totalEarnings,
      totalDeductions: primary.totalDeductions,
      totalIncomeTax: primary.incomeTax,
      totalEmployeeEOBI: primary.employeeEOBI,
      totalEmployerEOBI: primary.employerEOBI,
      totalEmployeeSocialSecurity: primary.employeeSocialSecurity,
      totalEmployerSocialSecurity: primary.employerSocialSecurity,
      totalLoanRecoveries: primary.loanRecoveries,
      totalFuelAllowance: primary.fuelAllowance,
      totalOvertimePayment: primary.overtimePayment,
      paymentModeBreakdown: {
        bankTransfer: primary.bankTransfer,
        cash: primary.cash,
        crossCheque: primary.crossCheque,
      },
      byDepartmentPayroll: primary.byDepartment.map((d) => ({
        departmentId: d.departmentId,
        departmentName: d.departmentName,
        employeeCount: d.employeeCount,
        grossSalary: d.grossSalary,
        netSalary: d.netSalary,
        taxWithheld: d.taxWithheld,
      })),
      monthOnMonthComparison: recentPeriods.map((m) => ({
        periodName:
          m.sourceStatus === 'DRAFT_CALCULATED'
            ? `${m.periodName} (Draft)`
            : m.periodName,
        grossPayroll: m.grossSalary,
        netPayroll: m.netSalary,
        taxWithheld: m.incomeTax,
        headcount: m.headcount,
      })),
    },
    manpowerCost: {
      currency: 'PKR',
      periodLabel,
      totalGrossSalary: primary.grossSalary,
      totalNetSalaryPayable: primary.netSalary,
      totalBasicSalary: primary.basicSalary,
      totalAllowances: primary.allowancesTotal,
      totalFuelAllowance: primary.fuelAllowance,
      totalOvertimePayment: primary.overtimePayment,
      totalBonuses: primary.bonuses,
      totalEmployerEOBI: primary.employerEOBI,
      totalEmployerSocialSecurity: primary.employerSocialSecurity,
      totalEmployerProvidentFund: 0,
      totalInsuranceCost: 0,
      totalEmployerContributions: primary.employerContributions,
      totalEmployerManpowerCost: primary.employerManpowerCost,
      totalEmployeeCount: primary.headcount,
      averageCostPerEmployee: avgCostPerEmp,
      reconciliation: {
        grossPayroll: primary.grossSalary,
        plusEmployerContributions: primary.employerContributions,
        plusFuelAllowance: primary.fuelAllowance,
        equalsTotalManpowerCost: primary.employerManpowerCost,
        netPayableReconciled: primary.netSalary,
      },
      byDepartmentCost: primary.byDepartment.map((d) => ({
        departmentId: d.departmentId,
        departmentName: d.departmentName,
        employeeCount: d.employeeCount,
        grossSalary: d.grossSalary,
        netSalary: d.netSalary,
        fuelAllowance: d.fuelAllowance,
        overtime: d.overtime,
        employerCost: d.employerCost,
        costSharePercentage: d.costSharePercentage,
      })),
      monthlyTrend: recentPeriods.map((m) => ({
        month:
          m.sourceStatus === 'DRAFT_CALCULATED'
            ? `${m.periodName} (Draft)`
            : m.periodName,
        gross: m.grossSalary,
        net: m.netSalary,
        employerCost: m.employerManpowerCost,
        headcount: m.headcount,
      })),
    },
    financialOverview: {
      grossPayroll: primary.grossSalary,
      netPayroll: primary.netSalary,
      employerManpowerCost: primary.employerManpowerCost,
      totalAllowances: primary.allowancesTotal,
      fuelAllowanceCost: primary.fuelAllowance,
      overtimeCost: primary.overtimePayment,
      employerContributions: primary.employerContributions,
      averageCostPerEmployee: avgCostPerEmp,
      costPerHead: avgCostPerEmp,
      payrollStatus: primary.sourceStatus,
      payrollPeriodLabel: periodLabel,
    },
  };
}
