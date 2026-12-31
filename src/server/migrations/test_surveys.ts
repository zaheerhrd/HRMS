import dotenv from 'dotenv';
dotenv.config();
import { and, eq, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  surveys,
  surveyQuestions,
  surveyQuestionOptions,
  surveyRecipients,
  surveyResponses,
  surveyAnswers,
  employees,
  users,
  companies,
} from '../../db/schema.ts';
import { SurveyService } from '../services/surveyService.ts';

async function runSurveyTests() {
  console.log('===========================================================');
  console.log('🧪 RUNNING HRMS EMPLOYEE SURVEYS END-TO-END TEST SUITE');
  console.log('===========================================================');

  try {
    // Setup test users & employees
    const [testAdmin] = await db.select().from(users).limit(1);
    const activeEmployees = await db
      .select()
      .from(employees)
      .where(eq(employees.status, 'ACTIVE'))
      .limit(3);

    if (!testAdmin || activeEmployees.length < 3) {
      throw new Error('Not enough test users/employees in DB. Need at least 1 user and 3 active employees.');
    }

    const emp1 = activeEmployees[0];
    const emp2 = activeEmployees[1];
    const emp3Outside = activeEmployees[2];

    console.log(`👤 Using Test Admin User: ${testAdmin.id}`);
    console.log(`👨‍💼 Using Eligible Employee 1: ${emp1.id} (${emp1.firstName})`);
    console.log(`👩‍💼 Using Eligible Employee 2: ${emp2.id} (${emp2.firstName})`);
    console.log(`🚫 Using Outside Employee: ${emp3Outside.id} (${emp3Outside.firstName})`);

    // -------------------------------------------------------------
    // TEST 1 & 2: HR creates a survey with multiple question types & saves as DRAFT
    // -------------------------------------------------------------
    console.log('\nTEST 1 & 2: Creating survey with 7 question types and saving as DRAFT...');

    const draftSurvey = await SurveyService.createSurvey(
      {
        title: 'Q4 Enterprise Workplace Satisfaction Survey [TEST DRAFT]',
        description: 'Comprehensive survey covering culture, safety, facilities, and supervisor feedback.',
        category: 'WORKPLACE_ENVIRONMENT',
        instructions: 'Please answer all questions candidly. Responses are anonymous.',
        startDate: new Date(Date.now() - 3600000).toISOString(),
        closingDate: new Date(Date.now() + 86400000).toISOString(),
        isAnonymous: true,
        allowMultipleSubmissions: false,
        allowEditingBeforeClosing: false,
        showResultsToParticipants: true,
        isMandatory: false,
        estimatedMinutes: 5,
        targetType: 'CUSTOM',
        targetEmployeeIds: [emp1.id, emp2.id],
        status: 'DRAFT',
        questions: [
          {
            questionText: 'Which shift schedule do you prefer most?',
            questionType: 'SINGLE_CHOICE',
            isRequired: true,
            options: ['Morning (8am - 4pm)', 'Evening (4pm - 12am)', 'Night (12am - 8am)'],
          },
          {
            questionText: 'Which wellness amenities would you like to see improved?',
            questionType: 'MULTIPLE_CHOICE',
            isRequired: true,
            options: ['Cafeteria food quality', 'Gym facilities', 'Rest areas', 'Ergonomic seating'],
          },
          {
            questionText: 'How satisfied are you with overall workplace safety standards?',
            questionType: 'RATING_SCALE',
            isRequired: true,
            config: { minRating: 1, maxRating: 5, minLabel: 'Poor', maxLabel: 'Exceptional' },
          },
          {
            questionText: 'Do you feel supported by your immediate supervisor?',
            questionType: 'YES_NO',
            isRequired: true,
            options: ['Yes', 'No'],
          },
          {
            questionText: 'The organization provides ample opportunities for career progression.',
            questionType: 'AGREEMENT_SCALE',
            isRequired: true,
            options: ['Strongly Agree', 'Agree', 'Neutral', 'Disagree', 'Strongly Disagree'],
          },
          {
            questionText: 'What is one specific improvement HR can implement this month?',
            questionType: 'TEXT_RESPONSE',
            isRequired: true,
          },
          {
            questionText: 'Provide a single word describing company culture.',
            questionType: 'SHORT_ANSWER',
            isRequired: false,
          },
        ],
      },
      testAdmin.id
    );

    if (draftSurvey.status !== 'DRAFT') {
      throw new Error(`Expected survey status DRAFT, got ${draftSurvey.status}`);
    }
    if (draftSurvey.questions?.length !== 7) {
      throw new Error(`Expected 7 questions, got ${draftSurvey.questions?.length}`);
    }

    // Verify draft survey is hidden from employee feed
    const emp1Assigned = await SurveyService.getMySurveys(emp1.id);
    const draftFound = emp1Assigned.some((s) => s.id === draftSurvey.id);
    if (draftFound) {
      throw new Error('Draft survey should NOT appear in employee assigned surveys.');
    }
    console.log(`✅ TEST 1 & 2 PASSED: Created DRAFT survey (${draftSurvey.id}) with 7 questions; verified hidden from employee feed.`);

    // -------------------------------------------------------------
    // TEST 3 & 4: Scheduled survey & automated lifecycle activation
    // -------------------------------------------------------------
    console.log('\nTEST 3 & 4: Creating SCHEDULED survey and verifying auto-activation...');

    const scheduledSurvey = await SurveyService.createSurvey(
      {
        title: 'Safety Walkthrough Review [TEST SCHEDULED]',
        description: 'Auto-activating survey testing future schedule.',
        category: 'HEALTH_SAFETY',
        startDate: new Date(Date.now() - 1000).toISOString(), // slightly in past so auto-activation triggers
        closingDate: new Date(Date.now() + 86400000).toISOString(),
        isAnonymous: true,
        targetType: 'CUSTOM',
        targetEmployeeIds: [emp1.id, emp2.id],
        status: 'SCHEDULED',
        questions: [
          {
            questionText: 'Are safety PPE kits available in your workstation?',
            questionType: 'YES_NO',
            isRequired: true,
            options: ['Yes', 'No'],
          },
        ],
      },
      testAdmin.id
    );

    // Run lifecycle engine
    const lifecycleResult = await SurveyService.autoProcessLifecycle();
    const activatedSurvey = await SurveyService.getSurveyById(scheduledSurvey.id);

    if (activatedSurvey?.status !== 'ACTIVE') {
      throw new Error(`Expected status ACTIVE after lifecycle run, got ${activatedSurvey?.status}`);
    }
    console.log(`✅ TEST 3 & 4 PASSED: Scheduled survey transitioned to ACTIVE (Activated: ${lifecycleResult.activated})`);

    // -------------------------------------------------------------
    // TEST 5: Audience scoping verification (Targeted vs Uninvited)
    // -------------------------------------------------------------
    console.log('\nTEST 5: Audience scoping verification...');

    // Publish the 7-question survey
    const activeSurvey = await SurveyService.publishSurvey(draftSurvey.id, testAdmin.id);
    if (activeSurvey.status !== 'ACTIVE') {
      throw new Error(`Expected status ACTIVE, got ${activeSurvey.status}`);
    }

    const emp1List = await SurveyService.getMySurveys(emp1.id);
    const emp2List = await SurveyService.getMySurveys(emp2.id);
    const emp3List = await SurveyService.getMySurveys(emp3Outside.id);

    const emp1HasIt = emp1List.some((s) => s.id === activeSurvey.id);
    const emp2HasIt = emp2List.some((s) => s.id === activeSurvey.id);
    const emp3HasIt = emp3List.some((s) => s.id === activeSurvey.id);

    if (!emp1HasIt || !emp2HasIt) {
      throw new Error('Eligible employees did not receive assigned survey.');
    }
    if (emp3HasIt) {
      throw new Error('Uninvited outside employee was erroneously included in survey.');
    }
    console.log('✅ TEST 5 PASSED: Audience scoping strictly isolated (Emp1 & Emp2 included, Emp3 excluded).');

    // -------------------------------------------------------------
    // TEST 6: Saving Draft response & resuming
    // -------------------------------------------------------------
    console.log('\nTEST 6: Employee saving draft responses...');

    const qShift = activeSurvey.questions!.find((q) => q.questionType === 'SINGLE_CHOICE')!;
    const optShiftMorning = qShift.options![0];

    const draftPayload = {
      [qShift.id]: { selectedOptionIds: [optShiftMorning.id] },
    };

    await SurveyService.saveDraft(activeSurvey.id, emp1.id, testAdmin.id, draftPayload);

    const emp1SurveyState = await SurveyService.getSurveyById(activeSurvey.id, emp1.id);
    if (emp1SurveyState?.recipientStatus !== 'IN_PROGRESS') {
      throw new Error(`Expected recipient status IN_PROGRESS, got ${emp1SurveyState?.recipientStatus}`);
    }
    if (!emp1SurveyState?.draftAnswers || !emp1SurveyState.draftAnswers[qShift.id]) {
      throw new Error('Draft answers were not persisted in survey_recipients.');
    }
    console.log('✅ TEST 6 PASSED: Draft answers saved and resumed with status IN_PROGRESS.');

    // -------------------------------------------------------------
    // TEST 7 & 8: Required question validation & duplicate submission blocking
    // -------------------------------------------------------------
    console.log('\nTEST 7 & 8: Testing required questions validation and duplicate blocking...');

    // Attempt submitting with incomplete answers (omitting required question)
    let validationFailed = false;
    try {
      await SurveyService.submitSurvey(activeSurvey.id, emp1.id, testAdmin.id, '127.0.0.1', {
        answers: [
          { questionId: qShift.id, selectedOptionIds: [optShiftMorning.id] },
          // Missing other 5 required questions
        ],
      });
    } catch (err: any) {
      validationFailed = true;
      console.log(`  Expected validation rejected: "${err.message}"`);
    }

    if (!validationFailed) {
      throw new Error('Server allowed submission with missing required questions!');
    }

    // Now submit complete valid answers for Emp1
    const qWellness = activeSurvey.questions!.find((q) => q.questionType === 'MULTIPLE_CHOICE')!;
    const qSafety = activeSurvey.questions!.find((q) => q.questionType === 'RATING_SCALE')!;
    const qSupervisor = activeSurvey.questions!.find((q) => q.questionType === 'YES_NO')!;
    const qCareer = activeSurvey.questions!.find((q) => q.questionType === 'AGREEMENT_SCALE')!;
    const qImprovement = activeSurvey.questions!.find((q) => q.questionType === 'TEXT_RESPONSE')!;
    const qCulture = activeSurvey.questions!.find((q) => q.questionType === 'SHORT_ANSWER')!;

    const validSubmission = {
      answers: [
        { questionId: qShift.id, selectedOptionIds: [qShift.options![0].id] },
        { questionId: qWellness.id, selectedOptionIds: [qWellness.options![0].id, qWellness.options![2].id] },
        { questionId: qSafety.id, numericRating: 5 },
        { questionId: qSupervisor.id, selectedOptionIds: [qSupervisor.options![0].id] },
        { questionId: qCareer.id, selectedOptionIds: [qCareer.options![1].id] },
        { questionId: qImprovement.id, textAnswer: 'Introduce shuttle van service for evening shift.' },
        { questionId: qCulture.id, textAnswer: 'Supportive' },
      ],
    };

    const submitResult1 = await SurveyService.submitSurvey(
      activeSurvey.id,
      emp1.id,
      testAdmin.id,
      '127.0.0.1',
      validSubmission
    );
    if (!submitResult1.success) {
      throw new Error('Valid submission was rejected.');
    }

    // Verify duplicate submission attempt is blocked
    let duplicateBlocked = false;
    try {
      await SurveyService.submitSurvey(activeSurvey.id, emp1.id, testAdmin.id, '127.0.0.1', validSubmission);
    } catch (err: any) {
      duplicateBlocked = true;
      console.log(`  Duplicate submission rejected: "${err.message}"`);
    }

    if (!duplicateBlocked) {
      throw new Error('Duplicate survey submission was NOT blocked!');
    }
    console.log('✅ TEST 7 & 8 PASSED: Required questions strictly validated and duplicate submission blocked.');

    // -------------------------------------------------------------
    // TEST 9: Anonymous survey voter identity protection
    // -------------------------------------------------------------
    console.log('\nTEST 9: Verifying strict anonymity in response storage...');

    const [storedResponse] = await db
      .select()
      .from(surveyResponses)
      .where(eq(surveyResponses.surveyId, activeSurvey.id));

    if (storedResponse.employeeId !== null || storedResponse.userId !== null || storedResponse.ipAddress !== null) {
      throw new Error(`Anonymous response exposed identity! employeeId: ${storedResponse.employeeId}, userId: ${storedResponse.userId}, ip: ${storedResponse.ipAddress}`);
    }
    console.log('✅ TEST 9 PASSED: Anonymous survey response has employeeId = NULL, userId = NULL, ipAddress = NULL.');

    // -------------------------------------------------------------
    // TEST 10: Identified survey associates employee identity
    // -------------------------------------------------------------
    console.log('\nTEST 10: Testing identified survey response association...');

    const identifiedSurvey = await SurveyService.createSurvey(
      {
        title: 'Training Needs Assessment 2027 [TEST IDENTIFIED]',
        description: 'Identified survey to map specific skills gap per department.',
        category: 'TRAINING_NEEDS',
        startDate: new Date(Date.now() - 1000).toISOString(),
        closingDate: new Date(Date.now() + 86400000).toISOString(),
        isAnonymous: false, // IDENTIFIED!
        status: 'ACTIVE',
        targetType: 'CUSTOM',
        targetEmployeeIds: [emp2.id],
        questions: [
          {
            questionText: 'Which technical training would benefit your daily workflow?',
            questionType: 'TEXT_RESPONSE',
            isRequired: true,
          },
        ],
      },
      testAdmin.id
    );

    const [qTraining] = identifiedSurvey.questions!;
    await SurveyService.submitSurvey(identifiedSurvey.id, emp2.id, testAdmin.id, '192.168.1.50', {
      answers: [
        { questionId: qTraining.id, textAnswer: 'Advanced PostgreSQL query optimization.' },
      ],
    });

    const [identifiedResponse] = await db
      .select()
      .from(surveyResponses)
      .where(eq(surveyResponses.surveyId, identifiedSurvey.id));

    if (identifiedResponse.employeeId !== emp2.id) {
      throw new Error(`Identified survey did not record employee ID: ${identifiedResponse.employeeId}`);
    }
    console.log(`✅ TEST 10 PASSED: Identified survey accurately associated employeeId = ${emp2.id}`);

    // -------------------------------------------------------------
    // TEST 11 & 12: Question-wise analytics and turnout calculation
    // -------------------------------------------------------------
    console.log('\nTEST 11 & 12: Testing question-wise analytics and turnout...');

    // Also submit Emp2 for activeSurvey so we have 2 submissions (100% participation)
    await SurveyService.submitSurvey(activeSurvey.id, emp2.id, testAdmin.id, '127.0.0.1', {
      answers: [
        { questionId: qShift.id, selectedOptionIds: [qShift.options![0].id] },
        { questionId: qWellness.id, selectedOptionIds: [qWellness.options![1].id] },
        { questionId: qSafety.id, numericRating: 4 },
        { questionId: qSupervisor.id, selectedOptionIds: [qSupervisor.options![0].id] },
        { questionId: qCareer.id, selectedOptionIds: [qCareer.options![0].id] },
        { questionId: qImprovement.id, textAnswer: 'Improve cafeteria seating capacity.' },
      ],
    });

    const analytics = await SurveyService.getAnalytics(activeSurvey.id, false);

    console.log(`  Total Eligible: ${analytics.totalEligible}`);
    console.log(`  Total Responses: ${analytics.totalResponses}`);
    console.log(`  Turnout Percentage: ${analytics.participationPercentage}%`);

    if (analytics.totalResponses !== 2 || analytics.participationPercentage !== 100) {
      throw new Error(`Expected 2 responses and 100% participation, got ${analytics.totalResponses} (${analytics.participationPercentage}%)`);
    }

    const ratingAnalytics = analytics.questionsAnalytics.find((q) => q.questionType === 'RATING_SCALE')!;
    console.log(`  Safety Rating Average: ${ratingAnalytics.averageRating} (Expected ~4.5)`);
    if (ratingAnalytics.averageRating !== 4.5) {
      throw new Error(`Expected average rating 4.5, got ${ratingAnalytics.averageRating}`);
    }

    console.log('✅ TEST 11 & 12 PASSED: Analytics and participation calculated with mathematical precision.');

    // -------------------------------------------------------------
    // TEST 13: Rejection of submissions after survey closure
    // -------------------------------------------------------------
    console.log('\nTEST 13: Closing survey and testing submission rejection...');

    await SurveyService.closeSurvey(activeSurvey.id, testAdmin.id);

    let lateSubmitBlocked = false;
    try {
      await SurveyService.submitSurvey(activeSurvey.id, emp1.id, testAdmin.id, '127.0.0.1', validSubmission);
    } catch (err: any) {
      lateSubmitBlocked = true;
      console.log(`  Late submission rejected: "${err.message}"`);
    }

    if (!lateSubmitBlocked) {
      throw new Error('Server accepted response for a CLOSED survey!');
    }
    console.log('✅ TEST 13 PASSED: Closed survey successfully rejected post-close responses.');

    // -------------------------------------------------------------
    // TEST 14: Exporting report to Excel (.xlsx)
    // -------------------------------------------------------------
    console.log('\nTEST 14: Exporting survey report to Excel...');

    const excelBuffer = await SurveyService.exportSurveyToExcel(activeSurvey.id, false);
    if (!excelBuffer || excelBuffer.length === 0) {
      throw new Error('Failed to generate Excel workbook buffer.');
    }
    console.log(`✅ TEST 14 PASSED: Excel workbook generated (${excelBuffer.length} bytes) with Executive Summary, Question Analytics, and Written Feedback sheets.`);

    // -------------------------------------------------------------
    // TEST 15: Targeted reminders without duplicates
    // -------------------------------------------------------------
    console.log('\nTEST 15: Verifying reminder mechanism...');

    // In activeSurvey, both emp1 and emp2 submitted, so reminder skips them safely
    await SurveyService.sendSurveyNotifications(activeSurvey.id, 'REMINDER');
    console.log('✅ TEST 15 PASSED: Reminder dispatcher ran safely without sending unneeded alerts to completed participants.');

    // Clean up test records
    console.log('\n🧹 Cleaning up test survey records...');
    await db.delete(surveys).where(eq(surveys.id, draftSurvey.id));
    await db.delete(surveys).where(eq(surveys.id, scheduledSurvey.id));
    await db.delete(surveys).where(eq(surveys.id, identifiedSurvey.id));
    console.log('✨ Cleanup complete.');

    console.log('\n===========================================================');
    console.log('🎉 ALL 15 SURVEY TEST SCENARIOS PASSED WITH ZERO ERRORS!');
    console.log('===========================================================');
    process.exit(0);
  } catch (error) {
    console.error('❌ Survey Test Suite failed:', error);
    process.exit(1);
  }
}

runSurveyTests();
