import { Router, type Response } from 'express';
import { and, desc, eq, sql, inArray } from 'drizzle-orm';
import * as XLSX from '../utils/excelAdapter.ts';
import crypto from 'crypto';
import { db } from '../db/index.ts';
import { formatDate } from '../utils/dateUtils.ts';
import {
  glAccounts,
  payrollGlMappings,
  accountingIntegrationConfigs,
  accountingSyncLogs,
  payrollPeriods,
  payrollEmployeeResults,
  payrollComponentResults,
  employees,
  departments,
  costCentres,
  companies,
} from '../db/schema.ts';
import { type AuthRequest } from '../middleware/auth.ts';
import { sanitizeUuid, sanitizeString } from './utils/sanitize.ts';

export const accountingIntegrationRouter = Router();

// ============================================================================
// 1. DEFAULT PAKISTAN CHART OF ACCOUNTS (COA) TEMPLATE
// ============================================================================

export const DEFAULT_PAKISTAN_COA = [
  // Direct Plant Operations / Factory Expenses (Debits)
  { accountCode: '51100', accountName: 'Direct Wages & Basic Salaries - Plant', accountType: 'EXPENSE', category: 'DIRECT_LABOUR', description: 'Basic salaries and wages for factory and line workers' },
  { accountCode: '51110', accountName: 'Overtime Wages - Plant Operations', accountType: 'EXPENSE', category: 'DIRECT_LABOUR', description: 'Overtime wages for shift work and gazetted holidays' },
  { accountCode: '51120', accountName: 'House Rent Allowance (HRA) - Operations', accountType: 'EXPENSE', category: 'FACTORY_OVERHEAD', description: 'Statutory/agreed house rent allowance' },
  { accountCode: '51130', accountName: 'Medical Allowance - Operations', accountType: 'EXPENSE', category: 'FACTORY_OVERHEAD', description: 'Medical allowance and OPD allowances' },
  { accountCode: '51140', accountName: 'Conveyance Allowance - Operations', accountType: 'EXPENSE', category: 'FACTORY_OVERHEAD', description: 'Daily conveyance and transportation allowances' },
  { accountCode: '51150', accountName: 'Utility & Special Allowances - Operations', accountType: 'EXPENSE', category: 'FACTORY_OVERHEAD', description: 'Utility and special production allowances' },
  { accountCode: '51160', accountName: 'Fuel & Vehicle Allowance - Operations', accountType: 'EXPENSE', category: 'FACTORY_OVERHEAD', description: 'Fuel litres reimbursement and travel cost' },
  { accountCode: '51170', accountName: 'Production Bonuses & Incentives', accountType: 'EXPENSE', category: 'DIRECT_LABOUR', description: 'Target achievements, attendance bonus, and incentives' },
  { accountCode: '51180', accountName: 'Payroll Arrears & Prior Adjustments', accountType: 'EXPENSE', category: 'FACTORY_OVERHEAD', description: 'Prior period salary arrears and retrospective increments' },
  { accountCode: '51200', accountName: 'Employer EOBI Contribution (5%)', accountType: 'EXPENSE', category: 'STATUTORY_EXPENSE', description: 'Statutory 5% employer EOBI share on minimum wage' },
  { accountCode: '51210', accountName: 'Employer PESSI Contribution (6%)', accountType: 'EXPENSE', category: 'STATUTORY_EXPENSE', description: 'Statutory 6% employer social security contribution' },

  // Administrative & Management Salaries (Debits)
  { accountCode: '52100', accountName: 'Salaries & Wages - Administrative Staff', accountType: 'EXPENSE', category: 'ADMIN_EXPENSE', description: 'Management, HR, Finance, and admin personnel compensation' },

  // Statutory & Employee Deductions / Withholdings (Credits)
  { accountCode: '21010', accountName: 'Income Tax Withholding Payable (FBR Sec 149)', accountType: 'LIABILITY', category: 'STATUTORY_LIABILITY', description: 'Salaries income tax withheld for deposit to FBR national exchequer' },
  { accountCode: '21020', accountName: 'EOBI Contribution Payable (Employee + Employer)', accountType: 'LIABILITY', category: 'STATUTORY_LIABILITY', description: '1% employee deduction + 5% employer contribution payable to EOBI' },
  { accountCode: '21030', accountName: 'PESSI Social Security Contribution Payable', accountType: 'LIABILITY', category: 'STATUTORY_LIABILITY', description: '6% employer PESSI contribution payable to provincial institution' },
  { accountCode: '11050', accountName: 'Staff Loans & Salary Advance Recovery', accountType: 'ASSET', category: 'ADVANCE_RECEIVABLE', description: 'Credit against employee advance/loan principal receivable' },
  { accountCode: '21090', accountName: 'Other Payroll Deductions & Withholdings', accountType: 'LIABILITY', category: 'STATUTORY_LIABILITY', description: 'Canteen, unexcused absence, damage penalty, and other deductions' },

  // Net Salary Payout Clearing Accounts (Credits)
  { accountCode: '10100', accountName: 'Net Salaries Payable - Bank Clearing (HBL/Bank)', accountType: 'CLEARING', category: 'PAYROLL_CLEARING', description: 'Net salaries disbursed via corporate online banking batch' },
  { accountCode: '10010', accountName: 'Net Salaries Payable - Cash in Hand Clearing', accountType: 'CLEARING', category: 'PAYROLL_CLEARING', description: 'Net wages disbursed in cash against employee signature register' },
];

