import { randomUUID } from 'crypto';
import { and, asc, desc, eq, gt, gte, inArray, isNull, lte, ne, notInArray, or, sql } from 'drizzle-orm';
import * as XLSX from '../utils/excelAdapter.ts';
import { db } from '../db/index.ts';
import {
  companies,
  costCentres,
  dailyAttendance,
  departments,
  designations,
  draftPayrollBatches,
  draftPayrollComponentResults,
  draftPayrollEmployeeResults,
  employeeCategories,
  employeeCompensation,
  employeeLoans,
  employeeSalaryComponents,
  employees,
  employmentTypes,
  eobiEmployeeMonthlyContributions,
  eobiEmployerMonthlyContributions,
  eobiRules,
  fiscalYears,
  fuelAllowanceSettings,
  fuelAllocations,
  fuelCalculations,
  fuelRates,
  loanAdjustmentRequests,
  loanRepaymentSchedules,
  locations,
  payrollAdjustments,
  payrollComponentResults,
  payrollEmployeeResults,
  payrollPeriodExclusions,
  payrollPeriods,
  payrollTaxRules,
  pessiEmployerMonthlyContributions,
  pessiRules,
  salaryComponents,
  salaryRevisions,
  salaryStructures,
  sections,
  users,
} from '../db/schema.ts';
import { calculateEmployeePayroll } from './payrollEngine.ts';
import { type EmployeeFuelResult, upsertEmployeeFuelCalculation } from './fuelAllowanceEngine.ts';
import { applyPayrollLoanRecoveries } from './payrollLoanRecoveryService.ts';
import {
  checkPeriodAndBatchEditable,
  filterExcludedEmployees,
  recomputeDraftBatchTotals,
  validateExclusionPayload,
} from './draftPayrollExclusionHelper.ts';
import {
  buildPayrollComponentColumns,
  getBonusArrearsExcludingItemizedAdjustments,
  getGrossEarningsDisplayAmount,
  getOvertimeAmountIncludingItemizedAdjustments,
} from '../utils/payrollComponentColumns.ts';
import {
  buildCalculationScopeLabel,
  type DraftPrecheckScopeOptions,
  filterEmployeesByCalculationScope,
  isFullCompanyScope,
  type PayrollCalculationScope,
  sanitizeCalculationScope,
} from '../utils/payrollCalculationScope.ts';

/**
 * 1. Precheck validation before running draft payroll
 */
export async function getDraftPayrollPrecheck(payrollPeriodId: string) {
  const [period] = await db
    .select()
    .from(payrollPeriods)
    .where(eq(payrollPeriods.id, payrollPeriodId));

  if (!period) throw new Error('Payroll period not found');

  // Fiscal Year
  const [fiscalYear] = period.fiscalYearId
    ? await db
        .select()
        .from(fiscalYears)
        .where(eq(fiscalYears.id, period.fiscalYearId))
    : [null];

  // Active employees eligible for this payroll period (joined on or before period endDate)
  const allEligibleEmps = await db
    .select({
      id: employees.id,
      employeeId: employees.employeeId,
      fullName: employees.fullName,
      departmentId: employees.departmentId,
      employeeCategoryId: employees.employeeCategoryId,
      employmentTypeId: employees.employmentTypeId,
      costCentreId: employees.costCentreId,
      sectionId: employees.sectionId,
      salaryStructureId: employeeCompensation.salaryStructureId,
    })
    .from(employees)
    .leftJoin(
      employeeCompensation,
      and(
        eq(employeeCompensation.employeeId, employees.id),
        eq(employeeCompensation.isCurrent, true)
      )
    )
    .where(
      and(
        eq(employees.companyId, period.companyId),
        or(
          and(eq(employees.status, 'ACTIVE'), isNull(employees.lastWorkingDate)),
          gte(employees.lastWorkingDate, period.startDate)
        ),
        lte(employees.joiningDate, period.endDate)
      )
    )
    .orderBy(employees.employeeId);

  // Exclude employees currently placed on Hold / Excluded from Payroll for this period
  const activeExclusions = await getActiveExclusionsForPeriod(payrollPeriodId);
  const { included: activeEmps, excludedIds } = filterExcludedEmployees(
    allEligibleEmps,
    activeExclusions
  );

  // Fetch company organization & grouping dimensions for selective payroll calculation
  const [deptRows, categoryRows, empTypeRows, costCentreRows, sectionRows, existingActiveDraft] =
    await Promise.all([
      db
        .select({ id: departments.id, name: departments.departmentName, code: departments.departmentCode })
        .from(departments)
        .orderBy(departments.departmentName),
      db
        .select({ id: employeeCategories.id, name: employeeCategories.categoryName, code: employeeCategories.categoryCode })
        .from(employeeCategories)
        .where(or(eq(employeeCategories.companyId, period.companyId), isNull(employeeCategories.companyId)))
        .orderBy(employeeCategories.categoryName),
      db
        .select({ id: employmentTypes.id, name: employmentTypes.typeName, code: employmentTypes.typeCode })
        .from(employmentTypes)
        .where(or(eq(employmentTypes.companyId, period.companyId), isNull(employmentTypes.companyId)))
        .orderBy(employmentTypes.typeName),
      db
        .select({ id: costCentres.id, name: costCentres.costCentreName, code: costCentres.costCentreCode })
        .from(costCentres)
        .where(or(eq(costCentres.companyId, period.companyId), isNull(costCentres.companyId)))
        .orderBy(costCentres.costCentreName),
      db
        .select({ id: sections.id, name: sections.sectionName, code: sections.sectionCode, departmentId: sections.departmentId })
        .from(sections)
        .where(or(eq(sections.companyId, period.companyId), isNull(sections.companyId)))
        .orderBy(sections.sectionName),
      db
        .select({ id: draftPayrollBatches.id, batchNumber: draftPayrollBatches.batchNumber, totalEmployees: draftPayrollBatches.totalEmployees })
        .from(draftPayrollBatches)
        .where(
          and(
            eq(draftPayrollBatches.payrollPeriodId, payrollPeriodId),
            ne(draftPayrollBatches.status, 'POSTED'),
            ne(draftPayrollBatches.status, 'DRAFT_DISCARDED')
          )
        )
        .orderBy(desc(draftPayrollBatches.createdAt))
        .limit(1),
    ]);

  const deptCount = new Map<string, number>();
  const catCount = new Map<string, number>();
  const typeCount = new Map<string, number>();
  const ccCount = new Map<string, number>();
  const secCount = new Map<string, number>();
  for (const emp of activeEmps) {
    if (emp.departmentId) deptCount.set(emp.departmentId, (deptCount.get(emp.departmentId) || 0) + 1);
    if (emp.employeeCategoryId) catCount.set(emp.employeeCategoryId, (catCount.get(emp.employeeCategoryId) || 0) + 1);
    if (emp.employmentTypeId) typeCount.set(emp.employmentTypeId, (typeCount.get(emp.employmentTypeId) || 0) + 1);
    if (emp.costCentreId) ccCount.set(emp.costCentreId, (ccCount.get(emp.costCentreId) || 0) + 1);
    if (emp.sectionId) secCount.set(emp.sectionId, (secCount.get(emp.sectionId) || 0) + 1);
  }

  const deptNameById = new Map(deptRows.map((d) => [d.id, d.name]));
  const catNameById = new Map(categoryRows.map((c) => [c.id, c.name]));
  const typeNameById = new Map(empTypeRows.map((t) => [t.id, t.name]));
  const ccNameById = new Map(costCentreRows.map((c) => [c.id, c.name]));
  const secNameById = new Map(sectionRows.map((s) => [s.id, s.name]));

  const scopeOptions: DraftPrecheckScopeOptions = {
    departments: deptRows
      .filter((d) => (deptCount.get(d.id) || 0) > 0)
      .map((d) => ({ ...d, count: deptCount.get(d.id) || 0 })),
    employeeCategories: categoryRows
      .filter((c) => (catCount.get(c.id) || 0) > 0)
      .map((c) => ({ ...c, count: catCount.get(c.id) || 0 })),
    employmentTypes: empTypeRows
      .filter((t) => (typeCount.get(t.id) || 0) > 0)
      .map((t) => ({ ...t, count: typeCount.get(t.id) || 0 })),
    costCentres: costCentreRows
      .filter((c) => (ccCount.get(c.id) || 0) > 0)
      .map((c) => ({ ...c, count: ccCount.get(c.id) || 0 })),
    sections: sectionRows
      .filter((s) => (secCount.get(s.id) || 0) > 0)
      .map((s) => ({ ...s, count: secCount.get(s.id) || 0 })),
    employees: activeEmps.map((e) => ({
      id: e.id,
      employeeCode: e.employeeId,
      fullName: e.fullName,
      departmentId: e.departmentId,
      departmentName: e.departmentId ? deptNameById.get(e.departmentId) || null : null,
      employeeCategoryId: e.employeeCategoryId,
      employeeCategoryName: e.employeeCategoryId ? catNameById.get(e.employeeCategoryId) || null : null,
      employmentTypeId: e.employmentTypeId,
      employmentTypeName: e.employmentTypeId ? typeNameById.get(e.employmentTypeId) || null : null,
      costCentreId: e.costCentreId,
      costCentreName: e.costCentreId ? ccNameById.get(e.costCentreId) || null : null,
      sectionId: e.sectionId,
      sectionName: e.sectionId ? secNameById.get(e.sectionId) || null : null,
    })),
  };

  const employeeCount = activeEmps.length;
  const criticalBlockers: string[] = [];
  const warnings: string[] = [];

  if (activeExclusions.length > 0) {
    warnings.push(
      `${activeExclusions.length} active employee(s) are on Hold / Excluded from Payroll for this period (Attendance, Leave & HR records remain Active).`
    );
  }

  // Check period status (Payroll lifecycle: CLOSED or UPCOMING cannot calculate payroll; only OPEN payroll month is active)
  if (period.status === 'FINALIZED' || period.status === 'PAID' || period.status === 'CLOSED' || period.operationalStatus === 'CLOSED') {
    criticalBlockers.push(
      `Period is in protected status '${period.status}'. Draft calculation is locked. Reopen period first.`
    );
  }
  if (period.operationalStatus === 'UPCOMING') {
    criticalBlockers.push(
      `Period "${period.periodName}" is in UPCOMING payroll status. Only the current active OPEN payroll month can be processed for salary calculation; close the current payroll month first to advance.`
    );
  }
  if (period.isLocked) {
    criticalBlockers.push('Payroll period is locked. Cannot calculate salary.');
  }
  if (employeeCount === 0) {
    criticalBlockers.push(
      activeExclusions.length > 0
        ? `All ${activeExclusions.length} eligible active employee(s) are currently Held / Excluded from Payroll for this period.`
        : `No active employees with joining date on or before ${period.endDate} found for this company.`
    );
  }

  // Salary structures check
  let structuresConfiguredCount = 0;
  let structuresMissingCount = 0;
  for (const emp of activeEmps) {
    if (emp.salaryStructureId) {
      structuresConfiguredCount++;
    } else {
      structuresMissingCount++;
    }
  }
  if (structuresMissingCount > 0) {
    warnings.push(
      `${structuresMissingCount} employee(s) do not have a salary structure assigned. Fallback gross salary will be used.`
    );
  }

  // Attendance check (filtered to eligible active non-excluded employees joined on or before period endDate)
  const excludedIdsArray = Array.from(excludedIds);
  const [attRecord] = await db
    .select({ count: sql<number>`count(distinct ${dailyAttendance.employeeId})` })
    .from(dailyAttendance)
    .innerJoin(employees, eq(dailyAttendance.employeeId, employees.id))
    .where(
      and(
        eq(employees.companyId, period.companyId),
        or(
          and(eq(employees.status, 'ACTIVE'), isNull(employees.lastWorkingDate)),
          gte(employees.lastWorkingDate, period.startDate)
        ),
        lte(employees.joiningDate, period.endDate),
        excludedIdsArray.length > 0 ? notInArray(employees.id, excludedIdsArray) : sql`TRUE`,
        sql`${dailyAttendance.attendanceDate} >= ${period.startDate}`,
        sql`${dailyAttendance.attendanceDate} <= ${period.endDate}`
      )
    );
  const attendanceReadyCount = Number(attRecord?.count || 0);
  const attendanceMissingCount = Math.max(0, employeeCount - attendanceReadyCount);
  if (attendanceMissingCount > 0) {
    warnings.push(
      `${attendanceMissingCount} employee(s) have unfinalized or missing daily attendance in this period.`
    );
  }

  // Fuel configuration check
  const [fuelSettingsRow] = await db
    .select()
    .from(fuelAllowanceSettings)
    .where(eq(fuelAllowanceSettings.companyId, period.companyId))
    .limit(1);
  const allowedRateStatuses = fuelSettingsRow?.requireApprovalForRate
    ? ['APPROVED']
    : ['APPROVED', 'ACTIVE'];

  const [activeRate] = await db
    .select()
    .from(fuelRates)
    .where(
      and(
        eq(fuelRates.companyId, period.companyId),
        or(eq(fuelRates.payrollPeriodId, period.id), eq(fuelRates.salaryMonth, period.salaryMonth)),
        inArray(fuelRates.status, allowedRateStatuses)
      )
    )
    .limit(1);

  const fuelAllocationsList = await db
    .select({ count: sql<number>`count(*)` })
    .from(fuelAllocations)
    .innerJoin(employees, eq(fuelAllocations.employeeId, employees.id))
    .where(
      and(
        eq(fuelAllocations.companyId, period.companyId),
        eq(fuelAllocations.status, 'ACTIVE'),
        or(
          and(eq(employees.status, 'ACTIVE'), isNull(employees.lastWorkingDate)),
          gte(employees.lastWorkingDate, period.startDate)
        ),
        lte(employees.joiningDate, period.endDate),
        lte(fuelAllocations.effectiveFrom, period.endDate),
        or(isNull(fuelAllocations.effectiveTo), gte(fuelAllocations.effectiveTo, period.startDate))
      )
    );
  const fuelAllocatedCount = Number(fuelAllocationsList[0]?.count || 0);

  if (fuelAllocatedCount > 0 && !activeRate) {
    warnings.push(
      `Fuel rate for month ${period.salaryMonth} is not approved or configured. Default rate will apply for ${fuelAllocatedCount} employee(s).`
    );
  }

  // Loans check
  const [loanCountRes] = await db
    .select({ count: sql<number>`count(*)` })
    .from(loanRepaymentSchedules)
    .where(
      and(
        eq(loanRepaymentSchedules.companyId, period.companyId),
        or(
          eq(loanRepaymentSchedules.dueMonth, period.salaryMonth),
          and(
            gte(loanRepaymentSchedules.dueDate, period.startDate),
            lte(loanRepaymentSchedules.dueDate, period.endDate)
          )
        ),
        inArray(loanRepaymentSchedules.status, ['SCHEDULED', 'DUE'])
      )
    );
  const activeLoansCount = Number(loanCountRes?.count || 0);

  const [suspCountRes] = await db
    .select({ count: sql<number>`count(*)` })
    .from(loanAdjustmentRequests)
    .where(
      and(
        eq(loanAdjustmentRequests.companyId, period.companyId),
        eq(loanAdjustmentRequests.requestType, 'TEMPORARY_SUSPENSION'),
        eq(loanAdjustmentRequests.status, 'APPROVED'),
        sql`${loanAdjustmentRequests.suspensionStartMonth} <= ${period.salaryMonth}`,
        sql`${loanAdjustmentRequests.suspensionEndMonth} >= ${period.salaryMonth}`
      )
    );
  const activeSuspensionsCount = Number(suspCountRes?.count || 0);

  // Statutory check
  const [taxRules] = await db
    .select({ count: sql<number>`count(*)` })
    .from(payrollTaxRules)
    .where(eq(payrollTaxRules.isActive, true));
  const taxRulesConfigured = Number(taxRules?.count || 0) > 0;

  const [eobiRule] = await db
    .select()
    .from(eobiRules)
    .where(eq(eobiRules.isActive, true));
  const eobiConfigured = !!eobiRule;

  const [pessiRule] = await db
    .select()
    .from(pessiRules)
    .where(eq(pessiRules.isActive, true));
  const pessiConfigured = !!pessiRule;

  return {
    period: {
      id: period.id,
      periodName: period.periodName,
      salaryMonth: period.salaryMonth,
      startDate: period.startDate,
      endDate: period.endDate,
      status: period.status,
      attendanceStatus: period.attendanceStatus || 'OPEN',
      isLocked: period.isLocked,
    },
    fiscalYear: fiscalYear
      ? {
          id: fiscalYear.id,
          fiscalYearCode: fiscalYear.fiscalYearCode,
          fiscalYearName: fiscalYear.fiscalYearName,
          status: fiscalYear.status,
        }
      : null,
    employeeCount,
    heldEmployeesCount: activeExclusions.length,
    heldEmployees: activeExclusions,
    attendanceReadyCount,
    attendanceMissingCount,
    structuresConfiguredCount,
    structuresMissingCount,
    fuelAllocatedCount,
    fuelRateConfigured: !!activeRate,
    activeFuelRate: activeRate ? String(activeRate.ratePerLitre) : null,
    activeLoansCount,
    activeSuspensionsCount,
    taxRulesConfigured,
    eobiConfigured,
    pessiConfigured,
    criticalBlockers,
    warnings,
    canProceedWithCalculation: criticalBlockers.length === 0,
    hasActiveDraft: existingActiveDraft.length > 0,
    activeDraftBatchNumber: existingActiveDraft[0]?.batchNumber || null,
    activeDraftEmployeeCount: existingActiveDraft[0]?.totalEmployees || 0,
    scopeOptions,
  };
}

