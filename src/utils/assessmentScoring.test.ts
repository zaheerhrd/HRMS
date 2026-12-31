import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  autoGradeAnswer,
  summarizeAttemptScores,
  validateAssignmentPortalAccess,
  sanitizeQuestionForCandidate,
  computeWeightedCandidateComparison,
  hasObjectiveAnswerKey,
} from './assessmentScoring.ts';

describe('Recruitment Assessment Scoring Engine', () => {
  it('auto-grades MCQ Single, True/False, and Yes/No accurately', () => {
    const mcq = autoGradeAnswer({
      questionType: 'MCQ_SINGLE',
      maxMarks: 5,
      correctAnswerJson: 'opt_b',
      candidateAnswerJson: { optionId: 'opt_b' },
    });
    assert.equal(mcq.isCorrect, true);
    assert.equal(mcq.finalMarksAwarded, 5);
    assert.equal(mcq.requiresManualGrading, false);

    const tf = autoGradeAnswer({
      questionType: 'TRUE_FALSE',
      maxMarks: 2,
      correctAnswerJson: true,
      candidateAnswerJson: 'TRUE',
    });
    assert.equal(tf.isCorrect, true);
    assert.equal(tf.finalMarksAwarded, 2);

    const yn = autoGradeAnswer({
      questionType: 'YES_NO',
      maxMarks: 2,
      correctAnswerJson: 'YES',
      candidateAnswerJson: 'no',
    });
    assert.equal(yn.isCorrect, false);
    assert.equal(yn.finalMarksAwarded, 0);
  });

  it('auto-grades MCQ Multiple with exact match and optional partial credit', () => {
    const exact = autoGradeAnswer({
      questionType: 'MCQ_MULTIPLE',
      maxMarks: 10,
      allowPartialMarks: false,
      correctAnswerJson: ['a', 'c'],
      candidateAnswerJson: ['c', 'a'],
    });
    assert.equal(exact.isCorrect, true);
    assert.equal(exact.finalMarksAwarded, 10);

    const partial = autoGradeAnswer({
      questionType: 'MCQ_MULTIPLE',
      maxMarks: 10,
      allowPartialMarks: true,
      correctAnswerJson: ['a', 'b'],
      candidateAnswerJson: ['a'],
    });
    assert.equal(partial.isCorrect, false);
    assert.equal(partial.finalMarksAwarded, 5);

    const penalized = autoGradeAnswer({
      questionType: 'MCQ_MULTIPLE',
      maxMarks: 10,
      allowPartialMarks: true,
      correctAnswerJson: ['a', 'b'],
      candidateAnswerJson: ['a', 'c', 'd'],
    });
    assert.equal(penalized.finalMarksAwarded, 0);
  });

  it('auto-grades Numerical within tolerance and Image-Based objective questions', () => {
    const numOk = autoGradeAnswer({
      questionType: 'NUMERICAL',
      maxMarks: 4,
      answerOptionsJson: { numericalTolerance: 0.5 },
      correctAnswerJson: 100,
      candidateAnswerJson: '100.4',
    });
    assert.equal(numOk.isCorrect, true);
    assert.equal(numOk.finalMarksAwarded, 4);

    const imgAuto = autoGradeAnswer({
      questionType: 'IMAGE_BASED',
      maxMarks: 5,
      answerOptionsJson: {
        options: [
          { id: 'opt1', text: 'Valve A' },
          { id: 'opt2', text: 'Valve B' },
        ],
      },
      correctAnswerJson: 'opt2',
      candidateAnswerJson: 'opt2',
    });
    assert.equal(imgAuto.isCorrect, true);
    assert.equal(imgAuto.finalMarksAwarded, 5);
  });

  it('routes all subjective/manual types to PENDING without auto-failing', () => {
    const subjectiveTypes = [
      'SHORT_ANSWER',
      'DESCRIPTIVE',
      'FILE_UPLOAD',
      'CODING_TECHNICAL',
      'CASE_STUDY',
    ] as const;

    const answers = subjectiveTypes.map((qt) =>
      autoGradeAnswer({
        questionType: qt,
        maxMarks: 10,
        candidateAnswerJson: qt === 'FILE_UPLOAD' ? null : 'Detailed candidate response',
        uploadedFileUrl: qt === 'FILE_UPLOAD' ? '/uploads/test.pdf' : null,
      })
    );

    for (const a of answers) {
      assert.equal(a.isAnswered, true);
      assert.equal(a.requiresManualGrading, true);
      assert.equal(a.evaluationStatus, 'PENDING');
    }

    const summary = summarizeAttemptScores(
      [
        {
          maxMarks: 10,
          requiresManualGrading: false,
          evaluationStatus: 'AUTO_GRADED',
          autoMarksAwarded: 10,
          finalMarksAwarded: 10,
        },
        {
          maxMarks: 20,
          requiresManualGrading: true,
          evaluationStatus: 'PENDING',
          finalMarksAwarded: 0,
        },
      ],
      60
    );

    assert.equal(summary.hasPendingManualGrading, true);
    assert.equal(summary.evaluationStatus, 'PENDING_EVALUATION');
    assert.equal(summary.resultStatus, 'PENDING_EVALUATION');
  });

  it('computes final PASSED / FAILED once all manual evaluations are complete', () => {
    const passed = summarizeAttemptScores(
      [
        {
          maxMarks: 10,
          requiresManualGrading: false,
          evaluationStatus: 'AUTO_GRADED',
          autoMarksAwarded: 8,
        },
        {
          maxMarks: 10,
          requiresManualGrading: true,
          evaluationStatus: 'MANUALLY_GRADED',
          manualMarksAwarded: 7,
        },
      ],
      70
    );
    assert.equal(passed.obtainedMarks, 15);
    assert.equal(passed.percentage, 75);
    assert.equal(passed.evaluationStatus, 'EVALUATED');
    assert.equal(passed.resultStatus, 'PASSED');
  });

  it('enforces portal link revocation, open window, deadline, and max attempts', () => {
    const now = new Date('2026-12-12T10:00:00Z');
    assert.equal(
      validateAssignmentPortalAccess({
        linkRevoked: true,
        assignmentStatus: 'ASSIGNED',
        maxAttempts: 1,
        attemptsUsed: 0,
        now,
      }).code,
      'REVOKED'
    );

    assert.equal(
      validateAssignmentPortalAccess({
        linkRevoked: false,
        assignmentStatus: 'ASSIGNED',
        submissionDeadline: '2026-12-11T23:59:00Z',
        maxAttempts: 1,
        attemptsUsed: 0,
        now,
      }).code,
      'EXPIRED'
    );

    assert.equal(
      validateAssignmentPortalAccess({
        linkRevoked: false,
        assignmentStatus: 'SUBMITTED',
        maxAttempts: 1,
        attemptsUsed: 1,
        now,
      }).code,
      'MAX_ATTEMPTS_REACHED'
    );
  });

  it('strips answer keys and evaluator remarks when sanitizing for candidate portal', () => {
    const sanitized = sanitizeQuestionForCandidate({
      id: 'q1',
      questionText: 'What is ISO 9001?',
      correctAnswerJson: 'opt_a',
      correctAnswerSnapshotJson: 'opt_a',
      evaluatorRemarks: 'Strong knowledge',
      evaluatedByUserId: 'u1',
      isCorrect: true,
      finalMarksAwarded: 5,
    });

    assert.equal('correctAnswerJson' in sanitized, false);
    assert.equal('correctAnswerSnapshotJson' in sanitized, false);
    assert.equal('evaluatorRemarks' in sanitized, false);
    assert.equal('evaluatedByUserId' in sanitized, false);
    assert.equal('isCorrect' in sanitized, false);
    assert.equal('finalMarksAwarded' in sanitized, false);
  });

  it('computes weighted candidate comparison across assessment categories and interview evaluation', () => {
    assert.equal(hasObjectiveAnswerKey('RATING_SCALE', null, null), false);

    const cmp = computeWeightedCandidateComparison({
      assessments: [
        { assessmentType: 'Technical Test', percentage: 80, result: 'PASS' },
        { assessmentType: 'Aptitude Test', percentage: 70, result: 'PASS' },
        { assessmentType: 'Coding Test', percentage: 90, result: 'PASS' },
      ],
      interviewAvgOutOf5: 4.0, // 80%
      config: {
        technicalWeight: 40,
        aptitudeWeight: 20,
        codingPracticalWeight: 20,
        caseStudyWeight: 0,
        interviewWeight: 20,
      },
    });

    assert.equal(cmp.technicalScore, 80);
    assert.equal(cmp.aptitudeScore, 70);
    assert.equal(cmp.codingPracticalScore, 90);
    assert.equal(cmp.interviewPercentage, 80);
    // (80*40 + 70*20 + 90*20 + 80*20) / 100 = (3200 + 1400 + 1800 + 1600) / 100 = 80
    assert.equal(cmp.weightedOverallScore, 80);
    assert.equal(cmp.overallStatus, 'PASS');
  });
});