export const DEFAULT_MAPPINGS_TEMPLATE = [
  { mappingKey: 'BASIC_SALARY', mappingLabel: 'Basic Salary / Wages', componentType: 'EARNING', postingSide: 'DEBIT', glAccountCode: '51100' },
  { mappingKey: 'HRA', mappingLabel: 'House Rent Allowance (HRA)', componentType: 'EARNING', postingSide: 'DEBIT', glAccountCode: '51120' },
  { mappingKey: 'MEDICAL', mappingLabel: 'Medical Allowance', componentType: 'EARNING', postingSide: 'DEBIT', glAccountCode: '51130' },
  { mappingKey: 'CONVEYANCE', mappingLabel: 'Conveyance Allowance', componentType: 'EARNING', postingSide: 'DEBIT', glAccountCode: '51140' },
  { mappingKey: 'FUEL', mappingLabel: 'Fuel Allowance', componentType: 'EARNING', postingSide: 'DEBIT', glAccountCode: '51160' },
  { mappingKey: 'UTILITY', mappingLabel: 'Utility Allowance', componentType: 'EARNING', postingSide: 'DEBIT', glAccountCode: '51150' },
  { mappingKey: 'SPECIAL', mappingLabel: 'Special Allowance', componentType: 'EARNING', postingSide: 'DEBIT', glAccountCode: '51150' },
  { mappingKey: 'OTHER_ALLOWANCES', mappingLabel: 'Other Allowances', componentType: 'EARNING', postingSide: 'DEBIT', glAccountCode: '51150' },
  { mappingKey: 'OVERTIME', mappingLabel: 'Overtime Wages (All Types)', componentType: 'EARNING', postingSide: 'DEBIT', glAccountCode: '51110' },
  { mappingKey: 'BONUS', mappingLabel: 'Bonuses & Incentives', componentType: 'EARNING', postingSide: 'DEBIT', glAccountCode: '51170' },
  { mappingKey: 'ARREARS', mappingLabel: 'Payroll Arrears', componentType: 'EARNING', postingSide: 'DEBIT', glAccountCode: '51180' },
  { mappingKey: 'OTHER_EARNINGS', mappingLabel: 'Other Miscellaneous Earnings', componentType: 'EARNING', postingSide: 'DEBIT', glAccountCode: '51180' },
  { mappingKey: 'EOBI_EMPLOYER_EXPENSE', mappingLabel: 'Employer EOBI Contribution (5%)', componentType: 'STATUTORY_EXPENSE', postingSide: 'DEBIT', glAccountCode: '51200' },
  { mappingKey: 'PESSI_EMPLOYER_EXPENSE', mappingLabel: 'Employer PESSI Contribution (6%)', componentType: 'STATUTORY_EXPENSE', postingSide: 'DEBIT', glAccountCode: '51210' },

  // Credits
  { mappingKey: 'TAX_WITHHOLDING', mappingLabel: 'Income Tax Withholding (FBR 149)', componentType: 'DEDUCTION', postingSide: 'CREDIT', glAccountCode: '21010' },
  { mappingKey: 'EOBI_PAYABLE', mappingLabel: 'EOBI Total Payable (1% + 5%)', componentType: 'STATUTORY_LIABILITY', postingSide: 'CREDIT', glAccountCode: '21020' },
  { mappingKey: 'PESSI_PAYABLE', mappingLabel: 'PESSI Total Payable (6%)', componentType: 'STATUTORY_LIABILITY', postingSide: 'CREDIT', glAccountCode: '21030' },
  { mappingKey: 'LOAN_RECOVERY', mappingLabel: 'Staff Loan & Advance Recovery', componentType: 'ASSET_RECOVERY', postingSide: 'CREDIT', glAccountCode: '11050' },
  { mappingKey: 'OTHER_DEDUCTIONS', mappingLabel: 'Other Payroll Deductions', componentType: 'DEDUCTION', postingSide: 'CREDIT', glAccountCode: '21090' },
  { mappingKey: 'BANK_CLEARING', mappingLabel: 'Net Salaries Payable - Bank Batch', componentType: 'CLEARING', postingSide: 'CREDIT', glAccountCode: '10100' },
  { mappingKey: 'CASH_CLEARING', mappingLabel: 'Net Salaries Payable - Cash Payout', componentType: 'CLEARING', postingSide: 'CREDIT', glAccountCode: '10010' },
];

// ============================================================================
// 2. GL CHART OF ACCOUNTS (COA) ENDPOINTS
// ============================================================================

accountingIntegrationRouter.get('/gl-accounts', async (req: AuthRequest, res: Response) => {
  try {
    const companyId = sanitizeUuid(req.query.companyId);
    if (!companyId) return res.status(400).json({ error: 'companyId is required' });

    const accounts = await db
      .select()
      .from(glAccounts)
      .where(eq(glAccounts.companyId, companyId))
      .orderBy(glAccounts.accountCode);

    res.json(accounts);
  } catch (error: any) {
    console.error('Error fetching GL accounts:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch GL accounts' });
  }
});

accountingIntegrationRouter.post('/gl-accounts', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId, accountCode, accountName, accountType, category, description, status = 'ACTIVE' } = req.body;

    if (!companyId || !accountCode || !accountName || !accountType) {
      return res.status(400).json({ error: 'companyId, accountCode, accountName, and accountType are required.' });
    }

    const [account] = await db
      .insert(glAccounts)
      .values({
        companyId: sanitizeUuid(companyId)!,
        accountCode: accountCode.trim().toUpperCase(),
        accountName: accountName.trim(),
        accountType: accountType.toUpperCase(),
        category: category?.trim() || null,
        description: description?.trim() || null,
        status,
      })
      .returning();

    res.status(201).json({ success: true, account });
  } catch (error: any) {
    console.error('Error creating GL account:', error);
    res.status(500).json({ error: error.message || 'Failed to create GL account' });
  }
});

accountingIntegrationRouter.put('/gl-accounts/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { accountCode, accountName, accountType, category, description, status } = req.body;

    const [updated] = await db
      .update(glAccounts)
      .set({
        accountCode: accountCode ? accountCode.trim().toUpperCase() : undefined,
        accountName: accountName ? accountName.trim() : undefined,
        accountType: accountType ? accountType.toUpperCase() : undefined,
        category: category !== undefined ? category?.trim() : undefined,
        description: description !== undefined ? description?.trim() : undefined,
        status: status || undefined,
        updatedAt: new Date(),
      })
      .where(eq(glAccounts.id, id))
      .returning();

    res.json({ success: true, account: updated });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update GL account' });
  }
});

accountingIntegrationRouter.delete('/gl-accounts/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    await db.delete(glAccounts).where(eq(glAccounts.id, id));
    res.json({ success: true, message: 'GL account deleted successfully' });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to delete GL account' });
  }
});

/**
 * One-click standard Chart of Accounts seeder for Pakistan enterprise manufacturing (CPI)
 */