function buildErrorEmployeeRow(emp: typeof employees.$inferSelect, batchId: string, payrollPeriodId: string, period: typeof payrollPeriods.$inferSelect, errMsg: string) {
  const days =
    period.startDate && period.endDate
      ? Math.max(
          28,
          Math.min(
            31,
            Math.round(
              (new Date(period.endDate).getTime() - new Date(period.startDate).getTime()) / (1000 * 3600 * 24)
            ) + 1
          )
        )
      : 30;
  return {
    id: randomUUID(),
    draftBatchId: batchId,
    payrollPeriodId,
    employeeId: emp.id,
    companyId: period.companyId,
    departmentId: emp.departmentId,
    designationId: emp.designationId,
    totalDays: days,
    workingDays: days,
    workedDays: '0.0',
    paidLeaves: '0.0',
    lwpDays: '0.0',
    absentDays: '0.0',
    basicSalary: '0.00',
    allowancesTotal: '0.00',
    grossSalary: '0.00',
    fuelAllowance: '0.00',
    overtimeNormalHours: '0.00',
    overtimeRestHours: '0.00',
    overtimeHolidayHours: '0.00',
    overtimeAmount: '0.00',
    bonusAmount: '0.00',
    incentiveAmount: '0.00',
    commissionAmount: '0.00',
    arrearsAmount: '0.00',
    otherEarnings: '0.00',
    totalEarnings: '0.00',
    attendanceDeduction: '0.00',
    lwpDeduction: '0.00',
    loanDeduction: '0.00',
    taxDeduction: '0.00',
    eobiDeduction: '0.00',
    pessiDeduction: '0.00',
    otherDeductions: '0.00',
    totalDeductions: '0.00',
    netSalary: '0.00',
    cashSalaryAllocation: '0.00',
    cashSalaryPayable: '0.00',
    bankTransferPayable: '0.00',
    taxableIncomeBeforeExemption: '0.00',
    approvedTaxExemptAmount: '0.00',
    finalTaxableIncome: '0.00',
    eobiEmployerAmount: '0.00',
    pessiEmployerAmount: '0.00',
    totalEmployerCost: '0.00',
    isNegativeSalary: false,
    exceptionFlags: `CALCULATION_FAILURE: ${errMsg}`,
    warningFlags: 'ERROR',
    calculationStatus: 'ERROR',
  };
}

/**
 * 2. Calculate Draft Payroll and store in draft tables
 */
