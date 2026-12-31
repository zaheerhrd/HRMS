import {
  FISCAL_MONTH_SLOTS,
  type FiscalMonthKey,
  type FiscalMonthSlot,
  buildFiscalYearMonthMap,
} from './yearlyTaxReportHelper.ts';

export type LedgerDeductionMode = 'ACTUAL_AND_SCHEDULED' | 'ACTUAL_ONLY';
export type LedgerCellKind = 'NONE' | 'ACTUAL' | 'SCHEDULED' | 'MIXED' | 'DRAFT';

export interface LedgerEmployeeInput {
  id: string;
  employeeCode: string;
  fullName: string;
  department: string;
  departmentId?: string | null;
  designation: string;
  station: string;
  stationId?: string | null;
  companyName: string;
  status?: string | null;
}

export interface LedgerLoanInput {
  id: string;
  employeeId: string;
  loanNumber: string;
  instrumentName: string;
  disbursementDate?: string | null;
  disbursedAmount: number;
  approvedAmount: number;
  totalRecovered: number;
  outstandingBalance: number;
  installmentAmount: number;
  loanStatus?: string | null;
}

export interface LedgerScheduleInput {
  id: string;
  loanId: string;
  installmentNumber: number;
  dueMonth: string; // 'YYYY-MM'
  dueDate?: string | null;
  totalInstallmentAmount: number;
  paidAmount: number;
  status?: string | null;
}

export interface LedgerAdvanceInput {
  id: string;
  employeeId: string;
  advanceNumber: string;
  disbursementDate?: string | null;
  applicationDate?: string | null;
  disbursedAmount: number;
  approvedAmount: number;
  requestedAmount: number;
  recoveredAmount: number;
  balanceAmount: number;
  recoveryMonth: string; // 'YYYY-MM'
  status?: string | null;
}

export interface LedgerRecoveryInput {
  id: string;
  employeeId: string;
  loanId?: string | null;
  salaryAdvanceId?: string | null;
  recoveryType?: string | null;
  recoveryDate?: string | null; // 'YYYY-MM-DD'
  payrollPeriodId?: string | null;
  salaryMonth?: string | null; // Resolved from payrollPeriods if linked
  amount: number;
  status?: string | null;
}

export interface LedgerSuspensionInput {
  loanId: string;
  startMonth: string; // 'YYYY-MM'
  endMonth: string; // 'YYYY-MM'
}

export interface LedgerPayrollLoanResultInput {
  employeeId: string;
  salaryMonth: string; // 'YYYY-MM'
  loanDeduction: number;
  isDraft?: boolean;
}

export interface LedgerManualPayrollDeductionInput {
  id: string;
  employeeId: string;
  loanReference: string;
  deductionType: string; // 'LOAN' | 'SALARY_ADVANCE'
  installmentAmount: number;
  deductionMonth: string; // 'YYYY-MM'
  status?: string | null;
}

export interface MonthlyDeductionCell {
  amount: number;
  actualAmount: number;
  scheduledAmount: number;
  kind: LedgerCellKind;
}

export interface EmployeeLoanInstrumentRow {
  id: string;
  itemType: 'LOAN' | 'ADVANCE';
  referenceNumber: string;
  instrumentName: string;
  disbursementDate: string;
  sanctionedAmount: number;
  totalRecovered: number;
  outstandingBalance: number;
  monthlyInstallment: number;
  status: string;
  months: Record<FiscalMonthKey, MonthlyDeductionCell>;
  fyTotalDeduction: number;
  fyActualDeduction: number;
  fyScheduledDeduction: number;
}

export interface EmployeeLoanLedgerRow {
  serialNumber: number;
  employeeId: string;
  employeeCode: string;
  fullName: string;
  department: string;
  designation: string;
  station: string;
  companyName: string;
  loanCount: number;
  advanceCount: number;
  instrumentRefs: string[];
  totalSanctioned: number;
  totalRecoveredAllTime: number;
  currentOutstanding: number;
  months: Record<FiscalMonthKey, MonthlyDeductionCell>;
  fyTotalDeduction: number;
  fyActualDeduction: number;
  fyScheduledDeduction: number;
  instruments: EmployeeLoanInstrumentRow[];
}