accountingIntegrationRouter.post('/gl-accounts/seed-pakistan-coa', async (req: AuthRequest, res: Response) => {
  try {
    const companyId = sanitizeUuid(req.body.companyId);
    if (!companyId) return res.status(400).json({ error: 'companyId is required' });

    let insertedCount = 0;
    for (const coa of DEFAULT_PAKISTAN_COA) {
      const [existing] = await db
        .select()
        .from(glAccounts)
        .where(and(eq(glAccounts.companyId, companyId), eq(glAccounts.accountCode, coa.accountCode)))
        .limit(1);

      if (!existing) {
        await db.insert(glAccounts).values({
          companyId,
          accountCode: coa.accountCode,
          accountName: coa.accountName,
          accountType: coa.accountType,
          category: coa.category,
          description: coa.description,
          status: 'ACTIVE',
        });
        insertedCount++;
      }
    }

    // Also auto-bind default mappings if none exist
    const allAccounts = await db
      .select()
      .from(glAccounts)
      .where(eq(glAccounts.companyId, companyId));

    const accountByCode = new Map(allAccounts.map((a) => [a.accountCode, a.id]));

    let mappingCount = 0;
    for (const tmpl of DEFAULT_MAPPINGS_TEMPLATE) {
      const [existingMap] = await db
        .select()
        .from(payrollGlMappings)
        .where(and(eq(payrollGlMappings.companyId, companyId), eq(payrollGlMappings.mappingKey, tmpl.mappingKey)))
        .limit(1);

      const targetAccountId = accountByCode.get(tmpl.glAccountCode);
      if (!existingMap && targetAccountId) {
        await db.insert(payrollGlMappings).values({
          companyId,
          mappingKey: tmpl.mappingKey,
          mappingLabel: tmpl.mappingLabel,
          componentType: tmpl.componentType,
          postingSide: tmpl.postingSide,
          glAccountId: targetAccountId,
          description: `Auto-configured mapping for ${tmpl.mappingLabel}`,
        });
        mappingCount++;
      }
    }

    res.json({
      success: true,
      message: `Successfully seeded ${insertedCount} standard Pakistan GL accounts and ${mappingCount} payroll mappings.`,
      insertedAccounts: insertedCount,
      insertedMappings: mappingCount,
    });
  } catch (error: any) {
    console.error('Error seeding Pakistan COA:', error);
    res.status(500).json({ error: error.message || 'Failed to seed Chart of Accounts' });
  }
});

// ============================================================================
// 3. PAYROLL COMPONENT <-> GL MAPPINGS ENDPOINTS
// ============================================================================

accountingIntegrationRouter.get('/gl-mappings', async (req: AuthRequest, res: Response) => {
  try {
    const companyId = sanitizeUuid(req.query.companyId);
    if (!companyId) return res.status(400).json({ error: 'companyId is required' });

    const mappings = await db
      .select({
        mapping: payrollGlMappings,
        glAccount: glAccounts,
        costCentre: costCentres,
      })
      .from(payrollGlMappings)
      .leftJoin(glAccounts, eq(payrollGlMappings.glAccountId, glAccounts.id))
      .leftJoin(costCentres, eq(payrollGlMappings.costCentreId, costCentres.id))
      .where(eq(payrollGlMappings.companyId, companyId))
      .orderBy(payrollGlMappings.postingSide, payrollGlMappings.mappingLabel);

    res.json(
      mappings.map((m) => ({
        ...m.mapping,
        accountCode: m.glAccount?.accountCode || null,
        accountName: m.glAccount?.accountName || 'Unmapped Account',
        accountType: m.glAccount?.accountType || null,
        costCentreCode: m.costCentre?.costCentreCode || null,
        costCentreName: m.costCentre?.costCentreName || null,
      }))
    );
  } catch (error: any) {
    console.error('Error fetching GL mappings:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch GL mappings' });
  }
});

accountingIntegrationRouter.post('/gl-mappings/save-batch', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId, mappings } = req.body;
    if (!companyId || !Array.isArray(mappings)) {
      return res.status(400).json({ error: 'companyId and mappings array are required' });
    }

    for (const item of mappings) {
      if (item.id) {
        await db
          .update(payrollGlMappings)
          .set({
            glAccountId: sanitizeUuid(item.glAccountId) || null,
            costCentreId: sanitizeUuid(item.costCentreId) || null,
            postingSide: item.postingSide || 'DEBIT',
            description: item.description?.trim() || null,
            updatedAt: new Date(),
          })
          .where(eq(payrollGlMappings.id, item.id));
      } else {
        await db.insert(payrollGlMappings).values({
          companyId,
          mappingKey: item.mappingKey,
          mappingLabel: item.mappingLabel,
          componentType: item.componentType || 'EARNING',
          postingSide: item.postingSide || 'DEBIT',
          glAccountId: sanitizeUuid(item.glAccountId) || null,
          costCentreId: sanitizeUuid(item.costCentreId) || null,
          description: item.description?.trim() || null,
        });
      }
    }

    res.json({ success: true, message: 'GL mappings updated successfully' });
  } catch (error: any) {
    console.error('Error saving GL mappings:', error);
    res.status(500).json({ error: error.message || 'Failed to save GL mappings' });
  }
});

// ============================================================================
// 4. BALANCED JOURNAL VOUCHER (JV) CALCULATION ENGINE
// ============================================================================

export interface JournalVoucherLine {
  lineNumber: number;
  costCentreCode: string;
  costCentreName: string;
  departmentName: string;
  accountCode: string;
  accountName: string;
  postingSide: 'DEBIT' | 'CREDIT';
  debit: number;
  credit: number;
  narration: string;
}

export interface JournalVoucherResult {
  periodId: string;
  periodName: string;
  salaryMonth: string;
  companyName: string;
  companyCode: string;
  voucherNumber: string;
  voucherDate: string;
  totalDebit: number;
  totalCredit: number;
  variance: number;
  isBalanced: boolean;
  totalEmployees: number;
  grossPayroll: number;
  totalDeductions: number;
  netPayroll: number;
  bankDisbursementTotal: number;
  cashDisbursementTotal: number;
  eobiEmployerTotal: number;
  pessiEmployerTotal: number;
  lines: JournalVoucherLine[];
}

