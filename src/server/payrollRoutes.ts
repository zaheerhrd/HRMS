import { Router } from 'express';
import { randomUUID } from 'crypto';
import { and, asc, desc, eq, gte, ilike, inArray, isNull, lte, or, sql, ne } from 'drizzle-orm';
import * as XLSX from '../utils/excelAdapter.ts';
import { isEmployeeProfileLocked } from '../utils/employeeProfileLock.ts';
import { db } from '../db/index.ts';
import {
  attendanceOvertimeRecords,
  bankSalaryBatches,
  bankSalaryItems,
  cashDisbursementBatches,
  cashDisbursementItems,
  companies,
  dailyAttendance,
  departments,
  designations,
  draftPayrollBatches,
  draftPayrollComponentResults,
  draftPayrollEmployeeResults,
  employeeBankAccounts,
  employeeCategories,
  employeeCompensation,
  employeeEobi,
  employeeIdentityDocuments,
  employeeSalaryComponents,
  employeeTaxInformation,
  employees,
  eobiEmployeeMonthlyContributions,
  eobiEmployerMonthlyContributions,
  eobiRules,
  fiscalYears,
  fuelAllowanceSettings,
  fuelAllocations,
  fuelCalculations,
  fuelRates,
  grades,
  increments,
  leaveApplications,
  leaveTypes,
  locations,
  payrollAdjustments,
  payrollArrears,
  payrollBonuses,
  payrollCommissions,
  payrollComponentResults,
  payrollEmployeeResults,
  payrollIncentives,
  payrollLoanDeductions,
  payrollPeriods,
  payrollProcessingLogs,
  payrollSettings,
  payrollTaxRules,
  payrollTaxSlabs,
  pessiEmployeeMonthlyContributions,
  pessiEmployerMonthlyContributions,
  pessiRules,
  salaryComponents,
  salaryRevisions,
  salarySlips,
  salaryStructureComponents,
  salaryStructures,
  users,
} from '../db/schema.ts';
import { logAudit } from '../middleware/audit.ts';
import { type AuthRequest } from '../middleware/auth.ts';
import { sanitizeUuid, sanitizeString, sanitizeDate } from './utils/sanitize.ts';
import { deduplicateSalarySlips } from '../utils/salarySlipDedup.ts';
import {
  buildAllowancesRegister,
  buildDeductionRegister,
  type PayrollRegisterComponentRow,
  type PayrollRegisterInputRow,
} from '../utils/operationsReports.ts';
import {
  buildEobiRegistrationMap,
  buildMonthlyEobiRows,
  formatEobiReturnTitle,
  getDaysInSalaryMonth,
  normalizeEmployeeLookupKey,
  type EobiRegistrationRecord,
  type MonthlyEobiRowInput,
} from '../utils/eobiReport.ts';
import {
  buildMonthlyPessiRows,
  formatPessiReturnTitle,
  type MonthlyPessiRowInput,
} from '../utils/pessiReport.ts';
import {
  buildEobiPessiHistory,
  formatDisplayDate,
  getDefaultFiscalRange,
  isMonthWithinDateRange,
  type ContributionTypeFilter,
  type HistoryRowInput,
} from '../utils/eobiPessiHistoryReport.ts';
import {
  buildMonthlySalarySummary,
  formatSalaryMonthTitle,
  type SalarySummaryInputRow,
} from '../utils/monthlySalarySummaryReport.ts';
import {
  buildSalaryStructureReport,
  classifyAllowanceBucket,
  computeStructureComponentDefaults,
  createEmptyAllowanceBuckets,
  normalizeLookupId,
  pickBestCompensationRecord,
  resolveEffectiveDepartmentId,
  resolveSalaryStructure,
  type AllowanceBuckets,
  type SalaryStructureInputRow,
} from '../utils/salaryStructureReport.ts';
import {
  buildMonthlyFuelAllowanceReport,
  type FuelAllowanceInputRow,
} from '../utils/fuelAllowanceReport.ts';
import {
  buildFuelAllocationReport,
  type FuelAllocationRawRow,
} from '../utils/fuelAllocationReport.ts';
import {
  buildAnnualSalaryCertificate,
  buildCertificateRefNo,
  formatFiscalYearLabel,
  type CertificateMonthInput,
} from '../utils/annualSalaryCertificateReport.ts';
import {
  calculateEmployeePayroll,
  calculateMonthlyIncomeTax,
  resolveEffectivePaymentMethod,
  runBatchPayrollProcessing,
} from './payrollEngine.ts';
import { reconcilePackageAndProrationBases } from './payrollProrationHelper.ts';
import {
  applyFuelRounding,
  calculatePeriodFuelAllowances,
  calculateSingleEmployeeFuel,
} from './fuelAllowanceEngine.ts';
import { isFuelComponentRef } from './fuelAllowanceHelper.ts';
import {
  getDraftPayrollPrecheck,
  calculateDraftPayrollBatch,
  checkDraftBatchStaleness,
  discardDraftPayrollBatch,
  confirmAndPostDraftPayrollBatch,
  generateDraftPayrollExcel,
  generateDraftPayrollReportHtml,
  getActiveExclusionsForPeriod,
  holdEmployeeInDraftPayroll,
  releaseEmployeePayrollHold,
} from './draftPayrollEngine.ts';
import {
  getPeriodClosingPreflight,
  executeIntegratedPeriodClosing,
} from './services/integratedPeriodClosingService.ts';
import {
  applyPayrollLoanRecoveries,
  revertPayrollLoanRecoveries,
} from './payrollLoanRecoveryService.ts';
import { buildBankTransferWorkbookRows } from '../utils/bankSalarySheetHelper.ts';
import {
  FISCAL_MONTH_SLOTS,
  aggregateYearlyTaxRows,
  getFiscalYearStartYearForMonth,
} from './yearlyTaxReportHelper.ts';
import {
  getBonusArrearsExcludingItemizedAdjustments,
  getGrossEarningsDisplayAmount,
  getOvertimeAmountIncludingItemizedAdjustments,
  isOvertimeComponentRef,
  isTaxComponentRef,
} from '../utils/payrollComponentColumns.ts';
import {
  buildEmployeeAnnualSalaryMatrix,
  formatFiscalYearGroupLabel,
  generateFiscalMonthList,
  getSalaryBasisLabel,
  normalizeSalaryBasis,
  type AnnualSalaryInputRecord,
} from '../utils/employeeAnnualSalaryReport.ts';

export const payrollRouter = Router();

// ==========================================
// 1. PAYROLL DASHBOARD STATS
// ==========================================
payrollRouter.get('/dashboard-stats', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;

    const periodQuery = db
      .select()
      .from(payrollPeriods)
      .where(companyId ? eq(payrollPeriods.companyId, companyId) : sql`TRUE`)
      .orderBy(desc(payrollPeriods.salaryMonth))
      .limit(1);

    const [currentPeriod] = await periodQuery;

    if (!currentPeriod) {
      return res.json({
        period: null,
        metrics: {
          employeeCount: 0,
          grossPayroll: 0,
          totalDeductions: 0,
          netPayroll: 0,
          overtimeCost: 0,
          lwpDeductions: 0,
          taxDeductions: 0,
          eobiTotal: 0,
          pessiTotal: 0,
          pendingApprovals: 0,
          exceptionsCount: 0,
        },
      });
    }

    // Get aggregated metrics for this period
    const [agg] = await db
      .select({
        count: sql<number>`count(*)`,
        totalGross: sql<number>`COALESCE(sum(COALESCE(NULLIF(CAST(${payrollEmployeeResults.totalEarnings} AS NUMERIC), 0), CAST(${payrollEmployeeResults.grossSalary} AS NUMERIC))), 0)`,
        totalDeductions: sql<number>`COALESCE(sum(CAST(${payrollEmployeeResults.totalDeductions} AS NUMERIC)), 0)`,
        totalNet: sql<number>`COALESCE(sum(CAST(${payrollEmployeeResults.netSalary} AS NUMERIC)), 0)`,
        totalOt: sql<number>`COALESCE(sum(CAST(${payrollEmployeeResults.overtimeAmount} AS NUMERIC)), 0)`,
        totalLwp: sql<number>`COALESCE(sum(CAST(${payrollEmployeeResults.lwpDeduction} AS NUMERIC)), 0)`,
        totalTax: sql<number>`COALESCE(sum(CAST(${payrollEmployeeResults.taxDeduction} AS NUMERIC)), 0)`,
        totalEobiEmp: sql<number>`COALESCE(sum(CAST(${payrollEmployeeResults.eobiDeduction} AS NUMERIC)), 0)`,
        totalEobiEmplyr: sql<number>`COALESCE(sum(CAST(${payrollEmployeeResults.eobiEmployerAmount} AS NUMERIC)), 0)`,
        totalPessi: sql<number>`COALESCE(sum(CAST(${payrollEmployeeResults.pessiEmployerAmount} AS NUMERIC)), 0)`,
        exceptions: sql<number>`COALESCE(sum(CASE WHEN ${payrollEmployeeResults.isNegativeSalary} = TRUE OR ${payrollEmployeeResults.exceptionFlags} IS NOT NULL THEN 1 ELSE 0 END), 0)`,
      })
      .from(payrollEmployeeResults)
      .where(eq(payrollEmployeeResults.payrollPeriodId, currentPeriod.id));

    // Count pending payroll inputs
    const [pendingArrears] = await db
      .select({ count: sql<number>`count(*)` })
      .from(payrollArrears)
      .where(and(eq(payrollArrears.companyId, currentPeriod.companyId), eq(payrollArrears.status, 'PENDING')));

    const [pendingBonuses] = await db
      .select({ count: sql<number>`count(*)` })
      .from(payrollBonuses)
      .where(and(eq(payrollBonuses.companyId, currentPeriod.companyId), eq(payrollBonuses.status, 'PENDING')));

    const [pendingAdjustments] = await db
      .select({ count: sql<number>`count(*)` })
      .from(payrollAdjustments)
      .where(and(eq(payrollAdjustments.companyId, currentPeriod.companyId), eq(payrollAdjustments.status, 'PENDING')));

    const pendingCount =
      Number(pendingArrears?.count || 0) +
      Number(pendingBonuses?.count || 0) +
      Number(pendingAdjustments?.count || 0);

    res.json({
      period: currentPeriod,
      metrics: {
        employeeCount: Number(agg?.count || currentPeriod.totalEmployees || 0),
        grossPayroll: Number(agg?.totalGross || currentPeriod.grossPayroll || 0),
        totalDeductions: Number(agg?.totalDeductions || currentPeriod.totalDeductions || 0),
        netPayroll: Number(agg?.totalNet || currentPeriod.netPayroll || 0),
        overtimeCost: Number(agg?.totalOt || 0),
        lwpDeductions: Number(agg?.totalLwp || 0),
        taxDeductions: Number(agg?.totalTax || 0),
        eobiTotal: Number(agg?.totalEobiEmp || 0) + Number(agg?.totalEobiEmplyr || 0),
        pessiTotal: Number(agg?.totalPessi || 0),
        pendingApprovals: pendingCount,
        exceptionsCount: Number(agg?.exceptions || 0),
      },
    });
  } catch (err: any) {
    console.error('Error fetching payroll dashboard stats:', err);
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 2. SALARY COMPONENTS MASTER (SHARED ENTERPRISE-WIDE)
// ==========================================

export async function ensureSalaryComponentsForCompany(targetCompanyId: string) {
  try {
    const [comp] = await db
      .select({ id: companies.id })
      .from(companies)
      .where(eq(companies.id, targetCompanyId))
      .limit(1);
    if (!comp) return;

    // Fetch existing component codes for this company
    const existing = await db
      .select({ componentCode: salaryComponents.componentCode })
      .from(salaryComponents)
      .where(eq(salaryComponents.companyId, targetCompanyId));
    const existingCodes = new Set(existing.map((e) => e.componentCode.toUpperCase().trim()));

    // Fetch master templates from any other company that has components
    const masterComps = await db
      .select()
      .from(salaryComponents)
      .where(ne(salaryComponents.companyId, targetCompanyId));

    const seenCodes = new Set<string>();
    const templatesToCopy: typeof salaryComponents.$inferSelect[] = [];
    for (const m of masterComps) {
      const code = m.componentCode.toUpperCase().trim();
      if (!existingCodes.has(code) && !seenCodes.has(code)) {
        seenCodes.add(code);
        templatesToCopy.push(m);
      }
    }

    if (templatesToCopy.length > 0) {
      for (const t of templatesToCopy) {
        await db.insert(salaryComponents).values({
          id: randomUUID(),
          companyId: targetCompanyId,
          componentCode: t.componentCode,
          componentName: t.componentName,
          componentType: t.componentType,
          calculationMethod: t.calculationMethod,
          percentageBasedOn: t.percentageBasedOn,
          defaultAmount: t.defaultAmount,
          defaultPercentage: t.defaultPercentage,
          formulaRule: t.formulaRule,
          isTaxable: t.isTaxable,
          isRecurring: t.isRecurring,
          inGrossSalary: t.inGrossSalary,
          inNetSalary: t.inNetSalary,
          inOtBase: t.inOtBase,
          inEobiBase: t.inEobiBase,
          inPessiBase: t.inPessiBase,
          isProratable: t.isProratable,
          hasEmployerContribution: t.hasEmployerContribution,
          employerContributionMethod: t.employerContributionMethod,
          employerContributionRate: t.employerContributionRate,
          employerContributionAmount: t.employerContributionAmount,
          employerContributionBasedOn: t.employerContributionBasedOn,
          statutoryWageCeiling: t.statutoryWageCeiling,
          effectiveFrom: t.effectiveFrom,
          effectiveTo: t.effectiveTo,
          status: 'ACTIVE',
          remarks: t.remarks,
        });
      }
    }
  } catch (err) {
    console.warn(`Could not ensure salary components for company ${targetCompanyId}:`, err);
  }
}

payrollRouter.get('/components', async (req: AuthRequest, res) => {
  try {
    const rawCompanyId = req.query.companyId as string | undefined;
    const companyId = sanitizeUuid(rawCompanyId);

    if (companyId) {
      await ensureSalaryComponentsForCompany(companyId);
      const comps = await db
        .select()
        .from(salaryComponents)
        .where(eq(salaryComponents.companyId, companyId))
        .orderBy(salaryComponents.componentType, salaryComponents.componentCode);

      return res.json(comps);
    }

    // When requested without companyId or across all companies:
    // Ensure all active companies have components seeded
    const allActiveCompanies = await db.select({ id: companies.id }).from(companies);
    for (const c of allActiveCompanies) {
      await ensureSalaryComponentsForCompany(c.id);
    }

    const allComps = await db
      .select()
      .from(salaryComponents)
      .orderBy(salaryComponents.componentType, salaryComponents.componentCode);

    // Return distinct set of components by code
    const distinctMap = new Map<string, typeof salaryComponents.$inferSelect>();
    for (const c of allComps) {
      const code = c.componentCode.toUpperCase().trim();
      if (!distinctMap.has(code)) {
        distinctMap.set(code, c);
      }
    }

    res.json(Array.from(distinctMap.values()));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

const safeStr = (v: any, fallback: string | null = null) =>
  v !== null && v !== undefined && v !== '' ? String(v) : fallback;

payrollRouter.post('/components', async (req: AuthRequest, res) => {
  try {
    const {
      companyId,
      shareWithAllCompanies = true,
      componentCode,
      componentName,
      componentType,
      calculationMethod,
      percentageBasedOn,
      defaultAmount,
      defaultPercentage,
      formulaRule,
      isTaxable,
      isRecurring,
      inGrossSalary,
      inNetSalary,
      inOtBase,
      inEobiBase,
      inPessiBase,
      isProratable,
      hasEmployerContribution,
      employerContributionMethod,
      employerContributionRate,
      employerContributionAmount,
      employerContributionBasedOn,
      statutoryWageCeiling,
      effectiveFrom,
      remarks,
    } = req.body;

    const cleanCode = componentCode.toUpperCase().trim();

    // Determine target companies
    let targetCompanyIds: string[] = [];
    if (shareWithAllCompanies) {
      const allComps = await db.select({ id: companies.id }).from(companies);
      targetCompanyIds = allComps.map((c) => c.id);
    } else if (companyId) {
      targetCompanyIds = [companyId];
    } else {
      const [firstC] = await db.select({ id: companies.id }).from(companies).limit(1);
      if (firstC) targetCompanyIds = [firstC.id];
    }

    let primaryInserted: any = null;

    for (const targetCompId of targetCompanyIds) {
      const [existing] = await db
        .select({ id: salaryComponents.id })
        .from(salaryComponents)
        .where(and(eq(salaryComponents.companyId, targetCompId), eq(salaryComponents.componentCode, cleanCode)))
        .limit(1);

      if (!existing) {
        const [inserted] = await db
          .insert(salaryComponents)
          .values({
            id: randomUUID(),
            companyId: targetCompId,
            componentCode: cleanCode,
            componentName,
            componentType,
            calculationMethod: calculationMethod || 'FIXED',
            percentageBasedOn: percentageBasedOn || 'BASIC',
            defaultAmount: safeStr(defaultAmount, '0.00'),
            defaultPercentage: safeStr(defaultPercentage, '0.00'),
            formulaRule,
            isTaxable: isTaxable !== false,
            isRecurring: isRecurring !== false,
            inGrossSalary: inGrossSalary !== false,
            inNetSalary: inNetSalary !== false,
            inOtBase: Boolean(inOtBase),
            inEobiBase: Boolean(inEobiBase),
            inPessiBase: Boolean(inPessiBase),
            isProratable: isProratable !== false,
            hasEmployerContribution: Boolean(hasEmployerContribution),
            employerContributionMethod: employerContributionMethod || 'PERCENTAGE',
            employerContributionRate: safeStr(employerContributionRate, '0.00'),
            employerContributionAmount: safeStr(employerContributionAmount, '0.00'),
            employerContributionBasedOn: employerContributionBasedOn || 'BASIC',
            statutoryWageCeiling: safeStr(statutoryWageCeiling, null),
            effectiveFrom: effectiveFrom || null,
            remarks,
          })
          .returning();

        if (targetCompId === companyId || !primaryInserted) {
          primaryInserted = inserted;
        }

        await logAudit({
          userId: req.user?.id,
          action: 'CREATE',
          module: 'payroll',
          tableName: 'salary_components',
          recordId: inserted.id,
          newState: inserted,
        });
      }
    }

    if (!primaryInserted) {
      const [anyFound] = await db
        .select()
        .from(salaryComponents)
        .where(eq(salaryComponents.componentCode, cleanCode))
        .limit(1);
      primaryInserted = anyFound;
    }

    res.status(201).json(primaryInserted);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

payrollRouter.put('/components/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const {
      componentCode,
      componentName,
      componentType,
      calculationMethod,
      percentageBasedOn,
      defaultAmount,
      defaultPercentage,
      formulaRule,
      isTaxable,
      isRecurring,
      inGrossSalary,
      inNetSalary,
      inOtBase,
      inEobiBase,
      inPessiBase,
      isProratable,
      hasEmployerContribution,
      employerContributionMethod,
      employerContributionRate,
      employerContributionAmount,
      employerContributionBasedOn,
      statutoryWageCeiling,
      effectiveFrom,
      remarks,
      status,
    } = req.body;

    const [existing] = await db
      .select()
      .from(salaryComponents)
      .where(eq(salaryComponents.id, id))
      .limit(1);

    if (!existing) {
      return res.status(404).json({ error: 'Salary component not found' });
    }

    const [updated] = await db
      .update(salaryComponents)
      .set({
        componentCode: componentCode ? componentCode.toUpperCase() : existing.componentCode,
        componentName: componentName || existing.componentName,
        componentType: componentType || existing.componentType,
        calculationMethod: calculationMethod || existing.calculationMethod,
        percentageBasedOn: percentageBasedOn || existing.percentageBasedOn,
        defaultAmount: defaultAmount !== undefined ? safeStr(defaultAmount, '0.00') : existing.defaultAmount,
        defaultPercentage: defaultPercentage !== undefined ? safeStr(defaultPercentage, '0.00') : existing.defaultPercentage,
        formulaRule: formulaRule !== undefined ? formulaRule : existing.formulaRule,
        isTaxable: isTaxable !== undefined ? Boolean(isTaxable) : existing.isTaxable,
        isRecurring: isRecurring !== undefined ? Boolean(isRecurring) : existing.isRecurring,
        inGrossSalary: inGrossSalary !== undefined ? Boolean(inGrossSalary) : existing.inGrossSalary,
        inNetSalary: inNetSalary !== undefined ? Boolean(inNetSalary) : existing.inNetSalary,
        inOtBase: inOtBase !== undefined ? Boolean(inOtBase) : existing.inOtBase,
        inEobiBase: inEobiBase !== undefined ? Boolean(inEobiBase) : existing.inEobiBase,
        inPessiBase: inPessiBase !== undefined ? Boolean(inPessiBase) : existing.inPessiBase,
        isProratable: isProratable !== undefined ? Boolean(isProratable) : existing.isProratable,
        hasEmployerContribution: hasEmployerContribution !== undefined ? Boolean(hasEmployerContribution) : existing.hasEmployerContribution,
        employerContributionMethod: employerContributionMethod || existing.employerContributionMethod,
        employerContributionRate: employerContributionRate !== undefined ? safeStr(employerContributionRate, '0.00') : existing.employerContributionRate,
        employerContributionAmount: employerContributionAmount !== undefined ? safeStr(employerContributionAmount, '0.00') : existing.employerContributionAmount,
        employerContributionBasedOn: employerContributionBasedOn || existing.employerContributionBasedOn,
        statutoryWageCeiling: statutoryWageCeiling !== undefined ? safeStr(statutoryWageCeiling, null) : existing.statutoryWageCeiling,
        effectiveFrom: effectiveFrom || existing.effectiveFrom,
        remarks: remarks !== undefined ? remarks : existing.remarks,
        status: status || existing.status,
        updatedAt: new Date(),
      })
      .where(eq(salaryComponents.id, id))
      .returning();

    await logAudit({
      userId: req.user?.id,
      action: 'UPDATE',
      module: 'payroll',
      tableName: 'salary_components',
      recordId: updated.id,
      previousState: existing,
      newState: updated,
    });

    // Synchronize updates across all legal entities if sharing is active
    if (req.body.shareWithAllCompanies !== false && existing.componentCode) {
      try {
        await db
          .update(salaryComponents)
          .set({
            componentName: componentName || existing.componentName,
            componentType: componentType || existing.componentType,
            calculationMethod: calculationMethod || existing.calculationMethod,
            percentageBasedOn: percentageBasedOn || existing.percentageBasedOn,
            defaultAmount: defaultAmount !== undefined ? safeStr(defaultAmount, '0.00') : existing.defaultAmount,
            defaultPercentage: defaultPercentage !== undefined ? safeStr(defaultPercentage, '0.00') : existing.defaultPercentage,
            formulaRule: formulaRule !== undefined ? formulaRule : existing.formulaRule,
            isTaxable: isTaxable !== undefined ? Boolean(isTaxable) : existing.isTaxable,
            isRecurring: isRecurring !== undefined ? Boolean(isRecurring) : existing.isRecurring,
            inGrossSalary: inGrossSalary !== undefined ? Boolean(inGrossSalary) : existing.inGrossSalary,
            inNetSalary: inNetSalary !== undefined ? Boolean(inNetSalary) : existing.inNetSalary,
            inOtBase: inOtBase !== undefined ? Boolean(inOtBase) : existing.inOtBase,
            inEobiBase: inEobiBase !== undefined ? Boolean(inEobiBase) : existing.inEobiBase,
            inPessiBase: inPessiBase !== undefined ? Boolean(inPessiBase) : existing.inPessiBase,
            isProratable: isProratable !== undefined ? Boolean(isProratable) : existing.isProratable,
            hasEmployerContribution: hasEmployerContribution !== undefined ? Boolean(hasEmployerContribution) : existing.hasEmployerContribution,
            employerContributionMethod: employerContributionMethod || existing.employerContributionMethod,
            employerContributionRate: employerContributionRate !== undefined ? safeStr(employerContributionRate, '0.00') : existing.employerContributionRate,
            employerContributionAmount: employerContributionAmount !== undefined ? safeStr(employerContributionAmount, '0.00') : existing.employerContributionAmount,
            employerContributionBasedOn: employerContributionBasedOn || existing.employerContributionBasedOn,
            statutoryWageCeiling: statutoryWageCeiling !== undefined ? safeStr(statutoryWageCeiling, null) : existing.statutoryWageCeiling,
            effectiveFrom: effectiveFrom || existing.effectiveFrom,
            remarks: remarks !== undefined ? remarks : existing.remarks,
            status: status || existing.status,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(salaryComponents.componentCode, existing.componentCode),
              ne(salaryComponents.id, id)
            )
          );
      } catch (syncErr) {
        console.warn('Could not sync component update to other companies:', syncErr);
      }
    }

    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

payrollRouter.delete('/components/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;

    // Check if in use in salary structure components
    const structUse = await db
      .select()
      .from(salaryStructureComponents)
      .where(eq(salaryStructureComponents.componentId, id))
      .limit(1);

    if (structUse.length > 0) {
      return res.status(400).json({
        error: 'Cannot delete salary component because it is attached to one or more salary structures.',
      });
    }

    // Check if in use in employee compensation
    const empUse = await db
      .select()
      .from(employeeSalaryComponents)
      .where(eq(employeeSalaryComponents.componentId, id))
      .limit(1);

    if (empUse.length > 0) {
      return res.status(400).json({
        error: 'Cannot delete salary component because it is assigned to one or more employee salaries.',
      });
    }

    await db.delete(salaryComponents).where(eq(salaryComponents.id, id));
    res.json({ message: 'Salary component deleted successfully' });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// ==========================================
// 3. SALARY STRUCTURES
// ==========================================
payrollRouter.get('/structures', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;

    const structs = await db
      .select({
        structure: salaryStructures,
        grade: grades,
      })
      .from(salaryStructures)
      .leftJoin(grades, eq(salaryStructures.gradeId, grades.id))
      .where(companyId ? or(eq(salaryStructures.companyId, companyId), isNull(salaryStructures.companyId)) : sql`TRUE`)
      .orderBy(salaryStructures.structureCode);

    // Fetch components for each structure
    const results = await Promise.all(
      structs.map(async (s) => {
        const comps = await db
          .select({
            link: salaryStructureComponents,
            component: salaryComponents,
          })
          .from(salaryStructureComponents)
          .innerJoin(salaryComponents, eq(salaryStructureComponents.componentId, salaryComponents.id))
          .where(eq(salaryStructureComponents.salaryStructureId, s.structure.id))
          .orderBy(salaryStructureComponents.sortOrder);

        return {
          ...s.structure,
          gradeName: s.grade?.gradeName || null,
          components: comps,
        };
      })
    );

    res.json(results);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

payrollRouter.post('/structures', async (req: AuthRequest, res) => {
  try {
    const { companyId, structureCode, structureName, description, gradeId, components } = req.body;

    const [inserted] = await db
      .insert(salaryStructures)
      .values({
        companyId: sanitizeUuid(companyId),
        structureCode: structureCode.toUpperCase().trim(),
        structureName: structureName.trim(),
        description: sanitizeString(description),
        gradeId: sanitizeUuid(gradeId),
      })
      .returning();

    if (components && Array.isArray(components)) {
      for (let i = 0; i < components.length; i++) {
        const c = components[i];
        let calcType = c.calculationType || 'FIXED';
        const [comp] = await db
          .select()
          .from(salaryComponents)
          .where(eq(salaryComponents.id, c.componentId))
          .limit(1);

        if (comp && (comp.calculationMethod === 'FIXED' || Number(c.defaultValue || 0) > 100)) {
          calcType = 'FIXED';
        }

        await db.insert(salaryStructureComponents).values({
          salaryStructureId: inserted.id,
          componentId: c.componentId,
          calculationType: calcType,
          defaultValue: (c.defaultValue || 0).toString(),
          employerContributionValue: (c.employerContributionValue !== undefined && c.employerContributionValue !== null)
            ? c.employerContributionValue.toString()
            : (comp?.employerContributionAmount || comp?.employerContributionRate || '0.00'),
          isMandatory: c.isMandatory !== false,
          sortOrder: i + 1,
        });
      }
    }

    res.status(201).json(inserted);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

payrollRouter.put('/structures/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { structureCode, structureName, description, gradeId, status, components } = req.body;

    const [existing] = await db
      .select()
      .from(salaryStructures)
      .where(eq(salaryStructures.id, id))
      .limit(1);

    if (!existing) {
      return res.status(404).json({ error: 'Salary structure not found' });
    }

    const [updated] = await db
      .update(salaryStructures)
      .set({
        companyId: req.body.companyId !== undefined ? sanitizeUuid(req.body.companyId, existing.companyId) : existing.companyId,
        structureCode: structureCode ? structureCode.toUpperCase().trim() : existing.structureCode,
        structureName: structureName ? structureName.trim() : existing.structureName,
        description: description !== undefined ? sanitizeString(description, existing.description) : existing.description,
        gradeId: gradeId !== undefined ? sanitizeUuid(gradeId, existing.gradeId) : existing.gradeId,
        status: status || existing.status,
        updatedAt: new Date(),
      })
      .where(eq(salaryStructures.id, id))
      .returning();

    if (components && Array.isArray(components)) {
      // Replace components for this structure
      await db
        .delete(salaryStructureComponents)
        .where(eq(salaryStructureComponents.salaryStructureId, id));

      for (let i = 0; i < components.length; i++) {
        const c = components[i];
        let calcType = c.calculationType || 'FIXED';
        const [comp] = await db
          .select()
          .from(salaryComponents)
          .where(eq(salaryComponents.id, c.componentId))
          .limit(1);

        if (comp && (comp.calculationMethod === 'FIXED' || Number(c.defaultValue || 0) > 100)) {
          calcType = 'FIXED';
        }

        await db.insert(salaryStructureComponents).values({
          salaryStructureId: id,
          componentId: c.componentId,
          calculationType: calcType,
          defaultValue: (c.defaultValue || 0).toString(),
          employerContributionValue: (c.employerContributionValue !== undefined && c.employerContributionValue !== null)
            ? c.employerContributionValue.toString()
            : (comp?.employerContributionAmount || comp?.employerContributionRate || '0.00'),
          isMandatory: c.isMandatory !== false,
          sortOrder: i + 1,
        });
      }
    }

    await logAudit({
      userId: req.user?.id,
      action: 'UPDATE',
      module: 'payroll',
      tableName: 'salary_structures',
      recordId: updated.id,
      previousState: existing,
      newState: updated,
    });

    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

payrollRouter.delete('/structures/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;

    // Check if in use by employee compensation
    const inUse = await db
      .select()
      .from(employeeCompensation)
      .where(eq(employeeCompensation.salaryStructureId, id))
      .limit(1);

    if (inUse.length > 0) {
      return res.status(400).json({
        error: 'Cannot delete salary structure because it is actively assigned to one or more employee salary packages.',
      });
    }

    await db.delete(salaryStructureComponents).where(eq(salaryStructureComponents.salaryStructureId, id));
    await db.delete(salaryStructures).where(eq(salaryStructures.id, id));

    res.json({ message: 'Salary structure deleted successfully' });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// ==========================================
// 4. EMPLOYEE SALARIES / COMPENSATION
// ==========================================
payrollRouter.get('/compensation', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;
    const employeeId = req.query.employeeId as string | undefined;
    const includeInactive = String(req.query.includeInactive || '').toLowerCase() === 'true';

    const whereConditions = [eq(employeeCompensation.isCurrent, true)];
    if (companyId) whereConditions.push(eq(employeeCompensation.companyId, companyId));
    if (employeeId) whereConditions.push(eq(employeeCompensation.employeeId, employeeId));

    const records = await db
      .select({
        comp: employeeCompensation,
        employee: employees,
        department: departments,
        designation: designations,
        structure: salaryStructures,
      })
      .from(employeeCompensation)
      .innerJoin(employees, eq(employeeCompensation.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(salaryStructures, eq(employeeCompensation.salaryStructureId, salaryStructures.id))
      .where(and(...whereConditions))
      .orderBy(employees.employeeId);

    const visibleRecords =
      employeeId || includeInactive
        ? records
        : records.filter((r) => !isEmployeeProfileLocked(r.employee));

    // Attach itemized components
    const results = await Promise.all(
      visibleRecords.map(async (r) => {
        const itemized = await db
          .select({
            link: employeeSalaryComponents,
            component: salaryComponents,
          })
          .from(employeeSalaryComponents)
          .innerJoin(salaryComponents, eq(employeeSalaryComponents.componentId, salaryComponents.id))
          .where(eq(employeeSalaryComponents.compensationId, r.comp.id));

        return {
          ...r.comp,
          paymentMethod: resolveEffectivePaymentMethod(r.comp, r.employee),
          employeeCode: r.employee.employeeId,
          employeeName: r.employee.fullName,
          employeeStatus: r.employee.status,
          employmentStatus: r.employee.employmentStatus,
          departmentName: r.department?.departmentName || '—',
          designationTitle: r.designation?.designationName || '—',
          structureName: r.structure?.structureName || 'Custom Direct',
          isOvertimeEligible: Boolean(r.comp.isOvertimeEligible ?? r.employee.isOvertimeEligible),
          components: itemized.filter((item) => item.component.componentCode !== 'GROSS'),
        };
      })
    );

    res.json(results);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Create or update employee compensation (Preserving full history with effective dates)
payrollRouter.post('/compensation', async (req: AuthRequest, res) => {
  try {
    const {
      employeeId,
      companyId,
      salaryStructureId,
      basicSalary,
      grossSalary,
      paymentMethod,
      cashSalaryAllocation,
      taxExemptCashAllocation,
      isTaxExemptionApproved,
      taxExemptionApprovalRef,
      taxExemptionLegalBasis,
      isOvertimeEligible,
      effectiveFrom,
      currency,
      paymentFrequency,
      remarks,
      components,
    } = req.body;

    const parsedCashAlloc = Math.max(0, Number(cashSalaryAllocation || 0));
    let parsedTaxExempt = Math.max(0, Number(taxExemptCashAllocation || 0));
    let approvedTaxExempt = Boolean(isTaxExemptionApproved);
    const parsedOtEligible = Boolean(isOvertimeEligible);

    // Determine payment method label before applying split-specific tax exemption defaults
    const finalPaymentMethod = paymentMethod || (parsedCashAlloc > 0 ? 'SPLIT' : 'ONLINE_TRANSFER');

    const normalizedCashAlloc = finalPaymentMethod === 'ONLINE_TRANSFER' || finalPaymentMethod === 'CROSS_CHEQUE' ? 0 : parsedCashAlloc;
    if (finalPaymentMethod === 'ONLINE_TRANSFER' || finalPaymentMethod === 'CROSS_CHEQUE') {
      parsedTaxExempt = 0;
      approvedTaxExempt = false;
    } else if (finalPaymentMethod === 'SPLIT' && normalizedCashAlloc > 0 && parsedTaxExempt === 0) {
      // If user configured split cash salary allocation and left tax-exempt allocation at 0, default to cash allocation
      parsedTaxExempt = normalizedCashAlloc;
      approvedTaxExempt = true;
    }

    // Fetch salary component definitions upfront so we can reconcile gross & proration overrides accurately
    const allSalaryComponents =
      components && Array.isArray(components) && components.length > 0
        ? await db.select().from(salaryComponents)
        : [];
    const compDefMap = new Map(allSalaryComponents.map((sc) => [sc.id, sc]));

    let effectiveBasic = Math.max(0, Number(basicSalary || 0));
    let effectiveGross = Math.max(0, Number(grossSalary || 0));

    if (components && Array.isArray(components) && components.length > 0) {
      const earningInputs = components
        .map((c: any) => {
          const def = compDefMap.get(c.componentId);
          if (!def) return null;
          if (def.componentCode === 'BASIC') {
            effectiveBasic = Math.max(0, Number(c.amount ?? effectiveBasic));
            return null;
          }
          if (def.componentCode === 'GROSS' || def.componentType !== 'EARNING') return null;
          return {
            componentCode: def.componentCode,
            componentName: def.componentName,
            amount: Number(c.amount) || 0,
            inGrossSalary: def.inGrossSalary,
            isTaxable: def.isTaxable,
            isRecurring: def.isRecurring,
            isProratable: c.isProratable !== undefined && c.isProratable !== null ? Boolean(c.isProratable) : def.isProratable,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      const reconciled = reconcilePackageAndProrationBases({
        recordedGrossSalary: effectiveGross,
        basicSalary: effectiveBasic,
        earningComponents: earningInputs,
      });
      effectiveGross = reconciled.effectiveGrossSalary;
    }

    // Validate cash allocation does not exceed gross salary as preliminary sanity check
    if (normalizedCashAlloc > effectiveGross) {
      return res.status(400).json({
        error: `Cash Salary Allocation (Rs. ${normalizedCashAlloc.toLocaleString()}) cannot exceed Contracted Gross Salary (Rs. ${effectiveGross.toLocaleString()}).`,
      });
    }

    // 1. Close out previous current compensation record by setting effectiveTo
    await db
      .update(employeeCompensation)
      .set({
        isCurrent: false,
        effectiveTo: effectiveFrom,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(employeeCompensation.employeeId, employeeId),
          eq(employeeCompensation.isCurrent, true)
        )
      );

    // 2. Insert new compensation record
    const [inserted] = await db
      .insert(employeeCompensation)
      .values({
        employeeId,
        companyId,
        salaryStructureId: salaryStructureId || null,
        basicSalary: effectiveBasic.toFixed(2),
        grossSalary: effectiveGross.toFixed(2),
        currency: currency || 'PKR',
        paymentFrequency: paymentFrequency || 'MONTHLY',
        paymentMethod: finalPaymentMethod,
        cashSalaryAllocation: normalizedCashAlloc.toFixed(2),
        taxExemptCashAllocation: parsedTaxExempt.toFixed(2),
        isTaxExemptionApproved: approvedTaxExempt,
        taxExemptionApprovalRef: taxExemptionApprovalRef?.trim() || null,
        taxExemptionLegalBasis: taxExemptionLegalBasis?.trim() || null,
        effectiveFrom,
        isCurrent: true,
        isOvertimeEligible: parsedOtEligible,
        status: 'ACTIVE',
        remarks,
        createdBy: req.user?.id || null,
      })
      .returning();

    // Sync overtime entitlement & payment method to employee master
    const employeePayMethod =
      finalPaymentMethod === 'CASH'
        ? 'CASH'
        : finalPaymentMethod === 'CROSS_CHEQUE'
        ? 'CROSS_CHEQUE'
        : 'ONLINE_TRANSFER';

    await db
      .update(employees)
      .set({
        ...(isOvertimeEligible !== undefined ? { isOvertimeEligible: parsedOtEligible } : {}),
        salaryPaymentMethod: employeePayMethod,
        updatedAt: new Date(),
      })
      .where(eq(employees.id, employeeId));

    // 3. Save assigned component details
    if (components && Array.isArray(components) && components.length > 0) {
      for (const c of components) {
        const compDef = compDefMap.get(c.componentId);
        if (compDef && compDef.componentCode === 'GROSS') {
          continue;
        }
        await db.insert(employeeSalaryComponents).values({
          compensationId: inserted.id,
          componentId: c.componentId,
          amount: Number(c.amount).toFixed(2),
          employerAmount: c.employerAmount !== undefined ? Number(c.employerAmount).toFixed(2) : '0.00',
          isProratable:
            c.isProratable !== undefined && c.isProratable !== null
              ? Boolean(c.isProratable)
              : null,
          isActive: true,
        });
      }
    }

    await logAudit({
      userId: req.user?.id,
      action: 'CREATE',
      module: 'payroll',
      tableName: 'employee_compensation',
      recordId: inserted.id,
      newState: inserted,
    });

    res.status(201).json(inserted);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// ==========================================
// 5. SALARY REVISIONS & INCREMENTS
// ==========================================
payrollRouter.get('/revisions', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;

    const list = await db
      .select({
        revision: salaryRevisions,
        employee: employees,
        department: departments,
        designation: designations,
      })
      .from(salaryRevisions)
      .innerJoin(employees, eq(salaryRevisions.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .where(companyId ? eq(salaryRevisions.companyId, companyId) : sql`TRUE`)
      .orderBy(desc(salaryRevisions.createdAt));

    res.json(
      list.map((l) => ({
        ...l.revision,
        employeeCode: l.employee.employeeId,
        employeeName: l.employee.fullName,
        departmentName: l.department?.departmentName || '—',
        designationTitle: l.designation?.designationName || '—',
      }))
    );
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

payrollRouter.post('/revisions', async (req: AuthRequest, res) => {
  try {
    const {
      employeeId,
      companyId,
      previousBasic,
      newBasic,
      previousGross,
      newGross,
      previousCashAllocation,
      newCashAllocation,
      previousTaxExemptCash,
      newTaxExemptCash,
      isTaxExemptionApproved,
      taxExemptionApprovalRef,
      taxExemptionLegalBasis,
      previousStructureId,
      newStructureId,
      effectiveDate,
      revisionType,
      reason,
      supportingDocumentUrl,
      remarks,
    } = req.body;

    const revisionNumber = `REV-${Date.now().toString().slice(-6)}`;

    const [inserted] = await db
      .insert(salaryRevisions)
      .values({
        revisionNumber,
        employeeId,
        companyId,
        previousBasic: Number(previousBasic).toFixed(2),
        newBasic: Number(newBasic).toFixed(2),
        previousGross: Number(previousGross).toFixed(2),
        newGross: Number(newGross).toFixed(2),
        previousCashAllocation: Number(previousCashAllocation || 0).toFixed(2),
        newCashAllocation: Number(newCashAllocation || 0).toFixed(2),
        previousTaxExemptCash: Number(previousTaxExemptCash || 0).toFixed(2),
        newTaxExemptCash: Number(newTaxExemptCash || 0).toFixed(2),
        isTaxExemptionApproved: Boolean(isTaxExemptionApproved),
        taxExemptionApprovalRef: taxExemptionApprovalRef?.trim() || null,
        taxExemptionLegalBasis: taxExemptionLegalBasis?.trim() || null,
        previousStructureId: previousStructureId || null,
        newStructureId: newStructureId || null,
        effectiveDate,
        revisionType: revisionType || 'ANNUAL',
        reason,
        recommendedBy: req.user?.id || null,
        supportingDocumentUrl,
        remarks,
        status: 'PENDING',
      })
      .returning();

    res.status(201).json(inserted);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

payrollRouter.post('/revisions/:id/approve', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;

    const [rev] = await db.select().from(salaryRevisions).where(eq(salaryRevisions.id, id));
    if (!rev) return res.status(404).json({ error: 'Revision not found' });

    const [currComp] = await db
      .select()
      .from(employeeCompensation)
      .where(
        and(
          eq(employeeCompensation.employeeId, rev.employeeId),
          eq(employeeCompensation.isCurrent, true)
        )
      )
      .limit(1);

    const [empRow] = await db
      .select({ salaryPaymentMethod: employees.salaryPaymentMethod })
      .from(employees)
      .where(eq(employees.id, rev.employeeId))
      .limit(1);

    const preservedMethod = resolveEffectivePaymentMethod(currComp, empRow);

    // Apply the revision to Employee Compensation
    await db
      .update(employeeCompensation)
      .set({
        isCurrent: false,
        effectiveTo: rev.effectiveDate,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(employeeCompensation.employeeId, rev.employeeId),
          eq(employeeCompensation.isCurrent, true)
        )
      );

    const newCash = Number(rev.newCashAllocation || 0);
    const revPaymentMethod =
      preservedMethod === 'CASH' && newCash === 0
        ? 'CASH'
        : preservedMethod === 'CROSS_CHEQUE' && newCash === 0
        ? 'CROSS_CHEQUE'
        : newCash > 0
        ? (preservedMethod === 'CASH' && newCash >= Number(rev.newGross || 0) ? 'CASH' : 'SPLIT')
        : preservedMethod;

    await db.insert(employeeCompensation).values({
      employeeId: rev.employeeId,
      companyId: rev.companyId,
      salaryStructureId: rev.newStructureId || null,
      basicSalary: rev.newBasic,
      grossSalary: rev.newGross,
      cashSalaryAllocation: (rev.newCashAllocation || '0.00'),
      taxExemptCashAllocation: (rev.newTaxExemptCash || '0.00'),
      isTaxExemptionApproved: Boolean(rev.isTaxExemptionApproved),
      taxExemptionApprovalRef: rev.taxExemptionApprovalRef || null,
      taxExemptionLegalBasis: rev.taxExemptionLegalBasis || null,
      paymentMethod: revPaymentMethod,
      isOvertimeEligible: currComp ? Boolean(currComp.isOvertimeEligible) : false,
      effectiveFrom: rev.effectiveDate,
      isCurrent: true,
      status: 'ACTIVE',
      remarks: `Applied from Revision ${rev.revisionNumber}: ${rev.reason}`,
      createdBy: req.user?.id || null,
    });

    // Mark revision as approved and applied
    const [updated] = await db
      .update(salaryRevisions)
      .set({
        status: 'APPROVED',
        approvedBy: req.user?.id || null,
        approvalDate: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(salaryRevisions.id, id))
      .returning();

    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Increments (Bulk or Single)
payrollRouter.get('/increments', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;

    const list = await db
      .select({
        inc: increments,
        employee: employees,
        department: departments,
        designation: designations,
      })
      .from(increments)
      .innerJoin(employees, eq(increments.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .where(companyId ? eq(increments.companyId, companyId) : sql`TRUE`)
      .orderBy(desc(increments.createdAt));

    res.json(
      list.map((l) => ({
        ...l.inc,
        employeeCode: l.employee.employeeId,
        employeeName: l.employee.fullName,
        departmentName: l.department?.departmentName || '—',
        designationTitle: l.designation?.designationName || '—',
      }))
    );
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

payrollRouter.post('/increments', async (req: AuthRequest, res) => {
  try {
    const { items } = req.body; // Array of increment requests for bulk or single

    if (!items || !Array.isArray(items)) {
      return res.status(400).json({ error: 'Expected items array' });
    }

    const insertedList = [];
    for (const item of items) {
      const incNumber = `INC-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 100)}`;
      const [ins] = await db
        .insert(increments)
        .values({
          incrementNumber: incNumber,
          employeeId: item.employeeId,
          companyId: item.companyId,
          currentSalary: Number(item.currentSalary).toFixed(2),
          incrementAmount: Number(item.incrementAmount).toFixed(2),
          incrementPercentage: Number(item.incrementPercentage).toFixed(2),
          revisedSalary: Number(item.revisedSalary).toFixed(2),
          effectiveDate: item.effectiveDate,
          reason: item.reason,
          recommendedBy: req.user?.id || null,
          status: 'PENDING',
        })
        .returning();
      insertedList.push(ins);
    }

    res.status(201).json(insertedList);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

payrollRouter.post('/increments/:id/approve', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const [inc] = await db.select().from(increments).where(eq(increments.id, id));
    if (!inc) return res.status(404).json({ error: 'Increment not found' });

    // Fetch existing compensation to revise
    const [currComp] = await db
      .select()
      .from(employeeCompensation)
      .where(
        and(
          eq(employeeCompensation.employeeId, inc.employeeId),
          eq(employeeCompensation.isCurrent, true)
        )
      );

    if (currComp) {
      await db
        .update(employeeCompensation)
        .set({
          isCurrent: false,
          effectiveTo: inc.effectiveDate,
          updatedAt: new Date(),
        })
        .where(eq(employeeCompensation.id, currComp.id));

      const newGross = Number(inc.revisedSalary);
      const ratio = newGross / Number(currComp.grossSalary);
      const newBasic = Math.round(Number(currComp.basicSalary) * ratio * 100) / 100;

      await db.insert(employeeCompensation).values({
        employeeId: inc.employeeId,
        companyId: inc.companyId,
        salaryStructureId: currComp.salaryStructureId,
        basicSalary: newBasic.toFixed(2),
        grossSalary: newGross.toFixed(2),
        currency: currComp.currency || 'PKR',
        paymentFrequency: currComp.paymentFrequency || 'MONTHLY',
        paymentMethod: currComp.paymentMethod || 'ONLINE_TRANSFER',
        cashSalaryAllocation: currComp.cashSalaryAllocation || '0.00',
        taxExemptCashAllocation: currComp.taxExemptCashAllocation || '0.00',
        isTaxExemptionApproved: Boolean(currComp.isTaxExemptionApproved),
        taxExemptionApprovalRef: currComp.taxExemptionApprovalRef || null,
        taxExemptionLegalBasis: currComp.taxExemptionLegalBasis || null,
        isOvertimeEligible: Boolean(currComp.isOvertimeEligible),
        effectiveFrom: inc.effectiveDate,
        isCurrent: true,
        status: 'ACTIVE',
        remarks: `Increment ${inc.incrementNumber}: +${inc.incrementPercentage}% (${inc.reason})`,
        createdBy: req.user?.id || null,
      });
    }

    const [updated] = await db
      .update(increments)
      .set({
        status: 'APPROVED',
        approvedBy: req.user?.id || null,
        updatedAt: new Date(),
      })
      .where(eq(increments.id, id))
      .returning();

    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 6. ARREARS, BONUSES, INCENTIVES, COMMISSIONS
// ==========================================
payrollRouter.get('/arrears', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;

    const list = await db
      .select({
        arr: payrollArrears,
        employee: employees,
        department: departments,
      })
      .from(payrollArrears)
      .innerJoin(employees, eq(payrollArrears.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(companyId ? eq(payrollArrears.companyId, companyId) : sql`TRUE`)
      .orderBy(desc(payrollArrears.createdAt));

    res.json(
      list.map((l) => ({
        ...l.arr,
        employeeCode: l.employee.employeeId,
        employeeName: l.employee.fullName,
        departmentName: l.department?.departmentName || '—',
      }))
    );
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

payrollRouter.post('/arrears', async (req: AuthRequest, res) => {
  try {
    const {
      employeeId,
      companyId,
      payrollPeriodId,
      arrearType,
      fromDate,
      toDate,
      previousAmount,
      revisedAmount,
      reason,
      remarks,
    } = req.body;

    const diff = Number(revisedAmount) - Number(previousAmount);
    const arrearNumber = `ARR-${Date.now().toString().slice(-6)}`;

    const [inserted] = await db
      .insert(payrollArrears)
      .values({
        arrearNumber,
        employeeId,
        companyId,
        payrollPeriodId: payrollPeriodId || null,
        arrearType: arrearType || 'BACKDATED_INCREMENT',
        fromDate,
        toDate,
        previousAmount: Number(previousAmount).toFixed(2),
        revisedAmount: Number(revisedAmount).toFixed(2),
        difference: diff.toFixed(2),
        arrearAmount: diff.toFixed(2),
        reason,
        remarks,
        status: 'APPROVED', // Default approved for direct inclusion in next payroll run
        approvedBy: req.user?.id || null,
      })
      .returning();

    res.status(201).json(inserted);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

payrollRouter.get('/bonuses', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;

    const list = await db
      .select({
        bonus: payrollBonuses,
        employee: employees,
      })
      .from(payrollBonuses)
      .leftJoin(employees, eq(payrollBonuses.employeeId, employees.id))
      .where(companyId ? eq(payrollBonuses.companyId, companyId) : sql`TRUE`)
      .orderBy(desc(payrollBonuses.createdAt));

    res.json(
      list.map((l) => ({
        ...l.bonus,
        employeeCode: l.employee?.employeeId || 'All Staff',
        employeeName: l.employee?.fullName || 'General Workforce',
      }))
    );
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

payrollRouter.post('/bonuses', async (req: AuthRequest, res) => {
  try {
    const {
      bonusName,
      bonusType,
      companyId,
      employeeId,
      calculationBasis,
      percentage,
      amount,
      effectivePeriod,
      reason,
      remarks,
    } = req.body;

    const bonusCode = `BNS-${Date.now().toString().slice(-6)}`;

    const [inserted] = await db
      .insert(payrollBonuses)
      .values({
        bonusCode,
        bonusName,
        bonusType: bonusType || 'PERFORMANCE',
        companyId,
        employeeId: employeeId || null,
        calculationBasis: calculationBasis || 'FIXED',
        percentage: (percentage || 0).toString(),
        amount: Number(amount).toFixed(2),
        effectivePeriod,
        reason,
        remarks,
        status: 'APPROVED',
        approvedBy: req.user?.id || null,
      })
      .returning();

    res.status(201).json(inserted);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

payrollRouter.get('/incentives', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;

    const list = await db
      .select({
        inc: payrollIncentives,
        employee: employees,
      })
      .from(payrollIncentives)
      .innerJoin(employees, eq(payrollIncentives.employeeId, employees.id))
      .where(companyId ? eq(payrollIncentives.companyId, companyId) : sql`TRUE`)
      .orderBy(desc(payrollIncentives.createdAt));

    res.json(
      list.map((l) => ({
        ...l.inc,
        employeeCode: l.employee.employeeId,
        employeeName: l.employee.fullName,
      }))
    );
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

payrollRouter.post('/incentives', async (req: AuthRequest, res) => {
  try {
    const {
      employeeId,
      companyId,
      incentiveScheme,
      targetValue,
      achievementValue,
      calculationRule,
      incentiveAmount,
      remarks,
    } = req.body;

    const incentiveNumber = `INC-${Date.now().toString().slice(-6)}`;

    const [inserted] = await db
      .insert(payrollIncentives)
      .values({
        incentiveNumber,
        employeeId,
        companyId,
        incentiveScheme,
        targetValue: (targetValue || 0).toString(),
        achievementValue: (achievementValue || 0).toString(),
        calculationRule,
        incentiveAmount: Number(incentiveAmount).toFixed(2),
        remarks,
        status: 'APPROVED',
        approvedBy: req.user?.id || null,
      })
      .returning();

    res.status(201).json(inserted);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

payrollRouter.get('/commissions', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;

    const list = await db
      .select({
        com: payrollCommissions,
        employee: employees,
      })
      .from(payrollCommissions)
      .innerJoin(employees, eq(payrollCommissions.employeeId, employees.id))
      .where(companyId ? eq(payrollCommissions.companyId, companyId) : sql`TRUE`)
      .orderBy(desc(payrollCommissions.createdAt));

    res.json(
      list.map((l) => ({
        ...l.com,
        employeeCode: l.employee.employeeId,
        employeeName: l.employee.fullName,
      }))
    );
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

payrollRouter.post('/commissions', async (req: AuthRequest, res) => {
  try {
    const {
      employeeId,
      companyId,
      commissionType,
      calculationBasis,
      salesReference,
      commissionRate,
      commissionAmount,
      period,
      remarks,
    } = req.body;

    const commissionNumber = `COM-${Date.now().toString().slice(-6)}`;

    const [inserted] = await db
      .insert(payrollCommissions)
      .values({
        commissionNumber,
        employeeId,
        companyId,
        commissionType: commissionType || 'SALES',
        calculationBasis: calculationBasis || 'PERCENTAGE_OF_SALES',
        salesReference,
        commissionRate: (commissionRate || 0).toString(),
        commissionAmount: Number(commissionAmount).toFixed(2),
        period,
        remarks,
        status: 'APPROVED',
        approvedBy: req.user?.id || null,
      })
      .returning();

    res.status(201).json(inserted);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// ==========================================
// 7. LOANS & ADVANCES SCHEDULE INTEGRATION
// ==========================================
payrollRouter.get('/loans', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;

    const list = await db
      .select({
        loan: payrollLoanDeductions,
        employee: employees,
        department: departments,
      })
      .from(payrollLoanDeductions)
      .innerJoin(employees, eq(payrollLoanDeductions.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(companyId ? eq(payrollLoanDeductions.companyId, companyId) : sql`TRUE`)
      .orderBy(desc(payrollLoanDeductions.createdAt));

    res.json(
      list.map((l) => ({
        ...l.loan,
        employeeCode: l.employee.employeeId,
        employeeName: l.employee.fullName,
        departmentName: l.department?.departmentName || '—',
      }))
    );
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

payrollRouter.post('/loans', async (req: AuthRequest, res) => {
  try {
    const { employeeId, companyId, loanReference, deductionType, installmentAmount, deductionMonth, remainingBalance, remarks } =
      req.body;

    const [inserted] = await db
      .insert(payrollLoanDeductions)
      .values({
        employeeId,
        companyId,
        loanReference,
        deductionType: deductionType || 'LOAN',
        installmentAmount: Number(installmentAmount).toFixed(2),
        deductionMonth,
        remainingBalance: Number(remainingBalance).toFixed(2),
        remarks,
        status: 'PENDING',
      })
      .returning();

    res.status(201).json(inserted);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// ==========================================
// 8. TAX ENGINE, EOBI, PESSI CONFIGURATION
// ==========================================
payrollRouter.get('/tax/rules', async (req: AuthRequest, res) => {
  try {
    const rules = await db.select().from(payrollTaxRules).orderBy(desc(payrollTaxRules.startDate));
    const results = await Promise.all(
      rules.map(async (r) => {
        const slabs = await db
          .select()
          .from(payrollTaxSlabs)
          .where(eq(payrollTaxSlabs.taxRuleId, r.id))
          .orderBy(payrollTaxSlabs.slabOrder);

        return {
          ...r,
          slabs,
        };
      })
    );

    res.json(results);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

payrollRouter.post('/tax/rules', async (req: AuthRequest, res) => {
  try {
    const {
      taxYearCode,
      description,
      startDate,
      endDate,
      effectiveFrom,
      effectiveTo,
      isActive = false,
      slabs = [],
    } = req.body;

    if (!taxYearCode || !startDate || !endDate) {
      return res.status(400).json({ error: 'taxYearCode, startDate, and endDate are required.' });
    }

    if (isActive) {
      await db.update(payrollTaxRules).set({ isActive: false });
    }

    const newRuleId = randomUUID();
    const [createdRule] = await db
      .insert(payrollTaxRules)
      .values({
        id: newRuleId,
        taxYearCode: taxYearCode.trim(),
        description: description?.trim() || null,
        startDate,
        endDate,
        effectiveFrom: effectiveFrom || startDate,
        effectiveTo: effectiveTo || endDate,
        isActive: Boolean(isActive),
      })
      .returning();

    let createdSlabs: any[] = [];
    if (Array.isArray(slabs) && slabs.length > 0) {
      const slabRows = slabs.map((s: any, idx: number) => ({
        id: randomUUID(),
        taxRuleId: newRuleId,
        slabOrder: Number(s.slabOrder || idx + 1),
        minTaxableIncome: Number(s.minTaxableIncome || 0).toFixed(2),
        maxTaxableIncome: s.maxTaxableIncome !== null && s.maxTaxableIncome !== undefined && s.maxTaxableIncome !== ''
          ? Number(s.maxTaxableIncome).toFixed(2)
          : null,
        fixedTaxAmount: Number(s.fixedTaxAmount || 0).toFixed(2),
        taxRatePercent: Number(s.taxRatePercent || 0).toFixed(2),
        description: s.description?.trim() || null,
      }));
      createdSlabs = await db.insert(payrollTaxSlabs).values(slabRows).returning();
    }

    res.status(201).json({
      ...createdRule,
      slabs: createdSlabs,
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

payrollRouter.put('/tax/rules/:id', async (req: AuthRequest, res) => {
  try {
    const ruleId = req.params.id;
    const { taxYearCode, description, startDate, endDate, effectiveFrom, effectiveTo, isActive } = req.body;

    if (isActive) {
      await db.update(payrollTaxRules).set({ isActive: false });
    }

    const [updatedRule] = await db
      .update(payrollTaxRules)
      .set({
        ...(taxYearCode !== undefined ? { taxYearCode: taxYearCode.trim() } : {}),
        ...(description !== undefined ? { description: description?.trim() || null } : {}),
        ...(startDate !== undefined ? { startDate } : {}),
        ...(endDate !== undefined ? { endDate } : {}),
        ...(effectiveFrom !== undefined ? { effectiveFrom } : {}),
        ...(effectiveTo !== undefined ? { effectiveTo } : {}),
        ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
        updatedAt: new Date(),
      })
      .where(eq(payrollTaxRules.id, ruleId))
      .returning();

    if (!updatedRule) {
      return res.status(404).json({ error: 'Tax rule not found' });
    }

    const slabs = await db
      .select()
      .from(payrollTaxSlabs)
      .where(eq(payrollTaxSlabs.taxRuleId, ruleId))
      .orderBy(payrollTaxSlabs.slabOrder);

    res.json({
      ...updatedRule,
      slabs,
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

payrollRouter.post('/tax/rules/:id/set-active', async (req: AuthRequest, res) => {
  try {
    const ruleId = req.params.id;
    await db.update(payrollTaxRules).set({ isActive: false });
    const [updated] = await db
      .update(payrollTaxRules)
      .set({ isActive: true, updatedAt: new Date() })
      .where(eq(payrollTaxRules.id, ruleId))
      .returning();

    if (!updated) {
      return res.status(404).json({ error: 'Tax rule not found' });
    }

    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

payrollRouter.delete('/tax/rules/:id', async (req: AuthRequest, res) => {
  try {
    const ruleId = req.params.id;
    await db.delete(payrollTaxSlabs).where(eq(payrollTaxSlabs.taxRuleId, ruleId));
    const [deleted] = await db.delete(payrollTaxRules).where(eq(payrollTaxRules.id, ruleId)).returning();
    if (!deleted) {
      return res.status(404).json({ error: 'Tax rule not found' });
    }
    res.json({ success: true, deletedRuleId: ruleId });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Batch save or replace all slabs for a specific tax rule/fiscal year
payrollRouter.post('/tax/rules/:id/slabs/batch', async (req: AuthRequest, res) => {
  try {
    const ruleId = req.params.id;
    const { slabs } = req.body;

    if (!Array.isArray(slabs)) {
      return res.status(400).json({ error: 'slabs array is required' });
    }

    // Delete existing slabs for this rule
    await db.delete(payrollTaxSlabs).where(eq(payrollTaxSlabs.taxRuleId, ruleId));

    let insertedSlabs: any[] = [];
    if (slabs.length > 0) {
      const slabRows = slabs.map((s: any, idx: number) => ({
        id: randomUUID(),
        taxRuleId: ruleId,
        slabOrder: Number(s.slabOrder || idx + 1),
        minTaxableIncome: Number(s.minTaxableIncome || 0).toFixed(2),
        maxTaxableIncome:
          s.maxTaxableIncome !== null &&
          s.maxTaxableIncome !== undefined &&
          s.maxTaxableIncome !== '' &&
          Number(s.maxTaxableIncome) < 999999999
            ? Number(s.maxTaxableIncome).toFixed(2)
            : null,
        fixedTaxAmount: Number(s.fixedTaxAmount || 0).toFixed(2),
        taxRatePercent: Number(s.taxRatePercent || 0).toFixed(2),
        description: s.description?.trim() || null,
      }));

      insertedSlabs = await db.insert(payrollTaxSlabs).values(slabRows).returning();
    }

    res.json({
      taxRuleId: ruleId,
      slabs: insertedSlabs.sort((a, b) => a.slabOrder - b.slabOrder),
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Add single slab to a tax rule
payrollRouter.post('/tax/rules/:id/slabs', async (req: AuthRequest, res) => {
  try {
    const ruleId = req.params.id;
    const { slabOrder, minTaxableIncome, maxTaxableIncome, fixedTaxAmount, taxRatePercent, description } = req.body;

    const [created] = await db
      .insert(payrollTaxSlabs)
      .values({
        id: randomUUID(),
        taxRuleId: ruleId,
        slabOrder: Number(slabOrder || 1),
        minTaxableIncome: Number(minTaxableIncome || 0).toFixed(2),
        maxTaxableIncome:
          maxTaxableIncome !== null && maxTaxableIncome !== undefined && maxTaxableIncome !== ''
            ? Number(maxTaxableIncome).toFixed(2)
            : null,
        fixedTaxAmount: Number(fixedTaxAmount || 0).toFixed(2),
        taxRatePercent: Number(taxRatePercent || 0).toFixed(2),
        description: description?.trim() || null,
      })
      .returning();

    res.status(201).json(created);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Update single slab
payrollRouter.put('/tax/slabs/:slabId', async (req: AuthRequest, res) => {
  try {
    const slabId = req.params.slabId;
    const { slabOrder, minTaxableIncome, maxTaxableIncome, fixedTaxAmount, taxRatePercent, description } = req.body;

    const [updated] = await db
      .update(payrollTaxSlabs)
      .set({
        ...(slabOrder !== undefined ? { slabOrder: Number(slabOrder) } : {}),
        ...(minTaxableIncome !== undefined ? { minTaxableIncome: Number(minTaxableIncome).toFixed(2) } : {}),
        ...(maxTaxableIncome !== undefined
          ? {
              maxTaxableIncome:
                maxTaxableIncome !== null && maxTaxableIncome !== '' ? Number(maxTaxableIncome).toFixed(2) : null,
            }
          : {}),
        ...(fixedTaxAmount !== undefined ? { fixedTaxAmount: Number(fixedTaxAmount).toFixed(2) } : {}),
        ...(taxRatePercent !== undefined ? { taxRatePercent: Number(taxRatePercent).toFixed(2) } : {}),
        ...(description !== undefined ? { description: description?.trim() || null } : {}),
      })
      .where(eq(payrollTaxSlabs.id, slabId))
      .returning();

    if (!updated) {
      return res.status(404).json({ error: 'Slab not found' });
    }

    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Delete single slab
payrollRouter.delete('/tax/slabs/:slabId', async (req: AuthRequest, res) => {
  try {
    const slabId = req.params.slabId;
    const [deleted] = await db.delete(payrollTaxSlabs).where(eq(payrollTaxSlabs.id, slabId)).returning();
    if (!deleted) {
      return res.status(404).json({ error: 'Slab not found' });
    }
    res.json({ success: true, deletedSlabId: slabId });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

payrollRouter.post('/tax/preview', async (req: AuthRequest, res) => {
  try {
    const { monthlyTaxableIncome, taxRuleId } = req.body;
    const result = await calculateMonthlyIncomeTax(Number(monthlyTaxableIncome) || 0, taxRuleId);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

async function loadEobiRegistrationMap(empIds: string[]): Promise<Map<string, string>> {
  const uniqueIds = Array.from(
    new Set(
      empIds
        .map((id) => String(id || '').trim())
        .filter((id) => /^[0-9a-f-]{36}$/i.test(id))
    )
  );
  if (uniqueIds.length === 0) return new Map();

  const records: EobiRegistrationRecord[] = [];
  const CHUNK_SIZE = 500;
  let useMinimalColumns = false;

  for (let i = 0; i < uniqueIds.length; i += CHUNK_SIZE) {
    const chunk = uniqueIds.slice(i, i + CHUNK_SIZE);
    if (!useMinimalColumns) {
      try {
        const rows = await db
          .select({
            employeeId: employeeEobi.employeeId,
            eobiRegistrationNumber: employeeEobi.eobiRegistrationNumber,
            eobiStatus: employeeEobi.eobiStatus,
            effectiveFrom: employeeEobi.effectiveFrom,
            effectiveTo: employeeEobi.effectiveTo,
            registrationDate: employeeEobi.registrationDate,
            createdAt: employeeEobi.createdAt,
          })
          .from(employeeEobi)
          .where(inArray(employeeEobi.employeeId, chunk));
        records.push(...rows);
        continue;
      } catch (err: any) {
        const pgCode = err?.code || err?.cause?.code;
        if (pgCode === '42703') {
          console.warn('[EOBI Lookup] Falling back to minimal employee_eobi columns:', err?.message);
          useMinimalColumns = true;
        } else {
          throw err;
        }
      }
    }

    const fallbackRows = await db
      .select({
        employeeId: employeeEobi.employeeId,
        eobiRegistrationNumber: employeeEobi.eobiRegistrationNumber,
        registrationDate: employeeEobi.registrationDate,
      })
      .from(employeeEobi)
      .where(inArray(employeeEobi.employeeId, chunk));
    records.push(...fallbackRows);
  }

  return buildEobiRegistrationMap(records);
}

payrollRouter.get('/statutory/eobi', async (req: AuthRequest, res) => {
  try {
    const [rule] = await db.select().from(eobiRules).where(eq(eobiRules.isActive, true)).limit(1);

    const periodId = req.query.periodId as string | undefined;
    const empContributions = await db
      .select({
        contrib: eobiEmployeeMonthlyContributions,
        employee: employees,
      })
      .from(eobiEmployeeMonthlyContributions)
      .innerJoin(employees, eq(eobiEmployeeMonthlyContributions.employeeId, employees.id))
      .where(periodId ? eq(eobiEmployeeMonthlyContributions.payrollPeriodId, periodId) : sql`TRUE`)
      .limit(50);

    const eobiNoByEmp = await loadEobiRegistrationMap(empContributions.map((c) => c.employee.id));

    res.json({
      rule: rule || {
        employeeRatePct: 1.0,
        employerRatePct: 5.0,
        minWageBase: 37000,
      },
      contributions: empContributions.map((c) => {
        const eobiNo = eobiNoByEmp.get(normalizeEmployeeLookupKey(c.employee.id)) || '';
        return {
          ...c.contrib,
          employeeCode: c.employee.employeeId,
          employeeName: c.employee.fullName,
          eobiNo,
          eobiRegistrationNumber: eobiNo,
        };
      }),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

payrollRouter.get('/statutory/pessi', async (req: AuthRequest, res) => {
  try {
    const [rule] = await db.select().from(pessiRules).where(eq(pessiRules.isActive, true)).limit(1);

    const periodId = req.query.periodId as string | undefined;
    const contributions = await db
      .select({
        contrib: pessiEmployerMonthlyContributions,
        employee: employees,
      })
      .from(pessiEmployerMonthlyContributions)
      .innerJoin(employees, eq(pessiEmployerMonthlyContributions.employeeId, employees.id))
      .where(periodId ? eq(pessiEmployerMonthlyContributions.payrollPeriodId, periodId) : sql`TRUE`)
      .limit(50);

    res.json({
      rule: rule || {
        employerRatePct: 6.0,
        wageCeilingAmount: 37000,
      },
      contributions: contributions.map((c) => ({
        ...c.contrib,
        employeeCode: c.employee.employeeId,
        employeeName: c.employee.fullName,
      })),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 9. PAYROLL PERIODS & CALCULATION ENGINE
// ==========================================
export async function ensurePayrollPeriodsForCompany(targetCompanyId: string) {
  try {
    const [comp] = await db.select().from(companies).where(eq(companies.id, targetCompanyId));
    if (!comp) return;

    let [openFy] = await db
      .select()
      .from(fiscalYears)
      .where(and(eq(fiscalYears.companyId, targetCompanyId), eq(fiscalYears.status, 'OPEN')));

    if (!openFy) {
      [openFy] = await db
        .insert(fiscalYears)
        .values({
          companyId: targetCompanyId,
          fiscalYearCode: 'FY-2026-27',
          fiscalYearName: 'FY 2026–2027',
          startDate: '2026-07-01',
          endDate: '2027-06-30',
          numberOfPeriods: 12,
          status: 'OPEN',
          isCurrent: true,
        })
        .returning();
    }

    const standardMonths = [
      { num: 1, month: '2026-07', name: 'July 2026', start: '2026-07-01', end: '2026-07-31' },
      { num: 2, month: '2026-08', name: 'August 2026', start: '2026-08-01', end: '2026-08-31' },
      { num: 3, month: '2026-09', name: 'September 2026', start: '2026-09-01', end: '2026-09-30' },
      { num: 4, month: '2026-10', name: 'October 2026', start: '2026-10-01', end: '2026-10-31' },
      { num: 5, month: '2026-11', name: 'November 2026', start: '2026-11-01', end: '2026-11-30' },
      { num: 6, month: '2026-12', name: 'December 2026', start: '2026-12-01', end: '2026-12-31' },
      { num: 7, month: '2027-01', name: 'January 2027', start: '2027-01-01', end: '2027-01-31' },
      { num: 8, month: '2027-02', name: 'February 2027', start: '2027-02-01', end: '2027-02-28' },
      { num: 9, month: '2027-03', name: 'March 2027', start: '2027-03-01', end: '2027-03-31' },
      { num: 10, month: '2027-04', name: 'April 2027', start: '2027-04-01', end: '2027-04-30' },
      { num: 11, month: '2027-05', name: 'May 2027', start: '2027-05-01', end: '2027-05-31' },
      { num: 12, month: '2027-06', name: 'June 2027', start: '2027-06-01', end: '2027-06-30' },
    ];

    const cleanCompCode = (comp.companyCode || 'COMP').replace(/^CMP_/, '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 15);

    for (const m of standardMonths) {
      const isClosedSeed = m.month <= '2026-10';
      const isActiveSeed = m.month === '2026-11';
      const periodCode = `PP-${cleanCompCode}-${m.month}`.slice(0, 50);

      const [existingPeriod] = await db
        .select()
        .from(payrollPeriods)
        .where(and(eq(payrollPeriods.companyId, targetCompanyId), eq(payrollPeriods.salaryMonth, m.month)));

      if (existingPeriod) {
        await db
          .update(payrollPeriods)
          .set({
            fiscalYearId: openFy.id,
            periodCode: existingPeriod.periodCode || periodCode,
            sequenceNumber: m.num,
            periodName: existingPeriod.periodName || `${m.name} Payroll Period`,
            operationalStatus: existingPeriod.operationalStatus || (isClosedSeed ? 'CLOSED' : isActiveSeed ? 'OPEN' : 'UPCOMING'),
            status: existingPeriod.status || (isClosedSeed ? 'CLOSED' : isActiveSeed ? 'OPEN' : 'DRAFT'),
            updatedAt: new Date(),
          })
          .where(eq(payrollPeriods.id, existingPeriod.id));
      } else {
        await db
          .insert(payrollPeriods)
          .values({
            companyId: targetCompanyId,
            fiscalYearId: openFy.id,
            periodCode,
            sequenceNumber: m.num,
            periodName: `${m.name} Payroll Period`,
            salaryMonth: m.month,
            startDate: m.start,
            endDate: m.end,
            cutoffDate: m.end,
            status: isClosedSeed ? 'CLOSED' : isActiveSeed ? 'OPEN' : 'DRAFT',
            operationalStatus: isClosedSeed ? 'CLOSED' : isActiveSeed ? 'OPEN' : 'UPCOMING',
            attendanceStatus: isClosedSeed ? 'CLOSED' : 'OPEN',
            isLocked: isClosedSeed,
            remarks: `Standard Monthly Payroll Cycle ${m.name}`,
          })
          .onConflictDoNothing();
      }
    }
  } catch (err) {
    console.error('Error auto-generating periods for company:', err);
  }
}

payrollRouter.get('/periods', async (req: AuthRequest, res) => {
  try {
    const rawCompanyId = req.query.companyId as string | undefined;
    const companyId = sanitizeUuid(rawCompanyId);

    let periods = await db
      .select()
      .from(payrollPeriods)
      .where(companyId ? eq(payrollPeriods.companyId, companyId) : sql`TRUE`)
      .orderBy(asc(payrollPeriods.salaryMonth));

    if (companyId && (periods.length === 0 || periods.length < 12)) {
      await ensurePayrollPeriodsForCompany(companyId);
      periods = await db
        .select()
        .from(payrollPeriods)
        .where(eq(payrollPeriods.companyId, companyId))
        .orderBy(asc(payrollPeriods.salaryMonth));
    }

    res.json(periods);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

payrollRouter.post('/periods', async (req: AuthRequest, res) => {
  try {
    const { companyId, periodName, salaryMonth, startDate, endDate, cutoffDate, remarks } = req.body;

    const [inserted] = await db
      .insert(payrollPeriods)
      .values({
        companyId,
        periodName,
        salaryMonth,
        startDate,
        endDate,
        cutoffDate: cutoffDate || endDate,
        status: 'OPEN',
        operationalStatus: 'OPEN',
        attendanceStatus: 'OPEN',
        remarks,
      })
      .returning();

    res.status(201).json(inserted);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Execute Batch Payroll Processing
payrollRouter.post('/process', async (req: AuthRequest, res) => {
  try {
    const { payrollPeriodId, employeeId, allowDirectBypass } = req.body;

    if (!payrollPeriodId) {
      return res.status(400).json({ error: 'payrollPeriodId is required' });
    }

    if (!allowDirectBypass) {
      return res.status(400).json({
        error: 'Direct salary calculation is disabled. As required by corporate governance, salary calculations must always start from Draft Payroll to allow full pre-calculation review of individual allowances, deductions, and Excel sheets before posting to official records.',
        requiresDraft: true,
      });
    }

    const [period] = await db.select().from(payrollPeriods).where(eq(payrollPeriods.id, payrollPeriodId));
    if (period && (period.isLocked || period.status === 'CLOSED' || period.status === 'FINALIZED' || period.operationalStatus === 'CLOSED')) {
      return res.status(403).json({
        error: `Period "${period.periodName}" is ${period.status} and locked against calculations. Request a controlled reopening to recalculate.`,
      });
    }
    if (period && period.operationalStatus === 'UPCOMING') {
      return res.status(400).json({
        error: `Period "${period.periodName}" is UPCOMING. Only the current active OPEN payroll month can be processed for salary calculation.`,
      });
    }

    const result = await runBatchPayrollProcessing({
      payrollPeriodId,
      employeeId,
      processedByUserId: req.user?.id,
    });

    res.json({
      success: true,
      message: `Payroll calculation completed for ${result.totalProcessed} employee(s).`,
      summary: result,
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// ==========================================
// 9B. DRAFT PAYROLL CALCULATION & VERIFICATION
// ==========================================

// Precheck before running draft calculation
payrollRouter.get('/draft/precheck/:periodId', async (req: AuthRequest, res) => {
  try {
    const { periodId } = req.params;
    const precheck = await getDraftPayrollPrecheck(periodId);
    res.json(precheck);
  } catch (err: any) {
    console.error('Error getting draft payroll precheck:', err);
    res.status(400).json({ error: err.message });
  }
});

// List Draft Payroll Batches
payrollRouter.get('/draft/batches', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;
    const payrollPeriodId = req.query.payrollPeriodId as string | undefined;
    const status = req.query.status as string | undefined;

    const conditions = [];
    if (companyId) conditions.push(eq(draftPayrollBatches.companyId, companyId));
    if (payrollPeriodId) conditions.push(eq(draftPayrollBatches.payrollPeriodId, payrollPeriodId));
    if (status) conditions.push(eq(draftPayrollBatches.status, status));

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const batches = await db
      .select({
        id: draftPayrollBatches.id,
        companyId: draftPayrollBatches.companyId,
        payrollPeriodId: draftPayrollBatches.payrollPeriodId,
        periodName: payrollPeriods.periodName,
        salaryMonth: payrollPeriods.salaryMonth,
        fiscalYearId: draftPayrollBatches.fiscalYearId,
        fiscalYearCode: fiscalYears.fiscalYearCode,
        batchNumber: draftPayrollBatches.batchNumber,
        calculationVersion: draftPayrollBatches.calculationVersion,
        status: draftPayrollBatches.status,
        isCurrent: draftPayrollBatches.isCurrent,
        isStale: draftPayrollBatches.isStale,
        staleReason: draftPayrollBatches.staleReason,
        inputSnapshotHash: draftPayrollBatches.inputSnapshotHash,
        totalEmployees: draftPayrollBatches.totalEmployees,
        totalGrossSalary: draftPayrollBatches.totalGrossSalary,
        totalAllowances: draftPayrollBatches.totalAllowances,
        totalDeductions: draftPayrollBatches.totalDeductions,
        totalIncomeTax: draftPayrollBatches.totalIncomeTax,
        totalFuelAllowance: draftPayrollBatches.totalFuelAllowance,
        totalLoanDeductions: draftPayrollBatches.totalLoanDeductions,
        totalEobiEmployee: draftPayrollBatches.totalEobiEmployee,
        totalEobiEmployer: draftPayrollBatches.totalEobiEmployer,
        totalPessiEmployer: draftPayrollBatches.totalPessiEmployer,
        totalNetSalary: draftPayrollBatches.totalNetSalary,
        totalCashPayable: draftPayrollBatches.totalCashPayable,
        totalBankPayable: draftPayrollBatches.totalBankPayable,
        exceptionsCount: draftPayrollBatches.exceptionsCount,
        exceptionsSummary: draftPayrollBatches.exceptionsSummary,
        verificationNotes: draftPayrollBatches.verificationNotes,
        createdBy: draftPayrollBatches.createdBy,
        createdByName: sql<string>`concat(${users.firstName}, ' ', coalesce(${users.lastName}, ''))`,
        createdAt: draftPayrollBatches.createdAt,
        completedAt: draftPayrollBatches.completedAt,
        discardedBy: draftPayrollBatches.discardedBy,
        discardedAt: draftPayrollBatches.discardedAt,
        discardReason: draftPayrollBatches.discardReason,
        postedBy: draftPayrollBatches.postedBy,
        postedAt: draftPayrollBatches.postedAt,
        updatedAt: draftPayrollBatches.updatedAt,
      })
      .from(draftPayrollBatches)
      .innerJoin(payrollPeriods, eq(draftPayrollBatches.payrollPeriodId, payrollPeriods.id))
      .leftJoin(fiscalYears, eq(draftPayrollBatches.fiscalYearId, fiscalYears.id))
      .leftJoin(users, eq(draftPayrollBatches.createdBy, users.id))
      .where(whereClause)
      .orderBy(desc(draftPayrollBatches.createdAt));

    res.json(batches);
  } catch (err: any) {
    console.error('Error listing draft payroll batches:', err);
    res.status(500).json({ error: err.message });
  }
});

// Get Single Draft Batch details with employee results and staleness check
payrollRouter.get('/draft/batches/:batchId', async (req: AuthRequest, res) => {
  try {
    const { batchId } = req.params;

    const [batchRecord] = await db
      .select({
        id: draftPayrollBatches.id,
        companyId: draftPayrollBatches.companyId,
        payrollPeriodId: draftPayrollBatches.payrollPeriodId,
        periodName: payrollPeriods.periodName,
        salaryMonth: payrollPeriods.salaryMonth,
        startDate: payrollPeriods.startDate,
        endDate: payrollPeriods.endDate,
        periodStatus: payrollPeriods.status,
        fiscalYearId: draftPayrollBatches.fiscalYearId,
        fiscalYearCode: fiscalYears.fiscalYearCode,
        batchNumber: draftPayrollBatches.batchNumber,
        calculationVersion: draftPayrollBatches.calculationVersion,
        status: draftPayrollBatches.status,
        isCurrent: draftPayrollBatches.isCurrent,
        isStale: draftPayrollBatches.isStale,
        staleReason: draftPayrollBatches.staleReason,
        inputSnapshotHash: draftPayrollBatches.inputSnapshotHash,
        totalEmployees: draftPayrollBatches.totalEmployees,
        totalGrossSalary: draftPayrollBatches.totalGrossSalary,
        totalAllowances: draftPayrollBatches.totalAllowances,
        totalDeductions: draftPayrollBatches.totalDeductions,
        totalIncomeTax: draftPayrollBatches.totalIncomeTax,
        totalFuelAllowance: draftPayrollBatches.totalFuelAllowance,
        totalLoanDeductions: draftPayrollBatches.totalLoanDeductions,
        totalEobiEmployee: draftPayrollBatches.totalEobiEmployee,
        totalEobiEmployer: draftPayrollBatches.totalEobiEmployer,
        totalPessiEmployer: draftPayrollBatches.totalPessiEmployer,
        totalNetSalary: draftPayrollBatches.totalNetSalary,
        totalCashPayable: draftPayrollBatches.totalCashPayable,
        totalBankPayable: draftPayrollBatches.totalBankPayable,
        exceptionsCount: draftPayrollBatches.exceptionsCount,
        exceptionsSummary: draftPayrollBatches.exceptionsSummary,
        verificationNotes: draftPayrollBatches.verificationNotes,
        createdBy: draftPayrollBatches.createdBy,
        createdByName: sql<string>`concat(${users.firstName}, ' ', coalesce(${users.lastName}, ''))`,
        createdAt: draftPayrollBatches.createdAt,
        completedAt: draftPayrollBatches.completedAt,
        discardedBy: draftPayrollBatches.discardedBy,
        discardedAt: draftPayrollBatches.discardedAt,
        discardReason: draftPayrollBatches.discardReason,
        postedBy: draftPayrollBatches.postedBy,
        postedAt: draftPayrollBatches.postedAt,
        updatedAt: draftPayrollBatches.updatedAt,
      })
      .from(draftPayrollBatches)
      .innerJoin(payrollPeriods, eq(draftPayrollBatches.payrollPeriodId, payrollPeriods.id))
      .leftJoin(fiscalYears, eq(draftPayrollBatches.fiscalYearId, fiscalYears.id))
      .leftJoin(users, eq(draftPayrollBatches.createdBy, users.id))
      .where(eq(draftPayrollBatches.id, batchId));

    if (!batchRecord) return res.status(404).json({ error: 'Draft batch not found' });

    // Check staleness on fetch
    const staleness = await checkDraftBatchStaleness(batchId);

    // Fetch employee results
    const employeesList = await db
      .select({
        id: draftPayrollEmployeeResults.id,
        draftBatchId: draftPayrollEmployeeResults.draftBatchId,
        payrollPeriodId: draftPayrollEmployeeResults.payrollPeriodId,
        employeeId: draftPayrollEmployeeResults.employeeId,
        employeeCode: employees.employeeId,
        employeeName: employees.fullName,
        departmentName: departments.departmentName,
        designationTitle: designations.designationName,
        paymentMethod: employees.salaryPaymentMethod,
        totalDays: draftPayrollEmployeeResults.totalDays,
        workingDays: draftPayrollEmployeeResults.workingDays,
        workedDays: draftPayrollEmployeeResults.workedDays,
        paidLeaves: draftPayrollEmployeeResults.paidLeaves,
        lwpDays: draftPayrollEmployeeResults.lwpDays,
        absentDays: draftPayrollEmployeeResults.absentDays,
        basicSalary: draftPayrollEmployeeResults.basicSalary,
        allowancesTotal: draftPayrollEmployeeResults.allowancesTotal,
        hraAllowance: draftPayrollEmployeeResults.hraAllowance,
        medicalAllowance: draftPayrollEmployeeResults.medicalAllowance,
        conveyanceAllowance: draftPayrollEmployeeResults.conveyanceAllowance,
        utilityAllowance: draftPayrollEmployeeResults.utilityAllowance,
        specialAllowance: draftPayrollEmployeeResults.specialAllowance,
        otherAllowances: draftPayrollEmployeeResults.otherAllowances,
        grossSalary: draftPayrollEmployeeResults.grossSalary,
        fuelAllowance: draftPayrollEmployeeResults.fuelAllowance,
        overtimeNormalHours: draftPayrollEmployeeResults.overtimeNormalHours,
        overtimeRestHours: draftPayrollEmployeeResults.overtimeRestHours,
        overtimeHolidayHours: draftPayrollEmployeeResults.overtimeHolidayHours,
        overtimeAmount: draftPayrollEmployeeResults.overtimeAmount,
        bonusAmount: draftPayrollEmployeeResults.bonusAmount,
        incentiveAmount: draftPayrollEmployeeResults.incentiveAmount,
        commissionAmount: draftPayrollEmployeeResults.commissionAmount,
        arrearsAmount: draftPayrollEmployeeResults.arrearsAmount,
        otherEarnings: draftPayrollEmployeeResults.otherEarnings,
        totalEarnings: draftPayrollEmployeeResults.totalEarnings,
        attendanceDeduction: draftPayrollEmployeeResults.attendanceDeduction,
        lwpDeduction: draftPayrollEmployeeResults.lwpDeduction,
        loanDeduction: draftPayrollEmployeeResults.loanDeduction,
        taxDeduction: draftPayrollEmployeeResults.taxDeduction,
        eobiDeduction: draftPayrollEmployeeResults.eobiDeduction,
        pessiDeduction: draftPayrollEmployeeResults.pessiDeduction,
        otherDeductions: draftPayrollEmployeeResults.otherDeductions,
        totalDeductions: draftPayrollEmployeeResults.totalDeductions,
        netSalary: draftPayrollEmployeeResults.netSalary,
        cashSalaryAllocation: draftPayrollEmployeeResults.cashSalaryAllocation,
        cashSalaryPayable: draftPayrollEmployeeResults.cashSalaryPayable,
        bankTransferPayable: draftPayrollEmployeeResults.bankTransferPayable,
        eobiEmployerAmount: draftPayrollEmployeeResults.eobiEmployerAmount,
        pessiEmployerAmount: draftPayrollEmployeeResults.pessiEmployerAmount,
        totalEmployerCost: draftPayrollEmployeeResults.totalEmployerCost,
        isNegativeSalary: draftPayrollEmployeeResults.isNegativeSalary,
        exceptionFlags: draftPayrollEmployeeResults.exceptionFlags,
        warningFlags: draftPayrollEmployeeResults.warningFlags,
        calculationStatus: draftPayrollEmployeeResults.calculationStatus,
        calculatedAt: draftPayrollEmployeeResults.calculatedAt,
      })
      .from(draftPayrollEmployeeResults)
      .innerJoin(employees, eq(draftPayrollEmployeeResults.employeeId, employees.id))
      .leftJoin(departments, eq(draftPayrollEmployeeResults.departmentId, departments.id))
      .leftJoin(designations, eq(draftPayrollEmployeeResults.designationId, designations.id))
      .where(eq(draftPayrollEmployeeResults.draftBatchId, batchId))
      .orderBy(employees.employeeId);

    // Fetch itemized draft component results for batch
    const batchComponents = await db
      .select()
      .from(draftPayrollComponentResults)
      .where(eq(draftPayrollComponentResults.draftBatchId, batchId))
      .orderBy(draftPayrollComponentResults.componentType, draftPayrollComponentResults.componentCode);

    const componentsByEmpResultId: Record<string, any[]> = {};
    for (const c of batchComponents) {
      if (!componentsByEmpResultId[c.draftEmployeeResultId]) {
        componentsByEmpResultId[c.draftEmployeeResultId] = [];
      }
      componentsByEmpResultId[c.draftEmployeeResultId].push(c);
    }

    // Fetch previous period for same company if available
    const [prevPeriod] = await db
      .select({ id: payrollPeriods.id, periodName: payrollPeriods.periodName, salaryMonth: payrollPeriods.salaryMonth })
      .from(payrollPeriods)
      .where(
        and(
          eq(payrollPeriods.companyId, batchRecord.companyId),
          sql`${payrollPeriods.salaryMonth} < ${batchRecord.salaryMonth}`
        )
      )
      .orderBy(desc(payrollPeriods.salaryMonth))
      .limit(1);

    const prevResultsMap: Record<string, { grossSalary: number; netSalary: number }> = {};
    if (prevPeriod) {
      const prevResults = await db
        .select({
          employeeId: payrollEmployeeResults.employeeId,
          grossSalary: payrollEmployeeResults.grossSalary,
          netSalary: payrollEmployeeResults.netSalary,
        })
        .from(payrollEmployeeResults)
        .where(eq(payrollEmployeeResults.payrollPeriodId, prevPeriod.id));

      for (const pr of prevResults) {
        prevResultsMap[pr.employeeId] = {
          grossSalary: Number(pr.grossSalary || 0),
          netSalary: Number(pr.netSalary || 0),
        };
      }
    }

    const enrichedEmployees = employeesList.map((emp) => {
      const prev = prevResultsMap[emp.employeeId];
      const curGross = Number(emp.grossSalary || 0);
      const curNet = Number(emp.netSalary || 0);
      const prevGross = prev ? prev.grossSalary : null;
      const prevNet = prev ? prev.netSalary : null;
      const grossVariancePercent = prevGross && prevGross > 0 ? ((curGross - prevGross) / prevGross) * 100 : null;
      const netVariancePercent = prevNet && prevNet > 0 ? ((curNet - prevNet) / prevNet) * 100 : null;

      const empComps = componentsByEmpResultId[emp.id] || [];
      const allowancesBreakdown = empComps
        .filter((c) => c.componentType === 'EARNING' && c.componentCode !== 'BASIC' && !isFuelComponentRef(c))
        .map((c) => ({
          code: c.componentCode,
          name: c.componentName,
          amount: Number(c.amount || 0),
          explanation: c.calculationExplanation,
        }));

      const anomalies: string[] = [];
      if (curNet <= 0) anomalies.push('ZERO_OR_NEGATIVE_NET_PAY');
      if (curGross <= 0) anomalies.push('ZERO_GROSS_PAY');
      if (prevGross && Math.abs(curGross - prevGross) / prevGross > 0.15) anomalies.push('LARGE_SALARY_VARIANCE');
      if (Number(emp.overtimeAmount || 0) > 0 && Number(emp.basicSalary || 0) > 0 && (Number(emp.overtimeAmount) / Number(emp.basicSalary)) > 0.25) {
        anomalies.push('HIGH_OVERTIME_RATIO');
      }
      if (Number(emp.lwpDays || 0) > 3) anomalies.push('HIGH_LWP');
      if (prevGross === null) anomalies.push('NEW_RECORD');
      if (
        (emp.exceptionFlags && emp.exceptionFlags.includes('NO_ATTENDANCE_LOGS_FOUND')) ||
        (emp.warningFlags && emp.warningFlags.includes('NO_ATTENDANCE_LOGS_FOUND'))
      ) {
        anomalies.push('NO_ATTENDANCE_LOGS_FOUND');
      }

      return {
        ...emp,
        previousGrossSalary: prevGross !== null ? prevGross.toFixed(2) : null,
        previousNetSalary: prevNet !== null ? prevNet.toFixed(2) : null,
        grossVariancePercent: grossVariancePercent !== null ? Math.round(grossVariancePercent * 10) / 10 : null,
        netVariancePercent: netVariancePercent !== null ? Math.round(netVariancePercent * 10) / 10 : null,
        anomalies,
        components: empComps,
        allowancesBreakdown,
      };
    });

    const heldEmployees = await getActiveExclusionsForPeriod(batchRecord.payrollPeriodId);

    if (batchRecord.companyId) {
      await ensureSalaryComponentsForCompany(batchRecord.companyId);
    }
    const systemComponents = batchRecord.companyId
      ? await db
          .select()
          .from(salaryComponents)
          .where(eq(salaryComponents.companyId, batchRecord.companyId))
          .orderBy(salaryComponents.componentType, salaryComponents.componentCode)
      : [];

    let scopeMetadata: any = null;
    try {
      scopeMetadata = batchRecord.inputSnapshotHash ? JSON.parse(batchRecord.inputSnapshotHash) : null;
    } catch {
      scopeMetadata = null;
    }

    res.json({
      batch: {
        ...batchRecord,
        isStale: staleness.isStale,
        staleReason: staleness.reasons.join(' | ') || batchRecord.staleReason,
        scopeMetadata,
      },
      staleness,
      previousPeriod: prevPeriod || null,
      employees: enrichedEmployees,
      heldEmployees,
      systemComponents,
    });
  } catch (err: any) {
    console.error('Error fetching draft batch details:', err);
    res.status(500).json({ error: err.message });
  }
});

// Single employee itemized component drilldown
payrollRouter.get('/draft/batches/:batchId/drilldown/:empResultId', async (req: AuthRequest, res) => {
  try {
    const { batchId, empResultId } = req.params;

    const [empResult] = await db
      .select()
      .from(draftPayrollEmployeeResults)
      .where(
        and(
          eq(draftPayrollEmployeeResults.id, empResultId),
          eq(draftPayrollEmployeeResults.draftBatchId, batchId)
        )
      );

    if (!empResult) return res.status(404).json({ error: 'Draft employee result not found' });

    const [emp] = await db
      .select()
      .from(employees)
      .where(eq(employees.id, empResult.employeeId));

    const components = await db
      .select()
      .from(draftPayrollComponentResults)
      .where(eq(draftPayrollComponentResults.draftEmployeeResultId, empResultId))
      .orderBy(draftPayrollComponentResults.componentType, draftPayrollComponentResults.componentCode);

    res.json({
      result: empResult,
      employee: emp,
      components,
    });
  } catch (err: any) {
    console.error('Error fetching draft component drilldown:', err);
    res.status(500).json({ error: err.message });
  }
});

// POST /draft/calculate: Run Draft Payroll Calculation (full company or scoped by group, department, employee, or combination)
payrollRouter.post('/draft/calculate', async (req: AuthRequest, res) => {
  try {
    const { payrollPeriodId, notes, scope } = req.body;
    if (!payrollPeriodId) {
      return res.status(400).json({ error: 'payrollPeriodId is required' });
    }

    const batch = await calculateDraftPayrollBatch({
      payrollPeriodId,
      userId: req.dbUser?.id || req.user?.id,
      notes,
      scope,
    });

    await logAudit({
      userId: req.dbUser?.id || req.user?.id,
      action: 'CREATE',
      module: 'payroll',
      tableName: 'draft_payroll_batches',
      recordId: batch.id,
      newState: {
        batchNumber: batch.batchNumber,
        calculationVersion: batch.calculationVersion,
        totalEmployees: batch.totalEmployees,
        totalNetSalary: batch.totalNetSalary,
        status: batch.status,
        recalculatedCount: (batch as any).recalculatedCount,
        scopeSummary: (batch as any).scopeSummary,
      },
    });

    res.status(201).json(batch);
  } catch (err: any) {
    console.error('Error calculating draft payroll batch:', err);
    res.status(400).json({ error: err.message });
  }
});

// POST /draft/batches/:batchId/discard: Discard an unposted draft
payrollRouter.post('/draft/batches/:batchId/discard', async (req: AuthRequest, res) => {
  try {
    const { batchId } = req.params;
    const { reason } = req.body;

    if (!reason || !reason.trim()) {
      return res.status(400).json({ error: 'A discard reason is required to discard a draft batch.' });
    }

    const discarded = await discardDraftPayrollBatch(
      batchId,
      req.dbUser?.id || req.user?.id,
      reason
    );

    await logAudit({
      userId: req.dbUser?.id || req.user?.id,
      action: 'UPDATE',
      module: 'payroll',
      tableName: 'draft_payroll_batches',
      recordId: batchId,
      newState: { status: 'DRAFT_DISCARDED', discardReason: reason },
    });

    res.json({ message: 'Draft payroll batch discarded successfully', batch: discarded });
  } catch (err: any) {
    console.error('Error discarding draft payroll batch:', err);
    res.status(400).json({ error: err.message });
  }
});

// POST /draft/batches/:batchId/post: Confirm and Post to Official Payroll
payrollRouter.post('/draft/batches/:batchId/post', async (req: AuthRequest, res) => {
  try {
    const { batchId } = req.params;
    const { comments } = req.body;

    const posted = await confirmAndPostDraftPayrollBatch(
      batchId,
      req.dbUser?.id || req.user?.id
    );

    await logAudit({
      userId: req.dbUser?.id || req.user?.id,
      action: 'UPDATE',
      module: 'payroll',
      tableName: 'draft_payroll_batches',
      recordId: batchId,
      newState: { status: 'POSTED', comments },
    });

    res.json({ message: 'Draft payroll batch confirmed and posted to official payroll records successfully!', batch: posted });
  } catch (err: any) {
    console.error('Error confirming and posting draft payroll batch:', err);
    res.status(400).json({ error: err.message });
  }
});

// GET /draft/batches/:batchId/download: Download Draft Payroll Excel
payrollRouter.get('/draft/batches/:batchId/download', async (req: AuthRequest, res) => {
  try {
    const { batchId } = req.params;
    const { filename, buffer } = await generateDraftPayrollExcel(batchId);

    await logAudit({
      userId: req.dbUser?.id || req.user?.id,
      action: 'EXPORT',
      module: 'payroll',
      tableName: 'draft_payroll_batches',
      recordId: batchId,
      newState: { filename, downloadedAt: new Date() },
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (err: any) {
    console.error('Error downloading draft payroll excel:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET /draft/batches/:batchId/print: View / Print Draft Payroll HTML Report
payrollRouter.get('/draft/batches/:batchId/print', async (req: AuthRequest, res) => {
  try {
    const { batchId } = req.params;
    const html = await generateDraftPayrollReportHtml(batchId);

    await logAudit({
      userId: req.dbUser?.id || req.user?.id,
      action: 'VIEW',
      module: 'payroll',
      tableName: 'draft_payroll_batches',
      recordId: batchId,
      newState: { action: 'PRINT_VIEW' },
    });

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  } catch (err: any) {
    console.error('Error rendering draft payroll print report:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET /draft/exclusions?payrollPeriodId=... : List active held / excluded employees for a payroll period
payrollRouter.get('/draft/exclusions', async (req: AuthRequest, res) => {
  try {
    const payrollPeriodId = sanitizeUuid(req.query.payrollPeriodId);
    if (!payrollPeriodId) {
      return res.status(400).json({ error: 'Valid payrollPeriodId is required.' });
    }
    const exclusions = await getActiveExclusionsForPeriod(payrollPeriodId);
    res.json(exclusions);
  } catch (err: any) {
    console.error('Error fetching payroll period exclusions:', err);
    res.status(500).json({ error: err.message });
  }
});

// POST /draft/exclusions : Hold / Exclude an employee from a payroll period (works before or after draft calc)
payrollRouter.post('/draft/exclusions', async (req: AuthRequest, res) => {
  try {
    const payrollPeriodId = sanitizeUuid(req.body?.payrollPeriodId);
    const batchId = req.body?.batchId ? sanitizeUuid(req.body.batchId) : undefined;
    const employeeId = sanitizeUuid(req.body?.employeeId);
    const exclusionType = sanitizeString(req.body?.exclusionType, 'LONG_ABSENCE') || 'LONG_ABSENCE';
    const reason = sanitizeString(req.body?.reason, '') || '';
    const deferLoans = Boolean(req.body?.deferLoans);

    if (!payrollPeriodId || !employeeId) {
      return res.status(400).json({ error: 'Valid payrollPeriodId and employeeId are required.' });
    }

    const result = await holdEmployeeInDraftPayroll({
      payrollPeriodId,
      batchId: batchId || undefined,
      employeeId,
      exclusionType,
      reason,
      deferLoans,
      userId: req.dbUser?.id || req.user?.id,
    });

    await logAudit({
      userId: req.dbUser?.id || req.user?.id,
      action: 'CREATE',
      module: 'payroll',
      tableName: 'payroll_period_exclusions',
      recordId: result.exclusion.id,
      newState: {
        payrollPeriodId,
        employeeId,
        exclusionType: result.exclusion.exclusionType,
        reason: result.exclusion.reason,
        deferLoans: result.exclusion.deferLoans,
      },
    });

    res.status(201).json(result);
  } catch (err: any) {
    console.error('Error holding employee from payroll:', err);
    res.status(400).json({ error: err.message });
  }
});

// POST /draft/batches/:batchId/hold-employee : Hold / Exclude an employee directly from an active draft batch
payrollRouter.post('/draft/batches/:batchId/hold-employee', async (req: AuthRequest, res) => {
  try {
    const batchId = sanitizeUuid(req.params.batchId);
    const employeeId = sanitizeUuid(req.body?.employeeId);
    const exclusionType = sanitizeString(req.body?.exclusionType, 'LONG_ABSENCE') || 'LONG_ABSENCE';
    const reason = sanitizeString(req.body?.reason, '') || '';
    const deferLoans = Boolean(req.body?.deferLoans);

    if (!batchId || !employeeId) {
      return res.status(400).json({ error: 'Valid batchId and employeeId are required.' });
    }

    const [batch] = await db
      .select({ payrollPeriodId: draftPayrollBatches.payrollPeriodId })
      .from(draftPayrollBatches)
      .where(eq(draftPayrollBatches.id, batchId));

    if (!batch) {
      return res.status(404).json({ error: 'Draft batch not found.' });
    }

    const result = await holdEmployeeInDraftPayroll({
      payrollPeriodId: batch.payrollPeriodId,
      batchId,
      employeeId,
      exclusionType,
      reason,
      deferLoans,
      userId: req.dbUser?.id || req.user?.id,
    });

    await logAudit({
      userId: req.dbUser?.id || req.user?.id,
      action: 'CREATE',
      module: 'payroll',
      tableName: 'payroll_period_exclusions',
      recordId: result.exclusion.id,
      newState: {
        batchId,
        payrollPeriodId: batch.payrollPeriodId,
        employeeId,
        exclusionType: result.exclusion.exclusionType,
        reason: result.exclusion.reason,
        deferLoans: result.exclusion.deferLoans,
      },
    });

    res.json(result);
  } catch (err: any) {
    console.error('Error holding employee from draft batch:', err);
    res.status(400).json({ error: err.message });
  }
});

// POST /draft/exclusions/:exclusionId/release : Release employee hold and re-include in payroll
payrollRouter.post('/draft/exclusions/:exclusionId/release', async (req: AuthRequest, res) => {
  try {
    const exclusionId = sanitizeUuid(req.params.exclusionId);
    if (!exclusionId) {
      return res.status(400).json({ error: 'Valid exclusionId is required.' });
    }

    const result = await releaseEmployeePayrollHold({
      exclusionId,
      userId: req.dbUser?.id || req.user?.id,
    });

    await logAudit({
      userId: req.dbUser?.id || req.user?.id,
      action: 'UPDATE',
      module: 'payroll',
      tableName: 'payroll_period_exclusions',
      recordId: exclusionId,
      newState: { status: 'RELEASED' },
    });

    res.json(result);
  } catch (err: any) {
    console.error('Error releasing employee payroll hold:', err);
    res.status(400).json({ error: err.message });
  }
});

// ==========================================
// 10. PAYROLL REVIEW & APPROVAL WORKFLOW
// ==========================================
payrollRouter.get('/review/:periodId', async (req: AuthRequest, res) => {
  try {
    const { periodId } = req.params;

    const [period] = await db.select().from(payrollPeriods).where(eq(payrollPeriods.id, periodId));
    if (!period) return res.status(404).json({ error: 'Period not found' });

    const results = await db
      .select({
        res: payrollEmployeeResults,
        employee: employees,
        department: departments,
        designation: designations,
      })
      .from(payrollEmployeeResults)
      .innerJoin(employees, eq(payrollEmployeeResults.employeeId, employees.id))
      .leftJoin(departments, eq(payrollEmployeeResults.departmentId, departments.id))
      .leftJoin(designations, eq(payrollEmployeeResults.designationId, designations.id))
      .where(eq(payrollEmployeeResults.payrollPeriodId, periodId))
      .orderBy(employees.employeeId);

    const resultIds = results.map((r) => r.res.id);
    const officialComponents = resultIds.length > 0
      ? await db
          .select()
          .from(payrollComponentResults)
          .where(inArray(payrollComponentResults.payrollEmployeeResultId, resultIds))
          .orderBy(payrollComponentResults.componentType, payrollComponentResults.componentCode)
      : [];

    const compsByResultId: Record<string, any[]> = {};
    for (const c of officialComponents) {
      if (!compsByResultId[c.payrollEmployeeResultId]) {
        compsByResultId[c.payrollEmployeeResultId] = [];
      }
      compsByResultId[c.payrollEmployeeResultId].push(c);
    }

    if (period.companyId) {
      await ensureSalaryComponentsForCompany(period.companyId);
    }
    const systemComponents = period.companyId
      ? await db
          .select()
          .from(salaryComponents)
          .where(eq(salaryComponents.companyId, period.companyId))
          .orderBy(salaryComponents.componentType, salaryComponents.componentCode)
      : [];

    res.json({
      period,
      systemComponents,
      employees: results.map((r) => {
        const empComps = compsByResultId[r.res.id] || [];
        const allowancesBreakdown = empComps
          .filter((c) => c.componentType === 'EARNING' && c.componentCode !== 'BASIC' && !isFuelComponentRef(c))
          .map((c) => ({
            code: c.componentCode,
            name: c.componentName,
            amount: Number(c.amount || 0),
            explanation: c.calculationExplanation,
          }));

        return {
          ...r.res,
          employeeCode: r.employee.employeeId,
          employeeName: r.employee.fullName,
          departmentName: r.department?.departmentName || '—',
          designationTitle: r.designation?.designationName || '—',
          components: empComps,
          allowancesBreakdown,
        };
      }),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Detailed Component Drilldown for single employee result
payrollRouter.get('/review/employee/:resultId/drilldown', async (req: AuthRequest, res) => {
  try {
    const { resultId } = req.params;

    const [empResult] = await db
      .select()
      .from(payrollEmployeeResults)
      .where(eq(payrollEmployeeResults.id, resultId));

    if (!empResult) return res.status(404).json({ error: 'Result not found' });

    const [employee] = await db.select().from(employees).where(eq(employees.id, empResult.employeeId));
    const [period] = await db.select().from(payrollPeriods).where(eq(payrollPeriods.id, empResult.payrollPeriodId));

    const components = await db
      .select()
      .from(payrollComponentResults)
      .where(eq(payrollComponentResults.payrollEmployeeResultId, resultId))
      .orderBy(payrollComponentResults.componentType, payrollComponentResults.componentCode);

    res.json({
      result: empResult,
      employee,
      period,
      components,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Progress Approval Workflow (REVIEW -> APPROVAL_PENDING -> APPROVED / REJECT_TO_DRAFT / REVOKE_APPROVAL)
payrollRouter.post('/periods/:id/approval', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { action, comments } = req.body; // 'SUBMIT_FOR_APPROVAL', 'APPROVE', 'REJECT', 'REJECT_TO_DRAFT', 'REVOKE_APPROVAL'

    const [period] = await db.select().from(payrollPeriods).where(eq(payrollPeriods.id, id));
    if (!period) return res.status(404).json({ error: 'Period not found' });

    let nextStatus = period.status;
    if (action === 'SUBMIT_FOR_APPROVAL' || action === 'APPROVE') {
      // Check if any employee has negative net salary before advancing
      const negativeResult = await db
        .select({
          res: payrollEmployeeResults,
          emp: employees,
        })
        .from(payrollEmployeeResults)
        .innerJoin(employees, eq(payrollEmployeeResults.employeeId, employees.id))
        .where(
          and(
            eq(payrollEmployeeResults.payrollPeriodId, id),
            or(
              sql`${payrollEmployeeResults.netSalary}::numeric < 0`,
              eq(payrollEmployeeResults.isNegativeSalary, true)
            )
          )
        )
        .limit(1);

      if (negativeResult.length > 0) {
        const bad = negativeResult[0];
        return res.status(400).json({
          error: `Cannot ${action === 'APPROVE' ? 'approve' : 'submit for approval'}: Employee ${bad.emp.fullName} (${bad.emp.employeeId}) has a Negative Net Salary of Rs. ${Number(bad.res.netSalary).toLocaleString()}. Total deductions exceed gross earnings due to worked days (${bad.res.workedDays} days). Please use 'Reject & Reset to Draft' to adjust deductions or loan recovery before authorization.`,
        });
      }

      nextStatus = action === 'APPROVE' ? 'APPROVED' : 'APPROVAL_PENDING';
    } else if (action === 'REJECT' || action === 'REJECT_TO_REVIEW') {
      nextStatus = 'REVIEW';
    } else if (action === 'REJECT_TO_DRAFT') {
      nextStatus = 'DRAFT';
      // Mark draft batches back to CALCULATED so they can be modified/recalculated
      await db
        .update(draftPayrollBatches)
        .set({ status: 'CALCULATED', updatedAt: new Date() })
        .where(and(eq(draftPayrollBatches.payrollPeriodId, id), eq(draftPayrollBatches.status, 'POSTED')));
      // Delete unapproved official results so they don't linger
      await db
        .delete(payrollEmployeeResults)
        .where(eq(payrollEmployeeResults.payrollPeriodId, id));
      // Revert any loan recoveries applied for this period
      try {
        await revertPayrollLoanRecoveries(id);
      } catch (revErr) {
        console.warn('Warning reverting loan recoveries for period', id, revErr);
      }
    } else if (action === 'REVOKE_APPROVAL') {
      nextStatus = 'REVIEW';
    }

    const [updated] = await db
      .update(payrollPeriods)
      .set({
        status: nextStatus,
        approvedDate: action === 'APPROVE' ? new Date() : (action === 'REVOKE_APPROVAL' || action === 'REJECT_TO_DRAFT' ? null : period.approvedDate),
        approvedBy: action === 'APPROVE' ? (req.dbUser?.id || req.user?.id) : (action === 'REVOKE_APPROVAL' || action === 'REJECT_TO_DRAFT' ? null : period.approvedBy),
        remarks: comments ? `${period.remarks || ''}\n[${action}]: ${comments}` : period.remarks,
        updatedAt: new Date(),
      })
      .where(eq(payrollPeriods.id, id))
      .returning();

    if (action === 'APPROVE') {
      try {
        await applyPayrollLoanRecoveries(id);
      } catch (syncErr) {
        console.warn('Warning applying loan recoveries on approval:', syncErr);
      }
    }

    await logAudit({
      userId: req.user?.id,
      action: 'UPDATE',
      module: 'payroll',
      tableName: 'payroll_periods',
      recordId: id,
      newState: { status: nextStatus, comments },
    });

    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 11. FINAL PAYROLL & CONTROLLED REOPENING
// ==========================================
payrollRouter.post('/periods/:id/finalize', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;

    const [period] = await db.select().from(payrollPeriods).where(eq(payrollPeriods.id, id));
    if (!period) return res.status(404).json({ error: 'Period not found' });

    if (period.status !== 'APPROVED') {
      return res.status(400).json({
        error: `Cannot finalize: Payroll must be in 'APPROVED' status first. Current: '${period.status}'`,
      });
    }

    // 1. Fetch employee results to perform strict allocation reconciliation
    const results = await db
      .select({
        res: payrollEmployeeResults,
        emp: employees,
      })
      .from(payrollEmployeeResults)
      .innerJoin(employees, eq(payrollEmployeeResults.employeeId, employees.id))
      .where(eq(payrollEmployeeResults.payrollPeriodId, id));

    const currentComps = await db
      .select()
      .from(employeeCompensation)
      .where(and(eq(employeeCompensation.companyId, period.companyId), eq(employeeCompensation.isCurrent, true)));
    const compByEmp = new Map(currentComps.map((c) => [c.employeeId, c]));

    // CRITICAL VALIDATION 1: Negative Net Salary Check
    const negativeNetSalary = results.find(
      (r) => Number(r.res.netSalary || 0) < 0 || r.res.isNegativeSalary
    );

    if (negativeNetSalary) {
      return res.status(400).json({
        error: `Cannot finalize payroll: Employee ${negativeNetSalary.emp.fullName} (${negativeNetSalary.emp.employeeId}) has a Negative Net Salary of Rs. ${Number(negativeNetSalary.res.netSalary).toLocaleString()}. Due to fewer worked days (${negativeNetSalary.res.workedDays} days) or deductions/loan recovery, total deductions exceed gross earnings. Please return to Draft to adjust loan or attendance deductions before finalization.`,
      });
    }

    // CRITICAL VALIDATION 2: If configured split cash allocation exceeds final net salary (exclude 100% CASH employees since full net pay is disbursed in cash)
    const invalidAllocation = results.find((r) => {
      const effectiveMethod = resolveEffectivePaymentMethod(compByEmp.get(r.emp.id), r.emp);
      if (effectiveMethod === 'CASH') return false;
      return (
        r.res.paymentReconciliationStatus === 'ALLOCATION_EXCEEDS_NET' ||
        (Number(r.res.cashSalaryAllocation || 0) > 0 &&
          Number(r.res.cashSalaryAllocation || 0) > Number(r.res.netSalary || 0))
      );
    });

    if (invalidAllocation) {
      return res.status(400).json({
        error: `Cannot finalize payroll: Employee ${invalidAllocation.emp.fullName} (${invalidAllocation.emp.employeeId}) has Cash Salary Allocation of Rs. ${Number(invalidAllocation.res.cashSalaryAllocation).toLocaleString()} which exceeds Final Payable Net Salary of Rs. ${Number(invalidAllocation.res.netSalary).toLocaleString()}. Please adjust the cash allocation before finalization.`,
      });
    }

    // 2. Lock period
    const [finalized] = await db
      .update(payrollPeriods)
      .set({
        status: 'FINALIZED',
        finalizedDate: new Date(),
        finalizedBy: req.user?.id || null,
        updatedAt: new Date(),
      })
      .where(eq(payrollPeriods.id, id))
      .returning();

    // Ensure all loan recoveries are applied and synchronized
    try {
      await applyPayrollLoanRecoveries(id);
    } catch (loanSyncErr) {
      console.warn('Warning applying loan recoveries on finalization:', loanSyncErr);
    }

    // 3. Lock employee results and generate historical salary slips snapshot with full split details
    for (const r of results) {
      await db
        .update(payrollEmployeeResults)
        .set({ finalizedStatus: 'FINALIZED' })
        .where(eq(payrollEmployeeResults.id, r.res.id));

      const slipNumber = `SLIP-${period.salaryMonth}-${r.res.id.slice(0, 6).toUpperCase()}`;
      const isSplit = Number(r.res.cashSalaryPayable) > 0 && Number(r.res.bankTransferPayable) > 0;
      const paymentMethodLabel = isSplit
        ? 'SPLIT (Cash + Bank)'
        : r.emp.salaryPaymentMethod === 'CROSS_CHEQUE'
        ? 'CROSS_CHEQUE'
        : Number(r.res.cashSalaryPayable) > 0 || r.emp.salaryPaymentMethod === 'CASH'
        ? 'CASH'
        : 'ONLINE_TRANSFER';

      const slipPayload = {
        slipNumber,
        payrollPeriodId: id,
        employeeId: r.res.employeeId,
        companyId: r.res.companyId,
        issueDate: new Date().toISOString().split('T')[0],
        grossEarnings: r.res.totalEarnings,
        totalDeductions: r.res.totalDeductions,
        netSalary: r.res.netSalary,
        taxableIncome: r.res.finalTaxableIncome,
        taxExemptAmount: r.res.approvedTaxExemptAmount,
        cashPayment: r.res.cashSalaryPayable,
        bankTransferPayment: r.res.bankTransferPayable,
        totalSalaryPaid: r.res.totalSalaryPaid,
        paymentMethod: paymentMethodLabel,
        isPublished: true,
        publishedAt: new Date(),
      };

      const existingSlips = await db
        .select({ id: salarySlips.id })
        .from(salarySlips)
        .where(
          and(
            eq(salarySlips.payrollPeriodId, id),
            eq(salarySlips.employeeId, r.res.employeeId)
          )
        )
        .orderBy(desc(salarySlips.publishedAt), desc(salarySlips.createdAt));

      if (existingSlips.length > 0) {
        const [keepSlip, ...duplicateSlips] = existingSlips;
        await db
          .update(salarySlips)
          .set(slipPayload)
          .where(eq(salarySlips.id, keepSlip.id));
        if (duplicateSlips.length > 0) {
          await db
            .delete(salarySlips)
            .where(inArray(salarySlips.id, duplicateSlips.map((d) => d.id)));
        }
      } else {
        await db.insert(salarySlips).values(slipPayload);
      }
    }

    await logAudit({
      userId: req.user?.id,
      action: 'UPDATE',
      module: 'payroll',
      tableName: 'payroll_periods',
      recordId: id,
      newState: { status: 'FINALIZED' },
    });

    res.json({
      success: true,
      message: `Payroll Period ${period.periodName} is successfully finalized and locked. ${results.length} salary slips generated.`,
      period: finalized,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Explicit Loan & Salary Advance Recoveries Synchronization endpoint
payrollRouter.post('/periods/:id/sync-loan-recoveries', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const result = await applyPayrollLoanRecoveries(id);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Authorized Controlled Reopening
payrollRouter.post('/periods/:id/reopen', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    if (!reason || reason.trim().length < 10) {
      return res.status(400).json({ error: 'A detailed reason (min 10 characters) is strictly required to reopen finalized payroll.' });
    }

    const [period] = await db.select().from(payrollPeriods).where(eq(payrollPeriods.id, id));
    if (!period) return res.status(404).json({ error: 'Period not found' });

    if (period.status !== 'FINALIZED' && period.status !== 'PAID') {
      return res.status(400).json({ error: `Period is in '${period.status}' state and does not need unlocking.` });
    }

    const [reopened] = await db
      .update(payrollPeriods)
      .set({
        status: 'REOPENED',
        reopenedDate: new Date(),
        reopenedBy: req.user?.id || null,
        reopenReason: reason,
        updatedAt: new Date(),
      })
      .where(eq(payrollPeriods.id, id))
      .returning();

    // Mark results back to DRAFT
    await db
      .update(payrollEmployeeResults)
      .set({ finalizedStatus: 'REOPENED' })
      .where(eq(payrollEmployeeResults.payrollPeriodId, id));

    await logAudit({
      userId: req.user?.id,
      action: 'UPDATE',
      module: 'payroll',
      tableName: 'payroll_periods',
      recordId: id,
      newState: { status: 'REOPENED', reason },
    });

    res.json({
      success: true,
      message: `Payroll Period reopened under authorized audit tracking.`,
      period: reopened,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 11B. INTEGRATED PAYROLL MONTH CLOSING
// ==========================================
payrollRouter.get('/periods/:id/closing-preflight', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const [period] = await db.select().from(payrollPeriods).where(eq(payrollPeriods.id, id));
    if (!period) return res.status(404).json({ error: 'Payroll Period not found' });

    const preflight = await getPeriodClosingPreflight(period.fiscalYearId || '', id);
    res.json(preflight);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

payrollRouter.post('/periods/:id/close', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { closingRemarks } = req.body;
    const [period] = await db.select().from(payrollPeriods).where(eq(payrollPeriods.id, id));
    if (!period) return res.status(404).json({ error: 'Payroll Period not found' });

    const result = await executeIntegratedPeriodClosing(
      period.fiscalYearId,
      id,
      req.user?.id,
      closingRemarks
    );

    res.json(result);
  } catch (err: any) {
    const statusCode = err.message?.includes('not found')
      ? 404
      : err.message?.includes('Violation') || err.message?.includes('already closed')
      ? 400
      : 500;
    res.status(statusCode).json({ error: err.message });
  }
});

// ==========================================
// 12. SALARY SLIPS
// ==========================================
payrollRouter.get('/slips', async (req: AuthRequest, res) => {
  try {
    const periodId = req.query.periodId as string | undefined;
    const companyId = req.query.companyId as string | undefined;

    const list = await db
      .select({
        slip: salarySlips,
        employee: employees,
        department: departments,
        designation: designations,
        period: payrollPeriods,
      })
      .from(salarySlips)
      .innerJoin(employees, eq(salarySlips.employeeId, employees.id))
      .innerJoin(payrollPeriods, eq(salarySlips.payrollPeriodId, payrollPeriods.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .where(
        and(
          periodId ? eq(salarySlips.payrollPeriodId, periodId) : sql`TRUE`,
          companyId ? eq(salarySlips.companyId, companyId) : sql`TRUE`
        )
      )
      .orderBy(employees.employeeId);

    const mappedSlips = list.map((l) => ({
      ...l.slip,
      employeeCode: l.employee.employeeId,
      employeeName: l.employee.fullName,
      departmentName: l.department?.departmentName || '—',
      designationTitle: l.designation?.designationName || '—',
      periodName: l.period.periodName,
      salaryMonth: l.period.salaryMonth,
    }));

    const uniqueSlips = deduplicateSalarySlips(
      mappedSlips,
      (s) => (s.payrollPeriodId && s.employeeId ? `${s.payrollPeriodId}::${s.employeeId}` : s.slipNumber),
      (s) => s.publishedAt || s.createdAt
    );

    res.json(uniqueSlips);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

payrollRouter.get('/slips/:slipId/detail', async (req: AuthRequest, res) => {
  try {
    const { slipId } = req.params;

    const [slip] = await db.select().from(salarySlips).where(eq(salarySlips.id, slipId));
    if (!slip) return res.status(404).json({ error: 'Salary slip not found' });

    const [employee] = await db.select().from(employees).where(eq(employees.id, slip.employeeId));
    const [department] = employee?.departmentId
      ? await db.select().from(departments).where(eq(departments.id, employee.departmentId))
      : [];
    const [designation] = employee?.designationId
      ? await db.select().from(designations).where(eq(designations.id, employee.designationId))
      : [];
    const [company] = await db.select().from(companies).where(eq(companies.id, slip.companyId));
    const [period] = await db.select().from(payrollPeriods).where(eq(payrollPeriods.id, slip.payrollPeriodId));
    const [empResult] = await db
      .select()
      .from(payrollEmployeeResults)
      .where(
        and(
          eq(payrollEmployeeResults.payrollPeriodId, slip.payrollPeriodId),
          eq(payrollEmployeeResults.employeeId, slip.employeeId)
        )
      );

    const components = await db
      .select()
      .from(payrollComponentResults)
      .where(
        and(
          eq(payrollComponentResults.payrollPeriodId, slip.payrollPeriodId),
          eq(payrollComponentResults.employeeId, slip.employeeId)
        )
      );

    const departmentName = department?.departmentName || '—';
    const designationTitle = designation?.designationName || '—';

    res.json({
      slip: {
        ...slip,
        departmentName,
        designationTitle,
      },
      employee: employee
        ? {
            ...employee,
            departmentName,
            designationTitle,
          }
        : employee,
      company,
      period,
      result: empResult,
      earnings: components.filter((c) => c.componentType === 'EARNING'),
      deductions: components.filter((c) => c.componentType === 'DEDUCTION'),
      employerContributions: components.filter((c) => c.componentType === 'EMPLOYER_CONTRIBUTION'),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 12.1 OFFICIAL SALARY SLIPS CRYSTAL REPORT
// ==========================================
payrollRouter.get('/salary-slips-report', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;
    const periodId = req.query.periodId as string | undefined;
    const salaryMonth = req.query.salaryMonth as string | undefined;
    const departmentId = req.query.departmentId as string | undefined;
    const paymentMethodFilter = req.query.paymentMethod as string | undefined;
    const search = ((req.query.search as string) || '').trim().toLowerCase();

    // 1. Get Company details (respect explicit companyId, otherwise align to periodId's company)
    let resolvedPeriodForLookup: typeof payrollPeriods.$inferSelect | undefined;
    if (periodId) {
      const [foundPer] = await db.select().from(payrollPeriods).where(eq(payrollPeriods.id, periodId)).limit(1);
      resolvedPeriodForLookup = foundPer;
    }

    const effectiveCompanyLookupId = companyId || resolvedPeriodForLookup?.companyId;
    const compQuery = effectiveCompanyLookupId ? eq(companies.id, effectiveCompanyLookupId) : sql`TRUE`;
    const [company] = await db.select().from(companies).where(compQuery).limit(1);
    const targetCompId = company?.id;

    // 2. Get Available Payroll Periods (unique per month for target company)
    const rawPeriods = await db
      .select()
      .from(payrollPeriods)
      .where(targetCompId ? eq(payrollPeriods.companyId, targetCompId) : sql`TRUE`)
      .orderBy(asc(payrollPeriods.salaryMonth), desc(payrollPeriods.createdAt));

    const seenMonths = new Set<string>();
    const allPeriods = rawPeriods.filter((p) => {
      const key = p.salaryMonth || p.periodName || p.id;
      if (seenMonths.has(key)) return false;
      seenMonths.add(key);
      return true;
    });

    // Determine target period (prefer latest finalized/paid/closed when none requested)
    let targetPeriod =
      [...allPeriods]
        .reverse()
        .find((p) => ['PAID', 'CLOSED', 'FINALIZED'].includes(String(p.status || '').toUpperCase())) ||
      allPeriods[allPeriods.length - 1];
    if (periodId) {
      targetPeriod =
        allPeriods.find((p) => p.id === periodId) ||
        (resolvedPeriodForLookup?.salaryMonth
          ? allPeriods.find((p) => p.salaryMonth === resolvedPeriodForLookup.salaryMonth)
          : undefined) ||
        targetPeriod;
    } else if (salaryMonth) {
      targetPeriod = allPeriods.find((p) => p.salaryMonth === salaryMonth) || targetPeriod;
    }

    // 3. Departments list for filters
    const allDepts = await db
      .select()
      .from(departments)
      .where(targetCompId ? or(eq(departments.companyId, targetCompId), isNull(departments.companyId)) : sql`TRUE`)
      .orderBy(departments.departmentName);

    // 4. Try loading finalized salarySlips first
    let rawSlips: any[] = [];
    if (targetPeriod) {
      const dbSlips = await db
        .select({
          slip: salarySlips,
          employee: employees,
          department: departments,
          designation: designations,
          period: payrollPeriods,
        })
        .from(salarySlips)
        .innerJoin(employees, eq(salarySlips.employeeId, employees.id))
        .innerJoin(payrollPeriods, eq(salarySlips.payrollPeriodId, payrollPeriods.id))
        .leftJoin(departments, eq(employees.departmentId, departments.id))
        .leftJoin(designations, eq(employees.designationId, designations.id))
        .where(
          and(
            eq(salarySlips.payrollPeriodId, targetPeriod.id),
            targetCompId ? eq(salarySlips.companyId, targetCompId) : sql`TRUE`,
            departmentId && departmentId !== 'ALL' ? eq(employees.departmentId, departmentId) : sql`TRUE`
          )
        )
        .orderBy(employees.employeeId);

      const uniqueDbSlips = deduplicateSalarySlips(
        dbSlips,
        (item) =>
          item.slip.payrollPeriodId && item.slip.employeeId
            ? `${item.slip.payrollPeriodId}::${item.slip.employeeId}`
            : item.slip.slipNumber,
        (item) => item.slip.publishedAt || item.slip.createdAt
      );

      if (uniqueDbSlips.length > 0) {
        for (const item of uniqueDbSlips) {
          const [bank] = await db
            .select()
            .from(employeeBankAccounts)
            .where(eq(employeeBankAccounts.employeeId, item.employee.id))
            .limit(1);

          const [empRes] = await db
            .select()
            .from(payrollEmployeeResults)
            .where(
              and(
                eq(payrollEmployeeResults.payrollPeriodId, targetPeriod.id),
                eq(payrollEmployeeResults.employeeId, item.employee.id)
              )
            );

          const comps = await db
            .select()
            .from(payrollComponentResults)
            .where(
              and(
                eq(payrollComponentResults.payrollPeriodId, targetPeriod.id),
                eq(payrollComponentResults.employeeId, item.employee.id)
              )
            );

          const earningsList = comps
            .filter((c) => c.componentType === 'EARNING')
            .map((c) => ({ componentName: c.componentName, amount: Number(c.amount || 0) }));

          const deductionsList = comps
            .filter((c) => c.componentType === 'DEDUCTION')
            .map((c) => ({ componentName: c.componentName, amount: Number(c.amount || 0) }));

          rawSlips.push({
            slipId: item.slip.id,
            slipNumber: item.slip.slipNumber,
            issueDate: item.slip.issueDate,
            employeeId: item.employee.id,
            employeeCode: item.employee.employeeId,
            fullName: item.employee.fullName,
            fatherName: item.employee.fatherName || 'N/A',
            cnic: item.employee.cnic || 'N/A',
            joiningDate: item.employee.joiningDate || 'N/A',
            gradeName: item.employee.gradeName || 'Standard',
            departmentName: item.department?.departmentName || 'General',
            designationName: item.designation?.designationName || 'Staff',
            paymentMethod: item.slip.paymentMethod || 'BANK_TRANSFER',
            bankName: bank?.bankName || 'Askari Bank Limited',
            accountTitle: bank?.accountTitle || item.employee.fullName,
            accountNumber: bank?.accountNumber || '—',
            iban: bank?.iban || '—',
            branchCode: bank?.branchCode || 'Main Corporate',
            workingDays: Number(empRes?.workingDays || targetPeriod.workingDays || 30),
            workedDays: Number(empRes?.workedDays || empRes?.workingDays || 30),
            paidLeaves: Number(empRes?.paidLeaves || 0),
            absentDays: Number(empRes?.absentDays || 0),
            lwpDays: Number(empRes?.lwpDays || 0),
            overtimeHours: Number(empRes?.overtimeHours || 0),
            basicSalary: Number(item.slip.grossEarnings || 0) * 0.6,
            grossEarnings: Number(item.slip.grossEarnings || 0),
            totalDeductions: Number(item.slip.totalDeductions || 0),
            netSalary: Number(item.slip.netSalary || 0),
            cashPayment: Number(item.slip.cashPayment || 0),
            bankTransferPayment: Number(item.slip.bankTransferPayment || item.slip.netSalary || 0),
            chequePayment: item.slip.paymentMethod === 'CROSS_CHEQUE' ? Number(item.slip.netSalary || 0) : 0,
            earningsList: earningsList.length > 0 ? earningsList : [
              { componentName: 'Basic Salary', amount: Number(item.slip.grossEarnings || 0) * 0.6 },
              { componentName: 'House Rent Allowance (HRA 45%)', amount: Number(item.slip.grossEarnings || 0) * 0.3 },
              { componentName: 'Utility Allowance (10%)', amount: Number(item.slip.grossEarnings || 0) * 0.1 },
            ],
            deductionsList: deductionsList.length > 0 ? deductionsList : [
              { componentName: 'Income Tax (FBR / WHT)', amount: Number(item.slip.taxableIncome || 0) > 0 ? Number(item.slip.totalDeductions || 0) : 0 },
              { componentName: 'EOBI Employee Contribution', amount: 130 },
              { componentName: 'PESSI Social Security', amount: Math.max(0, Number(item.slip.totalDeductions || 0) - 130) },
            ],
            taxableIncome: Number(item.slip.taxableIncome || 0),
            taxExemptAmount: Number(item.slip.taxExemptAmount || 0),
            eobiEmployerAmount: Number(empRes?.eobiEmployerAmount || 0),
            pessiEmployerAmount: Number(empRes?.pessiEmployerAmount || 0),
            totalEmployerCost: Number(empRes?.totalEmployerCost || item.slip.grossEarnings || 0),
          });
        }
      }
    }

    // If no finalized slips found, check draftPayrollEmployeeResults!
    if (rawSlips.length === 0 && targetPeriod) {
      const draftRes = await db
        .select({
          draft: draftPayrollEmployeeResults,
          employee: employees,
          department: departments,
          designation: designations,
        })
        .from(draftPayrollEmployeeResults)
        .innerJoin(employees, eq(draftPayrollEmployeeResults.employeeId, employees.id))
        .leftJoin(departments, eq(employees.departmentId, departments.id))
        .leftJoin(designations, eq(employees.designationId, designations.id))
        .where(
          and(
            eq(draftPayrollEmployeeResults.payrollPeriodId, targetPeriod.id),
            targetCompId ? eq(draftPayrollEmployeeResults.companyId, targetCompId) : sql`TRUE`,
            departmentId && departmentId !== 'ALL' ? eq(employees.departmentId, departmentId) : sql`TRUE`
          )
        )
        .orderBy(employees.employeeId);

      const draftIds = draftRes.map((x) => x.draft.id);
      const draftComps =
        draftIds.length > 0
          ? await db
              .select()
              .from(draftPayrollComponentResults)
              .where(inArray(draftPayrollComponentResults.draftEmployeeResultId, draftIds))
              .orderBy(draftPayrollComponentResults.componentType, draftPayrollComponentResults.componentCode)
          : [];
      const draftCompsByResultId: Record<string, typeof draftPayrollComponentResults.$inferSelect[]> = {};
      for (const c of draftComps) {
        if (!draftCompsByResultId[c.draftEmployeeResultId]) {
          draftCompsByResultId[c.draftEmployeeResultId] = [];
        }
        draftCompsByResultId[c.draftEmployeeResultId].push(c);
      }

      for (const item of draftRes) {
        const d = item.draft;
        const emp = item.employee;
        const rowComps = draftCompsByResultId[d.id] || [];
        const draftRowObj = { ...d, components: rowComps };

        const [bank] = await db
          .select()
          .from(employeeBankAccounts)
          .where(eq(employeeBankAccounts.employeeId, emp.id))
          .limit(1);

        const basicSalary = Number(d.basicSalary || 0);
        const hra = Number(d.hraAllowance || 0);
        const util = Number(d.utilityAllowance || 0);
        const med = Number(d.medicalAllowance || 0);
        const conv = Number(d.conveyanceAllowance || 0);
        const spec = Number(d.specialAllowance || 0);
        const fuel = Number(d.fuelAllowance || 0);
        const otAmt = getOvertimeAmountIncludingItemizedAdjustments(draftRowObj);
        const bonusArrAmt = getBonusArrearsExcludingItemizedAdjustments(draftRowObj);
        const gross = getGrossEarningsDisplayAmount(draftRowObj);

        const tax = Number(d.taxDeduction || 0);
        const eobi = Number(d.eobiDeduction || 0);
        const pessi = Number(d.pessiDeduction || 0);
        const loan = Number(d.loanDeduction || 0);
        const attDed = Number(d.attendanceDeduction || 0);
        const otherDed = Number(d.otherDeductions || 0);
        const totalDed = Number(d.totalDeductions || 0);
        const net = Number(d.netSalary || 0);
        const cashPay = Number(d.cashSalaryPayable || 0);
        const bankPay = Number(d.bankTransferPayable || 0);

        const earningsList: { componentName: string; amount: number }[] = [];
        const deductionsList: { componentName: string; amount: number }[] = [];

        if (rowComps.length > 0) {
          earningsList.push({ componentName: 'Basic Salary', amount: basicSalary });
          const excludedEarnCodes = new Set(['BASIC', 'OVERTIME', 'OT', 'BONUS', 'INCENTIVE', 'COMMISSION', 'ARREARS', 'GROSS', 'GROSS_SALARY']);
          for (const c of rowComps) {
            const typeUpper = String(c.componentType || '').toUpperCase();
            const codeUpper = String(c.componentCode || '').toUpperCase().trim();
            const amt = Number(c.amount || 0);
            if (amt <= 0) continue;
            if (typeUpper === 'EARNING' || typeUpper === 'REIMBURSEMENT') {
              if (excludedEarnCodes.has(codeUpper) || isOvertimeComponentRef(c)) continue;
              earningsList.push({
                componentName: c.componentName || c.componentCode || 'Allowance',
                amount: amt,
              });
            } else if (typeUpper === 'DEDUCTION') {
              deductionsList.push({
                componentName: c.componentName || c.componentCode || 'Deduction',
                amount: amt,
              });
            }
          }
          if (otAmt > 0) earningsList.push({ componentName: 'Overtime Wages', amount: otAmt });
          if (bonusArrAmt > 0) earningsList.push({ componentName: 'Bonus / Arrears / Incentives', amount: bonusArrAmt });
        } else {
          earningsList.push(
            { componentName: 'Basic Salary', amount: basicSalary },
            { componentName: 'House Rent Allowance (HRA 45%)', amount: hra },
            { componentName: 'Utility Allowance (10%)', amount: util },
          );
          if (med > 0) earningsList.push({ componentName: 'Medical Allowance', amount: med });
          if (conv > 0) earningsList.push({ componentName: 'Conveyance Allowance', amount: conv });
          if (spec > 0) earningsList.push({ componentName: 'Special Allowance', amount: spec });
          if (Number(d.otherAllowances || 0) > 0) {
            earningsList.push({ componentName: 'Other Allowances', amount: Number(d.otherAllowances || 0) });
          }
          if (fuel > 0) earningsList.push({ componentName: 'Fuel / Mileage Allowance', amount: fuel });
          if (otAmt > 0) earningsList.push({ componentName: 'Overtime Wages', amount: otAmt });
          if (bonusArrAmt > 0) earningsList.push({ componentName: 'Bonus / Arrears / Incentives', amount: bonusArrAmt });

          if (tax > 0) deductionsList.push({ componentName: 'Income Tax (FBR / WHT)', amount: tax });
          if (eobi > 0) deductionsList.push({ componentName: 'EOBI Employee Pension', amount: eobi });
          if (pessi > 0) deductionsList.push({ componentName: 'PESSI Social Security', amount: pessi });
          if (loan > 0) deductionsList.push({ componentName: 'Loan / Advance Recovery', amount: loan });
          if (attDed > 0) deductionsList.push({ componentName: 'Absenteeism / LOP Deduction', amount: attDed });
          if (otherDed > 0) deductionsList.push({ componentName: 'Other Statutory Deductions', amount: otherDed });
        }
        if (deductionsList.length === 0 && totalDed > 0) {
          deductionsList.push({ componentName: 'Statutory Payroll Deductions', amount: totalDed });
        }

        const payMethod = cashPay > 0 && bankPay > 0 ? 'SPLIT' : cashPay > 0 ? 'CASH' : 'BANK_TRANSFER';

        rawSlips.push({
          slipId: d.id,
          slipNumber: `CPI-SLIP-${targetPeriod.salaryMonth.replace('-', '')}-${emp.employeeId}`,
          issueDate: targetPeriod.endDate || new Date().toISOString().split('T')[0],
          employeeId: emp.id,
          employeeCode: emp.employeeId,
          fullName: emp.fullName,
          fatherName: emp.fatherName || 'N/A',
          cnic: emp.cnic || 'N/A',
          joiningDate: emp.joiningDate || 'N/A',
          gradeName: emp.gradeName || 'Standard',
          departmentName: item.department?.departmentName || 'General',
          designationName: item.designation?.designationName || 'Staff',
          paymentMethod: payMethod,
          bankName: bank?.bankName || 'Askari Bank Limited',
          accountTitle: bank?.accountTitle || emp.fullName,
          accountNumber: bank?.accountNumber || '—',
          iban: bank?.iban || '—',
          branchCode: bank?.branchCode || 'Main Corporate',
          workingDays: Number(d.workingDays || 31),
          workedDays: Number(d.workedDays || 28),
          paidLeaves: Number(d.paidLeaves || 0),
          absentDays: Number(d.absentDays || 0),
          lwpDays: Number(d.lwpDays || 0),
          overtimeHours: Number(d.overtimeNormalHours || 0) + Number(d.overtimeRestHours || 0),
          basicSalary,
          grossEarnings: gross,
          totalDeductions: totalDed,
          netSalary: net,
          cashPayment: cashPay,
          bankTransferPayment: bankPay,
          chequePayment: 0,
          earningsList,
          deductionsList,
          taxableIncome: Number(d.finalTaxableIncome || 0),
          taxExemptAmount: Number(d.approvedTaxExemptAmount || 0),
          eobiEmployerAmount: Number(d.eobiEmployerAmount || 0),
          pessiEmployerAmount: Number(d.pessiEmployerAmount || 0),
          totalEmployerCost: Number(d.totalEmployerCost || gross),
        });
      }
    }

    // Fallback: If still empty, pull active employees with compensation
    if (rawSlips.length === 0) {
      const activeEmps = await db
        .select({
          employee: employees,
          department: departments,
          designation: designations,
          compensation: employeeCompensation,
        })
        .from(employees)
        .leftJoin(departments, eq(employees.departmentId, departments.id))
        .leftJoin(designations, eq(employees.designationId, designations.id))
        .leftJoin(employeeCompensation, eq(employees.id, employeeCompensation.employeeId))
        .where(
          and(
            targetCompId ? eq(employees.companyId, targetCompId) : sql`TRUE`,
            targetPeriod?.startDate
              ? or(
                  and(eq(employees.status, 'ACTIVE'), isNull(employees.lastWorkingDate)),
                  gte(employees.lastWorkingDate, targetPeriod.startDate)
                )
              : eq(employees.status, 'ACTIVE'),
            targetPeriod?.endDate ? lte(employees.joiningDate, targetPeriod.endDate) : sql`TRUE`,
            departmentId && departmentId !== 'ALL' ? eq(employees.departmentId, departmentId) : sql`TRUE`
          )
        )
        .orderBy(employees.employeeId)
        .limit(20);

      const periodCode = (targetPeriod?.salaryMonth || new Date().toISOString().slice(0, 7)).replace('-', '');
      const [synthSettings] = targetCompId
        ? await db.select().from(payrollSettings).where(eq(payrollSettings.companyId, targetCompId)).limit(1)
        : [];
      const synthEnableTax = synthSettings?.enableIncomeTax !== false;
      const synthExemptCashTax = synthSettings?.exemptCashSalaryFromIncomeTax !== false;

      for (const item of activeEmps) {
        const emp = item.employee;
        const comp = item.compensation;

        const [bank] = await db
          .select()
          .from(employeeBankAccounts)
          .where(eq(employeeBankAccounts.employeeId, emp.id))
          .limit(1);

        const basic = Number(comp?.basicSalary || 35000);
        const hra = Number(comp?.houseRentAllowance || basic * 0.45);
        const util = Number(comp?.utilityAllowance || basic * 0.1);
        const med = Number(comp?.medicalAllowance || 0);
        const conv = Number(comp?.conveyanceAllowance || 0);
        const gross = basic + hra + util + med + conv;

        const effectivePayMethod = resolveEffectivePaymentMethod(comp, emp);
        const eobi = 130;
        const pessi = gross <= 37000 ? 400 : 0;
        const isCashExempt = synthExemptCashTax && effectivePayMethod === 'CASH';
        const tax = !synthEnableTax || isCashExempt ? 0 : (gross > 50000 ? Math.round((gross - 50000) * 0.05) : 0);
        const totalDed = eobi + pessi + tax;
        const net = gross - totalDed;

        rawSlips.push({
          slipId: `synth-${emp.id}`,
          slipNumber: `CPI-SLIP-${periodCode}-${emp.employeeId}`,
          issueDate: new Date().toISOString().split('T')[0],
          employeeId: emp.id,
          employeeCode: emp.employeeId,
          fullName: emp.fullName,
          fatherName: emp.fatherName || 'N/A',
          cnic: emp.cnic || 'N/A',
          joiningDate: emp.joiningDate || 'N/A',
          gradeName: emp.gradeName || 'Standard',
          departmentName: item.department?.departmentName || 'General',
          designationName: item.designation?.designationName || 'Staff',
          paymentMethod: emp.salaryPaymentMethod || 'BANK_TRANSFER',
          bankName: bank?.bankName || 'Askari Bank Limited',
          accountTitle: bank?.accountTitle || emp.fullName,
          accountNumber: bank?.accountNumber || '—',
          iban: bank?.iban || '—',
          branchCode: bank?.branchCode || 'Main Corporate',
          workingDays: 30,
          workedDays: 30,
          paidLeaves: 0,
          absentDays: 0,
          lwpDays: 0,
          overtimeHours: 0,
          basicSalary: basic,
          grossEarnings: gross,
          totalDeductions: totalDed,
          netSalary: net,
          cashPayment: emp.salaryPaymentMethod === 'CASH' ? net : 0,
          bankTransferPayment: emp.salaryPaymentMethod === 'CASH' ? 0 : net,
          chequePayment: 0,
          earningsList: [
            { componentName: 'Basic Salary', amount: basic },
            { componentName: 'House Rent Allowance (HRA 45%)', amount: hra },
            { componentName: 'Utility Allowance (10%)', amount: util },
            ...(med > 0 ? [{ componentName: 'Medical Allowance', amount: med }] : []),
            ...(conv > 0 ? [{ componentName: 'Conveyance Allowance', amount: conv }] : []),
          ],
          deductionsList: [
            ...(tax > 0 ? [{ componentName: 'Income Tax (FBR / WHT)', amount: tax }] : []),
            { componentName: 'EOBI Employee Pension', amount: eobi },
            ...(pessi > 0 ? [{ componentName: 'PESSI Social Security', amount: pessi }] : []),
          ],
          taxableIncome: gross > 50000 ? gross : 0,
          taxExemptAmount: 0,
          eobiEmployerAmount: eobi * 5,
          pessiEmployerAmount: pessi * 6,
          totalEmployerCost: gross + (eobi * 5) + (pessi * 6),
        });
      }
    }

    // Apply search filter
    let filteredSlips = rawSlips;
    if (search) {
      filteredSlips = filteredSlips.filter(
        (s) =>
          s.fullName.toLowerCase().includes(search) ||
          s.employeeCode.toLowerCase().includes(search) ||
          s.slipNumber.toLowerCase().includes(search) ||
          s.departmentName.toLowerCase().includes(search)
      );
    }

    // Apply paymentMethod filter
    if (paymentMethodFilter && paymentMethodFilter !== 'ALL') {
      filteredSlips = filteredSlips.filter((s) => s.paymentMethod === paymentMethodFilter);
    }

    // Calculate Summary
    const summary = {
      totalSlipsCount: filteredSlips.length,
      totalGrossEarnings: filteredSlips.reduce((acc, s) => acc + s.grossEarnings, 0),
      totalDeductions: filteredSlips.reduce((acc, s) => acc + s.totalDeductions, 0),
      totalNetSalary: filteredSlips.reduce((acc, s) => acc + s.netSalary, 0),
      totalCashDisbursement: filteredSlips.reduce((acc, s) => acc + s.cashPayment, 0),
      totalBankDisbursement: filteredSlips.reduce((acc, s) => acc + s.bankTransferPayment, 0),
      totalChequeDisbursement: filteredSlips.reduce((acc, s) => acc + s.chequePayment, 0),
      totalTaxWithheld: filteredSlips.reduce((acc, s) => acc + (s.taxableIncome > 0 ? s.totalDeductions : 0), 0),
    };

    res.json({
      meta: {
        companyName: company?.companyName || 'Continental Plastic Industries (Pvt) Ltd.',
        legalName: company?.legalName || company?.companyName || 'Continental Plastic Industries (Pvt) Ltd.',
        address: company?.address || 'Plot 42, Block 6, PECHS Industrial Area',
        city: company?.city || 'Karachi',
        phone: company?.phone || '+92 21 34567890',
        email: company?.email || 'hr@continentalpi.com',
        ntn: company?.ntn || '4392817-4',
        periodName: targetPeriod?.periodName || 'Current Period',
        salaryMonth: targetPeriod?.salaryMonth || new Date().toISOString().slice(0, 7),
        periodStartDate: targetPeriod?.startDate || '—',
        periodEndDate: targetPeriod?.endDate || '—',
        workingDays: targetPeriod?.workingDays || 30,
        generatedAt: new Date().toISOString(),
      },
      periods: allPeriods.map((p) => ({
        id: p.id,
        periodName: p.periodName,
        salaryMonth: p.salaryMonth,
        status: p.status,
      })),
      departments: allDepts.map((d) => ({
        id: d.id,
        name: d.departmentName,
      })),
      summary,
      slips: filteredSlips,
    });
  } catch (err: any) {
    console.error('Error generating salary slips report:', err);
    res.status(500).json({ error: err.message || 'Failed to generate salary slips report' });
  }
});

// ==========================================
// 12.15 MONTHLY EOBI RETURN REPORT (HR-EOB-01)
// ==========================================
payrollRouter.get('/monthly-eobi-report', async (req: AuthRequest, res) => {
  try {
    const rawCompanyParam = req.query.companyId || req.query.company;
    const requestedCompanyId = sanitizeUuid(rawCompanyParam);
    const requestedCompanyName =
      !requestedCompanyId && rawCompanyParam && String(rawCompanyParam) !== 'ALL'
        ? sanitizeString(rawCompanyParam, '')
        : '';

    const rawPeriodParam = req.query.periodId || req.query.period;
    const requestedPeriodId = sanitizeUuid(rawPeriodParam);
    const requestedMonthRaw =
      sanitizeString(req.query.month, '') ||
      (!requestedPeriodId && rawPeriodParam ? sanitizeString(rawPeriodParam, '') : '');
    const requestedMonth = /^\d{4}-\d{2}/.test(requestedMonthRaw)
      ? requestedMonthRaw.slice(0, 7)
      : '';

    const rawDeptParam = req.query.departmentId || req.query.department;
    const requestedDeptId = sanitizeUuid(rawDeptParam);
    const searchParam = (sanitizeString(req.query.search, '') || '').slice(0, 120).toLowerCase();
    const includeDraft = String(req.query.includeDraft || 'false').toLowerCase() === 'true';
    const onlyWithEobi = String(req.query.onlyWithEobi ?? 'true').toLowerCase() !== 'false';

    // 1. Resolve Company scope (enforce user dataScope when restricted)
    const userScopeCompanyId =
      req.user && !req.user.isSuperAdmin && req.user.dataScope !== 'ALL' && req.user.companyId
        ? req.user.companyId
        : undefined;

    const allCompanies = await db
      .select({ id: companies.id, companyName: companies.companyName, companyCode: companies.companyCode })
      .from(companies)
      .where(userScopeCompanyId ? eq(companies.id, userScopeCompanyId) : sql`TRUE`)
      .orderBy(asc(companies.companyName));

    let selectedCompany = userScopeCompanyId
      ? allCompanies.find((c) => c.id === userScopeCompanyId)
      : requestedCompanyId
      ? allCompanies.find((c) => c.id === requestedCompanyId)
      : requestedCompanyName
      ? allCompanies.find((c) => c.companyName.toLowerCase() === requestedCompanyName.toLowerCase())
      : undefined;

    if (!selectedCompany && allCompanies.length > 0) {
      selectedCompany = allCompanies[0];
    }
    const targetCompId = selectedCompany?.id;

    // 2. Load Payroll Periods & Departments for selected Company
    const periodRows = await db
      .select({
        id: payrollPeriods.id,
        companyId: payrollPeriods.companyId,
        periodName: payrollPeriods.periodName,
        salaryMonth: payrollPeriods.salaryMonth,
        startDate: payrollPeriods.startDate,
        endDate: payrollPeriods.endDate,
        status: payrollPeriods.status,
      })
      .from(payrollPeriods)
      .where(targetCompId ? eq(payrollPeriods.companyId, targetCompId) : sql`TRUE`)
      .orderBy(asc(payrollPeriods.salaryMonth), desc(payrollPeriods.createdAt));

    const deptRows = await db
      .select({ id: departments.id, departmentName: departments.departmentName })
      .from(departments)
      .where(targetCompId ? or(eq(departments.companyId, targetCompId), isNull(departments.companyId)) : sql`TRUE`)
      .orderBy(asc(departments.departmentName));

    // Resolve selected payroll period (by UUID, then YYYY-MM month, then latest finalized/active period)
    let selectedPeriod = requestedPeriodId
      ? periodRows.find((p) => p.id === requestedPeriodId)
      : undefined;
    if (!selectedPeriod && requestedMonth) {
      selectedPeriod = periodRows.find((p) => String(p.salaryMonth || '').startsWith(requestedMonth));
    }
    if (!selectedPeriod && periodRows.length > 0 && !requestedPeriodId && !requestedMonth) {
      selectedPeriod =
        [...periodRows]
          .reverse()
          .find((p) => ['PAID', 'CLOSED', 'FINALIZED'].includes(String(p.status || '').toUpperCase())) ||
        periodRows[0];
    }

    const effectiveMonth = selectedPeriod?.salaryMonth || requestedMonth || new Date().toISOString().slice(0, 7);
    const defaultMonthDays = getDaysInSalaryMonth(effectiveMonth);

    // Check if an unposted draft batch exists for the selected period
    let draftBatchMeta: { id: string; batchNumber: string; status: string } | null = null;
    if (selectedPeriod) {
      const [activeDraft] = await db
        .select({
          id: draftPayrollBatches.id,
          batchNumber: draftPayrollBatches.batchNumber,
          status: draftPayrollBatches.status,
        })
        .from(draftPayrollBatches)
        .where(
          and(
            eq(draftPayrollBatches.payrollPeriodId, selectedPeriod.id),
            eq(draftPayrollBatches.isCurrent, true),
            ne(draftPayrollBatches.status, 'DRAFT_DISCARDED')
          )
        )
        .orderBy(desc(draftPayrollBatches.createdAt))
        .limit(1);
      if (activeDraft) draftBatchMeta = activeDraft;
    }

    // 3. Fetch payroll calculation records (finalized + optional draft)
    const rawInputs: MonthlyEobiRowInput[] = [];
    const seenEmpIds = new Set<string>();
    const finalizedRows = selectedPeriod
      ? await db
          .select({
            employeeDbId: employees.id,
            employeeCode: employees.employeeId,
            employeeName: employees.fullName,
            fatherName: employees.fatherName,
            dateOfBirth: employees.dateOfBirth,
            dateOfJoining: employees.joiningDate,
            dateOfExit: employees.lastWorkingDate,
            departmentId: payrollEmployeeResults.departmentId,
            departmentName: departments.departmentName,
            totalDays: payrollEmployeeResults.totalDays,
            eobiDeduction: payrollEmployeeResults.eobiDeduction,
            eobiEmployerAmount: payrollEmployeeResults.eobiEmployerAmount,
          })
          .from(payrollEmployeeResults)
          .innerJoin(employees, eq(payrollEmployeeResults.employeeId, employees.id))
          .leftJoin(departments, eq(payrollEmployeeResults.departmentId, departments.id))
          .where(
            and(
              eq(payrollEmployeeResults.payrollPeriodId, selectedPeriod.id),
              targetCompId ? eq(payrollEmployeeResults.companyId, targetCompId) : sql`TRUE`,
              requestedDeptId ? eq(payrollEmployeeResults.departmentId, requestedDeptId) : sql`TRUE`
            )
          )
      : [];

    for (const r of finalizedRows) {
      seenEmpIds.add(r.employeeDbId);
      rawInputs.push({
        employeeDbId: r.employeeDbId,
        employeeCode: r.employeeCode,
        employeeName: r.employeeName,
        fatherName: r.fatherName,
        dateOfBirth: r.dateOfBirth,
        dateOfJoining: r.dateOfJoining,
        dateOfExit: r.dateOfExit,
        departmentId: r.departmentId,
        departmentName: r.departmentName,
        daysWorked: Number(r.totalDays) > 0 ? Number(r.totalDays) : defaultMonthDays,
        employerContribution: Number(r.eobiEmployerAmount || 0),
        employeeContribution: Number(r.eobiDeduction || 0),
        source: 'FINALIZED',
      });
    }

    if (includeDraft && selectedPeriod && draftBatchMeta) {
      const draftRows = await db
        .select({
          employeeDbId: employees.id,
          employeeCode: employees.employeeId,
          employeeName: employees.fullName,
          fatherName: employees.fatherName,
          dateOfBirth: employees.dateOfBirth,
          dateOfJoining: employees.joiningDate,
          dateOfExit: employees.lastWorkingDate,
          departmentId: draftPayrollEmployeeResults.departmentId,
          departmentName: departments.departmentName,
          totalDays: draftPayrollEmployeeResults.totalDays,
          eobiDeduction: draftPayrollEmployeeResults.eobiDeduction,
          eobiEmployerAmount: draftPayrollEmployeeResults.eobiEmployerAmount,
        })
        .from(draftPayrollEmployeeResults)
        .innerJoin(employees, eq(draftPayrollEmployeeResults.employeeId, employees.id))
        .leftJoin(departments, eq(draftPayrollEmployeeResults.departmentId, departments.id))
        .where(
          and(
            eq(draftPayrollEmployeeResults.draftBatchId, draftBatchMeta.id),
            targetCompId ? eq(draftPayrollEmployeeResults.companyId, targetCompId) : sql`TRUE`,
            requestedDeptId ? eq(draftPayrollEmployeeResults.departmentId, requestedDeptId) : sql`TRUE`
          )
        );

      for (const r of draftRows) {
        if (seenEmpIds.has(r.employeeDbId)) continue;
        seenEmpIds.add(r.employeeDbId);
        rawInputs.push({
          employeeDbId: r.employeeDbId,
          employeeCode: r.employeeCode,
          employeeName: r.employeeName,
          fatherName: r.fatherName,
          dateOfBirth: r.dateOfBirth,
          dateOfJoining: r.dateOfJoining,
          dateOfExit: r.dateOfExit,
          departmentId: r.departmentId,
          departmentName: r.departmentName,
          daysWorked: Number(r.totalDays) > 0 ? Number(r.totalDays) : defaultMonthDays,
          employerContribution: Number(r.eobiEmployerAmount || 0),
          employeeContribution: Number(r.eobiDeduction || 0),
          source: 'DRAFT',
        });
      }
    }

    // 4. Batch-load EOBI registration numbers & CNIC / old NIC documents
    const empIds = Array.from(seenEmpIds);
    let eobiNoByEmp = new Map<string, string>();
    const cnicByEmp = new Map<string, string>();
    const oldNicByEmp = new Map<string, string>();

    if (empIds.length > 0) {
      eobiNoByEmp = await loadEobiRegistrationMap(empIds);

      const docRows = await db
        .select({
          employeeId: employeeIdentityDocuments.employeeId,
          documentType: employeeIdentityDocuments.documentType,
          documentNumber: employeeIdentityDocuments.documentNumber,
        })
        .from(employeeIdentityDocuments)
        .where(inArray(employeeIdentityDocuments.employeeId, empIds))
        .orderBy(desc(employeeIdentityDocuments.createdAt));

      for (const dr of docRows) {
        const dt = String(dr.documentType || '').trim().toUpperCase();
        const docNo = String(dr.documentNumber || '').trim();
        if (!docNo) continue;
        const empKey = normalizeEmployeeLookupKey(dr.employeeId);
        if ((dt === 'CNIC' || dt === 'SMART CARD' || dt === 'SMART_CARD') && !cnicByEmp.has(empKey)) {
          cnicByEmp.set(empKey, docNo);
        } else if ((dt === 'NIC' || dt === 'OLD NIC' || dt === 'OLD_NIC') && !oldNicByEmp.has(empKey)) {
          oldNicByEmp.set(empKey, docNo);
        }
      }
    }

    const enrichedInputs = rawInputs
      .map((item) => {
        const empKey = normalizeEmployeeLookupKey(item.employeeDbId);
        return {
          ...item,
          eobiNumber: eobiNoByEmp.get(empKey) || '',
          cnic: cnicByEmp.get(empKey) || '',
          oldNic: oldNicByEmp.get(empKey) || '',
        };
      })
      .filter((item) => {
        if (!searchParam) return true;
        return (
          item.employeeCode.toLowerCase().includes(searchParam) ||
          item.employeeName.toLowerCase().includes(searchParam) ||
          item.fatherName.toLowerCase().includes(searchParam) ||
          (item.eobiNumber || '').toLowerCase().includes(searchParam) ||
          (item.cnic || '').toLowerCase().includes(searchParam)
        );
      });

    const { rows, totals } = buildMonthlyEobiRows(enrichedInputs, {
      onlyWithEobiContribution: onlyWithEobi,
    });

    res.json({
      meta: {
        formCode: 'HR-EOB-01',
        title: formatEobiReturnTitle(effectiveMonth),
        salaryMonth: effectiveMonth,
        companyId: selectedCompany?.id || null,
        companyName: selectedCompany?.companyName || 'Enterprise HRMS',
        periodId: selectedPeriod?.id || null,
        periodName: selectedPeriod?.periodName || effectiveMonth,
        periodStatus: selectedPeriod?.status || null,
        monthDays: defaultMonthDays,
        hasFinalizedData: finalizedRows.length > 0,
        hasDraftBatch: Boolean(draftBatchMeta),
        draftBatchNumber: draftBatchMeta?.batchNumber || null,
        includeDraft,
        onlyWithEobi,
        generatedAt: new Date().toISOString(),
      },
      companies: allCompanies,
      periods: periodRows,
      departments: deptRows,
      rows,
      totals,
    });
  } catch (err: any) {
    console.error('Error generating Monthly EOBI Report:', err);
    res.status(500).json({ error: 'Failed to generate Monthly EOBI Report' });
  }
});

// ==========================================
// 12.16 MONTHLY PESSI RETURN REPORT (HR-PES-01)
// ==========================================
payrollRouter.get('/monthly-pessi-report', async (req: AuthRequest, res) => {
  try {
    const rawCompanyParam = req.query.companyId || req.query.company;
    const requestedCompanyId = sanitizeUuid(rawCompanyParam);
    const requestedCompanyName =
      !requestedCompanyId && rawCompanyParam && String(rawCompanyParam) !== 'ALL'
        ? sanitizeString(rawCompanyParam, '')
        : '';

    const rawPeriodParam = req.query.periodId || req.query.period;
    const requestedPeriodId = sanitizeUuid(rawPeriodParam);
    const requestedMonthRaw =
      sanitizeString(req.query.month, '') ||
      (!requestedPeriodId && rawPeriodParam ? sanitizeString(rawPeriodParam, '') : '');
    const requestedMonth = /^\d{4}-\d{2}/.test(requestedMonthRaw)
      ? requestedMonthRaw.slice(0, 7)
      : '';

    const rawDeptParam = req.query.departmentId || req.query.department;
    const requestedDeptId = sanitizeUuid(rawDeptParam);
    const searchParam = (sanitizeString(req.query.search, '') || '').slice(0, 120).toLowerCase();
    const includeDraft = String(req.query.includeDraft || 'false').toLowerCase() === 'true';
    const onlyWithPessi = String(req.query.onlyWithPessi ?? 'true').toLowerCase() !== 'false';

    // 1. Resolve Company scope (enforce user dataScope when restricted)
    const userScopeCompanyId =
      req.user && !req.user.isSuperAdmin && req.user.dataScope !== 'ALL' && req.user.companyId
        ? req.user.companyId
        : undefined;

    const allCompanies = await db
      .select({ id: companies.id, companyName: companies.companyName, companyCode: companies.companyCode })
      .from(companies)
      .where(userScopeCompanyId ? eq(companies.id, userScopeCompanyId) : sql`TRUE`)
      .orderBy(asc(companies.companyName));

    let selectedCompany = userScopeCompanyId
      ? allCompanies.find((c) => c.id === userScopeCompanyId)
      : requestedCompanyId
      ? allCompanies.find((c) => c.id === requestedCompanyId)
      : requestedCompanyName
      ? allCompanies.find((c) => c.companyName.toLowerCase() === requestedCompanyName.toLowerCase())
      : undefined;

    if (!selectedCompany && allCompanies.length > 0) {
      selectedCompany = allCompanies[0];
    }
    const targetCompId = selectedCompany?.id;

    // 2. Load Payroll Periods, Departments & Designations for selected Company
    const [periodRows, deptRows, desigRows] = await Promise.all([
      db
        .select({
          id: payrollPeriods.id,
          companyId: payrollPeriods.companyId,
          periodName: payrollPeriods.periodName,
          salaryMonth: payrollPeriods.salaryMonth,
          startDate: payrollPeriods.startDate,
          endDate: payrollPeriods.endDate,
          status: payrollPeriods.status,
        })
        .from(payrollPeriods)
        .where(targetCompId ? eq(payrollPeriods.companyId, targetCompId) : sql`TRUE`)
        .orderBy(asc(payrollPeriods.salaryMonth), desc(payrollPeriods.createdAt)),
      db
        .select({ id: departments.id, departmentName: departments.departmentName })
        .from(departments)
        .where(targetCompId ? or(eq(departments.companyId, targetCompId), isNull(departments.companyId)) : sql`TRUE`)
        .orderBy(asc(departments.departmentName)),
      db
        .select({ id: designations.id, designationName: designations.designationName })
        .from(designations),
    ]);

    const desigNameById = new Map<string, string>();
    for (const d of desigRows) {
      desigNameById.set(d.id, d.designationName);
    }

    // Resolve selected payroll period (by UUID, then YYYY-MM month, then latest finalized/active period)
    let selectedPeriod = requestedPeriodId
      ? periodRows.find((p) => p.id === requestedPeriodId)
      : undefined;
    if (!selectedPeriod && requestedMonth) {
      selectedPeriod = periodRows.find((p) => String(p.salaryMonth || '').startsWith(requestedMonth));
    }
    if (!selectedPeriod && periodRows.length > 0 && !requestedPeriodId && !requestedMonth) {
      selectedPeriod =
        [...periodRows]
          .reverse()
          .find((p) => ['PAID', 'CLOSED', 'FINALIZED'].includes(String(p.status || '').toUpperCase())) ||
        periodRows[0];
    }

    const effectiveMonth = selectedPeriod?.salaryMonth || requestedMonth || new Date().toISOString().slice(0, 7);
    const defaultMonthDays = getDaysInSalaryMonth(effectiveMonth);

    // Check if an unposted draft batch exists for the selected period
    let draftBatchMeta: { id: string; batchNumber: string; status: string } | null = null;
    if (selectedPeriod) {
      const [activeDraft] = await db
        .select({
          id: draftPayrollBatches.id,
          batchNumber: draftPayrollBatches.batchNumber,
          status: draftPayrollBatches.status,
        })
        .from(draftPayrollBatches)
        .where(
          and(
            eq(draftPayrollBatches.payrollPeriodId, selectedPeriod.id),
            eq(draftPayrollBatches.isCurrent, true),
            ne(draftPayrollBatches.status, 'DRAFT_DISCARDED')
          )
        )
        .orderBy(desc(draftPayrollBatches.createdAt))
        .limit(1);
      if (activeDraft) draftBatchMeta = activeDraft;
    }

    // 3. Fetch payroll calculation records (finalized + optional draft)
    const rawInputs: MonthlyPessiRowInput[] = [];
    const seenEmpIds = new Set<string>();
    const finalizedRows = selectedPeriod
      ? await db
          .select({
            employeeDbId: employees.id,
            employeeCode: employees.employeeId,
            employeeName: employees.fullName,
            fatherName: employees.fatherName,
            gender: employees.gender,
            mobileNumber: employees.mobileNumber,
            empDesignationId: employees.designationId,
            snapshotDesignationId: payrollEmployeeResults.designationId,
            departmentId: payrollEmployeeResults.departmentId,
            departmentName: departments.departmentName,
            totalDays: payrollEmployeeResults.totalDays,
            pessiDeduction: payrollEmployeeResults.pessiDeduction,
          })
          .from(payrollEmployeeResults)
          .innerJoin(employees, eq(payrollEmployeeResults.employeeId, employees.id))
          .leftJoin(departments, eq(payrollEmployeeResults.departmentId, departments.id))
          .where(
            and(
              eq(payrollEmployeeResults.payrollPeriodId, selectedPeriod.id),
              targetCompId ? eq(payrollEmployeeResults.companyId, targetCompId) : sql`TRUE`,
              requestedDeptId ? eq(payrollEmployeeResults.departmentId, requestedDeptId) : sql`TRUE`
            )
          )
      : [];

    for (const r of finalizedRows) {
      seenEmpIds.add(r.employeeDbId);
      const desigId = r.snapshotDesignationId || r.empDesignationId;
      rawInputs.push({
        employeeDbId: r.employeeDbId,
        employeeCode: r.employeeCode,
        employeeName: r.employeeName,
        fatherName: r.fatherName,
        designation: (desigId && desigNameById.get(desigId)) || '',
        departmentId: r.departmentId,
        departmentName: r.departmentName,
        workingDays: Number(r.totalDays) > 0 ? Number(r.totalDays) : defaultMonthDays,
        pessiContribution: Number(r.pessiDeduction || 0),
        mobileNo: r.mobileNumber,
        gender: r.gender,
        source: 'FINALIZED',
      });
    }

    if (includeDraft && selectedPeriod && draftBatchMeta) {
      const draftRows = await db
        .select({
          employeeDbId: employees.id,
          employeeCode: employees.employeeId,
          employeeName: employees.fullName,
          fatherName: employees.fatherName,
          gender: employees.gender,
          mobileNumber: employees.mobileNumber,
          empDesignationId: employees.designationId,
          snapshotDesignationId: draftPayrollEmployeeResults.designationId,
          departmentId: draftPayrollEmployeeResults.departmentId,
          departmentName: departments.departmentName,
          totalDays: draftPayrollEmployeeResults.totalDays,
          pessiDeduction: draftPayrollEmployeeResults.pessiDeduction,
        })
        .from(draftPayrollEmployeeResults)
        .innerJoin(employees, eq(draftPayrollEmployeeResults.employeeId, employees.id))
        .leftJoin(departments, eq(draftPayrollEmployeeResults.departmentId, departments.id))
        .where(
          and(
            eq(draftPayrollEmployeeResults.draftBatchId, draftBatchMeta.id),
            targetCompId ? eq(draftPayrollEmployeeResults.companyId, targetCompId) : sql`TRUE`,
            requestedDeptId ? eq(draftPayrollEmployeeResults.departmentId, requestedDeptId) : sql`TRUE`
          )
        );

      for (const r of draftRows) {
        if (seenEmpIds.has(r.employeeDbId)) continue;
        seenEmpIds.add(r.employeeDbId);
        const desigId = r.snapshotDesignationId || r.empDesignationId;
        rawInputs.push({
          employeeDbId: r.employeeDbId,
          employeeCode: r.employeeCode,
          employeeName: r.employeeName,
          fatherName: r.fatherName,
          designation: (desigId && desigNameById.get(desigId)) || '',
          departmentId: r.departmentId,
          departmentName: r.departmentName,
          workingDays: Number(r.totalDays) > 0 ? Number(r.totalDays) : defaultMonthDays,
          pessiContribution: Number(r.pessiDeduction || 0),
          mobileNo: r.mobileNumber,
          gender: r.gender,
          source: 'DRAFT',
        });
      }
    }

    // 4. Batch-load latest CNIC documents
    const empIds = Array.from(seenEmpIds);
    const cnicByEmp = new Map<string, string>();
    if (empIds.length > 0) {
      const docRows = await db
        .select({
          employeeId: employeeIdentityDocuments.employeeId,
          documentType: employeeIdentityDocuments.documentType,
          documentNumber: employeeIdentityDocuments.documentNumber,
        })
        .from(employeeIdentityDocuments)
        .where(inArray(employeeIdentityDocuments.employeeId, empIds))
        .orderBy(desc(employeeIdentityDocuments.createdAt));

      for (const dr of docRows) {
        const dt = String(dr.documentType || '').trim().toUpperCase();
        if (!dr.documentNumber) continue;
        if ((dt === 'CNIC' || dt === 'SMART CARD' || dt === 'SMART_CARD') && !cnicByEmp.has(dr.employeeId)) {
          cnicByEmp.set(dr.employeeId, dr.documentNumber);
        }
      }
    }

    const enrichedInputs = rawInputs
      .map((item) => ({
        ...item,
        cnic: cnicByEmp.get(item.employeeDbId) || '',
      }))
      .filter((item) => {
        if (!searchParam) return true;
        const cnicDigits = (item.cnic || '').replace(/[-\s]/g, '').toLowerCase();
        return (
          item.employeeCode.toLowerCase().includes(searchParam) ||
          item.employeeName.toLowerCase().includes(searchParam) ||
          item.fatherName.toLowerCase().includes(searchParam) ||
          (item.designation || '').toLowerCase().includes(searchParam) ||
          (item.cnic || '').toLowerCase().includes(searchParam) ||
          cnicDigits.includes(searchParam.replace(/[-\s]/g, '')) ||
          (item.mobileNo || '').toLowerCase().includes(searchParam)
        );
      });

    const { rows, totals } = buildMonthlyPessiRows(enrichedInputs, {
      onlyWithPessiContribution: onlyWithPessi,
    });

    res.json({
      meta: {
        formCode: 'HR-PES-01',
        title: formatPessiReturnTitle(effectiveMonth),
        salaryMonth: effectiveMonth,
        companyId: selectedCompany?.id || null,
        companyName: selectedCompany?.companyName || 'Enterprise HRMS',
        periodId: selectedPeriod?.id || null,
        periodName: selectedPeriod?.periodName || effectiveMonth,
        periodStatus: selectedPeriod?.status || null,
        monthDays: defaultMonthDays,
        hasFinalizedData: finalizedRows.length > 0,
        hasDraftBatch: Boolean(draftBatchMeta),
        draftBatchNumber: draftBatchMeta?.batchNumber || null,
        includeDraft,
        onlyWithPessi,
        generatedAt: new Date().toISOString(),
      },
      companies: allCompanies,
      periods: periodRows,
      departments: deptRows,
      rows,
      totals,
    });
  } catch (err: any) {
    console.error('Error generating Monthly PESSI Report:', err);
    res.status(500).json({ error: 'Failed to generate Monthly PESSI Report' });
  }
});

// ==========================================
// 12.17 EOBI & PESSI CONTRIBUTION HISTORY REPORT (HR-EPH-01)
// ==========================================
payrollRouter.get('/eobi-pessi-history-report', async (req: AuthRequest, res) => {
  try {
    const defaults = getDefaultFiscalRange();
    const fromDate = sanitizeDate(req.query.fromDate) || defaults.fromDate;
    const toDate = sanitizeDate(req.query.toDate) || defaults.toDate;

    const rawCompanyParam = req.query.companyId || req.query.company;
    const requestedCompanyId = sanitizeUuid(rawCompanyParam);
    const requestedCompanyName =
      !requestedCompanyId && rawCompanyParam && String(rawCompanyParam) !== 'ALL'
        ? sanitizeString(rawCompanyParam, '')
        : '';

    const rawDeptParam = req.query.departmentId || req.query.department;
    const requestedDeptId = sanitizeUuid(rawDeptParam);
    const requestedEmpId = sanitizeUuid(req.query.employeeId);
    const searchParam = (sanitizeString(req.query.search, '') || '').slice(0, 120).toLowerCase();

    const rawType = String(req.query.contributionType || 'ALL').toUpperCase();
    const contributionType: ContributionTypeFilter =
      rawType === 'EOBI' || rawType === 'PESSI' ? rawType : 'ALL';
    const includeDraft = String(req.query.includeDraft || 'false').toLowerCase() === 'true';
    const onlyWithContributions = String(req.query.onlyWithContributions ?? 'true').toLowerCase() !== 'false';

    // 1. Resolve Company scope (enforce user dataScope when restricted)
    const userScopeCompanyId =
      req.user && !req.user.isSuperAdmin && req.user.dataScope !== 'ALL' && req.user.companyId
        ? req.user.companyId
        : undefined;

    const allCompanies = await db
      .select({ id: companies.id, companyName: companies.companyName, companyCode: companies.companyCode })
      .from(companies)
      .where(userScopeCompanyId ? eq(companies.id, userScopeCompanyId) : sql`TRUE`)
      .orderBy(asc(companies.companyName));

    let selectedCompany = userScopeCompanyId
      ? allCompanies.find((c) => c.id === userScopeCompanyId)
      : requestedCompanyId
      ? allCompanies.find((c) => c.id === requestedCompanyId)
      : requestedCompanyName
      ? allCompanies.find((c) => c.companyName.toLowerCase() === requestedCompanyName.toLowerCase())
      : undefined;

    if (!selectedCompany && allCompanies.length > 0) {
      selectedCompany = allCompanies[0];
    }
    const targetCompId = selectedCompany?.id;

    // 2. Load Payroll Periods (chronological ASC: Jul - 2026 -> Jun - 2027) & Departments
    const [allPeriodRows, deptRows] = await Promise.all([
      db
        .select({
          id: payrollPeriods.id,
          companyId: payrollPeriods.companyId,
          periodName: payrollPeriods.periodName,
          salaryMonth: payrollPeriods.salaryMonth,
          startDate: payrollPeriods.startDate,
          endDate: payrollPeriods.endDate,
          status: payrollPeriods.status,
        })
        .from(payrollPeriods)
        .where(targetCompId ? eq(payrollPeriods.companyId, targetCompId) : sql`TRUE`)
        .orderBy(asc(payrollPeriods.salaryMonth), desc(payrollPeriods.createdAt)),
      db
        .select({ id: departments.id, departmentName: departments.departmentName })
        .from(departments)
        .where(targetCompId ? or(eq(departments.companyId, targetCompId), isNull(departments.companyId)) : sql`TRUE`)
        .orderBy(asc(departments.departmentName)),
    ]);

    const periodsInRange = allPeriodRows.filter((p) =>
      isMonthWithinDateRange(p.salaryMonth, fromDate, toDate)
    );
    const periodIds = periodsInRange.map((p) => p.id);
    const periodById = new Map(periodsInRange.map((p) => [p.id, p]));

    // 3. Fetch finalized + optional draft payroll results across all periods in range
    const rawInputs: HistoryRowInput[] = [];
    const seenEmpPeriod = new Set<string>();
    const seenEmpIds = new Set<string>();
    let finalizedCount = 0;
    let draftBatchCount = 0;

    if (periodIds.length > 0) {
      const finalizedRows = await db
        .select({
          employeeDbId: employees.id,
          employeeCode: employees.employeeId,
          employeeName: employees.fullName,
          fatherName: employees.fatherName,
          departmentId: payrollEmployeeResults.departmentId,
          departmentName: departments.departmentName,
          periodId: payrollEmployeeResults.payrollPeriodId,
          eobiDeduction: payrollEmployeeResults.eobiDeduction,
          eobiEmployerAmount: payrollEmployeeResults.eobiEmployerAmount,
          pessiDeduction: payrollEmployeeResults.pessiDeduction,
          pessiEmployerAmount: payrollEmployeeResults.pessiEmployerAmount,
        })
        .from(payrollEmployeeResults)
        .innerJoin(employees, eq(payrollEmployeeResults.employeeId, employees.id))
        .leftJoin(departments, eq(payrollEmployeeResults.departmentId, departments.id))
        .where(
          and(
            inArray(payrollEmployeeResults.payrollPeriodId, periodIds),
            targetCompId ? eq(payrollEmployeeResults.companyId, targetCompId) : sql`TRUE`,
            requestedDeptId ? eq(payrollEmployeeResults.departmentId, requestedDeptId) : sql`TRUE`,
            requestedEmpId ? eq(payrollEmployeeResults.employeeId, requestedEmpId) : sql`TRUE`
          )
        );

      finalizedCount = finalizedRows.length;
      for (const r of finalizedRows) {
        const p = periodById.get(r.periodId);
        if (!p) continue;
        seenEmpPeriod.add(`${r.employeeDbId}:${r.periodId}`);
        seenEmpIds.add(r.employeeDbId);
        rawInputs.push({
          employeeDbId: r.employeeDbId,
          employeeCode: r.employeeCode,
          employeeName: r.employeeName,
          fatherName: r.fatherName,
          departmentId: r.departmentId,
          departmentName: r.departmentName,
          periodId: r.periodId,
          periodName: p.periodName || p.salaryMonth,
          salaryMonth: p.salaryMonth,
          periodStartDate: p.startDate,
          periodEndDate: p.endDate,
          eobiEmployee: Number(r.eobiDeduction || 0),
          eobiEmployer: Number(r.eobiEmployerAmount || 0),
          pessiEmployee: Number(r.pessiDeduction || 0),
          pessiEmployer: Number(r.pessiEmployerAmount || 0),
          source: 'FINALIZED',
        });
      }

      const activeDraftBatches = await db
        .select({
          id: draftPayrollBatches.id,
          payrollPeriodId: draftPayrollBatches.payrollPeriodId,
        })
        .from(draftPayrollBatches)
        .where(
          and(
            inArray(draftPayrollBatches.payrollPeriodId, periodIds),
            eq(draftPayrollBatches.isCurrent, true),
            ne(draftPayrollBatches.status, 'DRAFT_DISCARDED')
          )
        );
      draftBatchCount = activeDraftBatches.length;

      if (includeDraft && activeDraftBatches.length > 0) {
        const draftBatchIds = activeDraftBatches.map((b) => b.id);
        const draftRows = await db
          .select({
            employeeDbId: employees.id,
            employeeCode: employees.employeeId,
            employeeName: employees.fullName,
            fatherName: employees.fatherName,
            departmentId: draftPayrollEmployeeResults.departmentId,
            departmentName: departments.departmentName,
            periodId: draftPayrollEmployeeResults.payrollPeriodId,
            eobiDeduction: draftPayrollEmployeeResults.eobiDeduction,
            eobiEmployerAmount: draftPayrollEmployeeResults.eobiEmployerAmount,
            pessiDeduction: draftPayrollEmployeeResults.pessiDeduction,
            pessiEmployerAmount: draftPayrollEmployeeResults.pessiEmployerAmount,
          })
          .from(draftPayrollEmployeeResults)
          .innerJoin(employees, eq(draftPayrollEmployeeResults.employeeId, employees.id))
          .leftJoin(departments, eq(draftPayrollEmployeeResults.departmentId, departments.id))
          .where(
            and(
              inArray(draftPayrollEmployeeResults.draftBatchId, draftBatchIds),
              targetCompId ? eq(draftPayrollEmployeeResults.companyId, targetCompId) : sql`TRUE`,
              requestedDeptId ? eq(draftPayrollEmployeeResults.departmentId, requestedDeptId) : sql`TRUE`,
              requestedEmpId ? eq(draftPayrollEmployeeResults.employeeId, requestedEmpId) : sql`TRUE`
            )
          );

        for (const r of draftRows) {
          const key = `${r.employeeDbId}:${r.periodId}`;
          if (seenEmpPeriod.has(key)) continue;
          const p = periodById.get(r.periodId);
          if (!p) continue;
          seenEmpPeriod.add(key);
          seenEmpIds.add(r.employeeDbId);
          rawInputs.push({
            employeeDbId: r.employeeDbId,
            employeeCode: r.employeeCode,
            employeeName: r.employeeName,
            fatherName: r.fatherName,
            departmentId: r.departmentId,
            departmentName: r.departmentName,
            periodId: r.periodId,
            periodName: p.periodName || p.salaryMonth,
            salaryMonth: p.salaryMonth,
            periodStartDate: p.startDate,
            periodEndDate: p.endDate,
            eobiEmployee: Number(r.eobiDeduction || 0),
            eobiEmployer: Number(r.eobiEmployerAmount || 0),
            pessiEmployee: Number(r.pessiDeduction || 0),
            pessiEmployer: Number(r.pessiEmployerAmount || 0),
            source: 'DRAFT',
          });
        }
      }
    }

    // 4. Batch-load EOBI registration numbers & CNIC documents
    const empIds = Array.from(seenEmpIds);
    let eobiNoByEmp = new Map<string, string>();
    const cnicByEmp = new Map<string, string>();

    if (empIds.length > 0) {
      const [resolvedEobiMap, idDocs] = await Promise.all([
        loadEobiRegistrationMap(empIds),
        db
          .select({
            employeeId: employeeIdentityDocuments.employeeId,
            documentType: employeeIdentityDocuments.documentType,
            documentNumber: employeeIdentityDocuments.documentNumber,
          })
          .from(employeeIdentityDocuments)
          .where(inArray(employeeIdentityDocuments.employeeId, empIds))
          .orderBy(desc(employeeIdentityDocuments.createdAt)),
      ]);
      eobiNoByEmp = resolvedEobiMap;

      for (const dr of idDocs) {
        const dt = String(dr.documentType || '').trim().toUpperCase();
        const docNo = String(dr.documentNumber || '').trim();
        if (!docNo) continue;
        const empKey = normalizeEmployeeLookupKey(dr.employeeId);
        if ((dt === 'CNIC' || dt === 'SMART CARD' || dt === 'SMART_CARD') && !cnicByEmp.has(empKey)) {
          cnicByEmp.set(empKey, docNo);
        }
      }
    }

    const enrichedInputs = rawInputs
      .map((item) => {
        const empKey = normalizeEmployeeLookupKey(item.employeeDbId);
        return {
          ...item,
          eobiNumber: eobiNoByEmp.get(empKey) || '',
          cnic: cnicByEmp.get(empKey) || '',
        };
      })
      .filter((item) => {
        if (!searchParam) return true;
        const cnicDigits = (item.cnic || '').replace(/[-\s]/g, '').toLowerCase();
        return (
          item.employeeCode.toLowerCase().includes(searchParam) ||
          item.employeeName.toLowerCase().includes(searchParam) ||
          item.fatherName.toLowerCase().includes(searchParam) ||
          (item.eobiNumber || '').toLowerCase().includes(searchParam) ||
          (item.cnic || '').toLowerCase().includes(searchParam) ||
          cnicDigits.includes(searchParam.replace(/[-\s]/g, ''))
        );
      });

    const { detailRows, summaryRows, totals } = buildEobiPessiHistory(enrichedInputs, {
      contributionType,
      onlyWithContributions,
    });

    res.json({
      meta: {
        formCode: 'HR-EPH-01',
        title: `EOBI & PESSI Contribution History (${formatDisplayDate(fromDate)} to ${formatDisplayDate(toDate)})`,
        fromDate,
        toDate,
        companyId: selectedCompany?.id || null,
        companyName: selectedCompany?.companyName || 'Enterprise HRMS',
        contributionType,
        includeDraft,
        onlyWithContributions,
        hasFinalizedData: finalizedCount > 0,
        draftBatchCount,
        generatedAt: new Date().toISOString(),
      },
      companies: allCompanies,
      departments: deptRows,
      detailRows,
      summaryRows,
      totals,
    });
  } catch (err: any) {
    console.error('Error generating EOBI & PESSI Contribution History Report:', err);
    res.status(500).json({ error: 'Failed to generate EOBI & PESSI Contribution History Report' });
  }
});

// ==========================================
// 12.1B MONTHLY SALARY SUMMARY & SALARY REPORT (HR-MSS-01 / HR-MSR-01)
// ==========================================
payrollRouter.get('/monthly-salary-summary-report', async (req: AuthRequest, res) => {
  try {
    const requestedCompanyId = sanitizeUuid(req.query.companyId) || sanitizeUuid(req.query.company);
    const requestedPeriodId = sanitizeUuid(req.query.periodId) || sanitizeUuid(req.query.period);
    const requestedMonth = sanitizeString(req.query.month, '').slice(0, 7);
    const requestedDeptId = sanitizeUuid(req.query.departmentId) || sanitizeUuid(req.query.department);
    const paymentMethodFilter = String(req.query.paymentMethod || 'ALL').trim().toUpperCase();
    const searchParam = (sanitizeString(req.query.search, '') || '').toLowerCase().slice(0, 120);
    const includeDraft = String(req.query.includeDraft || 'false').toLowerCase() === 'true';

    const userScopeCompanyId =
      req.user && !req.user.isSuperAdmin && req.user.dataScope !== 'ALL' && req.user.companyId
        ? req.user.companyId
        : undefined;
    const effectiveCompId = requestedCompanyId || userScopeCompanyId;

    const [allCompanies, periodRows, deptRows, desigRows] = await Promise.all([
      db
        .select({
          id: companies.id,
          companyName: companies.companyName,
          companyCode: companies.companyCode,
        })
        .from(companies)
        .where(userScopeCompanyId ? eq(companies.id, userScopeCompanyId) : sql`TRUE`)
        .orderBy(asc(companies.companyName)),
      db
        .select({
          id: payrollPeriods.id,
          companyId: payrollPeriods.companyId,
          periodName: payrollPeriods.periodName,
          salaryMonth: payrollPeriods.salaryMonth,
          status: payrollPeriods.status,
        })
        .from(payrollPeriods)
        .where(effectiveCompId ? eq(payrollPeriods.companyId, effectiveCompId) : sql`TRUE`)
        .orderBy(asc(payrollPeriods.salaryMonth), desc(payrollPeriods.createdAt)),
      db
        .select({ id: departments.id, departmentName: departments.departmentName })
        .from(departments)
        .where(effectiveCompId ? or(eq(departments.companyId, effectiveCompId), isNull(departments.companyId)) : sql`TRUE`)
        .orderBy(asc(departments.departmentName)),
      db.select({ id: designations.id, designationName: designations.designationName }).from(designations),
    ]);

    const selectedCompany = effectiveCompId
      ? allCompanies.find((c) => c.id === effectiveCompId) || null
      : null;
    const targetCompId = selectedCompany?.id || effectiveCompId;

    const desigNameById = new Map<string, string>();
    for (const d of desigRows) desigNameById.set(d.id, d.designationName);

    let selectedPeriod = requestedPeriodId
      ? periodRows.find((p) => p.id === requestedPeriodId)
      : undefined;
    if (!selectedPeriod && requestedMonth) {
      selectedPeriod = periodRows.find((p) => String(p.salaryMonth || '').startsWith(requestedMonth));
    }
    if (!selectedPeriod && periodRows.length > 0 && !requestedPeriodId && !requestedMonth) {
      selectedPeriod =
        [...periodRows]
          .reverse()
          .find((p) => ['PAID', 'CLOSED', 'FINALIZED'].includes(String(p.status || '').toUpperCase())) ||
        periodRows[0];
    }

    const effectiveMonth = selectedPeriod?.salaryMonth || requestedMonth || new Date().toISOString().slice(0, 7);

    let draftBatchMeta: { id: string; batchNumber: string; status: string } | null = null;
    if (selectedPeriod) {
      const [activeDraft] = await db
        .select({
          id: draftPayrollBatches.id,
          batchNumber: draftPayrollBatches.batchNumber,
          status: draftPayrollBatches.status,
        })
        .from(draftPayrollBatches)
        .where(
          and(
            eq(draftPayrollBatches.payrollPeriodId, selectedPeriod.id),
            eq(draftPayrollBatches.isCurrent, true),
            ne(draftPayrollBatches.status, 'DRAFT_DISCARDED')
          )
        )
        .orderBy(desc(draftPayrollBatches.createdAt))
        .limit(1);
      if (activeDraft) draftBatchMeta = activeDraft;
    }

    const rawInputs: SalarySummaryInputRow[] = [];
    const seenEmpIds = new Set<string>();
    let hasFinalizedData = false;

    if (selectedPeriod) {
      const finalizedRows = await db
        .select({
          employeeDbId: employees.id,
          employeeCode: employees.employeeId,
          employeeName: employees.fullName,
          fatherName: employees.fatherName,
          salaryPaymentMethod: employees.salaryPaymentMethod,
          empDesignationId: employees.designationId,
          snapshotDesignationId: payrollEmployeeResults.designationId,
          departmentId: payrollEmployeeResults.departmentId,
          departmentName: departments.departmentName,
          totalDays: payrollEmployeeResults.totalDays,
          workedDays: payrollEmployeeResults.workedDays,
          paidLeaves: payrollEmployeeResults.paidLeaves,
          lwpDays: payrollEmployeeResults.lwpDays,
          absentDays: payrollEmployeeResults.absentDays,
          basicSalary: payrollEmployeeResults.basicSalary,
          hraAllowance: payrollEmployeeResults.hraAllowance,
          medicalAllowance: payrollEmployeeResults.medicalAllowance,
          conveyanceAllowance: payrollEmployeeResults.conveyanceAllowance,
          utilityAllowance: payrollEmployeeResults.utilityAllowance,
          specialAllowance: payrollEmployeeResults.specialAllowance,
          otherAllowances: payrollEmployeeResults.otherAllowances,
          fuelAllowance: payrollEmployeeResults.fuelAllowance,
          allowancesTotal: payrollEmployeeResults.allowancesTotal,
          grossSalary: payrollEmployeeResults.grossSalary,
          overtimeAmount: payrollEmployeeResults.overtimeAmount,
          bonusAmount: payrollEmployeeResults.bonusAmount,
          incentiveAmount: payrollEmployeeResults.incentiveAmount,
          commissionAmount: payrollEmployeeResults.commissionAmount,
          arrearsAmount: payrollEmployeeResults.arrearsAmount,
          otherEarnings: payrollEmployeeResults.otherEarnings,
          totalEarnings: payrollEmployeeResults.totalEarnings,
          attendanceDeduction: payrollEmployeeResults.attendanceDeduction,
          lwpDeduction: payrollEmployeeResults.lwpDeduction,
          loanDeduction: payrollEmployeeResults.loanDeduction,
          taxDeduction: payrollEmployeeResults.taxDeduction,
          eobiDeduction: payrollEmployeeResults.eobiDeduction,
          pessiDeduction: payrollEmployeeResults.pessiDeduction,
          otherDeductions: payrollEmployeeResults.otherDeductions,
          totalDeductions: payrollEmployeeResults.totalDeductions,
          netSalary: payrollEmployeeResults.netSalary,
          cashSalaryPayable: payrollEmployeeResults.cashSalaryPayable,
          bankTransferPayable: payrollEmployeeResults.bankTransferPayable,
          eobiEmployerAmount: payrollEmployeeResults.eobiEmployerAmount,
          pessiEmployerAmount: payrollEmployeeResults.pessiEmployerAmount,
          totalEmployerCost: payrollEmployeeResults.totalEmployerCost,
          paymentStatus: payrollEmployeeResults.paymentStatus,
        })
        .from(payrollEmployeeResults)
        .innerJoin(employees, eq(payrollEmployeeResults.employeeId, employees.id))
        .leftJoin(departments, eq(payrollEmployeeResults.departmentId, departments.id))
        .where(
          and(
            eq(payrollEmployeeResults.payrollPeriodId, selectedPeriod.id),
            targetCompId ? eq(payrollEmployeeResults.companyId, targetCompId) : sql`TRUE`,
            requestedDeptId ? eq(payrollEmployeeResults.departmentId, requestedDeptId) : sql`TRUE`
          )
        );

      if (finalizedRows.length > 0) hasFinalizedData = true;
      for (const r of finalizedRows) {
        seenEmpIds.add(r.employeeDbId);
        const desigId = r.snapshotDesignationId || r.empDesignationId;
        rawInputs.push({
          employeeDbId: r.employeeDbId,
          employeeCode: r.employeeCode,
          employeeName: r.employeeName,
          fatherName: r.fatherName,
          departmentId: r.departmentId,
          departmentName: r.departmentName,
          designationName: (desigId && desigNameById.get(desigId)) || '',
          paymentMethod: r.salaryPaymentMethod,
          totalDays: Number(r.totalDays || 0),
          workedDays: Number(r.workedDays || 0),
          paidLeaves: Number(r.paidLeaves || 0),
          lwpDays: Number(r.lwpDays || 0),
          absentDays: Number(r.absentDays || 0),
          basicSalary: Number(r.basicSalary || 0),
          hraAllowance: Number(r.hraAllowance || 0),
          medicalAllowance: Number(r.medicalAllowance || 0),
          conveyanceAllowance: Number(r.conveyanceAllowance || 0),
          utilityAllowance: Number(r.utilityAllowance || 0),
          specialAllowance: Number(r.specialAllowance || 0),
          otherAllowances: Number(r.otherAllowances || 0),
          fuelAllowance: Number(r.fuelAllowance || 0),
          allowancesTotal: Number(r.allowancesTotal || 0),
          grossSalary: Number(r.grossSalary || 0),
          overtimeAmount: Number(r.overtimeAmount || 0),
          bonusAmount: Number(r.bonusAmount || 0),
          incentiveAmount: Number(r.incentiveAmount || 0),
          commissionAmount: Number(r.commissionAmount || 0),
          arrearsAmount: Number(r.arrearsAmount || 0),
          otherEarnings: Number(r.otherEarnings || 0),
          totalEarnings: Number(r.totalEarnings || 0),
          attendanceDeduction: Number(r.attendanceDeduction || 0),
          lwpDeduction: Number(r.lwpDeduction || 0),
          loanDeduction: Number(r.loanDeduction || 0),
          taxDeduction: Number(r.taxDeduction || 0),
          eobiDeduction: Number(r.eobiDeduction || 0),
          pessiDeduction: Number(r.pessiDeduction || 0),
          otherDeductions: Number(r.otherDeductions || 0),
          totalDeductions: Number(r.totalDeductions || 0),
          netSalary: Number(r.netSalary || 0),
          cashSalaryPayable: Number(r.cashSalaryPayable || 0),
          bankTransferPayable: Number(r.bankTransferPayable || 0),
          eobiEmployerAmount: Number(r.eobiEmployerAmount || 0),
          pessiEmployerAmount: Number(r.pessiEmployerAmount || 0),
          totalEmployerCost: Number(r.totalEmployerCost || 0),
          source: 'FINALIZED',
          paymentStatus: r.paymentStatus || 'UNPAID',
        });
      }

      if (includeDraft && draftBatchMeta) {
        const draftRows = await db
          .select({
            employeeDbId: employees.id,
            employeeCode: employees.employeeId,
            employeeName: employees.fullName,
            fatherName: employees.fatherName,
            salaryPaymentMethod: employees.salaryPaymentMethod,
            empDesignationId: employees.designationId,
            snapshotDesignationId: draftPayrollEmployeeResults.designationId,
            departmentId: draftPayrollEmployeeResults.departmentId,
            departmentName: departments.departmentName,
            totalDays: draftPayrollEmployeeResults.totalDays,
            workedDays: draftPayrollEmployeeResults.workedDays,
            paidLeaves: draftPayrollEmployeeResults.paidLeaves,
            lwpDays: draftPayrollEmployeeResults.lwpDays,
            absentDays: draftPayrollEmployeeResults.absentDays,
            basicSalary: draftPayrollEmployeeResults.basicSalary,
            hraAllowance: draftPayrollEmployeeResults.hraAllowance,
            medicalAllowance: draftPayrollEmployeeResults.medicalAllowance,
            conveyanceAllowance: draftPayrollEmployeeResults.conveyanceAllowance,
            utilityAllowance: draftPayrollEmployeeResults.utilityAllowance,
            specialAllowance: draftPayrollEmployeeResults.specialAllowance,
            otherAllowances: draftPayrollEmployeeResults.otherAllowances,
            fuelAllowance: draftPayrollEmployeeResults.fuelAllowance,
            allowancesTotal: draftPayrollEmployeeResults.allowancesTotal,
            grossSalary: draftPayrollEmployeeResults.grossSalary,
            overtimeAmount: draftPayrollEmployeeResults.overtimeAmount,
            bonusAmount: draftPayrollEmployeeResults.bonusAmount,
            incentiveAmount: draftPayrollEmployeeResults.incentiveAmount,
            commissionAmount: draftPayrollEmployeeResults.commissionAmount,
            arrearsAmount: draftPayrollEmployeeResults.arrearsAmount,
            otherEarnings: draftPayrollEmployeeResults.otherEarnings,
            totalEarnings: draftPayrollEmployeeResults.totalEarnings,
            attendanceDeduction: draftPayrollEmployeeResults.attendanceDeduction,
            lwpDeduction: draftPayrollEmployeeResults.lwpDeduction,
            loanDeduction: draftPayrollEmployeeResults.loanDeduction,
            taxDeduction: draftPayrollEmployeeResults.taxDeduction,
            eobiDeduction: draftPayrollEmployeeResults.eobiDeduction,
            pessiDeduction: draftPayrollEmployeeResults.pessiDeduction,
            otherDeductions: draftPayrollEmployeeResults.otherDeductions,
            totalDeductions: draftPayrollEmployeeResults.totalDeductions,
            netSalary: draftPayrollEmployeeResults.netSalary,
            cashSalaryPayable: draftPayrollEmployeeResults.cashSalaryPayable,
            bankTransferPayable: draftPayrollEmployeeResults.bankTransferPayable,
            eobiEmployerAmount: draftPayrollEmployeeResults.eobiEmployerAmount,
            pessiEmployerAmount: draftPayrollEmployeeResults.pessiEmployerAmount,
            totalEmployerCost: draftPayrollEmployeeResults.totalEmployerCost,
          })
          .from(draftPayrollEmployeeResults)
          .innerJoin(employees, eq(draftPayrollEmployeeResults.employeeId, employees.id))
          .leftJoin(departments, eq(draftPayrollEmployeeResults.departmentId, departments.id))
          .where(
            and(
              eq(draftPayrollEmployeeResults.draftBatchId, draftBatchMeta.id),
              targetCompId ? eq(draftPayrollEmployeeResults.companyId, targetCompId) : sql`TRUE`,
              requestedDeptId ? eq(draftPayrollEmployeeResults.departmentId, requestedDeptId) : sql`TRUE`
            )
          );

        for (const r of draftRows) {
          if (seenEmpIds.has(r.employeeDbId)) continue;
          const desigId = r.snapshotDesignationId || r.empDesignationId;
          rawInputs.push({
            employeeDbId: r.employeeDbId,
            employeeCode: r.employeeCode,
            employeeName: r.employeeName,
            fatherName: r.fatherName,
            departmentId: r.departmentId,
            departmentName: r.departmentName,
            designationName: (desigId && desigNameById.get(desigId)) || '',
            paymentMethod: r.salaryPaymentMethod,
            totalDays: Number(r.totalDays || 0),
            workedDays: Number(r.workedDays || 0),
            paidLeaves: Number(r.paidLeaves || 0),
            lwpDays: Number(r.lwpDays || 0),
            absentDays: Number(r.absentDays || 0),
            basicSalary: Number(r.basicSalary || 0),
            hraAllowance: Number(r.hraAllowance || 0),
            medicalAllowance: Number(r.medicalAllowance || 0),
            conveyanceAllowance: Number(r.conveyanceAllowance || 0),
            utilityAllowance: Number(r.utilityAllowance || 0),
            specialAllowance: Number(r.specialAllowance || 0),
            otherAllowances: Number(r.otherAllowances || 0),
            fuelAllowance: Number(r.fuelAllowance || 0),
            allowancesTotal: Number(r.allowancesTotal || 0),
            grossSalary: Number(r.grossSalary || 0),
            overtimeAmount: Number(r.overtimeAmount || 0),
            bonusAmount: Number(r.bonusAmount || 0),
            incentiveAmount: Number(r.incentiveAmount || 0),
            commissionAmount: Number(r.commissionAmount || 0),
            arrearsAmount: Number(r.arrearsAmount || 0),
            otherEarnings: Number(r.otherEarnings || 0),
            totalEarnings: Number(r.totalEarnings || 0),
            attendanceDeduction: Number(r.attendanceDeduction || 0),
            lwpDeduction: Number(r.lwpDeduction || 0),
            loanDeduction: Number(r.loanDeduction || 0),
            taxDeduction: Number(r.taxDeduction || 0),
            eobiDeduction: Number(r.eobiDeduction || 0),
            pessiDeduction: Number(r.pessiDeduction || 0),
            otherDeductions: Number(r.otherDeductions || 0),
            totalDeductions: Number(r.totalDeductions || 0),
            netSalary: Number(r.netSalary || 0),
            cashSalaryPayable: Number(r.cashSalaryPayable || 0),
            bankTransferPayable: Number(r.bankTransferPayable || 0),
            eobiEmployerAmount: Number(r.eobiEmployerAmount || 0),
            pessiEmployerAmount: Number(r.pessiEmployerAmount || 0),
            totalEmployerCost: Number(r.totalEmployerCost || 0),
            source: 'DRAFT',
            paymentStatus: 'DRAFT',
          });
        }
      }
    }

    const filteredInputs = rawInputs.filter((item) => {
      if (paymentMethodFilter && paymentMethodFilter !== 'ALL') {
        const pm = String(item.paymentMethod || '').toUpperCase();
        if (paymentMethodFilter === 'SPLIT') {
          if (!(pm === 'SPLIT' || (item.cashSalaryPayable > 0 && item.bankTransferPayable > 0))) return false;
        } else if (pm !== paymentMethodFilter) {
          return false;
        }
      }
      if (!searchParam) return true;
      return (
        item.employeeCode.toLowerCase().includes(searchParam) ||
        item.employeeName.toLowerCase().includes(searchParam) ||
        String(item.fatherName || '').toLowerCase().includes(searchParam) ||
        String(item.departmentName || '').toLowerCase().includes(searchParam) ||
        String(item.designationName || '').toLowerCase().includes(searchParam)
      );
    });

    const { departmentRows, employeeRows, totals } = buildMonthlySalarySummary(filteredInputs);

    res.json({
      meta: {
        formCode: 'HR-MSS-01',
        title: `Monthly Salary Summary — ${formatSalaryMonthTitle(effectiveMonth)}`,
        salaryMonth: effectiveMonth,
        companyId: selectedCompany?.id || null,
        companyName: selectedCompany?.companyName || 'All Companies',
        periodId: selectedPeriod?.id || null,
        periodName: selectedPeriod?.periodName || formatSalaryMonthTitle(effectiveMonth),
        periodStatus: selectedPeriod?.status || null,
        hasFinalizedData,
        hasDraftBatch: Boolean(draftBatchMeta),
        draftBatchNumber: draftBatchMeta?.batchNumber || null,
        includeDraft,
        generatedAt: new Date().toISOString(),
      },
      companies: allCompanies,
      periods: periodRows,
      departments: deptRows,
      departmentRows,
      employeeRows,
      totals,
    });
  } catch (err: any) {
    console.error('Error generating Monthly Salary Summary Report:', err);
    res.status(500).json({ error: 'Failed to generate Monthly Salary Summary Report' });
  }
});

// ==========================================
// 12.1C SALARY STRUCTURE REPORT (HR-SSR-01)
// ==========================================
payrollRouter.get('/salary-structure-report', async (req: AuthRequest, res) => {
  try {
    const requestedCompanyId = sanitizeUuid(req.query.companyId) || sanitizeUuid(req.query.company);
    const requestedDeptId = sanitizeUuid(req.query.departmentId) || sanitizeUuid(req.query.department);
    const requestedGradeId = sanitizeUuid(req.query.gradeId) || sanitizeUuid(req.query.grade);
    const requestedStructureId = sanitizeUuid(req.query.structureId) || sanitizeUuid(req.query.structure);
    const employmentStatusParam = String(req.query.employmentStatus || 'ACTIVE_ONLY').trim().toUpperCase();
    const paymentMethodFilter = String(req.query.paymentMethod || 'ALL').trim().toUpperCase();
    const onlyConfigured = String(req.query.onlyConfigured || 'true').toLowerCase() !== 'false';
    const searchParam = (sanitizeString(req.query.search, '') || '').toLowerCase().slice(0, 120);

    const userScopeCompanyId =
      req.user && !req.user.isSuperAdmin && req.user.dataScope !== 'ALL' && req.user.companyId
        ? req.user.companyId
        : undefined;
    const effectiveCompId = requestedCompanyId || userScopeCompanyId;

    const [allCompanies, allDeptRows, gradeRows, desigRows, locRows, allStructureRows] = await Promise.all([
      db
        .select({
          id: companies.id,
          companyName: companies.companyName,
          companyCode: companies.companyCode,
        })
        .from(companies)
        .where(userScopeCompanyId ? eq(companies.id, userScopeCompanyId) : sql`TRUE`)
        .orderBy(asc(companies.companyName)),
      db
        .select({
          id: departments.id,
          companyId: departments.companyId,
          departmentName: departments.departmentName,
        })
        .from(departments)
        .orderBy(asc(departments.departmentName)),
      db
        .select({ id: grades.id, gradeName: grades.gradeName })
        .from(grades)
        .orderBy(asc(grades.gradeName)),
      db.select({ id: designations.id, designationName: designations.designationName }).from(designations),
      db.select({ id: locations.id, locationName: locations.locationName }).from(locations),
      db
        .select({
          id: salaryStructures.id,
          companyId: salaryStructures.companyId,
          gradeId: salaryStructures.gradeId,
          status: salaryStructures.status,
          structureCode: salaryStructures.structureCode,
          structureName: salaryStructures.structureName,
        })
        .from(salaryStructures)
        .orderBy(asc(salaryStructures.structureName)),
    ]);

    const selectedCompany = effectiveCompId
      ? allCompanies.find((c) => c.id === effectiveCompId) || null
      : null;
    const targetCompId = selectedCompany?.id || effectiveCompId;

    const desigMap = new Map(desigRows.map((d) => [normalizeLookupId(d.id), d.designationName]));
    const gradeMap = new Map(gradeRows.map((g) => [normalizeLookupId(g.id), g.gradeName]));
    const locMap = new Map(locRows.map((l) => [normalizeLookupId(l.id), l.locationName]));
    const allDeptMap = new Map(allDeptRows.map((d) => [normalizeLookupId(d.id), d.departmentName]));
    const validDeptIds = new Set(allDeptMap.keys());
    const allStructMap = new Map(allStructureRows.map((s) => [normalizeLookupId(s.id), s]));

    const dropdownDeptById = new Map<string, { id: string; departmentName: string }>();
    for (const d of allDeptRows) {
      if (!targetCompId || !d.companyId || normalizeLookupId(d.companyId) === normalizeLookupId(targetCompId)) {
        dropdownDeptById.set(normalizeLookupId(d.id), { id: d.id, departmentName: d.departmentName });
      }
    }

    const dropdownStructById = new Map<string, { id: string; structureCode: string; structureName: string }>();
    for (const s of allStructureRows) {
      if (!targetCompId || !s.companyId || normalizeLookupId(s.companyId) === normalizeLookupId(targetCompId)) {
        dropdownStructById.set(normalizeLookupId(s.id), {
          id: s.id,
          structureCode: s.structureCode,
          structureName: s.structureName,
        });
      }
    }

    const empRows = await db
      .select({
        id: employees.id,
        employeeCode: employees.employeeId,
        fullName: employees.fullName,
        fatherName: employees.fatherName,
        companyId: employees.companyId,
        departmentId: employees.departmentId,
        designationId: employees.designationId,
        gradeId: employees.gradeId,
        locationId: employees.locationId,
        joiningDate: employees.joiningDate,
        employmentStatus: employees.employmentStatus,
        salaryPaymentMethod: employees.salaryPaymentMethod,
        isOvertimeEligible: employees.isOvertimeEligible,
      })
      .from(employees)
      .where(
        and(
          targetCompId ? eq(employees.companyId, targetCompId) : sql`TRUE`,
          requestedGradeId ? eq(employees.gradeId, requestedGradeId) : sql`TRUE`
        )
      );

    const activeStatuses = new Set(['ACTIVE', 'PROBATION', 'CONFIRMED', 'NOTICE_PERIOD', 'ON_LEAVE']);
    const filteredEmps = empRows.filter((e) => {
      const es = String(e.employmentStatus || '').toUpperCase();
      if (employmentStatusParam === 'ACTIVE_ONLY') return activeStatuses.has(es);
      if (employmentStatusParam !== 'ALL' && es !== employmentStatusParam) return false;
      return true;
    });

    const empIds = filteredEmps.map((e) => e.id);
    const compByEmp = new Map<string, any>();
    const bankByEmp = new Map<string, { bankName: string; accountNumber: string; iban: string }>();
    const payrollDeptByEmp = new Map<string, string>();
    const payrollDesigByEmp = new Map<string, string>();
    const draftDeptByEmp = new Map<string, string>();
    const draftDesigByEmp = new Map<string, string>();
    const bucketsByCompId = new Map<string, AllowanceBuckets>();

    const chunkIds = (ids: string[], size = 500): string[][] => {
      const chunks: string[][] = [];
      for (let i = 0; i < ids.length; i += size) chunks.push(ids.slice(i, i + size));
      return chunks;
    };

    if (empIds.length > 0) {
      const compRowsAll: any[] = [];
      const bankRowsAll: any[] = [];
      const missingMetaEmpIds: string[] = [];
      for (const e of filteredEmps) {
        const hasValidDept = Boolean(e.departmentId && validDeptIds.has(normalizeLookupId(e.departmentId)));
        const hasValidDesig = Boolean(e.designationId && desigMap.has(normalizeLookupId(e.designationId)));
        if (!hasValidDept || !hasValidDesig) missingMetaEmpIds.push(e.id);
      }

      for (const batch of chunkIds(empIds)) {
        const [compRows, bankRows] = await Promise.all([
          db
            .select({
              id: employeeCompensation.id,
              employeeId: employeeCompensation.employeeId,
              salaryStructureId: employeeCompensation.salaryStructureId,
              basicSalary: employeeCompensation.basicSalary,
              grossSalary: employeeCompensation.grossSalary,
              paymentMethod: employeeCompensation.paymentMethod,
              cashSalaryAllocation: employeeCompensation.cashSalaryAllocation,
              taxExemptCashAllocation: employeeCompensation.taxExemptCashAllocation,
              isOvertimeEligible: employeeCompensation.isOvertimeEligible,
              effectiveFrom: employeeCompensation.effectiveFrom,
              isCurrent: employeeCompensation.isCurrent,
              status: employeeCompensation.status,
              createdAt: employeeCompensation.createdAt,
            })
            .from(employeeCompensation)
            .where(inArray(employeeCompensation.employeeId, batch))
            .orderBy(desc(employeeCompensation.isCurrent), desc(employeeCompensation.effectiveFrom), desc(employeeCompensation.createdAt)),
          db
            .select({
              employeeId: employeeBankAccounts.employeeId,
              bankName: employeeBankAccounts.bankName,
              accountNumber: employeeBankAccounts.accountNumber,
              iban: employeeBankAccounts.iban,
              isPrimary: employeeBankAccounts.isPrimary,
            })
            .from(employeeBankAccounts)
            .where(inArray(employeeBankAccounts.employeeId, batch))
            .orderBy(desc(employeeBankAccounts.isPrimary), desc(employeeBankAccounts.createdAt)),
        ]);
        compRowsAll.push(...compRows);
        bankRowsAll.push(...bankRows);
      }

      // Fallback department/designation snapshots from finalized payroll, then draft payroll
      if (missingMetaEmpIds.length > 0) {
        for (const batch of chunkIds(missingMetaEmpIds)) {
          const payrollSnaps = await db
            .select({
              employeeId: payrollEmployeeResults.employeeId,
              departmentId: payrollEmployeeResults.departmentId,
              designationId: payrollEmployeeResults.designationId,
              calculatedAt: payrollEmployeeResults.calculatedAt,
            })
            .from(payrollEmployeeResults)
            .where(inArray(payrollEmployeeResults.employeeId, batch))
            .orderBy(desc(payrollEmployeeResults.calculatedAt));

          for (const snap of payrollSnaps) {
            const key = normalizeLookupId(snap.employeeId);
            if (snap.departmentId && !payrollDeptByEmp.has(key) && validDeptIds.has(normalizeLookupId(snap.departmentId))) {
              payrollDeptByEmp.set(key, snap.departmentId);
            }
            if (snap.designationId && !payrollDesigByEmp.has(key) && desigMap.has(normalizeLookupId(snap.designationId))) {
              payrollDesigByEmp.set(key, snap.designationId);
            }
          }
        }

        const stillMissing = missingMetaEmpIds.filter((id) => {
          const key = normalizeLookupId(id);
          return !payrollDeptByEmp.has(key) || !payrollDesigByEmp.has(key);
        });
        for (const batch of chunkIds(stillMissing)) {
          const draftSnaps = await db
            .select({
              employeeId: draftPayrollEmployeeResults.employeeId,
              departmentId: draftPayrollEmployeeResults.departmentId,
              designationId: draftPayrollEmployeeResults.designationId,
              calculatedAt: draftPayrollEmployeeResults.calculatedAt,
            })
            .from(draftPayrollEmployeeResults)
            .where(inArray(draftPayrollEmployeeResults.employeeId, batch))
            .orderBy(desc(draftPayrollEmployeeResults.calculatedAt));

          for (const snap of draftSnaps) {
            const key = normalizeLookupId(snap.employeeId);
            if (snap.departmentId && !draftDeptByEmp.has(key) && validDeptIds.has(normalizeLookupId(snap.departmentId))) {
              draftDeptByEmp.set(key, snap.departmentId);
            }
            if (snap.designationId && !draftDesigByEmp.has(key) && desigMap.has(normalizeLookupId(snap.designationId))) {
              draftDesigByEmp.set(key, snap.designationId);
            }
          }
        }
      }

      const compCandidatesByEmp = new Map<string, any[]>();
      for (const c of compRowsAll) {
        const key = normalizeLookupId(c.employeeId);
        const list = compCandidatesByEmp.get(key) || [];
        list.push(c);
        compCandidatesByEmp.set(key, list);
      }
      for (const [key, list] of compCandidatesByEmp.entries()) {
        const best = pickBestCompensationRecord(list);
        if (best) compByEmp.set(key, best);
      }

      for (const b of bankRowsAll) {
        const key = normalizeLookupId(b.employeeId);
        if (!bankByEmp.has(key)) {
          bankByEmp.set(key, {
            bankName: b.bankName || '',
            accountNumber: b.accountNumber || '',
            iban: b.iban || '',
          });
        }
      }

      const compIds = Array.from(compByEmp.values()).map((c) => c.id);
      for (const batch of chunkIds(compIds)) {
        const compComponents = await db
          .select({
            compensationId: employeeSalaryComponents.compensationId,
            amount: employeeSalaryComponents.amount,
            isActive: employeeSalaryComponents.isActive,
            componentName: salaryComponents.componentName,
            componentCode: salaryComponents.componentCode,
            componentType: salaryComponents.componentType,
          })
          .from(employeeSalaryComponents)
          .innerJoin(salaryComponents, eq(employeeSalaryComponents.componentId, salaryComponents.id))
          .where(
            and(
              inArray(employeeSalaryComponents.compensationId, batch),
              eq(employeeSalaryComponents.isActive, true)
            )
          );

        for (const cc of compComponents) {
          const ct = String(cc.componentType || '').toUpperCase();
          if (ct !== 'EARNING' && ct !== 'REIMBURSEMENT') continue;
          const codeUp = String(cc.componentCode || '').toUpperCase();
          const nameUp = String(cc.componentName || '').toUpperCase();
          if (codeUp === 'BASIC' || nameUp === 'BASIC SALARY' || nameUp === 'BASIC') continue;

          const compKey = normalizeLookupId(cc.compensationId);
          let b = bucketsByCompId.get(compKey);
          if (!b) {
            b = createEmptyAllowanceBuckets();
            bucketsByCompId.set(compKey, b);
          }
          const key = classifyAllowanceBucket(cc.componentName, cc.componentCode);
          b[key] += Number(cc.amount || 0);
        }
      }
    }

    // Resolve salary structures (global/cross-company direct match + grade fallback)
    const resolvedStructByEmp = new Map<string, (typeof allStructureRows)[number]>();
    const structIdsNeedingDefaults = new Set<string>();
    for (const e of filteredEmps) {
      const empKey = normalizeLookupId(e.id);
      const comp = compByEmp.get(empKey);
      if (!comp) continue;
      const struct = resolveSalaryStructure(
        comp.salaryStructureId,
        e.gradeId,
        e.companyId || targetCompId,
        allStructureRows,
        allStructMap
      );
      if (struct) {
        resolvedStructByEmp.set(empKey, struct);
        dropdownStructById.set(normalizeLookupId(struct.id), {
          id: struct.id,
          structureCode: struct.structureCode,
          structureName: struct.structureName,
        });
        const compKey = normalizeLookupId(comp.id);
        const existingBuckets = bucketsByCompId.get(compKey);
        const hasItemized = existingBuckets
          ? Object.values(existingBuckets).some((v) => v > 0)
          : false;
        if (!hasItemized) {
          structIdsNeedingDefaults.add(struct.id);
        }
      }
    }

    const structCompsByStructId = new Map<string, any[]>();
    const defaultStructIdList = Array.from(structIdsNeedingDefaults);
    for (const batch of chunkIds(defaultStructIdList)) {
      const rows = await db
        .select({
          salaryStructureId: salaryStructureComponents.salaryStructureId,
          calculationType: salaryStructureComponents.calculationType,
          defaultValue: salaryStructureComponents.defaultValue,
          componentName: salaryComponents.componentName,
          componentCode: salaryComponents.componentCode,
          componentType: salaryComponents.componentType,
          calculationMethod: salaryComponents.calculationMethod,
        })
        .from(salaryStructureComponents)
        .innerJoin(salaryComponents, eq(salaryStructureComponents.componentId, salaryComponents.id))
        .where(inArray(salaryStructureComponents.salaryStructureId, batch))
        .orderBy(salaryStructureComponents.sortOrder);

      for (const row of rows) {
        const sKey = normalizeLookupId(row.salaryStructureId);
        const list = structCompsByStructId.get(sKey) || [];
        list.push(row);
        structCompsByStructId.set(sKey, list);
      }
    }

    const inputs: SalaryStructureInputRow[] = [];
    for (const e of filteredEmps) {
      const empKey = normalizeLookupId(e.id);
      const comp = compByEmp.get(empKey);
      if (onlyConfigured && !comp) continue;

      const struct = resolvedStructByEmp.get(empKey);
      if (requestedStructureId && normalizeLookupId(struct?.id) !== normalizeLookupId(requestedStructureId)) {
        continue;
      }

      const resolvedDeptId = resolveEffectiveDepartmentId(
        e.departmentId,
        payrollDeptByEmp.get(empKey),
        draftDeptByEmp.get(empKey),
        validDeptIds
      );
      if (requestedDeptId && normalizeLookupId(resolvedDeptId) !== normalizeLookupId(requestedDeptId)) {
        continue;
      }

      const pm = comp?.paymentMethod || e.salaryPaymentMethod || 'ONLINE_TRANSFER';
      if (paymentMethodFilter !== 'ALL' && String(pm).toUpperCase() !== paymentMethodFilter) continue;

      const deptName = (resolvedDeptId && allDeptMap.get(normalizeLookupId(resolvedDeptId))) || 'Unassigned';
      if (resolvedDeptId && deptName !== 'Unassigned') {
        dropdownDeptById.set(normalizeLookupId(resolvedDeptId), {
          id: resolvedDeptId,
          departmentName: deptName,
        });
      }
      const resolvedDesigId = e.designationId || payrollDesigByEmp.get(empKey) || draftDesigByEmp.get(empKey) || '';
      const desigName = (resolvedDesigId && desigMap.get(normalizeLookupId(resolvedDesigId))) || '';
      const gradeName = (e.gradeId && gradeMap.get(normalizeLookupId(e.gradeId))) || '';
      const locName = (e.locationId && locMap.get(normalizeLookupId(e.locationId))) || '';
      const bank = bankByEmp.get(empKey);

      const basicSalary = Number(comp?.basicSalary || 0);
      const grossSalary = Number(comp?.grossSalary || 0);
      let buckets = (comp && bucketsByCompId.get(normalizeLookupId(comp.id))) || createEmptyAllowanceBuckets();
      const hasItemized = Object.values(buckets).some((v) => v > 0);
      if (!hasItemized && comp && struct) {
        const defaultComps = structCompsByStructId.get(normalizeLookupId(struct.id)) || [];
        if (defaultComps.length > 0) {
          buckets = computeStructureComponentDefaults(defaultComps, grossSalary, basicSalary);
        }
      }

      if (searchParam) {
        const match =
          e.employeeCode.toLowerCase().includes(searchParam) ||
          e.fullName.toLowerCase().includes(searchParam) ||
          deptName.toLowerCase().includes(searchParam) ||
          desigName.toLowerCase().includes(searchParam) ||
          String(struct?.structureName || '').toLowerCase().includes(searchParam);
        if (!match) continue;
      }

      inputs.push({
        employeeDbId: e.id,
        employeeCode: e.employeeCode,
        employeeName: e.fullName,
        fatherName: e.fatherName,
        departmentId: resolvedDeptId || null,
        departmentName: deptName,
        designationName: desigName,
        gradeName,
        locationName: locName,
        structureCode: struct?.structureCode || '',
        structureName: struct?.structureName || '',
        employmentStatus: e.employmentStatus,
        joiningDate: e.joiningDate ? String(e.joiningDate) : '',
        effectiveFrom: comp?.effectiveFrom ? String(comp.effectiveFrom) : '',
        basicSalary,
        hraAllowance: buckets.hraAllowance,
        medicalAllowance: buckets.medicalAllowance,
        conveyanceAllowance: buckets.conveyanceAllowance,
        utilityAllowance: buckets.utilityAllowance,
        specialAllowance: buckets.specialAllowance,
        fuelAllowance: buckets.fuelAllowance,
        otherAllowances: buckets.otherAllowances,
        grossSalary,
        paymentMethod: pm,
        cashAllocation: Number(comp?.cashSalaryAllocation || 0),
        taxExemptCashAllocation: Number(comp?.taxExemptCashAllocation || 0),
        isOvertimeEligible: Boolean(comp?.isOvertimeEligible ?? e.isOvertimeEligible),
        bankName: bank?.bankName || '',
        accountNumber: bank?.accountNumber || '',
        iban: bank?.iban || '',
        hasActiveStructure: Boolean(comp),
      });
    }

    const { employeeRows, departmentRows, totals } = buildSalaryStructureReport(inputs);
    const responseDepartments = Array.from(dropdownDeptById.values()).sort((a, b) =>
      a.departmentName.localeCompare(b.departmentName)
    );
    const responseStructures = Array.from(dropdownStructById.values()).sort((a, b) =>
      a.structureName.localeCompare(b.structureName)
    );

    res.json({
      meta: {
        formCode: 'HR-SSR-01',
        title: 'Employee Salary Structure Report',
        companyId: selectedCompany?.id || null,
        companyName: selectedCompany?.companyName || 'All Companies',
        onlyConfigured,
        generatedAt: new Date().toISOString(),
      },
      companies: allCompanies,
      departments: responseDepartments,
      grades: gradeRows,
      structures: responseStructures,
      employeeRows,
      departmentRows,
      totals,
    });
  } catch (err: any) {
    console.error('Error generating Salary Structure Report:', err);
    res.status(500).json({ error: 'Failed to generate Salary Structure Report' });
  }
});

// ==========================================
// 12.1D MONTHLY FUEL ALLOWANCE REPORT (HR-FAR-01)
// ==========================================
payrollRouter.get('/monthly-fuel-allowance-report', async (req: AuthRequest, res) => {
  try {
    const requestedCompanyId = sanitizeUuid(req.query.companyId) || sanitizeUuid(req.query.company);
    const requestedPeriodId = sanitizeUuid(req.query.periodId) || sanitizeUuid(req.query.period);
    const requestedMonth = sanitizeString(req.query.month, '').slice(0, 7);
    const requestedDeptId = sanitizeUuid(req.query.departmentId) || sanitizeUuid(req.query.department);
    const fuelTypeParam = String(req.query.fuelType || 'ALL').trim().toUpperCase();
    const onlyWithAmount = String(req.query.onlyWithAmount || 'true').toLowerCase() !== 'false';
    const includeDraft = String(req.query.includeDraft || 'false').toLowerCase() === 'true';
    const searchParam = (sanitizeString(req.query.search, '') || '').toLowerCase().slice(0, 120);

    const userScopeCompanyId =
      req.user && !req.user.isSuperAdmin && req.user.dataScope !== 'ALL' && req.user.companyId
        ? req.user.companyId
        : undefined;
    const effectiveCompId = requestedCompanyId || userScopeCompanyId;

    const [allCompanies, periodRows, allDeptRows, desigRows] = await Promise.all([
      db
        .select({
          id: companies.id,
          companyName: companies.companyName,
          companyCode: companies.companyCode,
        })
        .from(companies)
        .where(userScopeCompanyId ? eq(companies.id, userScopeCompanyId) : sql`TRUE`)
        .orderBy(asc(companies.companyName)),
      db
        .select({
          id: payrollPeriods.id,
          companyId: payrollPeriods.companyId,
          periodName: payrollPeriods.periodName,
          salaryMonth: payrollPeriods.salaryMonth,
          status: payrollPeriods.status,
        })
        .from(payrollPeriods)
        .where(effectiveCompId ? eq(payrollPeriods.companyId, effectiveCompId) : sql`TRUE`)
        .orderBy(asc(payrollPeriods.salaryMonth), desc(payrollPeriods.createdAt)),
      db
        .select({
          id: departments.id,
          companyId: departments.companyId,
          departmentName: departments.departmentName,
        })
        .from(departments)
        .orderBy(asc(departments.departmentName)),
      db.select({ id: designations.id, designationName: designations.designationName }).from(designations),
    ]);

    const selectedCompany = effectiveCompId
      ? allCompanies.find((c) => c.id === effectiveCompId) || null
      : null;
    const targetCompId = selectedCompany?.id || effectiveCompId;
    const desigMap = new Map(desigRows.map((d) => [normalizeLookupId(d.id), d.designationName]));
    const allDeptMap = new Map(allDeptRows.map((d) => [normalizeLookupId(d.id), d.departmentName]));
    const validDeptIds = new Set(allDeptMap.keys());
    const dropdownDeptById = new Map<string, { id: string; departmentName: string }>();
    for (const d of allDeptRows) {
      if (!targetCompId || !d.companyId || normalizeLookupId(d.companyId) === normalizeLookupId(targetCompId)) {
        dropdownDeptById.set(normalizeLookupId(d.id), { id: d.id, departmentName: d.departmentName });
      }
    }

    let selectedPeriod = requestedPeriodId
      ? periodRows.find((p) => p.id === requestedPeriodId)
      : undefined;
    if (!selectedPeriod && requestedMonth) {
      selectedPeriod = periodRows.find((p) => String(p.salaryMonth || '').startsWith(requestedMonth));
    }
    if (!selectedPeriod && periodRows.length > 0 && !requestedPeriodId && !requestedMonth) {
      selectedPeriod =
        [...periodRows]
          .reverse()
          .find((p) => ['PAID', 'CLOSED', 'FINALIZED'].includes(String(p.status || '').toUpperCase())) ||
        periodRows[0];
    }

    const effectiveMonth = selectedPeriod?.salaryMonth || requestedMonth || new Date().toISOString().slice(0, 7);
    const defaultMonthDays = getDaysInSalaryMonth(effectiveMonth);

    let draftBatchMeta: { id: string; batchNumber: string } | null = null;
    if (selectedPeriod) {
      const [activeDraft] = await db
        .select({ id: draftPayrollBatches.id, batchNumber: draftPayrollBatches.batchNumber })
        .from(draftPayrollBatches)
        .where(
          and(
            eq(draftPayrollBatches.payrollPeriodId, selectedPeriod.id),
            eq(draftPayrollBatches.isCurrent, true),
            ne(draftPayrollBatches.status, 'DRAFT_DISCARDED')
          )
        )
        .orderBy(desc(draftPayrollBatches.createdAt))
        .limit(1);
      if (activeDraft) draftBatchMeta = activeDraft;
    }

    const inputsByEmp = new Map<string, FuelAllowanceInputRow>();
    let hasFuelCalcRecords = false;
    let hasFinalizedPayroll = false;

    if (selectedPeriod) {
      const calcRows = await db
        .select({
          employeeDbId: employees.id,
          employeeCode: employees.employeeId,
          employeeName: employees.fullName,
          departmentId: employees.departmentId,
          departmentName: departments.departmentName,
          designationId: employees.designationId,
          fuelType: fuelCalculations.fuelType,
          allocatedLitres: fuelCalculations.allocatedLitres,
          ratePerLitre: fuelCalculations.ratePerLitre,
          fullMonthlyAllowance: fuelCalculations.fullMonthlyAllowance,
          calendarDays: fuelCalculations.calendarDays,
          eligiblePayableDays: fuelCalculations.eligiblePayableDays,
          absentDaysDeducted: fuelCalculations.absentDaysDeducted,
          unroundedPayableAllowance: fuelCalculations.unroundedPayableAllowance,
          adjustmentAmount: fuelCalculations.adjustmentAmount,
          adjustmentRemarks: fuelCalculations.adjustmentRemarks,
          finalPayableAllowance: fuelCalculations.finalPayableAllowance,
          calculationStatus: fuelCalculations.calculationStatus,
          isIncludedInPayroll: fuelCalculations.isIncludedInPayroll,
          remarks: fuelCalculations.remarks,
        })
        .from(fuelCalculations)
        .innerJoin(employees, eq(fuelCalculations.employeeId, employees.id))
        .leftJoin(departments, eq(employees.departmentId, departments.id))
        .where(
          and(
            eq(fuelCalculations.payrollPeriodId, selectedPeriod.id),
            targetCompId ? eq(fuelCalculations.companyId, targetCompId) : sql`TRUE`
          )
        );

      if (calcRows.length > 0) hasFuelCalcRecords = true;
      for (const r of calcRows) {
        const resolvedDeptId = resolveEffectiveDepartmentId(r.departmentId, null, null, validDeptIds);
        const resolvedDeptName =
          r.departmentName || (resolvedDeptId && allDeptMap.get(normalizeLookupId(resolvedDeptId))) || 'Unassigned';
        if (resolvedDeptId && resolvedDeptName !== 'Unassigned') {
          dropdownDeptById.set(normalizeLookupId(resolvedDeptId), {
            id: resolvedDeptId,
            departmentName: resolvedDeptName,
          });
        }
        if (requestedDeptId && normalizeLookupId(resolvedDeptId) !== normalizeLookupId(requestedDeptId)) continue;

        inputsByEmp.set(normalizeLookupId(r.employeeDbId), {
          employeeDbId: r.employeeDbId,
          employeeCode: r.employeeCode,
          employeeName: r.employeeName,
          departmentId: resolvedDeptId || r.departmentId,
          departmentName: resolvedDeptName,
          designationName: (r.designationId && desigMap.get(normalizeLookupId(r.designationId))) || '',
          fuelType: r.fuelType,
          allocatedLitres: Number(r.allocatedLitres || 0),
          ratePerLitre: Number(r.ratePerLitre || 0),
          fullMonthlyAllowance: Number(r.fullMonthlyAllowance || 0),
          calendarDays: Number(r.calendarDays || defaultMonthDays),
          eligiblePayableDays: Number(r.eligiblePayableDays || 0),
          absentDaysDeducted: Number(r.absentDaysDeducted || 0),
          unroundedPayableAllowance: Number(r.unroundedPayableAllowance || 0),
          adjustmentAmount: Number(r.adjustmentAmount || 0),
          adjustmentRemarks: r.adjustmentRemarks,
          finalPayableAllowance: Number(r.finalPayableAllowance || 0),
          calculationStatus: r.calculationStatus,
          isIncludedInPayroll: r.isIncludedInPayroll,
          source: 'FUEL_CALC',
          remarks: r.remarks,
        });
      }

      const finalizedRows = await db
        .select({
          employeeDbId: employees.id,
          employeeCode: employees.employeeId,
          employeeName: employees.fullName,
          departmentId: payrollEmployeeResults.departmentId,
          empDepartmentId: employees.departmentId,
          departmentName: departments.departmentName,
          designationId: payrollEmployeeResults.designationId,
          empDesignationId: employees.designationId,
          totalDays: payrollEmployeeResults.totalDays,
          workedDays: payrollEmployeeResults.workedDays,
          absentDays: payrollEmployeeResults.absentDays,
          fuelAllowance: payrollEmployeeResults.fuelAllowance,
        })
        .from(payrollEmployeeResults)
        .innerJoin(employees, eq(payrollEmployeeResults.employeeId, employees.id))
        .leftJoin(departments, eq(payrollEmployeeResults.departmentId, departments.id))
        .where(
          and(
            eq(payrollEmployeeResults.payrollPeriodId, selectedPeriod.id),
            targetCompId ? eq(payrollEmployeeResults.companyId, targetCompId) : sql`TRUE`
          )
        );

      if (finalizedRows.length > 0) hasFinalizedPayroll = true;
      for (const r of finalizedRows) {
        const empKey = normalizeLookupId(r.employeeDbId);
        if (inputsByEmp.has(empKey)) continue;
        const amt = Number(r.fuelAllowance || 0);
        if (onlyWithAmount && amt <= 0) continue;

        const resolvedDeptId = resolveEffectiveDepartmentId(r.departmentId, r.empDepartmentId, null, validDeptIds);
        const resolvedDeptName =
          r.departmentName || (resolvedDeptId && allDeptMap.get(normalizeLookupId(resolvedDeptId))) || 'Unassigned';
        if (resolvedDeptId && resolvedDeptName !== 'Unassigned') {
          dropdownDeptById.set(normalizeLookupId(resolvedDeptId), {
            id: resolvedDeptId,
            departmentName: resolvedDeptName,
          });
        }
        if (requestedDeptId && normalizeLookupId(resolvedDeptId) !== normalizeLookupId(requestedDeptId)) continue;

        const dId = r.designationId || r.empDesignationId;
        inputsByEmp.set(empKey, {
          employeeDbId: r.employeeDbId,
          employeeCode: r.employeeCode,
          employeeName: r.employeeName,
          departmentId: resolvedDeptId || null,
          departmentName: resolvedDeptName,
          designationName: (dId && desigMap.get(normalizeLookupId(dId))) || '',
          fuelType: 'PETROL',
          allocatedLitres: 0,
          ratePerLitre: 0,
          fullMonthlyAllowance: amt,
          calendarDays: Number(r.totalDays || defaultMonthDays),
          eligiblePayableDays: Number(r.workedDays || r.totalDays || defaultMonthDays),
          absentDaysDeducted: Number(r.absentDays || 0),
          unroundedPayableAllowance: amt,
          adjustmentAmount: 0,
          finalPayableAllowance: amt,
          calculationStatus: 'FINALIZED',
          isIncludedInPayroll: true,
          source: 'PAYROLL_FINALIZED',
          remarks: 'Fetched from monthly payroll',
        });
      }

      if (includeDraft && draftBatchMeta) {
        const draftRows = await db
          .select({
            employeeDbId: employees.id,
            employeeCode: employees.employeeId,
            employeeName: employees.fullName,
            departmentId: draftPayrollEmployeeResults.departmentId,
            empDepartmentId: employees.departmentId,
            departmentName: departments.departmentName,
            designationId: draftPayrollEmployeeResults.designationId,
            empDesignationId: employees.designationId,
            totalDays: draftPayrollEmployeeResults.totalDays,
            workedDays: draftPayrollEmployeeResults.workedDays,
            absentDays: draftPayrollEmployeeResults.absentDays,
            fuelAllowance: draftPayrollEmployeeResults.fuelAllowance,
          })
          .from(draftPayrollEmployeeResults)
          .innerJoin(employees, eq(draftPayrollEmployeeResults.employeeId, employees.id))
          .leftJoin(departments, eq(draftPayrollEmployeeResults.departmentId, departments.id))
          .where(
            and(
              eq(draftPayrollEmployeeResults.draftBatchId, draftBatchMeta.id),
              targetCompId ? eq(draftPayrollEmployeeResults.companyId, targetCompId) : sql`TRUE`
            )
          );

        for (const r of draftRows) {
          const empKey = normalizeLookupId(r.employeeDbId);
          if (inputsByEmp.has(empKey)) continue;
          const amt = Number(r.fuelAllowance || 0);
          if (onlyWithAmount && amt <= 0) continue;

          const resolvedDeptId = resolveEffectiveDepartmentId(r.departmentId, r.empDepartmentId, null, validDeptIds);
          const resolvedDeptName =
            r.departmentName || (resolvedDeptId && allDeptMap.get(normalizeLookupId(resolvedDeptId))) || 'Unassigned';
          if (resolvedDeptId && resolvedDeptName !== 'Unassigned') {
            dropdownDeptById.set(normalizeLookupId(resolvedDeptId), {
              id: resolvedDeptId,
              departmentName: resolvedDeptName,
            });
          }
          if (requestedDeptId && normalizeLookupId(resolvedDeptId) !== normalizeLookupId(requestedDeptId)) continue;

          const dId = r.designationId || r.empDesignationId;
          inputsByEmp.set(empKey, {
            employeeDbId: r.employeeDbId,
            employeeCode: r.employeeCode,
            employeeName: r.employeeName,
            departmentId: resolvedDeptId || null,
            departmentName: resolvedDeptName,
            designationName: (dId && desigMap.get(normalizeLookupId(dId))) || '',
            fuelType: 'PETROL',
            allocatedLitres: 0,
            ratePerLitre: 0,
            fullMonthlyAllowance: amt,
            calendarDays: Number(r.totalDays || defaultMonthDays),
            eligiblePayableDays: Number(r.workedDays || r.totalDays || defaultMonthDays),
            absentDaysDeducted: Number(r.absentDays || 0),
            unroundedPayableAllowance: amt,
            adjustmentAmount: 0,
            finalPayableAllowance: amt,
            calculationStatus: 'DRAFT',
            isIncludedInPayroll: true,
            source: 'PAYROLL_DRAFT',
            remarks: 'Fetched from draft payroll',
          });
        }
      }
    }

    const filteredInputs = Array.from(inputsByEmp.values()).filter((item) => {
      if (!searchParam) return true;
      return (
        item.employeeCode.toLowerCase().includes(searchParam) ||
        item.employeeName.toLowerCase().includes(searchParam) ||
        String(item.departmentName || '').toLowerCase().includes(searchParam) ||
        String(item.designationName || '').toLowerCase().includes(searchParam)
      );
    });

    const { employeeRows, departmentRows, totals } = buildMonthlyFuelAllowanceReport(filteredInputs, {
      onlyWithAmount,
      fuelType: fuelTypeParam,
    });
    const responseDepartments = Array.from(dropdownDeptById.values()).sort((a, b) =>
      a.departmentName.localeCompare(b.departmentName)
    );

    res.json({
      meta: {
        formCode: 'HR-FAR-01',
        title: `Monthly Fuel Allowance Report — ${formatSalaryMonthTitle(effectiveMonth)}`,
        salaryMonth: effectiveMonth,
        companyId: selectedCompany?.id || null,
        companyName: selectedCompany?.companyName || 'All Companies',
        periodId: selectedPeriod?.id || null,
        periodName: selectedPeriod?.periodName || formatSalaryMonthTitle(effectiveMonth),
        hasFuelCalcRecords,
        hasFinalizedPayroll,
        hasDraftBatch: Boolean(draftBatchMeta),
        includeDraft,
        onlyWithAmount,
        generatedAt: new Date().toISOString(),
      },
      companies: allCompanies,
      periods: periodRows,
      departments: responseDepartments,
      employeeRows,
      departmentRows,
      totals,
    });
  } catch (err: any) {
    console.error('Error generating Monthly Fuel Allowance Report:', err);
    res.status(500).json({ error: 'Failed to generate Monthly Fuel Allowance Report' });
  }
});

// ==========================================
// 12.1E FUEL ALLOCATION & REVISION REPORT (HR-FAR-02)
// ==========================================
payrollRouter.get('/fuel-allocation-report', async (req: AuthRequest, res) => {
  try {
    const requestedCompanyId = sanitizeUuid(req.query.companyId) || sanitizeUuid(req.query.company);
    const requestedDeptId = sanitizeUuid(req.query.departmentId) || sanitizeUuid(req.query.department);
    const fuelTypeParam = String(req.query.fuelType || 'ALL').trim().toUpperCase();
    const statusFilterParam = String(req.query.statusFilter || req.query.status || 'ALL').trim().toUpperCase();
    const changeTypeParam = String(req.query.changeType || 'ALL').trim().toUpperCase();
    const fromDateParam = sanitizeString(req.query.fromDate, '') || '';
    const toDateParam = sanitizeString(req.query.toDate, '') || '';
    const searchParam = sanitizeString(req.query.search, '') || '';

    const userScopeCompanyId =
      req.user && !req.user.isSuperAdmin && req.user.dataScope !== 'ALL' && req.user.companyId
        ? req.user.companyId
        : undefined;
    const effectiveCompId = requestedCompanyId || userScopeCompanyId;

    const [allCompanies, allDeptRows, desigRows, userRows, allocRows] = await Promise.all([
      db
        .select({
          id: companies.id,
          companyName: companies.companyName,
          companyCode: companies.companyCode,
        })
        .from(companies)
        .where(userScopeCompanyId ? eq(companies.id, userScopeCompanyId) : sql`TRUE`)
        .orderBy(asc(companies.companyName)),
      db
        .select({
          id: departments.id,
          companyId: departments.companyId,
          departmentName: departments.departmentName,
        })
        .from(departments)
        .orderBy(asc(departments.departmentName)),
      db
        .select({ id: designations.id, designationName: designations.designationName })
        .from(designations),
      db
        .select({
          id: users.id,
          firstName: users.firstName,
          lastName: users.lastName,
          email: users.email,
        })
        .from(users),
      db
        .select({
          id: fuelAllocations.id,
          companyId: fuelAllocations.companyId,
          employeeUuid: fuelAllocations.employeeId,
          employeeCode: employees.employeeId,
          employeeName: employees.fullName,
          departmentId: employees.departmentId,
          designationId: employees.designationId,
          fuelType: fuelAllocations.fuelType,
          allocatedLitres: fuelAllocations.allocatedLitres,
          effectiveFrom: fuelAllocations.effectiveFrom,
          effectiveTo: fuelAllocations.effectiveTo,
          isCurrent: fuelAllocations.isCurrent,
          status: fuelAllocations.status,
          remarks: fuelAllocations.remarks,
          createdBy: fuelAllocations.createdBy,
          createdAt: fuelAllocations.createdAt,
          updatedAt: fuelAllocations.updatedAt,
        })
        .from(fuelAllocations)
        .innerJoin(employees, eq(fuelAllocations.employeeId, employees.id))
        .where(effectiveCompId ? eq(fuelAllocations.companyId, effectiveCompId) : sql`TRUE`)
        .orderBy(asc(employees.employeeId), asc(fuelAllocations.effectiveFrom), asc(fuelAllocations.createdAt)),
    ]);

    const normId = (v: unknown) => String(v || '').trim().toLowerCase();
    const companyMap = new Map(allCompanies.map((c) => [normId(c.id), c.companyName]));
    const deptMap = new Map(allDeptRows.map((d) => [normId(d.id), d.departmentName]));
    const desigMap = new Map(desigRows.map((d) => [normId(d.id), d.designationName]));
    const dropdownDepts = allDeptRows.filter(
      (d) => !effectiveCompId || !d.companyId || normId(d.companyId) === normId(effectiveCompId)
    );
    const userDisplayMap = new Map<string, string>();
    for (const u of userRows) {
      const full = `${u.firstName || ''} ${u.lastName || ''}`.trim();
      userDisplayMap.set(u.id, full || u.email || '—');
    }

    const rawInputs: FuelAllocationRawRow[] = allocRows.map((r) => ({
      id: r.id,
      companyId: r.companyId,
      companyName: companyMap.get(normId(r.companyId)) || '—',
      employeeUuid: r.employeeUuid,
      employeeCode: r.employeeCode || '—',
      employeeName: r.employeeName || '—',
      departmentId: r.departmentId || null,
      departmentName: (r.departmentId && deptMap.get(normId(r.departmentId))) || 'Unassigned',
      designationName: (r.designationId && desigMap.get(normId(r.designationId))) || '—',
      fuelType: r.fuelType,
      allocatedLitres: r.allocatedLitres,
      effectiveFrom: String(r.effectiveFrom || ''),
      effectiveTo: r.effectiveTo ? String(r.effectiveTo) : null,
      isCurrent: Boolean(r.isCurrent),
      status: String(r.status || 'ACTIVE'),
      remarks: r.remarks,
      createdByName: (r.createdBy && userDisplayMap.get(r.createdBy)) || '—',
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    }));

    const { rows, employeeSummary, summary } = buildFuelAllocationReport(rawInputs, {
      departmentId: requestedDeptId || 'ALL',
      fuelType: fuelTypeParam,
      statusFilter: statusFilterParam,
      changeType: changeTypeParam,
      fromDate: /^\d{4}-\d{2}-\d{2}$/.test(fromDateParam) ? fromDateParam : null,
      toDate: /^\d{4}-\d{2}-\d{2}$/.test(toDateParam) ? toDateParam : null,
      search: searchParam,
    });

    const selectedCompany = effectiveCompId
      ? allCompanies.find((c) => c.id === effectiveCompId)
      : null;

    const actorName = req.dbUser
      ? `${req.dbUser.firstName || ''} ${req.dbUser.lastName || ''}`.trim() || req.dbUser.email || 'HR Administrator'
      : 'HR Administrator';

    res.json({
      meta: {
        formCode: 'HR-FAR-02',
        title: 'Fuel Allocation & Revision Report',
        companyId: selectedCompany?.id || null,
        companyName: selectedCompany?.companyName || 'All Companies',
        fromDate: /^\d{4}-\d{2}-\d{2}$/.test(fromDateParam) ? fromDateParam : null,
        toDate: /^\d{4}-\d{2}-\d{2}$/.test(toDateParam) ? toDateParam : null,
        generatedAt: new Date().toISOString(),
        generatedBy: actorName,
      },
      companies: allCompanies,
      departments: dropdownDepts.map((d) => ({ id: d.id, departmentName: d.departmentName })),
      rows,
      employeeSummary,
      summary,
    });
  } catch (err: any) {
    console.error('Error generating Fuel Allocation Report:', err);
    res.status(500).json({ error: 'Failed to generate Fuel Allocation Report' });
  }
});

// ==========================================
// 12.1E ANNUAL SALARY CERTIFICATE (HR-ASC-01)
// ==========================================
payrollRouter.get('/annual-salary-certificate-report', async (req: AuthRequest, res) => {
  try {
    const requestedEmployee = String(req.query.employee || req.query.employeeId || '').trim();
    const fiscalStartYearRaw = parseInt(String(req.query.fiscalStartYear || req.query.fiscalYear || ''), 10);
    const now = new Date();
    const defaultFy = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
    const fiscalStartYear =
      Number.isFinite(fiscalStartYearRaw) && fiscalStartYearRaw >= 2000 && fiscalStartYearRaw <= 2100
        ? fiscalStartYearRaw
        : defaultFy;
    const includeDraft = String(req.query.includeDraft || 'false').toLowerCase() === 'true';
    const requestedCompanyId = sanitizeUuid(req.query.companyId) || sanitizeUuid(req.query.company);

    const userScopeCompanyId =
      req.user && !req.user.isSuperAdmin && req.user.dataScope !== 'ALL' && req.user.companyId
        ? req.user.companyId
        : undefined;
    const effectiveCompId = requestedCompanyId || userScopeCompanyId;

    const employeeList = await db
      .select({
        id: employees.id,
        employeeCode: employees.employeeId,
        fullName: employees.fullName,
        fatherName: employees.fatherName,
        companyId: employees.companyId,
        departmentId: employees.departmentId,
        designationId: employees.designationId,
        joiningDate: employees.joiningDate,
        employmentStatus: employees.employmentStatus,
      })
      .from(employees)
      .where(effectiveCompId ? eq(employees.companyId, effectiveCompId) : sql`TRUE`)
      .orderBy(asc(employees.employeeId));

    const requestedUuid = sanitizeUuid(requestedEmployee);
    let targetEmp = requestedUuid
      ? employeeList.find((e) => e.id === requestedUuid)
      : requestedEmployee
      ? employeeList.find((e) => e.employeeCode.toLowerCase() === requestedEmployee.toLowerCase()) ||
        employeeList.find((e) => e.fullName.toLowerCase().includes(requestedEmployee.toLowerCase()))
      : employeeList[0];

    if (!targetEmp) {
      return res.status(404).json({ error: 'Selected employee was not found or is outside your company scope.' });
    }

    const [[companyRow], [deptRow], [desigRow], idDocs, taxDocs, compRows] = await Promise.all([
      db
        .select({
          id: companies.id,
          companyName: companies.companyName,
          companyCode: companies.companyCode,
        })
        .from(companies)
        .where(eq(companies.id, targetEmp.companyId))
        .limit(1),
      targetEmp.departmentId
        ? db
            .select({ departmentName: departments.departmentName })
            .from(departments)
            .where(eq(departments.id, targetEmp.departmentId))
            .limit(1)
        : Promise.resolve([]),
      targetEmp.designationId
        ? db
            .select({ designationName: designations.designationName })
            .from(designations)
            .where(eq(designations.id, targetEmp.designationId))
            .limit(1)
        : Promise.resolve([]),
      db
        .select({
          documentType: employeeIdentityDocuments.documentType,
          documentNumber: employeeIdentityDocuments.documentNumber,
        })
        .from(employeeIdentityDocuments)
        .where(eq(employeeIdentityDocuments.employeeId, targetEmp.id))
        .orderBy(desc(employeeIdentityDocuments.createdAt)),
      db
        .select({ ntn: employeeTaxInformation.ntn, taxStatus: employeeTaxInformation.taxStatus })
        .from(employeeTaxInformation)
        .where(eq(employeeTaxInformation.employeeId, targetEmp.id))
        .orderBy(desc(employeeTaxInformation.createdAt))
        .limit(1),
      db
        .select({
          basicSalary: employeeCompensation.basicSalary,
          grossSalary: employeeCompensation.grossSalary,
          effectiveFrom: employeeCompensation.effectiveFrom,
        })
        .from(employeeCompensation)
        .where(eq(employeeCompensation.employeeId, targetEmp.id))
        .orderBy(desc(employeeCompensation.isCurrent), desc(employeeCompensation.effectiveFrom))
        .limit(1),
    ]);

    const cnicDoc = idDocs.find((d) => {
      const t = String(d.documentType || '').toUpperCase();
      return (t === 'CNIC' || t === 'SMART CARD' || t === 'SMART_CARD') && d.documentNumber;
    });

    const fyStart = `${fiscalStartYear}-07`;
    const fyEnd = `${fiscalStartYear + 1}-06`;

    const periodRows = await db
      .select({
        id: payrollPeriods.id,
        salaryMonth: payrollPeriods.salaryMonth,
        periodName: payrollPeriods.periodName,
      })
      .from(payrollPeriods)
      .where(
        and(
          eq(payrollPeriods.companyId, targetEmp.companyId),
          gte(payrollPeriods.salaryMonth, fyStart),
          lte(payrollPeriods.salaryMonth, fyEnd)
        )
      )
      .orderBy(asc(payrollPeriods.salaryMonth));

    const monthInputs: CertificateMonthInput[] = [];
    if (periodRows.length > 0) {
      const periodIds = periodRows.map((p) => p.id);
      const periodById = new Map(periodRows.map((p) => [p.id, p]));

      const finalizedRows = await db
        .select({
          payrollPeriodId: payrollEmployeeResults.payrollPeriodId,
          basicSalary: payrollEmployeeResults.basicSalary,
          hraAllowance: payrollEmployeeResults.hraAllowance,
          medicalAllowance: payrollEmployeeResults.medicalAllowance,
          conveyanceAllowance: payrollEmployeeResults.conveyanceAllowance,
          utilityAllowance: payrollEmployeeResults.utilityAllowance,
          specialAllowance: payrollEmployeeResults.specialAllowance,
          fuelAllowance: payrollEmployeeResults.fuelAllowance,
          otherAllowances: payrollEmployeeResults.otherAllowances,
          allowancesTotal: payrollEmployeeResults.allowancesTotal,
          grossSalary: payrollEmployeeResults.grossSalary,
          overtimeAmount: payrollEmployeeResults.overtimeAmount,
          bonusAmount: payrollEmployeeResults.bonusAmount,
          incentiveAmount: payrollEmployeeResults.incentiveAmount,
          commissionAmount: payrollEmployeeResults.commissionAmount,
          arrearsAmount: payrollEmployeeResults.arrearsAmount,
          otherEarnings: payrollEmployeeResults.otherEarnings,
          totalEarnings: payrollEmployeeResults.totalEarnings,
          attendanceDeduction: payrollEmployeeResults.attendanceDeduction,
          lwpDeduction: payrollEmployeeResults.lwpDeduction,
          loanDeduction: payrollEmployeeResults.loanDeduction,
          taxDeduction: payrollEmployeeResults.taxDeduction,
          eobiDeduction: payrollEmployeeResults.eobiDeduction,
          pessiDeduction: payrollEmployeeResults.pessiDeduction,
          otherDeductions: payrollEmployeeResults.otherDeductions,
          totalDeductions: payrollEmployeeResults.totalDeductions,
          netSalary: payrollEmployeeResults.netSalary,
          eobiEmployerAmount: payrollEmployeeResults.eobiEmployerAmount,
          pessiEmployerAmount: payrollEmployeeResults.pessiEmployerAmount,
        })
        .from(payrollEmployeeResults)
        .where(
          and(
            eq(payrollEmployeeResults.employeeId, targetEmp.id),
            inArray(payrollEmployeeResults.payrollPeriodId, periodIds)
          )
        );

      for (const r of finalizedRows) {
        const per = periodById.get(r.payrollPeriodId);
        if (!per) continue;
        monthInputs.push({
          salaryMonth: per.salaryMonth,
          periodName: per.periodName,
          basicSalary: Number(r.basicSalary || 0),
          hraAllowance: Number(r.hraAllowance || 0),
          medicalAllowance: Number(r.medicalAllowance || 0),
          conveyanceAllowance: Number(r.conveyanceAllowance || 0),
          utilityAllowance: Number(r.utilityAllowance || 0),
          specialAllowance: Number(r.specialAllowance || 0),
          fuelAllowance: Number(r.fuelAllowance || 0),
          otherAllowances: Number(r.otherAllowances || 0),
          allowancesTotal: Number(r.allowancesTotal || 0),
          grossSalary: Number(r.grossSalary || 0),
          overtimeAmount: Number(r.overtimeAmount || 0),
          bonusAmount: Number(r.bonusAmount || 0),
          incentiveAmount: Number(r.incentiveAmount || 0),
          commissionAmount: Number(r.commissionAmount || 0),
          arrearsAmount: Number(r.arrearsAmount || 0),
          otherEarnings: Number(r.otherEarnings || 0),
          totalEarnings: Number(r.totalEarnings || 0),
          attendanceDeduction: Number(r.attendanceDeduction || 0),
          lwpDeduction: Number(r.lwpDeduction || 0),
          loanDeduction: Number(r.loanDeduction || 0),
          taxDeduction: Number(r.taxDeduction || 0),
          eobiDeduction: Number(r.eobiDeduction || 0),
          pessiDeduction: Number(r.pessiDeduction || 0),
          otherDeductions: Number(r.otherDeductions || 0),
          totalDeductions: Number(r.totalDeductions || 0),
          netSalary: Number(r.netSalary || 0),
          eobiEmployerAmount: Number(r.eobiEmployerAmount || 0),
          pessiEmployerAmount: Number(r.pessiEmployerAmount || 0),
          source: 'FINALIZED',
        });
      }

      if (includeDraft) {
        const draftBatches = await db
          .select({ id: draftPayrollBatches.id, payrollPeriodId: draftPayrollBatches.payrollPeriodId })
          .from(draftPayrollBatches)
          .where(
            and(
              inArray(draftPayrollBatches.payrollPeriodId, periodIds),
              eq(draftPayrollBatches.isCurrent, true),
              ne(draftPayrollBatches.status, 'DRAFT_DISCARDED')
            )
          );

        if (draftBatches.length > 0) {
          const batchIds = draftBatches.map((b) => b.id);
          const periodByBatch = new Map(draftBatches.map((b) => [b.id, b.payrollPeriodId]));
          const draftRows = await db
            .select({
              draftBatchId: draftPayrollEmployeeResults.draftBatchId,
              basicSalary: draftPayrollEmployeeResults.basicSalary,
              hraAllowance: draftPayrollEmployeeResults.hraAllowance,
              medicalAllowance: draftPayrollEmployeeResults.medicalAllowance,
              conveyanceAllowance: draftPayrollEmployeeResults.conveyanceAllowance,
              utilityAllowance: draftPayrollEmployeeResults.utilityAllowance,
              specialAllowance: draftPayrollEmployeeResults.specialAllowance,
              fuelAllowance: draftPayrollEmployeeResults.fuelAllowance,
              otherAllowances: draftPayrollEmployeeResults.otherAllowances,
              allowancesTotal: draftPayrollEmployeeResults.allowancesTotal,
              grossSalary: draftPayrollEmployeeResults.grossSalary,
              overtimeAmount: draftPayrollEmployeeResults.overtimeAmount,
              bonusAmount: draftPayrollEmployeeResults.bonusAmount,
              incentiveAmount: draftPayrollEmployeeResults.incentiveAmount,
              commissionAmount: draftPayrollEmployeeResults.commissionAmount,
              arrearsAmount: draftPayrollEmployeeResults.arrearsAmount,
              otherEarnings: draftPayrollEmployeeResults.otherEarnings,
              totalEarnings: draftPayrollEmployeeResults.totalEarnings,
              attendanceDeduction: draftPayrollEmployeeResults.attendanceDeduction,
              lwpDeduction: draftPayrollEmployeeResults.lwpDeduction,
              loanDeduction: draftPayrollEmployeeResults.loanDeduction,
              taxDeduction: draftPayrollEmployeeResults.taxDeduction,
              eobiDeduction: draftPayrollEmployeeResults.eobiDeduction,
              pessiDeduction: draftPayrollEmployeeResults.pessiDeduction,
              otherDeductions: draftPayrollEmployeeResults.otherDeductions,
              totalDeductions: draftPayrollEmployeeResults.totalDeductions,
              netSalary: draftPayrollEmployeeResults.netSalary,
              eobiEmployerAmount: draftPayrollEmployeeResults.eobiEmployerAmount,
              pessiEmployerAmount: draftPayrollEmployeeResults.pessiEmployerAmount,
            })
            .from(draftPayrollEmployeeResults)
            .where(
              and(
                eq(draftPayrollEmployeeResults.employeeId, targetEmp.id),
                inArray(draftPayrollEmployeeResults.draftBatchId, batchIds)
              )
            );

          for (const r of draftRows) {
            const pId = periodByBatch.get(r.draftBatchId);
            const per = pId ? periodById.get(pId) : undefined;
            if (!per) continue;
            monthInputs.push({
              salaryMonth: per.salaryMonth,
              periodName: per.periodName,
              basicSalary: Number(r.basicSalary || 0),
              hraAllowance: Number(r.hraAllowance || 0),
              medicalAllowance: Number(r.medicalAllowance || 0),
              conveyanceAllowance: Number(r.conveyanceAllowance || 0),
              utilityAllowance: Number(r.utilityAllowance || 0),
              specialAllowance: Number(r.specialAllowance || 0),
              fuelAllowance: Number(r.fuelAllowance || 0),
              otherAllowances: Number(r.otherAllowances || 0),
              allowancesTotal: Number(r.allowancesTotal || 0),
              grossSalary: Number(r.grossSalary || 0),
              overtimeAmount: Number(r.overtimeAmount || 0),
              bonusAmount: Number(r.bonusAmount || 0),
              incentiveAmount: Number(r.incentiveAmount || 0),
              commissionAmount: Number(r.commissionAmount || 0),
              arrearsAmount: Number(r.arrearsAmount || 0),
              otherEarnings: Number(r.otherEarnings || 0),
              totalEarnings: Number(r.totalEarnings || 0),
              attendanceDeduction: Number(r.attendanceDeduction || 0),
              lwpDeduction: Number(r.lwpDeduction || 0),
              loanDeduction: Number(r.loanDeduction || 0),
              taxDeduction: Number(r.taxDeduction || 0),
              eobiDeduction: Number(r.eobiDeduction || 0),
              pessiDeduction: Number(r.pessiDeduction || 0),
              otherDeductions: Number(r.otherDeductions || 0),
              totalDeductions: Number(r.totalDeductions || 0),
              netSalary: Number(r.netSalary || 0),
              eobiEmployerAmount: Number(r.eobiEmployerAmount || 0),
              pessiEmployerAmount: Number(r.pessiEmployerAmount || 0),
              source: 'DRAFT',
            });
          }
        }
      }
    }

    const { monthlyRows, totals } = buildAnnualSalaryCertificate(fiscalStartYear, monthInputs);
    const refNo = buildCertificateRefNo(targetEmp.employeeCode, fiscalStartYear);

    res.json({
      meta: {
        formCode: 'HR-ASC-01',
        title: 'Annual Salary Certificate',
        refNo,
        fiscalStartYear,
        fiscalYearLabel: formatFiscalYearLabel(fiscalStartYear),
        companyId: companyRow?.id || targetEmp.companyId,
        companyName: companyRow?.companyName || 'Enterprise HRMS',
        includeDraft,
        issuedDate: new Date().toISOString().slice(0, 10),
        generatedAt: new Date().toISOString(),
      },
      employee: {
        id: targetEmp.id,
        empId: targetEmp.employeeCode,
        fullName: targetEmp.fullName,
        fatherName: targetEmp.fatherName || '',
        cnic: cnicDoc?.documentNumber || '',
        ntn: taxDocs[0]?.ntn || '',
        taxStatus: taxDocs[0]?.taxStatus || '',
        departmentName: deptRow?.departmentName || 'Unassigned',
        designationName: desigRow?.designationName || '',
        joiningDate: targetEmp.joiningDate ? String(targetEmp.joiningDate) : '',
        employmentStatus: targetEmp.employmentStatus || 'Active',
        currentMonthlyBasic: Number(compRows[0]?.basicSalary || 0),
        currentMonthlyGross: Number(compRows[0]?.grossSalary || 0),
      },
      employees: employeeList.map((e) => ({
        id: e.id,
        employeeId: e.employeeCode,
        fullName: e.fullName,
      })),
      monthlyRows,
      totals,
    });
  } catch (err: any) {
    console.error('Error generating Annual Salary Certificate:', err);
    res.status(500).json({ error: 'Failed to generate Annual Salary Certificate' });
  }
});

// ==========================================
// 12.2 EMPLOYEE YEARLY TAX CRYSTAL REPORT (HR-TAX-01)
// ==========================================
payrollRouter.get('/yearly-tax-report', async (req: AuthRequest, res) => {
  try {
    const requestedCompanyId = sanitizeUuid(req.query.companyId);
    const fiscalYearIdParam = sanitizeUuid(req.query.fiscalYearId);
    const fiscalStartYearParam = req.query.fiscalStartYear
      ? parseInt(String(req.query.fiscalStartYear), 10)
      : undefined;
    const stationIdParam = req.query.stationId ? String(req.query.stationId) : 'ALL';
    const departmentIdParam = req.query.departmentId ? String(req.query.departmentId) : 'ALL';
    const groupIdParam = req.query.groupId ? String(req.query.groupId) : 'ALL';
    const searchParam = (sanitizeString(req.query.search, '') || '').slice(0, 120);
    const includeDraft = String(req.query.includeDraft || 'false').toLowerCase() === 'true';
    const onlyTaxable = String(req.query.onlyTaxable || 'false').toLowerCase() === 'true';

    // 1. Resolve Company scope (honor user dataScope when restricted)
    const userScopeCompanyId =
      req.user && !req.user.isSuperAdmin && req.user.dataScope !== 'ALL' && req.user.companyId
        ? req.user.companyId
        : undefined;
    const effectiveCompId = requestedCompanyId || userScopeCompanyId;

    const [company] = effectiveCompId
      ? await db.select().from(companies).where(eq(companies.id, effectiveCompId)).limit(1)
      : await db.select().from(companies).limit(1);
    const targetCompId = company?.id;

    // 2. Load Fiscal Years & Payroll Periods for Company
    const dbFiscalYears = await db
      .select()
      .from(fiscalYears)
      .where(targetCompId ? eq(fiscalYears.companyId, targetCompId) : sql`TRUE`)
      .orderBy(desc(fiscalYears.startDate));

    const allPeriods = await db
      .select()
      .from(payrollPeriods)
      .where(targetCompId ? eq(payrollPeriods.companyId, targetCompId) : sql`TRUE`)
      .orderBy(desc(payrollPeriods.salaryMonth));

    // Build unified Fiscal Year options from fiscal_years table + payroll_periods
    const fyByStartYear = new Map<
      number,
      {
        id: string;
        fiscalYearCode: string;
        fiscalYearName: string;
        startYear: number;
        endYear: number;
        startDate: string;
        endDate: string;
        status: string;
        isCurrent: boolean;
      }
    >();

    for (const fy of dbFiscalYears) {
      const sy = parseInt(String(fy.startDate || '').slice(0, 4), 10);
      if (Number.isFinite(sy)) {
        fyByStartYear.set(sy, {
          id: fy.id,
          fiscalYearCode: fy.fiscalYearCode,
          fiscalYearName: fy.fiscalYearName,
          startYear: sy,
          endYear: sy + 1,
          startDate: String(fy.startDate),
          endDate: String(fy.endDate),
          status: fy.status,
          isCurrent: Boolean(fy.isCurrent),
        });
      }
    }

    for (const p of allPeriods) {
      const sy = getFiscalYearStartYearForMonth(p.salaryMonth);
      if (!fyByStartYear.has(sy)) {
        fyByStartYear.set(sy, {
          id: `fy-${sy}`,
          fiscalYearCode: `FY-${sy}-${String(sy + 1).slice(-2)}`,
          fiscalYearName: `FY ${sy}–${sy + 1}`,
          startYear: sy,
          endYear: sy + 1,
          startDate: `${sy}-07-01`,
          endDate: `${sy + 1}-06-30`,
          status: 'OPEN',
          isCurrent: false,
        });
      }
    }

    const currentSy = getFiscalYearStartYearForMonth(new Date().toISOString().slice(0, 7));
    if (fyByStartYear.size === 0) {
      fyByStartYear.set(currentSy, {
        id: `fy-${currentSy}`,
        fiscalYearCode: `FY-${currentSy}-${String(currentSy + 1).slice(-2)}`,
        fiscalYearName: `FY ${currentSy}–${currentSy + 1}`,
        startYear: currentSy,
        endYear: currentSy + 1,
        startDate: `${currentSy}-07-01`,
        endDate: `${currentSy + 1}-06-30`,
        status: 'OPEN',
        isCurrent: true,
      });
    }

    const fiscalYearOptions = Array.from(fyByStartYear.values()).sort((a, b) => b.startYear - a.startYear);

    const selectedFy =
      (fiscalYearIdParam ? fiscalYearOptions.find((f) => f.id === fiscalYearIdParam) : undefined) ||
      (fiscalStartYearParam && Number.isFinite(fiscalStartYearParam)
        ? fiscalYearOptions.find((f) => f.startYear === fiscalStartYearParam)
        : undefined) ||
      fiscalYearOptions.find((f) => f.isCurrent) ||
      fiscalYearOptions[0];

    const resolvedStartYear =
      fiscalStartYearParam && Number.isFinite(fiscalStartYearParam)
        ? fiscalStartYearParam
        : selectedFy.startYear;
    const resolvedFyId = selectedFy && selectedFy.startYear === resolvedStartYear ? selectedFy.id : null;

    // 3. Load Master Lookups & Employees
    const [companyLocations, companyDepts, companyCategories, empRows] = await Promise.all([
      db
        .select()
        .from(locations)
        .where(targetCompId ? eq(locations.companyId, targetCompId) : sql`TRUE`)
        .orderBy(asc(locations.locationName)),
      db
        .select()
        .from(departments)
        .where(targetCompId ? or(eq(departments.companyId, targetCompId), isNull(departments.companyId)) : sql`TRUE`)
        .orderBy(asc(departments.departmentName)),
      db
        .select()
        .from(employeeCategories)
        .where(targetCompId ? eq(employeeCategories.companyId, targetCompId) : sql`TRUE`)
        .orderBy(asc(employeeCategories.categoryName)),
      db
        .select({
          emp: employees,
          loc: locations,
          dept: departments,
          cat: employeeCategories,
          desig: designations,
          grade: grades,
        })
        .from(employees)
        .leftJoin(locations, eq(employees.locationId, locations.id))
        .leftJoin(departments, eq(employees.departmentId, departments.id))
        .leftJoin(employeeCategories, eq(employees.employeeCategoryId, employeeCategories.id))
        .leftJoin(designations, eq(employees.designationId, designations.id))
        .leftJoin(grades, eq(employees.gradeId, grades.id))
        .where(
          and(
            targetCompId ? eq(employees.companyId, targetCompId) : sql`TRUE`,
            eq(employees.status, 'ACTIVE')
          )
        )
        .orderBy(asc(employees.employeeId)),
    ]);

    // 4. Fetch Finalized Payroll Tax Results & Optional Unposted Current Draft Tax Results
    const periodIds = allPeriods.map((p) => p.id);
    const finalizedResults =
      periodIds.length > 0
        ? await db
            .select({
              payrollPeriodId: payrollEmployeeResults.payrollPeriodId,
              employeeId: payrollEmployeeResults.employeeId,
              taxDeduction: payrollEmployeeResults.taxDeduction,
            })
            .from(payrollEmployeeResults)
            .where(inArray(payrollEmployeeResults.payrollPeriodId, periodIds))
        : [];

    let draftResults: Array<{ payrollPeriodId: string; employeeId: string; taxDeduction: string }> = [];
    if (includeDraft && periodIds.length > 0) {
      const currentBatches = await db
        .select({ id: draftPayrollBatches.id })
        .from(draftPayrollBatches)
        .where(
          and(
            inArray(draftPayrollBatches.payrollPeriodId, periodIds),
            eq(draftPayrollBatches.isCurrent, true),
            ne(draftPayrollBatches.status, 'DRAFT_DISCARDED')
          )
        );
      const batchIds = currentBatches.map((b) => b.id);
      if (batchIds.length > 0) {
        draftResults = await db
          .select({
            payrollPeriodId: draftPayrollEmployeeResults.payrollPeriodId,
            employeeId: draftPayrollEmployeeResults.employeeId,
            taxDeduction: draftPayrollEmployeeResults.taxDeduction,
          })
          .from(draftPayrollEmployeeResults)
          .where(inArray(draftPayrollEmployeeResults.draftBatchId, batchIds));
      }
    }

    // 5. Aggregate Employee Yearly Tax Report (July - June)
    const reportOutput = aggregateYearlyTaxRows({
      employees: empRows.map((r) => ({
        id: r.emp.id,
        employeeCode: r.emp.employeeId,
        fullName: r.emp.fullName,
        station: r.loc?.locationCode || r.loc?.locationName || '—',
        stationId: r.emp.locationId,
        department: r.dept?.departmentName || '—',
        departmentId: r.emp.departmentId,
        group: r.cat?.categoryName || r.grade?.gradeName || 'General',
        groupId: r.emp.employeeCategoryId,
        designation: r.desig?.designationName || '—',
        status: r.emp.status,
      })),
      periods: allPeriods.map((p) => ({
        id: p.id,
        salaryMonth: p.salaryMonth,
        fiscalYearId: p.fiscalYearId,
        status: p.status,
      })),
      finalizedResults,
      draftResults,
      fiscalStartYear: resolvedStartYear,
      fiscalYearId: resolvedFyId,
      includeDraft,
      onlyTaxable,
      stationFilter: stationIdParam,
      departmentFilter: departmentIdParam,
      groupFilter: groupIdParam,
      searchQuery: searchParam,
    });

    const fullCompanyName = company?.companyName || 'Continental Plastic Industries (Pvt) Ltd.';
    const shortCompanyName = fullCompanyName
      .replace(/\s*\(Pvt\)\.?\s*Ltd\.?/gi, '')
      .replace(/\s*Industries/gi, '')
      .trim() || fullCompanyName;

    res.json({
      meta: {
        companyId: targetCompId || null,
        companyName: fullCompanyName,
        shortCompanyName,
        legalName: company?.legalName || fullCompanyName,
        fiscalYearId: resolvedFyId,
        fiscalStartYear: reportOutput.fiscalStartYear,
        fiscalEndYear: reportOutput.fiscalEndYear,
        fiscalLabel: reportOutput.fiscalLabel,
        startDate: `${reportOutput.fiscalStartYear}-07-01`,
        endDate: `${reportOutput.fiscalEndYear}-06-30`,
        includeDraft,
        onlyTaxable,
        finalizedPeriodsUsed: reportOutput.finalizedPeriodsUsed,
        draftPeriodsUsed: reportOutput.draftPeriodsUsed,
        generatedAt: new Date().toISOString(),
      },
      fiscalYears: fiscalYearOptions,
      stations: companyLocations.map((l) => ({
        id: l.id,
        code: l.locationCode,
        name: l.locationName,
      })),
      departments: companyDepts.map((d) => ({
        id: d.id,
        name: d.departmentName,
      })),
      groups: companyCategories.map((c) => ({
        id: c.id,
        name: c.categoryName,
      })),
      monthSlots: FISCAL_MONTH_SLOTS,
      rows: reportOutput.rows,
      grandTotals: reportOutput.grandTotals,
      grandTotalTax: reportOutput.grandTotalTax,
    });
  } catch (err: any) {
    console.error('Error generating yearly tax report:', err);
    res.status(500).json({ error: err.message || 'Failed to generate employee yearly tax report' });
  }
});

// ==========================================
// 13. BANK SALARY SHEETS & BATCHES
// ==========================================
payrollRouter.get('/bank-batches', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;

    const batches = await db
      .select({
        batch: bankSalaryBatches,
        period: payrollPeriods,
      })
      .from(bankSalaryBatches)
      .innerJoin(payrollPeriods, eq(bankSalaryBatches.payrollPeriodId, payrollPeriods.id))
      .where(companyId ? eq(bankSalaryBatches.companyId, companyId) : sql`TRUE`)
      .orderBy(desc(bankSalaryBatches.createdAt));

    res.json(
      batches.map((b) => ({
        ...b.batch,
        periodName: b.period.periodName,
        salaryMonth: b.period.salaryMonth,
      }))
    );
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

payrollRouter.post('/bank-batches/generate', async (req: AuthRequest, res) => {
  try {
    const { payrollPeriodId, bankName, companyAccountNumber, formatType } = req.body;

    const [period] = await db.select().from(payrollPeriods).where(eq(payrollPeriods.id, payrollPeriodId));
    if (!period) return res.status(404).json({ error: 'Period not found' });

    const results = await db
      .select({
        res: payrollEmployeeResults,
        emp: employees,
      })
      .from(payrollEmployeeResults)
      .innerJoin(employees, eq(payrollEmployeeResults.employeeId, employees.id))
      .where(eq(payrollEmployeeResults.payrollPeriodId, payrollPeriodId));

    if (results.length === 0) {
      return res.status(400).json({ error: 'No calculated employee payroll records found for this period.' });
    }

    // Filter employees with a positive bank transfer amount (exclude pure cash recipients with 0 bank payable)
    const bankTransferTargets = results.filter(
      (r) => Number(r.res.bankTransferPayable || 0) > 0
    );

    if (bankTransferTargets.length === 0) {
      return res.status(400).json({ error: 'No employees with payable bank transfer amounts found for this period (all allocated to cash or 0 payable).' });
    }

    const empIds = bankTransferTargets.map((r) => r.emp.id);
    const bankAccountsList = await db
      .select()
      .from(employeeBankAccounts)
      .where(sql`${employeeBankAccounts.employeeId} IN (${sql.join(empIds.map((id) => sql`${id}`), sql`, `)})`);

    const primaryBankByEmp = new Map<string, (typeof bankAccountsList)[number]>();
    for (const acc of bankAccountsList) {
      const existing = primaryBankByEmp.get(acc.employeeId);
      if (!existing || (!existing.isPrimary && acc.isPrimary) || (existing.status !== 'ACTIVE' && acc.status === 'ACTIVE')) {
        primaryBankByEmp.set(acc.employeeId, acc);
      }
    }

    const batchNumber = `BNK-${period.salaryMonth}-${Date.now().toString().slice(-4)}`;
    // Only include remaining bank-transfer amount in the bank salary sheet, NOT the cash portion
    const totalBankNet = bankTransferTargets.reduce((acc, curr) => acc + Number(curr.res.bankTransferPayable), 0);

    const [batch] = await db
      .insert(bankSalaryBatches)
      .values({
        batchNumber,
        companyId: period.companyId,
        payrollPeriodId,
        bankName: bankName || 'Habib Bank Limited (HBL)',
        companyAccountNumber: companyAccountNumber || '01-2345678-01',
        totalEmployees: bankTransferTargets.length,
        totalNetAmount: totalBankNet.toFixed(2),
        formatType: formatType || 'STANDARD_EXCEL',
        status: 'GENERATED',
        generatedAt: new Date(),
        generatedBy: req.user?.id || null,
      })
      .returning();

    // Insert itemized bank items using remaining bankTransferPayable amount
    for (const r of bankTransferTargets) {
      const realBank = primaryBankByEmp.get(r.emp.id);
      await db.insert(bankSalaryItems).values({
        batchId: batch.id,
        employeeId: r.emp.id,
        bankName: realBank?.bankName || bankName || 'Commercial Bank',
        accountTitle: realBank?.accountTitle || r.emp.fullName,
        accountNumber: realBank?.accountNumber || `00${r.emp.employeeId.replace(/\D/g, '') || '123456'}`,
        iban: realBank?.iban || null,
        netSalary: r.res.bankTransferPayable, // remaining bank transfer portion only
        paymentReference: `SAL-BNK-${period.salaryMonth}-${r.emp.employeeId}`,
        status: 'PENDING',
      });

      // Track bank payment status
      await db
        .update(payrollEmployeeResults)
        .set({ bankPaymentStatus: 'BATCHED' })
        .where(eq(payrollEmployeeResults.id, r.res.id));
    }

    res.status(201).json(batch);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

payrollRouter.get('/bank-batches/:id/detail', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const [batch] = await db.select().from(bankSalaryBatches).where(eq(bankSalaryBatches.id, id));
    if (!batch) return res.status(404).json({ error: 'Bank batch not found' });

    const [period] = await db.select().from(payrollPeriods).where(eq(payrollPeriods.id, batch.payrollPeriodId));
    const [company] = await db.select().from(companies).where(eq(companies.id, batch.companyId));

    const rows = await db
      .select({
        item: bankSalaryItems,
        emp: employees,
        dept: departments,
        desig: designations,
      })
      .from(bankSalaryItems)
      .innerJoin(employees, eq(bankSalaryItems.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .where(eq(bankSalaryItems.batchId, id))
      .orderBy(asc(employees.employeeId));

    const items = rows.map((r) => ({
      ...r.item,
      employeeCode: r.emp.employeeId,
      employeeName: r.emp.fullName,
      departmentName: r.dept?.departmentName || '—',
      designationName: r.desig?.designationName || '—',
    }));

    res.json({
      batch: {
        ...batch,
        periodName: period?.periodName,
        salaryMonth: period?.salaryMonth,
        companyName: company?.companyName || 'Corporate Entity',
      },
      items,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

payrollRouter.get('/bank-batches/:id/excel', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const [batch] = await db.select().from(bankSalaryBatches).where(eq(bankSalaryBatches.id, id));
    if (!batch) return res.status(404).json({ error: 'Bank batch not found' });

    const [period] = await db.select().from(payrollPeriods).where(eq(payrollPeriods.id, batch.payrollPeriodId));
    const [company] = await db.select().from(companies).where(eq(companies.id, batch.companyId));

    const rows = await db
      .select({
        item: bankSalaryItems,
        emp: employees,
        dept: departments,
        desig: designations,
      })
      .from(bankSalaryItems)
      .innerJoin(employees, eq(bankSalaryItems.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .where(eq(bankSalaryItems.batchId, id))
      .orderBy(asc(employees.employeeId));

    const items = rows.map((r) => ({
      ...r.item,
      employeeCode: r.emp.employeeId,
      employeeName: r.emp.fullName,
      departmentName: r.dept?.departmentName || '—',
      designationName: r.desig?.designationName || '—',
      bankName: r.item.bankName || batch.bankName,
      accountTitle: r.item.accountTitle || r.emp.fullName,
      accountNumber: r.item.accountNumber || '—',
    }));

    const batchWithPeriod = {
      ...batch,
      periodName: period?.periodName,
      salaryMonth: period?.salaryMonth,
    };

    const { sheetRows } = buildBankTransferWorkbookRows(
      batchWithPeriod,
      items,
      company?.companyName || 'Corporate Bank Salary Disbursement Advice'
    );

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(sheetRows);
    ws['!cols'] = [
      { wch: 7 },  // Sr. #
      { wch: 15 }, // Employee ID
      { wch: 28 }, // Employee Name
      { wch: 22 }, // Department
      { wch: 28 }, // Bank Name
      { wch: 26 }, // Account Title
      { wch: 24 }, // Bank Account Number
      { wch: 28 }, // IBAN
      { wch: 24 }, // Salary Amount to Transfer
      { wch: 26 }, // Payment Reference
      { wch: 14 }, // Status
    ];
    XLSX.utils.book_append_sheet(wb, ws, 'Bank Transfer Advice');

    const rawBuf = await XLSX.writeBuffer(wb);
    const excelBuffer = Buffer.isBuffer(rawBuf) ? rawBuf : Buffer.from(rawBuf);
    const safeBatch = String(batch.batchNumber || 'Bank-Batch').replace(/[^A-Za-z0-9_-]/g, '_');

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${safeBatch}-Bank-Transfer-Advice.xlsx"`);
    res.setHeader('Content-Length', String(excelBuffer.length));
    res.setHeader('Cache-Control', 'no-store');
    res.send(excelBuffer);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

payrollRouter.post('/bank-batches/:id/disburse', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const [batch] = await db.select().from(bankSalaryBatches).where(eq(bankSalaryBatches.id, id));
    if (!batch) return res.status(404).json({ error: 'Batch not found' });

    const [updated] = await db
      .update(bankSalaryBatches)
      .set({
        status: 'PAID',
        disbursedAt: new Date(),
      })
      .where(eq(bankSalaryBatches.id, id))
      .returning();

    await db
      .update(bankSalaryItems)
      .set({ status: 'PAID' })
      .where(eq(bankSalaryItems.batchId, id));

    const items = await db.select().from(bankSalaryItems).where(eq(bankSalaryItems.batchId, id));
    const empIds = items.map((i) => i.employeeId);
    if (empIds.length > 0) {
      await db
        .update(payrollEmployeeResults)
        .set({ bankPaymentStatus: 'PAID' })
        .where(
          and(
            eq(payrollEmployeeResults.payrollPeriodId, batch.payrollPeriodId),
            sql`${payrollEmployeeResults.employeeId} IN (${sql.join(empIds.map((eid) => sql`${eid}`), sql`, `)})`
          )
        );
    }

    // Reconcile employee paymentStatus & period PAID state
    const periodResults = await db
      .select()
      .from(payrollEmployeeResults)
      .where(eq(payrollEmployeeResults.payrollPeriodId, batch.payrollPeriodId));

    for (const r of periodResults) {
      const bankDone = Number(r.bankTransferPayable || 0) <= 0 || r.bankPaymentStatus === 'PAID';
      const cashDone = Number(r.cashSalaryPayable || 0) <= 0 || r.cashPaymentStatus === 'PAID';
      if (bankDone && cashDone && r.paymentStatus !== 'PAID') {
        await db
          .update(payrollEmployeeResults)
          .set({ paymentStatus: 'PAID', totalSalaryPaid: r.netSalary })
          .where(eq(payrollEmployeeResults.id, r.id));
      } else if ((r.bankPaymentStatus === 'PAID' || r.cashPaymentStatus === 'PAID') && r.paymentStatus === 'UNPAID') {
        await db
          .update(payrollEmployeeResults)
          .set({ paymentStatus: 'PARTIAL_PAID' })
          .where(eq(payrollEmployeeResults.id, r.id));
      }
    }

    const updatedResults = await db
      .select()
      .from(payrollEmployeeResults)
      .where(eq(payrollEmployeeResults.payrollPeriodId, batch.payrollPeriodId));
    const payableRows = updatedResults.filter((r) => Number(r.netSalary || 0) > 0);
    if (payableRows.length > 0 && payableRows.every((r) => r.paymentStatus === 'PAID')) {
      const [per] = await db.select().from(payrollPeriods).where(eq(payrollPeriods.id, batch.payrollPeriodId));
      if (per && (per.status === 'FINALIZED' || per.status === 'APPROVED')) {
        await db
          .update(payrollPeriods)
          .set({ status: 'PAID', paidDate: new Date(), updatedAt: new Date() })
          .where(eq(payrollPeriods.id, batch.payrollPeriodId));
      }
    }

    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 13B. CASH SALARY PAYMENT REGISTER & BATCHES
// ==========================================
payrollRouter.get('/cash-batches', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;

    const batches = await db
      .select({
        batch: cashDisbursementBatches,
        period: payrollPeriods,
      })
      .from(cashDisbursementBatches)
      .innerJoin(payrollPeriods, eq(cashDisbursementBatches.payrollPeriodId, payrollPeriods.id))
      .where(companyId ? eq(cashDisbursementBatches.companyId, companyId) : sql`TRUE`)
      .orderBy(desc(cashDisbursementBatches.createdAt));

    res.json(
      batches.map((b) => ({
        ...b.batch,
        periodName: b.period.periodName,
        salaryMonth: b.period.salaryMonth,
      }))
    );
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

payrollRouter.post('/cash-batches/generate', async (req: AuthRequest, res) => {
  try {
    const { payrollPeriodId, cashierName, disbursementLocation, remarks } = req.body;

    const [period] = await db.select().from(payrollPeriods).where(eq(payrollPeriods.id, payrollPeriodId));
    if (!period) return res.status(404).json({ error: 'Period not found' });

    const results = await db
      .select({
        res: payrollEmployeeResults,
        emp: employees,
        dept: departments,
        cnicDoc: employeeIdentityDocuments.documentNumber,
      })
      .from(payrollEmployeeResults)
      .innerJoin(employees, eq(payrollEmployeeResults.employeeId, employees.id))
      .leftJoin(departments, eq(payrollEmployeeResults.departmentId, departments.id))
      .leftJoin(
        employeeIdentityDocuments,
        and(
          eq(employees.id, employeeIdentityDocuments.employeeId),
          eq(employeeIdentityDocuments.documentType, 'CNIC')
        )
      )
      .where(eq(payrollEmployeeResults.payrollPeriodId, payrollPeriodId));

    // Filter employees with positive cash salary allocation payable
    const cashTargets = results.filter((r) => Number(r.res.cashSalaryPayable || 0) > 0);

    if (cashTargets.length === 0) {
      return res.status(400).json({
        error: 'No employees with approved cash salary allocation found for this payroll period.',
      });
    }

    const batchNumber = `CSH-${period.salaryMonth}-${Date.now().toString().slice(-4)}`;
    const totalCash = cashTargets.reduce((acc, curr) => acc + Number(curr.res.cashSalaryPayable), 0);

    const [batch] = await db
      .insert(cashDisbursementBatches)
      .values({
        batchNumber,
        companyId: period.companyId,
        payrollPeriodId,
        cashierName: cashierName || 'Corporate Head Cashier',
        disbursementLocation: disbursementLocation || 'Corporate Cash Office',
        totalEmployees: cashTargets.length,
        totalCashAmount: totalCash.toFixed(2),
        status: 'GENERATED',
        generatedAt: new Date(),
        generatedBy: req.user?.id || null,
        remarks: remarks || 'Official Cash Salary Payment Register',
      })
      .returning();

    for (const r of cashTargets) {
      await db.insert(cashDisbursementItems).values({
        batchId: batch.id,
        employeeId: r.emp.id,
        payrollEmployeeResultId: r.res.id,
        employeeCode: r.emp.employeeId,
        employeeName: r.emp.fullName,
        departmentName: r.dept?.departmentName || '—',
        netSalary: r.res.netSalary,
        cashAllocatedAmount: r.res.cashSalaryPayable,
        bankTransferAmount: r.res.bankTransferPayable,
        paymentReference: `CSH-${period.salaryMonth}-${r.emp.employeeId}`,
        recipientSignatureAcknowledged: false,
        recipientCnic: r.cnicDoc || (r.emp as any).identityNumber || (r.emp as any).cnic || null,
        status: 'PENDING',
      });

      await db
        .update(payrollEmployeeResults)
        .set({ cashPaymentStatus: 'REGISTERED' })
        .where(eq(payrollEmployeeResults.id, r.res.id));
    }

    res.status(201).json(batch);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

payrollRouter.get('/cash-batches/:id/detail', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const [batch] = await db.select().from(cashDisbursementBatches).where(eq(cashDisbursementBatches.id, id));
    if (!batch) return res.status(404).json({ error: 'Cash batch not found' });

    const [period] = await db.select().from(payrollPeriods).where(eq(payrollPeriods.id, batch.payrollPeriodId));
    const items = await db.select().from(cashDisbursementItems).where(eq(cashDisbursementItems.batchId, id));

    res.json({
      batch: {
        ...batch,
        periodName: period?.periodName,
        salaryMonth: period?.salaryMonth,
      },
      items,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

payrollRouter.post('/cash-batches/:id/disburse', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const [batch] = await db.select().from(cashDisbursementBatches).where(eq(cashDisbursementBatches.id, id));
    if (!batch) return res.status(404).json({ error: 'Cash batch not found' });

    const [updated] = await db
      .update(cashDisbursementBatches)
      .set({
        status: 'DISBURSED',
        disbursedAt: new Date(),
      })
      .where(eq(cashDisbursementBatches.id, id))
      .returning();

    await db
      .update(cashDisbursementItems)
      .set({
        status: 'DISBURSED',
        disbursedAt: new Date(),
        disbursedBy: req.user?.id || null,
        recipientSignatureAcknowledged: true,
      })
      .where(eq(cashDisbursementItems.batchId, id));

    const items = await db.select().from(cashDisbursementItems).where(eq(cashDisbursementItems.batchId, id));
    const empIds = items.map((i) => i.employeeId);
    if (empIds.length > 0) {
      await db
        .update(payrollEmployeeResults)
        .set({ cashPaymentStatus: 'PAID' })
        .where(
          and(
            eq(payrollEmployeeResults.payrollPeriodId, batch.payrollPeriodId),
            sql`${payrollEmployeeResults.employeeId} IN (${sql.join(empIds.map((eid) => sql`${eid}`), sql`, `)})`
          )
        );
    }

    // Reconcile employee paymentStatus & period PAID state
    const periodResults = await db
      .select()
      .from(payrollEmployeeResults)
      .where(eq(payrollEmployeeResults.payrollPeriodId, batch.payrollPeriodId));

    for (const r of periodResults) {
      const bankDone = Number(r.bankTransferPayable || 0) <= 0 || r.bankPaymentStatus === 'PAID';
      const cashDone = Number(r.cashSalaryPayable || 0) <= 0 || r.cashPaymentStatus === 'PAID';
      if (bankDone && cashDone && r.paymentStatus !== 'PAID') {
        await db
          .update(payrollEmployeeResults)
          .set({ paymentStatus: 'PAID', totalSalaryPaid: r.netSalary })
          .where(eq(payrollEmployeeResults.id, r.id));
      } else if ((r.bankPaymentStatus === 'PAID' || r.cashPaymentStatus === 'PAID') && r.paymentStatus === 'UNPAID') {
        await db
          .update(payrollEmployeeResults)
          .set({ paymentStatus: 'PARTIAL_PAID' })
          .where(eq(payrollEmployeeResults.id, r.id));
      }
    }

    const updatedResults = await db
      .select()
      .from(payrollEmployeeResults)
      .where(eq(payrollEmployeeResults.payrollPeriodId, batch.payrollPeriodId));
    const payableRows = updatedResults.filter((r) => Number(r.netSalary || 0) > 0);
    if (payableRows.length > 0 && payableRows.every((r) => r.paymentStatus === 'PAID')) {
      const [per] = await db.select().from(payrollPeriods).where(eq(payrollPeriods.id, batch.payrollPeriodId));
      if (per && (per.status === 'FINALIZED' || per.status === 'APPROVED')) {
        await db
          .update(payrollPeriods)
          .set({ status: 'PAID', paidDate: new Date(), updatedAt: new Date() })
          .where(eq(payrollPeriods.id, batch.payrollPeriodId));
      }
    }

    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

payrollRouter.get('/disbursement-summary', async (req: AuthRequest, res) => {
  try {
    const { payrollPeriodId } = req.query;
    if (!payrollPeriodId) return res.status(400).json({ error: 'Missing payrollPeriodId' });

    const results = await db
      .select({
        res: payrollEmployeeResults,
        emp: employees,
        dept: departments,
      })
      .from(payrollEmployeeResults)
      .innerJoin(employees, eq(payrollEmployeeResults.employeeId, employees.id))
      .leftJoin(departments, eq(payrollEmployeeResults.departmentId, departments.id))
      .where(eq(payrollEmployeeResults.payrollPeriodId, payrollPeriodId as string));

    const totalNet = results.reduce((acc, curr) => acc + Number(curr.res.netSalary || 0), 0);
    const totalCashAllocated = results.reduce((acc, curr) => acc + Number(curr.res.cashSalaryPayable || 0), 0);
    const totalBankPayable = results.reduce((acc, curr) => acc + Number(curr.res.bankTransferPayable || 0), 0);

    const splitEmployees = results.filter(
      (r) => Number(r.res.cashSalaryPayable || 0) > 0 && Number(r.res.bankTransferPayable || 0) > 0
    );
    const pureCashEmployees = results.filter(
      (r) => Number(r.res.cashSalaryPayable || 0) > 0 && Number(r.res.bankTransferPayable || 0) <= 0
    );
    const pureBankEmployees = results.filter(
      (r) => Number(r.res.cashSalaryPayable || 0) <= 0
    );

    res.json({
      periodId: payrollPeriodId,
      totalEmployees: results.length,
      totals: {
        totalNetSalary: totalNet.toFixed(2),
        totalCashAllocated: totalCashAllocated.toFixed(2),
        totalBankTransfer: totalBankPayable.toFixed(2),
        isReconciled: Math.abs(totalNet - (totalCashAllocated + totalBankPayable)) < 0.05,
      },
      splitEmployeesCount: splitEmployees.length,
      pureCashEmployeesCount: pureCashEmployees.length,
      pureBankEmployeesCount: pureBankEmployees.length,
      records: results.map((r) => ({
        id: r.emp.id,
        employeeCode: r.emp.employeeId,
        fullName: r.emp.fullName,
        departmentName: r.dept?.departmentName || '—',
        netSalary: r.res.netSalary,
        cashSalaryAllocation: r.res.cashSalaryAllocation,
        cashSalaryPayable: r.res.cashSalaryPayable,
        bankTransferPayable: r.res.bankTransferPayable,
        totalSalaryPaid: r.res.totalSalaryPaid,
        paymentReconciliationStatus: r.res.paymentReconciliationStatus,
        cashPaymentStatus: r.res.cashPaymentStatus,
        bankPaymentStatus: r.res.bankPaymentStatus,
      })),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 14. PAYROLL ADJUSTMENTS
// ==========================================
payrollRouter.get('/adjustments', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;

    const list = await db
      .select({
        adj: payrollAdjustments,
        employee: employees,
        period: payrollPeriods,
        comp: salaryComponents,
      })
      .from(payrollAdjustments)
      .innerJoin(employees, eq(payrollAdjustments.employeeId, employees.id))
      .innerJoin(payrollPeriods, eq(payrollAdjustments.payrollPeriodId, payrollPeriods.id))
      .leftJoin(salaryComponents, eq(payrollAdjustments.componentId, salaryComponents.id))
      .where(
        companyId
          ? or(eq(payrollAdjustments.companyId, companyId), eq(payrollPeriods.companyId, companyId))
          : sql`TRUE`
      )
      .orderBy(desc(payrollAdjustments.createdAt));

    res.json(
      list.map((l) => ({
        ...l.adj,
        employeeCode: l.employee.employeeId,
        employeeName: l.employee.fullName,
        periodName: l.period.periodName,
        componentName: l.comp?.componentName || null,
        componentCode: l.comp?.componentCode || null,
      }))
    );
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

payrollRouter.post('/adjustments', async (req: AuthRequest, res) => {
  try {
    const {
      employeeId,
      companyId,
      payrollPeriodId,
      componentId,
      componentName,
      adjustmentType,
      amount,
      reason,
      supportingDocumentUrl,
    } = req.body;

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount === 0) {
      return res.status(400).json({
        error: 'Adjustment amount must be a non-zero number (positive or negative).',
      });
    }

    if (payrollPeriodId && employeeId) {
      const [targetPeriod] = await db
        .select()
        .from(payrollPeriods)
        .where(eq(payrollPeriods.id, payrollPeriodId));
      const [targetEmp] = await db
        .select({
          id: employees.id,
          fullName: employees.fullName,
          employeeId: employees.employeeId,
          joiningDate: employees.joiningDate,
        })
        .from(employees)
        .where(eq(employees.id, employeeId));

      if (
        targetPeriod &&
        targetEmp?.joiningDate &&
        String(targetEmp.joiningDate).substring(0, 10) > String(targetPeriod.endDate).substring(0, 10)
      ) {
        return res.status(400).json({
          error: `Cannot add adjustment: ${targetEmp.fullName} (${targetEmp.employeeId}) joined on ${targetEmp.joiningDate}, which is after period "${targetPeriod.periodName}" end date (${targetPeriod.endDate}).`,
        });
      }
    }

    let finalComponentId = componentId || null;

    // If componentName is provided and no componentId, find or create component in salaryComponents
    if (!finalComponentId && componentName && companyId) {
      const trimmedName = String(componentName).trim();
      const code = trimmedName.toUpperCase().replace(/[^A-Z0-9]/g, '_').slice(0, 30);
      const companyComps = await db
        .select()
        .from(salaryComponents)
        .where(eq(salaryComponents.companyId, companyId));

      const normalizedInputName = trimmedName.toUpperCase();
      const normalizedInputType = String(adjustmentType || 'EARNING').toUpperCase().trim();
      const isIncomeTaxRequest =
        normalizedInputType === 'DEDUCTION' &&
        isTaxComponentRef({ componentCode: code, componentName: trimmedName });

      const existing =
        companyComps.find(
          (c) =>
            String(c.componentCode || '').toUpperCase().trim() === code ||
            String(c.componentName || '').toUpperCase().trim() === normalizedInputName
        ) ||
        (isIncomeTaxRequest
          ? companyComps.find(
              (c) =>
                String(c.componentType || '').toUpperCase().trim() === 'DEDUCTION' &&
                isTaxComponentRef({ componentCode: c.componentCode, componentName: c.componentName })
            )
          : undefined);

      if (existing) {
        finalComponentId = existing.id;
      } else {
        const [newComp] = await db
          .insert(salaryComponents)
          .values({
            id: randomUUID(),
            companyId,
            componentCode: isIncomeTaxRequest ? 'TAX' : (code || 'ADJ_CUSTOM'),
            componentName: trimmedName,
            componentType: adjustmentType || 'EARNING',
            calculationMethod: 'FIXED',
            defaultAmount: '0.00',
            isTaxable: adjustmentType === 'EARNING',
            isRecurring: false,
            inGrossSalary: adjustmentType === 'EARNING',
            inNetSalary: true,
            isProratable: false,
          })
          .returning();
        finalComponentId = newComp?.id || null;
      }
    }

    const adjustmentNumber = `ADJ-${Date.now().toString().slice(-6)}`;

    const [inserted] = await db
      .insert(payrollAdjustments)
      .values({
        adjustmentNumber,
        employeeId,
        companyId,
        payrollPeriodId,
        componentId: finalComponentId,
        adjustmentType: adjustmentType || 'EARNING',
        amount: numericAmount.toFixed(2),
        reason,
        supportingDocumentUrl,
        status: 'APPROVED',
        requestedBy: req.user?.id || null,
        approvedBy: req.user?.id || null,
      })
      .returning();

    res.status(201).json(inserted);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Bulk Upload Payroll Adjustments (Excel/CSV)
payrollRouter.post('/adjustments/bulk', async (req: AuthRequest, res) => {
  try {
    const { companyId, payrollPeriodId, adjustments } = req.body;

    if (!payrollPeriodId) {
      return res.status(400).json({ error: 'payrollPeriodId is required' });
    }

    if (!Array.isArray(adjustments) || adjustments.length === 0) {
      return res.status(400).json({ error: 'adjustments array is required and must not be empty' });
    }

    // Check period protection status
    const [period] = await db.select().from(payrollPeriods).where(eq(payrollPeriods.id, payrollPeriodId));
    if (!period) {
      return res.status(404).json({ error: 'Payroll period not found' });
    }
    if (period.status === 'FINALIZED' || period.status === 'PAID' || period.status === 'CLOSED') {
      return res.status(400).json({
        error: `Cannot add adjustments: Period '${period.periodName}' is in protected status '${period.status}'.`,
      });
    }

    const isSpecificCompany = companyId && companyId !== 'ALL' && companyId !== 'all';

    // Fetch existing employees (scoped to company if provided, otherwise all employees for multi-entity uploads)
    const companyEmps = await db
      .select({
        id: employees.id,
        employeeCode: employees.employeeId,
        fullName: employees.fullName,
        companyId: employees.companyId,
        joiningDate: employees.joiningDate,
      })
      .from(employees)
      .where(isSpecificCompany ? eq(employees.companyId, companyId) : sql`TRUE`);

    const empByCode = new Map<string, { id: string; companyId: string; joiningDate: string; fullName: string; employeeCode: string }>();
    const empById = new Map<string, { id: string; companyId: string; joiningDate: string; fullName: string; employeeCode: string }>();
    for (const emp of companyEmps) {
      const obj = {
        id: emp.id,
        companyId: emp.companyId || (isSpecificCompany ? companyId : period.companyId),
        joiningDate: String(emp.joiningDate || '').substring(0, 10),
        fullName: emp.fullName,
        employeeCode: emp.employeeCode,
      };
      empById.set(emp.id, obj);
      if (emp.employeeCode) empByCode.set(emp.employeeCode.trim().toLowerCase(), obj);
    }

    // Cache salary components
    const existingComponents = await db
      .select()
      .from(salaryComponents)
      .where(isSpecificCompany ? eq(salaryComponents.companyId, companyId) : sql`TRUE`);

    const compByNameOrCode = new Map<string, string>();
    for (const c of existingComponents) {
      compByNameOrCode.set(`${c.companyId || ''}_${c.componentName.trim().toLowerCase()}`, c.id);
      compByNameOrCode.set(`${c.companyId || ''}_${c.componentCode.trim().toUpperCase()}`, c.id);
      compByNameOrCode.set(c.componentName.trim().toLowerCase(), c.id);
      compByNameOrCode.set(c.componentCode.trim().toUpperCase(), c.id);
    }

    const insertedList: any[] = [];
    const errors: string[] = [];

    for (let i = 0; i < adjustments.length; i++) {
      const item = adjustments[i];
      let empMatched:
        | { id: string; companyId: string; joiningDate: string; fullName: string; employeeCode: string }
        | undefined = undefined;

      if (item.employeeId && empById.has(item.employeeId)) {
        empMatched = empById.get(item.employeeId);
      } else if (item.employeeCode) {
        empMatched = empByCode.get(String(item.employeeCode).trim().toLowerCase());
      }

      if (!empMatched) {
        errors.push(`Row ${i + 1}: Employee '${item.employeeCode || item.employeeId}' not found in Employee Master.`);
        continue;
      }

      if (empMatched.joiningDate && empMatched.joiningDate > String(period.endDate).substring(0, 10)) {
        errors.push(
          `Row ${i + 1}: Employee ${empMatched.fullName} (${empMatched.employeeCode}) joined on ${empMatched.joiningDate}, after period end date ${period.endDate}.`
        );
        continue;
      }

      const empId = empMatched.id;
      const targetEmpCompanyId = empMatched.companyId || period.companyId;

      const rawAmount = Number(item.amount);
      if (!Number.isFinite(rawAmount) || rawAmount === 0) {
        errors.push(`Row ${i + 1}: Invalid adjustment amount '${item.amount}'. Must be a non-zero number.`);
        continue;
      }

      const adjType = (item.adjustmentType || 'EARNING').toUpperCase() === 'DEDUCTION' ? 'DEDUCTION' : 'EARNING';

      let finalComponentId = item.componentId || null;
      const compName = item.componentName ? String(item.componentName).trim() : '';

      if (!finalComponentId && compName) {
        const scopedKey = `${targetEmpCompanyId}_${compName.toLowerCase()}`;
        const lookup = compByNameOrCode.get(scopedKey) || compByNameOrCode.get(compName.toLowerCase());
        if (lookup) {
          finalComponentId = lookup;
        } else {
          // Auto-create component in salaryComponents
          const code = compName.toUpperCase().replace(/[^A-Z0-9]/g, '_').slice(0, 30);
          const [newComp] = await db
            .insert(salaryComponents)
            .values({
              id: randomUUID(),
              companyId: targetEmpCompanyId,
              componentCode: code || 'ADJ_BULK',
              componentName: compName,
              componentType: adjType,
              calculationMethod: 'FIXED',
              defaultAmount: '0.00',
              isTaxable: adjType === 'EARNING',
              isRecurring: false,
              inGrossSalary: adjType === 'EARNING',
              inNetSalary: true,
              isProratable: false,
            })
            .returning();

          if (newComp) {
            finalComponentId = newComp.id;
            compByNameOrCode.set(scopedKey, newComp.id);
            compByNameOrCode.set(compName.toLowerCase(), newComp.id);
          }
        }
      }

      const adjNumber = `ADJ-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

      const [ins] = await db
        .insert(payrollAdjustments)
        .values({
          adjustmentNumber: adjNumber,
          employeeId: empId,
          companyId: targetEmpCompanyId,
          payrollPeriodId,
          componentId: finalComponentId,
          adjustmentType: adjType,
          amount: rawAmount.toFixed(2),
          reason: item.reason?.trim() || 'Bulk uploaded adjustment',
          supportingDocumentUrl: item.supportingDocumentUrl || null,
          status: 'APPROVED',
          requestedBy: req.user?.id || null,
          approvedBy: req.user?.id || null,
        })
        .returning();

      if (ins) insertedList.push(ins);
    }

    await logAudit({
      userId: req.user?.id,
      action: 'BULK_IMPORT',
      module: 'payroll',
      tableName: 'payroll_adjustments',
      recordId: payrollPeriodId,
      newState: {
        totalAdjustmentsImported: insertedList.length,
        payrollPeriodId,
        companyId,
      },
    });

    res.status(201).json({
      success: true,
      importedCount: insertedList.length,
      failedCount: errors.length,
      errors: errors.length > 0 ? errors : undefined,
      records: insertedList,
    });
  } catch (err: any) {
    console.error('Error in bulk adjustments upload:', err);
    res.status(400).json({ error: err.message });
  }
});

payrollRouter.delete('/adjustments/:id', async (req: AuthRequest, res) => {
  try {
    const adjustmentId = sanitizeUuid(req.params.id);
    if (!adjustmentId) {
      return res.status(400).json({ error: 'Invalid adjustment ID' });
    }

    const [existing] = await db
      .select({
        adj: payrollAdjustments,
        period: payrollPeriods,
      })
      .from(payrollAdjustments)
      .leftJoin(payrollPeriods, eq(payrollAdjustments.payrollPeriodId, payrollPeriods.id))
      .where(eq(payrollAdjustments.id, adjustmentId))
      .limit(1);

    if (!existing) {
      return res.status(404).json({ error: 'Payroll adjustment not found' });
    }

    const periodStatus = String(existing.period?.status || '').toUpperCase();
    if (
      existing.period?.isLocked ||
      periodStatus === 'FINALIZED' ||
      periodStatus === 'PAID' ||
      periodStatus === 'CLOSED'
    ) {
      return res.status(400).json({
        error: `Cannot remove adjustment: Payroll period "${existing.period?.periodName || ''}" is locked or ${periodStatus}.`,
      });
    }

    await db.delete(payrollAdjustments).where(eq(payrollAdjustments.id, adjustmentId));

    if (existing.adj.payrollPeriodId) {
      await db
        .update(draftPayrollBatches)
        .set({
          isStale: true,
          staleReason: 'Manual payroll adjustment was removed — please recalculate the draft batch.',
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(draftPayrollBatches.payrollPeriodId, existing.adj.payrollPeriodId),
            eq(draftPayrollBatches.isCurrent, true),
            ne(draftPayrollBatches.status, 'POSTED'),
            ne(draftPayrollBatches.status, 'DRAFT_DISCARDED')
          )
        );
    }

    await logAudit({
      userId: req.user?.id,
      action: 'DELETE',
      module: 'payroll',
      tableName: 'payroll_adjustments',
      recordId: adjustmentId,
      previousState: existing.adj,
    });

    res.json({
      success: true,
      deletedId: adjustmentId,
      payrollPeriodId: existing.adj.payrollPeriodId,
    });
  } catch (err: any) {
    console.error('Error deleting payroll adjustment:', err);
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 15. PAYROLL SETTINGS
// ==========================================
payrollRouter.get('/settings', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    if (!companyId) return res.status(400).json({ error: 'companyId is required' });

    let [settings] = await db.select().from(payrollSettings).where(eq(payrollSettings.companyId, companyId));

    if (!settings) {
      // Create defaults if not found
      [settings] = await db
        .insert(payrollSettings)
        .values({
          companyId,
          lwpDeductionFormula: 'CALENDAR_DAYS',
          missingAttendancePolicy: 'ASSUME_PRESENT_WITH_WARNING',
          overtimeNormalMultiplier: (1.5).toString(),
          overtimeRestDayMultiplier: (2.0).toString(),
          overtimeHolidayMultiplier: (2.5).toString(),
          overtimeBaseComponent: 'GROSS_SALARY',
          lateDeductionGraceCount: 3,
          lateDeductionFractionOfDay: (0.5).toString(),
          currencySymbol: 'Rs.',
          currencyCode: 'PKR',
          enableEobi: true,
          enablePessi: true,
          enableIncomeTax: true,
          exemptCashSalaryFromIncomeTax: true,
        })
        .returning();
    }

    res.json(settings);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

payrollRouter.put('/settings', async (req: AuthRequest, res) => {
  try {
    const {
      companyId,
      lwpDeductionFormula,
      missingAttendancePolicy,
      overtimeNormalMultiplier,
      overtimeRestDayMultiplier,
      overtimeHolidayMultiplier,
      overtimeBaseComponent,
      lateDeductionGraceCount,
      lateDeductionFractionOfDay,
      currencySymbol,
      currencyCode,
      enableEobi,
      enablePessi,
      enableIncomeTax,
      exemptCashSalaryFromIncomeTax,
    } = req.body;

    if (!companyId) {
      return res.status(400).json({ error: 'companyId is required' });
    }

    const [existing] = await db
      .select()
      .from(payrollSettings)
      .where(eq(payrollSettings.companyId, companyId))
      .limit(1);

    let updated;
    if (existing) {
      [updated] = await db
        .update(payrollSettings)
        .set({
          lwpDeductionFormula: lwpDeductionFormula || 'CALENDAR_DAYS',
          missingAttendancePolicy: missingAttendancePolicy || 'ASSUME_PRESENT_WITH_WARNING',
          overtimeNormalMultiplier: (overtimeNormalMultiplier || 1.5).toString(),
          overtimeRestDayMultiplier: (overtimeRestDayMultiplier || 2.0).toString(),
          overtimeHolidayMultiplier: (overtimeHolidayMultiplier || 2.5).toString(),
          overtimeBaseComponent: overtimeBaseComponent || 'GROSS_SALARY',
          lateDeductionGraceCount: Number(lateDeductionGraceCount) || 3,
          lateDeductionFractionOfDay: (lateDeductionFractionOfDay || 0.5).toString(),
          currencySymbol: currencySymbol || 'Rs.',
          currencyCode: currencyCode || 'PKR',
          enableEobi: enableEobi !== false,
          enablePessi: enablePessi !== false,
          enableIncomeTax: enableIncomeTax !== false,
          exemptCashSalaryFromIncomeTax: exemptCashSalaryFromIncomeTax !== false,
          updatedAt: new Date(),
        })
        .where(eq(payrollSettings.id, existing.id))
        .returning();
    } else {
      [updated] = await db
        .insert(payrollSettings)
        .values({
          companyId,
          lwpDeductionFormula: lwpDeductionFormula || 'CALENDAR_DAYS',
          missingAttendancePolicy: missingAttendancePolicy || 'ASSUME_PRESENT_WITH_WARNING',
          overtimeNormalMultiplier: (overtimeNormalMultiplier || 1.5).toString(),
          overtimeRestDayMultiplier: (overtimeRestDayMultiplier || 2.0).toString(),
          overtimeHolidayMultiplier: (overtimeHolidayMultiplier || 2.5).toString(),
          overtimeBaseComponent: overtimeBaseComponent || 'GROSS_SALARY',
          lateDeductionGraceCount: Number(lateDeductionGraceCount) || 3,
          lateDeductionFractionOfDay: (lateDeductionFractionOfDay || 0.5).toString(),
          currencySymbol: currencySymbol || 'Rs.',
          currencyCode: currencyCode || 'PKR',
          enableEobi: enableEobi !== false,
          enablePessi: enablePessi !== false,
          enableIncomeTax: enableIncomeTax !== false,
          exemptCashSalaryFromIncomeTax: exemptCashSalaryFromIncomeTax !== false,
          updatedAt: new Date(),
        })
        .returning();
    }

    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// ==========================================
// 16. OVERTIME PAYMENT (CONSUMED FROM ATTENDANCE)
// ==========================================
payrollRouter.get('/overtime-records', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;

    const list = await db
      .select({
        ot: attendanceOvertimeRecords,
        emp: employees,
        dept: departments,
        desig: designations,
      })
      .from(attendanceOvertimeRecords)
      .innerJoin(employees, eq(attendanceOvertimeRecords.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .where(companyId ? eq(attendanceOvertimeRecords.companyId, companyId) : sql`TRUE`)
      .orderBy(desc(attendanceOvertimeRecords.overtimeDate));

    // Also calculate monetary value based on compensation
    const records = await Promise.all(
      list.map(async (row) => {
        const [comp] = await db
          .select()
          .from(employeeCompensation)
          .where(
            and(
              eq(employeeCompensation.employeeId, row.ot.employeeId),
              eq(employeeCompensation.isCurrent, true)
            )
          )
          .limit(1);

        const gross = Number(comp?.grossSalary || 0);
        const hourly = gross > 0 ? gross / (30 * 8) : Number(row.ot.hourlyRate || 0);
        const multiplier = Number(row.ot.rateMultiplier || 1.5);
        const hours = Number(row.ot.approvedHours || row.ot.eligibleHours || 0);
        const monetaryAmount = Math.round(hours * hourly * multiplier * 100) / 100;

        return {
          id: row.ot.id,
          employeeId: row.ot.employeeId,
          employeeCode: row.emp.employeeId,
          employeeName: row.emp.fullName,
          departmentName: row.dept?.departmentName || '—',
          designationTitle: row.desig?.designationName || '—',
          overtimeDate: row.ot.overtimeDate,
          overtimeType: row.ot.overtimeType,
          eligibleHours: row.ot.eligibleHours,
          approvedHours: row.ot.approvedHours,
          rateMultiplier: row.ot.rateMultiplier,
          hourlyRate: hourly.toFixed(2),
          calculatedAmount: monetaryAmount.toFixed(2),
          status: row.ot.status,
          approvalRemarks: row.ot.approvalRemarks,
        };
      })
    );

    res.json(records);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

payrollRouter.post('/overtime-records/:id/approve', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { approvedHours, remarks } = req.body;

    const [updated] = await db
      .update(attendanceOvertimeRecords)
      .set({
        approvedHours: (approvedHours || 0).toString(),
        status: 'APPROVED',
        approvedBy: req.user?.id || null,
        approvalRemarks: remarks || 'Approved for payroll',
        updatedAt: new Date(),
      })
      .where(eq(attendanceOvertimeRecords.id, id))
      .returning();

    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// ==========================================
// 17. ATTENDANCE-BASED DEDUCTIONS (CONSUMED FROM ATTENDANCE)
// ==========================================
payrollRouter.get('/attendance-deductions', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;

    const list = await db
      .select({
        att: dailyAttendance,
        emp: employees,
        dept: departments,
      })
      .from(dailyAttendance)
      .innerJoin(employees, eq(dailyAttendance.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(
        and(
          companyId ? eq(dailyAttendance.companyId, companyId) : sql`TRUE`,
          or(
            eq(dailyAttendance.isLate, true),
            sql`${dailyAttendance.earlyDepartureMinutes} > 0`,
            eq(dailyAttendance.attendanceStatus, 'ABSENT'),
            and(
              eq(dailyAttendance.attendanceStatus, 'HALF_DAY'),
              eq(dailyAttendance.isLeave, false)
            )
          )
        )
      )
      .orderBy(desc(dailyAttendance.attendanceDate))
      .limit(100);

    const deductions = await Promise.all(
      list.map(async (row) => {
        const [comp] = await db
          .select()
          .from(employeeCompensation)
          .where(
            and(
              eq(employeeCompensation.employeeId, row.att.employeeId),
              eq(employeeCompensation.isCurrent, true)
            )
          )
          .limit(1);

        const gross = Number(comp?.grossSalary || 0);
        const perDayRate = gross > 0 ? gross / 30 : 0;
        let estimatedDeduction = 0;
        let deductionType = 'Late Arrival';

        if (row.att.attendanceStatus === 'ABSENT') {
          deductionType = 'Full Day Absence';
          estimatedDeduction = perDayRate;
        } else if (row.att.attendanceStatus === 'HALF_DAY' && !row.att.isLeave) {
          deductionType = 'Half-Day Unpaid Absence (0.5d)';
          estimatedDeduction = perDayRate * 0.5;
        } else if (row.att.isLate) {
          deductionType = `Late Arrival (${row.att.lateMinutes || 0}m)`;
          estimatedDeduction = (perDayRate / 8) * (Number(row.att.lateMinutes || 0) / 60);
        } else if (Number(row.att.earlyDepartureMinutes || 0) > 0) {
          deductionType = `Early Leaving (${row.att.earlyDepartureMinutes || 0}m)`;
          estimatedDeduction = (perDayRate / 8) * (Number(row.att.earlyDepartureMinutes || 0) / 60);
        }

        return {
          id: row.att.id,
          employeeId: row.att.employeeId,
          employeeCode: row.emp.employeeId,
          employeeName: row.emp.fullName,
          departmentName: row.dept?.departmentName || '—',
          attendanceDate: row.att.attendanceDate,
          status: row.att.attendanceStatus,
          lateMinutes: row.att.lateMinutes || 0,
          earlyMinutes: row.att.earlyDepartureMinutes || 0,
          deductionType,
          perDayRate: perDayRate.toFixed(2),
          estimatedDeduction: estimatedDeduction.toFixed(2),
        };
      })
    );

    res.json(deductions);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 18. LEAVE WITHOUT PAY (LWP) (CONSUMED FROM LEAVE MANAGEMENT)
// ==========================================
payrollRouter.get('/lwp-records', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;

    const list = await db
      .select({
        app: leaveApplications,
        lt: leaveTypes,
        emp: employees,
        dept: departments,
      })
      .from(leaveApplications)
      .innerJoin(leaveTypes, eq(leaveApplications.leaveTypeId, leaveTypes.id))
      .innerJoin(employees, eq(leaveApplications.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(
        and(
          companyId ? eq(employees.companyId, companyId) : sql`TRUE`,
          or(
            eq(leaveTypes.paidOrUnpaid, 'UNPAID'),
            ilike(leaveTypes.leaveCode, '%LWP%'),
            ilike(leaveTypes.leaveName, '%Without Pay%')
          ),
          eq(leaveApplications.status, 'APPROVED')
        )
      )
      .orderBy(desc(leaveApplications.fromDate));

    const records = await Promise.all(
      list.map(async (row) => {
        const [comp] = await db
          .select()
          .from(employeeCompensation)
          .where(
            and(
              eq(employeeCompensation.employeeId, row.app.employeeId),
              eq(employeeCompensation.isCurrent, true)
            )
          )
          .limit(1);

        const gross = Number(comp?.grossSalary || 0);
        const days = Number(row.app.totalCalendarDays || 1);
        // Configurable methods: Calendar Days (30), Working Days (22/26)
        const deductionFixed30 = (gross / 30) * days;
        const deductionWorking26 = (gross / 26) * days;

        return {
          id: row.app.id,
          employeeId: row.app.employeeId,
          employeeCode: row.emp.employeeId,
          employeeName: row.emp.fullName,
          departmentName: row.dept?.departmentName || '—',
          applicationNumber: row.app.applicationNumber,
          leaveTypeName: row.lt.leaveName,
          startDate: row.app.fromDate,
          endDate: row.app.toDate,
          totalDays: days,
          grossSalary: gross.toFixed(2),
          deductionFixed30: deductionFixed30.toFixed(2),
          deductionWorking26: deductionWorking26.toFixed(2),
          reason: row.app.reason,
          status: row.app.status,
        };
      })
    );

    res.json(records);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 19. PAYROLL REPORTS DATA
// ==========================================
payrollRouter.get('/reports/register', async (req: AuthRequest, res) => {
  try {
    const periodId = req.query.periodId as string;
    if (!periodId) return res.status(400).json({ error: 'periodId is required' });

    const [period] = await db.select().from(payrollPeriods).where(eq(payrollPeriods.id, periodId));
    if (!period) return res.status(404).json({ error: 'Period not found' });

    const results = await db
      .select({
        res: payrollEmployeeResults,
        emp: employees,
        dept: departments,
        desig: designations,
      })
      .from(payrollEmployeeResults)
      .innerJoin(employees, eq(payrollEmployeeResults.employeeId, employees.id))
      .leftJoin(departments, eq(payrollEmployeeResults.departmentId, departments.id))
      .leftJoin(designations, eq(payrollEmployeeResults.designationId, designations.id))
      .where(eq(payrollEmployeeResults.payrollPeriodId, periodId))
      .orderBy(employees.employeeId);

    res.json({
      period,
      employees: results.map((r) => ({
        ...r.res,
        employeeCode: r.emp.employeeId,
        employeeName: r.emp.fullName,
        departmentName: r.dept?.departmentName || '—',
        designationTitle: r.desig?.designationName || '—',
      })),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 21. FUEL ALLOWANCE MANAGEMENT API ENDPOINTS
// ==========================================

// 21.1 Dashboard Metrics & Summary
payrollRouter.get('/fuel/dashboard', async (req: AuthRequest, res) => {
  try {
    const companyId = sanitizeUuid(req.query.companyId);

    // Total active allocations
    const activeAllocations = await db
      .select({
        alloc: fuelAllocations,
        emp: employees,
      })
      .from(fuelAllocations)
      .innerJoin(employees, eq(fuelAllocations.employeeId, employees.id))
      .where(
        and(
          companyId ? eq(fuelAllocations.companyId, companyId) : sql`TRUE`,
          eq(fuelAllocations.status, 'ACTIVE')
        )
      );

    const totalEmployeesAllocated = activeAllocations.length;
    const totalLitresAllocated = activeAllocations.reduce((acc, a) => acc + Number(a.alloc.allocatedLitres), 0);

    // Latest rate
    const latestRates = await db
      .select()
      .from(fuelRates)
      .where(companyId ? eq(fuelRates.companyId, companyId) : sql`TRUE`)
      .orderBy(desc(fuelRates.salaryMonth), desc(fuelRates.effectiveDate))
      .limit(5);

    // Recent calculations
    const recentCalculations = await db
      .select({
        calc: fuelCalculations,
        emp: employees,
        period: payrollPeriods,
      })
      .from(fuelCalculations)
      .innerJoin(employees, eq(fuelCalculations.employeeId, employees.id))
      .innerJoin(payrollPeriods, eq(fuelCalculations.payrollPeriodId, payrollPeriods.id))
      .where(companyId ? eq(fuelCalculations.companyId, companyId) : sql`TRUE`)
      .orderBy(desc(fuelCalculations.createdAt))
      .limit(10);

    const totalFuelPayableYTD = recentCalculations.reduce(
      (acc, c) => acc + Number(c.calc.finalPayableAllowance),
      0
    );

    const flaggedCount = recentCalculations.filter((c) => c.calc.calculationStatus === 'FLAGGED_FOR_REVIEW').length;

    res.json({
      metrics: {
        totalEmployeesAllocated,
        totalLitresAllocated,
        currentFuelRate: latestRates.length > 0 ? Number(latestRates[0].ratePerLitre) : 350,
        currentRateMonth: latestRates.length > 0 ? latestRates[0].salaryMonth : '2026-07',
        totalFuelPayableYTD,
        flaggedExceptionsCount: flaggedCount,
      },
      latestRates,
      recentCalculations: recentCalculations.map((rc) => ({
        ...rc.calc,
        employeeCode: rc.emp.employeeId,
        employeeName: rc.emp.fullName,
        periodName: rc.period.periodName,
      })),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 21.2 Fuel Settings
payrollRouter.get('/fuel/settings', async (req: AuthRequest, res) => {
  try {
    let companyId = sanitizeUuid(req.query.companyId);
    if (!companyId) {
      const [firstC] = await db.select({ id: companies.id }).from(companies).limit(1);
      companyId = firstC?.id || null;
    }
    if (!companyId) return res.status(400).json({ error: 'Company ID required' });

    let [settings] = await db
      .select()
      .from(fuelAllowanceSettings)
      .where(eq(fuelAllowanceSettings.companyId, companyId));

    if (!settings) {
      // Auto-initialize standard settings if not present
      [settings] = await db
        .insert(fuelAllowanceSettings)
        .values({
          id: randomUUID(),
          companyId,
          defaultFuelType: 'PETROL',
          roundingRule: 'NEAREST_WHOLE_RUPEE',
          prorationBasis: 'CALENDAR_DAYS',
          includeApprovedLeaveInPayableDays: true,
          includeWeeklyOffsInPayableDays: true,
          includeHolidaysInPayableDays: true,
          autoIncludeInPayroll: true,
          remarks: 'Corporate Regulated Fuel Allowance Policy',
        })
        .returning();
    }

    res.json(settings);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

payrollRouter.put('/fuel/settings', async (req: AuthRequest, res) => {
  try {
    const {
      companyId,
      defaultFuelType,
      roundingRule,
      prorationBasis,
      includeApprovedLeaveInPayableDays,
      includeWeeklyOffsInPayableDays,
      includeHolidaysInPayableDays,
      autoIncludeInPayroll,
      requireApprovalForRate,
      requireApprovalForAllocation,
      remarks,
    } = req.body;

    if (!companyId) return res.status(400).json({ error: 'Company ID required' });

    const existing = await db
      .select()
      .from(fuelAllowanceSettings)
      .where(eq(fuelAllowanceSettings.companyId, companyId));

    let updated;
    if (existing.length > 0) {
      [updated] = await db
        .update(fuelAllowanceSettings)
        .set({
          defaultFuelType: defaultFuelType || 'PETROL',
          roundingRule: roundingRule || 'NEAREST_WHOLE_RUPEE',
          prorationBasis: prorationBasis || 'CALENDAR_DAYS',
          includeApprovedLeaveInPayableDays: Boolean(includeApprovedLeaveInPayableDays),
          includeWeeklyOffsInPayableDays: Boolean(includeWeeklyOffsInPayableDays),
          includeHolidaysInPayableDays: Boolean(includeHolidaysInPayableDays),
          autoIncludeInPayroll: Boolean(autoIncludeInPayroll),
          requireApprovalForRate: Boolean(requireApprovalForRate),
          requireApprovalForAllocation: Boolean(requireApprovalForAllocation),
          remarks,
          updatedAt: new Date(),
        })
        .where(eq(fuelAllowanceSettings.companyId, companyId))
        .returning();
    } else {
      [updated] = await db
        .insert(fuelAllowanceSettings)
        .values({
          id: randomUUID(),
          companyId,
          defaultFuelType: defaultFuelType || 'PETROL',
          roundingRule: roundingRule || 'NEAREST_WHOLE_RUPEE',
          prorationBasis: prorationBasis || 'CALENDAR_DAYS',
          includeApprovedLeaveInPayableDays: Boolean(includeApprovedLeaveInPayableDays),
          includeWeeklyOffsInPayableDays: Boolean(includeWeeklyOffsInPayableDays),
          includeHolidaysInPayableDays: Boolean(includeHolidaysInPayableDays),
          autoIncludeInPayroll: Boolean(autoIncludeInPayroll),
          requireApprovalForRate: Boolean(requireApprovalForRate),
          requireApprovalForAllocation: Boolean(requireApprovalForAllocation),
          remarks,
        })
        .returning();
    }

    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 21.3 Employee Fuel Allocations CRUD
payrollRouter.get('/fuel/allocations', async (req: AuthRequest, res) => {
  try {
    const companyId = sanitizeUuid(req.query.companyId);
    const employeeId = sanitizeUuid(req.query.employeeId);

    const list = await db
      .select({
        alloc: fuelAllocations,
        emp: employees,
        dept: departments,
        desig: designations,
      })
      .from(fuelAllocations)
      .innerJoin(employees, eq(fuelAllocations.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .where(
        and(
          companyId ? eq(fuelAllocations.companyId, companyId) : sql`TRUE`,
          employeeId ? eq(fuelAllocations.employeeId, employeeId) : sql`TRUE`
        )
      )
      .orderBy(desc(fuelAllocations.effectiveFrom), employees.employeeId);

    res.json(
      list.map((l) => ({
        ...l.alloc,
        employeeCode: l.emp.employeeId,
        employeeName: l.emp.fullName,
        departmentName: l.dept?.departmentName || '—',
        designationTitle: l.desig?.designationName || '—',
      }))
    );
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

payrollRouter.post('/fuel/allocations', async (req: AuthRequest, res) => {
  try {
    const {
      companyId,
      employeeId,
      fuelType,
      allocatedLitres,
      effectiveFrom,
      effectiveTo,
      status,
      remarks,
    } = req.body;

    const sanitizedCompanyId = sanitizeUuid(companyId);
    const sanitizedEmployeeId = sanitizeUuid(employeeId);
    const rawCreatorId = req.body.createdBy || req.body.created_by || req.dbUser?.id || req.user?.id || (req.user as any)?.uid;
    const sanitizedCreatedBy = sanitizeUuid(rawCreatorId);

    if (!sanitizedEmployeeId) {
      return res.status(400).json({ error: 'Valid Employee is required for fuel allocation.' });
    }

    const parsedLitres = Number(allocatedLitres);
    if (allocatedLitres === undefined || allocatedLitres === null || isNaN(parsedLitres) || parsedLitres <= 0) {
      return res.status(400).json({ error: 'Allocated litres must be a valid positive number.' });
    }

    const normalizedEffectiveFrom = sanitizeFuelDateToISO(effectiveFrom);
    if (!normalizedEffectiveFrom || !/^\d{4}-\d{2}-\d{2}$/.test(normalizedEffectiveFrom)) {
      return res.status(400).json({ error: 'Valid Effective From date is required (YYYY-MM-DD or DD - MM - YYYY).' });
    }

    const normalizedEffectiveTo = effectiveTo ? sanitizeFuelDateToISO(effectiveTo) : null;

    // Verify employee exists in database
    const [emp] = await db
      .select({ id: employees.id, companyId: employees.companyId, fullName: employees.fullName })
      .from(employees)
      .where(eq(employees.id, sanitizedEmployeeId))
      .limit(1);

    if (!emp) {
      return res.status(400).json({
        error: `Selected employee record was not found in the database. Please refresh the employee directory.`,
      });
    }

    const effectiveTargetCompanyId = sanitizedCompanyId || emp.companyId;

    // Close any previous active allocation with effectiveTo = effectiveFrom
    await db
      .update(fuelAllocations)
      .set({
        isCurrent: false,
        effectiveTo: normalizedEffectiveFrom,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(fuelAllocations.employeeId, sanitizedEmployeeId),
          eq(fuelAllocations.isCurrent, true)
        )
      );

    const cleanRemarks = remarks !== undefined && remarks !== null && String(remarks).trim() !== '' ? String(remarks).trim() : null;

    const [inserted] = await db
      .insert(fuelAllocations)
      .values({
        id: randomUUID(),
        companyId: effectiveTargetCompanyId,
        employeeId: sanitizedEmployeeId,
        fuelType: fuelType ? String(fuelType).toUpperCase().trim() : 'PETROL',
        allocatedLitres: parsedLitres.toFixed(2),
        effectiveFrom: normalizedEffectiveFrom,
        effectiveTo: normalizedEffectiveTo,
        isCurrent: true,
        status: status || 'ACTIVE',
        remarks: cleanRemarks,
        createdBy: sanitizedCreatedBy,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();

    await logAudit({
      userId: sanitizedCreatedBy || req.user?.id,
      action: 'CREATE',
      module: 'payroll',
      tableName: 'fuel_allocations',
      recordId: inserted.id,
      newState: inserted,
    });

    res.status(201).json(inserted);
  } catch (err: any) {
    let errorMsg = err.cause?.message || err.message;
    if (err.cause?.code === '23503') {
      if (err.cause?.constraint?.includes('employee')) {
        errorMsg = 'Foreign key error: Selected employee does not exist in the database.';
      } else if (err.cause?.constraint?.includes('company')) {
        errorMsg = 'Foreign key error: Selected company does not exist in the database.';
      } else {
        errorMsg = 'Foreign key error: A referenced record was not found in the database.';
      }
    } else if (err.cause?.code === '23502') {
      errorMsg = `Missing required field: ${err.cause?.column || 'a required column cannot be null'}.`;
    } else if (err.cause?.detail && !err.cause?.detail.startsWith('Failing row contains')) {
      errorMsg = err.cause.detail;
    }
    res.status(400).json({ error: errorMsg });
  }
});

payrollRouter.put('/fuel/allocations/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const {
      fuelType,
      allocatedLitres,
      effectiveFrom,
      effectiveTo,
      status,
      remarks,
    } = req.body;

    const [existing] = await db.select().from(fuelAllocations).where(eq(fuelAllocations.id, id));
    if (!existing) return res.status(404).json({ error: 'Allocation not found' });

    const updatedValues: any = { updatedAt: new Date() };
    if (fuelType !== undefined) updatedValues.fuelType = String(fuelType).toUpperCase().trim();
    if (allocatedLitres !== undefined) updatedValues.allocatedLitres = Number(allocatedLitres).toFixed(2);
    if (effectiveFrom !== undefined) {
      const fromIso = sanitizeFuelDateToISO(effectiveFrom);
      if (fromIso) updatedValues.effectiveFrom = fromIso;
    }
    if (effectiveTo !== undefined) {
      updatedValues.effectiveTo = effectiveTo ? sanitizeFuelDateToISO(effectiveTo) : null;
    }
    if (status !== undefined) updatedValues.status = status;
    if (remarks !== undefined) updatedValues.remarks = remarks && String(remarks).trim() !== '' ? String(remarks).trim() : null;

    const [updated] = await db
      .update(fuelAllocations)
      .set(updatedValues)
      .where(eq(fuelAllocations.id, id))
      .returning();

    await logAudit({
      userId: req.user?.id,
      action: 'UPDATE',
      module: 'payroll',
      tableName: 'fuel_allocations',
      recordId: id,
      previousState: existing,
      newState: updated,
    });

    res.json(updated);
  } catch (err: any) {
    let errorMsg = err.cause?.message || err.message;
    if (err.cause?.code === '23503') {
      errorMsg = 'Foreign key validation failed for employee or company.';
    } else if (err.cause?.detail && !err.cause?.detail.startsWith('Failing row contains')) {
      errorMsg = err.cause.detail;
    }
    res.status(400).json({ error: errorMsg });
  }
});

payrollRouter.delete('/fuel/allocations/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const [existing] = await db.select().from(fuelAllocations).where(eq(fuelAllocations.id, id));
    if (!existing) return res.status(404).json({ error: 'Allocation not found' });

    await db.delete(fuelAllocations).where(eq(fuelAllocations.id, id));

    await logAudit({
      userId: req.user?.id,
      action: 'DELETE',
      module: 'payroll',
      tableName: 'fuel_allocations',
      recordId: id,
      previousState: existing,
    });

    res.json({ success: true, message: 'Fuel allocation deleted successfully' });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// 21.4 Monthly Fuel Rates CRUD
payrollRouter.get('/fuel/rates', async (req: AuthRequest, res) => {
  try {
    const companyId = sanitizeUuid(req.query.companyId);

    const rates = await db
      .select({
        rate: fuelRates,
        period: payrollPeriods,
      })
      .from(fuelRates)
      .leftJoin(payrollPeriods, eq(fuelRates.payrollPeriodId, payrollPeriods.id))
      .where(companyId ? eq(fuelRates.companyId, companyId) : sql`TRUE`)
      .orderBy(desc(fuelRates.salaryMonth), desc(fuelRates.effectiveDate));

    res.json(
      rates.map((r) => ({
        ...r.rate,
        periodName: r.period?.periodName || '—',
      }))
    );
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

function sanitizeFuelDateToISO(dateVal: any): string | null {
  if (!dateVal) return null;
  if (dateVal instanceof Date) {
    if (isNaN(dateVal.getTime())) return null;
    const y = dateVal.getFullYear();
    const m = String(dateVal.getMonth() + 1).padStart(2, '0');
    const d = String(dateVal.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const clean = String(dateVal).trim();
  if (!clean) return null;

  // Already standard YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    return clean;
  }

  // Handle YYYY-MM-DD with spaces or extra time
  const ymdMatch = clean.match(/^(\d{4})\s*[-/]\s*(\d{1,2})\s*[-/]\s*(\d{1,2})/);
  if (ymdMatch) {
    const y = ymdMatch[1];
    const m = String(parseInt(ymdMatch[2], 10)).padStart(2, '0');
    const d = String(parseInt(ymdMatch[3], 10)).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  // Handle DD - MM - YYYY, DD/MM/YYYY, or DD.MM.YYYY (including spaces around separators)
  const dmyMatch = clean.match(/^(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{2,4})/);
  if (dmyMatch) {
    let p1 = parseInt(dmyMatch[1], 10);
    let p2 = parseInt(dmyMatch[2], 10);
    let y = dmyMatch[3];
    if (y.length === 2) y = `20${y}`;
    let day = String(p1).padStart(2, '0');
    let month = String(p2).padStart(2, '0');
    if (p1 <= 12 && p2 > 12) {
      // MM-DD-YYYY detected
      month = String(p1).padStart(2, '0');
      day = String(p2).padStart(2, '0');
    }
    return `${y}-${month}-${day}`;
  }

  const parsedDate = new Date(clean);
  if (!isNaN(parsedDate.getTime())) {
    const y = parsedDate.getFullYear();
    const m = String(parsedDate.getMonth() + 1).padStart(2, '0');
    const day = String(parsedDate.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  return clean;
}

payrollRouter.post('/fuel/rates', async (req: AuthRequest, res) => {
  try {
    const {
      companyId,
      payrollPeriodId,
      salaryMonth,
      fuelType,
      ratePerLitre,
      effectiveDate,
      remarks,
      status,
      enteredBy,
      entered_by,
    } = req.body;

    // Resolve companyId safely and sanitize UUID
    const rawCompanyId = companyId || req.user?.companyId || (await db.select({ id: companies.id }).from(companies).limit(1))[0]?.id;
    const effectiveCompanyId = sanitizeUuid(rawCompanyId);
    if (!effectiveCompanyId) {
      return res.status(400).json({ error: 'Valid Company UUID is required to record monthly fuel price.' });
    }

    const parsedRate = Number(ratePerLitre);
    if (ratePerLitre === undefined || ratePerLitre === null || isNaN(parsedRate) || parsedRate <= 0) {
      return res.status(400).json({ error: 'Fuel Price per Litre must be a valid positive number.' });
    }

    const normalizedDate = sanitizeFuelDateToISO(effectiveDate);
    if (!normalizedDate || !/^\d{4}-\d{2}-\d{2}$/.test(normalizedDate)) {
      return res.status(400).json({ error: 'Valid effective date is required (YYYY-MM-DD or DD - MM - YYYY).' });
    }

    const cleanSalaryMonth = (salaryMonth && String(salaryMonth).trim()) || normalizedDate.slice(0, 7);

    // Sanitize UUID fields: Never pass empty string "" to PostgreSQL UUID columns!
    const sanitizedPeriodId = sanitizeUuid(payrollPeriodId);
    const rawUserId = entered_by || enteredBy || req.body.userId || req.dbUser?.id || req.user?.id || (req.user as any)?.uid;
    const sanitizedEnteredBy = sanitizeUuid(rawUserId);

    // Check if period exists and is not closed/finalized
    let validPayrollPeriodId: string | null = null;
    if (sanitizedPeriodId) {
      const [period] = await db.select().from(payrollPeriods).where(eq(payrollPeriods.id, sanitizedPeriodId)).limit(1);
      if (period) {
        if (period.status === 'FINALIZED' || period.status === 'PAID' || period.status === 'CLOSED') {
          return res.status(400).json({
            error: `Cannot modify fuel rate for ${period.periodName}: Period is in protected status '${period.status}'. Reopen the period first if an authorized adjustment is required.`,
          });
        }
        if (period.companyId !== effectiveCompanyId) {
          const [matching] = await db
            .select()
            .from(payrollPeriods)
            .where(and(eq(payrollPeriods.salaryMonth, cleanSalaryMonth), eq(payrollPeriods.companyId, effectiveCompanyId)))
            .limit(1);
          validPayrollPeriodId = matching?.id || null;
        } else {
          validPayrollPeriodId = period.id;
        }
      } else {
        // Fallback: look up by matching month and company
        const [matching] = await db
          .select()
          .from(payrollPeriods)
          .where(and(eq(payrollPeriods.salaryMonth, cleanSalaryMonth), eq(payrollPeriods.companyId, effectiveCompanyId)))
          .limit(1);
        validPayrollPeriodId = matching?.id || null;
      }
    } else {
      const [matching] = await db
        .select()
        .from(payrollPeriods)
        .where(and(eq(payrollPeriods.salaryMonth, cleanSalaryMonth), eq(payrollPeriods.companyId, effectiveCompanyId)))
        .limit(1);
      validPayrollPeriodId = matching?.id || null;
    }

    const cleanRemarks = remarks !== undefined && remarks !== null && String(remarks).trim() !== '' ? String(remarks).trim() : null;

    const [inserted] = await db
      .insert(fuelRates)
      .values({
        id: randomUUID(),
        companyId: effectiveCompanyId,
        payrollPeriodId: validPayrollPeriodId,
        salaryMonth: cleanSalaryMonth,
        fuelType: fuelType ? String(fuelType).toUpperCase().trim() : 'PETROL',
        ratePerLitre: parsedRate.toFixed(2),
        effectiveDate: normalizedDate,
        remarks: cleanRemarks,
        status: status || 'APPROVED',
        enteredBy: sanitizedEnteredBy,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();

    await logAudit({
      userId: sanitizedEnteredBy || req.user?.id,
      action: 'CREATE',
      module: 'payroll',
      tableName: 'fuel_rates',
      recordId: inserted.id,
      newState: inserted,
    });

    res.status(201).json(inserted);
  } catch (err: any) {
    let errorMsg = err.cause?.message || err.message;
    if (err.cause?.code === '23503') {
      errorMsg = 'Foreign key validation failed: Associated payroll period, user, or company was not found.';
    } else if (err.cause?.code === '23505') {
      errorMsg = 'A fuel rate entry for this company, salary month, and fuel type already exists.';
    } else if (err.cause?.code === '23502') {
      errorMsg = `Missing required field: ${err.cause?.column || 'a required column cannot be null'}.`;
    } else if (err.cause?.detail && !err.cause?.detail.startsWith('Failing row contains')) {
      errorMsg = err.cause.detail;
    }
    res.status(400).json({ error: errorMsg });
  }
});

payrollRouter.put('/fuel/rates/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { ratePerLitre, effectiveDate, remarks, status } = req.body;

    const [existing] = await db.select().from(fuelRates).where(eq(fuelRates.id, id));
    if (!existing) return res.status(404).json({ error: 'Rate not found' });

    // Protect finalized periods
    if (existing.payrollPeriodId) {
      const [period] = await db.select().from(payrollPeriods).where(eq(payrollPeriods.id, existing.payrollPeriodId));
      if (period && (period.status === 'FINALIZED' || period.status === 'PAID' || period.status === 'CLOSED')) {
        return res.status(400).json({
          error: `Cannot modify rate: Payroll Period '${period.periodName}' is finalized/closed.`,
        });
      }
    }

    const updatedValues: any = {
      updatedAt: new Date(),
    };

    if (ratePerLitre !== undefined && ratePerLitre !== null) {
      const parsedRate = Number(ratePerLitre);
      if (isNaN(parsedRate) || parsedRate <= 0) {
        return res.status(400).json({ error: 'Fuel Price per Litre must be a valid positive number.' });
      }
      updatedValues.ratePerLitre = parsedRate.toFixed(2);
    }

    if (effectiveDate !== undefined && effectiveDate !== null) {
      const normalizedDate = sanitizeFuelDateToISO(effectiveDate);
      if (!normalizedDate || !/^\d{4}-\d{2}-\d{2}$/.test(normalizedDate)) {
        return res.status(400).json({ error: 'Valid effective date is required (YYYY-MM-DD or DD - MM - YYYY).' });
      }
      updatedValues.effectiveDate = normalizedDate;
    }

    if (remarks !== undefined) {
      updatedValues.remarks = remarks !== null && String(remarks).trim() !== '' ? String(remarks).trim() : null;
    }

    if (status !== undefined) {
      updatedValues.status = status;
    }

    const [updated] = await db
      .update(fuelRates)
      .set(updatedValues)
      .where(eq(fuelRates.id, id))
      .returning();

    await logAudit({
      userId: req.user?.id,
      action: 'UPDATE',
      module: 'payroll',
      tableName: 'fuel_rates',
      recordId: id,
      previousState: existing,
      newState: updated,
    });

    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

payrollRouter.delete('/fuel/rates/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const [existing] = await db.select().from(fuelRates).where(eq(fuelRates.id, id));
    if (!existing) return res.status(404).json({ error: 'Rate not found' });

    await db.delete(fuelRates).where(eq(fuelRates.id, id));

    await logAudit({
      userId: req.user?.id,
      action: 'DELETE',
      module: 'payroll',
      tableName: 'fuel_rates',
      recordId: id,
      previousState: existing,
    });

    res.json({ success: true, message: 'Fuel rate deleted successfully' });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// 21.5 Monthly Fuel Calculation & Processing
payrollRouter.post('/fuel/calculate', async (req: AuthRequest, res) => {
  try {
    const { companyId, payrollPeriodId, employeeId } = req.body;
    if (!companyId || !payrollPeriodId) {
      return res.status(400).json({ error: 'companyId and payrollPeriodId are required' });
    }

    const results = await calculatePeriodFuelAllowances({
      companyId,
      payrollPeriodId,
      employeeId,
      userId: req.user?.id,
    });

    res.json({
      success: true,
      message: `Calculated fuel allowances for ${results.length} employee(s).`,
      count: results.length,
      results,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

payrollRouter.get('/fuel/calculations', async (req: AuthRequest, res) => {
  try {
    const payrollPeriodId = sanitizeUuid(req.query.payrollPeriodId);
    const companyId = sanitizeUuid(req.query.companyId);
    const employeeId = sanitizeUuid(req.query.employeeId);

    const list = await db
      .select({
        calc: fuelCalculations,
        emp: employees,
        dept: departments,
        desig: designations,
        period: payrollPeriods,
      })
      .from(fuelCalculations)
      .innerJoin(employees, eq(fuelCalculations.employeeId, employees.id))
      .innerJoin(payrollPeriods, eq(fuelCalculations.payrollPeriodId, payrollPeriods.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .where(
        and(
          payrollPeriodId ? eq(fuelCalculations.payrollPeriodId, payrollPeriodId) : sql`TRUE`,
          companyId ? eq(fuelCalculations.companyId, companyId) : sql`TRUE`,
          employeeId ? eq(fuelCalculations.employeeId, employeeId) : sql`TRUE`
        )
      )
      .orderBy(employees.employeeId);

    res.json(
      list.map((l) => ({
        ...l.calc,
        employeeCode: l.emp.employeeId,
        employeeName: l.emp.fullName,
        departmentName: l.dept?.departmentName || '—',
        designationTitle: l.desig?.designationName || '—',
        periodName: l.period.periodName,
      }))
    );
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Manual Adjustment for Fuel Allowance Calculation
payrollRouter.post('/fuel/calculations/:id/adjust', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { adjustmentAmount, remarks } = req.body;

    const [existing] = await db.select().from(fuelCalculations).where(eq(fuelCalculations.id, id));
    if (!existing) return res.status(404).json({ error: 'Calculation not found' });

    const [companySettings] = await db
      .select()
      .from(fuelAllowanceSettings)
      .where(eq(fuelAllowanceSettings.companyId, existing.companyId));
    const roundingRule = companySettings?.roundingRule || 'NEAREST_WHOLE_RUPEE';

    const adj = Number(adjustmentAmount || 0);
    const unrounded = Number(existing.unroundedPayableAllowance);
    const baseRounded = applyFuelRounding(unrounded, roundingRule);
    const newFinal = applyFuelRounding(baseRounded + adj, roundingRule);

    const [updated] = await db
      .update(fuelCalculations)
      .set({
        adjustmentAmount: adj.toFixed(2),
        adjustmentRemarks: remarks || null,
        finalPayableAllowance: newFinal.toFixed(2),
        calculationStatus: 'VERIFIED',
        verifiedBy: req.user?.id || null,
        verifiedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(fuelCalculations.id, id))
      .returning();

    await logAudit({
      userId: req.user?.id,
      action: 'UPDATE',
      module: 'payroll',
      tableName: 'fuel_calculations',
      recordId: id,
      previousState: existing,
      newState: updated,
    });

    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// 21.6 Reports & Analytical Breakdown
payrollRouter.get('/fuel/reports', async (req: AuthRequest, res) => {
  try {
    const companyId = sanitizeUuid(req.query.companyId);
    const reportType = (req.query.reportType as string) || 'MONTHLY_CALCULATION';
    const payrollPeriodId = sanitizeUuid(req.query.payrollPeriodId);

    // Report queries
    const records = await db
      .select({
        calc: fuelCalculations,
        emp: employees,
        dept: departments,
        desig: designations,
        period: payrollPeriods,
      })
      .from(fuelCalculations)
      .innerJoin(employees, eq(fuelCalculations.employeeId, employees.id))
      .innerJoin(payrollPeriods, eq(fuelCalculations.payrollPeriodId, payrollPeriods.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .where(
        and(
          companyId ? eq(fuelCalculations.companyId, companyId) : sql`TRUE`,
          payrollPeriodId ? eq(fuelCalculations.payrollPeriodId, payrollPeriodId) : sql`TRUE`
        )
      )
      .orderBy(desc(fuelCalculations.salaryMonth), employees.employeeId);

    // Grouping by department
    const byDepartment: Record<string, { departmentName: string; totalLitres: number; totalPayable: number; count: number }> = {};
    for (const r of records) {
      const dName = r.dept?.departmentName || 'General / Unassigned';
      if (!byDepartment[dName]) {
        byDepartment[dName] = { departmentName: dName, totalLitres: 0, totalPayable: 0, count: 0 };
      }
      byDepartment[dName].totalLitres += Number(r.calc.allocatedLitres);
      byDepartment[dName].totalPayable += Number(r.calc.finalPayableAllowance);
      byDepartment[dName].count += 1;
    }

    res.json({
      reportType,
      records: records.map((r) => ({
        ...r.calc,
        employeeCode: r.emp.employeeId,
        employeeName: r.emp.fullName,
        departmentName: r.dept?.departmentName || '—',
        designationTitle: r.desig?.designationName || '—',
        periodName: r.period.periodName,
      })),
      departmentSummary: Object.values(byDepartment),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// DYNAMIC ALLOWANCES & DEDUCTION REGISTERS (HR-ALR-01 / HR-DDR-01)
// ==========================================
async function loadPayrollRegisterBundle(req: AuthRequest) {
  const userScopeCompanyId =
    req.user && !req.user.isSuperAdmin && req.user.dataScope !== 'ALL' && req.user.companyId
      ? req.user.companyId
      : undefined;
  const requestedCompanyId = sanitizeUuid(req.query.companyId);
  const targetCompId = userScopeCompanyId || requestedCompanyId || undefined;
  const requestedPeriodId = sanitizeUuid(req.query.periodId);
  const departmentId = sanitizeUuid(req.query.departmentId);
  const includeDraft = String(req.query.includeDraft ?? 'true').toLowerCase() !== 'false';
  const search = (sanitizeString(req.query.search, '') || '').slice(0, 120).toLowerCase();

  const [allCompanies, allDepts, scopedDepts, desigRows, periodRows] = await Promise.all([
    db
      .select({ id: companies.id, companyName: companies.companyName, companyCode: companies.companyCode })
      .from(companies)
      .where(userScopeCompanyId ? eq(companies.id, userScopeCompanyId) : sql`TRUE`)
      .orderBy(asc(companies.companyName)),
    db.select({ id: departments.id, departmentName: departments.departmentName }).from(departments),
    db
      .select({ id: departments.id, departmentName: departments.departmentName })
      .from(departments)
      .where(targetCompId ? or(eq(departments.companyId, targetCompId), isNull(departments.companyId)) : sql`TRUE`)
      .orderBy(asc(departments.departmentName)),
    db.select({ id: designations.id, designationName: designations.designationName }).from(designations),
    db
      .select({
        id: payrollPeriods.id,
        companyId: payrollPeriods.companyId,
        periodName: payrollPeriods.periodName,
        salaryMonth: payrollPeriods.salaryMonth,
        status: payrollPeriods.status,
      })
      .from(payrollPeriods)
      .where(targetCompId ? eq(payrollPeriods.companyId, targetCompId) : sql`TRUE`)
      .orderBy(desc(payrollPeriods.salaryMonth), desc(payrollPeriods.createdAt)),
  ]);

  const deptMap = new Map(allDepts.map((d) => [String(d.id).trim().toLowerCase(), d.departmentName]));
  const desigMap = new Map(desigRows.map((d) => [String(d.id).trim().toLowerCase(), d.designationName]));
  const activePeriod = requestedPeriodId
    ? periodRows.find((p) => p.id === requestedPeriodId) || periodRows[0]
    : periodRows[0];

  let inputRows: PayrollRegisterInputRow[] = [];
  let componentRows: PayrollRegisterComponentRow[] = [];
  let sourceStatus: 'FINALIZED' | 'DRAFT' | 'NONE' = 'NONE';

  if (activePeriod) {
    const finalizedConds: any[] = [eq(payrollEmployeeResults.payrollPeriodId, activePeriod.id)];
    if (targetCompId) finalizedConds.push(eq(payrollEmployeeResults.companyId, targetCompId));
    if (departmentId) finalizedConds.push(eq(employees.departmentId, departmentId));

    const finalized = await db
      .select({ res: payrollEmployeeResults, emp: employees })
      .from(payrollEmployeeResults)
      .innerJoin(employees, eq(payrollEmployeeResults.employeeId, employees.id))
      .where(and(...finalizedConds))
      .orderBy(asc(employees.employeeId));

    if (finalized.length > 0) {
      sourceStatus = 'FINALIZED';
      const resultIds = finalized.map((f) => f.res.id);
      const comps =
        resultIds.length > 0
          ? await db
              .select()
              .from(payrollComponentResults)
              .where(inArray(payrollComponentResults.payrollEmployeeResultId, resultIds))
          : [];
      componentRows = comps.map((c) => ({
        resultId: c.payrollEmployeeResultId,
        componentCode: c.componentCode || '',
        componentName: c.componentName || c.componentCode || '',
        componentType: c.componentType || '',
        amount: Number(c.amount || 0),
      }));
      inputRows = finalized.map(({ res: r, emp }) => ({
        resultId: r.id,
        employeeId: emp.id,
        employeeCode: emp.employeeId || '—',
        employeeName: emp.fullName || '—',
        departmentName:
          ((r.departmentId || emp.departmentId) &&
            deptMap.get(String(r.departmentId || emp.departmentId).trim().toLowerCase())) ||
          'Unassigned',
        designationName:
          ((r.designationId || emp.designationId) &&
            desigMap.get(String(r.designationId || emp.designationId).trim().toLowerCase())) ||
          '—',
        basicSalary: Number(r.basicSalary || 0),
        hraAllowance: Number(r.hraAllowance || 0),
        medicalAllowance: Number(r.medicalAllowance || 0),
        conveyanceAllowance: Number(r.conveyanceAllowance || 0),
        utilityAllowance: Number(r.utilityAllowance || 0),
        specialAllowance: Number(r.specialAllowance || 0),
        otherAllowances: Number(r.otherAllowances || 0),
        fuelAllowance: Number(r.fuelAllowance || 0),
        overtimeAmount: Number(r.overtimeAmount || 0),
        bonusAmount: Number(r.bonusAmount || 0),
        incentiveAmount: Number(r.incentiveAmount || 0),
        commissionAmount: Number(r.commissionAmount || 0),
        arrearsAmount: Number(r.arrearsAmount || 0),
        otherEarnings: Number(r.otherEarnings || 0),
        allowancesTotal: Number(r.allowancesTotal || 0),
        totalEarnings: Number(r.totalEarnings || 0),
        grossSalary: Number(r.grossSalary || 0),
        attendanceDeduction: Number(r.attendanceDeduction || 0),
        lwpDeduction: Number(r.lwpDeduction || 0),
        loanDeduction: Number(r.loanDeduction || 0),
        taxDeduction: Number(r.taxDeduction || 0),
        eobiDeduction: Number(r.eobiDeduction || 0),
        pessiDeduction: Number(r.pessiDeduction || 0),
        otherDeductions: Number(r.otherDeductions || 0),
        totalDeductions: Number(r.totalDeductions || 0),
        netSalary: Number(r.netSalary || 0),
      }));
    } else if (includeDraft) {
      const [draftBatch] = await db
        .select()
        .from(draftPayrollBatches)
        .where(
          and(
            eq(draftPayrollBatches.payrollPeriodId, activePeriod.id),
            eq(draftPayrollBatches.isCurrent, true)
          )
        )
        .orderBy(desc(draftPayrollBatches.calculationVersion))
        .limit(1);

      if (draftBatch) {
        const draftConds: any[] = [eq(draftPayrollEmployeeResults.draftBatchId, draftBatch.id)];
        if (targetCompId) draftConds.push(eq(draftPayrollEmployeeResults.companyId, targetCompId));
        if (departmentId) draftConds.push(eq(employees.departmentId, departmentId));

        const drafts = await db
          .select({ res: draftPayrollEmployeeResults, emp: employees })
          .from(draftPayrollEmployeeResults)
          .innerJoin(employees, eq(draftPayrollEmployeeResults.employeeId, employees.id))
          .where(and(...draftConds))
          .orderBy(asc(employees.employeeId));

        if (drafts.length > 0) {
          sourceStatus = 'DRAFT';
          const resultIds = drafts.map((d) => d.res.id);
          const comps = await db
            .select()
            .from(draftPayrollComponentResults)
            .where(inArray(draftPayrollComponentResults.draftEmployeeResultId, resultIds));
          componentRows = comps.map((c) => ({
            resultId: c.draftEmployeeResultId,
            componentCode: c.componentCode || '',
            componentName: c.componentName || c.componentCode || '',
            componentType: c.componentType || '',
            amount: Number(c.amount || 0),
          }));
          inputRows = drafts.map(({ res: r, emp }) => ({
            resultId: r.id,
            employeeId: emp.id,
            employeeCode: emp.employeeId || '—',
            employeeName: emp.fullName || '—',
            departmentName:
              ((r.departmentId || emp.departmentId) &&
                deptMap.get(String(r.departmentId || emp.departmentId).trim().toLowerCase())) ||
              'Unassigned',
            designationName:
              ((r.designationId || emp.designationId) &&
                desigMap.get(String(r.designationId || emp.designationId).trim().toLowerCase())) ||
              '—',
            basicSalary: Number(r.basicSalary || 0),
            hraAllowance: Number(r.hraAllowance || 0),
            medicalAllowance: Number(r.medicalAllowance || 0),
            conveyanceAllowance: Number(r.conveyanceAllowance || 0),
            utilityAllowance: Number(r.utilityAllowance || 0),
            specialAllowance: Number(r.specialAllowance || 0),
            otherAllowances: Number(r.otherAllowances || 0),
            fuelAllowance: Number(r.fuelAllowance || 0),
            overtimeAmount: Number(r.overtimeAmount || 0),
            bonusAmount: Number(r.bonusAmount || 0),
            incentiveAmount: Number(r.incentiveAmount || 0),
            commissionAmount: Number(r.commissionAmount || 0),
            arrearsAmount: Number(r.arrearsAmount || 0),
            otherEarnings: Number(r.otherEarnings || 0),
            allowancesTotal: Number(r.allowancesTotal || 0),
            totalEarnings: Number(r.totalEarnings || 0),
            grossSalary: Number(r.grossSalary || 0),
            attendanceDeduction: Number(r.attendanceDeduction || 0),
            lwpDeduction: Number(r.lwpDeduction || 0),
            loanDeduction: Number(r.loanDeduction || 0),
            taxDeduction: Number(r.taxDeduction || 0),
            eobiDeduction: Number(r.eobiDeduction || 0),
            pessiDeduction: Number(r.pessiDeduction || 0),
            otherDeductions: Number(r.otherDeductions || 0),
            totalDeductions: Number(r.totalDeductions || 0),
            netSalary: Number(r.netSalary || 0),
          }));
        }
      }
    }
  }

  const filteredInput = search
    ? inputRows.filter(
        (r) =>
          r.employeeCode.toLowerCase().includes(search) ||
          r.employeeName.toLowerCase().includes(search) ||
          r.departmentName.toLowerCase().includes(search) ||
          r.designationName.toLowerCase().includes(search)
      )
    : inputRows;

  return {
    allCompanies,
    scopedDepts,
    periods: periodRows,
    activePeriod,
    targetCompId,
    companyName: allCompanies.find((c) => c.id === targetCompId)?.companyName || 'All Operating Entities',
    sourceStatus,
    inputRows: filteredInput,
    componentRows,
  };
}

payrollRouter.get('/reports/allowances-register', async (req: AuthRequest, res) => {
  try {
    const bundle = await loadPayrollRegisterBundle(req);
    const register = buildAllowancesRegister(bundle.inputRows, bundle.componentRows);
    res.json({
      meta: {
        formCode: 'HR-ALR-01',
        title: 'Allowances Register',
        periodId: bundle.activePeriod?.id || null,
        periodName: bundle.activePeriod?.periodName || '—',
        salaryMonth: bundle.activePeriod?.salaryMonth || '',
        sourceStatus: bundle.sourceStatus,
        companyId: bundle.targetCompId || null,
        companyName: bundle.companyName,
        generatedAt: new Date().toISOString(),
      },
      companies: bundle.allCompanies,
      departments: bundle.scopedDepts,
      periods: bundle.periods,
      ...register,
    });
  } catch (error: any) {
    console.error('[Allowances Register Error]:', error);
    res.status(500).json({ error: error?.message || 'Failed to generate Allowances Register.' });
  }
});

payrollRouter.get('/reports/deduction-register', async (req: AuthRequest, res) => {
  try {
    const bundle = await loadPayrollRegisterBundle(req);
    const register = buildDeductionRegister(bundle.inputRows, bundle.componentRows);
    res.json({
      meta: {
        formCode: 'HR-DDR-01',
        title: 'Deduction Register',
        periodId: bundle.activePeriod?.id || null,
        periodName: bundle.activePeriod?.periodName || '—',
        salaryMonth: bundle.activePeriod?.salaryMonth || '',
        sourceStatus: bundle.sourceStatus,
        companyId: bundle.targetCompId || null,
        companyName: bundle.companyName,
        generatedAt: new Date().toISOString(),
      },
      companies: bundle.allCompanies,
      departments: bundle.scopedDepts,
      periods: bundle.periods,
      ...register,
    });
  } catch (error: any) {
    console.error('[Deduction Register Error]:', error);
    res.status(500).json({ error: error?.message || 'Failed to generate Deduction Register.' });
  }
});

// ==========================================
// 12.16 EMPLOYEE ANNUAL SALARY REPORT (HR-ANS-01)
// ==========================================
payrollRouter.get('/employee-annual-salary-report', async (req: AuthRequest, res) => {
  try {
    const rawCompanyParam = req.query.companyId || req.query.company;
    const requestedCompanyId = sanitizeUuid(rawCompanyParam);
    const requestedCompanyName =
      !requestedCompanyId && rawCompanyParam && String(rawCompanyParam) !== 'ALL'
        ? sanitizeString(rawCompanyParam, '')
        : '';

    const rawFyIdParam = sanitizeString(req.query.fiscalYearId, '');
    const fiscalYearIdUuid = sanitizeUuid(rawFyIdParam);
    const rawFyStartYear = req.query.fiscalStartYear ?? req.query.fiscalYear;
    const fiscalStartYearParam = rawFyStartYear ? parseInt(String(rawFyStartYear), 10) : undefined;

    const rawDeptParam = req.query.departmentId || req.query.department;
    const requestedDeptId = sanitizeUuid(rawDeptParam);
    const rawDesigParam = req.query.designationId || req.query.designation;
    const requestedDesigId = sanitizeUuid(rawDesigParam);

    const searchParam = (sanitizeString(req.query.search, '') || '').slice(0, 120);
    const salaryBasis = normalizeSalaryBasis(req.query.salaryBasis);
    const includeDraft = String(req.query.includeDraft || 'false').toLowerCase() === 'true';
    const showEmptyMonths = String(req.query.showEmptyMonths || 'false').toLowerCase() === 'true';

    // 1. Resolve company scope (enforce user dataScope when restricted)
    const userScopeCompanyId =
      req.user && !req.user.isSuperAdmin && req.user.dataScope !== 'ALL' && req.user.companyId
        ? req.user.companyId
        : undefined;

    const allCompanies = await db
      .select({ id: companies.id, companyName: companies.companyName, companyCode: companies.companyCode })
      .from(companies)
      .where(userScopeCompanyId ? eq(companies.id, userScopeCompanyId) : sql`TRUE`)
      .orderBy(asc(companies.companyName));

    let selectedCompany = userScopeCompanyId
      ? allCompanies.find((c) => c.id === userScopeCompanyId)
      : requestedCompanyId
      ? allCompanies.find((c) => c.id === requestedCompanyId)
      : requestedCompanyName
      ? allCompanies.find((c) => c.companyName.toLowerCase() === requestedCompanyName.toLowerCase())
      : undefined;

    if (!selectedCompany && allCompanies.length > 0) {
      selectedCompany = allCompanies[0];
    }
    const targetCompId = selectedCompany?.id;

    // 2. Load master filters & payroll periods for the selected company
    const [dbFiscalYears, allPeriods, deptRows, desigRows] = await Promise.all([
      db
        .select({
          id: fiscalYears.id,
          fiscalYearCode: fiscalYears.fiscalYearCode,
          fiscalYearName: fiscalYears.fiscalYearName,
          startDate: fiscalYears.startDate,
          endDate: fiscalYears.endDate,
          status: fiscalYears.status,
          isCurrent: fiscalYears.isCurrent,
        })
        .from(fiscalYears)
        .where(targetCompId ? eq(fiscalYears.companyId, targetCompId) : sql`TRUE`)
        .orderBy(desc(fiscalYears.startDate)),
      db
        .select({
          id: payrollPeriods.id,
          fiscalYearId: payrollPeriods.fiscalYearId,
          periodName: payrollPeriods.periodName,
          salaryMonth: payrollPeriods.salaryMonth,
          status: payrollPeriods.status,
        })
        .from(payrollPeriods)
        .where(targetCompId ? eq(payrollPeriods.companyId, targetCompId) : sql`TRUE`)
        .orderBy(asc(payrollPeriods.salaryMonth)),
      db
        .select({ id: departments.id, departmentName: departments.departmentName })
        .from(departments)
        .where(targetCompId ? or(eq(departments.companyId, targetCompId), isNull(departments.companyId)) : sql`TRUE`)
        .orderBy(asc(departments.departmentName)),
      db
        .select({ id: designations.id, designationName: designations.designationName })
        .from(designations)
        .where(targetCompId ? eq(designations.companyId, targetCompId) : sql`TRUE`)
        .orderBy(asc(designations.designationName)),
    ]);

    // Build unified Fiscal Year dropdown from fiscal_years table + derived period years
    type FyOption = {
      id: string;
      fiscalYearCode: string;
      fiscalYearName: string;
      label: string;
      startYear: number;
      endYear: number;
      startDate: string;
      endDate: string;
      status: string;
      isCurrent: boolean;
    };

    const fyByStartYear = new Map<number, FyOption>();
    for (const fy of dbFiscalYears) {
      const sy = parseInt(String(fy.startDate || '').slice(0, 4), 10);
      if (Number.isFinite(sy)) {
        const ey = parseInt(String(fy.endDate || '').slice(0, 4), 10) || sy + 1;
        fyByStartYear.set(sy, {
          id: fy.id,
          fiscalYearCode: fy.fiscalYearCode,
          fiscalYearName: fy.fiscalYearName,
          label: formatFiscalYearGroupLabel(String(fy.startDate), String(fy.endDate), fy.fiscalYearName),
          startYear: sy,
          endYear: ey,
          startDate: String(fy.startDate),
          endDate: String(fy.endDate),
          status: fy.status,
          isCurrent: Boolean(fy.isCurrent),
        });
      }
    }

    for (const p of allPeriods) {
      const sy = getFiscalYearStartYearForMonth(p.salaryMonth);
      if (!fyByStartYear.has(sy)) {
        const sd = `${sy}-07-01`;
        const ed = `${sy + 1}-06-30`;
        fyByStartYear.set(sy, {
          id: `fy-${sy}`,
          fiscalYearCode: `FY-${sy}-${String(sy + 1).slice(-2)}`,
          fiscalYearName: `FY ${sy}–${sy + 1}`,
          label: formatFiscalYearGroupLabel(sd, ed, `FY ${sy}-${sy + 1}`),
          startYear: sy,
          endYear: sy + 1,
          startDate: sd,
          endDate: ed,
          status: 'OPEN',
          isCurrent: false,
        });
      }
    }

    const currentSy = getFiscalYearStartYearForMonth(new Date().toISOString().slice(0, 7));
    if (fyByStartYear.size === 0) {
      const sd = `${currentSy}-07-01`;
      const ed = `${currentSy + 1}-06-30`;
      fyByStartYear.set(currentSy, {
        id: `fy-${currentSy}`,
        fiscalYearCode: `FY-${currentSy}-${String(currentSy + 1).slice(-2)}`,
        fiscalYearName: `FY ${currentSy}–${currentSy + 1}`,
        label: formatFiscalYearGroupLabel(sd, ed, `FY ${currentSy}-${currentSy + 1}`),
        startYear: currentSy,
        endYear: currentSy + 1,
        startDate: sd,
        endDate: ed,
        status: 'OPEN',
        isCurrent: true,
      });
    }

    const fiscalYearOptions = Array.from(fyByStartYear.values()).sort((a, b) => b.startYear - a.startYear);

    const selectedFy =
      (fiscalYearIdUuid ? fiscalYearOptions.find((f) => f.id === fiscalYearIdUuid) : undefined) ||
      (rawFyIdParam ? fiscalYearOptions.find((f) => f.id === rawFyIdParam) : undefined) ||
      (fiscalStartYearParam && Number.isFinite(fiscalStartYearParam)
        ? fiscalYearOptions.find((f) => f.startYear === fiscalStartYearParam)
        : undefined) ||
      fiscalYearOptions.find((f) => f.isCurrent) ||
      fiscalYearOptions[0];

    const allFiscalMonths = generateFiscalMonthList(selectedFy.startDate, selectedFy.endDate);
    const fiscalMonthSet = new Set(allFiscalMonths);

    const matchingPeriods = allPeriods.filter((p) => {
      const ym = String(p.salaryMonth || '').slice(0, 7);
      if (fiscalYearIdUuid && p.fiscalYearId === fiscalYearIdUuid) return true;
      if (selectedFy.id && !selectedFy.id.startsWith('fy-') && p.fiscalYearId === selectedFy.id) return true;
      return fiscalMonthSet.has(ym);
    });
    const periodIds = matchingPeriods.map((p) => p.id);

    // 3. Query finalized payroll results (+ optional active draft batches)
    const inputRecords: AnnualSalaryInputRecord[] = [];
    let hasFinalizedData = false;
    let hasDraftBatches = false;
    let draftBatchCount = 0;

    if (periodIds.length > 0) {
      const finalizedRows = await db
        .select({
          employeeDbId: employees.id,
          employeeCode: employees.employeeId,
          employeeName: employees.fullName,
          designationId: sql<string | null>`COALESCE(${payrollEmployeeResults.designationId}, ${employees.designationId})`,
          designationName: sql<string | null>`COALESCE(${designations.designationName}, '—')`,
          departmentId: sql<string | null>`COALESCE(${payrollEmployeeResults.departmentId}, ${employees.departmentId})`,
          departmentName: sql<string | null>`COALESCE(${departments.departmentName}, '—')`,
          salaryMonth: payrollPeriods.salaryMonth,
          grossSalary: payrollEmployeeResults.grossSalary,
          netSalary: payrollEmployeeResults.netSalary,
        })
        .from(payrollEmployeeResults)
        .innerJoin(payrollPeriods, eq(payrollEmployeeResults.payrollPeriodId, payrollPeriods.id))
        .innerJoin(employees, eq(payrollEmployeeResults.employeeId, employees.id))
        .leftJoin(
          departments,
          sql`${departments.id} = COALESCE(${payrollEmployeeResults.departmentId}, ${employees.departmentId})`
        )
        .leftJoin(
          designations,
          sql`${designations.id} = COALESCE(${payrollEmployeeResults.designationId}, ${employees.designationId})`
        )
        .where(
          and(
            inArray(payrollEmployeeResults.payrollPeriodId, periodIds),
            targetCompId ? eq(payrollEmployeeResults.companyId, targetCompId) : sql`TRUE`,
            requestedDeptId
              ? sql`COALESCE(${payrollEmployeeResults.departmentId}, ${employees.departmentId}) = ${requestedDeptId}`
              : sql`TRUE`,
            requestedDesigId
              ? sql`COALESCE(${payrollEmployeeResults.designationId}, ${employees.designationId}) = ${requestedDesigId}`
              : sql`TRUE`
          )
        );

      hasFinalizedData = finalizedRows.length > 0;
      for (const r of finalizedRows) {
        inputRecords.push({
          employeeDbId: r.employeeDbId,
          employeeCode: r.employeeCode || '',
          employeeName: r.employeeName || '',
          designationId: r.designationId || null,
          designationName: r.designationName || '—',
          departmentId: r.departmentId || null,
          departmentName: r.departmentName || '—',
          salaryMonth: String(r.salaryMonth || '').slice(0, 7),
          grossSalary: Number(r.grossSalary || 0),
          netSalary: Number(r.netSalary || 0),
          source: 'FINALIZED',
        });
      }

      const activeDraftBatches = await db
        .select({ id: draftPayrollBatches.id, payrollPeriodId: draftPayrollBatches.payrollPeriodId })
        .from(draftPayrollBatches)
        .where(
          and(
            inArray(draftPayrollBatches.payrollPeriodId, periodIds),
            eq(draftPayrollBatches.isCurrent, true),
            ne(draftPayrollBatches.status, 'DRAFT_DISCARDED')
          )
        );

      hasDraftBatches = activeDraftBatches.length > 0;
      draftBatchCount = activeDraftBatches.length;

      if (includeDraft && activeDraftBatches.length > 0) {
        const draftBatchIds = activeDraftBatches.map((b) => b.id);
        const draftRows = await db
          .select({
            employeeDbId: employees.id,
            employeeCode: employees.employeeId,
            employeeName: employees.fullName,
            designationId: sql<string | null>`COALESCE(${draftPayrollEmployeeResults.designationId}, ${employees.designationId})`,
            designationName: sql<string | null>`COALESCE(${designations.designationName}, '—')`,
            departmentId: sql<string | null>`COALESCE(${draftPayrollEmployeeResults.departmentId}, ${employees.departmentId})`,
            departmentName: sql<string | null>`COALESCE(${departments.departmentName}, '—')`,
            salaryMonth: payrollPeriods.salaryMonth,
            grossSalary: draftPayrollEmployeeResults.grossSalary,
            netSalary: draftPayrollEmployeeResults.netSalary,
          })
          .from(draftPayrollEmployeeResults)
          .innerJoin(payrollPeriods, eq(draftPayrollEmployeeResults.payrollPeriodId, payrollPeriods.id))
          .innerJoin(employees, eq(draftPayrollEmployeeResults.employeeId, employees.id))
          .leftJoin(
            departments,
            sql`${departments.id} = COALESCE(${draftPayrollEmployeeResults.departmentId}, ${employees.departmentId})`
          )
          .leftJoin(
            designations,
            sql`${designations.id} = COALESCE(${draftPayrollEmployeeResults.designationId}, ${employees.designationId})`
          )
          .where(
            and(
              inArray(draftPayrollEmployeeResults.draftBatchId, draftBatchIds),
              targetCompId ? eq(draftPayrollEmployeeResults.companyId, targetCompId) : sql`TRUE`,
              requestedDeptId
                ? sql`COALESCE(${draftPayrollEmployeeResults.departmentId}, ${employees.departmentId}) = ${requestedDeptId}`
                : sql`TRUE`,
              requestedDesigId
                ? sql`COALESCE(${draftPayrollEmployeeResults.designationId}, ${employees.designationId}) = ${requestedDesigId}`
                : sql`TRUE`
            )
          );

        for (const r of draftRows) {
          inputRecords.push({
            employeeDbId: r.employeeDbId,
            employeeCode: r.employeeCode || '',
            employeeName: r.employeeName || '',
            designationId: r.designationId || null,
            designationName: r.designationName || '—',
            departmentId: r.departmentId || null,
            departmentName: r.departmentName || '—',
            salaryMonth: String(r.salaryMonth || '').slice(0, 7),
            grossSalary: Number(r.grossSalary || 0),
            netSalary: Number(r.netSalary || 0),
            source: 'DRAFT',
          });
        }
      }
    }

    const matrix = buildEmployeeAnnualSalaryMatrix(inputRecords, {
      salaryBasis,
      allFiscalMonths,
      showEmptyMonths,
      search: searchParam,
    });

    res.json({
      meta: {
        formCode: 'HR-ANS-01',
        title: `Employee Annual Salary Report — ${getSalaryBasisLabel(salaryBasis)}`,
        companyId: targetCompId || null,
        companyName: selectedCompany?.companyName || 'ENTERPRISE HRMS',
        fiscalYearId: selectedFy.id,
        fiscalYearCode: selectedFy.fiscalYearCode,
        fiscalYearName: selectedFy.fiscalYearName,
        fiscalYearLabel: selectedFy.label,
        startYear: selectedFy.startYear,
        endYear: selectedFy.endYear,
        salaryBasis,
        salaryBasisLabel: getSalaryBasisLabel(salaryBasis),
        includeDraft,
        showEmptyMonths,
        hasFinalizedData,
        hasDraftBatches,
        draftBatchCount,
        generatedAt: new Date().toISOString(),
      },
      companies: allCompanies,
      fiscalYears: fiscalYearOptions,
      departments: deptRows,
      designations: desigRows,
      ...matrix,
    });
  } catch (error: any) {
    console.error('[Employee Annual Salary Report Error]:', error);
    res.status(500).json({ error: error?.message || 'Failed to generate Employee Annual Salary Report.' });
  }
});


