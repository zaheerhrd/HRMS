import { randomUUID } from 'crypto';
import { and, desc, eq, gt, gte, inArray, isNull, lt, lte, notInArray, or, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  companies,
  dailyAttendance,
  departments,
  designations,
  employeeCompensation,
  employeeLoans,
  employeeSalaryComponents,
  employees,
  eobiEmployeeMonthlyContributions,
  eobiEmployerMonthlyContributions,
  eobiRules,
  fuelAllowanceSettings,
  fuelAllocations,
  fuelCalculations,
  fuelRates,
  leaveApplications,
  leaveApplicationDays,
  leaveTypes,
  loanAdjustmentRequests,
  loanRepaymentSchedules,
  payrollAdjustments,
  payrollArrears,
  payrollBonuses,
  payrollCommissions,
  payrollComponentResults,
  payrollEmployeeResults,
  payrollIncentives,
  payrollLoanDeductions,
  payrollPeriodExclusions,
  payrollPeriods,
  payrollProcessingLogs,
  payrollSettings,
  payrollTaxRules,
  payrollTaxSlabs,
  pessiEmployeeMonthlyContributions,
  pessiEmployerMonthlyContributions,
  pessiRules,
  salaryAdvances,
  salaryComponents,
  salarySlips,
  salaryStructureComponents,
  salaryStructures,
} from '../db/schema.ts';
import {
  calculateSingleEmployeeFuel,
  type EmployeeFuelResult,
  upsertEmployeeFuelCalculation,
} from './fuelAllowanceEngine.ts';
import {
  resolveEmployeeLastWorkingDate,
  resolveUnloggedPeriodOffAndHolidays,
} from './attendanceEngine.ts';
import { summarizePayrollAttendance } from './attendanceHalfDayHelper.ts';
import {
  isFuelComponentRef,
} from './fuelAllowanceHelper.ts';
import {
  computeEmployeeIncomeTax,
  computeTaxOnAnnualizedIncome,
  selectApplicableTaxRule,
  type TaxRuleDefinition,
} from './incomeTaxHelper.ts';
import {
  calculateAttendanceAndLwpDeductions,
  type EarningComponentProrationInput,
  reconcilePackageAndProrationBases,
} from './payrollProrationHelper.ts';
import { capPayrollLoanDeduction, roundLoanAmount } from './loanScheduleHelper.ts';
import {
  classifyManualDeductionAdjustment,
  classifyManualEarningAdjustment,
  isTaxComponentRef,
} from '../utils/payrollComponentColumns.ts';

export interface ProcessPayrollOptions {
  payrollPeriodId: string;
  employeeId?: string; // If single employee recalculation
  processedByUserId?: string;
}

export interface PayrollCalculationBreakdown {
  payrollPeriodId?: string;
  employeeId: string;
  employeeCode?: string;
  fullName?: string;
  paymentMethod?: string;
  currency?: string;
  paymentFrequency?: string;
  calendarDays?: number;
  lateArrivalsCount?: number;
  halfDaysCount?: number;
  basicSalary: number;
  allowancesTotal: number;
  hraAllowance: number;
  medicalAllowance: number;
  conveyanceAllowance: number;
  utilityAllowance: number;
  specialAllowance: number;
  otherAllowances: number;
  fuelAllowance: number;
  grossSalary: number;
  earnedGrossSalary: number;
  overtimeNormalHours: number;
  overtimeRestHours: number;
  overtimeHolidayHours: number;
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
  taxableIncomeBeforeExemption: number;
  approvedTaxExemptAmount: number;
  finalTaxableIncome: number;
  cashSalaryAllocation: number;
  cashSalaryPayable: number;
  bankTransferPayable: number;
  totalSalaryPaid: number;
  paymentReconciliationStatus: 'RECONCILED' | 'ALLOCATION_EXCEEDS_NET' | 'UNALLOCATED';
  taxExemptionAudit: string;
  eobiEmployerAmount: number;
  pessiEmployerAmount: number;
  otherEmployerCost?: number;
  totalEmployerCost: number;
  workedDays: number;
  paidLeaves: number;
  lwpDays: number;
  absentDays: number;
  totalDays: number;
  workingDays: number;
  fuelCalculation?: EmployeeFuelResult | null;
  isNegativeSalary: boolean;
  exceptionFlags: string[];
  components: Array<{
    componentId?: string;
    componentCode: string;
    componentName: string;
    componentType: 'EARNING' | 'DEDUCTION' | 'EMPLOYER_CONTRIBUTION';
    calculationBasis?: string;
    quantity: number;
    rate: number;
    amount: number;
    sourceModule: string;
    sourceRecordId?: string;
    calculationExplanation: string;
  }>;
}

/**
 * Corporate Payroll Rounding Rule:
 * Round off all payroll figures to nearest whole integer.
 * If decimal part is .49 (or < 0.5), it rounds down to 0.
 * If decimal part is .5 (or >= 0.5), it rounds up to 1.
 */
export const roundPayrollFigure = (val: number | string | undefined | null): number => {
  const n = Number(val);
  if (isNaN(n) || !isFinite(n)) return 0;
  return Math.round(n);
};

/**
 * Calculates progressive Pakistan Income Tax on annualized taxable income
 */
export async function calculateTaxOnAnnualizedIncome(
  annualized: number,
  taxRuleIdOrDate?: string
): Promise<{
  annualTax: number;
  slabApplied: string;
  effectiveRatePct: number;
  ruleUsed?: { id: string; taxYearCode: string; description: string | null };
}> {
  if (annualized <= 0) {
    return { annualTax: 0, slabApplied: 'Zero income', effectiveRatePct: 0 };
  }

  const allRules = await db
    .select()
    .from(payrollTaxRules)
    .orderBy(desc(payrollTaxRules.startDate));
  const allSlabs = allRules.length > 0
    ? await db.select().from(payrollTaxSlabs).orderBy(payrollTaxSlabs.slabOrder)
    : [];

  const ruleDefs: TaxRuleDefinition[] = allRules.map((r) => ({
    id: r.id,
    taxYearCode: r.taxYearCode,
    description: r.description,
    startDate: String(r.startDate),
    endDate: String(r.endDate),
    isActive: Boolean(r.isActive),
    slabs: allSlabs.filter((s) => s.taxRuleId === r.id),
  }));

  const matchedRule = selectApplicableTaxRule(ruleDefs, taxRuleIdOrDate);

  return computeTaxOnAnnualizedIncome(
    annualized,
    matchedRule?.slabs,
    matchedRule
      ? {
          id: matchedRule.id,
          taxYearCode: matchedRule.taxYearCode,
          description: matchedRule.description ?? null,
        }
      : undefined
  );
}

/**
 * Calculates progressive Pakistan Income Tax on annualized taxable monthly income
 */
export async function calculateMonthlyIncomeTax(
  monthlyTaxableIncome: number,
  taxRuleIdOrDate?: string
): Promise<{
  annualTax: number;
  monthlyTax: number;
  slabApplied: string;
  effectiveRatePct: number;
  ruleUsed?: { id: string; taxYearCode: string; description: string | null };
}> {
  if (monthlyTaxableIncome <= 0) {
    return { annualTax: 0, monthlyTax: 0, slabApplied: 'Zero income', effectiveRatePct: 0 };
  }

  const annualized = monthlyTaxableIncome * 12;
  const res = await calculateTaxOnAnnualizedIncome(annualized, taxRuleIdOrDate);
  return {
    annualTax: res.annualTax,
    monthlyTax: roundPayrollFigure(res.annualTax / 12),
    slabApplied: res.slabApplied,
    effectiveRatePct: res.effectiveRatePct,
    ruleUsed: res.ruleUsed,
  };
}

/**
 * Calculates EOBI employee and employer contribution based on active EOBI rules
 */
export async function calculateEobiContribution(basicSalary: number): Promise<{
  employeeAmount: number;
  employerAmount: number;
  baseUsed: number;
}> {
  const [rule] = await db
    .select()
    .from(eobiRules)
    .where(eq(eobiRules.isActive, true))
    .limit(1);

  const minWage = rule ? Number(rule.minWageBase) : 37000;
  const empRate = rule ? Number(rule.employeeRatePct) / 100 : 0.01;
  const emplyrRate = rule ? Number(rule.employerRatePct) / 100 : 0.05;

  // EOBI in Pakistan is statutory calculated on Government minimum wage floor
  const base = minWage;
  const employeeAmount = roundPayrollFigure(base * empRate); // Rs. 370
  const employerAmount = roundPayrollFigure(base * emplyrRate); // Rs. 1,850

  return {
    employeeAmount,
    employerAmount,
    baseUsed: base,
  };
}

/**
 * Calculates Social Security (PESSI) employer contribution
 */
export async function calculatePessiContribution(grossSalary: number): Promise<{
  employerAmount: number;
  isEligible: boolean;
  baseUsed: number;
}> {
  const [rule] = await db
    .select()
    .from(pessiRules)
    .where(eq(pessiRules.isActive, true))
    .limit(1);

  const wageCeiling = rule ? Number(rule.wageCeilingAmount) : 37000;
  const emplyrRate = rule ? Number(rule.employerRatePct) / 100 : 0.06;

  // In Pakistan, PESSI applies if employee gross wage is at or below wage ceiling (usually minimum wage)
  if (grossSalary <= wageCeiling) {
    const employerAmount = roundPayrollFigure(grossSalary * emplyrRate);
    return { employerAmount, isEligible: true, baseUsed: grossSalary };
  }

  return { employerAmount: 0, isEligible: false, baseUsed: 0 };
}

/**
 * Helper to determine if a salary component represents an income tax deduction
 */
export const isTaxDeductionComponent = (comp: {
  componentCode?: string | null;
  componentName?: string | null;
  componentType?: string | null;
  calculationMethod?: string | null;
}) => {
  if (!comp) return false;
  const code = (comp.componentCode || '').toUpperCase().trim();
  const type = (comp.componentType || '').toUpperCase().trim();

  // Must be a deduction
  if (type !== 'DEDUCTION') return false;

  return (
    isTaxComponentRef(comp) ||
    (code.includes('TAX') && (comp.calculationMethod === 'FORMULA' || comp.calculationMethod === 'AUTOMATED'))
  );
};

/**
 * Resolves effective disbursement method, falling back to Employee Master when
 * a bulk-imported compensation record still holds default ONLINE_TRANSFER with 0 cash allocation.
 */
export function resolveEffectivePaymentMethod(
  compensation?: {
    paymentMethod?: string | null;
    cashSalaryAllocation?: string | number | null;
    remarks?: string | null;
  } | null,
  employee?: {
    salaryPaymentMethod?: string | null;
  } | null
): 'CASH' | 'CROSS_CHEQUE' | 'SPLIT' | 'ONLINE_TRANSFER' {
  const cashAlloc = roundPayrollFigure(Number(compensation?.cashSalaryAllocation || 0));
  const rawCompMethod = (compensation?.paymentMethod || '').toUpperCase().trim();
  const rawEmpMethod = (employee?.salaryPaymentMethod || '').toUpperCase().trim();
  const isDefaultedImport =
    rawCompMethod === 'ONLINE_TRANSFER' &&
    cashAlloc === 0 &&
    (compensation?.remarks || '').startsWith('Imported via Bulk Data Uploader') &&
    (rawEmpMethod === 'CASH' || rawEmpMethod === 'CROSS_CHEQUE');

  const rawMethod = (isDefaultedImport ? rawEmpMethod : (rawCompMethod || rawEmpMethod || 'ONLINE_TRANSFER')).toUpperCase();

  if (rawMethod === 'CASH') return 'CASH';
  if (rawMethod === 'CROSS_CHEQUE') return 'CROSS_CHEQUE';
  if (cashAlloc > 0 || rawMethod === 'SPLIT') return 'SPLIT';
  return 'ONLINE_TRANSFER';
}

/**
 * Executes payroll calculation for an individual employee within a given period
 */