export async function calculatePayrollJournalVoucher(periodId: string): Promise<JournalVoucherResult> {
  const cleanPeriodId = sanitizeUuid(periodId);
  if (!cleanPeriodId) throw new Error('Invalid payroll period ID');

  const [period] = await db.select().from(payrollPeriods).where(eq(payrollPeriods.id, cleanPeriodId));
  if (!period) throw new Error('Payroll period not found');

  const [company] = await db.select().from(companies).where(eq(companies.id, period.companyId));
  const companyName = company?.companyName || 'Continental Packaging Industries';
  const companyCode = company?.companyCode || 'CPI';

  // Fetch all employee results for this period
  const empResults = await db
    .select({
      res: payrollEmployeeResults,
      emp: employees,
      dept: departments,
      cc: costCentres,
    })
    .from(payrollEmployeeResults)
    .innerJoin(employees, eq(payrollEmployeeResults.employeeId, employees.id))
    .leftJoin(departments, eq(payrollEmployeeResults.departmentId, departments.id))
    .leftJoin(costCentres, eq(employees.costCentreId, costCentres.id))
    .where(eq(payrollEmployeeResults.payrollPeriodId, cleanPeriodId));

  // Fetch configured GL mappings and accounts for this company (with resilient fallback)
  const mappingByKey = new Map<string, { code: string; name: string }>();
  try {
    const mappingsRaw = await db
      .select({
        mapping: payrollGlMappings,
        glAccount: glAccounts,
      })
      .from(payrollGlMappings)
      .leftJoin(glAccounts, eq(payrollGlMappings.glAccountId, glAccounts.id))
      .where(eq(payrollGlMappings.companyId, period.companyId));

    for (const m of mappingsRaw) {
      if (m.glAccount) {
        mappingByKey.set(m.mapping.mappingKey, {
          code: m.glAccount.accountCode,
          name: m.glAccount.accountName,
        });
      }
    }
  } catch (mapErr) {
    console.warn('[AccountingJV] Using default GL account mappings fallback:', mapErr);
  }

  // Fallback map if accounts aren't explicitly mapped yet
  const getAccount = (key: string, defaultCode: string, defaultName: string) => {
    const configured = mappingByKey.get(key);
    if (configured) return configured;
    return { code: defaultCode, name: defaultName };
  };

  // Grouped aggregation by (CostCentre, Department, GLAccount, Narration, PostingSide)
  const lineMap = new Map<string, JournalVoucherLine>();

  const addAmount = (
    costCentreCode: string,
    costCentreName: string,
    departmentName: string,
    account: { code: string; name: string },
    postingSide: 'DEBIT' | 'CREDIT',
    amount: number,
    narration: string
  ) => {
    if (!amount || amount <= 0) return;
    const rounded = Math.round(amount * 100) / 100;
    if (rounded <= 0) return;

    const key = `${costCentreCode}|${departmentName}|${account.code}|${postingSide}`;
    const existing = lineMap.get(key);
    if (existing) {
      if (postingSide === 'DEBIT') {
        existing.debit = Math.round((existing.debit + rounded) * 100) / 100;
      } else {
        existing.credit = Math.round((existing.credit + rounded) * 100) / 100;
      }
    } else {
      lineMap.set(key, {
        lineNumber: 0,
        costCentreCode,
        costCentreName,
        departmentName,
        accountCode: account.code,
        accountName: account.name,
        postingSide,
        debit: postingSide === 'DEBIT' ? rounded : 0,
        credit: postingSide === 'CREDIT' ? rounded : 0,
        narration,
      });
    }
  };

  let totalEmployees = 0;
  let grossPayroll = 0;
  let totalDeductions = 0;
  let netPayroll = 0;
  let bankDisbursementTotal = 0;
  let cashDisbursementTotal = 0;
  let eobiEmployerTotal = 0;
  let pessiEmployerTotal = 0;

  for (const r of empResults) {
    totalEmployees++;
    const row = r.res;
    const ccCode = r.cc?.costCentreCode || 'CC-GEN';
    const ccName = r.cc?.costCentreName || 'General Operations';
    const deptName = r.dept?.departmentName || 'Operations';

    const basicSalary = Number(row.basicSalary || 0);
    const hra = Number(row.hraAllowance || 0);
    const medical = Number(row.medicalAllowance || 0);
    const conveyance = Number(row.conveyanceAllowance || 0);
    const fuel = Number(row.fuelAllowance || 0);
    const utility = Number(row.utilityAllowance || 0);
    const special = Number(row.specialAllowance || 0);
    const otherAllow = Number(row.otherAllowances || 0);
    const overtime = Number(row.overtimeAmount || 0);
    const bonus = Number(row.bonusAmount || 0) + Number(row.incentiveAmount || 0) + Number(row.commissionAmount || 0);
    const arrears = Number(row.arrearsAmount || 0);
    const otherEarnings = Number(row.otherEarnings || 0);

    const taxDed = Number(row.taxDeduction || 0);
    const eobiEmp = Number(row.eobiDeduction || 0);
    const pessiEmp = Number(row.pessiDeduction || 0);
    const loanDed = Number(row.loanDeduction || 0);
    const otherDed = Number(row.otherDeductions || 0) + Number(row.attendanceDeduction || 0) + Number(row.lwpDeduction || 0);

    const eobiCo = Number(row.eobiEmployerAmount || 0);
    const pessiCo = Number(row.pessiEmployerAmount || 0);

    const netSalary = Number(row.netSalary || 0);
    const bankPay = Number(row.bankTransferPayable || 0);
    const cashPay = Number(row.cashSalaryPayable || 0);

    const rowTotalEarnings =
      Number(row.totalEarnings || 0) > 0
        ? Number(row.totalEarnings || 0)
        : basicSalary + hra + medical + conveyance + fuel + utility + special + otherAllow + overtime + bonus + arrears + otherEarnings;

    grossPayroll += rowTotalEarnings;
    totalDeductions += Number(row.totalDeductions || 0);
    netPayroll += netSalary;
    eobiEmployerTotal += eobiCo;
    pessiEmployerTotal += pessiCo;
    bankDisbursementTotal += bankPay;
    cashDisbursementTotal += cashPay;

    // --- DEBITS (Expenses by Cost Centre / Department) ---
    addAmount(ccCode, ccName, deptName, getAccount('BASIC_SALARY', '51100', 'Direct Wages & Basic Salaries - Plant'), 'DEBIT', basicSalary, `Basic Salaries - ${deptName}`);
    addAmount(ccCode, ccName, deptName, getAccount('HRA', '51120', 'House Rent Allowance (HRA)'), 'DEBIT', hra, `House Rent Allowance - ${deptName}`);
    addAmount(ccCode, ccName, deptName, getAccount('MEDICAL', '51130', 'Medical Allowance'), 'DEBIT', medical, `Medical Allowance - ${deptName}`);
    addAmount(ccCode, ccName, deptName, getAccount('CONVEYANCE', '51140', 'Conveyance Allowance'), 'DEBIT', conveyance, `Conveyance Allowance - ${deptName}`);
    addAmount(ccCode, ccName, deptName, getAccount('FUEL', '51160', 'Fuel & Vehicle Allowance'), 'DEBIT', fuel, `Fuel Allowance - ${deptName}`);
    addAmount(ccCode, ccName, deptName, getAccount('UTILITY', '51150', 'Utility & Special Allowances'), 'DEBIT', utility + special + otherAllow, `Utilities & Special Allowances - ${deptName}`);
    addAmount(ccCode, ccName, deptName, getAccount('OVERTIME', '51110', 'Overtime Wages - Plant Operations'), 'DEBIT', overtime, `Overtime Wages - ${deptName}`);
    addAmount(ccCode, ccName, deptName, getAccount('BONUS', '51170', 'Production Bonuses & Incentives'), 'DEBIT', bonus, `Bonus & Performance Incentive - ${deptName}`);
    addAmount(ccCode, ccName, deptName, getAccount('ARREARS', '51180', 'Payroll Arrears & Prior Adjustments'), 'DEBIT', arrears + otherEarnings, `Arrears & Prior Adjustments - ${deptName}`);

    // Statutory Employer Expenses (Debits)
    addAmount(ccCode, ccName, deptName, getAccount('EOBI_EMPLOYER_EXPENSE', '51200', 'Employer EOBI Contribution (5%)'), 'DEBIT', eobiCo, `Employer EOBI Contribution (5%) - ${deptName}`);
    addAmount(ccCode, ccName, deptName, getAccount('PESSI_EMPLOYER_EXPENSE', '51210', 'Employer PESSI Contribution (6%)'), 'DEBIT', pessiCo, `Employer PESSI Social Security (6%) - ${deptName}`);

    // --- CREDITS (Liabilities & Clearing Accounts) ---
    // Statutory Liabilities & Deductions (Credit)
    addAmount('—', 'Company Central', 'Finance', getAccount('TAX_WITHHOLDING', '21010', 'Income Tax Withholding Payable (FBR Sec 149)'), 'CREDIT', taxDed, `Income Tax Withheld (FBR Sec 149) - ${period.periodName}`);
    addAmount('—', 'Company Central', 'Finance', getAccount('EOBI_PAYABLE', '21020', 'EOBI Contribution Payable (Employee + Employer)'), 'CREDIT', eobiEmp + eobiCo, `EOBI Payable (1% Emp + 5% Co) - ${period.periodName}`);
    addAmount('—', 'Company Central', 'Finance', getAccount('PESSI_PAYABLE', '21030', 'PESSI Social Security Contribution Payable'), 'CREDIT', pessiEmp + pessiCo, `PESSI Social Security Payable (6%) - ${period.periodName}`);
    addAmount('—', 'Company Central', 'Finance', getAccount('LOAN_RECOVERY', '11050', 'Staff Loans & Salary Advance Recovery'), 'CREDIT', loanDed, `Employee Loan & Salary Advance Recovery - ${period.periodName}`);
    addAmount('—', 'Company Central', 'Finance', getAccount('OTHER_DEDUCTIONS', '21090', 'Other Payroll Deductions & Withholdings'), 'CREDIT', otherDed, `Other Deductions & Adjustments - ${period.periodName}`);

    // Net Salary Clearing Accounts (Credit)
    // If bankPay or cashPay was set, credit appropriate account; otherwise fallback to bank clearing for net
    if (bankPay > 0 || cashPay > 0) {
      if (bankPay > 0) {
        addAmount('—', 'Company Central', 'Finance', getAccount('BANK_CLEARING', '10100', 'Net Salaries Payable - Bank Clearing (HBL)'), 'CREDIT', bankPay, `Net Salaries Payout via HBL Corporate Banking - ${period.periodName}`);
      }
      if (cashPay > 0) {
        addAmount('—', 'Company Central', 'Finance', getAccount('CASH_CLEARING', '10010', 'Net Salaries Payable - Cash in Hand Clearing'), 'CREDIT', cashPay, `Net Wages Cash Payout Register - ${period.periodName}`);
      }
    } else {
      addAmount('—', 'Company Central', 'Finance', getAccount('BANK_CLEARING', '10100', 'Net Salaries Payable - Bank Clearing (HBL)'), 'CREDIT', netSalary, `Net Salaries Payout - ${period.periodName}`);
    }
  }

  // Calculate totals and sort lines (Debits first, then Credits)
  const allLines = Array.from(lineMap.values());
  allLines.sort((a, b) => {
    if (a.postingSide === 'DEBIT' && b.postingSide === 'CREDIT') return -1;
    if (a.postingSide === 'CREDIT' && b.postingSide === 'DEBIT') return 1;
    return a.accountCode.localeCompare(b.accountCode);
  });

  allLines.forEach((l, idx) => {
    l.lineNumber = idx + 1;
  });

  const totalDebit = Math.round(allLines.reduce((acc, l) => acc + l.debit, 0) * 100) / 100;
  const totalCredit = Math.round(allLines.reduce((acc, l) => acc + l.credit, 0) * 100) / 100;
  const variance = Math.round(Math.abs(totalDebit - totalCredit) * 100) / 100;
  const isBalanced = variance < 0.05; // Accept within 5 paisas for floating point rounding

  const rawMonthToken = String(period.salaryMonth || period.periodName || 'PERIOD').replace(/[^A-Za-z0-9]/g, '').slice(0, 20);
  const voucherNumber = `JV-PAY-${rawMonthToken}`;
  const voucherDate = period.finalizedDate
    ? new Date(period.finalizedDate).toISOString().slice(0, 10)
    : period.endDate;

  return {
    periodId: period.id,
    periodName: period.periodName,
    salaryMonth: period.salaryMonth,
    companyName,
    companyCode,
    voucherNumber,
    voucherDate,
    totalDebit,
    totalCredit,
    variance,
    isBalanced,
    totalEmployees,
    grossPayroll: Math.round(grossPayroll * 100) / 100,
    totalDeductions: Math.round(totalDeductions * 100) / 100,
    netPayroll: Math.round(netPayroll * 100) / 100,
    bankDisbursementTotal: Math.round(bankDisbursementTotal * 100) / 100,
    cashDisbursementTotal: Math.round(cashDisbursementTotal * 100) / 100,
    eobiEmployerTotal: Math.round(eobiEmployerTotal * 100) / 100,
    pessiEmployerTotal: Math.round(pessiEmployerTotal * 100) / 100,
    lines: allLines,
  };
}

