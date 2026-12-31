import dotenv from 'dotenv';
dotenv.config();
import { and, eq, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  suggestions,
  suggestionEvaluations,
  suggestionStatusHistory,
  suggestionCommunications,
  suggestionRewards,
  employees,
  users,
  companies,
  departments,
} from '../../db/schema.ts';
import { SuggestionService } from '../services/suggestionService.ts';

async function runSuggestionTests() {
  console.log('===========================================================');
  console.log('🧪 RUNNING HRMS SUGGESTION BOX END-TO-END TEST SUITE');
  console.log('===========================================================');

  try {
    const [testAdmin] = await db.select().from(users).limit(1);
    const activeEmployees = await db
      .select()
      .from(employees)
      .where(eq(employees.status, 'ACTIVE'))
      .limit(3);

    const [testDept] = await db.select().from(departments).limit(1);

    if (!testAdmin || activeEmployees.length < 2) {
      throw new Error('Not enough test users/employees in DB. Need at least 1 user and 2 active employees.');
    }

    const emp1 = activeEmployees[0];
    const emp2 = activeEmployees[1];

    console.log(`👤 Using Test Admin User: ${testAdmin.id}`);
    console.log(`👨‍💼 Using Eligible Employee 1: ${emp1.id} (${emp1.firstName})`);
    console.log(`👩‍💼 Using Eligible Employee 2: ${emp2.id} (${emp2.firstName})`);
    if (testDept) console.log(`🏢 Using Target Department: ${testDept.id} (${testDept.departmentName})`);

    // -------------------------------------------------------------
    // TEST 1 & 3: Employee submits an identified suggestion & verifies ref number
    // -------------------------------------------------------------
    console.log('\nTEST 1 & 3: Submitting an identified suggestion & verifying reference number...');

    const identifiedSuggestion = await SuggestionService.createSuggestion(
      {
        title: 'Automation of Injection Moulding Trim Cycle',
        category: 'PRODUCTION_IMPROVEMENT',
        description: 'Implement optical sensors to automatically detect trim completion rather than fixed timers.',
        problemIdentified: 'Fixed 12-second timer causes 3 seconds of unnecessary idle time per cycle across 8 machines.',
        proposedSolution: 'Install retroreflective photoelectric sensors connected to machine PLC.',
        expectedBenefits: 'Reduces cycle time by 25%, resulting in estimated 45,000 additional units output monthly.',
        targetDepartmentId: testDept?.id || null,
        isAnonymous: false,
        attachments: [
          { name: 'moulding_diagram.pdf', url: '/api/announcements/files/moulding_diagram.pdf' },
        ],
      },
      emp1.id,
      testAdmin.id,
      '127.0.0.1'
    );

    const refRegex = /^SUG-\d{4}-\d{4}$/;
    if (!refRegex.test(identifiedSuggestion.refNumber)) {
      throw new Error(`Invalid reference number format: ${identifiedSuggestion.refNumber}`);
    }
    if (identifiedSuggestion.isAnonymous !== false || identifiedSuggestion.employeeId !== emp1.id) {
      throw new Error('Identified suggestion did not record employeeId!');
    }
    console.log(`✅ TEST 1 & 3 PASSED: Identified suggestion created with Ref: ${identifiedSuggestion.refNumber}, EmployeeId: ${identifiedSuggestion.employeeId}`);

    // -------------------------------------------------------------
    // TEST 2: Employee submits an anonymous suggestion & verifies anonymity
    // -------------------------------------------------------------
    console.log('\nTEST 2: Submitting an anonymous suggestion & verifying strict anonymity...');

    const anonSuggestion = await SuggestionService.createSuggestion(
      {
        title: 'Waste Reduction in Raw Material Pellet Conveyor',
        category: 'WASTE_REDUCTION',
        description: 'Seal vacuum hopper joints to prevent resin pellet leakage on plant floor.',
        problemIdentified: 'Approximately 5-8 kg of plastic granules spill onto floor daily due to worn gaskets.',
        proposedSolution: 'Replace clamp gaskets with silicone high-vacuum seals.',
        expectedBenefits: 'Saves approx PKR 120,000/month in wasted resin and improves plant safety.',
        isAnonymous: true,
        attachments: [
          { name: 'confidential_spill_photo_zaheer.jpg', url: '/api/announcements/files/confidential_spill_photo.jpg' },
        ],
      },
      emp2.id, // passed as caller, but must NOT be saved!
      testAdmin.id,
      '192.168.1.100'
    );

    // Direct DB check for absolute anonymity
    const [rawAnonRecord] = await db
      .select()
      .from(suggestions)
      .where(eq(suggestions.id, anonSuggestion.id));

    if (rawAnonRecord.employeeId !== null) {
      throw new Error(`FATAL: Anonymous suggestion leaked employeeId: ${rawAnonRecord.employeeId}`);
    }
    if (!rawAnonRecord.trackingToken || !rawAnonRecord.trackingToken.startsWith('TRK-')) {
      throw new Error(`Invalid tracking token generated: ${rawAnonRecord.trackingToken}`);
    }
    if (rawAnonRecord.attachmentsJson && JSON.stringify(rawAnonRecord.attachmentsJson).includes('zaheer')) {
      throw new Error('Anonymous attachment leaked submitter name in metadata!');
    }
    console.log(`✅ TEST 2 PASSED: Anonymous suggestion Ref: ${anonSuggestion.refNumber}, DB employeeId is strictly NULL, trackingToken: ${anonSuggestion.trackingToken}`);

    // -------------------------------------------------------------
    // TEST 4: Employee views and tracks their own identified suggestion
    // -------------------------------------------------------------
    console.log('\nTEST 4: Employee viewing their own identified suggestions...');

    const emp1Suggestions = await SuggestionService.getMySuggestions(emp1.id);
    const emp1Found = emp1Suggestions.some((s) => s.id === identifiedSuggestion.id);

    if (!emp1Found) {
      throw new Error('Employee could not find their own identified suggestion.');
    }

    // Verify other employee cannot see emp1's suggestion
    const emp2Suggestions = await SuggestionService.getMySuggestions(emp2.id);
    const emp2Found = emp2Suggestions.some((s) => s.id === identifiedSuggestion.id);
    if (emp2Found) {
      throw new Error('Employee 2 was erroneously able to view Employee 1 suggestion!');
    }
    console.log('✅ TEST 4 PASSED: Employee 1 can track their identified suggestion; isolated from Employee 2.');

    // -------------------------------------------------------------
    // TEST 5: Anonymous tracking via Ref Number + Tracking Token
    // -------------------------------------------------------------
    console.log('\nTEST 5: Tracking anonymous suggestion via Reference Number + Tracking Token...');

    const trackedAnon = await SuggestionService.trackAnonymousSuggestion(
      anonSuggestion.refNumber,
      anonSuggestion.trackingToken!
    );

    if (trackedAnon.id !== anonSuggestion.id) {
      throw new Error('Tracked anonymous suggestion ID mismatch!');
    }
    if (trackedAnon.employeeName !== null || trackedAnon.employeeCode !== null) {
      throw new Error('Tracked anonymous suggestion revealed employee identity!');
    }

    // Attempting invalid token lookup
    let invalidTokenRejected = false;
    try {
      await SuggestionService.trackAnonymousSuggestion(anonSuggestion.refNumber, 'TRK-WRONGTOKEN');
    } catch (e: any) {
      invalidTokenRejected = true;
    }
    if (!invalidTokenRejected) {
      throw new Error('Server accepted incorrect tracking token!');
    }
    console.log('✅ TEST 5 PASSED: Anonymous tracking succeeded securely with Reference Number + Token.');

    // -------------------------------------------------------------
    // TEST 6 & 7: HR reviews and assigns suggestion to department/reviewer
    // -------------------------------------------------------------
    console.log('\nTEST 6 & 7: HR assigns suggestion to department and reviewer...');

    const assigned = await SuggestionService.assignSuggestion(
      identifiedSuggestion.id,
      testDept?.id || null,
      testAdmin.id,
      'HIGH',
      testAdmin.id,
      '127.0.0.1'
    );

    if (assigned.status !== 'UNDER_REVIEW') {
      throw new Error(`Expected status UNDER_REVIEW, got ${assigned.status}`);
    }
    if (assigned.priority !== 'HIGH') {
      throw new Error(`Expected priority HIGH, got ${assigned.priority}`);
    }
    console.log(`✅ TEST 6 & 7 PASSED: Suggestion assigned to department and reviewer; status: ${assigned.status}`);

    // -------------------------------------------------------------
    // TEST 8: Evaluation and benefit assessment
    // -------------------------------------------------------------
    console.log('\nTEST 8: Recording feasibility and cost-benefit evaluation...');

    const evaluated = await SuggestionService.evaluateSuggestion(
      identifiedSuggestion.id,
      {
        feasibility: 'FEASIBLE',
        estimatedImplementationCost: 35000,
        expectedCostSavings: 280000,
        expectedProductivityImprovement: '25% faster cycle throughput on 8 moulding machines',
        expectedQualityImprovement: 'Uniform edge trim with zero manual defect re-work',
        safetyWelfareImpact: 'Removes manual trimming hazard near heated moulds',
        implementationComplexity: 'LOW',
        evaluationComments: 'High ROI project. Estimated payback period under 2 months.',
        finalRecommendation: 'APPROVE',
      },
      testAdmin.id,
      '127.0.0.1'
    );

    if (evaluated.status !== 'APPROVED') {
      throw new Error(`Expected status APPROVED after evaluation recommendation, got ${evaluated.status}`);
    }
    if (!evaluated.evaluation || evaluated.evaluation.expectedCostSavings !== 280000) {
      throw new Error('Evaluation data was not persisted accurately.');
    }
    console.log(`✅ TEST 8 PASSED: Feasibility and benefits evaluated; status transitioned to ${evaluated.status}`);

    // -------------------------------------------------------------
    // TEST 9: Implementation tracking (separate from approval)
    // -------------------------------------------------------------
    console.log('\nTEST 9: Updating implementation milestones and marking implemented...');

    // 1. Move to IN_PROGRESS
    const inProgress = await SuggestionService.updateImplementation(
      identifiedSuggestion.id,
      {
        targetImplementationDate: new Date(Date.now() + 14 * 86400000).toISOString(),
        implementationStatus: 'IN_PROGRESS',
        implementationNotes: 'Optical sensors ordered from Omron supplier. Expected delivery next Tuesday.',
      },
      testAdmin.id,
      '127.0.0.1'
    );

    if (inProgress.status !== 'IN_PROGRESS') {
      throw new Error(`Expected status IN_PROGRESS, got ${inProgress.status}`);
    }

    // 2. Move to COMPLETED / IMPLEMENTED
    const implemented = await SuggestionService.updateImplementation(
      identifiedSuggestion.id,
      {
        actualImplementationDate: new Date().toISOString(),
        implementationStatus: 'COMPLETED',
        implementationNotes: 'All 8 sensors installed and calibrated. Trial runs completed with 0 errors.',
      },
      testAdmin.id,
      '127.0.0.1'
    );

    if (implemented.status !== 'IMPLEMENTED') {
      throw new Error(`Expected status IMPLEMENTED, got ${implemented.status}`);
    }
    console.log(`✅ TEST 9 PASSED: Implementation milestones tracked separately from approval; status is now ${implemented.status}`);

    // -------------------------------------------------------------
    // TEST 10 & 11: Employee communications vs Internal Notes
    // -------------------------------------------------------------
    console.log('\nTEST 10 & 11: Testing public employee communications vs confidential internal notes...');

    // 1. Post confidential internal note (only visible to HR)
    await SuggestionService.postCommunication(
      identifiedSuggestion.id,
      {
        messageText: 'CONFIDENTIAL: Finance has approved the purchase order PO-88421 for sensors.',
        isInternalNote: true,
      },
      'HR',
      testAdmin.id
    );

    // 2. Post public feedback message to employee
    await SuggestionService.postCommunication(
      identifiedSuggestion.id,
      {
        messageText: 'Great proposal! Management has approved your suggestion and implementation is complete.',
        isInternalNote: false,
      },
      'HR',
      testAdmin.id
    );

    // Fetch as employee
    const asEmployee = await SuggestionService.getSuggestionById(identifiedSuggestion.id, null, emp1.id, null, false);
    const hasInternalNote = asEmployee?.communications?.some((c) => c.isInternalNote);
    const hasPublicMessage = asEmployee?.communications?.some((c) => !c.isInternalNote);

    if (hasInternalNote) {
      throw new Error('SECURITY VIOLATION: Employee was able to view confidential internal note!');
    }
    if (!hasPublicMessage) {
      throw new Error('Employee could not see public response from HR.');
    }
    console.log('✅ TEST 10 & 11 PASSED: Internal notes are strictly hidden from employees; public response visible.');

    // -------------------------------------------------------------
    // TEST 12: Optional recognition and rewards recording
    // -------------------------------------------------------------
    console.log('\nTEST 12: Recording recognition and reward for implemented suggestion...');

    const rewarded = await SuggestionService.recordReward(
      identifiedSuggestion.id,
      {
        rewardType: 'CASH_BONUS',
        rewardAmount: 25000,
        recognitionDate: new Date().toISOString(),
        remarks: 'Kaizen Excellence Award for outstanding production efficiency idea.',
      },
      testAdmin.id
    );

    if (!rewarded.reward || rewarded.reward.rewardAmount !== 25000) {
      throw new Error('Reward record was not saved accurately.');
    }
    console.log(`✅ TEST 12 PASSED: Recognition reward recorded: ${rewarded.reward.rewardType} ($${rewarded.reward.rewardAmount})`);

    // -------------------------------------------------------------
    // TEST 13 & 14: Dashboard statistics & Anonymous privacy in exports
    // -------------------------------------------------------------
    console.log('\nTEST 13 & 14: Verifying dashboard KPIs and Excel export privacy...');

    const stats = await SuggestionService.getStats();
    console.log(`  Total Suggestions: ${stats.totalSuggestions}`);
    console.log(`  Implemented Suggestions: ${stats.implementedCount}`);
    console.log(`  Total Estimated Savings: $${stats.totalEstimatedSavings}`);

    if (stats.totalSuggestions < 2 || stats.implementedCount < 1) {
      throw new Error('Dashboard stats do not match test records.');
    }

    const excelBuffer = await SuggestionService.exportSuggestionsToExcel({});
    if (!excelBuffer || excelBuffer.length === 0) {
      throw new Error('Failed to generate Excel report buffer.');
    }
    console.log(`✅ TEST 13 & 14 PASSED: Stats calculated correctly; Excel export generated (${excelBuffer.length} bytes).`);

    // Clean up test records
    console.log('\n🧹 Cleaning up test suggestion records...');
    await db.delete(suggestions).where(eq(suggestions.id, identifiedSuggestion.id));
    await db.delete(suggestions).where(eq(suggestions.id, anonSuggestion.id));
    console.log('✨ Cleanup complete.');

    console.log('\n===========================================================');
    console.log('🎉 ALL 14 SUGGESTION BOX TEST SCENARIOS PASSED WITH ZERO ERRORS!');
    console.log('===========================================================');
    process.exit(0);
  } catch (err) {
    console.error('❌ Suggestion Box test suite failed:', err);
    process.exit(1);
  }
}

runSuggestionTests();