export async function calculateEmployeePayroll(
  employeeId: string,
  periodId: string
): Promise<PayrollCalculationBreakdown> {
  const [period] = await db
    .select()
    .from(payrollPeriods)
    .where(eq(payrollPeriods.id, periodId));

  if (!period) throw new Error('Payroll Period not found');

  const [employee] = await db
    .select()
    .from(employees)
    .where(eq(employees.id, employeeId));

  if (!employee) throw new Error(`Employee ${employeeId} not found`);

  // Enforce Joining Date Eligibility: employees who joined after the period ended are excluded
  const pEndStr = String(period.endDate).substring(0, 10);
  const empJoinCheckStr = employee.joiningDate ? String(employee.joiningDate).substring(0, 10) : null;
  if (empJoinCheckStr && empJoinCheckStr > pEndStr) {
    throw new Error(
      `Employee ${employee.fullName} (${employee.employeeId}) joined on ${empJoinCheckStr}, which is after payroll period "${period.periodName}" end date (${pEndStr}).`
    );
  }

  // 1. Fetch Company Settings
  const [settings] = await db
    .select()
    .from(payrollSettings)
    .where(eq(payrollSettings.companyId, period.companyId));

  const lwpFormula = settings?.lwpDeductionFormula || 'CALENDAR_DAYS';
  const otNormalMult = settings ? Number(settings.overtimeNormalMultiplier) : 1.5;
  const otRestMult = settings ? Number(settings.overtimeRestDayMultiplier) : 2.0;
  const otHolMult = settings ? Number(settings.overtimeHolidayMultiplier) : 2.5;
  const otBaseType = settings?.overtimeBaseComponent || 'GROSS_SALARY';

  // 2. Fetch Effective Compensation Record
  let [compensation] = await db
    .select()
    .from(employeeCompensation)
    .where(
      and(
        eq(employeeCompensation.employeeId, employeeId),
        eq(employeeCompensation.isCurrent, true),
        eq(employeeCompensation.status, 'ACTIVE')
      )
    );

  if (!compensation) {
    // Try to find any active or most recent compensation record as fallback
    const [fallbackComp] = await db
      .select()
      .from(employeeCompensation)
      .where(eq(employeeCompensation.employeeId, employeeId))
      .orderBy(desc(employeeCompensation.createdAt))
      .limit(1);

    if (fallbackComp) {
      compensation = fallbackComp;
    }
  }

  const hasCompensation = !!compensation;
  const recordedGrossSalary = hasCompensation ? Number(compensation.grossSalary) : 0;
  let basicSalary = hasCompensation ? Number(compensation.basicSalary) : 0;

  // Retrieve all configured salary components for reference (prefer period.companyId)
  const allSalaryComponents = await db.select().from(salaryComponents);
  const companySalaryComponents = allSalaryComponents.filter((c) => c.companyId === period.companyId);
  const scopedSalaryComponents = companySalaryComponents.length > 0 ? companySalaryComponents : allSalaryComponents;
  const getSalaryComponent = (code: string) => {
    const upper = code.toUpperCase().trim();
    return (
      scopedSalaryComponents.find((c) => String(c.componentCode || '').toUpperCase().trim() === upper) ||
      allSalaryComponents.find((c) => String(c.componentCode || '').toUpperCase().trim() === upper)
    );
  };

  // Load structure components if compensation has a salaryStructureId, or fallback to grade structure
  let activeSalaryStructureId = compensation?.salaryStructureId;
  if (!activeSalaryStructureId && period.companyId) {
    if (employee.gradeId) {
      const [gradeStruct] = await db
        .select({ id: salaryStructures.id })
        .from(salaryStructures)
        .where(
          and(
            eq(salaryStructures.companyId, period.companyId),
            eq(salaryStructures.gradeId, employee.gradeId),
            eq(salaryStructures.status, 'ACTIVE')
          )
        )
        .limit(1);
      if (gradeStruct) activeSalaryStructureId = gradeStruct.id;
    }
  }

  const structComps = activeSalaryStructureId
    ? await db
        .select({
          structureComp: salaryStructureComponents,
          comp: salaryComponents,
        })
        .from(salaryStructureComponents)
        .innerJoin(salaryComponents, eq(salaryStructureComponents.componentId, salaryComponents.id))
        .where(eq(salaryStructureComponents.salaryStructureId, activeSalaryStructureId))
        .orderBy(salaryStructureComponents.sortOrder)
    : [];

  // If basicSalary was unconfigured or invalid, calculate from structure's BASIC definition
  const basicStructComp = structComps.find((sc) => sc.comp.componentCode === 'BASIC');
  if ((basicSalary <= 0 || (basicSalary < 100 && recordedGrossSalary > 5000)) && basicStructComp && recordedGrossSalary > 0) {
    const defVal = Number(basicStructComp.structureComp.defaultValue || 0);
    if (basicStructComp.structureComp.calculationType === 'PERCENTAGE_OF_GROSS') {
      basicSalary = roundPayrollFigure((recordedGrossSalary * defVal) / 100);
    } else if (basicStructComp.structureComp.calculationType === 'FIXED') {
      basicSalary = roundPayrollFigure(defVal);
    }
  } else if (basicSalary <= 0 && recordedGrossSalary > 0) {
    basicSalary = roundPayrollFigure(recordedGrossSalary * 0.6);
  } else {
    basicSalary = roundPayrollFigure(basicSalary);
  }

  let allowancesTotal = Math.max(0, roundPayrollFigure(recordedGrossSalary - basicSalary));

  const componentsList: PayrollCalculationBreakdown['components'] = [];
  const exceptionFlags: string[] = [];

  if (!hasCompensation) {
    exceptionFlags.push('MISSING_ACTIVE_COMPENSATION');
  } else {
    // Add Base Contracted Basic Salary
    componentsList.push({
      componentCode: 'BASIC',
      componentName: 'Basic Salary',
      componentType: 'EARNING',
      quantity: 1,
      rate: basicSalary,
      amount: basicSalary,
      sourceModule: 'COMPENSATION',
      sourceRecordId: compensation.id,
      calculationExplanation: 'Base contracted salary from Employee Compensation record',
    });
  }

  // Itemize breakdown allowances from employeeSalaryComponents if present
  const assignedComponents = hasCompensation
    ? await db
        .select({
          link: employeeSalaryComponents,
          comp: salaryComponents,
        })
        .from(employeeSalaryComponents)
        .innerJoin(salaryComponents, eq(employeeSalaryComponents.componentId, salaryComponents.id))
        .where(
          and(
            eq(employeeSalaryComponents.compensationId, compensation.id),
            eq(employeeSalaryComponents.isActive, true)
          )
        )
    : [];

  let recurringTaxableAllowances = 0;
  let nonRecurringTaxableAllowances = 0;
  let nonTaxableAllowances = 0;
  let recurringTaxableOutsideGross = 0;
  let nonRecurringTaxableOutsideGross = 0;
  const earningProrationInputs: EarningComponentProrationInput[] = [];

  // Check whether income tax deduction is assigned in the employee's assigned salary structure (or assigned components)
  const hasTaxInSalaryStructure = structComps.some((sc) => isTaxDeductionComponent(sc.comp));
  const hasTaxInCustomComponents = assignedComponents.some((ac) => isTaxDeductionComponent(ac.comp));
  const isTaxDeductionAssigned = hasTaxInSalaryStructure || hasTaxInCustomComponents;

  let sumAllowances = 0;

  if (assignedComponents.length > 0) {
    for (const item of assignedComponents) {
      if (item.comp.componentCode !== 'BASIC' && item.comp.componentType === 'EARNING') {
        const amt = roundPayrollFigure(Number(item.link.amount));
        if (amt > 0) {
          sumAllowances += amt;
          const isTaxable = item.comp.isTaxable !== false;
          const isRecurring = item.comp.isRecurring !== false;
          const includedInGross = item.comp.inGrossSalary !== false;
          const effectiveIsProratable =
            item.link.isProratable !== null && item.link.isProratable !== undefined
              ? Boolean(item.link.isProratable)
              : item.comp.isProratable !== false;

          if (isTaxable) {
            if (isRecurring) {
              recurringTaxableAllowances += amt;
              if (!includedInGross) recurringTaxableOutsideGross += amt;
            } else {
              nonRecurringTaxableAllowances += amt;
              if (!includedInGross) nonRecurringTaxableOutsideGross += amt;
            }
          } else {
            nonTaxableAllowances += amt;
          }

          earningProrationInputs.push({
            componentCode: item.comp.componentCode,
            componentName: item.comp.componentName,
            amount: amt,
            inGrossSalary: item.comp.inGrossSalary,
            isTaxable,
            isRecurring,
            isProratable: effectiveIsProratable,
          });

          componentsList.push({
            componentId: item.comp.id,
            componentCode: item.comp.componentCode,
            componentName: item.comp.componentName,
            componentType: 'EARNING',
            quantity: 1,
            rate: amt,
            amount: amt,
            sourceModule: 'COMPENSATION',
            sourceRecordId: item.link.id,
            calculationExplanation: `${isRecurring ? 'Recurring' : 'One-time'} allowance (${item.comp.componentName}) [${isTaxable ? 'Taxable' : 'Tax-Exempt'}] [${effectiveIsProratable ? 'Working-Days Linked' : 'Fixed Full Pay — Not Linked to Working Days'}]`,
          });
        }
      }
    }
  }

  // If no custom assigned allowances were found, load structure earnings strictly from structComps
  if (sumAllowances === 0 && structComps.length > 0) {
    for (const sc of structComps) {
      if (sc.comp.componentCode !== 'BASIC' && sc.comp.componentType === 'EARNING') {
        let compAmt = 0;
        const defVal = Number(sc.structureComp.defaultValue || 0);
        let calcType = sc.structureComp.calculationType;
        if (sc.comp.calculationMethod === 'FIXED' || defVal > 100) {
          calcType = 'FIXED';
        }
        if (calcType === 'PERCENTAGE_OF_BASIC') {
          compAmt = roundPayrollFigure((basicSalary * defVal) / 100);
        } else if (calcType === 'PERCENTAGE_OF_GROSS') {
          compAmt = roundPayrollFigure((recordedGrossSalary * defVal) / 100);
        } else {
          compAmt = roundPayrollFigure(defVal);
        }

        if (compAmt > 0) {
          sumAllowances += compAmt;
          const isTaxable = sc.comp.isTaxable !== false;
          const isRecurring = sc.comp.isRecurring !== false;
          const includedInGross = sc.comp.inGrossSalary !== false;
          const effectiveIsProratable = sc.comp.isProratable !== false;
          if (isTaxable) {
            if (isRecurring) {
              recurringTaxableAllowances += compAmt;
              if (!includedInGross) recurringTaxableOutsideGross += compAmt;
            } else {
              nonRecurringTaxableAllowances += compAmt;
              if (!includedInGross) nonRecurringTaxableOutsideGross += compAmt;
            }
          } else {
            nonTaxableAllowances += compAmt;
          }

          earningProrationInputs.push({
            componentCode: sc.comp.componentCode,
            componentName: sc.comp.componentName,
            amount: compAmt,
            inGrossSalary: sc.comp.inGrossSalary,
            isTaxable,
            isRecurring,
            isProratable: effectiveIsProratable,
          });

          componentsList.push({
            componentId: sc.comp.id,
            componentCode: sc.comp.componentCode,
            componentName: sc.comp.componentName,
            componentType: 'EARNING',
            quantity: 1,
            rate: compAmt,
            amount: compAmt,
            sourceModule: 'COMPENSATION',
            sourceRecordId: sc.structureComp.id,
            calculationExplanation: `Structure allowance: ${sc.structureComp.calculationType} ${defVal}% (${sc.comp.componentName}) [${effectiveIsProratable ? 'Working-Days Linked' : 'Fixed Full Pay'}]`,
          });
        }
      }
    }
  }

  // Reconcile effective contractual Gross Salary with itemized gross-includable allowances
  // and isolate working-days-linked (proratable) vs fixed (non-proratable) gross bases
  const reconciledPackage = reconcilePackageAndProrationBases({
    recordedGrossSalary,
    basicSalary,
    earningComponents: earningProrationInputs,
  });
  const grossSalary = reconciledPackage.effectiveGrossSalary;

  // Check if employee has configured structure allowances or custom assigned components
  const hasConfiguredAllowances = assignedComponents.some(
    (item) => item.comp.componentCode !== 'BASIC' && item.comp.componentType === 'EARNING'
  );
  const hasStructureAllowances = structComps.some(
    (sc) => sc.comp.componentCode !== 'BASIC' && sc.comp.componentType === 'EARNING'
  );
  const hasConfiguredComponents = hasConfiguredAllowances || hasStructureAllowances;

  const remainingAllowance = reconciledPackage.remainingAllowance;

  if (remainingAllowance > 0) {
    if (hasConfiguredComponents) {
      // The employee's salary structure or assigned components are authoritative.
      // Allocate remaining balance ONLY to an existing configured balancing component (e.g. SPEC, SPECIAL, OTHER).
      // NEVER fabricate or inject unconfigured components (e.g. Medical Allowance or Conveyance).
      const specialOrOther = componentsList.find(
        (c) =>
          c.componentType === 'EARNING' &&
          ['SPEC', 'SPECIAL', 'OTHER', 'OTHER_ALLOWANCE', 'SPECIAL_ALLOWANCE'].includes(
            (c.componentCode || '').toUpperCase()
          )
      );

      if (specialOrOther) {
        specialOrOther.amount = roundPayrollFigure(specialOrOther.amount + remainingAllowance);
        specialOrOther.rate = specialOrOther.amount;
        specialOrOther.calculationExplanation += ` (Includes remaining gross balance of PKR ${remainingAllowance})`;
        recurringTaxableAllowances += remainingAllowance;
      }
    } else {
      // If employee has neither a salary structure nor any assigned components:
      // Keep basic as contracted and only record standard general allowance if gross exceeds basic,
      // without fabricating unconfigured Medical or Conveyance.
      const otherComp = getSalaryComponent('OTHER') || getSalaryComponent('SPEC');
      recurringTaxableAllowances += remainingAllowance;
      componentsList.push({
        componentId: otherComp?.id,
        componentCode: otherComp?.componentCode || 'OTHER',
        componentName: otherComp?.componentName || 'Contracted Allowance',
        componentType: 'EARNING',
        quantity: 1,
        rate: remainingAllowance,
        amount: remainingAllowance,
        sourceModule: 'COMPENSATION',
        calculationExplanation: 'Contracted allowance for contracted gross salary balance',
      });
    }
  }

  // Calculate distinct allowance totals for clear individual display (isolating Fuel into its dedicated bucket)
  let hraAllowance = 0;
  let medicalAllowance = 0;
  let conveyanceAllowance = 0;
  let utilityAllowance = 0;
  let specialAllowance = 0;
  let otherAllowances = 0;
  let compFuelAllowanceAmount = 0;

  for (const c of componentsList) {
    if (c.componentType === 'EARNING' && c.componentCode !== 'BASIC') {
      if (isFuelComponentRef(c)) {
        compFuelAllowanceAmount += c.amount;
        continue;
      }
      const codeUpper = (c.componentCode || '').toUpperCase();
      const nameUpper = (c.componentName || '').toUpperCase();
      if (codeUpper === 'HRA' || nameUpper.includes('HOUSE RENT')) {
        hraAllowance += c.amount;
      } else if (codeUpper === 'MED' || nameUpper.includes('MEDICAL')) {
        medicalAllowance += c.amount;
      } else if (codeUpper === 'CONV' || nameUpper.includes('CONVEYANCE')) {
        conveyanceAllowance += c.amount;
      } else if (codeUpper === 'UTIL' || nameUpper.includes('UTILITY')) {
        utilityAllowance += c.amount;
      } else if (codeUpper === 'SPEC' || nameUpper.includes('SPECIAL')) {
        specialAllowance += c.amount;
      } else {
        otherAllowances += c.amount;
      }
    }
  }

  compFuelAllowanceAmount = roundPayrollFigure(compFuelAllowanceAmount);
  hraAllowance = roundPayrollFigure(hraAllowance);
  medicalAllowance = roundPayrollFigure(medicalAllowance);
  conveyanceAllowance = roundPayrollFigure(conveyanceAllowance);
  utilityAllowance = roundPayrollFigure(utilityAllowance);
  specialAllowance = roundPayrollFigure(specialAllowance);
  otherAllowances = roundPayrollFigure(otherAllowances);
  allowancesTotal = roundPayrollFigure(hraAllowance + medicalAllowance + conveyanceAllowance + utilityAllowance + specialAllowance + otherAllowances);

  // 3. Consume Authoritative Attendance Data for Period (Start Date -> End Date)
  const attendanceRecords = await db
    .select()
    .from(dailyAttendance)
    .where(
      and(
        eq(dailyAttendance.employeeId, employeeId),
        gte(dailyAttendance.attendanceDate, period.startDate),
        lte(dailyAttendance.attendanceDate, period.endDate)
      )
    );

  const parseIsoUtc = (iso: string): number => {
    const [y, m, d] = iso.substring(0, 10).split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };

  const pStartStr = String(period.startDate).substring(0, 10);
  const pStartUtc = parseIsoUtc(pStartStr);
  const pEndUtc = parseIsoUtc(pEndStr);
  const calendarDaysInPeriod = Math.max(28, Math.min(31, Math.round((pEndUtc - pStartUtc) / 86400000) + 1));
  const totalPeriodDays = calendarDaysInPeriod || 30; // actual calendar days in period (e.g. 31 for July, 30 for September)
  const standardWorkingDays = totalPeriodDays; // Month's calendar days (31 for July, 30 for September, 28/29 for February)

  // 4. Overtime Entitlement Check
  const isOvertimeEligible = Boolean(employee.isOvertimeEligible || compensation?.isOvertimeEligible);

  const empJoiningDateStr = employee.joiningDate ? String(employee.joiningDate).substring(0, 10) : null;
  const empExitDateStr = await resolveEmployeeLastWorkingDate(employeeId, employee.lastWorkingDate);

  // Deduplicate records by attendanceDate so duplicate rows never double-count days
  const dedupedAttendanceMap = new Map<string, (typeof attendanceRecords)[number]>();
  for (const att of attendanceRecords) {
    const dStr = String(att.attendanceDate).substring(0, 10);
    const existing = dedupedAttendanceMap.get(dStr);
    if (!existing) {
      dedupedAttendanceMap.set(dStr, att);
    } else {
      const attHasWork = Number(att.workedHours || 0) > 0 || Boolean(att.actualIn);
      const extHasWork = Number(existing.workedHours || 0) > 0 || Boolean(existing.actualIn);
      if (attHasWork && !extHasWork) {
        dedupedAttendanceMap.set(dStr, att);
      }
    }
  }

  // 1. Employee joining date & exit proration check (pure UTC math)
  let preJoiningDays = 0;
  let postExitDays = 0;
  if (empJoiningDateStr && empJoiningDateStr > pStartStr) {
    if (empJoiningDateStr > pEndStr) {
      preJoiningDays = totalPeriodDays;
    } else {
      const diffDays = Math.round((parseIsoUtc(empJoiningDateStr) - pStartUtc) / 86400000);
      if (diffDays > 0) {
        preJoiningDays = Math.min(diffDays, totalPeriodDays);
      }
    }
  }
  if (empExitDateStr && empExitDateStr < pEndStr) {
    if (empExitDateStr < pStartStr) {
      postExitDays = totalPeriodDays;
    } else {
      const diffDays = Math.round((pEndUtc - parseIsoUtc(empExitDateStr)) / 86400000);
      if (diffDays > 0) {
        postExitDays = Math.min(diffDays, totalPeriodDays);
      }
    }
  }
  const unEmployedDays = Math.min(preJoiningDays + postExitDays, totalPeriodDays);

  // Resolve Approved Leave Without Pay (LWP) before summarizing attendance so paid vs unpaid half-day leaves never double-deduct
  const unpaidLeaves = await db
    .select({
      app: leaveApplications,
      lt: leaveTypes,
    })
    .from(leaveApplications)
    .innerJoin(leaveTypes, eq(leaveApplications.leaveTypeId, leaveTypes.id))
    .where(
      and(
        eq(leaveApplications.employeeId, employeeId),
        eq(leaveApplications.status, 'APPROVED'),
        eq(leaveTypes.paidOrUnpaid, 'UNPAID'),
        lte(leaveApplications.fromDate, period.endDate),
        gte(leaveApplications.toDate, period.startDate)
      )
    );

  const lwpCapEndStr = empExitDateStr && empExitDateStr < pEndStr ? empExitDateStr : pEndStr;
  const lwpStartStr = empJoiningDateStr && empJoiningDateStr > pStartStr ? empJoiningDateStr : pStartStr;
  const unpaidLeaveUnitsByDate = new Map<string, number>();
  let totalLwpDaysFromLeaves = 0;

  for (const lwp of unpaidLeaves) {
    const appDays = await db
      .select()
      .from(leaveApplicationDays)
      .where(and(eq(leaveApplicationDays.applicationId, lwp.app.id), eq(leaveApplicationDays.isCounted, true)));

    if (appDays.length > 0) {
      for (const dRow of appDays) {
        const dStr = String(dRow.leaveDate).substring(0, 10);
        if (dStr < lwpStartStr || dStr > lwpCapEndStr) continue;
        const unit = dRow.dayType.includes('HALF') ? 0.5 : Number(dRow.leaveUnits || 1);
        unpaidLeaveUnitsByDate.set(dStr, (unpaidLeaveUnitsByDate.get(dStr) || 0) + unit);
        totalLwpDaysFromLeaves += unit;
      }
    } else {
      const fromStr = String(lwp.app.fromDate).substring(0, 10);
      const toStr = String(lwp.app.toDate).substring(0, 10);
      if (empExitDateStr && fromStr > empExitDateStr) continue;
      const effFrom = fromStr < lwpStartStr ? lwpStartStr : fromStr;
      const effTo = toStr > lwpCapEndStr ? lwpCapEndStr : toStr;
      if (effFrom <= effTo) {
        if (lwp.app.isHalfDay && effFrom === effTo) {
          unpaidLeaveUnitsByDate.set(effFrom, (unpaidLeaveUnitsByDate.get(effFrom) || 0) + 0.5);
          totalLwpDaysFromLeaves += 0.5;
        } else {
          const spanDays = Math.round((parseIsoUtc(effTo) - parseIsoUtc(effFrom)) / 86400000) + 1;
          const deducted =
            effFrom === fromStr && effTo === toStr
              ? Number(lwp.app.workingDaysDeducted || lwp.app.totalCalendarDays || spanDays)
              : spanDays;
          totalLwpDaysFromLeaves += deducted;
          for (let cur = parseIsoUtc(effFrom); cur <= parseIsoUtc(effTo); cur += 86400000) {
            const dStr = new Date(cur).toISOString().split('T')[0];
            unpaidLeaveUnitsByDate.set(dStr, 1);
          }
        }
      }
    }
  }

  // Attendance Status Verification & Policy Handling
  let activeAttendanceCount = 0;
  for (const [attDateStr, att] of dedupedAttendanceMap.entries()) {
    if (empJoiningDateStr && attDateStr < empJoiningDateStr) continue;
    if (empExitDateStr && attDateStr > empExitDateStr) continue;
    if (att.attendanceStatus === 'NOT_SCHEDULED') continue;
    activeAttendanceCount += 1;
  }

  const hasAttendanceLogs = activeAttendanceCount > 0 || attendanceRecords.length > 0;
  const missingAttendancePolicy = settings?.missingAttendancePolicy || 'ZERO_PAY_ON_MISSING_ATTENDANCE';

  let unloggedWeeklyOffDays = 0;
  let unloggedHolidayDays = 0;
  if (hasAttendanceLogs && lwpStartStr <= lwpCapEndStr) {
    const attendanceDateSet = new Set<string>([
      ...Array.from(dedupedAttendanceMap.entries())
        .filter(([, rec]) => rec.attendanceStatus !== 'NOT_SCHEDULED')
        .map(([dStr]) => dStr),
      ...unpaidLeaveUnitsByDate.keys(),
    ]);
    const unloggedSchedule = await resolveUnloggedPeriodOffAndHolidays({
      employeeId,
      companyId: period.companyId,
      assignedShiftId: employee.shiftId,
      startDateStr: lwpStartStr,
      endDateStr: lwpCapEndStr,
      lastWorkingDate: empExitDateStr,
      recordedDates: attendanceDateSet,
    });
    unloggedWeeklyOffDays = unloggedSchedule.unloggedWeeklyOffDays;
    unloggedHolidayDays = unloggedSchedule.unloggedHolidayDays;
  }

  const explicitUnloggedLwpDays = Array.from(unpaidLeaveUnitsByDate.keys()).filter(
    (dStr) => dStr >= lwpStartStr && dStr <= lwpCapEndStr && !dedupedAttendanceMap.has(dStr)
  ).length;

  const attSummary = summarizePayrollAttendance({
    records: Array.from(dedupedAttendanceMap.values()),
    totalPeriodDays,
    empJoiningDateStr,
    empExitDateStr,
    unEmployedDays,
    unpaidLeaveUnitsByDate,
    explicitUnloggedLwpDays,
    totalLwpDaysFromLeaves,
    isOvertimeEligible,
    hasAttendanceLogs,
    missingAttendancePolicy,
    unloggedWeeklyOffDays,
    unloggedHolidayDays,
  });

  if (!hasAttendanceLogs) {
    exceptionFlags.push('NO_ATTENDANCE_LOGS_FOUND');
    if (missingAttendancePolicy === 'ZERO_PAY_ON_MISSING_ATTENDANCE') {
      exceptionFlags.push('ZERO_PAY_ON_MISSING_ATTENDANCE');
    }
  }

  const workedDays = attSummary.workedDays;
  const paidLeaves = attSummary.paidLeaves;
  const lwpDays = attSummary.lwpDays;
  const absentDays = attSummary.absentDays;
  const lateCount = attSummary.lateCount;
  const halfDaysCount = attSummary.halfDaysCount;
  let otNormalHours = attSummary.otNormalHours;
  let otRestHours = attSummary.otRestHours;
  let otHolidayHours = attSummary.otHolidayHours;

  // 4. Overtime Calculation (traceable to Attendance) - ONLY for overtime entitled employees
  let totalOtAmount = 0;
  let hourlyRate = 0;

  if (isOvertimeEligible) {
    const otBaseSalary = otBaseType === 'BASIC_ONLY' ? basicSalary : grossSalary;
    const otDaysDivisor = totalPeriodDays || 30;
    hourlyRate = otBaseSalary / (otDaysDivisor * 8); // Hourly divisor based on month days

    const otNormalAmount = roundPayrollFigure(otNormalHours * hourlyRate * otNormalMult);
    const otRestAmount = roundPayrollFigure(otRestHours * hourlyRate * otRestMult);
    const otHolidayAmount = roundPayrollFigure(otHolidayHours * hourlyRate * otHolMult);
    totalOtAmount = roundPayrollFigure(otNormalAmount + otRestAmount + otHolidayAmount);

    if (totalOtAmount > 0) {
      componentsList.push({
        componentCode: 'OVERTIME',
        componentName: 'Overtime Payment',
        componentType: 'EARNING',
        quantity: otNormalHours + otRestHours + otHolidayHours,
        rate: roundPayrollFigure(hourlyRate * otNormalMult),
        amount: totalOtAmount,
        sourceModule: 'ATTENDANCE',
        calculationExplanation: `Attendance Overtime: ${otNormalHours}h Normal (@${otNormalMult}x), ${otRestHours}h Rest (@${otRestMult}x), ${otHolidayHours}h Holiday (@${otHolMult}x) on hourly base Rs.${hourlyRate.toFixed(2)}`,
      });
    }
  } else {
    // Non-eligible employees do not accumulate overtime payout or hours
    otNormalHours = 0;
    otRestHours = 0;
    otHolidayHours = 0;
    totalOtAmount = 0;
  }

  let lwpDivisor = totalPeriodDays;
  if (lwpFormula === 'WORKING_DAYS') lwpDivisor = standardWorkingDays;
  else if (lwpFormula === 'CALENDAR_DAYS') lwpDivisor = totalPeriodDays;

  const hasAnyPayableService =
    unEmployedDays < totalPeriodDays &&
    (workedDays > 0 ||
      paidLeaves > 0 ||
      (!hasAttendanceLogs && missingAttendancePolicy === 'ASSUME_FULL_ATTENDANCE'));

  const totalUnworkedAbsentDays = absentDays + unEmployedDays;
  const prorationDeductionResult = calculateAttendanceAndLwpDeductions({
    effectiveGrossSalary: grossSalary,
    proratableGrossSalary: reconciledPackage.proratableGrossSalary,
    nonProratableGrossAllowances: reconciledPackage.nonProratableGrossAllowances,
    totalPeriodDays,
    lwpDivisor,
    totalUnworkedAbsentDays,
    lwpDays,
    hasAnyPayableService,
    proratableNonTaxableAllowances: reconciledPackage.proratableNonTaxableAllowances,
    fixedNonTaxableAllowances: reconciledPackage.fixedNonTaxableAllowances,
    proratableGrossNonRecurringTaxable: reconciledPackage.proratableGrossNonRecurringTaxable,
    fixedGrossNonRecurringTaxable: reconciledPackage.fixedGrossNonRecurringTaxable,
  });

  const perDaySalary = prorationDeductionResult.lwpRate;
  const lwpDeduction = prorationDeductionResult.lwpDeduction;

  if (lwpDeduction > 0) {
    const fixedNote =
      hasAnyPayableService && reconciledPackage.nonProratableGrossAllowances > 0
        ? ` (Fixed non-proratable allowances PKR ${reconciledPackage.nonProratableGrossAllowances.toLocaleString()} excluded & paid in full)`
        : '';
    componentsList.push({
      componentCode: 'LWP_DED',
      componentName: 'Leave Without Pay Deduction',
      componentType: 'DEDUCTION',
      quantity: lwpDays,
      rate: roundPayrollFigure(perDaySalary),
      amount: lwpDeduction,
      sourceModule: 'LEAVE',
      calculationExplanation: `LWP deduction for ${lwpDays} day(s) calculated as PKR ${prorationDeductionResult.lwpBaseSalary.toLocaleString()} / ${lwpDivisor} days (${perDaySalary.toFixed(2)}/day)${fixedNote}`,
    });
  }

  // 6. Attendance Deductions (Unexcused Absence, Pre-joining / Post-LWD proration & Late Penalties)
  let attendanceDeduction = 0;
  let latePenalty = 0;
  if (prorationDeductionResult.absentPenalty > 0) {
    const perDayCalendarRate = prorationDeductionResult.absentRate;
    const absentPenalty = prorationDeductionResult.absentPenalty;
    attendanceDeduction += absentPenalty;
    const isMissingLogsZeroPay = !hasAttendanceLogs && missingAttendancePolicy === 'ZERO_PAY_ON_MISSING_ATTENDANCE';
    const spanParts: string[] = [`${absentDays} absent`];
    if (preJoiningDays > 0) spanParts.push(`${preJoiningDays} pre-joining`);
    if (postExitDays > 0) spanParts.push(`${postExitDays} post-LWD`);
    const fixedNote =
      hasAnyPayableService && reconciledPackage.nonProratableGrossAllowances > 0
        ? ` — fixed allowances PKR ${reconciledPackage.nonProratableGrossAllowances.toLocaleString()} paid in full`
        : '';
    componentsList.push({
      componentCode: 'ABSENT_DED',
      componentName: isMissingLogsZeroPay
        ? 'Missing Attendance Withholding'
        : unEmployedDays > 0
        ? 'Proration / Absence Deduction'
        : 'Unexcused Absence Deduction',
      componentType: 'DEDUCTION',
      quantity: totalUnworkedAbsentDays,
      rate: roundPayrollFigure(perDayCalendarRate),
      amount: absentPenalty,
      sourceModule: 'ATTENDANCE',
      calculationExplanation: isMissingLogsZeroPay
        ? `Zero pay policy enforced: No attendance logs found for employee in period (${totalPeriodDays} days deducted).`
        : `Attendance deduction for ${totalUnworkedAbsentDays} unworked day(s) (${spanParts.join(', ')}) calculated as (PKR ${prorationDeductionResult.absentBaseSalary.toLocaleString()} / ${totalPeriodDays} days) * ${totalUnworkedAbsentDays} days = PKR ${absentPenalty}${fixedNote}`,
    });
  }

  if (lateCount > (settings?.lateDeductionGraceCount || 3)) {
    const penaltyDays = (lateCount - (settings?.lateDeductionGraceCount || 3)) * Number(settings?.lateDeductionFractionOfDay || 0.5);
    latePenalty = roundPayrollFigure(penaltyDays * perDaySalary);
    attendanceDeduction += latePenalty;
    componentsList.push({
      componentCode: 'LATE_DED',
      componentName: 'Late Coming Penalty',
      componentType: 'DEDUCTION',
      quantity: penaltyDays,
      rate: roundPayrollFigure(perDaySalary),
      amount: latePenalty,
      sourceModule: 'ATTENDANCE',
      calculationExplanation: `${lateCount} late arrivals exceeded grace period, resulting in ${penaltyDays} day(s) penalty`,
    });
  }
  attendanceDeduction = roundPayrollFigure(attendanceDeduction);

  // 7. Approved Bonuses, Incentives, Commissions, and Arrears
  const bonuses = await db
    .select()
    .from(payrollBonuses)
    .where(
      and(
        eq(payrollBonuses.companyId, period.companyId),
        or(eq(payrollBonuses.employeeId, employeeId), sql`${payrollBonuses.employeeId} IS NULL`),
        eq(payrollBonuses.status, 'APPROVED')
      )
    );

  let bonusAmount = 0;
  for (const b of bonuses) {
    const bAmt = roundPayrollFigure(Number(b.amount));
    bonusAmount += bAmt;
    componentsList.push({
      componentCode: 'BONUS',
      componentName: b.bonusName || 'Bonus',
      componentType: 'EARNING',
      quantity: 1,
      rate: bAmt,
      amount: bAmt,
      sourceModule: 'BONUS',
      sourceRecordId: b.id,
      calculationExplanation: `Approved ${b.bonusType} Bonus: ${b.reason || 'Management approval'}`,
    });
  }

  const incentives = await db
    .select()
    .from(payrollIncentives)
    .where(
      and(
        eq(payrollIncentives.employeeId, employeeId),
        eq(payrollIncentives.status, 'APPROVED')
      )
    );

  let incentiveAmount = 0;
  for (const inc of incentives) {
    const incAmt = roundPayrollFigure(Number(inc.incentiveAmount));
    incentiveAmount += incAmt;
    componentsList.push({
      componentCode: 'INCENTIVE',
      componentName: inc.incentiveScheme || 'Incentive',
      componentType: 'EARNING',
      quantity: 1,
      rate: incAmt,
      amount: incAmt,
      sourceModule: 'INCENTIVE',
      sourceRecordId: inc.id,
      calculationExplanation: `Performance Incentive: Target ${inc.targetValue}, Achieved ${inc.achievementValue}`,
    });
  }

  const commissions = await db
    .select()
    .from(payrollCommissions)
    .where(
      and(
        eq(payrollCommissions.employeeId, employeeId),
        eq(payrollCommissions.status, 'APPROVED')
      )
    );

  let commissionAmount = 0;
  for (const com of commissions) {
    const comAmt = roundPayrollFigure(Number(com.commissionAmount));
    commissionAmount += comAmt;
    componentsList.push({
      componentCode: 'COMMISSION',
      componentName: `Commission (${com.commissionType})`,
      componentType: 'EARNING',
      quantity: 1,
      rate: comAmt,
      amount: comAmt,
      sourceModule: 'COMMISSION',
      sourceRecordId: com.id,
      calculationExplanation: `Sales Commission: Ref ${com.salesReference || 'N/A'}, Rate ${com.commissionRate}%`,
    });
  }

  const arrears = await db
    .select()
    .from(payrollArrears)
    .where(
      and(
        eq(payrollArrears.employeeId, employeeId),
        eq(payrollArrears.status, 'APPROVED')
      )
    );

  let arrearsAmount = 0;
  for (const arr of arrears) {
    const arrAmt = roundPayrollFigure(Number(arr.arrearAmount));
    arrearsAmount += arrAmt;
    componentsList.push({
      componentCode: 'ARREARS',
      componentName: `Arrears (${arr.arrearType})`,
      componentType: 'EARNING',
      quantity: 1,
      rate: arrAmt,
      amount: arrAmt,
      sourceModule: 'ARREARS',
      sourceRecordId: arr.id,
      calculationExplanation: `Backdated Arrear: ${arr.reason} (Period ${arr.fromDate} to ${arr.toDate})`,
    });
  }

  // 8. Loans & Advances Deductions Integration
  const loanInstallments = await db
    .select()
    .from(payrollLoanDeductions)
    .where(
      and(
        eq(payrollLoanDeductions.employeeId, employeeId),
        eq(payrollLoanDeductions.deductionMonth, period.salaryMonth),
        eq(payrollLoanDeductions.status, 'PENDING')
      )
    );

  let loanDeduction = 0;
  const processedLoanRefs = new Set<string>();

  for (const ln of loanInstallments) {
    const rawLnAmt = roundPayrollFigure(Number(ln.installmentAmount));
    const lnRemaining = Number(ln.remainingBalance ?? rawLnAmt);
    const { deductionAmount: lnAmt, remainingAfter } = capPayrollLoanDeduction({
      scheduledAmount: rawLnAmt,
      remainingLoanBalance: lnRemaining > 0 ? lnRemaining : rawLnAmt,
    });
    if (lnAmt <= 0) continue;
    loanDeduction += lnAmt;
    if (ln.loanReference) processedLoanRefs.add(ln.loanReference);
    componentsList.push({
      componentCode: 'LOAN_DED',
      componentName: `${ln.deductionType === 'SALARY_ADVANCE' ? 'Salary Advance' : 'Company Loan'} Installment`,
      componentType: 'DEDUCTION',
      quantity: 1,
      rate: lnAmt,
      amount: lnAmt,
      sourceModule: 'LOAN_MODULE',
      sourceRecordId: ln.id,
      calculationExplanation: `Installment deduction for Ref: ${ln.loanReference}. Remaining after: Rs.${remainingAfter.toFixed(2)}`,
    });
  }

  // Also query active Loan Schedules from Loans & Advances module (excluding already paid/waived rows and settled loans)
  const activeSchedules = await db
    .select({
      scheduleId: loanRepaymentSchedules.id,
      loanId: employeeLoans.id,
      loanNumber: employeeLoans.loanNumber,
      installmentNumber: loanRepaymentSchedules.installmentNumber,
      totalInstallmentAmount: loanRepaymentSchedules.totalInstallmentAmount,
      totalPaidAmount: loanRepaymentSchedules.totalPaidAmount,
      outstandingAmount: loanRepaymentSchedules.outstandingAmount,
      outstandingBalance: employeeLoans.outstandingBalance,
      loanStatus: employeeLoans.loanStatus,
    })
    .from(loanRepaymentSchedules)
    .innerJoin(employeeLoans, eq(loanRepaymentSchedules.loanId, employeeLoans.id))
    .where(
      and(
        eq(employeeLoans.employeeId, employeeId),
        or(
          eq(loanRepaymentSchedules.dueMonth, period.salaryMonth),
          and(
            gte(loanRepaymentSchedules.dueDate, period.startDate),
            lte(loanRepaymentSchedules.dueDate, period.endDate)
          )
        ),
        inArray(loanRepaymentSchedules.status, ['SCHEDULED', 'DUE', 'PARTIALLY_PAID']),
        eq(employeeLoans.loanStatus, 'ACTIVE'),
        sql`CAST(${employeeLoans.outstandingBalance} AS NUMERIC) > 0`
      )
    );

  const remainingLoanBalTracker = new Map<string, number>();

  for (const sch of activeSchedules) {
    if (processedLoanRefs.has(sch.loanNumber)) continue;

    // Check if there is an approved temporary deduction suspension for this loan and month
    const suspensions = await db
      .select({ id: loanAdjustmentRequests.id, suspensionStartMonth: loanAdjustmentRequests.suspensionStartMonth, suspensionEndMonth: loanAdjustmentRequests.suspensionEndMonth })
      .from(loanAdjustmentRequests)
      .where(
        and(
          eq(loanAdjustmentRequests.loanId, sch.loanId),
          eq(loanAdjustmentRequests.requestType, 'TEMPORARY_SUSPENSION'),
          eq(loanAdjustmentRequests.status, 'APPROVED'),
          lte(loanAdjustmentRequests.suspensionStartMonth, period.salaryMonth),
          gte(loanAdjustmentRequests.suspensionEndMonth, period.salaryMonth)
        )
      );

    if (suspensions.length > 0) {
      // Deduction temporarily suspended
      componentsList.push({
        componentCode: 'LOAN_DED_SUSP',
        componentName: `Loan ${sch.loanNumber} (Suspended)`,
        componentType: 'DEDUCTION',
        quantity: 1,
        rate: 0,
        amount: 0,
        sourceModule: 'LOAN_MODULE',
        sourceRecordId: sch.scheduleId,
        calculationExplanation: `Deduction suspended for month ${period.salaryMonth} per approved suspension request. Installment deferred.`,
      });
      continue;
    }

    const availBalance = remainingLoanBalTracker.has(sch.loanId)
      ? remainingLoanBalTracker.get(sch.loanId)!
      : roundLoanAmount(sch.outstandingBalance);

    const { deductionAmount: cappedAmt, remainingAfter: remAfter } = capPayrollLoanDeduction({
      scheduledAmount: sch.totalInstallmentAmount || 0,
      paidAmount: sch.totalPaidAmount || 0,
      remainingLoanBalance: availBalance,
    });
    const schAmt = roundPayrollFigure(cappedAmt);
    remainingLoanBalTracker.set(sch.loanId, Math.max(0, roundLoanAmount(availBalance - schAmt)));

    if (schAmt > 0) {
      loanDeduction += schAmt;
      componentsList.push({
        componentCode: 'LOAN_DED',
        componentName: `Loan Installment #${sch.installmentNumber} (${sch.loanNumber})`,
        componentType: 'DEDUCTION',
        quantity: 1,
        rate: schAmt,
        amount: schAmt,
        sourceModule: 'LOAN_MODULE',
        sourceRecordId: sch.scheduleId,
        calculationExplanation: `Installment #${sch.installmentNumber} deduction for Loan ${sch.loanNumber}. Outstanding after: Rs.${remAfter.toFixed(2)}`,
      });
    }
  }

  // Also query active Salary Advances scheduled for recovery in this month from Loans & Advances module
  const activeAdvances = await db
    .select({
      id: salaryAdvances.id,
      advanceNumber: salaryAdvances.advanceNumber,
      balanceAmount: salaryAdvances.balanceAmount,
      recoveryMonth: salaryAdvances.recoveryMonth,
      recoveryMethod: salaryAdvances.recoveryMethod,
      installmentsCount: salaryAdvances.installmentsCount,
      status: salaryAdvances.status,
    })
    .from(salaryAdvances)
    .where(
      and(
        eq(salaryAdvances.employeeId, employeeId),
        eq(salaryAdvances.recoveryMonth, period.salaryMonth),
        or(
          eq(salaryAdvances.status, 'DISBURSED'),
          eq(salaryAdvances.status, 'PARTIALLY_RECOVERED')
        ),
        sql`CAST(${salaryAdvances.balanceAmount} AS NUMERIC) > 0`
      )
    );

  for (const adv of activeAdvances) {
    if (processedLoanRefs.has(adv.advanceNumber)) continue;
    const advAmt = roundPayrollFigure(Number(adv.balanceAmount || 0));
    if (advAmt > 0) {
      loanDeduction += advAmt;
      const remAfter = Math.max(0, Number(adv.balanceAmount || 0) - advAmt);
      componentsList.push({
        componentCode: 'SALARY_ADVANCE_DED',
        componentName: `Salary Advance Recovery (${adv.advanceNumber})`,
        componentType: 'DEDUCTION',
        quantity: 1,
        rate: advAmt,
        amount: advAmt,
        sourceModule: 'SALARY_ADVANCE_MODULE',
        sourceRecordId: adv.id,
        calculationExplanation: `Salary Advance deduction for ${adv.advanceNumber}. Balance before: Rs.${adv.balanceAmount}. Outstanding after: Rs.${remAfter.toFixed(2)}`,
      });
    }
  }

  // 9. Manual Authorized Payroll Adjustments (Exact Component / Deduction Tracking)
  const adjustments = await db
    .select({
      adj: payrollAdjustments,
      comp: salaryComponents,
    })
    .from(payrollAdjustments)
    .leftJoin(salaryComponents, eq(payrollAdjustments.componentId, salaryComponents.id))
    .where(
      and(
        eq(payrollAdjustments.employeeId, employeeId),
        eq(payrollAdjustments.payrollPeriodId, periodId),
        eq(payrollAdjustments.status, 'APPROVED')
      )
    );

  let otherEarnings = 0;
  let otherDeductions = 0;
  let manualTaxAdjustment = 0;
  let nonTaxableManualEarnings = 0;

  for (const item of adjustments) {
    const adj = item.adj;
    const comp = item.comp;
    const adjAmt = roundPayrollFigure(Number(adj.amount));

    if (adj.adjustmentType === 'EARNING') {
      const bucket = classifyManualEarningAdjustment({
        componentCode: comp?.componentCode,
        componentName: comp?.componentName,
      });
      if (bucket === 'OVERTIME') {
        totalOtAmount = roundPayrollFigure(totalOtAmount + adjAmt);
      } else {
        otherEarnings += adjAmt;
      }
      if (comp && comp.isTaxable === false) {
        nonTaxableManualEarnings += adjAmt;
      }
      const compCode = comp?.componentCode || 'ADJ_EARN';
      const compName = comp?.componentName || 'Adjustment Allowance (Credit)';
      componentsList.push({
        componentId: comp?.id,
        componentCode: compCode,
        componentName: compName,
        componentType: 'EARNING',
        quantity: 1,
        rate: adjAmt,
        amount: adjAmt,
        sourceModule: 'MANUAL_ADJUSTMENT',
        sourceRecordId: adj.id,
        calculationExplanation: `${compName}: ${adj.reason}`,
      });
    } else {
      const dedBucket = classifyManualDeductionAdjustment({
        componentCode: comp?.componentCode,
        componentName: comp?.componentName,
      });
      if (dedBucket === 'INCOME_TAX') {
        manualTaxAdjustment += adjAmt;
        const compCode = comp?.componentCode || 'TAX';
        const compName = comp?.componentName || 'Income Tax (Manual Adjustment)';
        componentsList.push({
          componentId: comp?.id,
          componentCode: compCode,
          componentName: compName,
          componentType: 'DEDUCTION',
          quantity: 1,
          rate: adjAmt,
          amount: adjAmt,
          sourceModule: 'MANUAL_ADJUSTMENT',
          sourceRecordId: adj.id,
          calculationExplanation: `${compName} (Manual Adjustment): ${adj.reason}`,
        });
      } else {
        otherDeductions += adjAmt;
        const compCode = comp?.componentCode || 'ADJ_DED';
        const compName = comp?.componentName || 'Adjustment Deduction (Debit)';
        componentsList.push({
          componentId: comp?.id,
          componentCode: compCode,
          componentName: compName,
          componentType: 'DEDUCTION',
          quantity: 1,
          rate: adjAmt,
          amount: adjAmt,
          sourceModule: 'MANUAL_ADJUSTMENT',
          sourceRecordId: adj.id,
          calculationExplanation: `${compName}: ${adj.reason}`,
        });
      }
    }
  }

  // 9B. Fuel Allowance Calculation Based on Fuel Allocation, Monthly Rate, and Attendance
  let moduleFuelAllowanceAmount = 0;
  let isModuleFuelTaxable = true;
  let isModuleFuelRecurring = true;
  let fuelCalculationResult: EmployeeFuelResult | null = null;
  try {
    const fuelRes = await calculateSingleEmployeeFuel(employeeId, periodId);
    fuelCalculationResult = fuelRes;
    if (fuelRes && fuelRes.autoIncludeInPayroll && fuelRes.finalPayableAllowance > 0) {
      moduleFuelAllowanceAmount = roundPayrollFigure(fuelRes.finalPayableAllowance);
      // Resolve company-scoped FUEL_ALLOWANCE / FUEL / FUEL_ALW salary component definition
      const fuelComp =
        scopedSalaryComponents.find((c) => isFuelComponentRef(c)) ||
        allSalaryComponents.find((c) => isFuelComponentRef(c));

      isModuleFuelTaxable = fuelComp ? fuelComp.isTaxable !== false : true;
      isModuleFuelRecurring = fuelComp ? fuelComp.isRecurring !== false : true;

      if (isModuleFuelTaxable) {
        if (isModuleFuelRecurring) {
          recurringTaxableAllowances += moduleFuelAllowanceAmount;
        } else {
          nonRecurringTaxableAllowances += moduleFuelAllowanceAmount;
        }
      } else {
        nonTaxableAllowances += moduleFuelAllowanceAmount;
      }

      componentsList.push({
        componentId: fuelComp?.id,
        componentCode: fuelComp?.componentCode || 'FUEL_ALLOWANCE',
        componentName: fuelComp?.componentName || 'Fuel Allowance',
        componentType: 'EARNING',
        calculationBasis: `${fuelRes.allocatedLitres}L @ Rs.${fuelRes.ratePerLitre} (${fuelRes.eligiblePayableDays}/${fuelRes.calendarDays} days)`,
        quantity: fuelRes.allocatedLitres,
        rate: roundPayrollFigure(fuelRes.ratePerLitre),
        amount: moduleFuelAllowanceAmount,
        sourceModule: 'FUEL_ALLOWANCE',
        sourceRecordId: fuelRes.fuelAllocationId,
        calculationExplanation: `Fuel Allowance: ${fuelRes.explanation} [${isModuleFuelRecurring ? 'Recurring' : 'Non-recurring'}, ${isModuleFuelTaxable ? 'Taxable' : 'Tax-Exempt'}]`,
      });

      if (fuelRes.calculationStatus === 'FLAGGED_FOR_REVIEW' && fuelRes.flagReason) {
        const isAttendanceWarning =
          fuelRes.flagReason.startsWith('NO_ATTENDANCE_LOGS') ||
          fuelRes.flagReason.startsWith('ZERO_PAY_ON_MISSING_ATTENDANCE');
        if (!isAttendanceWarning) {
          exceptionFlags.push(`FUEL_RATE_WARNING: ${fuelRes.flagReason}`);
        }
      }
    }
  } catch (fuelErr: any) {
    console.warn(`[FuelCalculation] Error calculating fuel allowance for employee ${employeeId}:`, fuelErr?.message || fuelErr);
    exceptionFlags.push(`FUEL_CALCULATION_ERROR: ${fuelErr?.message || 'Unexpected fuel calculation error'}`);
  }

  const fuelAllowanceAmount = roundPayrollFigure(compFuelAllowanceAmount + moduleFuelAllowanceAmount);

  // 10. Calculate Gross & Total Earnings (Round off all figures: .49 -> 0, .5 -> 1)
  const totalEarnings = roundPayrollFigure(
    basicSalary + allowancesTotal + totalOtAmount + bonusAmount + incentiveAmount + commissionAmount + arrearsAmount + otherEarnings + fuelAllowanceAmount
  );

  // 11. Tax Calculation on Post-Working Days Earned Gross Salary Basis
  // In Pakistan income tax law (ITO 2001 Section 12 & Section 149):
  // Tax MUST be calculated on the amount which comes AFTER working days calculation (Earned Gross Salary),
  // NOT on the theoretical unadjusted direct gross salary!
  const earnedGrossSalary = Math.max(0, roundPayrollFigure(grossSalary - attendanceDeduction - lwpDeduction));

  // Compensation non-taxable allowances already included in grossSalary
  const proratedNonTaxable = roundPayrollFigure(prorationDeductionResult.proratedNonTaxableAllowances);

  // Incorporate module-calculated Fuel Allowance cleanly into recurring/one-off taxable bases
  // without allowing tax-exempt fuel to artificially deduct from Basic/Gross taxable salary
  const nonModuleOneOffEarnings = Math.max(
    0,
    roundPayrollFigure(totalOtAmount + bonusAmount + incentiveAmount + commissionAmount + arrearsAmount + otherEarnings)
  );

  const cashSalaryAlloc = hasCompensation ? roundPayrollFigure(Number(compensation.cashSalaryAllocation || 0)) : 0;
  const configuredTaxExemptCash = hasCompensation ? roundPayrollFigure(Number(compensation.taxExemptCashAllocation || 0)) : 0;
  const isTaxExemptApproved = hasCompensation ? Boolean(compensation.isTaxExemptionApproved) : false;
  const taxExemptApprovalRef = hasCompensation ? (compensation.taxExemptionApprovalRef || null) : null;
  const taxExemptLegalBasis = hasCompensation ? (compensation.taxExemptionLegalBasis || null) : null;

  const resolvedPaymentMethod = resolveEffectivePaymentMethod(compensation, employee);
  const exemptCashByPolicy = settings?.exemptCashSalaryFromIncomeTax !== false;
  const isCashTaxExemptedByPolicy = exemptCashByPolicy && resolvedPaymentMethod === 'CASH';

  // Determine effective tax-exempt cash allocation when not already 100% exempted by the Cash policy rule:
  // - SPLIT: use configuredTaxExemptCash if > 0, otherwise cashSalaryAlloc
  // - CASH (only reached if company explicitly disabled exemptCashSalaryFromIncomeTax): require explicit approval ref if overriding
  // - ONLINE_TRANSFER / CROSS_CHEQUE: use configuredTaxExemptCash if explicitly set
  const effectiveCashExemption =
    resolvedPaymentMethod === 'SPLIT'
      ? (configuredTaxExemptCash > 0 ? configuredTaxExemptCash : (cashSalaryAlloc > 0 ? cashSalaryAlloc : 0))
      : resolvedPaymentMethod === 'CASH'
      ? (configuredTaxExemptCash > 0 && Boolean(taxExemptApprovalRef) ? configuredTaxExemptCash : 0)
      : (configuredTaxExemptCash > 0 ? configuredTaxExemptCash : 0);

  const allTaxRulesRows = await db
    .select()
    .from(payrollTaxRules)
    .orderBy(desc(payrollTaxRules.startDate));
  const allTaxSlabsRows = allTaxRulesRows.length > 0
    ? await db.select().from(payrollTaxSlabs).orderBy(payrollTaxSlabs.slabOrder)
    : [];
  const taxRuleDefs: TaxRuleDefinition[] = allTaxRulesRows.map((r) => ({
    id: r.id,
    taxYearCode: r.taxYearCode,
    description: r.description,
    startDate: String(r.startDate),
    endDate: String(r.endDate),
    isActive: Boolean(r.isActive),
    slabs: allTaxSlabsRows.filter((s) => s.taxRuleId === r.id),
  }));

  const taxResult = computeEmployeeIncomeTax({
    earnedGrossSalary,
    proratedGrossNonTaxableAllowances: proratedNonTaxable,
    earnedGrossNonRecurringTaxable: roundPayrollFigure(prorationDeductionResult.earnedGrossNonRecurringTaxable),
    recurringTaxableOutsideGross,
    nonRecurringTaxableOutsideGross,
    nonModuleOneOffEarnings,
    nonTaxableManualEarnings,
    moduleFuelAllowanceAmount,
    isFuelTaxable: isModuleFuelTaxable,
    isFuelRecurring: isModuleFuelRecurring,
    enableIncomeTax: settings?.enableIncomeTax !== false,
    isCashTaxExemptedByPolicy,
    effectiveCashExemption,
    taxExemptApprovalRef,
    manualTaxAdjustment,
    taxRuleIdOrDate: period.startDate,
    rules: taxRuleDefs,
  });

  const baseRecurringMonthlyTaxable = taxResult.baseRecurringMonthlyTaxable;
  const oneOffTaxableAdditions = taxResult.oneOffTaxableAdditions;
  const taxableIncomeBeforeExemption = taxResult.taxableIncomeBeforeExemption;
  const approvedTaxExemptAmount = taxResult.approvedTaxExemptAmount;
  const finalTaxableIncome = taxResult.finalTaxableIncome;
  const taxExemptionAudit = taxResult.taxExemptionAudit;

  if (taxResult.formulaTax > 0) {
    const taxCompRecord = allSalaryComponents.find((c) => isTaxDeductionComponent(c));
    const taxCompId = taxCompRecord?.id || undefined;
    componentsList.push({
      componentId: taxCompId,
      componentCode: 'TAX',
      componentName: 'Income Tax (FBR Withholding)',
      componentType: 'DEDUCTION',
      quantity: 1,
      rate: taxResult.formulaTax,
      amount: taxResult.formulaTax,
      sourceModule: 'TAX_ENGINE',
      calculationExplanation:
        taxResult.oneOffTaxableAfterExempt > 0
          ? `Monthly tax Rs.${taxResult.formulaTax.toLocaleString()} computed on post-working days earned gross Rs.${taxResult.baseRecurringMonthlyAfterExempt.toLocaleString()} (Annualized Rs.${taxResult.annualizedRecurring.toLocaleString()}) + One-off Lump Tax: Rs.${taxResult.marginalOneOffTax.toLocaleString()} on non-recurring Rs.${taxResult.oneOffTaxableAfterExempt.toLocaleString()}: ${taxResult.slabApplied}${approvedTaxExemptAmount > 0 ? ` [After Rs.${approvedTaxExemptAmount.toLocaleString()} tax-exempt cash]` : ''}`
          : `Monthly tax computed on post-working days earned gross basis Rs.${taxResult.baseRecurringMonthlyAfterExempt.toLocaleString()} (Annualized Rs.${taxResult.annualizedRecurring.toLocaleString()}): ${taxResult.slabApplied}${approvedTaxExemptAmount > 0 ? ` [After Rs.${approvedTaxExemptAmount.toLocaleString()} tax-exempt cash]` : ''}`,
    });
  }

  // Combine HRMS formula-calculated Income Tax with any manual Income Tax added via Payroll Adjustments
  // without altering salary or gross earnings
  const taxDeduction = taxResult.combinedTaxDeduction;

  // 12. Component-Driven Deductions & Employer Contributions (EOBI, PESSI, PF, Gratuity, etc.)
  let eobiDeduction = 0;
  let eobiEmployerAmount = 0;
  let pessiDeduction = 0;
  let pessiEmployerAmount = 0;
  let otherEmployerCost = 0;

  // Gather all applicable deduction and employer contribution components
  // Priorities: individual employeeSalaryComponents override structure defaults
  type DeductionItem = {
    comp: typeof salaryComponents.$inferSelect;
    assignedAmount?: number;
    assignedEmployerAmount?: number;
    structureCalcType?: string;
    structureDefVal?: number;
    structureEmployerVal?: number;
    sourceModule: string;
    sourceRecordId?: string;
  };

  const deductionItems: DeductionItem[] = [];
  const assignedCompIds = new Set<string>();

  if (assignedComponents.length > 0) {
    for (const item of assignedComponents) {
      if (item.comp.componentType === 'DEDUCTION' || item.comp.componentType === 'EMPLOYER_CONTRIBUTION') {
        assignedCompIds.add(item.comp.id);
        deductionItems.push({
          comp: item.comp,
          assignedAmount: Number(item.link.amount || 0),
          assignedEmployerAmount: Number(item.link.employerAmount || 0),
          sourceModule: 'COMPENSATION',
          sourceRecordId: item.link.id,
        });
      }
    }
  }

  // If component is in salary structure and not explicitly customized in employeeSalaryComponents
  if (structComps.length > 0) {
    for (const sc of structComps) {
      if (
        !assignedCompIds.has(sc.comp.id) &&
        (sc.comp.componentType === 'DEDUCTION' || sc.comp.componentType === 'EMPLOYER_CONTRIBUTION')
      ) {
        deductionItems.push({
          comp: sc.comp,
          structureCalcType: sc.structureComp.calculationType,
          structureDefVal: Number(sc.structureComp.defaultValue || 0),
          structureEmployerVal: Number(sc.structureComp.employerContributionValue || 0),
          sourceModule: 'SALARY_STRUCTURE',
          sourceRecordId: sc.structureComp.id,
        });
      }
    }
  }

  for (const item of deductionItems) {
    if (isTaxDeductionComponent(item.comp)) {
      // Income tax calculation is handled separately in Step 11 via statutory progressive tax engine
      continue;
    }

    const codeUpper = (item.comp.componentCode || '').toUpperCase();
    const nameUpper = (item.comp.componentName || '').toUpperCase();
    const isEobi = codeUpper.includes('EOBI') || nameUpper.includes('EOBI');
    const isPessi =
      codeUpper.includes('PESSI') ||
      codeUpper.includes('SESSI') ||
      nameUpper.includes('PESSI') ||
      nameUpper.includes('SOCIAL SECURITY');

    // 1. Employee deduction amount calculation
    let empAmount = 0;
    const isMasterFixed = item.comp.calculationMethod === 'FIXED';
    const masterDefaultAmt = Number(item.comp.defaultAmount || 0);

    if (item.comp.componentType !== 'EMPLOYER_CONTRIBUTION') {
      if (item.assignedAmount !== undefined && item.assignedAmount > 0) {
        empAmount = item.assignedAmount;
        // Defensive fix: If the component is defined as FIXED in Master (e.g. PESSI or EOBI Rs. 400 or Rs. 420)
        // or is a statutory deduction whose employee portion was corrupted by a percentage multiplication bug
        // (e.g. basicSalary * 4.2 = 126,000 instead of 420), restore to the intended fixed amount.
        if ((isMasterFixed || isPessi || isEobi) && masterDefaultAmt > 0 && empAmount > (masterDefaultAmt * 5)) {
          empAmount = masterDefaultAmt;
        }
      } else {
        const compVal =
          item.comp.calculationMethod === 'PERCENTAGE'
            ? Number(item.comp.defaultPercentage || 0)
            : Number(item.comp.defaultAmount || 0);
        const defVal =
          item.structureDefVal !== undefined && item.structureDefVal > 0
            ? item.structureDefVal
            : compVal;

        let calcType = item.structureCalcType || (item.comp.calculationMethod === 'PERCENTAGE' ? 'PERCENTAGE' : 'FIXED');

        // Critical fix: If the component master is FIXED, or if defVal > 100 in a percentage rule (e.g., 400 or 420),
        // it cannot be a percentage rate (deducting 420% of salary is impossible). Force calculation to FIXED amount!
        if (isMasterFixed || (calcType.includes('PERCENTAGE') && defVal > 100)) {
          calcType = 'FIXED';
        }

        const basedOn = item.comp.percentageBasedOn || 'STATUTORY_WAGE_BASE';
        const minWageCeiling = Number(item.comp.statutoryWageCeiling || 37000);

        if (calcType === 'PERCENTAGE_OF_MIN_WAGE' || (calcType === 'PERCENTAGE' && basedOn === 'STATUTORY_WAGE_BASE')) {
          empAmount = roundPayrollFigure((minWageCeiling * defVal) / 100);
        } else if (calcType === 'PERCENTAGE_OF_BASIC' || (calcType === 'PERCENTAGE' && basedOn === 'BASIC')) {
          empAmount = roundPayrollFigure((basicSalary * defVal) / 100);
        } else if (calcType === 'PERCENTAGE_OF_GROSS' || (calcType === 'PERCENTAGE' && basedOn === 'GROSS')) {
          empAmount = roundPayrollFigure((grossSalary * defVal) / 100);
        } else if (calcType === 'PERCENTAGE' && basedOn === 'BASIC_PLUS_DA') {
          empAmount = roundPayrollFigure((basicSalary * defVal) / 100);
        } else {
          empAmount = roundPayrollFigure(defVal);
        }
      }
    }

    // 2. Employer contribution amount calculation
    let emprAmount = 0;
    const hasEmployer = item.comp.hasEmployerContribution || item.comp.componentType === 'EMPLOYER_CONTRIBUTION';
    const isMasterEmployerFixed = item.comp.employerContributionMethod === 'FIXED';
    const masterEmployerFixedAmt = Number(item.comp.employerContributionAmount || 0);

    if (item.assignedEmployerAmount !== undefined && item.assignedEmployerAmount > 0) {
      emprAmount = roundPayrollFigure(item.assignedEmployerAmount);
      // Guard against corrupted employer assigned amount
      if ((isMasterEmployerFixed || isPessi || isEobi) && masterEmployerFixedAmt > 0 && emprAmount > (masterEmployerFixedAmt * 5)) {
        emprAmount = masterEmployerFixedAmt;
      }
    } else if (item.structureEmployerVal !== undefined && item.structureEmployerVal > 0) {
      let emprMethod = item.comp.employerContributionMethod || 'PERCENTAGE';
      // If method is percentage but value > 100 (e.g. 2,000 or 2,100), or master is FIXED, treat as FIXED
      if (isMasterEmployerFixed || item.structureEmployerVal > 100) {
        emprMethod = 'FIXED';
      }
      const emprBasedOn = item.comp.employerContributionBasedOn || 'STATUTORY_WAGE_BASE';
      const minWageCeiling = Number(item.comp.statutoryWageCeiling || 37000);

      if (emprMethod === 'PERCENTAGE') {
        let base = minWageCeiling;
        if (emprBasedOn === 'BASIC') base = basicSalary;
        else if (emprBasedOn === 'GROSS') {
          base =
            item.comp.statutoryWageCeiling && Number(item.comp.statutoryWageCeiling) > 0
              ? Math.min(grossSalary, Number(item.comp.statutoryWageCeiling))
              : grossSalary;
        }
        emprAmount = roundPayrollFigure((base * item.structureEmployerVal) / 100);
      } else {
        emprAmount = roundPayrollFigure(item.structureEmployerVal);
      }
    } else if (hasEmployer) {
      const emprMethod = item.comp.employerContributionMethod || (masterEmployerFixedAmt > 0 ? 'FIXED' : 'PERCENTAGE');
      const emprRate = Number(item.comp.employerContributionRate || 0);
      const emprFixedAmt = masterEmployerFixedAmt;
      const emprBasedOn = item.comp.employerContributionBasedOn || 'STATUTORY_WAGE_BASE';
      const minWageCeiling = Number(item.comp.statutoryWageCeiling || 37000);

      if (emprMethod === 'FIXED' || (emprFixedAmt > 0 && emprRate === 0) || emprRate > 100) {
        emprAmount = roundPayrollFigure(emprFixedAmt > 0 ? emprFixedAmt : emprRate);
      } else if (emprMethod === 'PERCENTAGE') {
        let base = minWageCeiling;
        if (emprBasedOn === 'BASIC') base = basicSalary;
        else if (emprBasedOn === 'GROSS') {
          base =
            item.comp.statutoryWageCeiling && Number(item.comp.statutoryWageCeiling) > 0
              ? Math.min(grossSalary, Number(item.comp.statutoryWageCeiling))
              : grossSalary;
        }
        emprAmount = roundPayrollFigure((base * emprRate) / 100);
      } else {
        emprAmount = roundPayrollFigure(emprFixedAmt);
      }
    }

    // 3. Record in payroll breakdown and itemized components
    if (isEobi) {
      eobiDeduction += empAmount;
      eobiEmployerAmount += emprAmount;
      if (empAmount > 0) {
        componentsList.push({
          componentId: item.comp.id,
          componentCode: item.comp.componentCode || 'EOBI_EMP',
          componentName: item.comp.componentName || 'EOBI Employee Contribution',
          componentType: 'DEDUCTION',
          quantity: 1,
          rate: empAmount,
          amount: empAmount,
          sourceModule: item.sourceModule,
          sourceRecordId: item.sourceRecordId,
          calculationExplanation: `Salary Component: ${item.comp.componentName} (Rs. ${empAmount.toLocaleString()})`,
        });
      }
      if (emprAmount > 0) {
        componentsList.push({
          componentId: item.comp.id,
          componentCode: `${item.comp.componentCode}_EMPR`,
          componentName: `${item.comp.componentName} (Employer Portion)`,
          componentType: 'EMPLOYER_CONTRIBUTION',
          quantity: 1,
          rate: emprAmount,
          amount: emprAmount,
          sourceModule: item.sourceModule,
          sourceRecordId: item.sourceRecordId,
          calculationExplanation: `Salary Component Employer Portion: ${item.comp.componentName} (Rs. ${emprAmount.toLocaleString()})`,
        });
      }
    } else if (isPessi) {
      pessiDeduction += empAmount;
      pessiEmployerAmount += emprAmount;
      if (empAmount > 0) {
        componentsList.push({
          componentId: item.comp.id,
          componentCode: item.comp.componentCode || 'PESSI_EMP',
          componentName: item.comp.componentName || 'PESSI Social Security',
          componentType: 'DEDUCTION',
          quantity: 1,
          rate: empAmount,
          amount: empAmount,
          sourceModule: item.sourceModule,
          sourceRecordId: item.sourceRecordId,
          calculationExplanation: `Salary Component: ${item.comp.componentName} (Rs. ${empAmount.toLocaleString()})`,
        });
      }
      if (emprAmount > 0) {
        componentsList.push({
          componentId: item.comp.id,
          componentCode: `${item.comp.componentCode}_EMPR`,
          componentName: `${item.comp.componentName} (Employer Portion)`,
          componentType: 'EMPLOYER_CONTRIBUTION',
          quantity: 1,
          rate: emprAmount,
          amount: emprAmount,
          sourceModule: item.sourceModule,
          sourceRecordId: item.sourceRecordId,
          calculationExplanation: `Salary Component Employer Portion: ${item.comp.componentName} (Rs. ${emprAmount.toLocaleString()})`,
        });
      }
    } else {
      if (empAmount > 0) {
        otherDeductions += empAmount;
        componentsList.push({
          componentId: item.comp.id,
          componentCode: item.comp.componentCode,
          componentName: item.comp.componentName,
          componentType: 'DEDUCTION',
          quantity: 1,
          rate: empAmount,
          amount: empAmount,
          sourceModule: item.sourceModule,
          sourceRecordId: item.sourceRecordId,
          calculationExplanation: `Salary Component Deduction: ${item.comp.componentName}`,
        });
      }
      if (emprAmount > 0) {
        otherEmployerCost += emprAmount;
        componentsList.push({
          componentId: item.comp.id,
          componentCode: `${item.comp.componentCode}_EMPR`,
          componentName: `${item.comp.componentName} (Employer Portion)`,
          componentType: 'EMPLOYER_CONTRIBUTION',
          quantity: 1,
          rate: emprAmount,
          amount: emprAmount,
          sourceModule: item.sourceModule,
          sourceRecordId: item.sourceRecordId,
          calculationExplanation: `Salary Component Employer Portion: ${item.comp.componentName}`,
        });
      }
    }
  }

  eobiDeduction = roundPayrollFigure(eobiDeduction);
  eobiEmployerAmount = roundPayrollFigure(eobiEmployerAmount);
  pessiDeduction = roundPayrollFigure(pessiDeduction);
  pessiEmployerAmount = roundPayrollFigure(pessiEmployerAmount);
  otherDeductions = roundPayrollFigure(otherDeductions);
  otherEmployerCost = roundPayrollFigure(otherEmployerCost);

  // 14. Net Salary Calculation (Round off all figures: .49 -> 0, .5 -> 1)
  const totalDeductions = roundPayrollFigure(
    attendanceDeduction + lwpDeduction + loanDeduction + taxDeduction + eobiDeduction + pessiDeduction + otherDeductions
  );

  const netSalary = roundPayrollFigure(totalEarnings - totalDeductions);
  const totalEmployerCost = roundPayrollFigure(totalEarnings + eobiEmployerAmount + pessiEmployerAmount + otherEmployerCost);

  // 15. Separate Salary Calculation from Payment Allocation & Split Disbursement
  // Sequence:
  // - Net salary calculated through standard rules above
  // - Payment method resolved from Compensation or Employee Master
  // - CASH: 100% Cash Salary Paid
  // - CROSS_CHEQUE: Account Payee Cross Cheque Settlement
  // - SPLIT: Approved cash portion + remaining Bank Transfer
  // - ONLINE_TRANSFER: 100% Direct Deposit via Bank Salary Sheet
  let cashSalaryPayable = 0;
  let bankTransferPayable = 0;
  let paymentReconciliationStatus: 'RECONCILED' | 'ALLOCATION_EXCEEDS_NET' | 'UNALLOCATED' = 'RECONCILED';

  // Use payment method resolved in Step 11 via resolveEffectivePaymentMethod(compensation, employee)
  if (netSalary < 0) {
    // If net salary is negative, payable amounts are 0 and employee has a deficit
    cashSalaryPayable = 0;
    bankTransferPayable = 0;
    paymentReconciliationStatus = 'UNALLOCATED';
  } else if (resolvedPaymentMethod === 'CASH') {
    // 100% Cash Payment
    cashSalaryPayable = Math.max(0, netSalary);
    bankTransferPayable = 0;
    paymentReconciliationStatus = 'RECONCILED';
  } else if (resolvedPaymentMethod === 'CROSS_CHEQUE') {
    // Cross Cheque Payment
    cashSalaryPayable = 0;
    bankTransferPayable = 0;
    paymentReconciliationStatus = 'RECONCILED';
  } else if (cashSalaryAlloc > 0 || resolvedPaymentMethod === 'SPLIT') {
    if (cashSalaryAlloc > 0 && cashSalaryAlloc > netSalary) {
      paymentReconciliationStatus = 'ALLOCATION_EXCEEDS_NET';
      exceptionFlags.push(`CASH_ALLOCATION_EXCEEDS_NET: Configured Cash Salary Allocation (Rs. ${cashSalaryAlloc.toLocaleString()}) exceeds Final Payable Net Salary (Rs. ${netSalary.toLocaleString()}). Finalization blocked until adjusted.`);
      cashSalaryPayable = Math.max(0, netSalary);
      bankTransferPayable = 0;
    } else {
      cashSalaryPayable = roundPayrollFigure(cashSalaryAlloc);
      bankTransferPayable = Math.max(0, roundPayrollFigure(netSalary - cashSalaryPayable));
      paymentReconciliationStatus = 'RECONCILED';
    }
  } else {
    // Entire salary disbursed via direct bank transfer
    cashSalaryPayable = 0;
    bankTransferPayable = Math.max(0, netSalary);
    paymentReconciliationStatus = 'RECONCILED';
  }

  const totalSalaryPaid =
    resolvedPaymentMethod === 'CROSS_CHEQUE'
      ? Math.max(0, netSalary)
      : roundPayrollFigure(cashSalaryPayable + bankTransferPayable);

  // Round off all component rates and amounts in breakdown itemization
  for (const c of componentsList) {
    c.rate = roundPayrollFigure(c.rate);
    c.amount = roundPayrollFigure(c.amount);
  }

  let isNegativeSalary = false;
  if (netSalary < 0) {
    isNegativeSalary = true;
    exceptionFlags.push(
      `NEGATIVE_NET_SALARY: Total deductions (PKR ${totalDeductions.toLocaleString()}) exceed total earnings (PKR ${totalEarnings.toLocaleString()}) resulting in negative net pay of PKR ${netSalary.toLocaleString()}`
    );
  }

  if (totalDeductions > grossSalary * 0.5) {
    exceptionFlags.push('HIGH_DEDUCTIONS: Total deductions exceed 50% of gross salary');
  }

  if (absentDays > 10) {
    exceptionFlags.push('EXCESSIVE_ABSENCE: More than 10 absent days recorded in period');
  }

  return {
    payrollPeriodId: periodId,
    employeeId,
    employeeCode: employee.employeeId,
    fullName: employee.fullName,
    paymentMethod: resolvedPaymentMethod,
    currency: compensation?.currency || 'PKR',
    paymentFrequency: compensation?.paymentFrequency || 'MONTHLY',
    calendarDays: totalPeriodDays,
    basicSalary,
    allowancesTotal,
    hraAllowance,
    medicalAllowance,
    conveyanceAllowance,
    utilityAllowance,
    specialAllowance,
    otherAllowances,
    fuelAllowance: fuelAllowanceAmount,
    grossSalary,
    earnedGrossSalary,
    overtimeNormalHours: Math.round(otNormalHours * 100) / 100,
    overtimeRestHours: Math.round(otRestHours * 100) / 100,
    overtimeHolidayHours: Math.round(otHolidayHours * 100) / 100,
    overtimeAmount: totalOtAmount,
    bonusAmount,
    incentiveAmount,
    commissionAmount,
    arrearsAmount,
    otherEarnings,
    totalEarnings,
    attendanceDeduction,
    lwpDeduction,
    loanDeduction,
    taxDeduction,
    eobiDeduction,
    pessiDeduction,
    otherDeductions,
    totalDeductions,
    netSalary,
    taxableIncomeBeforeExemption,
    approvedTaxExemptAmount,
    finalTaxableIncome,
    cashSalaryAllocation: cashSalaryAlloc,
    cashSalaryPayable,
    bankTransferPayable,
    totalSalaryPaid,
    paymentReconciliationStatus,
    taxExemptionAudit,
    eobiEmployerAmount,
    pessiEmployerAmount,
    otherEmployerCost,
    totalEmployerCost,
    workedDays,
    paidLeaves,
    lwpDays,
    absentDays,
    totalDays: totalPeriodDays,
    workingDays: totalPeriodDays,
    lateArrivalsCount: lateCount,
    halfDaysCount,
    fuelCalculation: fuelCalculationResult,
    isNegativeSalary,
    exceptionFlags,
    components: componentsList,
  };
}