accountingIntegrationRouter.get('/journal-voucher/:periodId', async (req: AuthRequest, res: Response) => {
  try {
    const { periodId } = req.params;
    const jv = await calculatePayrollJournalVoucher(periodId);
    res.json(jv);
  } catch (error: any) {
    console.error('Error generating journal voucher:', error);
    res.status(500).json({ error: error.message || 'Failed to generate journal voucher' });
  }
});

// ============================================================================
// 5. OPTION B: MONTHLY EXCEL VOUCHER EXPORT (MANUAL PUSH TO NETSOL / ANY ERP)
// ============================================================================

accountingIntegrationRouter.get('/journal-voucher/:periodId/excel', async (req: AuthRequest, res: Response) => {
  try {
    const cleanPeriodId = sanitizeUuid(req.params.periodId);
    if (!cleanPeriodId) {
      return res.status(400).json({ error: 'Invalid or missing payroll period ID for JV Excel export.' });
    }
    const jv = await calculatePayrollJournalVoucher(cleanPeriodId);

    // Create a new workbook
    const wb = XLSX.utils.book_new();

    // ----------------------------------------------------
    // Sheet 1: Universal Standard Journal Voucher (JV)
    // ----------------------------------------------------
    const sheet1Data: any[] = [
      [jv.companyName.toUpperCase()],
      ['MONTHLY PAYROLL ACCOUNTING JOURNAL VOUCHER (JV)'],
      [`Period: ${jv.periodName} (${jv.salaryMonth})`, '', `Voucher Ref: ${jv.voucherNumber}`, '', `Date: ${jv.voucherDate}`],
      [`Status: ${jv.isBalanced ? 'BALANCED (Σ Debits = Σ Credits)' : 'UNBALANCED VARIANCE DETECTED'}`, '', `Employees: ${jv.totalEmployees}`, '', 'Currency: PKR'],
      [], // blank row
      [
        'Line #',
        'Cost Centre Code',
        'Cost Centre Name',
        'Department',
        'GL Account Code',
        'GL Account Title',
        'Debit (PKR)',
        'Credit (PKR)',
        'Narration / Description',
      ],
    ];

    jv.lines.forEach((l) => {
      sheet1Data.push([
        l.lineNumber,
        l.costCentreCode,
        l.costCentreName,
        l.departmentName,
        l.accountCode,
        l.accountName,
        l.debit > 0 ? l.debit : 0,
        l.credit > 0 ? l.credit : 0,
        l.narration,
      ]);
    });

    // Summary Totals
    sheet1Data.push([]);
    sheet1Data.push([
      'TOTALS',
      '',
      '',
      '',
      '',
      'VOUCHER TOTAL AMOUNT (PKR)',
      jv.totalDebit,
      jv.totalCredit,
      jv.isBalanced ? '✓ VERIFIED BALANCED (0.00 Variance)' : `⚠ VARIANCE DETECTED: Rs. ${jv.variance}`,
    ]);

    sheet1Data.push([]);
    sheet1Data.push(['AUDIT & ACCOUNTING SIGN-OFF MATRIX:']);
    sheet1Data.push(['Prepared By (Payroll Accountant):', '__________________', 'Audited By (Internal Audit):', '__________________']);
    sheet1Data.push(['Verified By (Manager HR & Admin):', '__________________', 'Approved By (Chief Financial Officer):', '__________________']);

    const ws1 = XLSX.utils.aoa_to_sheet(sheet1Data);

    // Column widths for Sheet 1
    ws1['!cols'] = [
      { wch: 8 },  // Line #
      { wch: 18 }, // Cost Centre Code
      { wch: 28 }, // Cost Centre Name
      { wch: 20 }, // Department
      { wch: 16 }, // GL Account Code
      { wch: 38 }, // GL Account Title
      { wch: 18 }, // Debit
      { wch: 18 }, // Credit
      { wch: 45 }, // Narration
    ];

    XLSX.utils.book_append_sheet(wb, ws1, 'Standard Journal Voucher');

    // ----------------------------------------------------
    // Sheet 2: NetSol & ERP Batch Upload Table
    // (Arranged specifically for manual or CSV import into NetSol Financials)
    // ----------------------------------------------------
    const sheet2Data: any[] = [
      ['JV_DATE', 'VOUCHER_NO', 'GL_CODE', 'GL_NAME', 'COST_CENTER_CODE', 'DEBIT_AMOUNT', 'CREDIT_AMOUNT', 'NARRATION'],
    ];

    jv.lines.forEach((l) => {
      sheet2Data.push([
        jv.voucherDate,
        jv.voucherNumber,
        l.accountCode,
        l.accountName,
        l.costCentreCode !== '—' ? l.costCentreCode : '0000',
        l.debit > 0 ? l.debit : 0,
        l.credit > 0 ? l.credit : 0,
        l.narration,
      ]);
    });

    const ws2 = XLSX.utils.aoa_to_sheet(sheet2Data);
    ws2['!cols'] = [
      { wch: 12 }, { wch: 18 }, { wch: 14 }, { wch: 32 }, { wch: 18 }, { wch: 16 }, { wch: 16 }, { wch: 45 }
    ];
    XLSX.utils.book_append_sheet(wb, ws2, 'NetSol Batch Upload');

    // ----------------------------------------------------
    // Sheet 3: Cost Centre Payroll Cost Distribution Summary
    // ----------------------------------------------------
    const ccMap = new Map<string, { code: string; name: string; debitTotal: number }>();
    jv.lines.forEach((l) => {
      if (l.postingSide === 'DEBIT' && l.debit > 0) {
        const existing = ccMap.get(l.costCentreCode);
        if (existing) {
          existing.debitTotal += l.debit;
        } else {
          ccMap.set(l.costCentreCode, {
            code: l.costCentreCode,
            name: l.costCentreName,
            debitTotal: l.debit,
          });
        }
      }
    });

    const sheet3Data: any[] = [
      ['COST CENTRE PAYROLL EXPENSE DISTRIBUTION SUMMARY'],
      [`Period: ${jv.periodName} (${jv.salaryMonth})`, '', `Generated: ${formatDate(new Date())}`],
      [],
      ['Cost Centre Code', 'Cost Centre Description', 'Allocated Payroll Expense (PKR)', '% of Total Gross Payroll'],
    ];

    Array.from(ccMap.values()).forEach((item) => {
      const pct = jv.totalDebit > 0 ? ((item.debitTotal / jv.totalDebit) * 100).toFixed(2) : '0.00';
      sheet3Data.push([item.code, item.name, Math.round(item.debitTotal * 100) / 100, `${pct}%`]);
    });

    sheet3Data.push([]);
    sheet3Data.push(['TOTAL EXPENSE ALLOCATED', '', jv.totalDebit, '100.00%']);

    const ws3 = XLSX.utils.aoa_to_sheet(sheet3Data);
    ws3['!cols'] = [{ wch: 20 }, { wch: 35 }, { wch: 25 }, { wch: 20 }];
    XLSX.utils.book_append_sheet(wb, ws3, 'Cost Centre Summary');

    // Generate binary buffer
    const rawBuf = await XLSX.writeBuffer(wb);
    const excelBuffer = Buffer.isBuffer(rawBuf) ? rawBuf : Buffer.from(rawBuf);

    // Log the download event in accounting_sync_logs (non-fatal if table or user FK unavailable)
    try {
      const [periodRec] = await db
        .select({ companyId: payrollPeriods.companyId })
        .from(payrollPeriods)
        .where(eq(payrollPeriods.id, cleanPeriodId))
        .limit(1);
      if (periodRec?.companyId) {
        await db.insert(accountingSyncLogs).values({
          companyId: sanitizeUuid(periodRec.companyId)!,
          payrollPeriodId: cleanPeriodId,
          voucherNumber: jv.voucherNumber.slice(0, 50),
          syncType: 'EXCEL_EXPORT',
          targetSoftware: 'NetSol & Standard Excel',
          status: 'SUCCESS',
          totalDebit: String(jv.totalDebit),
          totalCredit: String(jv.totalCredit),
          recordsCount: jv.lines.length,
          syncedBy: req.dbUser?.id || null,
          syncedAt: new Date(),
        });
      }
    } catch (logErr) {
      console.warn('[AccountingJV] Sync log insert skipped (non-fatal):', logErr);
    }

    const safeCode = String(jv.companyCode || 'CPI').replace(/[^A-Za-z0-9_-]/g, '_');
    const safeMonth = String(jv.salaryMonth || 'Period').replace(/[^A-Za-z0-9_-]/g, '_');
    const safeFileName = `Payroll_Accounting_JV_${safeCode}_${safeMonth}.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
    res.setHeader('Content-Length', String(excelBuffer.length));
    res.setHeader('Cache-Control', 'no-store');
    res.send(excelBuffer);
  } catch (error: any) {
    console.error('Error exporting accounting JV Excel:', error);
    res.status(500).json({ error: error.message || 'Failed to export accounting Excel voucher' });
  }
});

// ============================================================================
// 6. OPTION A: SOFTWARE-TO-SOFTWARE INTEGRATION (OUTBOUND PUSH & INBOUND API)
// ============================================================================

/**
 * Fetch ERP / Software integration configuration
 */
accountingIntegrationRouter.get('/integration/config', async (req: AuthRequest, res: Response) => {
  try {
    const companyId = sanitizeUuid(req.query.companyId);
    if (!companyId) return res.status(400).json({ error: 'companyId is required' });

    let [config] = await db
      .select()
      .from(accountingIntegrationConfigs)
      .where(eq(accountingIntegrationConfigs.companyId, companyId))
      .limit(1);

    if (!config) {
      // Create default configuration for NetSol Financials
      const generatedInboundKey = `netsol_key_${crypto.randomBytes(16).toString('hex')}`;
      [config] = await db
        .insert(accountingIntegrationConfigs)
        .values({
          companyId,
          softwareName: 'NetSol Financials',
          targetUrl: 'https://erp.netsol.com/api/v1/gl/vouchers/import',
          authType: 'BEARER_TOKEN',
          exportFormat: 'NETSOL_STANDARD_JSON',
          inboundApiKey: generatedInboundKey,
          autoPushOnFinalize: false,
          status: 'ACTIVE',
        })
        .returning();
    }

    res.json(config);
  } catch (error: any) {
    console.error('Error fetching integration config:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch integration configuration' });
  }
});

/**
 * Save or update integration configuration
 */
accountingIntegrationRouter.post('/integration/config', async (req: AuthRequest, res: Response) => {
  try {
    const {
      companyId,
      softwareName = 'NetSol Financials',
      targetUrl,
      authType = 'BEARER_TOKEN',
      apiKey,
      apiSecret,
      exportFormat = 'NETSOL_STANDARD_JSON',
      customHeadersJson,
      autoPushOnFinalize = false,
      status = 'ACTIVE',
    } = req.body;

    if (!companyId) return res.status(400).json({ error: 'companyId is required' });

    const [existing] = await db
      .select()
      .from(accountingIntegrationConfigs)
      .where(eq(accountingIntegrationConfigs.companyId, companyId))
      .limit(1);

    let config;
    if (existing) {
      [config] = await db
        .update(accountingIntegrationConfigs)
        .set({
          softwareName,
          targetUrl: targetUrl?.trim() || null,
          authType,
          apiKey: apiKey?.trim() || null,
          apiSecret: apiSecret?.trim() || null,
          exportFormat,
          customHeadersJson: customHeadersJson || null,
          autoPushOnFinalize: !!autoPushOnFinalize,
          status,
          updatedAt: new Date(),
        })
        .where(eq(accountingIntegrationConfigs.id, existing.id))
        .returning();
    } else {
      const generatedInboundKey = `netsol_key_${crypto.randomBytes(16).toString('hex')}`;
      [config] = await db
        .insert(accountingIntegrationConfigs)
        .values({
          companyId,
          softwareName,
          targetUrl: targetUrl?.trim() || null,
          authType,
          apiKey: apiKey?.trim() || null,
          apiSecret: apiSecret?.trim() || null,
          exportFormat,
          customHeadersJson: customHeadersJson || null,
          inboundApiKey: generatedInboundKey,
          autoPushOnFinalize: !!autoPushOnFinalize,
          status,
        })
        .returning();
    }

    res.json({ success: true, config });
  } catch (error: any) {
    console.error('Error saving integration config:', error);
    res.status(500).json({ error: error.message || 'Failed to save integration config' });
  }
});

/**
 * Push balanced Journal Voucher payload directly to NetSol or configured external ERP endpoint
 */
accountingIntegrationRouter.post('/integration/push/:periodId', async (req: AuthRequest, res: Response) => {
  try {
    const { periodId } = req.params;
    const jv = await calculatePayrollJournalVoucher(periodId);

    const [period] = await db.select().from(payrollPeriods).where(eq(payrollPeriods.id, periodId));
    if (!period) return res.status(404).json({ error: 'Period not found' });

    const [config] = await db
      .select()
      .from(accountingIntegrationConfigs)
      .where(eq(accountingIntegrationConfigs.companyId, period.companyId))
      .limit(1);

    if (!config || !config.targetUrl) {
      return res.status(400).json({
        error: 'Target URL is not configured. Please set the NetSol / ERP integration endpoint in settings.',
      });
    }

    // Prepare NetSol Standard JSON payload
    const payload = {
      sourceSystem: 'HRMS_ENTERPRISE',
      companyCode: jv.companyCode,
      companyName: jv.companyName,
      voucherNumber: jv.voucherNumber,
      voucherDate: jv.voucherDate,
      period: jv.salaryMonth,
      currency: 'PKR',
      totalDebit: jv.totalDebit,
      totalCredit: jv.totalCredit,
      variance: jv.variance,
      isBalanced: jv.isBalanced,
      totalEmployees: jv.totalEmployees,
      summary: {
        grossPayroll: jv.grossPayroll,
        totalDeductions: jv.totalDeductions,
        netPayroll: jv.netPayroll,
        bankPayout: jv.bankDisbursementTotal,
        cashPayout: jv.cashDisbursementTotal,
      },
      lines: jv.lines.map((l) => ({
        lineNumber: l.lineNumber,
        costCenterCode: l.costCentreCode !== '—' ? l.costCentreCode : '0000',
        costCenterName: l.costCentreName,
        department: l.departmentName,
        accountCode: l.accountCode,
        accountName: l.accountName,
        postingSide: l.postingSide,
        debit: l.debit,
        credit: l.credit,
        description: l.narration,
      })),
    };

    // Prepare HTTP headers
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Origin-System': 'HRMS',
    };

    if (config.authType === 'BEARER_TOKEN' && config.apiKey) {
      headers['Authorization'] = `Bearer ${config.apiKey}`;
    } else if (config.authType === 'API_KEY' && config.apiKey) {
      headers['x-api-key'] = config.apiKey;
    } else if (config.authType === 'BASIC_AUTH' && config.apiKey) {
      headers['Authorization'] = `Basic ${Buffer.from(`${config.apiKey}:${config.apiSecret || ''}`).toString('base64')}`;
    }

    if (config.customHeadersJson && typeof config.customHeadersJson === 'object') {
      Object.assign(headers, config.customHeadersJson);
    }

    let httpStatusCode = 200;
    let responseBody: any = null;
    let pushSuccess = false;
    let errorMsg: string | null = null;

    try {
      const response = await fetch(config.targetUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });

      httpStatusCode = response.status;
      const text = await response.text();
      try {
        responseBody = JSON.parse(text);
      } catch {
        responseBody = { rawResponse: text };
      }

      pushSuccess = response.ok;
      if (!pushSuccess) {
        errorMsg = `External ERP returned HTTP ${response.status}: ${JSON.stringify(responseBody)}`;
      }
    } catch (netErr: any) {
      httpStatusCode = 0;
      pushSuccess = false;
      errorMsg = netErr.message || 'Network connection to ERP server failed or timed out.';
      responseBody = { error: errorMsg };
    }

    // Save sync audit record
    const [log] = await db
      .insert(accountingSyncLogs)
      .values({
        companyId: period.companyId,
        payrollPeriodId: periodId,
        voucherNumber: jv.voucherNumber,
        syncType: 'OUTBOUND_PUSH',
        targetSoftware: config.softwareName || 'NetSol Financials',
        status: pushSuccess ? 'SUCCESS' : 'FAILED',
        httpStatusCode,
        totalDebit: String(jv.totalDebit),
        totalCredit: String(jv.totalCredit),
        recordsCount: jv.lines.length,
        requestPayload: payload,
        responsePayload: responseBody,
        errorMessage: errorMsg,
        syncedBy: req.dbUser?.id || null,
        syncedAt: new Date(),
      })
      .returning();

    if (pushSuccess) {
      res.json({
        success: true,
        message: `Successfully synchronized payroll voucher ${jv.voucherNumber} to ${config.softwareName}!`,
        httpStatusCode,
        logId: log.id,
        response: responseBody,
      });
    } else {
      res.status(502).json({
        success: false,
        error: errorMsg,
        httpStatusCode,
        logId: log.id,
        response: responseBody,
      });
    }
  } catch (error: any) {
    console.error('Error pushing journal voucher to ERP:', error);
    res.status(500).json({ error: error.message || 'Failed to push journal voucher to external software' });
  }
});

/**
 * Fetch sync audit logs
 */
accountingIntegrationRouter.get('/integration/logs', async (req: AuthRequest, res: Response) => {
  try {
    const companyId = sanitizeUuid(req.query.companyId);
    if (!companyId) return res.status(400).json({ error: 'companyId is required' });

    const logs = await db
      .select({
        log: accountingSyncLogs,
        period: payrollPeriods,
      })
      .from(accountingSyncLogs)
      .leftJoin(payrollPeriods, eq(accountingSyncLogs.payrollPeriodId, payrollPeriods.id))
      .where(eq(accountingSyncLogs.companyId, companyId))
      .orderBy(desc(accountingSyncLogs.syncedAt))
      .limit(50);

    res.json(
      logs.map((l) => ({
        ...l.log,
        periodName: l.period?.periodName || '—',
        salaryMonth: l.period?.salaryMonth || '—',
      }))
    );
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch sync audit logs' });
  }
});

// ============================================================================
// 7. INBOUND REST API (FOR NETSOL / ERP TO PULL FROM HRMS)
// ============================================================================

accountingIntegrationRouter.get('/v1/pull-voucher', async (req, res: Response) => {
  try {
    const apiKey = (req.headers['x-api-key'] || req.query.apiKey) as string;
    const periodId = req.query.periodId as string;
    const salaryMonth = req.query.salaryMonth as string;

    if (!apiKey) {
      return res.status(401).json({ error: 'Missing x-api-key authorization header or apiKey parameter' });
    }

    // Validate inbound API key against configs
    const [config] = await db
      .select()
      .from(accountingIntegrationConfigs)
      .where(eq(accountingIntegrationConfigs.inboundApiKey, apiKey))
      .limit(1);

    if (!config) {
      return res.status(403).json({ error: 'Invalid or unauthorized inbound API key' });
    }

    // Resolve target period
    let targetPeriodId = periodId;
    if (!targetPeriodId && salaryMonth) {
      const [found] = await db
        .select()
        .from(payrollPeriods)
        .where(and(eq(payrollPeriods.companyId, config.companyId), eq(payrollPeriods.salaryMonth, salaryMonth)))
        .limit(1);
      targetPeriodId = found?.id;
    }

    if (!targetPeriodId) {
      // Pick latest finalized period
      const [latest] = await db
        .select()
        .from(payrollPeriods)
        .where(eq(payrollPeriods.companyId, config.companyId))
        .orderBy(desc(payrollPeriods.startDate))
        .limit(1);
      targetPeriodId = latest?.id;
    }

    if (!targetPeriodId) {
      return res.status(404).json({ error: 'No payroll period found to generate journal voucher' });
    }

    const jv = await calculatePayrollJournalVoucher(targetPeriodId);

    // Record inbound pull audit log
    await db.insert(accountingSyncLogs).values({
      companyId: config.companyId,
      payrollPeriodId: targetPeriodId,
      voucherNumber: jv.voucherNumber,
      syncType: 'INBOUND_PULL',
      targetSoftware: config.softwareName || 'NetSol Financials (Inbound Pull)',
      status: 'SUCCESS',
      httpStatusCode: 200,
      totalDebit: String(jv.totalDebit),
      totalCredit: String(jv.totalCredit),
      recordsCount: jv.lines.length,
      syncedAt: new Date(),
    });

    res.json({
      success: true,
      source: 'HRMS_ENTERPRISE',
      pulledAt: new Date().toISOString(),
      voucher: jv,
    });
  } catch (error: any) {
    console.error('Inbound voucher pull error:', error);
    res.status(500).json({ error: error.message || 'Failed to pull payroll voucher' });
  }
});
