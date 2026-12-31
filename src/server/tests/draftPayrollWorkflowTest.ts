import { db } from '../../db/index.ts';
import {
  payrollPeriods,
  draftPayrollBatches,
  draftPayrollEmployeeResults,
  payrollEmployeeResults,
  salarySlips,
  auditLogs,
} from '../../db/schema.ts';
import {
  getDraftPayrollPrecheck,
  calculateDraftPayrollBatch,
  checkDraftBatchStaleness,
  discardDraftPayrollBatch,
  confirmAndPostDraftPayrollBatch,
  generateDraftPayrollExcel,
  generateDraftPayrollReportHtml,
} from '../draftPayrollEngine.ts';
import { eq, desc, and } from 'drizzle-orm';

async function runTests() {
  console.log('=== STARTING DRAFT PAYROLL ACCEPTANCE TESTS ===\n');
  let passedCount = 0;
  let totalTests = 0;

  const assert = (condition: boolean, testName: string, detail?: string) => {
    totalTests++;
    if (condition) {
      console.log(`[PASS] Test ${totalTests}: ${testName}`);
      passedCount++;
    } else {
      console.error(`[FAIL] Test ${totalTests}: ${testName} - ${detail || 'Assertion failed'}`);
    }
  };

  try {
    // 1. Locate July 2026 payroll period
    const [julyPeriod] = await db
      .select()
      .from(payrollPeriods)
      .where(eq(payrollPeriods.salaryMonth, '2026-07'))
      .limit(1);

    if (!julyPeriod) {
      throw new Error('July 2026 payroll period not found in database');
    }
    console.log(`Using July 2026 Period: ${julyPeriod.periodName} (${julyPeriod.id})`);

    // Test 1: Run Precheck
    const precheck = await getDraftPayrollPrecheck(julyPeriod.id);
    assert(
      precheck.employeeCount > 0 && precheck.canProceedWithCalculation,
      'Precheck validates period configuration and allows draft calculation'
    );

    // Get max existing version for this period
    const [latestExistingBatch] = await db
      .select({ version: draftPayrollBatches.calculationVersion })
      .from(draftPayrollBatches)
      .where(eq(draftPayrollBatches.payrollPeriodId, julyPeriod.id))
      .orderBy(desc(draftPayrollBatches.calculationVersion))
      .limit(1);
    const baseVersion = latestExistingBatch?.version || 0;

    // Test 2: Calculate Draft Payroll and Save as Draft (without official posting)
    const initialOfficialCount = (
      await db
        .select()
        .from(payrollEmployeeResults)
        .where(eq(payrollEmployeeResults.payrollPeriodId, julyPeriod.id))
    ).length;

    const draftBatch1 = await calculateDraftPayrollBatch({
      payrollPeriodId: julyPeriod.id,
      notes: 'Initial July Draft for testing',
    });

    assert(
      draftBatch1 && draftBatch1.batchNumber === `DPB-${julyPeriod.salaryMonth}`,
      `Draft Batch created with batchNumber DPB-${julyPeriod.salaryMonth}`,
      `Expected DPB-${julyPeriod.salaryMonth}, got ${draftBatch1.batchNumber}`
    );
    assert(
      draftBatch1.status === 'DRAFT_READY' || draftBatch1.status === 'DRAFT_WITH_EXCEPTIONS',
      `Draft Batch status is valid (${draftBatch1.status})`
    );
    assert(
      draftBatch1.totalEmployees > 0 && Number(draftBatch1.totalNetSalary) > 0,
      'Batch calculates positive net salary and includes employees',
      `Employees: ${draftBatch1.totalEmployees}, Net: ${draftBatch1.totalNetSalary}`
    );

    // Test 3: Verify NO official payroll results were created
    const postDraftOfficialCount = (
      await db
        .select()
        .from(payrollEmployeeResults)
        .where(eq(payrollEmployeeResults.payrollPeriodId, julyPeriod.id))
    ).length;
    assert(
      postDraftOfficialCount === initialOfficialCount,
      'Provisional draft calculation does NOT post official payroll records',
      `Official count before=${initialOfficialCount}, after=${postDraftOfficialCount}`
    );

    // Test 4: Verify NO salary slips were published
    const slipsCount = (
      await db
        .select()
        .from(salarySlips)
        .where(eq(salarySlips.payrollPeriodId, julyPeriod.id))
    ).length;
    assert(
      slipsCount === 0,
      'Provisional draft calculation does NOT generate finalized salary slips',
      `Slips found: ${slipsCount}`
    );

    // Test 5: Verify Excel generation
    const excelRes = await generateDraftPayrollExcel(draftBatch1.id);
    assert(
      Boolean(excelRes && excelRes.filename.includes('DRAFT_Payroll_July_2026') && excelRes.buffer.length > 1000),
      `Draft Excel sheet generated with watermark and proper filename: ${excelRes.filename}`,
      `Buffer size: ${excelRes.buffer.length} bytes`
    );

    // Test 6: Verify HTML Print report generation
    const htmlRes = await generateDraftPayrollReportHtml(draftBatch1.id);
    assert(
      Boolean(
        htmlRes &&
          htmlRes.includes('DRAFT — NOT POSTED — NOT AUTHORISED FOR PAYMENT') &&
          htmlRes.includes('PRELIMINARY DRAFT SALARY SHEET')
      ),
      'Draft printable report includes prominent non-financial watermark and draft banner'
    );

    // Test 7: Discard an incorrect draft
    const discardedBatch = await discardDraftPayrollBatch(
      draftBatch1.id,
      undefined,
      'Test discard: Found missing bonus input'
    );
    assert(
      discardedBatch.status === 'DRAFT_DISCARDED' && !discardedBatch.isCurrent,
      'Draft Batch is discarded and removed'
    );

    // Test 8: Attempt to post a discarded draft (MUST be blocked)
    let postDiscardedBlocked = false;
    try {
      await confirmAndPostDraftPayrollBatch(draftBatch1.id);
    } catch (e: any) {
      postDiscardedBlocked = true;
      console.log('   Expected rejection message:', e.message);
    }
    assert(postDiscardedBlocked, 'Attempt to post a DISCARDED draft is strictly blocked');

    // Test 9: Recalculate after corrections (replaces draft as single clean draft)
    const draftBatch2 = await calculateDraftPayrollBatch({
      payrollPeriodId: julyPeriod.id,
      notes: 'Recalculated draft',
    });
    assert(
      draftBatch2 && draftBatch2.batchNumber === `DPB-${julyPeriod.salaryMonth}`,
      `Recalculation creates clean batch number ${draftBatch2.batchNumber}`,
      `BatchNumber: ${draftBatch2.batchNumber}`
    );
    assert(
      draftBatch2.isCurrent === true,
      'Recalculated draft is marked as current active draft'
    );

    // Test 10: Confirm and post the valid draft batch v2
    const postedBatch = await confirmAndPostDraftPayrollBatch(draftBatch2.id);
    assert(
      postedBatch && postedBatch.status === 'POSTED',
      'Confirm and post advances draft batch status to POSTED'
    );

    // Test 11: Verify official records in payrollEmployeeResults were created
    const finalOfficialResults = await db
      .select()
      .from(payrollEmployeeResults)
      .where(eq(payrollEmployeeResults.payrollPeriodId, julyPeriod.id));
    assert(
      finalOfficialResults.length === draftBatch2.totalEmployees,
      `Official payroll records created matching draft headcount (${finalOfficialResults.length} records)`
    );

    // Test 12: Verify salaries are UNPAID and DRAFT (posting does not automatically pay)
    const unpaidCheck = finalOfficialResults.every(
      (r) => r.paymentStatus === 'UNPAID' && r.finalizedStatus === 'DRAFT'
    );
    assert(
      unpaidCheck,
      'Official posting does NOT automatically mark salaries as PAID or slips as FINALIZED'
    );

    // Test 13: Attempt to discard an already posted draft (MUST be blocked)
    let discardPostedBlocked = false;
    try {
      await discardDraftPayrollBatch(draftBatch2.id, undefined, 'Trying to discard posted batch');
    } catch (e: any) {
      discardPostedBlocked = true;
      console.log('   Expected rejection message:', e.message);
    }
    assert(discardPostedBlocked, 'Discarding an already POSTED batch is strictly blocked');

    // Test 14: Prevent duplicate posting of already posted draft
    let duplicatePostBlocked = false;
    try {
      await confirmAndPostDraftPayrollBatch(draftBatch2.id);
    } catch (e: any) {
      duplicatePostBlocked = true;
      console.log('   Expected rejection message:', e.message);
    }
    assert(duplicatePostBlocked, 'Duplicate posting of an already posted batch is strictly blocked');

    // Test 15: Re-running draft post cannot duplicate official results
    const finalCountCheck = (
      await db
        .select()
        .from(payrollEmployeeResults)
        .where(eq(payrollEmployeeResults.payrollPeriodId, julyPeriod.id))
    ).length;
    assert(
      finalCountCheck === draftBatch2.totalEmployees,
      `Idempotency maintained: Exactly ${draftBatch2.totalEmployees} official records exist (no duplicate employee results)`
    );

    console.log(`\n=== RESULTS: ${passedCount}/${totalTests} TESTS PASSED ===\n`);
    process.exit(passedCount === totalTests ? 0 : 1);
  } catch (err: any) {
    console.error('Fatal error during test execution:', err);
    process.exit(1);
  }
}

runTests();
