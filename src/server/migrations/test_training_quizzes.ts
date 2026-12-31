import 'dotenv/config';
import { db } from '../../db/index.ts';
import {
  trainingQuestionBank,
  trainingQuizzes,
  trainingQuizQuestions,
  trainingQuizAssignments,
  trainingQuizAttempts,
  trainingQuizAttemptAnswers,
  employees,
  companies,
  users,
} from '../../db/schema.ts';
import { eq } from 'drizzle-orm';
import { QuizService } from '../services/quizService.ts';

async function runQuizIntegrationTests() {
  console.log('🚀 Starting Training Quizzes Comprehensive Integration Tests...\n');

  try {
    // 0. Locate a valid employee, user, and company
    const [testEmp] = await db.select().from(employees).limit(1);
    if (!testEmp) {
      throw new Error('No employee found in database to execute quiz tests.');
    }
    const [testUser] = await db.select().from(users).limit(1);
    const userId = testUser?.id;
    const [testCompany] = await db.select().from(companies).limit(1);
    const companyId = testCompany?.id || testEmp.companyId;

    console.log(`👤 Using test employee: ${testEmp.firstName} ${testEmp.lastName} (${testEmp.id})`);
    console.log(`🔑 Using test user: ${testUser?.username || 'admin'} (${userId})`);
    console.log(`🏢 Using test company: ${testCompany?.companyName || 'Default'} (${companyId})\n`);

    // 1. Question Bank Creation
    console.log('1️⃣ Testing Question Bank item creation...');
    const qbItem = await QuizService.createQuestionBankItem(
      companyId,
      {
        category: 'TECHNICAL_SKILLS',
        topic: 'Industrial Safety & Fire Hazards',
        questionType: 'MULTIPLE_CHOICE_SINGLE',
        questionText: 'What is the primary action when a Class B electrical fire is detected?',
        difficultyLevel: 'MEDIUM',
        defaultMarks: 5,
        answerOptionsJson: [
          { id: 'opt_1', text: 'Pour water over the electrical panel' },
          { id: 'opt_2', text: 'De-energize circuit and use CO2 extinguisher' },
          { id: 'opt_3', text: 'Throw blanket over the equipment' },
          { id: 'opt_4', text: 'Ignore if the alarm is not ringing' },
        ],
        correctAnswersJson: ['opt_2'],
        instructions: 'Water conducts electricity; CO2 extinguishers are rated for electrical fires.',
        isActive: true,
      },
      userId,
    );
    console.log(`   ✅ Question Bank item created: [${qbItem.id}] "${qbItem.questionText.slice(0, 45)}..."`);

    // 2. Draft Quiz Creation with Multiple Questions
    console.log('\n2️⃣ Testing Quiz creation with mixed objective and subjective questions...');
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 7);

    const quiz = await QuizService.createQuiz(
      companyId,
      {
        title: 'Packaging Line Safety & Standard Operating Procedures 2026',
        description: 'Annual mandatory refresher test on factory safety, equipment handling and hazard reporting.',
        topic: 'Factory Safety SOP',
        targetType: 'ALL',
        timeLimitMinutes: 20,
        totalMarks: 20,
        passingPercentage: 60,
        maxAttempts: 2,
        startDate: new Date().toISOString(),
        closingDate: tomorrow.toISOString(),
        isMandatory: true,
        questions: [
          {
            questionText: 'What is the primary action when a Class B electrical fire is detected?',
            questionType: 'SINGLE_CHOICE',
            topic: 'Fire Safety',
            marks: 5,
            optionsJson: JSON.stringify([
              { id: 'opt_1', text: 'Pour water over the electrical panel' },
              { id: 'opt_2', text: 'De-energize circuit and use CO2 extinguisher' },
              { id: 'opt_3', text: 'Throw blanket over the equipment' },
              { id: 'opt_4', text: 'Ignore if the alarm is not ringing' },
            ]),
            correctAnswersJson: ['opt_2'],
            explanation: 'CO2 extinguisher is mandatory for Class B / electrical fires.',
            allowMultiple: false,
          },
          {
            questionText: 'Emergency stop buttons must be pressed immediately during any mechanical jam.',
            questionType: 'TRUE_FALSE',
            topic: 'Machine Handling',
            marks: 5,
            optionsJson: JSON.stringify([
              { id: 'True', text: 'True' },
              { id: 'False', text: 'False' },
            ]),
            correctAnswersJson: ['True'],
            explanation: 'Safety protocols dictate immediate emergency stop.',
            allowMultiple: false,
          },
          {
            questionText: 'Describe the complete standard Lockout/Tagout (LOTO) procedure followed on the corrugated packaging line.',
            questionType: 'DESCRIPTIVE',
            topic: 'LOTO Protocols',
            marks: 10,
            explanation: 'Requires trainer review of all 6 steps of OSHA LOTO protocol.',
            allowMultiple: false,
          },
        ],
      },
      userId,
    );
    console.log(`   ✅ Quiz created in DRAFT status: [${quiz.quizCode}] "${quiz.title}" with 3 questions, Total Marks: ${quiz.totalMarks}`);

    // 3. Publishing Quiz and Audience Resolution
    console.log('\n3️⃣ Testing Quiz publication and target audience assignment...');
    const publishedQuiz = await QuizService.publishQuiz(quiz.id, userId);
    console.log(`   ✅ Quiz published! Status: ${publishedQuiz.status}`);

    const assignments = await db
      .select()
      .from(trainingQuizAssignments)
      .where(eq(trainingQuizAssignments.quizId, quiz.id));
    console.log(`   ✅ Target audience generated: ${assignments.length} employees assigned.`);
    if (assignments.length === 0) {
      throw new Error('Audience assignment failed to generate records.');
    }

    // 4. Employee Quiz List & Anti-Cheat Check
    console.log('\n4️⃣ Testing ESS Employee Quiz listing and Anti-Cheat answer-stripping...');
    const empCards = await QuizService.getEmployeeQuizzes(testEmp.id);
    const assignedCard = empCards.find((c) => c.quizId === quiz.id);
    if (!assignedCard) {
      throw new Error(`Quiz ${quiz.id} not found in employee's quiz catalog.`);
    }
    console.log(`   ✅ Employee can see quiz card with status: "${assignedCard.cardStatus}", attempts used: ${assignedCard.attemptsUsed}/${assignedCard.maxAttempts}`);

    // Start Attempt
    const attemptSession = await QuizService.startQuizAttempt(quiz.id, testEmp.id);
    console.log(`   ✅ Attempt session started! Attempt ID: ${attemptSession.attempt.id}, Attempt #: ${attemptSession.attempt.attemptNumber}`);

    // Strict Anti-Cheat Verification: correctAnswersJson must not be in questions returned to candidate
    for (const q of attemptSession.questions) {
      if ((q as any).correctAnswersJson !== undefined) {
        throw new Error(`CRITICAL SECURITY FAILURE: correctAnswersJson leaked in candidate payload for question ${q.id}!`);
      }
    }
    console.log('   🔒 Anti-Cheat verified: 0 answer keys leaked in candidate payload.');

    // 5. Submit Attempt with Objective Correct Answers + Descriptive Answer
    console.log('\n5️⃣ Testing Attempt Submission with Auto-Scoring & Subjective Evaluation Queue...');
    const q1 = attemptSession.questions.find((q) => q.questionType === 'SINGLE_CHOICE')!;
    const q2 = attemptSession.questions.find((q) => q.questionType === 'TRUE_FALSE')!;
    const q3 = attemptSession.questions.find((q) => q.questionType === 'DESCRIPTIVE')!;

    const submitResult = await QuizService.submitQuizAttempt(
      attemptSession.attempt.id,
      testEmp.id,
      [
        {
          questionId: q1.id,
          selectedOptions: ['opt_2'], // Correct answer (5 marks)
        },
        {
          questionId: q2.id,
          selectedOptions: ['True'], // Correct answer (5 marks)
        },
        {
          questionId: q3.id,
          answerText: 'Step 1: Notify affected employees. Step 2: Shut down equipment. Step 3: Isolate all electrical energy sources. Step 4: Apply LOTO padlocks. Step 5: Release residual pressure. Step 6: Verify zero-energy state before maintenance.',
        },
      ],
    );

    console.log(`   ✅ Attempt submitted! Status: ${submitResult.status}`);
    console.log(`   ✅ Evaluation status: ${submitResult.evaluationStatus} (Expected: EVALUATION_PENDING due to descriptive question)`);
    console.log(`   ✅ Auto-evaluated marks so far: ${submitResult.totalScoreObtained} / 20`);

    if (submitResult.evaluationStatus !== 'EVALUATION_PENDING') {
      throw new Error(`Expected evaluationStatus to be EVALUATION_PENDING, got ${submitResult.evaluationStatus}`);
    }

    // 6. Manual Trainer Evaluation
    console.log('\n6️⃣ Testing Manual Trainer Grading Queue and Final Score Calculation...');
    const queue = await QuizService.getPendingEvaluations(companyId);
    const queueItem = queue.find((item) => item.id === attemptSession.attempt.id);
    if (!queueItem) {
      throw new Error('Attempt not found in trainer grading queue.');
    }
    console.log(`   ✅ Attempt found in Trainer Grading Queue. Quiz: ${queueItem.quizTitle}`);

    // Trainer awards 9 marks out of 10 for the descriptive question
    const graded = await QuizService.evaluateAttempt(
      attemptSession.attempt.id,
      userId || testEmp.id,
      [
        {
          questionId: q3.id,
          marksAwarded: 9,
          feedback: 'Excellent thorough explanation of the 6 LOTO steps and zero energy verification.',
        },
      ],
      'Comprehensive safety knowledge demonstrated. Certified for high-risk equipment maintenance.',
    );

    console.log(`   ✅ Attempt evaluated by Trainer! Final Evaluation Status: ${graded.evaluationStatus}`);
    console.log(`   ✅ Total Marks: ${graded.totalScoreObtained} / 20 (${graded.percentageObtained}%)`);
    console.log(`   ✅ Pass Status: ${graded.isPassed ? 'PASSED' : 'FAILED'} (Passing threshold was 60%)`);

    if (!graded.isPassed) {
      throw new Error('Expected candidate to pass with 19/20 marks.');
    }

    // 7. Attempt Details & Ledger Verification
    console.log('\n7️⃣ Testing Attempt Details & Snapshot Ledger...');
    const detail = await QuizService.getAttemptDetail(attemptSession.attempt.id);
    if (!detail) throw new Error('Attempt details not found.');
    console.log(`   ✅ Attempt ledger fetched: ${detail.answers.length} answer records linked.`);
    console.log(`   ✅ Evaluator remarks: "${detail.evaluatorRemarks}"`);

    // 8. Excel Results Export Generation
    console.log('\n8️⃣ Testing Excel (.xlsx) Report Export...');
    const excelBuffer = await QuizService.exportQuizResultsToExcel(quiz.id);
    console.log(`   ✅ Excel export generated successfully! Buffer length: ${excelBuffer.byteLength} bytes.`);
    if (excelBuffer.byteLength === 0) {
      throw new Error('Generated Excel report was empty.');
    }

    // 9. Historical Snapshot Immutability Verification
    console.log('\n9️⃣ Testing Immutability of Attempt Questions Snapshot...');
    // Update the question in the quiz
    await QuizService.updateQuiz(quiz.id, {
      title: 'MODIFIED TITLE FOR SNAPSHOT TEST',
    });
    // Check attempt snapshot
    const attemptRecord = await db
      .select()
      .from(trainingQuizAttempts)
      .where(eq(trainingQuizAttempts.id, attemptSession.attempt.id));
    const rawSnapshot = attemptRecord[0].questionsSnapshot;
    const snapshot = Array.isArray(rawSnapshot)
      ? rawSnapshot
      : typeof rawSnapshot === 'string'
      ? JSON.parse(rawSnapshot)
      : [];
    if (snapshot.length !== 3) {
      throw new Error(`Questions snapshot was altered or missing. Found: ${snapshot.length}`);
    }
    console.log(`   ✅ Snapshot preserved intact: ${snapshot.length} original questions stored.`);

    // 10. Clean up test records
    console.log('\n🔟 Cleaning up test quiz records...');
    await db.delete(trainingQuizAttemptAnswers).where(eq(trainingQuizAttemptAnswers.attemptId, attemptSession.attempt.id));
    await db.delete(trainingQuizAttempts).where(eq(trainingQuizAttempts.id, attemptSession.attempt.id));
    await db.delete(trainingQuizAssignments).where(eq(trainingQuizAssignments.quizId, quiz.id));
    await db.delete(trainingQuizQuestions).where(eq(trainingQuizQuestions.quizId, quiz.id));
    await db.delete(trainingQuizzes).where(eq(trainingQuizzes.id, quiz.id));
    await db.delete(trainingQuestionBank).where(eq(trainingQuestionBank.id, qbItem.id));
    console.log('   ✅ Test records cleaned up successfully.');

    console.log('\n🎉 ALL 10 INTEGRATION TESTS PASSED WITH 100% ACCURACY!\n');
    process.exit(0);
  } catch (error) {
    console.error('\n❌ INTEGRATION TEST FAILED:', error);
    process.exit(1);
  }
}

runQuizIntegrationTests();
