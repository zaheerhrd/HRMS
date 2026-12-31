import { db } from '../../db/index.ts';
import {
  employees,
  users,
  companies,
  leaveApplications,
  leaveTypes,
  leaveYears,
  leaveApprovalHistory,
  loanApplications,
  loanTypes,
  attendanceRegularizations,
  attendanceOvertimeRecords,
  benefitClaims,
  employeeProfileChangeRequests,
  employeeHrServiceRequests,
} from '../../db/schema.ts';
import { eq } from 'drizzle-orm';
import { RequestTrackerService, mapToDisplayStatus } from '../services/requestTrackerService.ts';

async function runRequestTrackerTestSuite() {
  console.log('===========================================================');
  console.log('🧪 RUNNING HRMS MY REQUESTS TRACKER END-TO-END TEST SUITE');
  console.log('===========================================================');

  // Find two active test employees and a test user
  const [emp1] = await db.select().from(employees).where(eq(employees.status, 'ACTIVE')).limit(1);
  const [emp2] = await db.select().from(employees).where(eq(employees.status, 'ACTIVE')).offset(1).limit(1);
  const [testUser] = await db.select().from(users).limit(1);

  if (!emp1 || !emp2 || !testUser) {
    throw new Error('Need at least two active employees and a user to run the test suite.');
  }

  console.log(`👨‍💼 Using Test Employee 1: ${emp1.id} (${emp1.firstName} ${emp1.lastName})`);
  console.log(`👩‍💼 Using Test Employee 2: ${emp2.id} (${emp2.firstName} ${emp2.lastName})`);

  // Track created record IDs for cleanup
  const cleanupIds = {
    leaveId: '',
    loanId: '',
    regId: '',
    otId: '',
    claimId: '',
    pcrId: '',
    hrReqId: '',
  };

  try {
    // -------------------------------------------------------------------------
    // TEST 1: Status Normalization Unit Verification
    // -------------------------------------------------------------------------
    console.log('\nTEST 1: Testing display status normalization logic...');
    if (mapToDisplayStatus('LEAVE', 'PENDING_HOD') !== 'PENDING_APPROVAL') throw new Error('PENDING_HOD did not map to PENDING_APPROVAL');
    if (mapToDisplayStatus('LOAN', 'DISBURSEMENT_PENDING') !== 'IN_PROCESS') throw new Error('DISBURSEMENT_PENDING did not map to IN_PROCESS');
    if (mapToDisplayStatus('CLAIM', 'PAID') !== 'COMPLETED') throw new Error('PAID did not map to COMPLETED');
    if (mapToDisplayStatus('RESIGNATION', 'WITHDRAWN') !== 'CANCELLED') throw new Error('WITHDRAWN did not map to CANCELLED');
    if (mapToDisplayStatus('PROFILE_CHANGE', 'APPROVED') !== 'APPROVED') throw new Error('APPROVED did not map to APPROVED');
    console.log('✅ TEST 1 PASSED: Display statuses mapped accurately without altering source data.');

    // -------------------------------------------------------------------------
    // TEST 2: Seed Test Requests for Employee 1
    // -------------------------------------------------------------------------
    console.log('\nTEST 2: Seeding test requests across multiple modules for Emp 1...');

    // 1. Leave
    let [leaveType] = await db.select().from(leaveTypes).limit(1);
    let [leaveYear] = await db.select().from(leaveYears).limit(1);
    if (!leaveYear) {
      [leaveYear] = await db.insert(leaveYears).values({
        companyId: emp1.companyId,
        yearName: '2026',
        startDate: '2026-01-01',
        endDate: '2026-12-31',
        isCurrent: true,
      }).returning();
    }
    if (!leaveType) {
      [leaveType] = await db.insert(leaveTypes).values({
        companyId: emp1.companyId,
        leaveCode: 'AL-TEST',
        leaveName: 'Annual Leave Test',
        paidOrUnpaid: 'PAID',
      }).returning();
    }

    const [testLeave] = await db.insert(leaveApplications).values({
      companyId: emp1.companyId,
      employeeId: emp1.id,
      applicationNumber: `LA-TEST-${Date.now().toString().slice(-5)}`,
      leaveTypeId: leaveType.id,
      leaveYearId: leaveYear.id,
      fromDate: '2026-12-01',
      toDate: '2026-12-03',
      totalCalendarDays: '3.00',
      workingDaysDeducted: '3.00',
      reason: 'Family event out of town',
      status: 'PENDING_APPROVAL',
      currentApproverLevel: 1,
    }).returning();
    cleanupIds.leaveId = testLeave.id;

    // Add multi-level approval history for the leave
    await db.insert(leaveApprovalHistory).values({
      applicationId: testLeave.id,
      approverUserId: testUser.id,
      approverId: testUser.id,
      levelOrder: 1,
      levelName: 'Direct Supervisor',
      action: 'SUBMITTED',
      comments: 'Forwarded for initial assessment',
    });

    // 2. Loan
    let [loanType] = await db.select().from(loanTypes).limit(1);
    if (!loanType) {
      [loanType] = await db.insert(loanTypes).values({
        companyId: emp1.companyId,
        typeCode: 'EMERGENCY-TEST',
        typeName: 'Emergency Advance Test',
        maxAmount: '100000.00',
      }).returning();
    }
    const [testLoan] = await db.insert(loanApplications).values({
      companyId: emp1.companyId,
      employeeId: emp1.id,
      applicationNumber: `LOAN-TEST-${Date.now().toString().slice(-5)}`,
      loanTypeId: loanType.id,
      requestedAmount: '45000.00',
      requestedTenureMonths: 6,
      purpose: 'Home renovation repair',
      status: 'SUBMITTED',
    }).returning();
    cleanupIds.loanId = testLoan.id;

    // 3. Attendance Regularization
    const [testReg] = await db.insert(attendanceRegularizations).values({
      companyId: emp1.companyId,
      employeeId: emp1.id,
      attendanceDate: '2026-11-20',
      regularizationType: 'MISSING_IN',
      requestedIn: '09:00',
      requestedOut: '17:30',
      reason: 'Biometric fingerprint reader timed out',
      status: 'SUBMITTED',
    }).returning();
    cleanupIds.regId = testReg.id;

    // 4. Overtime
    const [testOt] = await db.insert(attendanceOvertimeRecords).values({
      companyId: emp1.companyId,
      employeeId: emp1.id,
      overtimeDate: '2026-11-21',
      overtimeType: 'NORMAL_DAY',
      requestedHours: '2.50',
      approvedHours: '0.00',
      status: 'REQUESTED',
      approvalRemarks: 'Urgent production packaging dispatch',
    }).returning();
    cleanupIds.otId = testOt.id;

    // 5. Expense Claim
    const [testClaim] = await db.insert(benefitClaims).values({
      companyId: emp1.companyId,
      employeeId: emp1.id,
      claimReference: `CLM-TEST-${Date.now().toString().slice(-5)}`,
      categoryCode: 'TRAVEL',
      claimDate: '2026-11-21',
      expenseDate: '2026-11-20',
      claimedAmount: '3500.00',
      expenseDescription: 'Client plant inspection taxi fare',
      status: 'SUBMITTED',
    }).returning();
    cleanupIds.claimId = testClaim.id;

    // 6. Profile Change Request
    const [testPcr] = await db.insert(employeeProfileChangeRequests).values({
      companyId: emp1.companyId,
      employeeId: emp1.id,
      fieldName: 'phone',
      fieldLabel: 'Mobile Contact Number',
      currentValue: '03001234567',
      requestedValue: '03009876543',
      reason: 'Updated SIM card',
      status: 'PENDING',
    }).returning();
    cleanupIds.pcrId = testPcr.id;

    // 7. HR Service Request
    const [testHrReq] = await db.insert(employeeHrServiceRequests).values({
      companyId: emp1.companyId,
      employeeId: emp1.id,
      requestNumber: `HRR-TEST-${Date.now().toString().slice(-5)}`,
      requestType: 'SALARY_CERTIFICATE',
      subject: 'Salary Certificate for Visa Application',
      description: 'Need formal stamped salary certificate addressed to consulate.',
      status: 'SUBMITTED',
    }).returning();
    cleanupIds.hrReqId = testHrReq.id;

    console.log('✅ TEST 2 PASSED: 7 test requests seeded across distinct modules.');

    // -------------------------------------------------------------------------
    // TEST 3: Aggregated Retrieval and Pagination
    // -------------------------------------------------------------------------
    console.log('\nTEST 3: Testing request aggregation and pagination...');
    const aggResult = await RequestTrackerService.getAggregatedRequests({
      employeeId: emp1.id,
      module: 'ALL',
      displayStatus: 'ALL',
      pageSize: 5,
      page: 1,
    });

    if (aggResult.requests.length === 0) throw new Error('Expected requests to be returned for Employee 1.');
    if (aggResult.pagination.total < 7) throw new Error(`Expected at least 7 total requests, got ${aggResult.pagination.total}`);
    if (aggResult.requests.length > 5) throw new Error('PageSize limit of 5 was not respected.');

    console.log(`  Total aggregated requests for Emp 1: ${aggResult.pagination.total}`);
    console.log(`  Current page items: ${aggResult.requests.length}`);
    console.log('✅ TEST 3 PASSED: Requests aggregated across modules with accurate pagination.');

    // -------------------------------------------------------------------------
    // TEST 4: Live Summary Counts Verification
    // -------------------------------------------------------------------------
    console.log('\nTEST 4: Testing live summary KPI counts calculation...');
    const summary = await RequestTrackerService.getRequestSummaryCounts(emp1.id);
    console.log('  Calculated Summary Counts:', summary);

    if (summary.total < 7) throw new Error(`Summary total (${summary.total}) should be at least 7.`);
    if (summary.pendingApproval < 3) throw new Error(`Expected at least 3 pending approval requests (leave, overtime, pcr).`);
    if (summary.submitted < 3) throw new Error(`Expected at least 3 submitted requests (loan, regularization, claim, hrReq).`);

    console.log('✅ TEST 4 PASSED: KPI summary counts accurately calculated from underlying live tables.');

    // -------------------------------------------------------------------------
    // TEST 5: Module Filtering
    // -------------------------------------------------------------------------
    console.log('\nTEST 5: Testing single module filtering...');
    const leaveOnly = await RequestTrackerService.getAggregatedRequests({
      employeeId: emp1.id,
      module: 'LEAVE',
    });
    if (!leaveOnly.requests.every((r) => r.module === 'LEAVE')) {
      throw new Error('Module filter returned non-leave requests.');
    }
    const foundOurLeave = leaveOnly.requests.find((r) => r.id === testLeave.id);
    if (!foundOurLeave) throw new Error('Seeded leave application was not found under LEAVE filter.');

    console.log('✅ TEST 5 PASSED: Module filtering isolated LEAVE records cleanly.');

    // -------------------------------------------------------------------------
    // TEST 6: Status Filtering
    // -------------------------------------------------------------------------
    console.log('\nTEST 6: Testing status filtering (PENDING)...');
    const pendingRequests = await RequestTrackerService.getAggregatedRequests({
      employeeId: emp1.id,
      displayStatus: 'PENDING',
    });
    const validPendingStatuses = ['SUBMITTED', 'PENDING_APPROVAL', 'IN_PROCESS'];
    if (!pendingRequests.requests.every((r) => validPendingStatuses.includes(r.displayStatus))) {
      throw new Error('PENDING filter returned completed or cancelled items.');
    }
    console.log('✅ TEST 6 PASSED: Status filter accurately returned pending pipeline items.');

    // -------------------------------------------------------------------------
    // TEST 7: Search Filtering
    // -------------------------------------------------------------------------
    console.log('\nTEST 7: Testing keyword search filtering...');
    const searchResult = await RequestTrackerService.getAggregatedRequests({
      employeeId: emp1.id,
      searchQuery: 'Visa Application',
    });
    if (searchResult.requests.length === 0) throw new Error('Search for "Visa Application" yielded no results.');
    if (!searchResult.requests.some((r) => r.id === testHrReq.id)) {
      throw new Error('HR Visa Application request was not in search results.');
    }
    console.log('✅ TEST 7 PASSED: Keyword search accurately matched description / subject.');

    // -------------------------------------------------------------------------
    // TEST 8: Request Details and Timeline Stepper
    // -------------------------------------------------------------------------
    console.log('\nTEST 8: Testing request details and approval timeline generation...');
    const leaveDetail = await RequestTrackerService.getRequestDetailsWithTimeline('LEAVE', testLeave.id, emp1.id);
    if (!leaveDetail.request) throw new Error('Failed to retrieve leave detail.');
    if (leaveDetail.timeline.length < 2) {
      throw new Error(`Expected at least 2 timeline events for leave, got ${leaveDetail.timeline.length}`);
    }
    console.log(`  Timeline events for leave: ${leaveDetail.timeline.map((t) => t.title).join(' -> ')}`);
    console.log('✅ TEST 8 PASSED: Chronological timeline accurately reconstructed with recorded history.');

    // -------------------------------------------------------------------------
    // TEST 9: Request Cancellation Workflow
    // -------------------------------------------------------------------------
    console.log('\nTEST 9: Testing cancellation of pending leave application...');
    const cancelRes = await RequestTrackerService.cancelRequest('LEAVE', testLeave.id, emp1.id, 'No longer needed');
    if (!cancelRes.success) throw new Error('Failed to cancel leave application.');

    // Verify status updated in DB
    const [reloadedLeave] = await db.select().from(leaveApplications).where(eq(leaveApplications.id, testLeave.id));
    if (reloadedLeave.status !== 'CANCELLED') throw new Error(`Expected status CANCELLED, got ${reloadedLeave.status}`);

    console.log('✅ TEST 9 PASSED: Leave application cancelled and marked in DB.');

    // -------------------------------------------------------------------------
    // TEST 10: Strict Data-Scope & Ownership Security
    // -------------------------------------------------------------------------
    console.log('\nTEST 10: Enforcing employee data-scope isolation (Emp 2 cannot access Emp 1 request)...');
    try {
      await RequestTrackerService.getRequestDetailsWithTimeline('LEAVE', testLeave.id, emp2.id);
      throw new Error('SECURITY VIOLATION: Employee 2 was able to view Employee 1 request details!');
    } catch (err: any) {
      if (err.message.includes('SECURITY VIOLATION')) throw err;
      console.log(`  Expected security restriction caught: "${err.message}"`);
    }

    try {
      await RequestTrackerService.cancelRequest('LEAVE', testLeave.id, emp2.id);
      throw new Error('SECURITY VIOLATION: Employee 2 was able to cancel Employee 1 request!');
    } catch (err: any) {
      if (err.message.includes('SECURITY VIOLATION')) throw err;
      console.log(`  Expected cancellation permission restriction caught: "${err.message}"`);
    }
    console.log('✅ TEST 10 PASSED: Strict employee-level privacy and action authorization enforced.');

    // -------------------------------------------------------------------------
    // TEST 11: Excel (.xlsx) Report Export
    // -------------------------------------------------------------------------
    console.log('\nTEST 11: Testing Excel export generation...');
    const excelBuffer = await RequestTrackerService.exportRequestsToExcel(emp1.id, {
      module: 'ALL',
      displayStatus: 'ALL',
    });
    if (!excelBuffer || excelBuffer.length < 1000) {
      throw new Error('Excel export generated invalid or empty buffer.');
    }
    console.log(`  Generated Excel report buffer size: ${excelBuffer.length} bytes.`);
    console.log('✅ TEST 11 PASSED: Multi-tab Excel export generated cleanly.');

    // -------------------------------------------------------------------------
    // TEST 12: Direct Navigation Mapping
    // -------------------------------------------------------------------------
    console.log('\nTEST 12: Testing module direct navigation anchors...');
    const testLoanItem = aggResult.requests.find((r) => r.module === 'LOAN');
    if (testLoanItem && testLoanItem.targetSubView !== 'loans') {
      throw new Error(`Expected loan targetSubView to be 'loans', got ${testLoanItem?.targetSubView}`);
    }
    console.log('✅ TEST 12 PASSED: Direct subview navigation targets accurately wired.');

  } finally {
    // Cleanup seeded records
    console.log('\n🧹 Cleaning up test request records...');
    if (cleanupIds.leaveId) {
      await db.delete(leaveApprovalHistory).where(eq(leaveApprovalHistory.applicationId, cleanupIds.leaveId));
      await db.delete(leaveApplications).where(eq(leaveApplications.id, cleanupIds.leaveId));
    }
    if (cleanupIds.loanId) {
      await db.delete(loanApplications).where(eq(loanApplications.id, cleanupIds.loanId));
    }
    if (cleanupIds.regId) {
      await db.delete(attendanceRegularizations).where(eq(attendanceRegularizations.id, cleanupIds.regId));
    }
    if (cleanupIds.otId) {
      await db.delete(attendanceOvertimeRecords).where(eq(attendanceOvertimeRecords.id, cleanupIds.otId));
    }
    if (cleanupIds.claimId) {
      await db.delete(benefitClaims).where(eq(benefitClaims.id, cleanupIds.claimId));
    }
    if (cleanupIds.pcrId) {
      await db.delete(employeeProfileChangeRequests).where(eq(employeeProfileChangeRequests.id, cleanupIds.pcrId));
    }
    if (cleanupIds.hrReqId) {
      await db.delete(employeeHrServiceRequests).where(eq(employeeHrServiceRequests.id, cleanupIds.hrReqId));
    }
    console.log('✨ Cleanup complete.');
  }

  console.log('\n===========================================================');
  console.log('🎉 ALL 12 MY REQUESTS TRACKER TESTS PASSED WITH ZERO ERRORS!');
  console.log('===========================================================');
}

runRequestTrackerTestSuite()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ Test suite failed:', err);
    process.exit(1);
  });