export async function calculateDraftPayrollBatch(options: {
  payrollPeriodId: string;
  userId?: string;
  notes?: string;
  scope?: PayrollCalculationScope;
}) {
  const { payrollPeriodId, userId, notes } = options;
  const scope = sanitizeCalculationScope(options.scope);
  const fullScope = isFullCompanyScope(scope);

  const [period] = await db
    .select()
    .from(payrollPeriods)
    .where(eq(payrollPeriods.id, payrollPeriodId));

  if (!period) throw new Error('Payroll period not found');
  if (period.status === 'FINALIZED' || period.status === 'PAID' || period.status === 'CLOSED' || period.operationalStatus === 'CLOSED') {
    throw new Error(`Cannot calculate draft: Period is in locked status '${period.status}'`);
  }
  if (period.operationalStatus === 'UPCOMING') {
    throw new Error(`Cannot calculate draft: Period "${period.periodName}" is UPCOMING. Close the current active OPEN payroll month first before calculating payroll for this month.`);
  }
  if (period.isLocked) {
    throw new Error('Payroll period is locked.');
  }

  // Fetch target active employees joined on or before the end of this payroll period
  const allTargetEmployees = await db
    .select()
    .from(employees)
    .where(
      and(
        eq(employees.companyId, period.companyId),
        or(
          and(eq(employees.status, 'ACTIVE'), isNull(employees.lastWorkingDate)),
          gte(employees.lastWorkingDate, period.startDate)
        ),
        lte(employees.joiningDate, period.endDate)
      )
    )
    .orderBy(employees.employeeId);

  // Exclude employees held for this period (Long Absence / Unpaid Leave)
  const activeExclusions = await db
    .select({ employeeId: payrollPeriodExclusions.employeeId, status: payrollPeriodExclusions.status })
    .from(payrollPeriodExclusions)
    .where(
      and(
        eq(payrollPeriodExclusions.payrollPeriodId, payrollPeriodId),
        eq(payrollPeriodExclusions.status, 'ACTIVE')
      )
    );

  const { included: eligibleEmployees, excludedIds } = filterExcludedEmployees(
    allTargetEmployees,
    activeExclusions
  );

  if (eligibleEmployees.length === 0) {
    throw new Error(
      excludedIds.size > 0
        ? `All eligible employees (${excludedIds.size}) are currently Held / Excluded from Payroll for this period.`
        : `No active employees with joining date on or before ${period.endDate} found to calculate payroll for.`
    );
  }

  const targetEmployees = fullScope
    ? eligibleEmployees
    : filterEmployeesByCalculationScope(eligibleEmployees, scope);

  if (targetEmployees.length === 0) {
    throw new Error(
      'No eligible active employees matched the selected Group, Department, Employee, or Combination criteria for this period.'
    );
  }

  const scopeSummaryLabel = fullScope
    ? `All Eligible Employees (${targetEmployees.length})`
    : buildCalculationScopeLabel(scope, null, targetEmployees.length);

  // Check whether an unposted draft batch already exists for this period
  const [existingActiveBatch] = await db
    .select()
    .from(draftPayrollBatches)
    .where(
      and(
        eq(draftPayrollBatches.payrollPeriodId, payrollPeriodId),
        ne(draftPayrollBatches.status, 'POSTED'),
        ne(draftPayrollBatches.status, 'DRAFT_DISCARDED')
      )
    )
    .orderBy(desc(draftPayrollBatches.createdAt))
    .limit(1);

  const shouldMergeIntoExistingBatch = Boolean(!fullScope && existingActiveBatch);

  // Company code for unique, readable batch numbers across multi-company periods
  const [companyRow] = await db
    .select({ companyCode: companies.companyCode })
    .from(companies)
    .where(eq(companies.id, period.companyId))
    .limit(1);
  const safeCompanyCode = String(companyRow?.companyCode || period.companyId.slice(0, 6))
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 12);
  const baseBatchNumber = `DPB-${period.salaryMonth}-${safeCompanyCode}`.slice(0, 44);
  const fuelCalcsToSync: EmployeeFuelResult[] = [];

  // Execute draft calculation inside a database transaction for idempotency
  const updatedBatch = await db.transaction(async (tx) => {
    let batch: typeof draftPayrollBatches.$inferSelect;

    if (shouldMergeIntoExistingBatch && existingActiveBatch) {
      batch = existingActiveBatch;
      const scopedIds = targetEmployees.map((e) => e.id);
      if (scopedIds.length > 0) {
        await tx
          .delete(draftPayrollComponentResults)
          .where(
            and(
              eq(draftPayrollComponentResults.draftBatchId, existingActiveBatch.id),
              inArray(draftPayrollComponentResults.employeeId, scopedIds)
            )
          );
        await tx
          .delete(draftPayrollEmployeeResults)
          .where(
            and(
              eq(draftPayrollEmployeeResults.payrollPeriodId, payrollPeriodId),
              inArray(draftPayrollEmployeeResults.employeeId, scopedIds)
            )
          );
      }
    } else {
      // 1. Purge any existing unposted draft batches and results for this period
      const existingBatches = await tx
        .select({ id: draftPayrollBatches.id })
        .from(draftPayrollBatches)
        .where(
          and(
            eq(draftPayrollBatches.payrollPeriodId, payrollPeriodId),
            ne(draftPayrollBatches.status, 'POSTED')
          )
        );

      const existingBatchIds = existingBatches.map((b) => b.id);
      if (existingBatchIds.length > 0) {
        await tx
          .delete(draftPayrollComponentResults)
          .where(inArray(draftPayrollComponentResults.draftBatchId, existingBatchIds));
        await tx
          .delete(draftPayrollEmployeeResults)
          .where(inArray(draftPayrollEmployeeResults.draftBatchId, existingBatchIds));
        await tx
          .delete(draftPayrollBatches)
          .where(inArray(draftPayrollBatches.id, existingBatchIds));
      }

      // Also purge any orphan draft employee/component results for this period
      const orphanEmployeeResults = await tx
        .select({ id: draftPayrollEmployeeResults.id })
        .from(draftPayrollEmployeeResults)
        .where(eq(draftPayrollEmployeeResults.payrollPeriodId, payrollPeriodId));

      if (orphanEmployeeResults.length > 0) {
        const orphanIds = orphanEmployeeResults.map((r) => r.id);
        await tx
          .delete(draftPayrollComponentResults)
          .where(inArray(draftPayrollComponentResults.draftEmployeeResultId, orphanIds));
        await tx
          .delete(draftPayrollEmployeeResults)
          .where(eq(draftPayrollEmployeeResults.payrollPeriodId, payrollPeriodId));
      }

      // 2. Ensure batchNumber is globally unique even across multiple companies or posted batches
      const existingNumsRes = await tx
        .select({ batchNumber: draftPayrollBatches.batchNumber })
        .from(draftPayrollBatches)
        .where(sql`${draftPayrollBatches.batchNumber} LIKE ${`${baseBatchNumber}%`}`);
      const usedNumbers = new Set(existingNumsRes.map((r) => r.batchNumber));
      let batchNumber = baseBatchNumber;
      let version = 1;
      while (usedNumbers.has(batchNumber)) {
        version += 1;
        batchNumber = `${baseBatchNumber}-V${version}`.slice(0, 50);
      }

      // 3. Snapshot input state for stale detection later
      const inputSnapshotHash = JSON.stringify({
        calcTime: new Date().toISOString(),
        employeeCount: targetEmployees.length,
        eligibleCount: eligibleEmployees.length,
        periodMonth: period.salaryMonth,
        scopeMode: scope.mode || 'ALL',
        scopeLabel: scopeSummaryLabel,
        isPartialBatch: targetEmployees.length < eligibleEmployees.length,
      });

      // 4. Create Draft Batch in DRAFT_CALCULATING status
      const [insertedBatch] = await tx
        .insert(draftPayrollBatches)
        .values({
          id: randomUUID(),
          companyId: period.companyId,
          payrollPeriodId,
          fiscalYearId: period.fiscalYearId,
          batchNumber,
          calculationVersion: version,
          status: 'DRAFT_CALCULATING',
          isCurrent: true,
          isStale: false,
          inputSnapshotHash,
          verificationNotes: notes || (!fullScope ? `Targeted Draft: ${scopeSummaryLabel}` : null),
          createdBy: userId || null,
        })
        .returning();
      batch = insertedBatch;
    }

    let totalGross = 0;
    let totalAllowances = 0;
    let totalDeductions = 0;
    let totalIncomeTax = 0;
    let totalFuel = 0;
    let totalLoans = 0;
    let totalEobiEmp = 0;
    let totalEobiEmpr = 0;
    let totalPessiEmpr = 0;
    let totalNet = 0;
    let totalCash = 0;
    let totalBank = 0;
    let exceptionsCount = 0;
    const exceptionsSummary: Record<string, string[]> = {};

    // 4. Calculate each employee using existing payroll calculation engine
    for (const emp of targetEmployees) {
      try {
        const breakdown = await calculateEmployeePayroll(emp.id, payrollPeriodId);

        // Extract fuel allowance from breakdown (supports Fuel Management module and compensation Fuel component)
        const fuelAmount = Number(breakdown.fuelAllowance || 0);
        if (breakdown.fuelCalculation) {
          fuelCalcsToSync.push(breakdown.fuelCalculation);
        }

        // Check for calculation flags & warnings
        const warningsList: string[] = [];
        if (breakdown.netSalary < 0 || breakdown.isNegativeSalary) {
          warningsList.push('NEGATIVE_NET_SALARY');
        } else if (breakdown.netSalary === 0) {
          warningsList.push('ZERO_NET_PAY');
        }
        if (breakdown.basicSalary <= 0) {
          warningsList.push('MISSING_BASIC_SALARY');
        }
        if (breakdown.lwpDays > 5) {
          warningsList.push('HIGH_LWP_DAYS');
        }
        if (breakdown.exceptionFlags.includes('NO_ATTENDANCE_LOGS_FOUND')) {
          warningsList.push('NO_ATTENDANCE_LOGS_FOUND');
        }

        const hasExceptions = breakdown.exceptionFlags.length > 0 || warningsList.length > 0;
        if (hasExceptions) {
          exceptionsCount++;
          exceptionsSummary[emp.employeeId] = [
            ...breakdown.exceptionFlags,
            ...warningsList,
          ];
        }

        // Save to draft_payroll_employee_results
        const [draftEmpResult] = await tx
          .insert(draftPayrollEmployeeResults)
          .values({
            id: randomUUID(),
            draftBatchId: batch.id,
            payrollPeriodId,
            employeeId: emp.id,
            companyId: period.companyId,
            departmentId: emp.departmentId,
            designationId: emp.designationId,
            totalDays: breakdown.totalDays,
            workingDays: breakdown.workingDays,
            workedDays: breakdown.workedDays.toFixed(1),
            paidLeaves: breakdown.paidLeaves.toFixed(1),
            lwpDays: breakdown.lwpDays.toFixed(1),
            absentDays: breakdown.absentDays.toFixed(1),
            basicSalary: breakdown.basicSalary.toFixed(2),
            allowancesTotal: breakdown.allowancesTotal.toFixed(2),
            hraAllowance: (breakdown.hraAllowance || 0).toFixed(2),
            medicalAllowance: (breakdown.medicalAllowance || 0).toFixed(2),
            conveyanceAllowance: (breakdown.conveyanceAllowance || 0).toFixed(2),
            utilityAllowance: (breakdown.utilityAllowance || 0).toFixed(2),
            specialAllowance: (breakdown.specialAllowance || 0).toFixed(2),
            otherAllowances: (breakdown.otherAllowances || 0).toFixed(2),
            grossSalary: breakdown.grossSalary.toFixed(2),
            fuelAllowance: fuelAmount.toFixed(2),
            overtimeNormalHours: breakdown.overtimeNormalHours.toFixed(2),
            overtimeRestHours: breakdown.overtimeRestHours.toFixed(2),
            overtimeHolidayHours: breakdown.overtimeHolidayHours.toFixed(2),
            overtimeAmount: breakdown.overtimeAmount.toFixed(2),
            bonusAmount: breakdown.bonusAmount.toFixed(2),
            incentiveAmount: breakdown.incentiveAmount.toFixed(2),
            commissionAmount: breakdown.commissionAmount.toFixed(2),
            arrearsAmount: breakdown.arrearsAmount.toFixed(2),
            otherEarnings: breakdown.otherEarnings.toFixed(2),
            totalEarnings: breakdown.totalEarnings.toFixed(2),
            attendanceDeduction: breakdown.attendanceDeduction.toFixed(2),
            lwpDeduction: breakdown.lwpDeduction.toFixed(2),
            loanDeduction: breakdown.loanDeduction.toFixed(2),
            taxDeduction: breakdown.taxDeduction.toFixed(2),
            eobiDeduction: breakdown.eobiDeduction.toFixed(2),
            pessiDeduction: breakdown.pessiDeduction.toFixed(2),
            otherDeductions: breakdown.otherDeductions.toFixed(2),
            totalDeductions: breakdown.totalDeductions.toFixed(2),
            netSalary: breakdown.netSalary.toFixed(2),
            cashSalaryAllocation: breakdown.cashSalaryAllocation.toFixed(2),
            cashSalaryPayable: breakdown.cashSalaryPayable.toFixed(2),
            bankTransferPayable: breakdown.bankTransferPayable.toFixed(2),
            taxableIncomeBeforeExemption: breakdown.taxableIncomeBeforeExemption.toFixed(2),
            approvedTaxExemptAmount: breakdown.approvedTaxExemptAmount.toFixed(2),
            finalTaxableIncome: breakdown.finalTaxableIncome.toFixed(2),
            eobiEmployerAmount: breakdown.eobiEmployerAmount.toFixed(2),
            pessiEmployerAmount: breakdown.pessiEmployerAmount.toFixed(2),
            totalEmployerCost: breakdown.totalEmployerCost.toFixed(2),
            isNegativeSalary: breakdown.isNegativeSalary,
            exceptionFlags: breakdown.exceptionFlags.join(' | ') || null,
            warningFlags: warningsList.join(' | ') || null,
            calculationStatus: 'CALCULATED',
          })
          .returning();

        // Save itemized draft components
        if (breakdown.components.length > 0) {
          await tx.insert(draftPayrollComponentResults).values(
            breakdown.components.map((c) => ({
              id: randomUUID(),
              draftEmployeeResultId: draftEmpResult.id,
              draftBatchId: batch.id,
              employeeId: emp.id,
              componentId: c.componentId,
              componentCode: c.componentCode,
              componentName: c.componentName,
              componentType: c.componentType,
              calculationBasis: c.calculationBasis,
              quantity: c.quantity.toFixed(2),
              rate: c.rate.toFixed(2),
              amount: c.amount.toFixed(2),
              sourceModule: c.sourceModule,
              sourceRecordId: c.sourceRecordId,
              calculationExplanation: c.calculationExplanation,
            }))
          );
        }

        totalGross += breakdown.totalEarnings;
        totalAllowances += breakdown.allowancesTotal;
        totalDeductions += breakdown.totalDeductions;
        totalIncomeTax += breakdown.taxDeduction;
        totalFuel += fuelAmount;
        totalLoans += breakdown.loanDeduction;
        totalEobiEmp += breakdown.eobiDeduction;
        totalEobiEmpr += breakdown.eobiEmployerAmount;
        totalPessiEmpr += breakdown.pessiEmployerAmount;
        totalNet += breakdown.netSalary;
        totalCash += breakdown.cashSalaryPayable;
        totalBank += breakdown.bankTransferPayable;
      } catch (err: any) {
        console.warn(`Warning calculating draft for ${emp.employeeId}:`, err?.message || err);
        exceptionsCount++;
        const errMsg = err?.message || 'Calculation error';
        exceptionsSummary[emp.employeeId] = [`CALCULATION_FAILURE: ${errMsg}`];
        try {
          await tx.insert(draftPayrollEmployeeResults).values(
            buildErrorEmployeeRow(emp, batch.id, payrollPeriodId, period, errMsg)
          );
        } catch (insertErr) {
          console.error('Failed to insert error result for employee in draft:', insertErr);
        }
      }
    }

    if (shouldMergeIntoExistingBatch) {
      const remainingRows = await tx
        .select({
          res: draftPayrollEmployeeResults,
          empCode: employees.employeeId,
        })
        .from(draftPayrollEmployeeResults)
        .innerJoin(employees, eq(draftPayrollEmployeeResults.employeeId, employees.id))
        .where(eq(draftPayrollEmployeeResults.draftBatchId, batch.id));

      const codeMap = new Map<string, string>();
      const remainingList = remainingRows.map((r) => {
        codeMap.set(r.res.employeeId, r.empCode);
        return r.res;
      });
      const totals = recomputeDraftBatchTotals(remainingList, codeMap);
      const mergedSnapshotHash = JSON.stringify({
        calcTime: new Date().toISOString(),
        employeeCount: remainingList.length,
        eligibleCount: eligibleEmployees.length,
        periodMonth: period.salaryMonth,
        scopeMode: scope.mode || 'ALL',
        scopeLabel: scopeSummaryLabel,
        isPartialBatch: remainingList.length < eligibleEmployees.length,
        lastRecalculatedCount: targetEmployees.length,
      });

      const [mergedBatch] = await tx
        .update(draftPayrollBatches)
        .set({
          status: totals.status,
          totalEmployees: totals.totalEmployees,
          totalGrossSalary: totals.totalGrossSalary,
          totalAllowances: totals.totalAllowances,
          totalDeductions: totals.totalDeductions,
          totalIncomeTax: totals.totalIncomeTax,
          totalFuelAllowance: totals.totalFuelAllowance,
          totalLoanDeductions: totals.totalLoanDeductions,
          totalEobiEmployee: totals.totalEobiEmployee,
          totalEobiEmployer: totals.totalEobiEmployer,
          totalPessiEmployer: totals.totalPessiEmployer,
          totalNetSalary: totals.totalNetSalary,
          totalCashPayable: totals.totalCashPayable,
          totalBankPayable: totals.totalBankPayable,
          exceptionsCount: totals.exceptionsCount,
          exceptionsSummary: totals.exceptionsSummary,
          inputSnapshotHash: mergedSnapshotHash,
          isStale: false,
          staleReason: null,
          verificationNotes: notes ? notes : batch.verificationNotes,
          completedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(draftPayrollBatches.id, batch.id))
        .returning();

      return {
        ...mergedBatch,
        recalculatedCount: targetEmployees.length,
        mergedIntoExisting: true,
        scopeSummary: scopeSummaryLabel,
      };
    }

    const finalStatus = exceptionsCount > 0 ? 'DRAFT_WITH_EXCEPTIONS' : 'DRAFT_READY';

    // Update batch with final totals inside tx
    const [updatedBatch] = await tx
      .update(draftPayrollBatches)
      .set({
        status: finalStatus,
        totalEmployees: targetEmployees.length,
        totalGrossSalary: totalGross.toFixed(2),
        totalAllowances: totalAllowances.toFixed(2),
        totalDeductions: totalDeductions.toFixed(2),
        totalIncomeTax: totalIncomeTax.toFixed(2),
        totalFuelAllowance: totalFuel.toFixed(2),
        totalLoanDeductions: totalLoans.toFixed(2),
        totalEobiEmployee: totalEobiEmp.toFixed(2),
        totalEobiEmployer: totalEobiEmpr.toFixed(2),
        totalPessiEmployer: totalPessiEmpr.toFixed(2),
        totalNetSalary: totalNet.toFixed(2),
        totalCashPayable: totalCash.toFixed(2),
        totalBankPayable: totalBank.toFixed(2),
        exceptionsCount,
        exceptionsSummary: JSON.stringify(exceptionsSummary),
        completedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(draftPayrollBatches.id, batch.id))
      .returning();

    return {
      ...updatedBatch,
      recalculatedCount: targetEmployees.length,
      mergedIntoExisting: false,
      scopeSummary: scopeSummaryLabel,
    };
  });

  // Purge any orphan fuel calculation records in this period for employees who joined after period.endDate
  try {
    const futureJoinersInFuel = await db
      .select({ calcId: fuelCalculations.id })
      .from(fuelCalculations)
      .innerJoin(employees, eq(fuelCalculations.employeeId, employees.id))
      .where(
        and(
          eq(fuelCalculations.payrollPeriodId, payrollPeriodId),
          gt(employees.joiningDate, period.endDate)
        )
      );
    if (futureJoinersInFuel.length > 0) {
      await db
        .delete(fuelCalculations)
        .where(inArray(fuelCalculations.id, futureJoinersInFuel.map((x) => x.calcId)));
    }
  } catch (cleanErr) {
    console.warn('Warning cleaning future-joiner fuel calculations:', cleanErr);
  }

  // Synchronize Fuel Allowance Calculations ledger so Benefits > Fuel Management always reflects Draft Payroll
  for (const fCalc of fuelCalcsToSync) {
    try {
      await upsertEmployeeFuelCalculation(period.companyId, fCalc, {
        isIncludedInPayroll: fCalc.autoIncludeInPayroll,
      });
    } catch (syncErr) {
      console.warn(`Warning syncing fuel calculation for employee ${fCalc.employeeId}:`, syncErr);
    }
  }

  // Ensure excluded employees' unfinalized fuel calculations are marked not included in payroll
  if (excludedIds.size > 0) {
    try {
      await db
        .update(fuelCalculations)
        .set({ isIncludedInPayroll: false, updatedAt: new Date() })
        .where(
          and(
            eq(fuelCalculations.payrollPeriodId, payrollPeriodId),
            inArray(fuelCalculations.employeeId, Array.from(excludedIds)),
            ne(fuelCalculations.calculationStatus, 'FINALIZED')
          )
        );
    } catch (fuelCleanErr) {
      console.warn('Warning updating fuel inclusion for excluded employees:', fuelCleanErr);
    }
  }

  return updatedBatch;
}

/**
 * 3. Check if draft batch is stale compared to current system inputs
 */
export async function checkDraftBatchStaleness(batchId: string): Promise<{
  isStale: boolean;
  reasons: string[];
}> {
  const [batch] = await db
    .select()
    .from(draftPayrollBatches)
    .where(eq(draftPayrollBatches.id, batchId));

  if (!batch) return { isStale: false, reasons: [] };
  if (batch.status === 'DRAFT_DISCARDED' || batch.status === 'POSTED') {
    return { isStale: false, reasons: [] };
  }

  const reasons: string[] = [];

  const [period] = await db
    .select()
    .from(payrollPeriods)
    .where(eq(payrollPeriods.id, batch.payrollPeriodId));

  // Active exclusions for this period must not trigger false headcount staleness
  const activeExclusions = await db
    .select({ employeeId: payrollPeriodExclusions.employeeId })
    .from(payrollPeriodExclusions)
    .where(
      and(
        eq(payrollPeriodExclusions.payrollPeriodId, batch.payrollPeriodId),
        eq(payrollPeriodExclusions.status, 'ACTIVE')
      )
    );
  const excludedIds = activeExclusions.map((e) => e.employeeId);

  let isPartialBatch = false;
  try {
    const parsedSnap = batch.inputSnapshotHash ? JSON.parse(batch.inputSnapshotHash) : null;
    isPartialBatch = Boolean(parsedSnap?.isPartialBatch);
  } catch {
    isPartialBatch = false;
  }

  // Check 1: Count of eligible active non-excluded employees (only for full-company drafts)
  if (!isPartialBatch) {
    const [curEmpCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(employees)
      .where(
        and(
          eq(employees.companyId, batch.companyId),
          or(
            and(eq(employees.status, 'ACTIVE'), isNull(employees.lastWorkingDate)),
            period ? gte(employees.lastWorkingDate, period.startDate) : sql`FALSE`
          ),
          period ? lte(employees.joiningDate, period.endDate) : sql`TRUE`,
          excludedIds.length > 0 ? notInArray(employees.id, excludedIds) : sql`TRUE`
        )
      );
    if (Number(curEmpCount?.count || 0) !== batch.totalEmployees) {
      reasons.push(
        `Eligible employee headcount changed from ${batch.totalEmployees} to ${Number(curEmpCount?.count || 0)} since draft calculation.`
      );
    }
  }

  if (excludedIds.length > 0) {
    const [heldStillInBatch] = await db
      .select({ count: sql<number>`count(*)` })
      .from(draftPayrollEmployeeResults)
      .where(
        and(
          eq(draftPayrollEmployeeResults.draftBatchId, batchId),
          inArray(draftPayrollEmployeeResults.employeeId, excludedIds)
        )
      );
    if (Number(heldStillInBatch?.count || 0) > 0) {
      reasons.push(
        `${Number(heldStillInBatch?.count)} held/excluded employee(s) still appear in this draft batch.`
      );
    }
  }

  if (period) {
    const [futureJoinersInBatch] = await db
      .select({ count: sql<number>`count(*)` })
      .from(draftPayrollEmployeeResults)
      .innerJoin(employees, eq(draftPayrollEmployeeResults.employeeId, employees.id))
      .where(
        and(
          eq(draftPayrollEmployeeResults.draftBatchId, batchId),
          gt(employees.joiningDate, period.endDate)
        )
      );
    if (Number(futureJoinersInBatch?.count || 0) > 0) {
      reasons.push(
        `${Number(futureJoinersInBatch?.count)} employee(s) in this draft have a joining date after ${period.endDate} and must be excluded by recalculating.`
      );
    }
  }

  // Check 2: Fuel rate changes
  const [curFuelRate] = await db
    .select()
    .from(fuelRates)
    .where(
      and(
        eq(fuelRates.companyId, batch.companyId),
        eq(fuelRates.payrollPeriodId, batch.payrollPeriodId),
        eq(fuelRates.status, 'APPROVED')
      )
    );
  if (curFuelRate && batch.completedAt && curFuelRate.updatedAt > batch.completedAt) {
    reasons.push('Monthly fuel price rate was updated or approved after this draft was calculated.');
  }

  // Check 3: Loan adjustment/suspension requests approved after batch completion
  if (batch.completedAt) {
    const [loanChanges] = await db
      .select({ count: sql<number>`count(*)` })
      .from(loanAdjustmentRequests)
      .where(
        and(
          eq(loanAdjustmentRequests.companyId, batch.companyId),
          eq(loanAdjustmentRequests.status, 'APPROVED'),
          sql`${loanAdjustmentRequests.approvedAt} > ${batch.completedAt}`
        )
      );
    if (Number(loanChanges?.count || 0) > 0) {
      reasons.push(
        `${Number(loanChanges?.count)} loan adjustment or deduction suspension request(s) were approved after draft calculation.`
      );
    }

    // Check 4: Salary revisions modified/approved after draft
    const [revChanges] = await db
      .select({ count: sql<number>`count(*)` })
      .from(salaryRevisions)
      .where(
        and(
          eq(salaryRevisions.companyId, batch.companyId),
          sql`${salaryRevisions.updatedAt} > ${batch.completedAt}`
        )
      );
    if (Number(revChanges?.count || 0) > 0) {
      reasons.push(
        `${Number(revChanges?.count)} employee salary revision(s) were modified or approved after draft calculation.`
      );
    }

    // Check 5: Fuel allocation changes
    const [fuelAllocChanges] = await db
      .select({ count: sql<number>`count(*)` })
      .from(fuelAllocations)
      .where(
        and(
          eq(fuelAllocations.companyId, batch.companyId),
          sql`${fuelAllocations.updatedAt} > ${batch.completedAt}`
        )
      );
    if (Number(fuelAllocChanges?.count || 0) > 0) {
      reasons.push(
        `${Number(fuelAllocChanges?.count)} employee fuel allocation quota(s) were modified after draft calculation.`
      );
    }

    // Check 6: Fuel calculation manual adjustments or settings changes
    const [fuelCalcAdjustChanges] = await db
      .select({ count: sql<number>`count(*)` })
      .from(fuelCalculations)
      .where(
        and(
          eq(fuelCalculations.payrollPeriodId, batch.payrollPeriodId),
          sql`${fuelCalculations.verifiedAt} IS NOT NULL AND ${fuelCalculations.verifiedAt} > ${batch.completedAt}`
        )
      );
    if (Number(fuelCalcAdjustChanges?.count || 0) > 0) {
      reasons.push(
        `${Number(fuelCalcAdjustChanges?.count)} fuel allowance calculation(s) or manual adjustments were updated after draft calculation.`
      );
    }

    const [fuelSettingChanged] = await db
      .select({ count: sql<number>`count(*)` })
      .from(fuelAllowanceSettings)
      .where(
        and(
          eq(fuelAllowanceSettings.companyId, batch.companyId),
          sql`${fuelAllowanceSettings.updatedAt} > ${batch.completedAt}`
        )
      );
    if (Number(fuelSettingChanged?.count || 0) > 0) {
      reasons.push('Fuel allowance calculation settings were updated after draft calculation.');
    }

    // Check 7: Approved manual payroll adjustments added/modified after draft calculation
    const [adjChanged] = await db
      .select({ count: sql<number>`count(*)` })
      .from(payrollAdjustments)
      .where(
        and(
          eq(payrollAdjustments.payrollPeriodId, batch.payrollPeriodId),
          eq(payrollAdjustments.status, 'APPROVED'),
          sql`(${payrollAdjustments.updatedAt} > ${batch.completedAt} OR ${payrollAdjustments.createdAt} > ${batch.completedAt})`
        )
      );
    if (Number(adjChanged?.count || 0) > 0) {
      reasons.push(
        `${Number(adjChanged?.count)} approved manual payroll adjustment(s) were added or modified after draft calculation.`
      );
    }
  }

  const isStale = reasons.length > 0;
  if (isStale !== batch.isStale) {
    await db
      .update(draftPayrollBatches)
      .set({ isStale, staleReason: reasons.join(' | '), updatedAt: new Date() })
      .where(eq(draftPayrollBatches.id, batchId));
  }

  return { isStale, reasons };
}

/**
 * 4. Discard an unposted draft batch safely
 */
export async function discardDraftPayrollBatch(
  batchId: string,
  userId?: string,
  reason?: string
) {
  const [batch] = await db
    .select()
    .from(draftPayrollBatches)
    .where(eq(draftPayrollBatches.id, batchId));

  if (!batch) throw new Error('Draft payroll batch not found');

  if (batch.status === 'POSTED') {
    throw new Error('Cannot discard a draft that has already been officially POSTED to payroll.');
  }

  if (batch.status === 'DRAFT_DISCARDED') {
    throw new Error('This draft batch has already been discarded.');
  }

  // Draft is a temporary record: permanently remove the batch on discard
  await db.delete(draftPayrollBatches).where(eq(draftPayrollBatches.id, batchId));

  return {
    ...batch,
    status: 'DRAFT_DISCARDED',
    isCurrent: false,
    discardedAt: new Date(),
    discardReason: reason || 'Draft discarded and removed',
  };
}

/**
 * 5. Confirm and Post valid draft batch to official payroll records
 */
export async function confirmAndPostDraftPayrollBatch(
  batchId: string,
  userId?: string
) {
  const [batch] = await db
    .select()
    .from(draftPayrollBatches)
    .where(eq(draftPayrollBatches.id, batchId));

  if (!batch) throw new Error('Draft payroll batch not found');

  if (batch.status === 'DRAFT_DISCARDED') {
    throw new Error('Cannot post a DISCARDED draft batch. Please calculate a new draft.');
  }

  if (batch.status === 'POSTED') {
    throw new Error('This draft batch has already been POSTED to official payroll.');
  }

  if (!batch.isCurrent) {
    throw new Error('This draft batch has been superseded by a newer calculation version.');
  }

  const [period] = await db
    .select()
    .from(payrollPeriods)
    .where(eq(payrollPeriods.id, batch.payrollPeriodId));

  if (!period) throw new Error('Associated payroll period not found');
  if (period.status === 'FINALIZED' || period.status === 'PAID' || period.status === 'CLOSED') {
    throw new Error(`Cannot post payroll: Period is in locked status '${period.status}'`);
  }
  if (period.isLocked) {
    throw new Error('Period is locked.');
  }

  // Check staleness
  const staleness = await checkDraftBatchStaleness(batchId);
  if (staleness.isStale) {
    throw new Error(
      `Cannot post stale draft batch: ${staleness.reasons.join('; ')}. Please recalculate a fresh draft.`
    );
  }

  // Fetch all draft employee results and itemized components
  const draftEmployees = await db
    .select()
    .from(draftPayrollEmployeeResults)
    .where(eq(draftPayrollEmployeeResults.draftBatchId, batchId));

  if (draftEmployees.length === 0) {
    throw new Error('No employee salary results found in draft batch.');
  }

  // Block posting if any employee has calculation errors
  const errorEmployees = draftEmployees.filter((de) => de.calculationStatus === 'ERROR');
  if (errorEmployees.length > 0) {
    throw new Error(
      `Cannot post draft batch: ${errorEmployees.length} employee(s) have calculation errors. Please resolve errors and recalculate draft.`
    );
  }

  // Block posting if any employee has negative net salary
  const negativeEmployees = draftEmployees.filter(
    (de) => Number(de.netSalary || 0) < 0 || de.isNegativeSalary
  );
  if (negativeEmployees.length > 0) {
    const firstNeg = negativeEmployees[0];
    throw new Error(
      `Cannot post draft batch: ${negativeEmployees.length} employee(s) have a Negative Net Salary (e.g. net pay is PKR ${Number(firstNeg.netSalary).toLocaleString()}). Deductions (loan recovery, tax, or absence) exceed total earned salary due to worked days. Please adjust loan deductions or attendance deductions in Draft before posting to official review.`
    );
  }

  // In a clean database operation:
  // 1. Remove previous official results for this period to prevent duplicate postings
  await db
    .delete(payrollEmployeeResults)
    .where(eq(payrollEmployeeResults.payrollPeriodId, batch.payrollPeriodId));

  // 2. Insert into official payrollEmployeeResults
  for (const de of draftEmployees) {
    const [officialResult] = await db
      .insert(payrollEmployeeResults)
      .values({
        draftBatchId: batch.id,
        payrollPeriodId: batch.payrollPeriodId,
        employeeId: de.employeeId,
        companyId: de.companyId,
        departmentId: de.departmentId,
        designationId: de.designationId,
        totalDays: de.totalDays,
        workingDays: de.workingDays,
        workedDays: de.workedDays,
        paidLeaves: de.paidLeaves,
        lwpDays: de.lwpDays,
        absentDays: de.absentDays,
        basicSalary: de.basicSalary,
        allowancesTotal: de.allowancesTotal,
        hraAllowance: de.hraAllowance,
        medicalAllowance: de.medicalAllowance,
        conveyanceAllowance: de.conveyanceAllowance,
        utilityAllowance: de.utilityAllowance,
        specialAllowance: de.specialAllowance,
        otherAllowances: de.otherAllowances,
        fuelAllowance: de.fuelAllowance,
        grossSalary: de.grossSalary,
        overtimeNormalHours: de.overtimeNormalHours,
        overtimeRestHours: de.overtimeRestHours,
        overtimeHolidayHours: de.overtimeHolidayHours,
        overtimeAmount: de.overtimeAmount,
        bonusAmount: de.bonusAmount,
        incentiveAmount: de.incentiveAmount,
        commissionAmount: de.commissionAmount,
        arrearsAmount: de.arrearsAmount,
        otherEarnings: de.otherEarnings,
        totalEarnings: de.totalEarnings,
        attendanceDeduction: de.attendanceDeduction,
        lwpDeduction: de.lwpDeduction,
        loanDeduction: de.loanDeduction,
        taxDeduction: de.taxDeduction,
        eobiDeduction: de.eobiDeduction,
        pessiDeduction: de.pessiDeduction,
        otherDeductions: de.otherDeductions,
        totalDeductions: de.totalDeductions,
        netSalary: de.netSalary,
        cashSalaryAllocation: de.cashSalaryAllocation,
        cashSalaryPayable: de.cashSalaryPayable,
        bankTransferPayable: de.bankTransferPayable,
        taxableIncomeBeforeExemption: de.taxableIncomeBeforeExemption,
        approvedTaxExemptAmount: de.approvedTaxExemptAmount,
        finalTaxableIncome: de.finalTaxableIncome,
        eobiEmployerAmount: de.eobiEmployerAmount,
        pessiEmployerAmount: de.pessiEmployerAmount,
        totalEmployerCost: de.totalEmployerCost,
        isNegativeSalary: de.isNegativeSalary,
        exceptionFlags: de.exceptionFlags,
        calculationStatus: 'CALCULATED',
        finalizedStatus: 'DRAFT',
        paymentStatus: 'UNPAID',
      })
      .returning();

    // Copy itemized components from draft to official
    const draftComps = await db
      .select()
      .from(draftPayrollComponentResults)
      .where(
        eq(draftPayrollComponentResults.draftEmployeeResultId, de.id)
      );

    if (draftComps.length > 0) {
      await db.insert(payrollComponentResults).values(
        draftComps.map((dc) => ({
          payrollEmployeeResultId: officialResult.id,
          payrollPeriodId: batch.payrollPeriodId,
          employeeId: dc.employeeId,
          componentId: dc.componentId,
          componentCode: dc.componentCode,
          componentName: dc.componentName,
          componentType: dc.componentType,
          calculationBasis: dc.calculationBasis,
          quantity: dc.quantity,
          rate: dc.rate,
          amount: dc.amount,
          sourceModule: dc.sourceModule,
          sourceRecordId: dc.sourceRecordId,
          calculationExplanation: dc.calculationExplanation,
        }))
      );
    }

    // Link fuel calculation audit record for this period & employee to the posted official result
    await db
      .update(fuelCalculations)
      .set({
        payrollEmployeeResultId: officialResult.id,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(fuelCalculations.payrollPeriodId, batch.payrollPeriodId),
          eq(fuelCalculations.employeeId, de.employeeId)
        )
      );
  }

  // 2.5 Automatically apply loan & salary advance recoveries and decrease loan balances
  try {
    await applyPayrollLoanRecoveries(batch.payrollPeriodId, db);
  } catch (syncErr) {
    console.warn('[DraftPayrollEngine] Non-critical warning applying loan recoveries:', syncErr);
  }

  // 3. Advance payroll period status to REVIEW
  await db
    .update(payrollPeriods)
    .set({
      status: 'REVIEW',
      grossPayroll: batch.totalGrossSalary,
      totalDeductions: batch.totalDeductions,
      netPayroll: batch.totalNetSalary,
      totalEmployees: batch.totalEmployees,
      processingDate: new Date(),
      processedBy: userId || null,
      updatedAt: new Date(),
    })
    .where(eq(payrollPeriods.id, batch.payrollPeriodId));

  // 4. Mark draft batch as POSTED
  const [postedBatch] = await db
    .update(draftPayrollBatches)
    .set({
      status: 'POSTED',
      postedBy: userId || null,
      postedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(draftPayrollBatches.id, batchId))
    .returning();

  return postedBatch;
}

/**
 * 6. Generate Draft Payroll Excel Workbook
 */
export async function generateDraftPayrollExcel(batchId: string): Promise<{
  filename: string;
  buffer: Buffer;
}> {
  const [batch] = await db
    .select({
      batch: draftPayrollBatches,
      period: payrollPeriods,
      company: companies,
    })
    .from(draftPayrollBatches)
    .innerJoin(payrollPeriods, eq(draftPayrollBatches.payrollPeriodId, payrollPeriods.id))
    .innerJoin(companies, eq(draftPayrollBatches.companyId, companies.id))
    .where(eq(draftPayrollBatches.id, batchId));

  if (!batch) throw new Error('Draft batch not found');

  const rows = await db
    .select({
      res: draftPayrollEmployeeResults,
      emp: employees,
      dept: departments,
      desig: designations,
      loc: locations,
    })
    .from(draftPayrollEmployeeResults)
    .innerJoin(employees, eq(draftPayrollEmployeeResults.employeeId, employees.id))
    .leftJoin(departments, eq(draftPayrollEmployeeResults.departmentId, departments.id))
    .leftJoin(designations, eq(draftPayrollEmployeeResults.designationId, designations.id))
    .leftJoin(locations, eq(employees.locationId, locations.id))
    .where(eq(draftPayrollEmployeeResults.draftBatchId, batchId))
    .orderBy(employees.employeeId);

  const allDraftComponents = await db
    .select()
    .from(draftPayrollComponentResults)
    .where(eq(draftPayrollComponentResults.draftBatchId, batchId))
    .orderBy(draftPayrollComponentResults.componentType, draftPayrollComponentResults.componentCode);

  const compsByResultId: Record<string, typeof draftPayrollComponentResults.$inferSelect[]> = {};
  for (const c of allDraftComponents) {
    if (!compsByResultId[c.draftEmployeeResultId]) compsByResultId[c.draftEmployeeResultId] = [];
    compsByResultId[c.draftEmployeeResultId].push(c);
  }

  const systemComps = await db
    .select()
    .from(salaryComponents)
    .where(eq(salaryComponents.companyId, batch.batch.companyId))
    .orderBy(salaryComponents.componentType, salaryComponents.componentCode);

  const enrichedRows = rows.map((r) => ({
    ...r,
    rowObj: {
      ...r.res,
      components: compsByResultId[r.res.id] || [],
    },
  }));

  const { allowanceCols, deductionCols } = buildPayrollComponentColumns(
    enrichedRows.map((x) => x.rowObj),
    systemComps
  );

  // Render exact system-defined allowance and deduction columns without generic catch-all buckets
  const tableHeaders: string[] = [
    'Sr #',
    'Employee ID',
    'Employee Name',
    'Company',
    'Location / Plant',
    'Department',
    'Designation',
    'Worked Days',
    'LWP Days',
    'Basic Salary',
    ...allowanceCols.map((c) => c.label),
    'Overtime',
    'Bonus / Arrears',
    'Gross Pay',
    ...deductionCols.map((c) => c.label),
    'Total Deductions',
    'Net Salary',
    'Cash Payment',
    'Bank Transfer',
    'Status',
    'Exceptions / Warnings',
  ];

  // Build spreadsheet data
  const sheetData: any[] = [
    [batch.company?.legalName || batch.company?.companyName || 'ENTERPRISE SALARY DISBURSEMENT'],
    ['DRAFT SALARY SHEET — NOT POSTED — NOT AUTHORISED FOR PAYMENT'],
    [
      `Payroll Period: ${batch.period.periodName}`,
      `Month: ${batch.period.salaryMonth}`,
      `Batch Number: ${batch.batch.batchNumber}`,
      `Status: ${batch.batch.status}`,
      `Generated: ${new Date(batch.batch.createdAt).toLocaleString()}`,
    ],
    [], // Blank line
    tableHeaders,
  ];

  let sumBasic = 0;
  const allowanceTotals = allowanceCols.map(() => 0);
  let sumOvertime = 0;
  let sumBonusArrears = 0;
  let sumGross = 0;
  const deductionTotals = deductionCols.map(() => 0);
  let sumTotalDed = 0;
  let sumNet = 0;
  let sumCash = 0;
  let sumBank = 0;

  enrichedRows.forEach((r, idx) => {
    const basic = Number(r.res.basicSalary || 0);
    const allowVals = allowanceCols.map((col, i) => {
      const v = col.getter(r.rowObj);
      allowanceTotals[i] += v;
      return v;
    });
    const ot = getOvertimeAmountIncludingItemizedAdjustments(r.rowObj);
    const bonusArrears = getBonusArrearsExcludingItemizedAdjustments(r.rowObj);
    const gross = getGrossEarningsDisplayAmount(r.rowObj);
    const dedVals = deductionCols.map((col, i) => {
      const v = col.getter(r.rowObj);
      deductionTotals[i] += v;
      return v;
    });
    const totalDed = Number(r.res.totalDeductions || 0);
    const net = Number(r.res.netSalary || 0);
    const cash = Number(r.res.cashSalaryPayable || 0);
    const bank = Number(r.res.bankTransferPayable || 0);

    sumBasic += basic;
    sumOvertime += ot;
    sumBonusArrears += bonusArrears;
    sumGross += gross;
    sumTotalDed += totalDed;
    sumNet += net;
    sumCash += cash;
    sumBank += bank;

    const rowData: any[] = [
      idx + 1,
      r.emp.employeeId,
      r.emp.fullName,
      batch.company.companyName,
      r.loc?.locationName || 'Main Factory',
      r.dept?.departmentName || '—',
      r.desig?.designationName || '—',
      r.res.workedDays,
      r.res.lwpDays,
      basic,
      ...allowVals,
      ot,
      bonusArrears,
      gross,
      ...dedVals,
      totalDed,
      net,
      cash,
      bank,
      r.res.calculationStatus,
      [r.res.exceptionFlags, r.res.warningFlags].filter(Boolean).join('; ') || 'None',
    ];

    sheetData.push(rowData);
  });

  // Grand Totals Row
  sheetData.push([]);
  const totalsRow: any[] = [
    '',
    'TOTALS',
    `${enrichedRows.length} Employees`,
    '',
    '',
    '',
    '',
    '',
    '',
    sumBasic,
    ...allowanceTotals,
    sumOvertime,
    sumBonusArrears,
    sumGross,
    ...deductionTotals,
    sumTotalDed,
    sumNet,
    sumCash,
    sumBank,
    'DRAFT',
    '',
  ];

  sheetData.push(totalsRow);

  const ws = XLSX.utils.aoa_to_sheet(sheetData);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Draft Payroll Sheet');

  const excelBuffer = await XLSX.writeBuffer(wb);

  // Filename format: DRAFT_Payroll_July_2026.xlsx
  const monthName = new Date(`${batch.period.salaryMonth}-01`).toLocaleString('en-US', {
    month: 'long',
  });
  const yearNum = batch.period.salaryMonth.split('-')[0];
  const filename = `DRAFT_Payroll_${monthName}_${yearNum}.xlsx`;

  return {
    filename,
    buffer: excelBuffer,
  };
}

/**
 * 7. Generate Standalone Printable HTML Report with Watermark
 */
export async function generateDraftPayrollReportHtml(batchId: string): Promise<string> {
  const [batch] = await db
    .select({
      batch: draftPayrollBatches,
      period: payrollPeriods,
      company: companies,
    })
    .from(draftPayrollBatches)
    .innerJoin(payrollPeriods, eq(draftPayrollBatches.payrollPeriodId, payrollPeriods.id))
    .innerJoin(companies, eq(draftPayrollBatches.companyId, companies.id))
    .where(eq(draftPayrollBatches.id, batchId));

  if (!batch) throw new Error('Draft batch not found');

  const rows = await db
    .select({
      res: draftPayrollEmployeeResults,
      emp: employees,
      dept: departments,
      desig: designations,
      loc: locations,
    })
    .from(draftPayrollEmployeeResults)
    .innerJoin(employees, eq(draftPayrollEmployeeResults.employeeId, employees.id))
    .leftJoin(departments, eq(draftPayrollEmployeeResults.departmentId, departments.id))
    .leftJoin(designations, eq(draftPayrollEmployeeResults.designationId, designations.id))
    .leftJoin(locations, eq(employees.locationId, locations.id))
    .where(eq(draftPayrollEmployeeResults.draftBatchId, batchId))
    .orderBy(employees.employeeId);

  const allDraftComponents = await db
    .select()
    .from(draftPayrollComponentResults)
    .where(eq(draftPayrollComponentResults.draftBatchId, batchId))
    .orderBy(draftPayrollComponentResults.componentType, draftPayrollComponentResults.componentCode);

  const compsByResultId: Record<string, typeof draftPayrollComponentResults.$inferSelect[]> = {};
  for (const c of allDraftComponents) {
    if (!compsByResultId[c.draftEmployeeResultId]) compsByResultId[c.draftEmployeeResultId] = [];
    compsByResultId[c.draftEmployeeResultId].push(c);
  }

  const systemComps = await db
    .select()
    .from(salaryComponents)
    .where(eq(salaryComponents.companyId, batch.batch.companyId))
    .orderBy(salaryComponents.componentType, salaryComponents.componentCode);

  const enrichedRows = rows.map((r) => ({
    ...r,
    rowObj: {
      ...r.res,
      components: compsByResultId[r.res.id] || [],
    },
  }));

  const { allowanceCols, deductionCols } = buildPayrollComponentColumns(
    enrichedRows.map((x) => x.rowObj),
    systemComps
  );

  const escapeHtml = (val: string) =>
    String(val || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const formatPKR = (num: number | string) =>
    Math.round(Number(num || 0)).toLocaleString('en-PK', { maximumFractionDigits: 0 });

  let sumBasic = 0;
  const allowanceTotals = allowanceCols.map(() => 0);
  let sumOvertime = 0;
  let sumBonusArrears = 0;
  let sumGross = 0;
  const deductionTotals = deductionCols.map(() => 0);
  let sumTotalDed = 0;
  let sumNet = 0;
  let sumCash = 0;
  let sumBank = 0;

  enrichedRows.forEach((r) => {
    sumBasic += Number(r.res.basicSalary || 0);
    allowanceCols.forEach((col, i) => {
      allowanceTotals[i] += col.getter(r.rowObj);
    });
    sumOvertime += getOvertimeAmountIncludingItemizedAdjustments(r.rowObj);
    sumBonusArrears += getBonusArrearsExcludingItemizedAdjustments(r.rowObj);
    sumGross += getGrossEarningsDisplayAmount(r.rowObj);
    deductionCols.forEach((col, i) => {
      deductionTotals[i] += col.getter(r.rowObj);
    });
    sumTotalDed += Number(r.res.totalDeductions || 0);
    sumNet += Number(r.res.netSalary || 0);
    sumCash += Number(r.res.cashSalaryPayable || 0);
    sumBank += Number(r.res.bankTransferPayable || 0);
  });

  const rawGeneratedAt = batch.batch.completedAt || batch.batch.createdAt || batch.batch.updatedAt;
  const parsedGeneratedAt = rawGeneratedAt ? new Date(rawGeneratedAt) : new Date();
  const generatedLabel =
    !isNaN(parsedGeneratedAt.getTime()) && parsedGeneratedAt.getFullYear() >= 2000
      ? parsedGeneratedAt.toLocaleString()
      : new Date().toLocaleString();

  const tableRows = enrichedRows
    .map((r, idx) => {
      const rowOt = getOvertimeAmountIncludingItemizedAdjustments(r.rowObj);
      const rowBonusArrears = getBonusArrearsExcludingItemizedAdjustments(r.rowObj);
      const rowGross = getGrossEarningsDisplayAmount(r.rowObj);
      const rowTotalDed = Number(r.res.totalDeductions || 0);
      const allowCells = allowanceCols
        .map((col) => `<td class="cell-num">${formatPKR(col.getter(r.rowObj))}</td>`)
        .join('');
      const dedCells = deductionCols
        .map((col) => `<td class="cell-num">${formatPKR(col.getter(r.rowObj))}</td>`)
        .join('');
      return `
    <tr class="${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}">
      <td class="cell-center">${idx + 1}</td>
      <td class="cell-code">${escapeHtml(r.emp.employeeId)}</td>
      <td class="cell-text cell-name">${escapeHtml(r.emp.fullName)}</td>
      <td class="cell-text">${escapeHtml(r.dept?.departmentName || '—')}</td>
      <td class="cell-text">${escapeHtml(r.desig?.designationName || '—')}</td>
      <td class="cell-num">${formatPKR(r.res.basicSalary)}</td>
      ${allowCells}
      <td class="cell-num">${formatPKR(rowOt)}</td>
      <td class="cell-num">${formatPKR(rowBonusArrears)}</td>
      <td class="cell-num" style="font-weight: 700;">${formatPKR(rowGross)}</td>
      ${dedCells}
      <td class="cell-num" style="font-weight: 700; color: #b91c1c;">-${formatPKR(rowTotalDed)}</td>
      <td class="cell-num" style="font-weight: 700; color: #047857;">${formatPKR(r.res.netSalary)}</td>
      <td class="cell-num">${formatPKR(r.res.cashSalaryPayable)}</td>
      <td class="cell-num">${formatPKR(r.res.bankTransferPayable)}</td>
    </tr>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Draft Payroll Sheet - ${batch.batch.batchNumber}</title>
  <style>
    @page {
      size: A4 landscape;
      margin: 6mm;
    }
    * {
      box-sizing: border-box;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      margin: 0;
      padding: 14px;
      font-size: 11px;
      position: relative;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .watermark {
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%) rotate(-30deg);
      font-size: 46px;
      font-weight: 900;
      color: rgba(239, 68, 68, 0.12);
      white-space: nowrap;
      pointer-events: none;
      z-index: 1000;
      text-transform: uppercase;
      letter-spacing: 3px;
      border: 5px dashed rgba(239, 68, 68, 0.2);
      padding: 14px 32px;
      border-radius: 12px;
    }
    .sheet-wrapper {
      width: 100%;
    }
    .header {
      border-bottom: 2px solid #0284c7;
      padding-bottom: 10px;
      margin-bottom: 12px;
    }
    .kpi-container {
      display: flex;
      gap: 10px;
      margin-bottom: 12px;
    }
    .kpi-card {
      flex: 1;
      padding: 7px 10px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
    }
    .kpi-label {
      font-size: 9px;
      text-transform: uppercase;
      color: #64748b;
      font-weight: 600;
    }
    .kpi-value {
      font-size: 14px;
      font-weight: 700;
      color: #0f172a;
      margin-top: 2px;
      white-space: nowrap;
    }
    .table-wrap {
      width: 100%;
      overflow-x: auto;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 8.5px;
      font-variant-numeric: tabular-nums;
    }
    thead {
      display: table-header-group;
    }
    tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    th {
      background: #f1f5f9;
      color: #334155;
      padding: 4px 3px;
      font-size: 8px;
      line-height: 1.15;
      font-weight: 700;
      text-align: left;
      border: 1px solid #cbd5e1;
      vertical-align: middle;
    }
    td {
      padding: 3.5px 3px;
      border: 1px solid #cbd5e1;
      line-height: 1.2;
      vertical-align: middle;
    }
    .cell-center {
      text-align: center;
      white-space: nowrap;
    }
    .cell-code {
      font-weight: 600;
      white-space: nowrap;
    }
    .cell-text {
      white-space: normal;
      word-break: break-word;
      max-width: 90px;
    }
    .cell-name {
      min-width: 72px;
      font-weight: 500;
    }
    .cell-num {
      text-align: right;
      white-space: nowrap;
    }
    .status-pill {
      display: inline-block;
      padding: 1px 4px;
      border-radius: 3px;
      font-size: 7.5px;
      font-weight: 700;
    }
    .status-ok {
      background: #dcfce7;
      color: #15803d;
    }
    .status-err {
      background: #fee2e2;
      color: #b91c1c;
    }
    .totals-row td {
      background: #e2e8f0;
      font-weight: 800;
      padding: 5px 3px;
      border: 1px solid #94a3b8;
      white-space: nowrap;
    }
    .signatures {
      display: flex;
      justify-content: space-between;
      margin-top: 28px;
      padding-top: 14px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .sig-box {
      width: 28%;
      border-top: 1px solid #64748b;
      text-align: center;
      padding-top: 6px;
      font-size: 10px;
      color: #475569;
    }
    @media print {
      body {
        padding: 0;
        margin: 0;
      }
      .no-print {
        display: none !important;
      }
      .table-wrap {
        overflow: visible !important;
      }
      .sheet-wrapper {
        zoom: 0.72;
      }
    }
  </style>
</head>
<body>
  <div class="watermark">DRAFT — NOT POSTED — NOT AUTHORISED FOR PAYMENT</div>
  
  <div class="no-print" style="margin-bottom: 12px; display: flex; justify-content: flex-end; align-items: center; gap: 10px;">
    <span style="font-size: 11px; color: #64748b;">Tip: Set paper layout to <strong>Landscape</strong> (auto-scaled to fit all columns).</span>
    <button onclick="triggerPrint()" style="padding: 8px 16px; background: #0284c7; color: white; border: none; border-radius: 6px; font-weight: 600; cursor: pointer;">
      Print / Save as PDF
    </button>
  </div>

  <div class="sheet-wrapper" id="sheetWrapper">
    <div class="header">
      <div style="display: flex; justify-content: space-between; align-items: flex-start;">
        <div>
          <h1 style="margin: 0; font-size: 18px; font-weight: 800; color: #0f172a;">${batch.company.companyName}</h1>
          <h2 style="margin: 3px 0 0; font-size: 13px; font-weight: 700; color: #b91c1c;">
            PRELIMINARY DRAFT SALARY SHEET (UNPOSTED / PROVISIONAL)
          </h2>
          <div style="margin-top: 4px; font-size: 10.5px; color: #64748b;">
            Payroll Period: <strong>${batch.period.periodName}</strong> (${batch.period.salaryMonth}) &bull; Batch: <strong>${batch.batch.batchNumber}</strong> &bull; Currency: <strong>PKR</strong>
          </div>
        </div>
        <div style="text-align: right; font-size: 10.5px; color: #475569;">
          <div>Status: <strong style="color: #ea580c;">${batch.batch.status}</strong></div>
          <div>Generated: ${generatedLabel}</div>
          <div style="font-weight: 600; color: #dc2626; margin-top: 3px;">NON-FINANCIAL DOCUMENT</div>
        </div>
      </div>
    </div>

    <div class="kpi-container">
      <div class="kpi-card">
        <div class="kpi-label">Headcount</div>
        <div class="kpi-value">${batch.batch.totalEmployees} Employees</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Total Gross Pay</div>
        <div class="kpi-value">PKR ${formatPKR(sumGross || batch.batch.totalGrossSalary)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Total Income Tax</div>
        <div class="kpi-value">PKR ${formatPKR(batch.batch.totalIncomeTax)}</div>
      </div>
      <div class="kpi-card" style="background: #ecfdf5; border-color: #a7f3d0;">
        <div class="kpi-label" style="color: #065f46;">Net Payable Salary</div>
        <div class="kpi-value" style="color: #047857;">PKR ${formatPKR(batch.batch.totalNetSalary)}</div>
      </div>
    </div>

    <div class="table-wrap">
      <table id="draftPayrollTable">
        <thead>
          <tr>
            <th style="width: 24px; text-align: center;">#</th>
            <th>Emp ID</th>
            <th>Employee Name</th>
            <th>Department</th>
            <th>Designation</th>
            <th style="text-align: right;">Basic</th>
            ${allowanceCols.map((c) => `<th style="text-align: right;">${escapeHtml(c.label)}</th>`).join('')}
            <th style="text-align: right;">OT</th>
            <th style="text-align: right;">Bonus / Arr.</th>
            <th style="text-align: right;">Gross Pay</th>
            ${deductionCols.map((c) => `<th style="text-align: right;">${escapeHtml(c.label)}</th>`).join('')}
            <th style="text-align: right; color: #b91c1c;">Total Ded. (-)</th>
            <th style="text-align: right;">Net Salary</th>
            <th style="text-align: right;">Cash</th>
            <th style="text-align: right;">Bank</th>
          </tr>
        </thead>
        <tbody>
          ${tableRows}
          <tr class="totals-row">
            <td colspan="5" style="text-align: right;">GRAND TOTALS (${enrichedRows.length} EMP, PKR):</td>
            <td class="cell-num">${formatPKR(sumBasic)}</td>
            ${allowanceTotals.map((t) => `<td class="cell-num">${formatPKR(t)}</td>`).join('')}
            <td class="cell-num">${formatPKR(sumOvertime)}</td>
            <td class="cell-num">${formatPKR(sumBonusArrears)}</td>
            <td class="cell-num">${formatPKR(sumGross)}</td>
            ${deductionTotals.map((t) => `<td class="cell-num">${formatPKR(t)}</td>`).join('')}
            <td class="cell-num" style="color: #b91c1c;">-${formatPKR(sumTotalDed)}</td>
            <td class="cell-num" style="color: #047857;">${formatPKR(sumNet)}</td>
            <td class="cell-num">${formatPKR(sumCash)}</td>
            <td class="cell-num">${formatPKR(sumBank)}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="signatures">
      <div class="sig-box">
        <strong>Prepared By (Draft Specialist)</strong><br>
        Date & Signature
      </div>
      <div class="sig-box">
        <strong>Checked By (Payroll Reviewer)</strong><br>
        Date & Signature
      </div>
      <div class="sig-box">
        <strong>Verified By (HR Operations Lead)</strong><br>
        Date & Signature
      </div>
    </div>
  </div>

  <script>
    function applyPrintFit() {
      var wrapper = document.getElementById('sheetWrapper');
      var table = document.getElementById('draftPayrollTable');
      if (!wrapper || !table) return;
      wrapper.style.zoom = '1';
      var naturalWidth = Math.max(wrapper.scrollWidth, table.scrollWidth);
      var targetPrintWidth = 980;
      if (naturalWidth > targetPrintWidth) {
        var ratio = Math.max(0.55, Math.min(1, targetPrintWidth / naturalWidth));
        wrapper.style.zoom = ratio.toFixed(4);
      }
    }
    function resetPrintFit() {
      var wrapper = document.getElementById('sheetWrapper');
      if (wrapper) wrapper.style.zoom = '';
    }
    function triggerPrint() {
      applyPrintFit();
      window.print();
    }
    window.addEventListener('beforeprint', applyPrintFit);
    window.addEventListener('afterprint', resetPrintFit);
  </script>
</body>
</html>`;
}

/**
 * Helper to shift a YYYY-MM string by N months (supports positive or negative N).
 */
function shiftMonthString(ym: string, deltaMonths: number): string {
  const [yStr, mStr] = ym.split('-');
  const y = parseInt(yStr, 10);
  const m = parseInt(mStr, 10);
  if (isNaN(y) || isNaN(m)) return ym;
  const d = new Date(Date.UTC(y, m - 1 + deltaMonths, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function shiftDateString(dateStr: string, deltaMonths: number): string {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  const day = parseInt(parts[2], 10);
  if (isNaN(y) || isNaN(m) || isNaN(day)) return dateStr;
  const d = new Date(Date.UTC(y, m - 1 + deltaMonths, day));
  return d.toISOString().slice(0, 10);
}

/**
 * 8. Fetch active payroll holds / exclusions for a payroll period
 */
export async function getActiveExclusionsForPeriod(payrollPeriodId: string) {
  return db
    .select({
      id: payrollPeriodExclusions.id,
      companyId: payrollPeriodExclusions.companyId,
      payrollPeriodId: payrollPeriodExclusions.payrollPeriodId,
      employeeId: payrollPeriodExclusions.employeeId,
      employeeCode: employees.employeeId,
      employeeName: employees.fullName,
      departmentName: departments.departmentName,
      designationTitle: designations.designationName,
      exclusionType: payrollPeriodExclusions.exclusionType,
      reason: payrollPeriodExclusions.reason,
      deferLoans: payrollPeriodExclusions.deferLoans,
      status: payrollPeriodExclusions.status,
      excludedBy: payrollPeriodExclusions.excludedBy,
      excludedByName: sql<string>`NULLIF(trim(concat(coalesce(${users.firstName}, ''), ' ', coalesce(${users.lastName}, ''))), '')`,
      excludedAt: payrollPeriodExclusions.excludedAt,
      releasedBy: payrollPeriodExclusions.releasedBy,
      releasedAt: payrollPeriodExclusions.releasedAt,
    })
    .from(payrollPeriodExclusions)
    .innerJoin(employees, eq(payrollPeriodExclusions.employeeId, employees.id))
    .leftJoin(departments, eq(employees.departmentId, departments.id))
    .leftJoin(designations, eq(employees.designationId, designations.id))
    .leftJoin(users, eq(payrollPeriodExclusions.excludedBy, users.id))
    .where(
      and(
        eq(payrollPeriodExclusions.payrollPeriodId, payrollPeriodId),
        eq(payrollPeriodExclusions.status, 'ACTIVE')
      )
    )
    .orderBy(employees.employeeId);
}

/**
 * 9. Hold / Exclude an active employee from a specific payroll period's Draft Payroll
 *    Keeps employee status ACTIVE for Attendance, Leave & HR Reports while removing
 *    them from Draft Payroll salary calculation & recomputing batch totals immediately.
 */
export async function holdEmployeeInDraftPayroll(options: {
  payrollPeriodId: string;
  batchId?: string;
  employeeId: string;
  exclusionType?: string;
  reason: string;
  deferLoans?: boolean;
  userId?: string;
}) {
  const validation = validateExclusionPayload({
    exclusionType: options.exclusionType,
    reason: options.reason,
    deferLoans: options.deferLoans,
  });
  if (!validation.ok) {
    throw new Error(validation.error);
  }
  const { exclusionType, reason, deferLoans } = validation.value;

  const [period] = await db
    .select()
    .from(payrollPeriods)
    .where(eq(payrollPeriods.id, options.payrollPeriodId));
  if (!period) throw new Error('Payroll period not found');

  const [emp] = await db
    .select()
    .from(employees)
    .where(
      and(
        eq(employees.id, options.employeeId),
        eq(employees.companyId, period.companyId)
      )
    );
  if (!emp) throw new Error('Employee not found in this company');

  let activeBatch: typeof draftPayrollBatches.$inferSelect | null = null;
  if (options.batchId) {
    const [b] = await db
      .select()
      .from(draftPayrollBatches)
      .where(
        and(
          eq(draftPayrollBatches.id, options.batchId),
          eq(draftPayrollBatches.payrollPeriodId, period.id)
        )
      );
    if (!b) throw new Error('Draft batch not found for this payroll period');
    activeBatch = b;
  } else {
    const [b] = await db
      .select()
      .from(draftPayrollBatches)
      .where(
        and(
          eq(draftPayrollBatches.payrollPeriodId, period.id),
          eq(draftPayrollBatches.isCurrent, true),
          ne(draftPayrollBatches.status, 'DRAFT_DISCARDED')
        )
      )
      .orderBy(desc(draftPayrollBatches.createdAt))
      .limit(1);
    activeBatch = b || null;
  }

  const editCheck = checkPeriodAndBatchEditable(period, activeBatch);
  if (!editCheck.ok) {
    throw new Error(editCheck.error);
  }

  const [existingExclusion] = await db
    .select()
    .from(payrollPeriodExclusions)
    .where(
      and(
        eq(payrollPeriodExclusions.payrollPeriodId, period.id),
        eq(payrollPeriodExclusions.employeeId, emp.id)
      )
    );

  const wasAlreadyActiveWithLoanDefer =
    existingExclusion?.status === 'ACTIVE' && existingExclusion.deferLoans === true;

  const result = await db.transaction(async (tx) => {
    const now = new Date();
    let exclusionRecord: typeof payrollPeriodExclusions.$inferSelect;

    if (existingExclusion) {
      const [updated] = await tx
        .update(payrollPeriodExclusions)
        .set({
          exclusionType,
          reason,
          deferLoans,
          status: 'ACTIVE',
          excludedBy: options.userId || null,
          excludedAt: now,
          releasedBy: null,
          releasedAt: null,
          updatedAt: now,
        })
        .where(eq(payrollPeriodExclusions.id, existingExclusion.id))
        .returning();
      exclusionRecord = updated;
    } else {
      const [created] = await tx
        .insert(payrollPeriodExclusions)
        .values({
          id: randomUUID(),
          companyId: period.companyId,
          payrollPeriodId: period.id,
          employeeId: emp.id,
          exclusionType,
          reason,
          deferLoans,
          status: 'ACTIVE',
          excludedBy: options.userId || null,
          excludedAt: now,
        })
        .returning();
      exclusionRecord = created;
    }

    // If Defer Loans is toggled on (and wasn't already shifted on an active hold), shift unpaid installments >= salaryMonth by +1 month
    if (deferLoans && !wasAlreadyActiveWithLoanDefer) {
      const activeLoans = await tx
        .select()
        .from(employeeLoans)
        .where(
          and(
            eq(employeeLoans.employeeId, emp.id),
            eq(employeeLoans.loanStatus, 'ACTIVE')
          )
        );

      for (const loan of activeLoans) {
        const unpaidSchedules = await tx
          .select()
          .from(loanRepaymentSchedules)
          .where(
            and(
              eq(loanRepaymentSchedules.loanId, loan.id),
              inArray(loanRepaymentSchedules.status, ['SCHEDULED', 'DUE'])
            )
          )
          .orderBy(asc(loanRepaymentSchedules.installmentNumber));

        for (const sch of unpaidSchedules) {
          if (sch.dueMonth >= period.salaryMonth) {
            await tx
              .update(loanRepaymentSchedules)
              .set({
                dueMonth: shiftMonthString(sch.dueMonth, 1),
                dueDate: shiftDateString(sch.dueDate, 1),
                updatedAt: now,
              })
              .where(eq(loanRepaymentSchedules.id, sch.id));
          }
        }
      }
    }

    // Mark any unfinalized fuel calculations for this period as not included in payroll
    await tx
      .update(fuelCalculations)
      .set({ isIncludedInPayroll: false, updatedAt: now })
      .where(
        and(
          eq(fuelCalculations.payrollPeriodId, period.id),
          eq(fuelCalculations.employeeId, emp.id),
          ne(fuelCalculations.calculationStatus, 'FINALIZED')
        )
      );

    let updatedBatch: typeof draftPayrollBatches.$inferSelect | null = activeBatch;

    // Remove employee from active unposted draft batch and recompute totals immediately
    if (activeBatch && activeBatch.status !== 'POSTED' && activeBatch.status !== 'DRAFT_DISCARDED') {
      await tx
        .delete(draftPayrollEmployeeResults)
        .where(
          and(
            eq(draftPayrollEmployeeResults.draftBatchId, activeBatch.id),
            eq(draftPayrollEmployeeResults.employeeId, emp.id)
          )
        );

      const remainingRows = await tx
        .select({
          res: draftPayrollEmployeeResults,
          empCode: employees.employeeId,
        })
        .from(draftPayrollEmployeeResults)
        .innerJoin(employees, eq(draftPayrollEmployeeResults.employeeId, employees.id))
        .where(eq(draftPayrollEmployeeResults.draftBatchId, activeBatch.id));

      const codeMap = new Map<string, string>();
      const remainingList = remainingRows.map((r) => {
        codeMap.set(r.res.employeeId, r.empCode);
        return r.res;
      });

      const totals = recomputeDraftBatchTotals(remainingList, codeMap);

      const [reaggregatedBatch] = await tx
        .update(draftPayrollBatches)
        .set({
          status: totals.status,
          totalEmployees: totals.totalEmployees,
          totalGrossSalary: totals.totalGrossSalary,
          totalAllowances: totals.totalAllowances,
          totalDeductions: totals.totalDeductions,
          totalIncomeTax: totals.totalIncomeTax,
          totalFuelAllowance: totals.totalFuelAllowance,
          totalLoanDeductions: totals.totalLoanDeductions,
          totalEobiEmployee: totals.totalEobiEmployee,
          totalEobiEmployer: totals.totalEobiEmployer,
          totalPessiEmployer: totals.totalPessiEmployer,
          totalNetSalary: totals.totalNetSalary,
          totalCashPayable: totals.totalCashPayable,
          totalBankPayable: totals.totalBankPayable,
          exceptionsCount: totals.exceptionsCount,
          exceptionsSummary: totals.exceptionsSummary,
          updatedAt: now,
        })
        .where(eq(draftPayrollBatches.id, activeBatch.id))
        .returning();

      updatedBatch = reaggregatedBatch;
    }

    return {
      exclusion: exclusionRecord,
      batch: updatedBatch,
    };
  });

  const heldEmployees = await getActiveExclusionsForPeriod(period.id);

  return {
    exclusion: result.exclusion,
    batch: result.batch,
    employee: {
      id: emp.id,
      employeeCode: emp.employeeId,
      fullName: emp.fullName,
    },
    heldEmployees,
  };
}

/**
 * 10. Release an employee from Hold / Exclusion for a payroll period
 *     Restores loan schedules if they were deferred on hold, and re-calculates
 *     their draft row into any active unposted draft batch immediately.
 */
export async function releaseEmployeePayrollHold(options: {
  exclusionId: string;
  userId?: string;
}) {
  const [exclusion] = await db
    .select()
    .from(payrollPeriodExclusions)
    .where(eq(payrollPeriodExclusions.id, options.exclusionId));
  if (!exclusion) throw new Error('Payroll hold record not found');

  const [period] = await db
    .select()
    .from(payrollPeriods)
    .where(eq(payrollPeriods.id, exclusion.payrollPeriodId));
  if (!period) throw new Error('Associated payroll period not found');

  const [activeBatch] = await db
    .select()
    .from(draftPayrollBatches)
    .where(
      and(
        eq(draftPayrollBatches.payrollPeriodId, period.id),
        eq(draftPayrollBatches.isCurrent, true),
        ne(draftPayrollBatches.status, 'DRAFT_DISCARDED')
      )
    )
    .orderBy(desc(draftPayrollBatches.createdAt))
    .limit(1);

  const editCheck = checkPeriodAndBatchEditable(period, activeBatch || null);
  if (!editCheck.ok) {
    throw new Error(editCheck.error);
  }

  const [emp] = await db
    .select()
    .from(employees)
    .where(eq(employees.id, exclusion.employeeId));
  if (!emp) throw new Error('Employee not found');

  // If employee is being restored into an active unposted batch, compute their salary first
  let calculatedBreakdown: Awaited<ReturnType<typeof calculateEmployeePayroll>> | null = null;
  let calcErrorMessage: string | null = null;
  if (activeBatch && activeBatch.status !== 'POSTED' && activeBatch.status !== 'DRAFT_DISCARDED') {
    // First revert any +1 month loan deferral before recalculating so scheduled installment is picked up accurately
    if (exclusion.status === 'ACTIVE' && exclusion.deferLoans) {
      const nextMonth = shiftMonthString(period.salaryMonth, 1);
      const activeLoans = await db
        .select()
        .from(employeeLoans)
        .where(
          and(
            eq(employeeLoans.employeeId, emp.id),
            eq(employeeLoans.loanStatus, 'ACTIVE')
          )
        );

      for (const loan of activeLoans) {
        const unpaidSchedules = await db
          .select()
          .from(loanRepaymentSchedules)
          .where(
            and(
              eq(loanRepaymentSchedules.loanId, loan.id),
              inArray(loanRepaymentSchedules.status, ['SCHEDULED', 'DUE'])
            )
          )
          .orderBy(asc(loanRepaymentSchedules.installmentNumber));

        for (const sch of unpaidSchedules) {
          if (sch.dueMonth >= nextMonth) {
            await db
              .update(loanRepaymentSchedules)
              .set({
                dueMonth: shiftMonthString(sch.dueMonth, -1),
                dueDate: shiftDateString(sch.dueDate, -1),
                updatedAt: new Date(),
              })
              .where(eq(loanRepaymentSchedules.id, sch.id));
          }
        }
      }
    }

    try {
      calculatedBreakdown = await calculateEmployeePayroll(emp.id, period.id);
    } catch (err: any) {
      calcErrorMessage = err?.message || 'Calculation error';
    }
  } else if (exclusion.status === 'ACTIVE' && exclusion.deferLoans) {
    const nextMonth = shiftMonthString(period.salaryMonth, 1);
    const activeLoans = await db
      .select()
      .from(employeeLoans)
      .where(
        and(
          eq(employeeLoans.employeeId, emp.id),
          eq(employeeLoans.loanStatus, 'ACTIVE')
        )
      );

    for (const loan of activeLoans) {
      const unpaidSchedules = await db
        .select()
        .from(loanRepaymentSchedules)
        .where(
          and(
            eq(loanRepaymentSchedules.loanId, loan.id),
            inArray(loanRepaymentSchedules.status, ['SCHEDULED', 'DUE'])
          )
        )
        .orderBy(asc(loanRepaymentSchedules.installmentNumber));

      for (const sch of unpaidSchedules) {
        if (sch.dueMonth >= nextMonth) {
          await db
            .update(loanRepaymentSchedules)
            .set({
              dueMonth: shiftMonthString(sch.dueMonth, -1),
              dueDate: shiftDateString(sch.dueDate, -1),
              updatedAt: new Date(),
            })
            .where(eq(loanRepaymentSchedules.id, sch.id));
        }
      }
    }
  }

  const now = new Date();
  const txResult = await db.transaction(async (tx) => {
    const [released] = await tx
      .update(payrollPeriodExclusions)
      .set({
        status: 'RELEASED',
        releasedBy: options.userId || null,
        releasedAt: now,
        updatedAt: now,
      })
      .where(eq(payrollPeriodExclusions.id, exclusion.id))
      .returning();

    let updatedBatch = activeBatch || null;

    if (activeBatch && activeBatch.status !== 'POSTED' && activeBatch.status !== 'DRAFT_DISCARDED') {
      // Remove any stale row for this employee in the batch or period
      await tx
        .delete(draftPayrollEmployeeResults)
        .where(
          and(
            eq(draftPayrollEmployeeResults.payrollPeriodId, period.id),
            eq(draftPayrollEmployeeResults.employeeId, emp.id)
          )
        );

      if (calculatedBreakdown) {
        const fuelAmount = Number(calculatedBreakdown.fuelAllowance || 0);

        const warningsList: string[] = [];
        if (calculatedBreakdown.netSalary < 0 || calculatedBreakdown.isNegativeSalary) {
          warningsList.push('NEGATIVE_NET_SALARY');
        } else if (calculatedBreakdown.netSalary === 0) {
          warningsList.push('ZERO_NET_PAY');
        }
        if (calculatedBreakdown.basicSalary <= 0) {
          warningsList.push('MISSING_BASIC_SALARY');
        }
        if (calculatedBreakdown.lwpDays > 5) {
          warningsList.push('HIGH_LWP_DAYS');
        }
        if (calculatedBreakdown.exceptionFlags.includes('NO_ATTENDANCE_LOGS_FOUND')) {
          warningsList.push('NO_ATTENDANCE_LOGS_FOUND');
        }

        const [draftEmpResult] = await tx
          .insert(draftPayrollEmployeeResults)
          .values({
            id: randomUUID(),
            draftBatchId: activeBatch.id,
            payrollPeriodId: period.id,
            employeeId: emp.id,
            companyId: period.companyId,
            departmentId: emp.departmentId,
            designationId: emp.designationId,
            totalDays: calculatedBreakdown.totalDays,
            workingDays: calculatedBreakdown.workingDays,
            workedDays: calculatedBreakdown.workedDays.toFixed(1),
            paidLeaves: calculatedBreakdown.paidLeaves.toFixed(1),
            lwpDays: calculatedBreakdown.lwpDays.toFixed(1),
            absentDays: calculatedBreakdown.absentDays.toFixed(1),
            basicSalary: calculatedBreakdown.basicSalary.toFixed(2),
            allowancesTotal: calculatedBreakdown.allowancesTotal.toFixed(2),
            hraAllowance: (calculatedBreakdown.hraAllowance || 0).toFixed(2),
            medicalAllowance: (calculatedBreakdown.medicalAllowance || 0).toFixed(2),
            conveyanceAllowance: (calculatedBreakdown.conveyanceAllowance || 0).toFixed(2),
            utilityAllowance: (calculatedBreakdown.utilityAllowance || 0).toFixed(2),
            specialAllowance: (calculatedBreakdown.specialAllowance || 0).toFixed(2),
            otherAllowances: (calculatedBreakdown.otherAllowances || 0).toFixed(2),
            grossSalary: calculatedBreakdown.grossSalary.toFixed(2),
            fuelAllowance: fuelAmount.toFixed(2),
            overtimeNormalHours: calculatedBreakdown.overtimeNormalHours.toFixed(2),
            overtimeRestHours: calculatedBreakdown.overtimeRestHours.toFixed(2),
            overtimeHolidayHours: calculatedBreakdown.overtimeHolidayHours.toFixed(2),
            overtimeAmount: calculatedBreakdown.overtimeAmount.toFixed(2),
            bonusAmount: calculatedBreakdown.bonusAmount.toFixed(2),
            incentiveAmount: calculatedBreakdown.incentiveAmount.toFixed(2),
            commissionAmount: calculatedBreakdown.commissionAmount.toFixed(2),
            arrearsAmount: calculatedBreakdown.arrearsAmount.toFixed(2),
            otherEarnings: calculatedBreakdown.otherEarnings.toFixed(2),
            totalEarnings: calculatedBreakdown.totalEarnings.toFixed(2),
            attendanceDeduction: calculatedBreakdown.attendanceDeduction.toFixed(2),
            lwpDeduction: calculatedBreakdown.lwpDeduction.toFixed(2),
            loanDeduction: calculatedBreakdown.loanDeduction.toFixed(2),
            taxDeduction: calculatedBreakdown.taxDeduction.toFixed(2),
            eobiDeduction: calculatedBreakdown.eobiDeduction.toFixed(2),
            pessiDeduction: calculatedBreakdown.pessiDeduction.toFixed(2),
            otherDeductions: calculatedBreakdown.otherDeductions.toFixed(2),
            totalDeductions: calculatedBreakdown.totalDeductions.toFixed(2),
            netSalary: calculatedBreakdown.netSalary.toFixed(2),
            cashSalaryAllocation: calculatedBreakdown.cashSalaryAllocation.toFixed(2),
            cashSalaryPayable: calculatedBreakdown.cashSalaryPayable.toFixed(2),
            bankTransferPayable: calculatedBreakdown.bankTransferPayable.toFixed(2),
            taxableIncomeBeforeExemption: calculatedBreakdown.taxableIncomeBeforeExemption.toFixed(2),
            approvedTaxExemptAmount: calculatedBreakdown.approvedTaxExemptAmount.toFixed(2),
            finalTaxableIncome: calculatedBreakdown.finalTaxableIncome.toFixed(2),
            eobiEmployerAmount: calculatedBreakdown.eobiEmployerAmount.toFixed(2),
            pessiEmployerAmount: calculatedBreakdown.pessiEmployerAmount.toFixed(2),
            totalEmployerCost: calculatedBreakdown.totalEmployerCost.toFixed(2),
            isNegativeSalary: calculatedBreakdown.isNegativeSalary,
            exceptionFlags: calculatedBreakdown.exceptionFlags.join(' | ') || null,
            warningFlags: warningsList.join(' | ') || null,
            calculationStatus: 'CALCULATED',
          })
          .returning();

        if (calculatedBreakdown.components.length > 0) {
          await tx.insert(draftPayrollComponentResults).values(
            calculatedBreakdown.components.map((c) => ({
              id: randomUUID(),
              draftEmployeeResultId: draftEmpResult.id,
              draftBatchId: activeBatch.id,
              employeeId: emp.id,
              componentId: c.componentId,
              componentCode: c.componentCode,
              componentName: c.componentName,
              componentType: c.componentType,
              calculationBasis: c.calculationBasis,
              quantity: c.quantity.toFixed(2),
              rate: c.rate.toFixed(2),
              amount: c.amount.toFixed(2),
              sourceModule: c.sourceModule,
              sourceRecordId: c.sourceRecordId,
              calculationExplanation: c.calculationExplanation,
            }))
          );
        }
      } else if (calcErrorMessage) {
        await tx.insert(draftPayrollEmployeeResults).values({
          id: randomUUID(),
          draftBatchId: activeBatch.id,
          payrollPeriodId: period.id,
          employeeId: emp.id,
          companyId: period.companyId,
          departmentId: emp.departmentId,
          designationId: emp.designationId,
          totalDays: 30,
          workingDays: 30,
          workedDays: '0.0',
          paidLeaves: '0.0',
          lwpDays: '0.0',
          absentDays: '0.0',
          basicSalary: '0.00',
          allowancesTotal: '0.00',
          grossSalary: '0.00',
          fuelAllowance: '0.00',
          overtimeNormalHours: '0.00',
          overtimeRestHours: '0.00',
          overtimeHolidayHours: '0.00',
          overtimeAmount: '0.00',
          bonusAmount: '0.00',
          incentiveAmount: '0.00',
          commissionAmount: '0.00',
          arrearsAmount: '0.00',
          otherEarnings: '0.00',
          totalEarnings: '0.00',
          attendanceDeduction: '0.00',
          lwpDeduction: '0.00',
          loanDeduction: '0.00',
          taxDeduction: '0.00',
          eobiDeduction: '0.00',
          pessiDeduction: '0.00',
          otherDeductions: '0.00',
          totalDeductions: '0.00',
          netSalary: '0.00',
          cashSalaryAllocation: '0.00',
          cashSalaryPayable: '0.00',
          bankTransferPayable: '0.00',
          taxableIncomeBeforeExemption: '0.00',
          approvedTaxExemptAmount: '0.00',
          finalTaxableIncome: '0.00',
          eobiEmployerAmount: '0.00',
          pessiEmployerAmount: '0.00',
          totalEmployerCost: '0.00',
          isNegativeSalary: false,
          exceptionFlags: `CALCULATION_FAILURE: ${calcErrorMessage}`,
          warningFlags: 'ERROR',
          calculationStatus: 'ERROR',
        });
      }

      const remainingRows = await tx
        .select({
          res: draftPayrollEmployeeResults,
          empCode: employees.employeeId,
        })
        .from(draftPayrollEmployeeResults)
        .innerJoin(employees, eq(draftPayrollEmployeeResults.employeeId, employees.id))
        .where(eq(draftPayrollEmployeeResults.draftBatchId, activeBatch.id));

      const codeMap = new Map<string, string>();
      const remainingList = remainingRows.map((r) => {
        codeMap.set(r.res.employeeId, r.empCode);
        return r.res;
      });

      const totals = recomputeDraftBatchTotals(remainingList, codeMap);

      const [reaggregatedBatch] = await tx
        .update(draftPayrollBatches)
        .set({
          status: totals.status,
          totalEmployees: totals.totalEmployees,
          totalGrossSalary: totals.totalGrossSalary,
          totalAllowances: totals.totalAllowances,
          totalDeductions: totals.totalDeductions,
          totalIncomeTax: totals.totalIncomeTax,
          totalFuelAllowance: totals.totalFuelAllowance,
          totalLoanDeductions: totals.totalLoanDeductions,
          totalEobiEmployee: totals.totalEobiEmployee,
          totalEobiEmployer: totals.totalEobiEmployer,
          totalPessiEmployer: totals.totalPessiEmployer,
          totalNetSalary: totals.totalNetSalary,
          totalCashPayable: totals.totalCashPayable,
          totalBankPayable: totals.totalBankPayable,
          exceptionsCount: totals.exceptionsCount,
          exceptionsSummary: totals.exceptionsSummary,
          updatedAt: now,
        })
        .where(eq(draftPayrollBatches.id, activeBatch.id))
        .returning();

      updatedBatch = reaggregatedBatch;
    }

    return { exclusion: released, batch: updatedBatch };
  });

  if (calculatedBreakdown?.fuelCalculation) {
    try {
      await upsertEmployeeFuelCalculation(period.companyId, calculatedBreakdown.fuelCalculation, {
        isIncludedInPayroll: calculatedBreakdown.fuelCalculation.autoIncludeInPayroll,
      });
    } catch (syncErr) {
      console.warn('Warning syncing fuel calculation after payroll hold release:', syncErr);
    }
  }

  const heldEmployees = await getActiveExclusionsForPeriod(period.id);

  return {
    exclusion: txResult.exclusion,
    batch: txResult.batch,
    heldEmployees,
  };
}
