import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildRealPayrollAnalytics } from './analyticsPayrollHelper.ts';

describe('buildRealPayrollAnalytics', () => {
  it('returns zero figures and empty comparison arrays when no salary is finalized or draft-calculated', () => {
    const res = buildRealPayrollAnalytics({
      periods: [{ id: 'p1', periodName: 'Nov 2026', salaryMonth: '2026-11', status: 'OPEN' }],
      finalizedResults: [],
      draftBatches: [],
      draftResults: [],
      departments: [{ id: 'd1', departmentName: 'Production' }],
    });

    assert.equal(res.payrollSummary.status, 'NOT_FINALIZED');
    assert.equal(res.payrollSummary.payrollPeriodLabel, 'Nov 2026 (Not Calculated)');
    assert.equal(res.payrollSummary.totalGrossSalary, 0);
    assert.equal(res.payrollSummary.totalNetSalary, 0);
    assert.equal(res.payrollSummary.totalIncomeTax, 0);
    assert.equal(res.payrollSummary.totalEmployeeEOBI, 0);
    assert.equal(res.payrollSummary.monthOnMonthComparison.length, 0);
    assert.equal(res.payrollSummary.byDepartmentPayroll.length, 0);
    assert.equal(res.manpowerCost.totalEmployerManpowerCost, 0);
    assert.equal(res.financialOverview.grossPayroll, 0);
  });

  it('uses real draft calculated batch results when salary is calculated in draft but not finalized yet', () => {
    const res = buildRealPayrollAnalytics({
      periods: [{ id: 'p1', periodName: 'December 2026', salaryMonth: '2026-12', status: 'CALCULATED' }],
      finalizedResults: [],
      draftBatches: [
        { id: 'b-discarded', payrollPeriodId: 'p1', status: 'DRAFT_DISCARDED', isCurrent: false },
        { id: 'b-current', payrollPeriodId: 'p1', status: 'DRAFT_READY', isCurrent: true },
      ],
      draftResults: [
        {
          payrollPeriodId: 'p1',
          draftBatchId: 'b-discarded',
          employeeId: 'e1',
          departmentId: 'd1',
          grossSalary: '9999999',
          netSalary: '9999999',
        },
        {
          payrollPeriodId: 'p1',
          draftBatchId: 'b-current',
          employeeId: 'e1',
          departmentId: 'd1',
          basicSalary: '60000',
          allowancesTotal: '20000',
          grossSalary: '80000',
          totalEarnings: '85000',
          fuelAllowance: '5000',
          overtimeAmount: '2500',
          taxDeduction: '3000',
          loanDeduction: '2000',
          eobiDeduction: '370',
          eobiEmployerAmount: '1850',
          pessiEmployerAmount: '1500',
          totalDeductions: '5370',
          netSalary: '79630',
          bankTransferPayable: '79630',
          cashSalaryPayable: '0',
          totalEmployerCost: '88350',
        },
      ],
      departments: [{ id: 'd1', departmentName: 'Accounts & Finance' }],
    });

    assert.equal(res.payrollSummary.status, 'DRAFT_CALCULATED');
    assert.equal(res.payrollSummary.payrollPeriodLabel, 'December 2026 (Draft Calculated (Unfinalized))');
    assert.equal(res.payrollSummary.totalGrossSalary, 80000);
    assert.equal(res.payrollSummary.totalNetSalary, 79630);
    assert.equal(res.payrollSummary.totalIncomeTax, 3000);
    assert.equal(res.payrollSummary.totalLoanRecoveries, 2000);
    assert.equal(res.payrollSummary.totalEmployeeEOBI, 370);
    assert.equal(res.payrollSummary.paymentModeBreakdown.bankTransfer, 79630);
    assert.equal(res.payrollSummary.paymentModeBreakdown.cash, 0);
    assert.equal(res.payrollSummary.byDepartmentPayroll[0].departmentName, 'Accounts & Finance');
    assert.equal(res.payrollSummary.monthOnMonthComparison.length, 1);
    assert.equal(res.payrollSummary.monthOnMonthComparison[0].periodName, 'December 2026 (Draft)');
    assert.equal(res.manpowerCost.totalEmployerManpowerCost, 88350);
  });

  it('prefers finalized payroll results over draft results for the same period and builds chronological history', () => {
    const res = buildRealPayrollAnalytics({
      periods: [
        { id: 'p-oct', periodName: 'October 2026', salaryMonth: '2026-10', status: 'FINALIZED' },
        { id: 'p-nov', periodName: 'November 2026', salaryMonth: '2026-11', status: 'CALCULATED' },
      ],
      finalizedResults: [
        {
          payrollPeriodId: 'p-oct',
          employeeId: 'e1',
          departmentId: 'd1',
          basicSalary: '70000',
          allowancesTotal: '30000',
          grossSalary: '100000',
          totalEarnings: '100000',
          taxDeduction: '5000',
          eobiDeduction: '370',
          eobiEmployerAmount: '1850',
          totalDeductions: '5370',
          netSalary: '94630',
          bankTransferPayable: '94630',
          cashSalaryPayable: '0',
          totalEmployerCost: '101850',
        },
      ],
      draftBatches: [
        { id: 'b-oct', payrollPeriodId: 'p-oct', status: 'POSTED', isCurrent: true },
        { id: 'b-nov', payrollPeriodId: 'p-nov', status: 'DRAFT_READY', isCurrent: true },
      ],
      draftResults: [
        {
          payrollPeriodId: 'p-oct',
          draftBatchId: 'b-oct',
          employeeId: 'e1',
          departmentId: 'd1',
          grossSalary: '1',
          netSalary: '1',
        },
        {
          payrollPeriodId: 'p-nov',
          draftBatchId: 'b-nov',
          employeeId: 'e1',
          departmentId: 'd1',
          grossSalary: '110000',
          netSalary: '104000',
          taxDeduction: '6000',
          totalEmployerCost: '112000',
        },
      ],
      departments: [{ id: 'd1', departmentName: 'Production' }],
    });

    // Latest finalized period is primary when finalized data exists
    assert.equal(res.payrollSummary.status, 'FINALIZED');
    assert.equal(res.payrollSummary.payrollPeriodLabel, 'October 2026 (Finalized)');
    assert.equal(res.payrollSummary.totalGrossSalary, 100000);
    assert.equal(res.payrollSummary.monthOnMonthComparison.length, 2);
    assert.equal(res.payrollSummary.monthOnMonthComparison[0].periodName, 'October 2026');
    assert.equal(res.payrollSummary.monthOnMonthComparison[1].periodName, 'November 2026 (Draft)');
  });
});