/**
 * Runs batch payroll processing for all active employees of the company for a period
 */
export async function runBatchPayrollProcessing(options: ProcessPayrollOptions): Promise<{
  totalProcessed: number;
  totalGross: number;
  totalDeductions: number;
  totalNet: number;
  exceptionsCount: number;
}> {
  const { payrollPeriodId, employeeId, processedByUserId } = options;

  const [period] = await db
    .select()
    .from(payrollPeriods)
    .where(eq(payrollPeriods.id, payrollPeriodId));

  if (!period) throw new Error('Payroll period not found');
  if (period.status === 'FINALIZED' || period.status === 'PAID' || period.status === 'CLOSED' || period.operationalStatus === 'CLOSED') {
    throw new Error(`Cannot process payroll: Period is in protected status '${period.status}'`);
  }
  if (period.operationalStatus === 'UPCOMING') {
    throw new Error(`Cannot process payroll: Period "${period.periodName}" is UPCOMING. Only the current active OPEN payroll month can be processed.`);
  }

  // Update status to PROCESSING
  await db
    .update(payrollPeriods)
    .set({ status: 'PROCESSING', updatedAt: new Date() })
    .where(eq(payrollPeriods.id, payrollPeriodId));

  // Check active payroll period holds / exclusions (Long Absence / Unpaid Leave)
  const activeExclusions = await db
    .select({ employeeId: payrollPeriodExclusions.employeeId })
    .from(payrollPeriodExclusions)
    .where(
      and(
        eq(payrollPeriodExclusions.payrollPeriodId, payrollPeriodId),
        eq(payrollPeriodExclusions.status, 'ACTIVE')
      )
    );
  const excludedIdSet = new Set(activeExclusions.map((e) => e.employeeId));
  const excludedIdsArr = Array.from(excludedIdSet);

  // Determine target employees (strictly joined on or before period end date, active or exited within/after period, and NOT held/excluded)
  const rawTargetEmployees = await db
    .select()
    .from(employees)
    .where(
      and(
        eq(employees.companyId, period.companyId),
        or(
          and(eq(employees.status, 'ACTIVE'), isNull(employees.lastWorkingDate)),
          gte(employees.lastWorkingDate, period.startDate)
        ),
        lte(employees.joiningDate, period.endDate),
        employeeId ? eq(employees.id, employeeId) : sql`TRUE`,
        excludedIdsArr.length > 0 ? notInArray(employees.id, excludedIdsArr) : sql`TRUE`
      )
    );
  const targetEmployees = rawTargetEmployees;

  // Clean up any stale unfinalized results in this period for employees who joined after period.endDate, exited before period.startDate, or are held/excluded
  if (!employeeId) {
    const staleConditions = [
      eq(payrollEmployeeResults.payrollPeriodId, payrollPeriodId),
      excludedIdsArr.length > 0
        ? or(
            gt(employees.joiningDate, period.endDate),
            lt(employees.lastWorkingDate, period.startDate),
            inArray(payrollEmployeeResults.employeeId, excludedIdsArr)
          )
        : or(
            gt(employees.joiningDate, period.endDate),
            lt(employees.lastWorkingDate, period.startDate)
          ),
    ];

    const staleFutureResults = await db
      .select({ id: payrollEmployeeResults.id })
      .from(payrollEmployeeResults)
      .innerJoin(employees, eq(payrollEmployeeResults.employeeId, employees.id))
      .where(and(...staleConditions));
    if (staleFutureResults.length > 0) {
      const staleIds = staleFutureResults.map((r) => r.id);
      await db
        .delete(payrollComponentResults)
        .where(inArray(payrollComponentResults.payrollEmployeeResultId, staleIds));
      await db
        .delete(payrollEmployeeResults)
        .where(inArray(payrollEmployeeResults.id, staleIds));
    }
  }

  let totalGross = 0;
  let totalDeductions = 0;
  let totalNet = 0;
  let exceptionsCount = 0;

  for (const emp of targetEmployees) {
    try {
      const breakdown = await calculateEmployeePayroll(emp.id, payrollPeriodId);

      // Check if existing result exists to preserve or update
      const existing = await db
        .select()
        .from(payrollEmployeeResults)
        .where(
          and(
            eq(payrollEmployeeResults.payrollPeriodId, payrollPeriodId),
            eq(payrollEmployeeResults.employeeId, emp.id)
          )
        );

      let empResultId: string;

      if (existing.length > 0) {
        empResultId = existing[0].id;
        await db
          .update(payrollEmployeeResults)
          .set({
            basicSalary: breakdown.basicSalary.toFixed(2),
            allowancesTotal: breakdown.allowancesTotal.toFixed(2),
            hraAllowance: breakdown.hraAllowance.toFixed(2),
            medicalAllowance: breakdown.medicalAllowance.toFixed(2),
            conveyanceAllowance: breakdown.conveyanceAllowance.toFixed(2),
            utilityAllowance: breakdown.utilityAllowance.toFixed(2),
            specialAllowance: breakdown.specialAllowance.toFixed(2),
            otherAllowances: breakdown.otherAllowances.toFixed(2),
            fuelAllowance: breakdown.fuelAllowance.toFixed(2),
            grossSalary: breakdown.grossSalary.toFixed(2),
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
            taxableIncomeBeforeExemption: breakdown.taxableIncomeBeforeExemption.toFixed(2),
            approvedTaxExemptAmount: breakdown.approvedTaxExemptAmount.toFixed(2),
            finalTaxableIncome: breakdown.finalTaxableIncome.toFixed(2),
            cashSalaryAllocation: breakdown.cashSalaryAllocation.toFixed(2),
            cashSalaryPayable: breakdown.cashSalaryPayable.toFixed(2),
            bankTransferPayable: breakdown.bankTransferPayable.toFixed(2),
            totalSalaryPaid: breakdown.totalSalaryPaid.toFixed(2),
            paymentReconciliationStatus: breakdown.paymentReconciliationStatus,
            taxExemptionAudit: breakdown.taxExemptionAudit,
            eobiEmployerAmount: breakdown.eobiEmployerAmount.toFixed(2),
            pessiEmployerAmount: breakdown.pessiEmployerAmount.toFixed(2),
            totalEmployerCost: breakdown.totalEmployerCost.toFixed(2),
            workedDays: breakdown.workedDays.toFixed(1),
            paidLeaves: breakdown.paidLeaves.toFixed(1),
            lwpDays: breakdown.lwpDays.toFixed(1),
            absentDays: breakdown.absentDays.toFixed(1),
            isNegativeSalary: breakdown.isNegativeSalary,
            exceptionFlags: breakdown.exceptionFlags.join(' | ') || null,
            calculationStatus: 'CALCULATED',
            calculatedAt: new Date(),
          })
          .where(eq(payrollEmployeeResults.id, empResultId));

        // Delete previous component drilldown to refresh
        await db
          .delete(payrollComponentResults)
          .where(eq(payrollComponentResults.payrollEmployeeResultId, empResultId));
      } else {
        const [inserted] = await db
          .insert(payrollEmployeeResults)
          .values({
            id: randomUUID(),
            payrollPeriodId,
            employeeId: emp.id,
            companyId: period.companyId,
            departmentId: emp.departmentId,
            designationId: emp.designationId,
            basicSalary: breakdown.basicSalary.toFixed(2),
            allowancesTotal: breakdown.allowancesTotal.toFixed(2),
            hraAllowance: breakdown.hraAllowance.toFixed(2),
            medicalAllowance: breakdown.medicalAllowance.toFixed(2),
            conveyanceAllowance: breakdown.conveyanceAllowance.toFixed(2),
            utilityAllowance: breakdown.utilityAllowance.toFixed(2),
            specialAllowance: breakdown.specialAllowance.toFixed(2),
            otherAllowances: breakdown.otherAllowances.toFixed(2),
            fuelAllowance: breakdown.fuelAllowance.toFixed(2),
            grossSalary: breakdown.grossSalary.toFixed(2),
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
            taxableIncomeBeforeExemption: breakdown.taxableIncomeBeforeExemption.toFixed(2),
            approvedTaxExemptAmount: breakdown.approvedTaxExemptAmount.toFixed(2),
            finalTaxableIncome: breakdown.finalTaxableIncome.toFixed(2),
            cashSalaryAllocation: breakdown.cashSalaryAllocation.toFixed(2),
            cashSalaryPayable: breakdown.cashSalaryPayable.toFixed(2),
            bankTransferPayable: breakdown.bankTransferPayable.toFixed(2),
            totalSalaryPaid: breakdown.totalSalaryPaid.toFixed(2),
            paymentReconciliationStatus: breakdown.paymentReconciliationStatus,
            cashPaymentStatus: 'UNPAID',
            bankPaymentStatus: 'UNPAID',
            taxExemptionAudit: breakdown.taxExemptionAudit,
            eobiEmployerAmount: breakdown.eobiEmployerAmount.toFixed(2),
            pessiEmployerAmount: breakdown.pessiEmployerAmount.toFixed(2),
            totalEmployerCost: breakdown.totalEmployerCost.toFixed(2),
            workedDays: breakdown.workedDays.toFixed(1),
            paidLeaves: breakdown.paidLeaves.toFixed(1),
            lwpDays: breakdown.lwpDays.toFixed(1),
            absentDays: breakdown.absentDays.toFixed(1),
            isNegativeSalary: breakdown.isNegativeSalary,
            exceptionFlags: breakdown.exceptionFlags.join(' | ') || null,
            calculationStatus: 'CALCULATED',
            finalizedStatus: 'DRAFT',
            paymentStatus: 'UNPAID',
          })
          .returning();
        empResultId = inserted.id;
      }

      // Save itemized component audit breakdown
      if (breakdown.components.length > 0) {
        await db.insert(payrollComponentResults).values(
          breakdown.components.map((c) => ({
            id: randomUUID(),
            payrollEmployeeResultId: empResultId,
            payrollPeriodId,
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

      // Upsert & link Fuel Allowance calculation audit record if employee has fuel allocation
      if (breakdown.fuelCalculation) {
        await upsertEmployeeFuelCalculation(period.companyId, breakdown.fuelCalculation, {
          payrollEmployeeResultId: empResultId,
          isIncludedInPayroll: breakdown.fuelCalculation.autoIncludeInPayroll,
        });
      }

      // Record EOBI Monthly Contribution
      const [pYear, pMonth] = period.salaryMonth.split('-').map(Number);
      if (breakdown.eobiDeduction > 0) {
        await db
          .insert(eobiEmployeeMonthlyContributions)
          .values({
            employeeId: emp.id,
            payrollPeriodId,
            month: pMonth,
            year: pYear,
            contributionBase: (37000).toFixed(2),
            applicableRate: (1.0).toFixed(2),
            contributionAmount: breakdown.eobiDeduction.toFixed(2),
            paymentStatus: 'UNPAID',
          });

        await db
          .insert(eobiEmployerMonthlyContributions)
          .values({
            companyId: period.companyId,
            payrollPeriodId,
            employeeId: emp.id,
            month: pMonth,
            year: pYear,
            contributionBase: (37000).toFixed(2),
            applicableRate: (5.0).toFixed(2),
            contributionAmount: breakdown.eobiEmployerAmount.toFixed(2),
            paymentStatus: 'UNPAID',
          });
      }

      // Record PESSI Monthly Contribution
      if (breakdown.pessiEmployerAmount > 0) {
        await db
          .insert(pessiEmployerMonthlyContributions)
          .values({
            companyId: period.companyId,
            payrollPeriodId,
            employeeId: emp.id,
            month: pMonth,
            year: pYear,
            contributionBase: breakdown.grossSalary.toFixed(2),
            applicableRate: (6.0).toFixed(2),
            contributionAmount: breakdown.pessiEmployerAmount.toFixed(2),
            paymentStatus: 'UNPAID',
          });
      }

      totalGross += breakdown.totalEarnings;
      totalDeductions += breakdown.totalDeductions;
      totalNet += breakdown.netSalary;
      if (breakdown.exceptionFlags.length > 0) exceptionsCount++;
    } catch (err: any) {
      console.warn(`Warning processing payroll for employee ${emp.employeeId}:`, err?.message || err);
      exceptionsCount++;
      try {
        const [existing] = await db
          .select()
          .from(payrollEmployeeResults)
          .where(
            and(
              eq(payrollEmployeeResults.payrollPeriodId, payrollPeriodId),
              eq(payrollEmployeeResults.employeeId, emp.id)
            )
          );
        if (existing) {
          await db
            .update(payrollEmployeeResults)
            .set({
              calculationStatus: 'ERROR',
              exceptionFlags: `CALCULATION_ERROR: ${err?.message || 'Unknown calculation error'}`,
              calculatedAt: new Date(),
            })
            .where(eq(payrollEmployeeResults.id, existing.id));
        } else {
          await db.insert(payrollEmployeeResults).values({
            payrollPeriodId,
            employeeId: emp.id,
            companyId: period.companyId,
            departmentId: emp.departmentId,
            designationId: emp.designationId,
            basicSalary: '0.00',
            grossSalary: '0.00',
            totalEarnings: '0.00',
            netSalary: '0.00',
            totalEmployerCost: '0.00',
            calculationStatus: 'ERROR',
            exceptionFlags: `CALCULATION_ERROR: ${err?.message || 'Unknown calculation error'}`,
          });
        }
      } catch (insertErr) {
        console.warn('Could not record failed employee payroll result:', insertErr);
      }
    }
  }

  // Update Period Totals and change status to REVIEW
  await db
    .update(payrollPeriods)
    .set({
      status: 'REVIEW',
      totalEmployees: targetEmployees.length,
      grossPayroll: totalGross.toFixed(2),
      totalDeductions: totalDeductions.toFixed(2),
      netPayroll: totalNet.toFixed(2),
      processingDate: new Date(),
      processedBy: processedByUserId || null,
      updatedAt: new Date(),
    })
    .where(eq(payrollPeriods.id, payrollPeriodId));

  // Log Processing Execution
  await db.insert(payrollProcessingLogs).values({
    payrollPeriodId,
    action: 'CALCULATE',
    performedBy: processedByUserId || null,
    totalEmployeesProcessed: targetEmployees.length,
    exceptionsCount,
    details: `Batch calculation completed. Gross: Rs.${totalGross.toFixed(2)}, Net: Rs.${totalNet.toFixed(2)}, Exceptions: ${exceptionsCount}`,
  });

  return {
    totalProcessed: targetEmployees.length,
    totalGross,
    totalDeductions,
    totalNet,
    exceptionsCount,
  };
}