export interface EmployeeLoanLedgerOutput {
  fiscalStartYear: number;
  fiscalEndYear: number;
  fiscalLabel: string;
  monthSlots: FiscalMonthSlot[];
  rows: EmployeeLoanLedgerRow[];
  grandTotals: {
    months: Record<FiscalMonthKey, MonthlyDeductionCell>;
    totalSanctioned: number;
    totalRecoveredAllTime: number;
    currentOutstanding: number;
    fyTotalDeduction: number;
    fyActualDeduction: number;
    fyScheduledDeduction: number;
  };
}

function round2(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

function createEmptyCell(): MonthlyDeductionCell {
  return { amount: 0, actualAmount: 0, scheduledAmount: 0, kind: 'NONE' };
}

function createEmptyMonthCells(): Record<FiscalMonthKey, MonthlyDeductionCell> {
  return {
    jul: createEmptyCell(),
    aug: createEmptyCell(),
    sep: createEmptyCell(),
    oct: createEmptyCell(),
    nov: createEmptyCell(),
    dec: createEmptyCell(),
    jan: createEmptyCell(),
    feb: createEmptyCell(),
    mar: createEmptyCell(),
    apr: createEmptyCell(),
    may: createEmptyCell(),
    jun: createEmptyCell(),
  };
}

function resolveCellKind(
  actualAmount: number,
  scheduledAmount: number,
  hasDraft: boolean
): LedgerCellKind {
  if (actualAmount <= 0 && scheduledAmount <= 0) return 'NONE';
  if (hasDraft && actualAmount <= 0 && scheduledAmount > 0) return 'DRAFT';
  if (actualAmount > 0 && scheduledAmount > 0) return 'MIXED';
  if (actualAmount > 0) return 'ACTUAL';
  return 'SCHEDULED';
}

function addToCell(
  cell: MonthlyDeductionCell,
  actualDelta: number,
  scheduledDelta: number,
  hasDraft: boolean = false
): void {
  cell.actualAmount = round2(cell.actualAmount + Math.max(0, actualDelta));
  cell.scheduledAmount = round2(cell.scheduledAmount + Math.max(0, scheduledDelta));
  cell.amount = round2(cell.actualAmount + cell.scheduledAmount);
  cell.kind = resolveCellKind(cell.actualAmount, cell.scheduledAmount, hasDraft);
}

function normalizeMonth(raw: string | null | undefined): string {
  const s = String(raw || '').trim();
  if (/^\d{4}-\d{2}/.test(s)) return s.slice(0, 7);
  return '';
}

function matchesStatusFilter(statusRaw: string | null | undefined, filter: string): boolean {
  if (!filter || filter === 'ALL') return true;
  const s = String(statusRaw || '').toUpperCase();
  if (filter === 'ACTIVE') {
    return ['ACTIVE', 'DISBURSED', 'PARTIALLY_RECOVERED', 'APPROVED', 'DISBURSEMENT_PENDING'].includes(s);
  }
  if (filter === 'SETTLED') {
    return ['SETTLED', 'CLOSED', 'RECOVERED'].includes(s);
  }
  if (filter === 'OVERDUE') {
    return s === 'DEFAULTED' || s === 'OVERDUE';
  }
  return true;
}

export function aggregateEmployeeLoanLedger(params: {
  employees: LedgerEmployeeInput[];
  loans: LedgerLoanInput[];
  schedules: LedgerScheduleInput[];
  advances: LedgerAdvanceInput[];
  recoveries: LedgerRecoveryInput[];
  suspensions?: LedgerSuspensionInput[];
  payrollResults?: LedgerPayrollLoanResultInput[];
  manualPayrollDeductions?: LedgerManualPayrollDeductionInput[];
  fiscalStartYear: number;
  instrumentType?: 'ALL' | 'LOAN' | 'ADVANCE' | string;
  statusFilter?: 'ALL' | 'ACTIVE' | 'SETTLED' | 'OVERDUE' | string;
  deductionMode?: LedgerDeductionMode;
  departmentFilter?: string;
  employeeIdFilter?: string;
  searchQuery?: string;
  includeDraft?: boolean;
  includeZeroEmployees?: boolean;
}): EmployeeLoanLedgerOutput {
  const {
    employees,
    loans,
    schedules,
    advances,
    recoveries,
    suspensions = [],
    payrollResults = [],
    manualPayrollDeductions = [],
    fiscalStartYear,
    instrumentType = 'ALL',
    statusFilter = 'ALL',
    deductionMode = 'ACTUAL_AND_SCHEDULED',
    departmentFilter = 'ALL',
    employeeIdFilter = '',
    searchQuery = '',
    includeDraft = false,
    includeZeroEmployees = false,
  } = params;

  const typeUpper = String(instrumentType || 'ALL').toUpperCase();
  const statusUpper = String(statusFilter || 'ALL').toUpperCase();
  const monthMap = buildFiscalYearMonthMap(fiscalStartYear);

  // Index schedules by loanId
  const schedulesByLoan = new Map<string, LedgerScheduleInput[]>();
  for (const s of schedules) {
    if (!schedulesByLoan.has(s.loanId)) schedulesByLoan.set(s.loanId, []);
    schedulesByLoan.get(s.loanId)!.push(s);
  }

  // Index suspensions by loanId
  const suspensionsByLoan = new Map<string, LedgerSuspensionInput[]>();
  for (const susp of suspensions) {
    if (!suspensionsByLoan.has(susp.loanId)) suspensionsByLoan.set(susp.loanId, []);
    suspensionsByLoan.get(susp.loanId)!.push(susp);
  }

  // Index posted recoveries by loanId / salaryAdvanceId / employeeId
  const postedRecoveries = recoveries.filter(
    (r) => String(r.status || 'POSTED').toUpperCase() !== 'REVERSED' && Number(r.amount || 0) > 0
  );
  const recoveriesByLoan = new Map<string, LedgerRecoveryInput[]>();
  const recoveriesByAdvance = new Map<string, LedgerRecoveryInput[]>();
  const unlinkedRecoveriesByEmp = new Map<string, LedgerRecoveryInput[]>();
  const payrollRecoveriesByEmpMonth = new Map<string, number>();

  for (const rec of postedRecoveries) {
    const ym = normalizeMonth(rec.salaryMonth) || normalizeMonth(rec.recoveryDate);
    if (rec.loanId) {
      if (!recoveriesByLoan.has(rec.loanId)) recoveriesByLoan.set(rec.loanId, []);
      recoveriesByLoan.get(rec.loanId)!.push(rec);
    } else if (rec.salaryAdvanceId) {
      if (!recoveriesByAdvance.has(rec.salaryAdvanceId)) recoveriesByAdvance.set(rec.salaryAdvanceId, []);
      recoveriesByAdvance.get(rec.salaryAdvanceId)!.push(rec);
    } else {
      if (!unlinkedRecoveriesByEmp.has(rec.employeeId)) unlinkedRecoveriesByEmp.set(rec.employeeId, []);
      unlinkedRecoveriesByEmp.get(rec.employeeId)!.push(rec);
    }

    if (ym && String(rec.recoveryType || '').toUpperCase() === 'PAYROLL_DEDUCTION') {
      const k = `${rec.employeeId}::${ym}`;
      payrollRecoveriesByEmpMonth.set(k, round2((payrollRecoveriesByEmpMonth.get(k) || 0) + Number(rec.amount || 0)));
    }
  }

  // Filter employees first on department / explicit employeeId / search
  const normDept = departmentFilter && departmentFilter !== 'ALL' ? departmentFilter.trim().toLowerCase() : '';
  const normEmpId = (employeeIdFilter || '').trim();
  const normQuery = (searchQuery || '').trim().toLowerCase();

  // Group loans & advances by employee
  const loansByEmp = new Map<string, LedgerLoanInput[]>();
  if (typeUpper !== 'ADVANCE') {
    for (const l of loans) {
      if (!matchesStatusFilter(l.loanStatus, statusUpper)) continue;
      if (!loansByEmp.has(l.employeeId)) loansByEmp.set(l.employeeId, []);
      loansByEmp.get(l.employeeId)!.push(l);
    }
  }

  const advancesByEmp = new Map<string, LedgerAdvanceInput[]>();
  if (typeUpper !== 'LOAN') {
    for (const a of advances) {
      if (!matchesStatusFilter(a.status, statusUpper)) continue;
      if (!advancesByEmp.has(a.employeeId)) advancesByEmp.set(a.employeeId, []);
      advancesByEmp.get(a.employeeId)!.push(a);
    }
  }

  // Track payroll results (finalized & optional draft) by empId::YYYY-MM
  const finalizedPayrollByEmpMonth = new Map<string, number>();
  const draftPayrollByEmpMonth = new Map<string, number>();
  for (const pr of payrollResults) {
    const ym = normalizeMonth(pr.salaryMonth);
    if (!ym || !monthMap.has(ym)) continue;
    const key = `${pr.employeeId}::${ym}`;
    const amt = round2(Number(pr.loanDeduction || 0));
    if (amt <= 0) continue;
    if (pr.isDraft) {
      draftPayrollByEmpMonth.set(key, round2((draftPayrollByEmpMonth.get(key) || 0) + amt));
    } else {
      finalizedPayrollByEmpMonth.set(key, round2((finalizedPayrollByEmpMonth.get(key) || 0) + amt));
    }
  }

  // Manual payroll loan deductions fallback (not mapped to employeeLoans/salaryAdvances refs)
  const knownLoanRefs = new Set(loans.map((l) => l.loanNumber));
  const knownAdvRefs = new Set(advances.map((a) => a.advanceNumber));
  const orphanManualByEmp = new Map<string, LedgerManualPayrollDeductionInput[]>();
  for (const m of manualPayrollDeductions) {
    if (knownLoanRefs.has(m.loanReference) || knownAdvRefs.has(m.loanReference)) continue;
    if (typeUpper === 'LOAN' && m.deductionType === 'SALARY_ADVANCE') continue;
    if (typeUpper === 'ADVANCE' && m.deductionType !== 'SALARY_ADVANCE') continue;
    if (!orphanManualByEmp.has(m.employeeId)) orphanManualByEmp.set(m.employeeId, []);
    orphanManualByEmp.get(m.employeeId)!.push(m);
  }

  const candidateEmployees = employees.filter((emp) => {
    if (normEmpId && emp.id !== normEmpId && emp.employeeCode !== normEmpId) {
      return false;
    }
    if (normDept) {
      const matchId = (emp.departmentId || '').toLowerCase() === normDept;
      const matchName = (emp.department || '').toLowerCase() === normDept;
      if (!matchId && !matchName) return false;
    }
    if (normQuery) {
      const empLoans = loansByEmp.get(emp.id) || [];
      const empAdvs = advancesByEmp.get(emp.id) || [];
      const refsMatch =
        empLoans.some((l) => (l.loanNumber || '').toLowerCase().includes(normQuery)) ||
        empAdvs.some((a) => (a.advanceNumber || '').toLowerCase().includes(normQuery));
      const textMatch =
        (emp.employeeCode || '').toLowerCase().includes(normQuery) ||
        (emp.fullName || '').toLowerCase().includes(normQuery) ||
        (emp.department || '').toLowerCase().includes(normQuery) ||
        (emp.designation || '').toLowerCase().includes(normQuery) ||
        (emp.station || '').toLowerCase().includes(normQuery);
      if (!textMatch && !refsMatch) return false;
    }
    return true;
  });

  const sortedEmployees = [...candidateEmployees].sort((a, b) =>
    (a.employeeCode || '').localeCompare(b.employeeCode || '', undefined, {
      numeric: true,
      sensitivity: 'base',
    })
  );

  const rows: EmployeeLoanLedgerRow[] = [];
  const grandMonths = createEmptyMonthCells();
  let grandSanctioned = 0;
  let grandRecoveredAllTime = 0;
  let grandOutstanding = 0;
  let grandFyTotal = 0;
  let grandFyActual = 0;
  let grandFyScheduled = 0;

  for (const emp of sortedEmployees) {
    const empLoans = loansByEmp.get(emp.id) || [];
    const empAdvs = advancesByEmp.get(emp.id) || [];
    const empOrphanManuals = orphanManualByEmp.get(emp.id) || [];
    const empUnlinkedRecs = unlinkedRecoveriesByEmp.get(emp.id) || [];

    const instruments: EmployeeLoanInstrumentRow[] = [];
    const empMonths = createEmptyMonthCells();
    const draftMonthFlags = new Set<FiscalMonthKey>();

    // 1. Build each Staff Loan instrument row
    for (const loan of empLoans) {
      const instMonths = createEmptyMonthCells();
      const recs = recoveriesByLoan.get(loan.id) || [];
      const schs = schedulesByLoan.get(loan.id) || [];
      const susps = suspensionsByLoan.get(loan.id) || [];

      const actualByYm = new Map<string, number>();
      for (const r of recs) {
        const ym = normalizeMonth(r.salaryMonth) || normalizeMonth(r.recoveryDate);
        if (!ym) continue;
        actualByYm.set(ym, round2((actualByYm.get(ym) || 0) + Number(r.amount || 0)));
        const slotKey = monthMap.get(ym);
        if (slotKey) {
          addToCell(instMonths[slotKey], Number(r.amount || 0), 0);
        }
      }

      if (deductionMode === 'ACTUAL_AND_SCHEDULED') {
        const loanStatusUpper = String(loan.loanStatus || 'ACTIVE').toUpperCase();
        const isSettledLoan =
          loanStatusUpper === 'SETTLED' ||
          loanStatusUpper === 'CLOSED' ||
          loanStatusUpper === 'CANCELLED' ||
          loanStatusUpper === 'REJECTED' ||
          Number(loan.outstandingBalance || 0) <= 0;

        if (!isSettledLoan) {
          let remainingToSchedule = Math.max(0, round2(Number(loan.outstandingBalance || 0)));
          for (const sch of schs) {
            if (remainingToSchedule <= 0.005) break;
            const schStatus = String(sch.status || 'SCHEDULED').toUpperCase();
            if (['PAID', 'WAIVED', 'REVERSED', 'CANCELLED'].includes(schStatus)) continue;
            const ym = normalizeMonth(sch.dueMonth) || normalizeMonth(sch.dueDate);
            if (!ym) continue;
            const slotKey = monthMap.get(ym);
            if (!slotKey) continue;

            // Skip suspended months
            const isSuspended = susps.some((sp) => ym >= sp.startMonth && ym <= sp.endMonth);
            if (isSuspended) continue;

            const actualThisMonth = actualByYm.get(ym) || 0;
            const alreadyPaidOnSch = Math.max(Number(sch.paidAmount || 0), actualThisMonth);
            const rawUnpaid = round2(Math.max(0, Number(sch.totalInstallmentAmount || 0) - alreadyPaidOnSch));
            const unpaidSch = round2(Math.min(remainingToSchedule, rawUnpaid));
            if (unpaidSch > 0) {
              remainingToSchedule = round2(Math.max(0, remainingToSchedule - unpaidSch));
              addToCell(instMonths[slotKey], 0, unpaidSch);
            }
          }
        }
      }

      let fyTotal = 0;
      let fyActual = 0;
      let fyScheduled = 0;
      for (const slot of FISCAL_MONTH_SLOTS) {
        const c = instMonths[slot.key];
        fyTotal = round2(fyTotal + c.amount);
        fyActual = round2(fyActual + c.actualAmount);
        fyScheduled = round2(fyScheduled + c.scheduledAmount);
        addToCell(empMonths[slot.key], c.actualAmount, c.scheduledAmount);
      }

      instruments.push({
        id: loan.id,
        itemType: 'LOAN',
        referenceNumber: loan.loanNumber,
        instrumentName: loan.instrumentName || 'Staff Loan',
        disbursementDate: loan.disbursementDate || '—',
        sanctionedAmount: round2(Number(loan.disbursedAmount || loan.approvedAmount || 0)),
        totalRecovered: round2(Number(loan.totalRecovered || 0)),
        outstandingBalance: round2(Number(loan.outstandingBalance || 0)),
        monthlyInstallment: round2(Number(loan.installmentAmount || 0)),
        status: String(loan.loanStatus || 'ACTIVE').toUpperCase(),
        months: instMonths,
        fyTotalDeduction: fyTotal,
        fyActualDeduction: fyActual,
        fyScheduledDeduction: fyScheduled,
      });
    }

    // 2. Build each Salary Advance instrument row
    for (const adv of empAdvs) {
      const instMonths = createEmptyMonthCells();
      const recs = recoveriesByAdvance.get(adv.id) || [];

      const actualByYm = new Map<string, number>();
      for (const r of recs) {
        const ym = normalizeMonth(r.salaryMonth) || normalizeMonth(r.recoveryDate);
        if (!ym) continue;
        actualByYm.set(ym, round2((actualByYm.get(ym) || 0) + Number(r.amount || 0)));
        const slotKey = monthMap.get(ym);
        if (slotKey) {
          addToCell(instMonths[slotKey], Number(r.amount || 0), 0);
        }
      }

      // If advance was marked RECOVERED directly without a loanRecoveries record, attribute recoveredAmount to recoveryMonth
      const advStatusUpper = String(adv.status || 'DISBURSED').toUpperCase();
      if (recs.length === 0 && Number(adv.recoveredAmount || 0) > 0) {
        const ym = normalizeMonth(adv.recoveryMonth);
        const slotKey = ym ? monthMap.get(ym) : undefined;
        if (slotKey) {
          addToCell(instMonths[slotKey], Number(adv.recoveredAmount || 0), 0);
          actualByYm.set(ym, round2((actualByYm.get(ym) || 0) + Number(adv.recoveredAmount || 0)));
        }
      }

      if (deductionMode === 'ACTUAL_AND_SCHEDULED') {
        const isPendingAdv = ['APPROVED', 'DISBURSED', 'PARTIALLY_RECOVERED'].includes(advStatusUpper);
        const remBal = round2(Number(adv.balanceAmount || 0));
        const ym = normalizeMonth(adv.recoveryMonth);
        const slotKey = ym ? monthMap.get(ym) : undefined;
        if (isPendingAdv && remBal > 0 && slotKey && (actualByYm.get(ym) || 0) === 0) {
          addToCell(instMonths[slotKey], 0, remBal);
        }
      }

      let fyTotal = 0;
      let fyActual = 0;
      let fyScheduled = 0;
      for (const slot of FISCAL_MONTH_SLOTS) {
        const c = instMonths[slot.key];
        fyTotal = round2(fyTotal + c.amount);
        fyActual = round2(fyActual + c.actualAmount);
        fyScheduled = round2(fyScheduled + c.scheduledAmount);
        addToCell(empMonths[slot.key], c.actualAmount, c.scheduledAmount);
      }

      instruments.push({
        id: adv.id,
        itemType: 'ADVANCE',
        referenceNumber: adv.advanceNumber,
        instrumentName: 'Salary Advance',
        disbursementDate: adv.disbursementDate || adv.applicationDate || '—',
        sanctionedAmount: round2(Number(adv.disbursedAmount || adv.approvedAmount || adv.requestedAmount || 0)),
        totalRecovered: round2(Number(adv.recoveredAmount || 0)),
        outstandingBalance: round2(Number(adv.balanceAmount || 0)),
        monthlyInstallment: round2(Number(adv.balanceAmount || adv.disbursedAmount || 0)),
        status: advStatusUpper,
        months: instMonths,
        fyTotalDeduction: fyTotal,
        fyActualDeduction: fyActual,
        fyScheduledDeduction: fyScheduled,
      });
    }

    // 3. Include unlinked direct recoveries + manual payroll loan deductions + unlinked payroll deductions
    if (typeUpper === 'ALL') {
      for (const r of empUnlinkedRecs) {
        const ym = normalizeMonth(r.salaryMonth) || normalizeMonth(r.recoveryDate);
        const slotKey = ym ? monthMap.get(ym) : undefined;
        if (slotKey) {
          addToCell(empMonths[slotKey], Number(r.amount || 0), 0);
        }
      }
    }

    for (const m of empOrphanManuals) {
      const ym = normalizeMonth(m.deductionMonth);
      const slotKey = ym ? monthMap.get(ym) : undefined;
      if (!slotKey) continue;
      const mStatus = String(m.status || 'PENDING').toUpperCase();
      if (mStatus === 'DEDUCTED' || mStatus === 'COMPLETED') {
        addToCell(empMonths[slotKey], Number(m.installmentAmount || 0), 0);
      } else if (mStatus === 'PENDING' && deductionMode === 'ACTUAL_AND_SCHEDULED') {
        addToCell(empMonths[slotKey], 0, Number(m.installmentAmount || 0));
      }
    }

    // Reconcile finalized & draft payroll loan deductions when instrumentType === 'ALL' (avoiding double count)
    if (typeUpper === 'ALL' && statusUpper !== 'OVERDUE') {
      for (const slot of FISCAL_MONTH_SLOTS) {
        const ym = `${fiscalStartYear + slot.yearOffset}-${String(slot.monthNum).padStart(2, '0')}`;
        const key = `${emp.id}::${ym}`;
        const finalizedPayrollAmt = finalizedPayrollByEmpMonth.get(key) || 0;
        const alreadyActualInPayroll = payrollRecoveriesByEmpMonth.get(key) || 0;
        const residualFinalized = round2(finalizedPayrollAmt - alreadyActualInPayroll);
        if (residualFinalized > 0.01 && empMonths[slot.key].actualAmount < finalizedPayrollAmt) {
          const addAmt = round2(finalizedPayrollAmt - empMonths[slot.key].actualAmount);
          if (addAmt > 0) {
            addToCell(empMonths[slot.key], addAmt, 0);
          }
        } else if (includeDraft && finalizedPayrollAmt <= 0 && empMonths[slot.key].actualAmount <= 0) {
          const draftAmt = draftPayrollByEmpMonth.get(key) || 0;
          if (draftAmt > 0 && empMonths[slot.key].scheduledAmount <= 0) {
            draftMonthFlags.add(slot.key);
            addToCell(empMonths[slot.key], 0, draftAmt, true);
          }
        }
      }
    }

    // Sum employee FY & all-time totals
    let fyTotalDeduction = 0;
    let fyActualDeduction = 0;
    let fyScheduledDeduction = 0;
    for (const slot of FISCAL_MONTH_SLOTS) {
      const cell = empMonths[slot.key];
      if (draftMonthFlags.has(slot.key)) {
        cell.kind = resolveCellKind(cell.actualAmount, cell.scheduledAmount, true);
      }
      fyTotalDeduction = round2(fyTotalDeduction + cell.amount);
      fyActualDeduction = round2(fyActualDeduction + cell.actualAmount);
      fyScheduledDeduction = round2(fyScheduledDeduction + cell.scheduledAmount);
    }

    const totalSanctioned = round2(instruments.reduce((s, i) => s + i.sanctionedAmount, 0));
    const totalRecoveredAllTime = round2(instruments.reduce((s, i) => s + i.totalRecovered, 0));
    const currentOutstanding = round2(instruments.reduce((s, i) => s + i.outstandingBalance, 0));

    const hasAnyActivity =
      instruments.length > 0 ||
      fyTotalDeduction > 0 ||
      empOrphanManuals.length > 0 ||
      empUnlinkedRecs.length > 0;

    if (!hasAnyActivity && !includeZeroEmployees && !normEmpId) {
      continue;
    }

    rows.push({
      serialNumber: rows.length + 1,
      employeeId: emp.id,
      employeeCode: emp.employeeCode,
      fullName: emp.fullName,
      department: emp.department || 'General',
      designation: emp.designation || 'Staff',
      station: emp.station || '—',
      companyName: emp.companyName,
      loanCount: instruments.filter((i) => i.itemType === 'LOAN').length,
      advanceCount: instruments.filter((i) => i.itemType === 'ADVANCE').length,
      instrumentRefs: instruments.map((i) => i.referenceNumber),
      totalSanctioned,
      totalRecoveredAllTime,
      currentOutstanding,
      months: empMonths,
      fyTotalDeduction,
      fyActualDeduction,
      fyScheduledDeduction,
      instruments,
    });

    for (const slot of FISCAL_MONTH_SLOTS) {
      addToCell(
        grandMonths[slot.key],
        empMonths[slot.key].actualAmount,
        empMonths[slot.key].scheduledAmount
      );
    }
    grandSanctioned = round2(grandSanctioned + totalSanctioned);
    grandRecoveredAllTime = round2(grandRecoveredAllTime + totalRecoveredAllTime);
    grandOutstanding = round2(grandOutstanding + currentOutstanding);
    grandFyTotal = round2(grandFyTotal + fyTotalDeduction);
    grandFyActual = round2(grandFyActual + fyActualDeduction);
    grandFyScheduled = round2(grandFyScheduled + fyScheduledDeduction);
  }

  return {
    fiscalStartYear,
    fiscalEndYear: fiscalStartYear + 1,
    fiscalLabel: `FY ${fiscalStartYear}-${fiscalStartYear + 1}`,
    monthSlots: FISCAL_MONTH_SLOTS,
    rows,
    grandTotals: {
      months: grandMonths,
      totalSanctioned: grandSanctioned,
      totalRecoveredAllTime: grandRecoveredAllTime,
      currentOutstanding: grandOutstanding,
      fyTotalDeduction: grandFyTotal,
      fyActualDeduction: grandFyActual,
      fyScheduledDeduction: grandFyScheduled,
    },
  };
}
