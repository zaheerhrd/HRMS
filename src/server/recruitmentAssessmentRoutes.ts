import { Router, type Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { and, asc, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  candidateApplications,
  candidateAssessments,
  candidateInterviews,
  candidates,
  candidateTestAnswers,
  candidateTestAssignments,
  candidateTestAttempts,
  companies,
  departments,
  designations,
  interviewEvaluations,
  jobPositions,
  locations,
  manpowerRequisitions,
  recruitmentAssessmentCategories,
  recruitmentComparisonConfigs,
  recruitmentQuestionBank,
  recruitmentQuestionnaireQuestions,
  recruitmentQuestionnaires,
  users,
  vacancies,
} from '../db/schema.ts';
import { type AuthRequest } from '../middleware/auth.ts';
import { logAudit } from '../middleware/audit.ts';
import { NotificationService } from './services/notificationService.ts';
import {
  autoGradeAnswer,
  computeWeightedCandidateComparison,
  isCandidateAnswerProvided,
  round2,
  sanitizeQuestionForCandidate,
  summarizeAttemptScores,
  validateAssignmentPortalAccess,
} from '../utils/assessmentScoring.ts';
import type { RecruitmentQuestionType } from '../types/recruitment.ts';

export const recruitmentAssessmentRouter = Router();
export const candidatePortalRouter = Router();

const ALLOWED_UPLOAD_EXTENSIONS = new Set([
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.csv',
  '.txt',
  '.zip',
]);
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
const MIME_BY_EXT: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.csv': 'text/csv',
  '.txt': 'text/plain',
  '.zip': 'application/zip',
};

function hashAccessToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function generateSecureToken(): { rawToken: string; tokenHash: string } {
  const rawToken = crypto.randomBytes(32).toString('hex');
  return { rawToken, tokenHash: hashAccessToken(rawToken) };
}

function buildAssessmentPortalUrl(req: AuthRequest | any, rawToken: string): string {
  const host = req.get?.('host') || 'localhost:3000';
  const proto = req.headers?.['x-forwarded-proto'] || req.protocol || 'http';
  const baseUrl = process.env.APP_URL || `${proto}://${host}`;
  return `${baseUrl}/?assessmentToken=${encodeURIComponent(rawToken)}`;
}

async function emitRecruitmentNotification(params: {
  eventType: string;
  companyId?: string | null;
  recipientEmail?: string | null;
  recipientName?: string | null;
  recipientUserId?: string | null;
  subject: string;
  body: string;
  actionUrl?: string;
  idempotencyKey?: string;
  sourceTransactionRef?: string;
}) {
  try {
    if (!params.recipientEmail && !params.recipientUserId) return;
    await NotificationService.emitEvent({
      eventType: params.eventType,
      sourceModule: 'RECRUITMENT_ASSESSMENTS',
      sourceTransactionRef: params.sourceTransactionRef,
      companyId: params.companyId || null,
      recipientType: params.recipientUserId ? 'SPECIFIC_USER' : 'EMPLOYEE',
      recipientTarget: params.recipientEmail || params.recipientUserId || undefined,
      category: 'GENERAL',
      priority: 'MEDIUM',
      templateCode: params.eventType,
      payload: {
        subject: params.subject,
        title: params.subject,
        body: params.body,
        message: params.body,
        recipientName: params.recipientName || 'Candidate',
      },
      requiredChannels: params.recipientEmail ? ['EMAIL'] : ['IN_APP'],
      actionUrl: params.actionUrl,
      idempotencyKey: params.idempotencyKey,
    });
  } catch (err) {
    console.warn('[RecruitmentAssessments] Notification dispatch warning:', err);
  }
}

async function recalculateQuestionnaireTotals(questionnaireId: string) {
  const qs = await db
    .select({ marks: recruitmentQuestionnaireQuestions.marks })
    .from(recruitmentQuestionnaireQuestions)
    .where(eq(recruitmentQuestionnaireQuestions.questionnaireId, questionnaireId));

  const totalQuestions = qs.length;
  const totalMarks = round2(qs.reduce((sum, item) => sum + Number(item.marks || 0), 0));

  await db
    .update(recruitmentQuestionnaires)
    .set({
      totalQuestions,
      totalMarks: totalMarks.toFixed(2),
      updatedAt: new Date(),
    })
    .where(eq(recruitmentQuestionnaires.id, questionnaireId));

  return { totalQuestions, totalMarks };
}

async function syncFinalizedAttemptToCandidateAssessments(
  tx: any,
  params: {
    attempt: typeof candidateTestAttempts.$inferSelect;
    questionnaireTitle: string;
    categoryName: string;
    evaluatorUserId?: string | null;
    remarks?: string | null;
  }
): Promise<string | null> {
  const { attempt, questionnaireTitle, categoryName, evaluatorUserId, remarks } = params;
  if (attempt.resultStatus !== 'PASSED' && attempt.resultStatus !== 'FAILED') {
    return attempt.candidateAssessmentId || null;
  }

  const mappedResult = attempt.resultStatus === 'PASSED' ? 'PASS' : 'FAIL';
  const conductedDate = (attempt.submittedAt || new Date()).toISOString().split('T')[0];

  if (attempt.candidateAssessmentId) {
    await tx
      .update(candidateAssessments)
      .set({
        maxMarks: String(attempt.totalMaxMarks),
        obtainedMarks: String(attempt.obtainedMarks),
        passingPercentage: String(attempt.passingPercentage),
        percentage: String(attempt.percentage),
        result: mappedResult,
        evaluatorUserId: evaluatorUserId || attempt.evaluatorUserId || null,
        remarks: remarks ?? attempt.evaluatorRemarks ?? null,
        sourceType: 'CANDIDATE_QUESTIONNAIRE',
        attemptId: attempt.id,
      })
      .where(eq(candidateAssessments.id, attempt.candidateAssessmentId));
    return attempt.candidateAssessmentId;
  }

  // Also check if another row already exists with this attemptId to prevent duplicates
  const [existingByAttempt] = await tx
    .select({ id: candidateAssessments.id })
    .from(candidateAssessments)
    .where(eq(candidateAssessments.attemptId, attempt.id))
    .limit(1);

  if (existingByAttempt) {
    await tx
      .update(candidateAssessments)
      .set({
        maxMarks: String(attempt.totalMaxMarks),
        obtainedMarks: String(attempt.obtainedMarks),
        passingPercentage: String(attempt.passingPercentage),
        percentage: String(attempt.percentage),
        result: mappedResult,
        evaluatorUserId: evaluatorUserId || attempt.evaluatorUserId || null,
        remarks: remarks ?? attempt.evaluatorRemarks ?? null,
      })
      .where(eq(candidateAssessments.id, existingByAttempt.id));
    return existingByAttempt.id;
  }

  const [created] = await tx
    .insert(candidateAssessments)
    .values({
      applicationId: attempt.applicationId,
      candidateId: attempt.candidateId,
      assessmentName: questionnaireTitle,
      assessmentType: categoryName || 'Technical Test',
      conductedDate,
      maxMarks: String(attempt.totalMaxMarks),
      obtainedMarks: String(attempt.obtainedMarks),
      passingPercentage: String(attempt.passingPercentage),
      percentage: String(attempt.percentage),
      result: mappedResult,
      evaluatorUserId: evaluatorUserId || attempt.evaluatorUserId || null,
      remarks: remarks || attempt.evaluatorRemarks || `Online Questionnaire (${attempt.submissionRef})`,
      sourceType: 'CANDIDATE_QUESTIONNAIRE',
      attemptId: attempt.id,
    })
    .returning();

  await tx
    .update(candidateTestAttempts)
    .set({ candidateAssessmentId: created.id })
    .where(eq(candidateTestAttempts.id, attempt.id));

  return created.id;
}

async function finalizeOrAutoExpireAttemptTx(
  tx: any,
  attempt: typeof candidateTestAttempts.$inferSelect,
  assignment: typeof candidateTestAssignments.$inferSelect,
  autoSubmitted: boolean
) {
  const answers = await tx
    .select()
    .from(candidateTestAnswers)
    .where(eq(candidateTestAnswers.attemptId, attempt.id))
    .orderBy(asc(candidateTestAnswers.displayOrder));

  const gradedInputs = [];
  for (const ans of answers) {
    const graded = autoGradeAnswer({
      questionType: ans.questionType as RecruitmentQuestionType,
      maxMarks: Number(ans.maxMarks || 0),
      allowPartialMarks: ans.allowPartialMarks,
      answerOptionsJson: ans.answerOptionsSnapshotJson as any,
      correctAnswerJson: ans.correctAnswerSnapshotJson,
      candidateAnswerJson: ans.candidateAnswerJson,
      uploadedFileUrl: ans.uploadedFileUrl,
    });

    await tx
      .update(candidateTestAnswers)
      .set({
        isAnswered: graded.isAnswered,
        requiresManualGrading: graded.requiresManualGrading,
        isCorrect: graded.isCorrect,
        autoMarksAwarded: graded.autoMarksAwarded !== null ? graded.autoMarksAwarded.toFixed(2) : null,
        finalMarksAwarded: graded.finalMarksAwarded.toFixed(2),
        evaluationStatus: graded.evaluationStatus,
        updatedAt: new Date(),
      })
      .where(eq(candidateTestAnswers.id, ans.id));

    gradedInputs.push({
      maxMarks: Number(ans.maxMarks || 0),
      requiresManualGrading: graded.requiresManualGrading,
      evaluationStatus: graded.evaluationStatus,
      autoMarksAwarded: graded.autoMarksAwarded,
      manualMarksAwarded: null,
      finalMarksAwarded: graded.finalMarksAwarded,
    });
  }

  const summary = summarizeAttemptScores(gradedInputs, Number(attempt.passingPercentage || 60));
  const now = new Date();
  const durationSeconds = Math.max(
    0,
    Math.round((now.getTime() - new Date(attempt.startedAt).getTime()) / 1000)
  );

  const [updatedAttempt] = await tx
    .update(candidateTestAttempts)
    .set({
      submittedAt: now,
      autoSubmitted,
      durationSeconds,
      totalMaxMarks: summary.totalMaxMarks.toFixed(2),
      autoScoredMarks: summary.autoScoredMarks.toFixed(2),
      manualScoredMarks: summary.manualScoredMarks.toFixed(2),
      obtainedMarks: summary.obtainedMarks.toFixed(2),
      percentage: summary.percentage.toFixed(2),
      evaluationStatus: summary.evaluationStatus,
      resultStatus: summary.resultStatus,
      updatedAt: now,
    })
    .where(eq(candidateTestAttempts.id, attempt.id))
    .returning();

  const nextAssignmentStatus =
    summary.resultStatus === 'PENDING_EVALUATION' ? 'PENDING_EVALUATION' : summary.resultStatus;

  await tx
    .update(candidateTestAssignments)
    .set({
      assignmentStatus: nextAssignmentStatus,
      updatedAt: now,
    })
    .where(eq(candidateTestAssignments.id, assignment.id));

  if (summary.resultStatus === 'PASSED' || summary.resultStatus === 'FAILED') {
    const [q] = await tx
      .select({ title: recruitmentQuestionnaires.title, categoryName: recruitmentQuestionnaires.categoryName })
      .from(recruitmentQuestionnaires)
      .where(eq(recruitmentQuestionnaires.id, attempt.questionnaireId));

    await syncFinalizedAttemptToCandidateAssessments(tx, {
      attempt: updatedAttempt,
      questionnaireTitle: q?.title || 'Online Assessment',
      categoryName: q?.categoryName || 'Technical Test',
      remarks: autoSubmitted ? 'Auto-submitted upon timer expiry' : 'Auto-evaluated online assessment',
    });
  }

  return updatedAttempt;
}

// ============================================================================
// 1. ASSESSMENT CATEGORIES (HR ADMIN)
// ============================================================================
recruitmentAssessmentRouter.get('/assessment-categories', async (req: AuthRequest, res: Response) => {
  try {
    const list = await db
      .select()
      .from(recruitmentAssessmentCategories)
      .orderBy(desc(recruitmentAssessmentCategories.isSystemDefault), asc(recruitmentAssessmentCategories.categoryName));
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch assessment categories' });
  }
});

recruitmentAssessmentRouter.post('/assessment-categories', async (req: AuthRequest, res: Response) => {
  try {
    const { categoryName, categoryCode, description, companyId } = req.body;
    if (!categoryName || !String(categoryName).trim()) {
      return res.status(400).json({ error: 'Category name is required' });
    }
    const cleanName = String(categoryName).trim();
    const cleanCode = (categoryCode ? String(categoryCode) : cleanName)
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 50);

    const [created] = await db
      .insert(recruitmentAssessmentCategories)
      .values({
        companyId: companyId || null,
        categoryCode: cleanCode || `CAT_${Date.now()}`,
        categoryName: cleanName,
        description: description || null,
        isSystemDefault: false,
        isActive: true,
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    res.status(201).json(created);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create assessment category' });
  }
});

recruitmentAssessmentRouter.patch('/assessment-categories/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { categoryName, description, isActive } = req.body;
    const [updated] = await db
      .update(recruitmentAssessmentCategories)
      .set({
        ...(categoryName !== undefined ? { categoryName: String(categoryName).trim() } : {}),
        ...(description !== undefined ? { description } : {}),
        ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
        updatedAt: new Date(),
      })
      .where(eq(recruitmentAssessmentCategories.id, id))
      .returning();

    if (!updated) return res.status(404).json({ error: 'Category not found' });
    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update assessment category' });
  }
});

// ============================================================================
// 2. QUESTION BANK CRUD (HR ONLY - CONTAINS ANSWER KEYS)
// ============================================================================
recruitmentAssessmentRouter.get('/question-bank', async (req: AuthRequest, res: Response) => {
  try {
    const { categoryName, departmentId, difficultyLevel, questionType, isActive, search } = req.query as Record<string, string>;

    const conditions: any[] = [];
    if (categoryName && categoryName !== 'ALL') {
      conditions.push(eq(recruitmentQuestionBank.categoryName, categoryName));
    }
    if (departmentId && departmentId !== 'ALL') {
      conditions.push(eq(recruitmentQuestionBank.departmentId, departmentId));
    }
    if (difficultyLevel && difficultyLevel !== 'ALL') {
      conditions.push(eq(recruitmentQuestionBank.difficultyLevel, difficultyLevel));
    }
    if (questionType && questionType !== 'ALL') {
      conditions.push(eq(recruitmentQuestionBank.questionType, questionType));
    }
    if (isActive === 'true') conditions.push(eq(recruitmentQuestionBank.isActive, true));
    if (isActive === 'false') conditions.push(eq(recruitmentQuestionBank.isActive, false));
    if (search && search.trim()) {
      const term = `%${search.trim()}%`;
      conditions.push(
        or(
          ilike(recruitmentQuestionBank.questionText, term),
          ilike(recruitmentQuestionBank.jobFunction, term),
          ilike(recruitmentQuestionBank.categoryName, term)
        )
      );
    }

    let query = db
      .select({
        id: recruitmentQuestionBank.id,
        companyId: recruitmentQuestionBank.companyId,
        categoryId: recruitmentQuestionBank.categoryId,
        categoryName: recruitmentQuestionBank.categoryName,
        departmentId: recruitmentQuestionBank.departmentId,
        departmentName: departments.departmentName,
        jobFunction: recruitmentQuestionBank.jobFunction,
        difficultyLevel: recruitmentQuestionBank.difficultyLevel,
        questionType: recruitmentQuestionBank.questionType,
        questionText: recruitmentQuestionBank.questionText,
        instructions: recruitmentQuestionBank.instructions,
        answerOptionsJson: recruitmentQuestionBank.answerOptionsJson,
        correctAnswerJson: recruitmentQuestionBank.correctAnswerJson,
        defaultMarks: recruitmentQuestionBank.defaultMarks,
        allowPartialMarks: recruitmentQuestionBank.allowPartialMarks,
        isMandatoryDefault: recruitmentQuestionBank.isMandatoryDefault,
        attachmentUrl: recruitmentQuestionBank.attachmentUrl,
        attachmentName: recruitmentQuestionBank.attachmentName,
        isActive: recruitmentQuestionBank.isActive,
        createdAt: recruitmentQuestionBank.createdAt,
        updatedAt: recruitmentQuestionBank.updatedAt,
      })
      .from(recruitmentQuestionBank)
      .leftJoin(departments, eq(recruitmentQuestionBank.departmentId, departments.id));

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const rows = await query.orderBy(desc(recruitmentQuestionBank.createdAt));
    res.json(
      rows.map((r) => ({
        ...r,
        defaultMarks: Number(r.defaultMarks || 1),
      }))
    );
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch question bank' });
  }
});

recruitmentAssessmentRouter.post('/question-bank', async (req: AuthRequest, res: Response) => {
  try {
    const b = req.body;
    if (!b.questionText || !b.questionType) {
      return res.status(400).json({ error: 'Question text and question type are required' });
    }

    const [created] = await db
      .insert(recruitmentQuestionBank)
      .values({
        companyId: b.companyId || null,
        categoryId: b.categoryId || null,
        categoryName: b.categoryName || 'Technical Test',
        departmentId: b.departmentId || null,
        jobFunction: b.jobFunction || null,
        difficultyLevel: b.difficultyLevel || 'MEDIUM',
        questionType: b.questionType,
        questionText: String(b.questionText).trim(),
        instructions: b.instructions || null,
        answerOptionsJson: b.answerOptionsJson || null,
        correctAnswerJson: b.correctAnswerJson !== undefined ? b.correctAnswerJson : null,
        defaultMarks: String(b.defaultMarks ?? 1),
        allowPartialMarks: Boolean(b.allowPartialMarks),
        isMandatoryDefault: b.isMandatoryDefault !== undefined ? Boolean(b.isMandatoryDefault) : true,
        attachmentUrl: b.attachmentUrl || null,
        attachmentName: b.attachmentName || null,
        isActive: b.isActive !== undefined ? Boolean(b.isActive) : true,
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Recruitment',
      tableName: 'recruitment_question_bank',
      recordId: created.id,
      newState: { id: created.id, questionType: created.questionType, categoryName: created.categoryName },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json({ ...created, defaultMarks: Number(created.defaultMarks || 1) });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create question' });
  }
});

recruitmentAssessmentRouter.put('/question-bank/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const b = req.body;

    const [updated] = await db
      .update(recruitmentQuestionBank)
      .set({
        companyId: b.companyId ?? null,
        categoryId: b.categoryId ?? null,
        categoryName: b.categoryName || 'Technical Test',
        departmentId: b.departmentId ?? null,
        jobFunction: b.jobFunction ?? null,
        difficultyLevel: b.difficultyLevel || 'MEDIUM',
        questionType: b.questionType,
        questionText: b.questionText ? String(b.questionText).trim() : undefined,
        instructions: b.instructions ?? null,
        answerOptionsJson: b.answerOptionsJson ?? null,
        correctAnswerJson: b.correctAnswerJson !== undefined ? b.correctAnswerJson : null,
        defaultMarks: b.defaultMarks !== undefined ? String(b.defaultMarks) : undefined,
        allowPartialMarks: b.allowPartialMarks !== undefined ? Boolean(b.allowPartialMarks) : undefined,
        isMandatoryDefault: b.isMandatoryDefault !== undefined ? Boolean(b.isMandatoryDefault) : undefined,
        attachmentUrl: b.attachmentUrl ?? null,
        attachmentName: b.attachmentName ?? null,
        isActive: b.isActive !== undefined ? Boolean(b.isActive) : undefined,
        updatedAt: new Date(),
      })
      .where(eq(recruitmentQuestionBank.id, id))
      .returning();

    if (!updated) return res.status(404).json({ error: 'Question not found' });
    res.json({ ...updated, defaultMarks: Number(updated.defaultMarks || 1) });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update question' });
  }
});

recruitmentAssessmentRouter.patch('/question-bank/:id/status', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { isActive } = req.body;
    const [updated] = await db
      .update(recruitmentQuestionBank)
      .set({ isActive: Boolean(isActive), updatedAt: new Date() })
      .where(eq(recruitmentQuestionBank.id, id))
      .returning();
    if (!updated) return res.status(404).json({ error: 'Question not found' });
    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update question status' });
  }
});

recruitmentAssessmentRouter.delete('/question-bank/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const [deleted] = await db
      .delete(recruitmentQuestionBank)
      .where(eq(recruitmentQuestionBank.id, id))
      .returning();
    if (!deleted) return res.status(404).json({ error: 'Question not found' });
    res.json({ success: true, id });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to delete question' });
  }
});

// ============================================================================
// 3. QUESTIONNAIRES & QUESTION BUILDER
// ============================================================================
recruitmentAssessmentRouter.get('/questionnaires', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId, departmentId, positionId, vacancyId, categoryName, status, search } = req.query as Record<string, string>;

    const conditions: any[] = [];
    if (companyId && companyId !== 'ALL') conditions.push(eq(recruitmentQuestionnaires.companyId, companyId));
    if (departmentId && departmentId !== 'ALL') conditions.push(eq(recruitmentQuestionnaires.departmentId, departmentId));
    if (positionId && positionId !== 'ALL') conditions.push(eq(recruitmentQuestionnaires.positionId, positionId));
    if (vacancyId && vacancyId !== 'ALL') conditions.push(eq(recruitmentQuestionnaires.vacancyId, vacancyId));
    if (categoryName && categoryName !== 'ALL') conditions.push(eq(recruitmentQuestionnaires.categoryName, categoryName));
    if (status && status !== 'ALL') conditions.push(eq(recruitmentQuestionnaires.status, status));
    if (search && search.trim()) {
      const term = `%${search.trim()}%`;
      conditions.push(
        or(
          ilike(recruitmentQuestionnaires.title, term),
          ilike(recruitmentQuestionnaires.questionnaireCode, term),
          ilike(recruitmentQuestionnaires.categoryName, term)
        )
      );
    }

    let query = db
      .select({
        id: recruitmentQuestionnaires.id,
        questionnaireCode: recruitmentQuestionnaires.questionnaireCode,
        title: recruitmentQuestionnaires.title,
        categoryId: recruitmentQuestionnaires.categoryId,
        categoryName: recruitmentQuestionnaires.categoryName,
        companyId: recruitmentQuestionnaires.companyId,
        companyName: companies.companyName,
        departmentId: recruitmentQuestionnaires.departmentId,
        departmentName: departments.departmentName,
        positionId: recruitmentQuestionnaires.positionId,
        positionTitle: jobPositions.positionTitle,
        designationId: recruitmentQuestionnaires.designationId,
        designationName: designations.designationName,
        vacancyId: recruitmentQuestionnaires.vacancyId,
        vacancyTitle: vacancies.vacancyTitle,
        instructions: recruitmentQuestionnaires.instructions,
        totalQuestions: recruitmentQuestionnaires.totalQuestions,
        totalMarks: recruitmentQuestionnaires.totalMarks,
        passingPercentage: recruitmentQuestionnaires.passingPercentage,
        estimatedDurationMinutes: recruitmentQuestionnaires.estimatedDurationMinutes,
        actualTimeLimitMinutes: recruitmentQuestionnaires.actualTimeLimitMinutes,
        enforceTimeLimit: recruitmentQuestionnaires.enforceTimeLimit,
        availableFrom: recruitmentQuestionnaires.availableFrom,
        submissionDeadline: recruitmentQuestionnaires.submissionDeadline,
        maxAttempts: recruitmentQuestionnaires.maxAttempts,
        allowSaveResume: recruitmentQuestionnaires.allowSaveResume,
        allowReviewBeforeSubmit: recruitmentQuestionnaires.allowReviewBeforeSubmit,
        showResultsToCandidate: recruitmentQuestionnaires.showResultsToCandidate,
        randomizeQuestions: recruitmentQuestionnaires.randomizeQuestions,
        status: recruitmentQuestionnaires.status,
        createdAt: recruitmentQuestionnaires.createdAt,
        updatedAt: recruitmentQuestionnaires.updatedAt,
      })
      .from(recruitmentQuestionnaires)
      .innerJoin(companies, eq(recruitmentQuestionnaires.companyId, companies.id))
      .leftJoin(departments, eq(recruitmentQuestionnaires.departmentId, departments.id))
      .leftJoin(jobPositions, eq(recruitmentQuestionnaires.positionId, jobPositions.id))
      .leftJoin(designations, eq(recruitmentQuestionnaires.designationId, designations.id))
      .leftJoin(vacancies, eq(recruitmentQuestionnaires.vacancyId, vacancies.id));

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const list = await query.orderBy(desc(recruitmentQuestionnaires.createdAt));

    const assignCounts = await db
      .select({
        questionnaireId: candidateTestAssignments.questionnaireId,
        count: sql<number>`count(*)`,
      })
      .from(candidateTestAssignments)
      .groupBy(candidateTestAssignments.questionnaireId);

    const assignMap = new Map(assignCounts.map((a) => [a.questionnaireId, Number(a.count || 0)]));

    res.json(
      list.map((q) => ({
        ...q,
        totalMarks: Number(q.totalMarks || 0),
        passingPercentage: Number(q.passingPercentage || 60),
        assignmentCount: assignMap.get(q.id) || 0,
      }))
    );
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch questionnaires' });
  }
});

recruitmentAssessmentRouter.get('/questionnaires/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const [q] = await db
      .select({
        id: recruitmentQuestionnaires.id,
        questionnaireCode: recruitmentQuestionnaires.questionnaireCode,
        title: recruitmentQuestionnaires.title,
        categoryId: recruitmentQuestionnaires.categoryId,
        categoryName: recruitmentQuestionnaires.categoryName,
        companyId: recruitmentQuestionnaires.companyId,
        companyName: companies.companyName,
        departmentId: recruitmentQuestionnaires.departmentId,
        departmentName: departments.departmentName,
        positionId: recruitmentQuestionnaires.positionId,
        positionTitle: jobPositions.positionTitle,
        designationId: recruitmentQuestionnaires.designationId,
        designationName: designations.designationName,
        vacancyId: recruitmentQuestionnaires.vacancyId,
        vacancyTitle: vacancies.vacancyTitle,
        instructions: recruitmentQuestionnaires.instructions,
        totalQuestions: recruitmentQuestionnaires.totalQuestions,
        totalMarks: recruitmentQuestionnaires.totalMarks,
        passingPercentage: recruitmentQuestionnaires.passingPercentage,
        estimatedDurationMinutes: recruitmentQuestionnaires.estimatedDurationMinutes,
        actualTimeLimitMinutes: recruitmentQuestionnaires.actualTimeLimitMinutes,
        enforceTimeLimit: recruitmentQuestionnaires.enforceTimeLimit,
        availableFrom: recruitmentQuestionnaires.availableFrom,
        submissionDeadline: recruitmentQuestionnaires.submissionDeadline,
        maxAttempts: recruitmentQuestionnaires.maxAttempts,
        allowSaveResume: recruitmentQuestionnaires.allowSaveResume,
        allowReviewBeforeSubmit: recruitmentQuestionnaires.allowReviewBeforeSubmit,
        showResultsToCandidate: recruitmentQuestionnaires.showResultsToCandidate,
        randomizeQuestions: recruitmentQuestionnaires.randomizeQuestions,
        status: recruitmentQuestionnaires.status,
        createdAt: recruitmentQuestionnaires.createdAt,
        updatedAt: recruitmentQuestionnaires.updatedAt,
      })
      .from(recruitmentQuestionnaires)
      .innerJoin(companies, eq(recruitmentQuestionnaires.companyId, companies.id))
      .leftJoin(departments, eq(recruitmentQuestionnaires.departmentId, departments.id))
      .leftJoin(jobPositions, eq(recruitmentQuestionnaires.positionId, jobPositions.id))
      .leftJoin(designations, eq(recruitmentQuestionnaires.designationId, designations.id))
      .leftJoin(vacancies, eq(recruitmentQuestionnaires.vacancyId, vacancies.id))
      .where(eq(recruitmentQuestionnaires.id, id));

    if (!q) return res.status(404).json({ error: 'Questionnaire not found' });

    const questions = await db
      .select()
      .from(recruitmentQuestionnaireQuestions)
      .where(eq(recruitmentQuestionnaireQuestions.questionnaireId, id))
      .orderBy(asc(recruitmentQuestionnaireQuestions.displayOrder), asc(recruitmentQuestionnaireQuestions.createdAt));

    res.json({
      ...q,
      totalMarks: Number(q.totalMarks || 0),
      passingPercentage: Number(q.passingPercentage || 60),
      questions: questions.map((qq) => ({ ...qq, marks: Number(qq.marks || 1) })),
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch questionnaire details' });
  }
});

recruitmentAssessmentRouter.post('/questionnaires', async (req: AuthRequest, res: Response) => {
  try {
    const b = req.body;
    if (!b.title || !b.companyId) {
      return res.status(400).json({ error: 'Questionnaire title and company are required' });
    }

    const code =
      b.questionnaireCode?.trim() ||
      `QST-${new Date().getFullYear()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const [created] = await db
      .insert(recruitmentQuestionnaires)
      .values({
        questionnaireCode: code,
        title: String(b.title).trim(),
        categoryId: b.categoryId || null,
        categoryName: b.categoryName || 'Technical Test',
        companyId: b.companyId,
        departmentId: b.departmentId || null,
        positionId: b.positionId || null,
        designationId: b.designationId || null,
        vacancyId: b.vacancyId || null,
        instructions: b.instructions || null,
        totalQuestions: 0,
        totalMarks: '0.00',
        passingPercentage: String(b.passingPercentage ?? 60),
        estimatedDurationMinutes: Number(b.estimatedDurationMinutes || 30),
        actualTimeLimitMinutes: b.actualTimeLimitMinutes ? Number(b.actualTimeLimitMinutes) : null,
        enforceTimeLimit: b.enforceTimeLimit !== undefined ? Boolean(b.enforceTimeLimit) : true,
        availableFrom: b.availableFrom ? new Date(b.availableFrom) : null,
        submissionDeadline: b.submissionDeadline ? new Date(b.submissionDeadline) : null,
        maxAttempts: Math.max(1, Number(b.maxAttempts || 1)),
        allowSaveResume: b.allowSaveResume !== undefined ? Boolean(b.allowSaveResume) : true,
        allowReviewBeforeSubmit: b.allowReviewBeforeSubmit !== undefined ? Boolean(b.allowReviewBeforeSubmit) : true,
        showResultsToCandidate: Boolean(b.showResultsToCandidate),
        randomizeQuestions: Boolean(b.randomizeQuestions),
        status: b.status || 'DRAFT',
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    if (Array.isArray(b.questions) && b.questions.length > 0) {
      for (let i = 0; i < b.questions.length; i++) {
        const qq = b.questions[i];
        await db.insert(recruitmentQuestionnaireQuestions).values({
          questionnaireId: created.id,
          questionBankId: qq.questionBankId || null,
          displayOrder: qq.displayOrder ?? i + 1,
          isMandatory: qq.isMandatory !== undefined ? Boolean(qq.isMandatory) : true,
          marks: String(qq.marks ?? 1),
          allowPartialMarks: Boolean(qq.allowPartialMarks),
          questionType: qq.questionType,
          questionText: String(qq.questionText || '').trim(),
          instructions: qq.instructions || null,
          answerOptionsJson: qq.answerOptionsJson || null,
          correctAnswerJson: qq.correctAnswerJson !== undefined ? qq.correctAnswerJson : null,
          attachmentUrl: qq.attachmentUrl || null,
          attachmentName: qq.attachmentName || null,
        });
      }
      await recalculateQuestionnaireTotals(created.id);
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Recruitment',
      tableName: 'recruitment_questionnaires',
      recordId: created.id,
      newState: { title: created.title, code: created.questionnaireCode },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    const [reloaded] = await db
      .select()
      .from(recruitmentQuestionnaires)
      .where(eq(recruitmentQuestionnaires.id, created.id));
    res.status(201).json({
      ...reloaded,
      totalMarks: Number(reloaded.totalMarks || 0),
      passingPercentage: Number(reloaded.passingPercentage || 60),
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create questionnaire' });
  }
});

recruitmentAssessmentRouter.put('/questionnaires/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const b = req.body;

    const [updated] = await db
      .update(recruitmentQuestionnaires)
      .set({
        title: b.title ? String(b.title).trim() : undefined,
        categoryId: b.categoryId ?? null,
        categoryName: b.categoryName || 'Technical Test',
        companyId: b.companyId,
        departmentId: b.departmentId ?? null,
        positionId: b.positionId ?? null,
        designationId: b.designationId ?? null,
        vacancyId: b.vacancyId ?? null,
        instructions: b.instructions ?? null,
        passingPercentage: b.passingPercentage !== undefined ? String(b.passingPercentage) : undefined,
        estimatedDurationMinutes: b.estimatedDurationMinutes !== undefined ? Number(b.estimatedDurationMinutes) : undefined,
        actualTimeLimitMinutes: b.actualTimeLimitMinutes ? Number(b.actualTimeLimitMinutes) : null,
        enforceTimeLimit: b.enforceTimeLimit !== undefined ? Boolean(b.enforceTimeLimit) : undefined,
        availableFrom: b.availableFrom ? new Date(b.availableFrom) : null,
        submissionDeadline: b.submissionDeadline ? new Date(b.submissionDeadline) : null,
        maxAttempts: b.maxAttempts !== undefined ? Math.max(1, Number(b.maxAttempts)) : undefined,
        allowSaveResume: b.allowSaveResume !== undefined ? Boolean(b.allowSaveResume) : undefined,
        allowReviewBeforeSubmit: b.allowReviewBeforeSubmit !== undefined ? Boolean(b.allowReviewBeforeSubmit) : undefined,
        showResultsToCandidate: b.showResultsToCandidate !== undefined ? Boolean(b.showResultsToCandidate) : undefined,
        randomizeQuestions: b.randomizeQuestions !== undefined ? Boolean(b.randomizeQuestions) : undefined,
        status: b.status || undefined,
        updatedAt: new Date(),
      })
      .where(eq(recruitmentQuestionnaires.id, id))
      .returning();

    if (!updated) return res.status(404).json({ error: 'Questionnaire not found' });

    if (Array.isArray(b.questions)) {
      await db.delete(recruitmentQuestionnaireQuestions).where(eq(recruitmentQuestionnaireQuestions.questionnaireId, id));
      for (let i = 0; i < b.questions.length; i++) {
        const qq = b.questions[i];
        await db.insert(recruitmentQuestionnaireQuestions).values({
          questionnaireId: id,
          questionBankId: qq.questionBankId || null,
          displayOrder: qq.displayOrder ?? i + 1,
          isMandatory: qq.isMandatory !== undefined ? Boolean(qq.isMandatory) : true,
          marks: String(qq.marks ?? 1),
          allowPartialMarks: Boolean(qq.allowPartialMarks),
          questionType: qq.questionType,
          questionText: String(qq.questionText || '').trim(),
          instructions: qq.instructions || null,
          answerOptionsJson: qq.answerOptionsJson || null,
          correctAnswerJson: qq.correctAnswerJson !== undefined ? qq.correctAnswerJson : null,
          attachmentUrl: qq.attachmentUrl || null,
          attachmentName: qq.attachmentName || null,
        });
      }
      await recalculateQuestionnaireTotals(id);
    }

    const [reloaded] = await db
      .select()
      .from(recruitmentQuestionnaires)
      .where(eq(recruitmentQuestionnaires.id, id));
    res.json({
      ...reloaded,
      totalMarks: Number(reloaded.totalMarks || 0),
      passingPercentage: Number(reloaded.passingPercentage || 60),
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update questionnaire' });
  }
});

recruitmentAssessmentRouter.patch('/questionnaires/:id/status', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const [updated] = await db
      .update(recruitmentQuestionnaires)
      .set({ status, updatedAt: new Date() })
      .where(eq(recruitmentQuestionnaires.id, id))
      .returning();
    if (!updated) return res.status(404).json({ error: 'Questionnaire not found' });
    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update questionnaire status' });
  }
});

recruitmentAssessmentRouter.post('/questionnaires/:id/questions', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { questionBankIds, customQuestion } = req.body;

    const existing = await db
      .select({ displayOrder: recruitmentQuestionnaireQuestions.displayOrder })
      .from(recruitmentQuestionnaireQuestions)
      .where(eq(recruitmentQuestionnaireQuestions.questionnaireId, id))
      .orderBy(desc(recruitmentQuestionnaireQuestions.displayOrder))
      .limit(1);

    let nextOrder = (existing[0]?.displayOrder || 0) + 1;

    if (Array.isArray(questionBankIds) && questionBankIds.length > 0) {
      const bankItems = await db
        .select()
        .from(recruitmentQuestionBank)
        .where(inArray(recruitmentQuestionBank.id, questionBankIds));

      for (const item of bankItems) {
        await db.insert(recruitmentQuestionnaireQuestions).values({
          questionnaireId: id,
          questionBankId: item.id,
          displayOrder: nextOrder++,
          isMandatory: item.isMandatoryDefault,
          marks: item.defaultMarks,
          allowPartialMarks: item.allowPartialMarks,
          questionType: item.questionType,
          questionText: item.questionText,
          instructions: item.instructions,
          answerOptionsJson: item.answerOptionsJson,
          correctAnswerJson: item.correctAnswerJson,
          attachmentUrl: item.attachmentUrl,
          attachmentName: item.attachmentName,
        });
      }
    }

    if (customQuestion && customQuestion.questionText) {
      await db.insert(recruitmentQuestionnaireQuestions).values({
        questionnaireId: id,
        questionBankId: null,
        displayOrder: nextOrder++,
        isMandatory: customQuestion.isMandatory !== undefined ? Boolean(customQuestion.isMandatory) : true,
        marks: String(customQuestion.marks ?? 1),
        allowPartialMarks: Boolean(customQuestion.allowPartialMarks),
        questionType: customQuestion.questionType || 'SHORT_ANSWER',
        questionText: String(customQuestion.questionText).trim(),
        instructions: customQuestion.instructions || null,
        answerOptionsJson: customQuestion.answerOptionsJson || null,
        correctAnswerJson: customQuestion.correctAnswerJson !== undefined ? customQuestion.correctAnswerJson : null,
        attachmentUrl: customQuestion.attachmentUrl || null,
        attachmentName: customQuestion.attachmentName || null,
      });
    }

    const totals = await recalculateQuestionnaireTotals(id);
    const questions = await db
      .select()
      .from(recruitmentQuestionnaireQuestions)
      .where(eq(recruitmentQuestionnaireQuestions.questionnaireId, id))
      .orderBy(asc(recruitmentQuestionnaireQuestions.displayOrder));

    res.status(201).json({ ...totals, questions: questions.map((q) => ({ ...q, marks: Number(q.marks || 1) })) });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to add questions to questionnaire' });
  }
});

recruitmentAssessmentRouter.put('/questionnaires/:id/questions/reorder', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { items } = req.body;
    if (!Array.isArray(items)) return res.status(400).json({ error: 'items array is required' });

    for (const item of items) {
      await db
        .update(recruitmentQuestionnaireQuestions)
        .set({
          displayOrder: Number(item.displayOrder),
          ...(item.isMandatory !== undefined ? { isMandatory: Boolean(item.isMandatory) } : {}),
          ...(item.marks !== undefined ? { marks: String(item.marks) } : {}),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(recruitmentQuestionnaireQuestions.id, item.id),
            eq(recruitmentQuestionnaireQuestions.questionnaireId, id)
          )
        );
    }

    const totals = await recalculateQuestionnaireTotals(id);
    res.json({ success: true, ...totals });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to reorder questions' });
  }
});

recruitmentAssessmentRouter.delete('/questionnaires/:id/questions/:questionId', async (req: AuthRequest, res: Response) => {
  try {
    const { id, questionId } = req.params;
    await db
      .delete(recruitmentQuestionnaireQuestions)
      .where(
        and(
          eq(recruitmentQuestionnaireQuestions.id, questionId),
          eq(recruitmentQuestionnaireQuestions.questionnaireId, id)
        )
      );
    const totals = await recalculateQuestionnaireTotals(id);
    res.json({ success: true, ...totals });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to remove question' });
  }
});

recruitmentAssessmentRouter.post('/questionnaires/:id/clone', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const [src] = await db.select().from(recruitmentQuestionnaires).where(eq(recruitmentQuestionnaires.id, id));
    if (!src) return res.status(404).json({ error: 'Questionnaire not found' });

    const newCode = `QST-${new Date().getFullYear()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const [cloned] = await db
      .insert(recruitmentQuestionnaires)
      .values({
        questionnaireCode: newCode,
        title: req.body?.title || `${src.title} (Copy)`,
        categoryId: src.categoryId,
        categoryName: src.categoryName,
        companyId: req.body?.companyId || src.companyId,
        departmentId: req.body?.departmentId ?? src.departmentId,
        positionId: req.body?.positionId ?? src.positionId,
        designationId: req.body?.designationId ?? src.designationId,
        vacancyId: req.body?.vacancyId ?? src.vacancyId,
        instructions: src.instructions,
        totalQuestions: src.totalQuestions,
        totalMarks: src.totalMarks,
        passingPercentage: src.passingPercentage,
        estimatedDurationMinutes: src.estimatedDurationMinutes,
        actualTimeLimitMinutes: src.actualTimeLimitMinutes,
        enforceTimeLimit: src.enforceTimeLimit,
        availableFrom: src.availableFrom,
        submissionDeadline: src.submissionDeadline,
        maxAttempts: src.maxAttempts,
        allowSaveResume: src.allowSaveResume,
        allowReviewBeforeSubmit: src.allowReviewBeforeSubmit,
        showResultsToCandidate: src.showResultsToCandidate,
        randomizeQuestions: src.randomizeQuestions,
        status: 'DRAFT',
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    const srcQs = await db
      .select()
      .from(recruitmentQuestionnaireQuestions)
      .where(eq(recruitmentQuestionnaireQuestions.questionnaireId, id))
      .orderBy(asc(recruitmentQuestionnaireQuestions.displayOrder));

    for (const qq of srcQs) {
      await db.insert(recruitmentQuestionnaireQuestions).values({
        questionnaireId: cloned.id,
        questionBankId: qq.questionBankId,
        displayOrder: qq.displayOrder,
        isMandatory: qq.isMandatory,
        marks: qq.marks,
        allowPartialMarks: qq.allowPartialMarks,
        questionType: qq.questionType,
        questionText: qq.questionText,
        instructions: qq.instructions,
        answerOptionsJson: qq.answerOptionsJson,
        correctAnswerJson: qq.correctAnswerJson,
        attachmentUrl: qq.attachmentUrl,
        attachmentName: qq.attachmentName,
      });
    }

    res.status(201).json(cloned);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to clone questionnaire' });
  }
});

// ============================================================================
// 4. CANDIDATE TEST ASSIGNMENTS (SINGLE / MULTI / SHORTLISTED / ALL ELIGIBLE)
// ============================================================================
recruitmentAssessmentRouter.get('/test-assignments/eligible-applications', async (req: AuthRequest, res: Response) => {
  try {
    const { vacancyId, questionnaireId, stageFilter } = req.query as Record<string, string>;

    const conditions: any[] = [
      sql`${candidateApplications.currentStage} NOT IN ('REJECTED', 'WITHDRAWN', 'JOINED')`,
    ];
    if (vacancyId && vacancyId !== 'ALL') {
      conditions.push(eq(candidateApplications.vacancyId, vacancyId));
    }
    if (stageFilter === 'SHORTLISTED') {
      conditions.push(inArray(candidateApplications.currentStage, ['SHORTLISTED', 'TEST', 'INTERVIEW', 'SELECTION']));
    }

    const apps = await db
      .select({
        applicationId: candidateApplications.id,
        applicationNumber: candidateApplications.applicationNumber,
        candidateId: candidates.id,
        candidateNumber: candidates.candidateNumber,
        candidateName: candidates.fullName,
        candidateEmail: candidates.email,
        candidateMobile: candidates.mobile,
        vacancyId: vacancies.id,
        vacancyCode: vacancies.vacancyCode,
        vacancyTitle: vacancies.vacancyTitle,
        positionId: vacancies.positionId,
        positionTitle: jobPositions.positionTitle,
        departmentName: departments.departmentName,
        companyId: vacancies.companyId,
        currentStage: candidateApplications.currentStage,
        applicationStatus: candidateApplications.applicationStatus,
      })
      .from(candidateApplications)
      .innerJoin(candidates, eq(candidateApplications.candidateId, candidates.id))
      .innerJoin(vacancies, eq(candidateApplications.vacancyId, vacancies.id))
      .innerJoin(jobPositions, eq(vacancies.positionId, jobPositions.id))
      .innerJoin(departments, eq(vacancies.departmentId, departments.id))
      .where(and(...conditions))
      .orderBy(desc(candidateApplications.createdAt));

    let alreadyAssignedSet = new Set<string>();
    if (questionnaireId) {
      const existing = await db
        .select({ applicationId: candidateTestAssignments.applicationId })
        .from(candidateTestAssignments)
        .where(
          and(
            eq(candidateTestAssignments.questionnaireId, questionnaireId),
            sql`${candidateTestAssignments.assignmentStatus} <> 'CANCELLED'`
          )
        );
      alreadyAssignedSet = new Set(existing.map((e) => e.applicationId));
    }

    res.json(
      apps.map((a) => ({
        ...a,
        alreadyAssigned: alreadyAssignedSet.has(a.applicationId),
      }))
    );
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to load eligible applications' });
  }
});

recruitmentAssessmentRouter.get('/test-assignments', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId, vacancyId, questionnaireId, candidateId, status, search } = req.query as Record<string, string>;

    const conditions: any[] = [];
    if (companyId && companyId !== 'ALL') conditions.push(eq(candidateTestAssignments.companyId, companyId));
    if (vacancyId && vacancyId !== 'ALL') conditions.push(eq(candidateTestAssignments.vacancyId, vacancyId));
    if (questionnaireId && questionnaireId !== 'ALL') conditions.push(eq(candidateTestAssignments.questionnaireId, questionnaireId));
    if (candidateId && candidateId !== 'ALL') conditions.push(eq(candidateTestAssignments.candidateId, candidateId));
    if (status && status !== 'ALL') conditions.push(eq(candidateTestAssignments.assignmentStatus, status));
    if (search && search.trim()) {
      const term = `%${search.trim()}%`;
      conditions.push(
        or(
          ilike(candidates.fullName, term),
          ilike(candidateApplications.applicationNumber, term),
          ilike(recruitmentQuestionnaires.title, term),
          ilike(candidateTestAssignments.assignmentNumber, term)
        )
      );
    }

    let query = db
      .select({
        id: candidateTestAssignments.id,
        assignmentNumber: candidateTestAssignments.assignmentNumber,
        questionnaireId: candidateTestAssignments.questionnaireId,
        questionnaireTitle: recruitmentQuestionnaires.title,
        questionnaireCode: recruitmentQuestionnaires.questionnaireCode,
        categoryName: recruitmentQuestionnaires.categoryName,
        passingPercentage: recruitmentQuestionnaires.passingPercentage,
        estimatedDurationMinutes: recruitmentQuestionnaires.estimatedDurationMinutes,
        actualTimeLimitMinutes: recruitmentQuestionnaires.actualTimeLimitMinutes,
        enforceTimeLimit: recruitmentQuestionnaires.enforceTimeLimit,
        applicationId: candidateTestAssignments.applicationId,
        applicationNumber: candidateApplications.applicationNumber,
        candidateId: candidateTestAssignments.candidateId,
        candidateNumber: candidates.candidateNumber,
        candidateName: candidates.fullName,
        candidateEmail: candidates.email,
        candidateMobile: candidates.mobile,
        vacancyId: candidateTestAssignments.vacancyId,
        vacancyCode: vacancies.vacancyCode,
        vacancyTitle: vacancies.vacancyTitle,
        positionTitle: jobPositions.positionTitle,
        departmentName: departments.departmentName,
        locationName: locations.locationName,
        companyId: candidateTestAssignments.companyId,
        companyName: companies.companyName,
        accessToken: candidateTestAssignments.accessToken,
        linkRevoked: candidateTestAssignments.linkRevoked,
        assignedDate: candidateTestAssignments.assignedDate,
        availableFrom: candidateTestAssignments.availableFrom,
        submissionDeadline: candidateTestAssignments.submissionDeadline,
        maxAttempts: candidateTestAssignments.maxAttempts,
        attemptsUsed: candidateTestAssignments.attemptsUsed,
        assignmentStatus: candidateTestAssignments.assignmentStatus,
        assignedByUserId: candidateTestAssignments.assignedByUserId,
        assignedByName: sql<string>`concat(COALESCE(${users.firstName}, ''), ' ', COALESCE(${users.lastName}, ''))`,
        resultsPublishedToCandidate: candidateTestAssignments.resultsPublishedToCandidate,
        notes: candidateTestAssignments.notes,
        createdAt: candidateTestAssignments.createdAt,
      })
      .from(candidateTestAssignments)
      .innerJoin(recruitmentQuestionnaires, eq(candidateTestAssignments.questionnaireId, recruitmentQuestionnaires.id))
      .innerJoin(candidateApplications, eq(candidateTestAssignments.applicationId, candidateApplications.id))
      .innerJoin(candidates, eq(candidateTestAssignments.candidateId, candidates.id))
      .innerJoin(vacancies, eq(candidateTestAssignments.vacancyId, vacancies.id))
      .innerJoin(jobPositions, eq(vacancies.positionId, jobPositions.id))
      .innerJoin(departments, eq(vacancies.departmentId, departments.id))
      .innerJoin(locations, eq(vacancies.locationId, locations.id))
      .innerJoin(companies, eq(candidateTestAssignments.companyId, companies.id))
      .leftJoin(users, eq(candidateTestAssignments.assignedByUserId, users.id));

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const rows = await query.orderBy(desc(candidateTestAssignments.assignedDate));

    const attempts = await db
      .select({
        id: candidateTestAttempts.id,
        assignmentId: candidateTestAttempts.assignmentId,
        attemptNumber: candidateTestAttempts.attemptNumber,
        resultStatus: candidateTestAttempts.resultStatus,
        percentage: candidateTestAttempts.percentage,
      })
      .from(candidateTestAttempts)
      .orderBy(desc(candidateTestAttempts.attemptNumber));

    const latestAttemptMap = new Map<string, typeof attempts[number]>();
    for (const att of attempts) {
      if (!latestAttemptMap.has(att.assignmentId)) {
        latestAttemptMap.set(att.assignmentId, att);
      }
    }

    res.json(
      rows.map((r) => {
        const latest = latestAttemptMap.get(r.id);
        return {
          ...r,
          passingPercentage: Number(r.passingPercentage || 60),
          portalUrl: buildAssessmentPortalUrl(req, r.accessToken),
          latestAttemptId: latest?.id || null,
          latestResultStatus: latest?.resultStatus || null,
          latestPercentage: latest ? Number(latest.percentage) : null,
        };
      })
    );
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch test assignments' });
  }
});

recruitmentAssessmentRouter.post('/test-assignments/bulk', async (req: AuthRequest, res: Response) => {
  try {
    const b = req.body;
    const { questionnaireId, mode = 'SELECTED', vacancyId, applicationIds, availableFrom, submissionDeadline, maxAttempts, notes } = b;

    if (!questionnaireId) {
      return res.status(400).json({ error: 'questionnaireId is required' });
    }

    const [q] = await db
      .select()
      .from(recruitmentQuestionnaires)
      .where(eq(recruitmentQuestionnaires.id, questionnaireId));
    if (!q) return res.status(404).json({ error: 'Questionnaire not found' });

    const qCount = await db
      .select({ count: sql<number>`count(*)` })
      .from(recruitmentQuestionnaireQuestions)
      .where(eq(recruitmentQuestionnaireQuestions.questionnaireId, questionnaireId));
    if (Number(qCount[0]?.count || 0) === 0) {
      return res.status(400).json({ error: 'Cannot assign an empty questionnaire. Add at least one question first.' });
    }

    let targetAppIds: string[] = Array.isArray(applicationIds) ? applicationIds : [];

    if (mode === 'ALL_ELIGIBLE' || mode === 'SHORTLISTED') {
      if (!vacancyId) {
        return res.status(400).json({ error: 'vacancyId is required for vacancy-wide assignment' });
      }
      const conds: any[] = [
        eq(candidateApplications.vacancyId, vacancyId),
        sql`${candidateApplications.currentStage} NOT IN ('REJECTED', 'WITHDRAWN', 'JOINED')`,
      ];
      if (mode === 'SHORTLISTED') {
        conds.push(inArray(candidateApplications.currentStage, ['SHORTLISTED', 'TEST', 'INTERVIEW', 'SELECTION']));
      }
      const matched = await db
        .select({ id: candidateApplications.id })
        .from(candidateApplications)
        .where(and(...conds));
      targetAppIds = matched.map((m) => m.id);
    }

    targetAppIds = Array.from(new Set(targetAppIds.filter(Boolean)));
    if (targetAppIds.length === 0) {
      return res.status(400).json({ error: 'No eligible candidate applications selected for assignment' });
    }

    const apps = await db
      .select({
        applicationId: candidateApplications.id,
        applicationNumber: candidateApplications.applicationNumber,
        candidateId: candidates.id,
        candidateName: candidates.fullName,
        candidateEmail: candidates.email,
        vacancyId: vacancies.id,
        vacancyTitle: vacancies.vacancyTitle,
        companyId: vacancies.companyId,
      })
      .from(candidateApplications)
      .innerJoin(candidates, eq(candidateApplications.candidateId, candidates.id))
      .innerJoin(vacancies, eq(candidateApplications.vacancyId, vacancies.id))
      .where(inArray(candidateApplications.id, targetAppIds));

    // Duplicate prevention: same questionnaire cannot be actively assigned twice to the same application
    const existingActive = await db
      .select({ applicationId: candidateTestAssignments.applicationId })
      .from(candidateTestAssignments)
      .where(
        and(
          eq(candidateTestAssignments.questionnaireId, questionnaireId),
          inArray(candidateTestAssignments.applicationId, targetAppIds),
          sql`${candidateTestAssignments.assignmentStatus} <> 'CANCELLED'`
        )
      );
    const existingSet = new Set(existingActive.map((e) => e.applicationId));

    const createdAssignments: any[] = [];
    const skippedDuplicates: string[] = [];

    for (const app of apps) {
      if (existingSet.has(app.applicationId)) {
        skippedDuplicates.push(app.applicationNumber);
        continue;
      }

      const { rawToken, tokenHash } = generateSecureToken();
      const assignmentNumber = `TA-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

      const [created] = await db
        .insert(candidateTestAssignments)
        .values({
          assignmentNumber,
          questionnaireId,
          applicationId: app.applicationId,
          candidateId: app.candidateId,
          vacancyId: app.vacancyId,
          companyId: app.companyId,
          accessToken: rawToken,
          accessTokenHash: tokenHash,
          linkRevoked: false,
          availableFrom: availableFrom ? new Date(availableFrom) : q.availableFrom,
          submissionDeadline: submissionDeadline ? new Date(submissionDeadline) : q.submissionDeadline,
          maxAttempts: Math.max(1, Number(maxAttempts || q.maxAttempts || 1)),
          attemptsUsed: 0,
          assignmentStatus: 'ASSIGNED',
          assignedByUserId: req.dbUser?.id || null,
          resultsPublishedToCandidate: false,
          notes: notes || null,
        })
        .returning();

      const portalUrl = buildAssessmentPortalUrl(req, rawToken);
      createdAssignments.push({ ...created, portalUrl });

      await logAudit({
        userId: req.dbUser?.id,
        action: 'ASSIGN',
        module: 'Recruitment',
        tableName: 'candidate_test_assignments',
        recordId: created.id,
        newState: {
          assignmentNumber,
          questionnaireId,
          applicationId: app.applicationId,
          candidateId: app.candidateId,
        },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      });

      await emitRecruitmentNotification({
        eventType: 'CANDIDATE_ASSESSMENT_ASSIGNED',
        companyId: app.companyId,
        recipientEmail: app.candidateEmail,
        recipientName: app.candidateName,
        subject: `Online Assessment Invitation: ${q.title}`,
        body: `Dear ${app.candidateName}, you have been invited to complete the "${q.title}" assessment for ${app.vacancyTitle} (Application ${app.applicationNumber}). Please complete it before ${
          created.submissionDeadline ? new Date(created.submissionDeadline).toLocaleString() : 'the specified deadline'
        }.`,
        actionUrl: portalUrl,
        sourceTransactionRef: created.assignmentNumber,
        idempotencyKey: `REC_ASSIGN_${created.id}`,
      });
    }

    res.status(201).json({
      createdCount: createdAssignments.length,
      skippedDuplicatesCount: skippedDuplicates.length,
      skippedDuplicates,
      assignments: createdAssignments,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to assign assessments' });
  }
});

recruitmentAssessmentRouter.post('/test-assignments/:id/regenerate-link', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { rawToken, tokenHash } = generateSecureToken();
    const [updated] = await db
      .update(candidateTestAssignments)
      .set({
        accessToken: rawToken,
        accessTokenHash: tokenHash,
        linkRevoked: false,
        updatedAt: new Date(),
      })
      .where(eq(candidateTestAssignments.id, id))
      .returning();

    if (!updated) return res.status(404).json({ error: 'Assignment not found' });

    res.json({
      ...updated,
      portalUrl: buildAssessmentPortalUrl(req, rawToken),
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to regenerate assessment link' });
  }
});

recruitmentAssessmentRouter.patch('/test-assignments/:id/revoke', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { linkRevoked, assignmentStatus } = req.body;
    const [updated] = await db
      .update(candidateTestAssignments)
      .set({
        ...(linkRevoked !== undefined ? { linkRevoked: Boolean(linkRevoked) } : {}),
        ...(assignmentStatus ? { assignmentStatus } : {}),
        updatedAt: new Date(),
      })
      .where(eq(candidateTestAssignments.id, id))
      .returning();

    if (!updated) return res.status(404).json({ error: 'Assignment not found' });
    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update assignment link access' });
  }
});

recruitmentAssessmentRouter.patch('/test-assignments/:id/publish-results', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { published } = req.body;
    const [updated] = await db
      .update(candidateTestAssignments)
      .set({
        resultsPublishedToCandidate: Boolean(published),
        updatedAt: new Date(),
      })
      .where(eq(candidateTestAssignments.id, id))
      .returning();

    if (!updated) return res.status(404).json({ error: 'Assignment not found' });

    if (published) {
      const [cand] = await db.select().from(candidates).where(eq(candidates.id, updated.candidateId));
      const [q] = await db.select().from(recruitmentQuestionnaires).where(eq(recruitmentQuestionnaires.id, updated.questionnaireId));
      await emitRecruitmentNotification({
        eventType: 'CANDIDATE_ASSESSMENT_RESULTS_PUBLISHED',
        companyId: updated.companyId,
        recipientEmail: cand?.email,
        recipientName: cand?.fullName,
        subject: `Assessment Results Published: ${q?.title || 'Online Assessment'}`,
        body: `Dear ${cand?.fullName || 'Candidate'}, your assessment results for ${q?.title || 'Online Assessment'} are now available on your assessment portal.`,
        actionUrl: buildAssessmentPortalUrl(req, updated.accessToken),
        sourceTransactionRef: updated.assignmentNumber,
        idempotencyKey: `REC_RESULT_PUB_${updated.id}_${new Date().toISOString().slice(0, 13)}`,
      });
    }

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to publish results' });
  }
});

recruitmentAssessmentRouter.post('/test-assignments/:id/remind', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const [ass] = await db.select().from(candidateTestAssignments).where(eq(candidateTestAssignments.id, id));
    if (!ass) return res.status(404).json({ error: 'Assignment not found' });

    const [cand] = await db.select().from(candidates).where(eq(candidates.id, ass.candidateId));
    const [q] = await db.select().from(recruitmentQuestionnaires).where(eq(recruitmentQuestionnaires.id, ass.questionnaireId));

    const portalUrl = buildAssessmentPortalUrl(req, ass.accessToken);
    await emitRecruitmentNotification({
      eventType: 'CANDIDATE_ASSESSMENT_REMINDER',
      companyId: ass.companyId,
      recipientEmail: cand?.email,
      recipientName: cand?.fullName,
      subject: `Reminder: Complete Your Assessment - ${q?.title || 'Online Test'}`,
      body: `Dear ${cand?.fullName || 'Candidate'}, this is a friendly reminder to complete "${q?.title || 'your assessment'}" before ${
        ass.submissionDeadline ? new Date(ass.submissionDeadline).toLocaleString() : 'the deadline'
      }.`,
      actionUrl: portalUrl,
      sourceTransactionRef: ass.assignmentNumber,
      idempotencyKey: `REC_REMIND_${ass.id}_${new Date().toISOString().slice(0, 10)}`,
    });

    await db
      .update(candidateTestAssignments)
      .set({ lastReminderSentAt: new Date(), updatedAt: new Date() })
      .where(eq(candidateTestAssignments.id, id));

    res.json({ success: true, message: 'Reminder dispatched successfully' });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to send reminder' });
  }
});

// ============================================================================
// 5. DASHBOARD, SUBMISSIONS & EVALUATION WORKFLOW (HR ONLY)
// ============================================================================
recruitmentAssessmentRouter.get('/assessment-dashboard', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId, locationId, departmentId, positionId, vacancyId, categoryName, status } = req.query as Record<string, string>;

    const conditions: any[] = [];
    if (companyId && companyId !== 'ALL') conditions.push(eq(candidateTestAssignments.companyId, companyId));
    if (locationId && locationId !== 'ALL') conditions.push(eq(vacancies.locationId, locationId));
    if (departmentId && departmentId !== 'ALL') conditions.push(eq(vacancies.departmentId, departmentId));
    if (positionId && positionId !== 'ALL') conditions.push(eq(vacancies.positionId, positionId));
    if (vacancyId && vacancyId !== 'ALL') conditions.push(eq(candidateTestAssignments.vacancyId, vacancyId));
    if (categoryName && categoryName !== 'ALL') conditions.push(eq(recruitmentQuestionnaires.categoryName, categoryName));
    if (status && status !== 'ALL') conditions.push(eq(candidateTestAssignments.assignmentStatus, status));

    let query = db
      .select({
        id: candidateTestAssignments.id,
        assignmentStatus: candidateTestAssignments.assignmentStatus,
        submissionDeadline: candidateTestAssignments.submissionDeadline,
      })
      .from(candidateTestAssignments)
      .innerJoin(recruitmentQuestionnaires, eq(candidateTestAssignments.questionnaireId, recruitmentQuestionnaires.id))
      .innerJoin(vacancies, eq(candidateTestAssignments.vacancyId, vacancies.id));

    if (conditions.length > 0) query = query.where(and(...conditions)) as any;

    const rows = await query;
    const now = new Date();

    const kpis = {
      assigned: rows.length,
      notStarted: 0,
      inProgress: 0,
      submitted: 0,
      pendingEvaluation: 0,
      evaluated: 0,
      passed: 0,
      failed: 0,
      expired: 0,
      cancelled: 0,
    };

    for (const r of rows) {
      const isPastDeadline =
        r.submissionDeadline &&
        new Date(r.submissionDeadline) < now &&
        ['ASSIGNED', 'NOT_STARTED'].includes(r.assignmentStatus);

      if (isPastDeadline || r.assignmentStatus === 'EXPIRED') kpis.expired += 1;
      else if (r.assignmentStatus === 'CANCELLED') kpis.cancelled += 1;
      else if (r.assignmentStatus === 'ASSIGNED' || r.assignmentStatus === 'NOT_STARTED') kpis.notStarted += 1;
      else if (r.assignmentStatus === 'IN_PROGRESS') kpis.inProgress += 1;
      else if (r.assignmentStatus === 'SUBMITTED') kpis.submitted += 1;
      else if (r.assignmentStatus === 'PENDING_EVALUATION') {
        kpis.submitted += 1;
        kpis.pendingEvaluation += 1;
      } else if (r.assignmentStatus === 'EVALUATED') {
        kpis.submitted += 1;
        kpis.evaluated += 1;
      } else if (r.assignmentStatus === 'PASSED') {
        kpis.submitted += 1;
        kpis.evaluated += 1;
        kpis.passed += 1;
      } else if (r.assignmentStatus === 'FAILED') {
        kpis.submitted += 1;
        kpis.evaluated += 1;
        kpis.failed += 1;
      }
    }

    res.json({ kpis });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to load assessment dashboard' });
  }
});

recruitmentAssessmentRouter.get('/test-submissions', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId, vacancyId, questionnaireId, candidateId, resultStatus, evaluationStatus, search } = req.query as Record<string, string>;

    const conditions: any[] = [];
    if (companyId && companyId !== 'ALL') conditions.push(eq(vacancies.companyId, companyId));
    if (vacancyId && vacancyId !== 'ALL') conditions.push(eq(vacancies.id, vacancyId));
    if (questionnaireId && questionnaireId !== 'ALL') conditions.push(eq(candidateTestAttempts.questionnaireId, questionnaireId));
    if (candidateId && candidateId !== 'ALL') conditions.push(eq(candidateTestAttempts.candidateId, candidateId));
    if (resultStatus && resultStatus !== 'ALL') conditions.push(eq(candidateTestAttempts.resultStatus, resultStatus));
    if (evaluationStatus && evaluationStatus !== 'ALL') conditions.push(eq(candidateTestAttempts.evaluationStatus, evaluationStatus));
    if (search && search.trim()) {
      const term = `%${search.trim()}%`;
      conditions.push(
        or(
          ilike(candidates.fullName, term),
          ilike(candidateApplications.applicationNumber, term),
          ilike(candidateTestAttempts.submissionRef, term),
          ilike(recruitmentQuestionnaires.title, term)
        )
      );
    }

    let query = db
      .select({
        id: candidateTestAttempts.id,
        submissionRef: candidateTestAttempts.submissionRef,
        assignmentId: candidateTestAttempts.assignmentId,
        questionnaireId: candidateTestAttempts.questionnaireId,
        questionnaireTitle: recruitmentQuestionnaires.title,
        categoryName: recruitmentQuestionnaires.categoryName,
        applicationId: candidateTestAttempts.applicationId,
        applicationNumber: candidateApplications.applicationNumber,
        candidateId: candidateTestAttempts.candidateId,
        candidateNumber: candidates.candidateNumber,
        candidateName: candidates.fullName,
        candidateEmail: candidates.email,
        vacancyId: vacancies.id,
        vacancyTitle: vacancies.vacancyTitle,
        positionTitle: jobPositions.positionTitle,
        departmentName: departments.departmentName,
        attemptNumber: candidateTestAttempts.attemptNumber,
        startedAt: candidateTestAttempts.startedAt,
        expiresAt: candidateTestAttempts.expiresAt,
        submittedAt: candidateTestAttempts.submittedAt,
        autoSubmitted: candidateTestAttempts.autoSubmitted,
        durationSeconds: candidateTestAttempts.durationSeconds,
        totalMaxMarks: candidateTestAttempts.totalMaxMarks,
        autoScoredMarks: candidateTestAttempts.autoScoredMarks,
        manualScoredMarks: candidateTestAttempts.manualScoredMarks,
        obtainedMarks: candidateTestAttempts.obtainedMarks,
        percentage: candidateTestAttempts.percentage,
        passingPercentage: candidateTestAttempts.passingPercentage,
        evaluationStatus: candidateTestAttempts.evaluationStatus,
        resultStatus: candidateTestAttempts.resultStatus,
        evaluatorRemarks: candidateTestAttempts.evaluatorRemarks,
        evaluatedAt: candidateTestAttempts.evaluatedAt,
        candidateAssessmentId: candidateTestAttempts.candidateAssessmentId,
      })
      .from(candidateTestAttempts)
      .innerJoin(recruitmentQuestionnaires, eq(candidateTestAttempts.questionnaireId, recruitmentQuestionnaires.id))
      .innerJoin(candidateApplications, eq(candidateTestAttempts.applicationId, candidateApplications.id))
      .innerJoin(candidates, eq(candidateTestAttempts.candidateId, candidates.id))
      .innerJoin(vacancies, eq(candidateApplications.vacancyId, vacancies.id))
      .innerJoin(jobPositions, eq(vacancies.positionId, jobPositions.id))
      .innerJoin(departments, eq(vacancies.departmentId, departments.id));

    if (conditions.length > 0) query = query.where(and(...conditions)) as any;

    const list = await query.orderBy(desc(candidateTestAttempts.submittedAt), desc(candidateTestAttempts.createdAt));

    res.json(
      list.map((row) => ({
        ...row,
        totalMaxMarks: Number(row.totalMaxMarks || 0),
        autoScoredMarks: Number(row.autoScoredMarks || 0),
        manualScoredMarks: Number(row.manualScoredMarks || 0),
        obtainedMarks: Number(row.obtainedMarks || 0),
        percentage: Number(row.percentage || 0),
        passingPercentage: Number(row.passingPercentage || 60),
      }))
    );
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch test submissions' });
  }
});

recruitmentAssessmentRouter.get('/test-submissions/:attemptId', async (req: AuthRequest, res: Response) => {
  try {
    const { attemptId } = req.params;
    const [attempt] = await db
      .select({
        id: candidateTestAttempts.id,
        submissionRef: candidateTestAttempts.submissionRef,
        assignmentId: candidateTestAttempts.assignmentId,
        questionnaireId: candidateTestAttempts.questionnaireId,
        questionnaireTitle: recruitmentQuestionnaires.title,
        categoryName: recruitmentQuestionnaires.categoryName,
        applicationId: candidateTestAttempts.applicationId,
        applicationNumber: candidateApplications.applicationNumber,
        candidateId: candidateTestAttempts.candidateId,
        candidateNumber: candidates.candidateNumber,
        candidateName: candidates.fullName,
        candidateEmail: candidates.email,
        vacancyId: vacancies.id,
        vacancyTitle: vacancies.vacancyTitle,
        positionTitle: jobPositions.positionTitle,
        departmentName: departments.departmentName,
        companyId: vacancies.companyId,
        companyName: companies.companyName,
        attemptNumber: candidateTestAttempts.attemptNumber,
        questionnaireSnapshotJson: candidateTestAttempts.questionnaireSnapshotJson,
        startedAt: candidateTestAttempts.startedAt,
        expiresAt: candidateTestAttempts.expiresAt,
        submittedAt: candidateTestAttempts.submittedAt,
        autoSubmitted: candidateTestAttempts.autoSubmitted,
        durationSeconds: candidateTestAttempts.durationSeconds,
        totalMaxMarks: candidateTestAttempts.totalMaxMarks,
        autoScoredMarks: candidateTestAttempts.autoScoredMarks,
        manualScoredMarks: candidateTestAttempts.manualScoredMarks,
        obtainedMarks: candidateTestAttempts.obtainedMarks,
        percentage: candidateTestAttempts.percentage,
        passingPercentage: candidateTestAttempts.passingPercentage,
        evaluationStatus: candidateTestAttempts.evaluationStatus,
        resultStatus: candidateTestAttempts.resultStatus,
        evaluatorRemarks: candidateTestAttempts.evaluatorRemarks,
        evaluatedAt: candidateTestAttempts.evaluatedAt,
        candidateAssessmentId: candidateTestAttempts.candidateAssessmentId,
      })
      .from(candidateTestAttempts)
      .innerJoin(recruitmentQuestionnaires, eq(candidateTestAttempts.questionnaireId, recruitmentQuestionnaires.id))
      .innerJoin(candidateApplications, eq(candidateTestAttempts.applicationId, candidateApplications.id))
      .innerJoin(candidates, eq(candidateTestAttempts.candidateId, candidates.id))
      .innerJoin(vacancies, eq(candidateApplications.vacancyId, vacancies.id))
      .innerJoin(jobPositions, eq(vacancies.positionId, jobPositions.id))
      .innerJoin(departments, eq(vacancies.departmentId, departments.id))
      .innerJoin(companies, eq(vacancies.companyId, companies.id))
      .where(eq(candidateTestAttempts.id, attemptId));

    if (!attempt) return res.status(404).json({ error: 'Submission not found' });

    const answers = await db
      .select()
      .from(candidateTestAnswers)
      .where(eq(candidateTestAnswers.attemptId, attemptId))
      .orderBy(asc(candidateTestAnswers.displayOrder));

    res.json({
      ...attempt,
      totalMaxMarks: Number(attempt.totalMaxMarks || 0),
      autoScoredMarks: Number(attempt.autoScoredMarks || 0),
      manualScoredMarks: Number(attempt.manualScoredMarks || 0),
      obtainedMarks: Number(attempt.obtainedMarks || 0),
      percentage: Number(attempt.percentage || 0),
      passingPercentage: Number(attempt.passingPercentage || 60),
      answers: answers.map((a) => ({
        ...a,
        maxMarks: Number(a.maxMarks || 1),
        autoMarksAwarded: a.autoMarksAwarded !== null ? Number(a.autoMarksAwarded) : null,
        manualMarksAwarded: a.manualMarksAwarded !== null ? Number(a.manualMarksAwarded) : null,
        finalMarksAwarded: Number(a.finalMarksAwarded || 0),
      })),
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to load submission sheet' });
  }
});

recruitmentAssessmentRouter.post('/test-submissions/:attemptId/evaluate', async (req: AuthRequest, res: Response) => {
  try {
    const { attemptId } = req.params;
    const { action = 'FINALIZE', answerEvaluations = [], evaluatorRemarks, publishToCandidate } = req.body;

    const result = await db.transaction(async (tx) => {
      const [attempt] = await tx
        .select()
        .from(candidateTestAttempts)
        .where(eq(candidateTestAttempts.id, attemptId));
      if (!attempt) throw new Error('SUBMISSION_NOT_FOUND');

      const [assignment] = await tx
        .select()
        .from(candidateTestAssignments)
        .where(eq(candidateTestAssignments.id, attempt.assignmentId));

      const existingAnswers = await tx
        .select()
        .from(candidateTestAnswers)
        .where(eq(candidateTestAnswers.attemptId, attemptId))
        .orderBy(asc(candidateTestAnswers.displayOrder));

      const evalMap = new Map<string, any>(
        (Array.isArray(answerEvaluations) ? answerEvaluations : []).map((ev: any) => [ev.answerId, ev])
      );

      const now = new Date();
      const summaryInputs = [];

      for (const ans of existingAnswers) {
        const patch = evalMap.get(ans.id);
        const maxM = Math.max(0, Number(ans.maxMarks || 0));

        if (patch && (patch.manualMarksAwarded !== undefined || patch.evaluatorRemarks !== undefined)) {
          const hasExplicitScore =
            patch.manualMarksAwarded !== undefined &&
            patch.manualMarksAwarded !== null &&
            patch.manualMarksAwarded !== '';

          const clampedManual = hasExplicitScore
            ? Math.min(maxM, Math.max(0, Number(patch.manualMarksAwarded)))
            : ans.manualMarksAwarded !== null
              ? Number(ans.manualMarksAwarded)
              : null;

          const newEvalStatus =
            clampedManual !== null
              ? 'MANUALLY_GRADED'
              : ans.requiresManualGrading
                ? 'PENDING'
                : 'AUTO_GRADED';

          const finalAwarded =
            clampedManual !== null
              ? round2(clampedManual)
              : Number(ans.autoMarksAwarded ?? ans.finalMarksAwarded ?? 0);

          await tx
            .update(candidateTestAnswers)
            .set({
              manualMarksAwarded: clampedManual !== null ? clampedManual.toFixed(2) : null,
              finalMarksAwarded: finalAwarded.toFixed(2),
              evaluationStatus: newEvalStatus,
              evaluatorRemarks: patch.evaluatorRemarks !== undefined ? patch.evaluatorRemarks : ans.evaluatorRemarks,
              evaluatedByUserId: req.dbUser?.id || null,
              evaluatedAt: now,
              updatedAt: now,
            })
            .where(eq(candidateTestAnswers.id, ans.id));

          summaryInputs.push({
            maxMarks: maxM,
            requiresManualGrading: ans.requiresManualGrading,
            evaluationStatus: newEvalStatus as any,
            autoMarksAwarded: ans.autoMarksAwarded !== null ? Number(ans.autoMarksAwarded) : null,
            manualMarksAwarded: clampedManual,
            finalMarksAwarded: finalAwarded,
          });
        } else {
          summaryInputs.push({
            maxMarks: maxM,
            requiresManualGrading: ans.requiresManualGrading,
            evaluationStatus: ans.evaluationStatus as any,
            autoMarksAwarded: ans.autoMarksAwarded !== null ? Number(ans.autoMarksAwarded) : null,
            manualMarksAwarded: ans.manualMarksAwarded !== null ? Number(ans.manualMarksAwarded) : null,
            finalMarksAwarded: Number(ans.finalMarksAwarded || 0),
          });
        }
      }

      const summary = summarizeAttemptScores(summaryInputs, Number(attempt.passingPercentage || 60));
      if (action === 'FINALIZE' && summary.hasPendingManualGrading) {
        throw new Error('PENDING_QUESTIONS_REMAIN');
      }

      const finalEvalStatus = action === 'FINALIZE' ? 'EVALUATED' : summary.evaluationStatus;
      const finalResultStatus = action === 'FINALIZE' ? summary.resultStatus : summary.resultStatus;

      const [updatedAttempt] = await tx
        .update(candidateTestAttempts)
        .set({
          totalMaxMarks: summary.totalMaxMarks.toFixed(2),
          autoScoredMarks: summary.autoScoredMarks.toFixed(2),
          manualScoredMarks: summary.manualScoredMarks.toFixed(2),
          obtainedMarks: summary.obtainedMarks.toFixed(2),
          percentage: summary.percentage.toFixed(2),
          evaluationStatus: finalEvalStatus,
          resultStatus: finalResultStatus,
          evaluatorUserId: req.dbUser?.id || null,
          evaluatorRemarks: evaluatorRemarks !== undefined ? evaluatorRemarks : attempt.evaluatorRemarks,
          evaluatedAt: action === 'FINALIZE' ? now : attempt.evaluatedAt,
          updatedAt: now,
        })
        .where(eq(candidateTestAttempts.id, attemptId))
        .returning();

      if (assignment) {
        await tx
          .update(candidateTestAssignments)
          .set({
            assignmentStatus: finalResultStatus === 'PENDING_EVALUATION' ? 'PENDING_EVALUATION' : finalResultStatus,
            ...(publishToCandidate !== undefined ? { resultsPublishedToCandidate: Boolean(publishToCandidate) } : {}),
            updatedAt: now,
          })
          .where(eq(candidateTestAssignments.id, assignment.id));
      }

      if (action === 'FINALIZE' && (finalResultStatus === 'PASSED' || finalResultStatus === 'FAILED')) {
        const [q] = await tx
          .select({ title: recruitmentQuestionnaires.title, categoryName: recruitmentQuestionnaires.categoryName })
          .from(recruitmentQuestionnaires)
          .where(eq(recruitmentQuestionnaires.id, attempt.questionnaireId));

        await syncFinalizedAttemptToCandidateAssessments(tx, {
          attempt: updatedAttempt,
          questionnaireTitle: q?.title || 'Online Assessment',
          categoryName: q?.categoryName || 'Technical Test',
          evaluatorUserId: req.dbUser?.id || null,
          remarks: evaluatorRemarks || updatedAttempt.evaluatorRemarks || `Evaluated online assessment (${updatedAttempt.submissionRef})`,
        });
      }

      return { updatedAttempt, assignment };
    });

    await logAudit({
      userId: req.dbUser?.id,
      action: action === 'FINALIZE' ? 'EVALUATE_FINALIZE' : 'EVALUATE_DRAFT',
      module: 'Recruitment',
      tableName: 'candidate_test_attempts',
      recordId: attemptId,
      newState: {
        obtainedMarks: result.updatedAttempt.obtainedMarks,
        percentage: result.updatedAttempt.percentage,
        resultStatus: result.updatedAttempt.resultStatus,
      },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    if (action === 'FINALIZE' && result.assignment) {
      const [cand] = await db.select().from(candidates).where(eq(candidates.id, result.updatedAttempt.candidateId));
      const [q] = await db.select().from(recruitmentQuestionnaires).where(eq(recruitmentQuestionnaires.id, result.updatedAttempt.questionnaireId));
      if (publishToCandidate && cand?.email) {
        await emitRecruitmentNotification({
          eventType: 'CANDIDATE_EVALUATION_COMPLETED',
          companyId: result.assignment.companyId,
          recipientEmail: cand.email,
          recipientName: cand.fullName,
          subject: `Assessment Evaluation Completed: ${q?.title || 'Online Assessment'}`,
          body: `Dear ${cand.fullName}, evaluation for your assessment "${q?.title || 'Online Assessment'}" is now complete.`,
          actionUrl: buildAssessmentPortalUrl(req, result.assignment.accessToken),
          sourceTransactionRef: result.updatedAttempt.submissionRef,
          idempotencyKey: `REC_EVAL_DONE_${result.updatedAttempt.id}`,
        });
      }
    }

    res.json(result.updatedAttempt);
  } catch (error: any) {
    if (error?.message === 'SUBMISSION_NOT_FOUND') {
      return res.status(404).json({ error: 'Submission not found' });
    }
    if (error?.message === 'PENDING_QUESTIONS_REMAIN') {
      return res.status(400).json({ error: 'Please assign marks to all subjective/manual questions before finalizing evaluation.' });
    }
    res.status(500).json({ error: error.message || 'Failed to save evaluation' });
  }
});

// ============================================================================
// 6. COMPARISON WEIGHT CONFIGURATION
// ============================================================================
recruitmentAssessmentRouter.get('/comparison-config/:vacancyId', async (req: AuthRequest, res: Response) => {
  try {
    const { vacancyId } = req.params;
    const [cfg] = await db
      .select()
      .from(recruitmentComparisonConfigs)
      .where(eq(recruitmentComparisonConfigs.vacancyId, vacancyId));

    if (!cfg) {
      return res.json({
        vacancyId,
        technicalWeight: 30,
        aptitudeWeight: 15,
        codingPracticalWeight: 15,
        caseStudyWeight: 15,
        interviewWeight: 25,
        otherAssessmentWeight: 0,
      });
    }

    res.json({
      vacancyId: cfg.vacancyId,
      technicalWeight: Number(cfg.technicalWeight),
      aptitudeWeight: Number(cfg.aptitudeWeight),
      codingPracticalWeight: Number(cfg.codingPracticalWeight),
      caseStudyWeight: Number(cfg.caseStudyWeight),
      interviewWeight: Number(cfg.interviewWeight),
      otherAssessmentWeight: Number(cfg.otherAssessmentWeight),
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch comparison weights' });
  }
});

recruitmentAssessmentRouter.put('/comparison-config/:vacancyId', async (req: AuthRequest, res: Response) => {
  try {
    const { vacancyId } = req.params;
    const b = req.body;
    const values = {
      vacancyId,
      technicalWeight: String(Number(b.technicalWeight ?? 30)),
      aptitudeWeight: String(Number(b.aptitudeWeight ?? 15)),
      codingPracticalWeight: String(Number(b.codingPracticalWeight ?? 15)),
      caseStudyWeight: String(Number(b.caseStudyWeight ?? 15)),
      interviewWeight: String(Number(b.interviewWeight ?? 25)),
      otherAssessmentWeight: String(Number(b.otherAssessmentWeight ?? 0)),
      updatedByUserId: req.dbUser?.id || null,
      updatedAt: new Date(),
    };

    const [existing] = await db
      .select({ id: recruitmentComparisonConfigs.id })
      .from(recruitmentComparisonConfigs)
      .where(eq(recruitmentComparisonConfigs.vacancyId, vacancyId));

    const [saved] = existing
      ? await db
          .update(recruitmentComparisonConfigs)
          .set(values)
          .where(eq(recruitmentComparisonConfigs.vacancyId, vacancyId))
          .returning()
      : await db.insert(recruitmentComparisonConfigs).values(values).returning();

    res.json({
      vacancyId: saved.vacancyId,
      technicalWeight: Number(saved.technicalWeight),
      aptitudeWeight: Number(saved.aptitudeWeight),
      codingPracticalWeight: Number(saved.codingPracticalWeight),
      caseStudyWeight: Number(saved.caseStudyWeight),
      interviewWeight: Number(saved.interviewWeight),
      otherAssessmentWeight: Number(saved.otherAssessmentWeight),
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to save comparison weights' });
  }
});

// ============================================================================
// 7. ASSESSMENT REPORTS (ALL 12 STANDARD & PRINTABLE REPORTS)
// ============================================================================
recruitmentAssessmentRouter.get('/assessment-reports/:reportType', async (req: AuthRequest, res: Response) => {
  try {
    const { reportType } = req.params;
    const { companyId, departmentId, positionId, vacancyId, candidateId, categoryName, status, attemptId } =
      req.query as Record<string, string>;

    if (reportType === 'POSITION_QUESTIONNAIRE_REGISTER') {
      const conds: any[] = [];
      if (companyId && companyId !== 'ALL') conds.push(eq(recruitmentQuestionnaires.companyId, companyId));
      if (positionId && positionId !== 'ALL') conds.push(eq(recruitmentQuestionnaires.positionId, positionId));
      if (categoryName && categoryName !== 'ALL') conds.push(eq(recruitmentQuestionnaires.categoryName, categoryName));
      if (status && status !== 'ALL') conds.push(eq(recruitmentQuestionnaires.status, status));

      let q = db
        .select({
          questionnaireCode: recruitmentQuestionnaires.questionnaireCode,
          title: recruitmentQuestionnaires.title,
          categoryName: recruitmentQuestionnaires.categoryName,
          companyName: companies.companyName,
          departmentName: departments.departmentName,
          positionTitle: jobPositions.positionTitle,
          vacancyTitle: vacancies.vacancyTitle,
          totalQuestions: recruitmentQuestionnaires.totalQuestions,
          totalMarks: recruitmentQuestionnaires.totalMarks,
          passingPercentage: recruitmentQuestionnaires.passingPercentage,
          estimatedDurationMinutes: recruitmentQuestionnaires.estimatedDurationMinutes,
          maxAttempts: recruitmentQuestionnaires.maxAttempts,
          status: recruitmentQuestionnaires.status,
        })
        .from(recruitmentQuestionnaires)
        .innerJoin(companies, eq(recruitmentQuestionnaires.companyId, companies.id))
        .leftJoin(departments, eq(recruitmentQuestionnaires.departmentId, departments.id))
        .leftJoin(jobPositions, eq(recruitmentQuestionnaires.positionId, jobPositions.id))
        .leftJoin(vacancies, eq(recruitmentQuestionnaires.vacancyId, vacancies.id));
      if (conds.length > 0) q = q.where(and(...conds)) as any;
      return res.json({ reportType, rows: await q.orderBy(asc(jobPositions.positionTitle), asc(recruitmentQuestionnaires.title)) });
    }

    if (reportType === 'QUESTION_BANK_REPORT') {
      const conds: any[] = [];
      if (categoryName && categoryName !== 'ALL') conds.push(eq(recruitmentQuestionBank.categoryName, categoryName));
      if (departmentId && departmentId !== 'ALL') conds.push(eq(recruitmentQuestionBank.departmentId, departmentId));
      let q = db
        .select({
          categoryName: recruitmentQuestionBank.categoryName,
          departmentName: departments.departmentName,
          jobFunction: recruitmentQuestionBank.jobFunction,
          questionType: recruitmentQuestionBank.questionType,
          difficultyLevel: recruitmentQuestionBank.difficultyLevel,
          questionText: recruitmentQuestionBank.questionText,
          defaultMarks: recruitmentQuestionBank.defaultMarks,
          isActive: recruitmentQuestionBank.isActive,
        })
        .from(recruitmentQuestionBank)
        .leftJoin(departments, eq(recruitmentQuestionBank.departmentId, departments.id));
      if (conds.length > 0) q = q.where(and(...conds)) as any;
      return res.json({ reportType, rows: await q.orderBy(asc(recruitmentQuestionBank.categoryName)) });
    }

    if (
      reportType === 'ASSIGNMENT_REGISTER' ||
      reportType === 'PENDING_ASSESSMENT_REPORT'
    ) {
      const conds: any[] = [];
      if (companyId && companyId !== 'ALL') conds.push(eq(candidateTestAssignments.companyId, companyId));
      if (vacancyId && vacancyId !== 'ALL') conds.push(eq(candidateTestAssignments.vacancyId, vacancyId));
      if (candidateId && candidateId !== 'ALL') conds.push(eq(candidateTestAssignments.candidateId, candidateId));
      if (reportType === 'PENDING_ASSESSMENT_REPORT') {
        conds.push(inArray(candidateTestAssignments.assignmentStatus, ['ASSIGNED', 'NOT_STARTED', 'IN_PROGRESS']));
      } else if (status && status !== 'ALL') {
        conds.push(eq(candidateTestAssignments.assignmentStatus, status));
      }

      let q = db
        .select({
          assignmentNumber: candidateTestAssignments.assignmentNumber,
          candidateNumber: candidates.candidateNumber,
          candidateName: candidates.fullName,
          candidateEmail: candidates.email,
          applicationNumber: candidateApplications.applicationNumber,
          vacancyTitle: vacancies.vacancyTitle,
          positionTitle: jobPositions.positionTitle,
          departmentName: departments.departmentName,
          questionnaireTitle: recruitmentQuestionnaires.title,
          categoryName: recruitmentQuestionnaires.categoryName,
          assignedDate: candidateTestAssignments.assignedDate,
          submissionDeadline: candidateTestAssignments.submissionDeadline,
          attemptsUsed: candidateTestAssignments.attemptsUsed,
          maxAttempts: candidateTestAssignments.maxAttempts,
          assignmentStatus: candidateTestAssignments.assignmentStatus,
        })
        .from(candidateTestAssignments)
        .innerJoin(candidates, eq(candidateTestAssignments.candidateId, candidates.id))
        .innerJoin(candidateApplications, eq(candidateTestAssignments.applicationId, candidateApplications.id))
        .innerJoin(vacancies, eq(candidateTestAssignments.vacancyId, vacancies.id))
        .innerJoin(jobPositions, eq(vacancies.positionId, jobPositions.id))
        .innerJoin(departments, eq(vacancies.departmentId, departments.id))
        .innerJoin(recruitmentQuestionnaires, eq(candidateTestAssignments.questionnaireId, recruitmentQuestionnaires.id));
      if (conds.length > 0) q = q.where(and(...conds)) as any;
      return res.json({ reportType, rows: await q.orderBy(desc(candidateTestAssignments.assignedDate)) });
    }

    if (reportType === 'CANDIDATE_ANSWER_SHEET' || reportType === 'EVALUATION_SHEET') {
      if (!attemptId) return res.status(400).json({ error: 'attemptId is required for answer/evaluation sheet' });
      const [attempt] = await db
        .select({
          id: candidateTestAttempts.id,
          submissionRef: candidateTestAttempts.submissionRef,
          questionnaireTitle: recruitmentQuestionnaires.title,
          categoryName: recruitmentQuestionnaires.categoryName,
          applicationNumber: candidateApplications.applicationNumber,
          candidateNumber: candidates.candidateNumber,
          candidateName: candidates.fullName,
          candidateEmail: candidates.email,
          vacancyTitle: vacancies.vacancyTitle,
          positionTitle: jobPositions.positionTitle,
          departmentName: departments.departmentName,
          companyName: companies.companyName,
          startedAt: candidateTestAttempts.startedAt,
          submittedAt: candidateTestAttempts.submittedAt,
          durationSeconds: candidateTestAttempts.durationSeconds,
          totalMaxMarks: candidateTestAttempts.totalMaxMarks,
          autoScoredMarks: candidateTestAttempts.autoScoredMarks,
          manualScoredMarks: candidateTestAttempts.manualScoredMarks,
          obtainedMarks: candidateTestAttempts.obtainedMarks,
          percentage: candidateTestAttempts.percentage,
          passingPercentage: candidateTestAttempts.passingPercentage,
          evaluationStatus: candidateTestAttempts.evaluationStatus,
          resultStatus: candidateTestAttempts.resultStatus,
          evaluatorRemarks: candidateTestAttempts.evaluatorRemarks,
          evaluatedAt: candidateTestAttempts.evaluatedAt,
        })
        .from(candidateTestAttempts)
        .innerJoin(recruitmentQuestionnaires, eq(candidateTestAttempts.questionnaireId, recruitmentQuestionnaires.id))
        .innerJoin(candidateApplications, eq(candidateTestAttempts.applicationId, candidateApplications.id))
        .innerJoin(candidates, eq(candidateTestAttempts.candidateId, candidates.id))
        .innerJoin(vacancies, eq(candidateApplications.vacancyId, vacancies.id))
        .innerJoin(jobPositions, eq(vacancies.positionId, jobPositions.id))
        .innerJoin(departments, eq(vacancies.departmentId, departments.id))
        .innerJoin(companies, eq(vacancies.companyId, companies.id))
        .where(eq(candidateTestAttempts.id, attemptId));

      if (!attempt) return res.status(404).json({ error: 'Attempt not found' });
      const answers = await db
        .select()
        .from(candidateTestAnswers)
        .where(eq(candidateTestAnswers.attemptId, attemptId))
        .orderBy(asc(candidateTestAnswers.displayOrder));

      return res.json({ reportType, attempt, answers });
    }

    if (
      reportType === 'SUBMISSION_REGISTER' ||
      reportType === 'POSITION_RESULTS' ||
      reportType === 'PASSED_FAILED_CANDIDATES' ||
      reportType === 'PENDING_EVALUATION_REPORT'
    ) {
      const conds: any[] = [];
      if (companyId && companyId !== 'ALL') conds.push(eq(vacancies.companyId, companyId));
      if (vacancyId && vacancyId !== 'ALL') conds.push(eq(vacancies.id, vacancyId));
      if (positionId && positionId !== 'ALL') conds.push(eq(vacancies.positionId, positionId));
      if (candidateId && candidateId !== 'ALL') conds.push(eq(candidateTestAttempts.candidateId, candidateId));
      if (categoryName && categoryName !== 'ALL') conds.push(eq(recruitmentQuestionnaires.categoryName, categoryName));

      if (reportType === 'PASSED_FAILED_CANDIDATES') {
        conds.push(inArray(candidateTestAttempts.resultStatus, ['PASSED', 'FAILED']));
      } else if (reportType === 'PENDING_EVALUATION_REPORT') {
        conds.push(eq(candidateTestAttempts.resultStatus, 'PENDING_EVALUATION'));
      } else if (status && status !== 'ALL') {
        conds.push(eq(candidateTestAttempts.resultStatus, status));
      }

      let q = db
        .select({
          attemptId: candidateTestAttempts.id,
          submissionRef: candidateTestAttempts.submissionRef,
          candidateNumber: candidates.candidateNumber,
          candidateName: candidates.fullName,
          applicationNumber: candidateApplications.applicationNumber,
          positionTitle: jobPositions.positionTitle,
          vacancyTitle: vacancies.vacancyTitle,
          departmentName: departments.departmentName,
          questionnaireTitle: recruitmentQuestionnaires.title,
          categoryName: recruitmentQuestionnaires.categoryName,
          submittedAt: candidateTestAttempts.submittedAt,
          totalMaxMarks: candidateTestAttempts.totalMaxMarks,
          obtainedMarks: candidateTestAttempts.obtainedMarks,
          percentage: candidateTestAttempts.percentage,
          passingPercentage: candidateTestAttempts.passingPercentage,
          evaluationStatus: candidateTestAttempts.evaluationStatus,
          resultStatus: candidateTestAttempts.resultStatus,
        })
        .from(candidateTestAttempts)
        .innerJoin(recruitmentQuestionnaires, eq(candidateTestAttempts.questionnaireId, recruitmentQuestionnaires.id))
        .innerJoin(candidateApplications, eq(candidateTestAttempts.applicationId, candidateApplications.id))
        .innerJoin(candidates, eq(candidateTestAttempts.candidateId, candidates.id))
        .innerJoin(vacancies, eq(candidateApplications.vacancyId, vacancies.id))
        .innerJoin(jobPositions, eq(vacancies.positionId, jobPositions.id))
        .innerJoin(departments, eq(vacancies.departmentId, departments.id));

      if (conds.length > 0) q = q.where(and(...conds)) as any;
      return res.json({ reportType, rows: await q.orderBy(desc(candidateTestAttempts.submittedAt)) });
    }

    if (reportType === 'CANDIDATE_COMPARISON') {
      if (!vacancyId) return res.json({ reportType, rows: [] });
      const apps = await db
        .select({
          applicationId: candidateApplications.id,
          applicationNumber: candidateApplications.applicationNumber,
          candidateNumber: candidates.candidateNumber,
          candidateName: candidates.fullName,
          currentStage: candidateApplications.currentStage,
        })
        .from(candidateApplications)
        .innerJoin(candidates, eq(candidateApplications.candidateId, candidates.id))
        .where(eq(candidateApplications.vacancyId, vacancyId));

      const [cfg] = await db
        .select()
        .from(recruitmentComparisonConfigs)
        .where(eq(recruitmentComparisonConfigs.vacancyId, vacancyId));

      const rows = await Promise.all(
        apps.map(async (app) => {
          const assRows = await db
            .select()
            .from(candidateAssessments)
            .where(eq(candidateAssessments.applicationId, app.applicationId));
          const pendingAttempts = await db
            .select()
            .from(candidateTestAttempts)
            .where(
              and(
                eq(candidateTestAttempts.applicationId, app.applicationId),
                eq(candidateTestAttempts.resultStatus, 'PENDING_EVALUATION')
              )
            );
          const evals = await db
            .select({ averageScore: interviewEvaluations.averageScore })
            .from(interviewEvaluations)
            .innerJoin(candidateInterviews, eq(interviewEvaluations.interviewId, candidateInterviews.id))
            .where(eq(candidateInterviews.applicationId, app.applicationId));

          const avgInt =
            evals.length > 0
              ? round2(evals.reduce((s, e) => s + Number(e.averageScore || 0), 0) / evals.length)
              : null;

          const combinedAss = [
            ...assRows.map((a) => ({
              assessmentType: a.assessmentType,
              percentage: a.percentage,
              result: a.result,
            })),
            ...pendingAttempts.map((p) => ({
              assessmentType: 'Technical Test',
              percentage: p.percentage,
              result: 'PENDING_EVALUATION',
            })),
          ];

          const weighted = computeWeightedCandidateComparison({
            assessments: combinedAss,
            interviewAvgOutOf5: avgInt,
            config: cfg
              ? {
                  technicalWeight: Number(cfg.technicalWeight),
                  aptitudeWeight: Number(cfg.aptitudeWeight),
                  codingPracticalWeight: Number(cfg.codingPracticalWeight),
                  caseStudyWeight: Number(cfg.caseStudyWeight),
                  interviewWeight: Number(cfg.interviewWeight),
                  otherAssessmentWeight: Number(cfg.otherAssessmentWeight),
                }
              : undefined,
          });

          return {
            ...app,
            ...weighted,
            interviewAvgOutOf5: avgInt,
          };
        })
      );

      return res.json({ reportType, rows });
    }

    if (reportType === 'CANDIDATE_ASSESSMENT_HISTORY') {
      const conds: any[] = [];
      if (candidateId && candidateId !== 'ALL') conds.push(eq(candidateAssessments.candidateId, candidateId));
      let q = db
        .select({
          id: candidateAssessments.id,
          candidateNumber: candidates.candidateNumber,
          candidateName: candidates.fullName,
          applicationNumber: candidateApplications.applicationNumber,
          vacancyTitle: vacancies.vacancyTitle,
          assessmentName: candidateAssessments.assessmentName,
          assessmentType: candidateAssessments.assessmentType,
          sourceType: candidateAssessments.sourceType,
          conductedDate: candidateAssessments.conductedDate,
          obtainedMarks: candidateAssessments.obtainedMarks,
          maxMarks: candidateAssessments.maxMarks,
          percentage: candidateAssessments.percentage,
          result: candidateAssessments.result,
          remarks: candidateAssessments.remarks,
        })
        .from(candidateAssessments)
        .innerJoin(candidates, eq(candidateAssessments.candidateId, candidates.id))
        .innerJoin(candidateApplications, eq(candidateAssessments.applicationId, candidateApplications.id))
        .innerJoin(vacancies, eq(candidateApplications.vacancyId, vacancies.id));
      if (conds.length > 0) q = q.where(and(...conds)) as any;
      return res.json({ reportType, rows: await q.orderBy(desc(candidateAssessments.conductedDate)) });
    }

    res.status(400).json({ error: `Unsupported reportType: ${reportType}` });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to generate assessment report' });
  }
});

// ============================================================================
// 8. EXTERNAL SECURE CANDIDATE ASSESSMENT PORTAL (TOKEN-AUTHENTICATED ONLY)
// ============================================================================
async function resolveCandidateAssignmentByToken(rawToken: string) {
  if (!rawToken || rawToken.length < 32) return null;
  const tokenHash = hashAccessToken(rawToken);
  const [row] = await db
    .select({
      assignment: candidateTestAssignments,
      questionnaire: recruitmentQuestionnaires,
      candidate: {
        id: candidates.id,
        candidateNumber: candidates.candidateNumber,
        fullName: candidates.fullName,
        email: candidates.email,
      },
      application: {
        id: candidateApplications.id,
        applicationNumber: candidateApplications.applicationNumber,
        currentStage: candidateApplications.currentStage,
      },
      vacancy: {
        id: vacancies.id,
        vacancyCode: vacancies.vacancyCode,
        vacancyTitle: vacancies.vacancyTitle,
      },
      positionTitle: jobPositions.positionTitle,
      departmentName: departments.departmentName,
      companyName: companies.companyName,
    })
    .from(candidateTestAssignments)
    .innerJoin(recruitmentQuestionnaires, eq(candidateTestAssignments.questionnaireId, recruitmentQuestionnaires.id))
    .innerJoin(candidates, eq(candidateTestAssignments.candidateId, candidates.id))
    .innerJoin(candidateApplications, eq(candidateTestAssignments.applicationId, candidateApplications.id))
    .innerJoin(vacancies, eq(candidateTestAssignments.vacancyId, vacancies.id))
    .innerJoin(jobPositions, eq(vacancies.positionId, jobPositions.id))
    .innerJoin(departments, eq(vacancies.departmentId, departments.id))
    .innerJoin(companies, eq(candidateTestAssignments.companyId, companies.id))
    .where(eq(candidateTestAssignments.accessTokenHash, tokenHash))
    .limit(1);

  return row || null;
}

candidatePortalRouter.get('/:token', async (req, res) => {
  try {
    const resolved = await resolveCandidateAssignmentByToken(req.params.token);
    if (!resolved) {
      return res.status(404).json({ error: 'Invalid or unrecognized assessment link.' });
    }

    const { assignment, questionnaire, candidate, application, vacancy, positionTitle, departmentName, companyName } = resolved;

    // Fetch attempts for this assignment
    let attempts = await db
      .select()
      .from(candidateTestAttempts)
      .where(eq(candidateTestAttempts.assignmentId, assignment.id))
      .orderBy(desc(candidateTestAttempts.attemptNumber));

    // Enforce backend timer expiry if an active attempt exceeded expiresAt
    const activeAttempt = attempts.find((a) => a.resultStatus === 'IN_PROGRESS' && !a.submittedAt);
    if (activeAttempt && activeAttempt.expiresAt && new Date(activeAttempt.expiresAt) <= new Date()) {
      await db.transaction(async (tx) => {
        await finalizeOrAutoExpireAttemptTx(tx, activeAttempt, assignment, true);
      });
      attempts = await db
        .select()
        .from(candidateTestAttempts)
        .where(eq(candidateTestAttempts.assignmentId, assignment.id))
        .orderBy(desc(candidateTestAttempts.attemptNumber));
    }

    const refreshedActive = attempts.find((a) => a.resultStatus === 'IN_PROGRESS' && !a.submittedAt);

    const accessCheck = validateAssignmentPortalAccess({
      linkRevoked: assignment.linkRevoked,
      assignmentStatus: assignment.assignmentStatus,
      availableFrom: assignment.availableFrom || questionnaire.availableFrom,
      submissionDeadline: assignment.submissionDeadline || questionnaire.submissionDeadline,
      maxAttempts: assignment.maxAttempts,
      attemptsUsed: assignment.attemptsUsed,
      hasInProgressAttempt: Boolean(refreshedActive),
    });

    if (!accessCheck.allowedToView) {
      return res.status(403).json({
        error: accessCheck.reason || 'Assessment access denied',
        code: accessCheck.code,
      });
    }

    // Fetch sanitized active attempt answers if in progress
    let activeAnswers: any[] = [];
    if (refreshedActive) {
      const rawAns = await db
        .select()
        .from(candidateTestAnswers)
        .where(eq(candidateTestAnswers.attemptId, refreshedActive.id))
        .orderBy(asc(candidateTestAnswers.displayOrder));
      activeAnswers = rawAns.map((a) =>
        sanitizeQuestionForCandidate(
          {
            ...a,
            maxMarks: Number(a.maxMarks || 1),
          },
          { includeEvaluationOutcome: false }
        )
      );
    }

    // Fetch other active assignments for this candidate (Candidate Dashboard view)
    const otherAssignments = await db
      .select({
        assignmentNumber: candidateTestAssignments.assignmentNumber,
        questionnaireTitle: recruitmentQuestionnaires.title,
        categoryName: recruitmentQuestionnaires.categoryName,
        vacancyTitle: vacancies.vacancyTitle,
        positionTitle: jobPositions.positionTitle,
        submissionDeadline: candidateTestAssignments.submissionDeadline,
        assignmentStatus: candidateTestAssignments.assignmentStatus,
        accessToken: candidateTestAssignments.accessToken,
        linkRevoked: candidateTestAssignments.linkRevoked,
        resultsPublishedToCandidate: candidateTestAssignments.resultsPublishedToCandidate,
      })
      .from(candidateTestAssignments)
      .innerJoin(recruitmentQuestionnaires, eq(candidateTestAssignments.questionnaireId, recruitmentQuestionnaires.id))
      .innerJoin(vacancies, eq(candidateTestAssignments.vacancyId, vacancies.id))
      .innerJoin(jobPositions, eq(vacancies.positionId, jobPositions.id))
      .where(
        and(
          eq(candidateTestAssignments.candidateId, candidate.id),
          sql`${candidateTestAssignments.assignmentStatus} <> 'CANCELLED'`
        )
      )
      .orderBy(desc(candidateTestAssignments.assignedDate));

    const canSeeResult = Boolean(assignment.resultsPublishedToCandidate || questionnaire.showResultsToCandidate);

    res.json({
      access: accessCheck,
      candidate,
      application,
      vacancy: { ...vacancy, positionTitle, departmentName, companyName },
      assignment: {
        id: assignment.id,
        assignmentNumber: assignment.assignmentNumber,
        assignedDate: assignment.assignedDate,
        availableFrom: assignment.availableFrom || questionnaire.availableFrom,
        submissionDeadline: assignment.submissionDeadline || questionnaire.submissionDeadline,
        maxAttempts: assignment.maxAttempts,
        attemptsUsed: assignment.attemptsUsed,
        assignmentStatus: assignment.assignmentStatus,
        resultsPublishedToCandidate: assignment.resultsPublishedToCandidate,
      },
      questionnaire: {
        id: questionnaire.id,
        questionnaireCode: questionnaire.questionnaireCode,
        title: questionnaire.title,
        categoryName: questionnaire.categoryName,
        instructions: questionnaire.instructions,
        totalQuestions: questionnaire.totalQuestions,
        totalMarks: Number(questionnaire.totalMarks || 0),
        passingPercentage: Number(questionnaire.passingPercentage || 60),
        estimatedDurationMinutes: questionnaire.estimatedDurationMinutes,
        actualTimeLimitMinutes: questionnaire.actualTimeLimitMinutes,
        enforceTimeLimit: questionnaire.enforceTimeLimit,
        allowSaveResume: questionnaire.allowSaveResume,
        allowReviewBeforeSubmit: questionnaire.allowReviewBeforeSubmit,
        showResultsToCandidate: questionnaire.showResultsToCandidate,
      },
      activeAttempt: refreshedActive
        ? {
            id: refreshedActive.id,
            submissionRef: refreshedActive.submissionRef,
            attemptNumber: refreshedActive.attemptNumber,
            startedAt: refreshedActive.startedAt,
            expiresAt: refreshedActive.expiresAt,
            totalMaxMarks: Number(refreshedActive.totalMaxMarks || 0),
            answers: activeAnswers,
          }
        : null,
      completedAttempts: attempts
        .filter((a) => a.submittedAt)
        .map((a) => ({
          id: a.id,
          submissionRef: a.submissionRef,
          attemptNumber: a.attemptNumber,
          submittedAt: a.submittedAt,
          autoSubmitted: a.autoSubmitted,
          evaluationStatus: a.evaluationStatus,
          ...(canSeeResult && a.resultStatus !== 'PENDING_EVALUATION'
            ? {
                obtainedMarks: Number(a.obtainedMarks || 0),
                totalMaxMarks: Number(a.totalMaxMarks || 0),
                percentage: Number(a.percentage || 0),
                resultStatus: a.resultStatus,
              }
            : {
                resultStatus: a.resultStatus === 'PENDING_EVALUATION' ? 'PENDING_EVALUATION' : 'SUBMITTED',
              }),
        })),
      candidateDashboard: otherAssignments
        .filter((o) => !o.linkRevoked)
        .map((o) => ({
          assignmentNumber: o.assignmentNumber,
          questionnaireTitle: o.questionnaireTitle,
          categoryName: o.categoryName,
          vacancyTitle: o.vacancyTitle,
          positionTitle: o.positionTitle,
          submissionDeadline: o.submissionDeadline,
          assignmentStatus: o.assignmentStatus,
          isCurrent: o.accessToken === req.params.token,
          portalPath: `/?assessmentToken=${encodeURIComponent(o.accessToken)}`,
        })),
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to load candidate assessment portal' });
  }
});

candidatePortalRouter.post('/:token/start', async (req, res) => {
  try {
    const resolved = await resolveCandidateAssignmentByToken(req.params.token);
    if (!resolved) return res.status(404).json({ error: 'Invalid assessment link.' });
    const { assignment, questionnaire } = resolved;

    const result = await db.transaction(async (tx) => {
      const existingAttempts = await tx
        .select()
        .from(candidateTestAttempts)
        .where(eq(candidateTestAttempts.assignmentId, assignment.id))
        .orderBy(desc(candidateTestAttempts.attemptNumber));

      const active = existingAttempts.find((a) => a.resultStatus === 'IN_PROGRESS' && !a.submittedAt);
      if (active) {
        if (active.expiresAt && new Date(active.expiresAt) <= new Date()) {
          await finalizeOrAutoExpireAttemptTx(tx, active, assignment, true);
        } else {
          const ans = await tx
            .select()
            .from(candidateTestAnswers)
            .where(eq(candidateTestAnswers.attemptId, active.id))
            .orderBy(asc(candidateTestAnswers.displayOrder));
          return {
            attempt: active,
            answers: ans.map((a) =>
              sanitizeQuestionForCandidate({ ...a, maxMarks: Number(a.maxMarks || 1) }, { includeEvaluationOutcome: false })
            ),
          };
        }
      }

      const accessCheck = validateAssignmentPortalAccess({
        linkRevoked: assignment.linkRevoked,
        assignmentStatus: assignment.assignmentStatus,
        availableFrom: assignment.availableFrom || questionnaire.availableFrom,
        submissionDeadline: assignment.submissionDeadline || questionnaire.submissionDeadline,
        maxAttempts: assignment.maxAttempts,
        attemptsUsed: assignment.attemptsUsed,
        hasInProgressAttempt: false,
      });

      if (!accessCheck.allowedToStart) {
        throw new Error(accessCheck.reason || 'Cannot start assessment');
      }

      let questions = await tx
        .select()
        .from(recruitmentQuestionnaireQuestions)
        .where(eq(recruitmentQuestionnaireQuestions.questionnaireId, questionnaire.id))
        .orderBy(asc(recruitmentQuestionnaireQuestions.displayOrder));

      if (questions.length === 0) {
        throw new Error('This questionnaire currently has no questions configured.');
      }

      if (questionnaire.randomizeQuestions) {
        questions = [...questions].sort(() => Math.random() - 0.5);
      }

      const nextAttemptNumber = (existingAttempts[0]?.attemptNumber || 0) + 1;
      const now = new Date();
      let expiresAt: Date | null = null;
      if (questionnaire.enforceTimeLimit && questionnaire.actualTimeLimitMinutes && questionnaire.actualTimeLimitMinutes > 0) {
        expiresAt = new Date(now.getTime() + questionnaire.actualTimeLimitMinutes * 60 * 1000);
      }
      const effectiveDeadline = assignment.submissionDeadline || questionnaire.submissionDeadline;
      if (effectiveDeadline) {
        const dDate = new Date(effectiveDeadline);
        if (!expiresAt || dDate < expiresAt) {
          expiresAt = dDate;
        }
      }

      const totalMaxMarks = round2(questions.reduce((s, q) => s + Number(q.marks || 0), 0));
      const submissionRef = `SUB-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

      const sanitizedSnapshotQuestions = questions.map((q, idx) =>
        sanitizeQuestionForCandidate({
          id: q.id,
          displayOrder: idx + 1,
          questionType: q.questionType,
          questionText: q.questionText,
          instructions: q.instructions,
          answerOptionsJson: q.answerOptionsJson,
          isMandatory: q.isMandatory,
          marks: Number(q.marks || 1),
          attachmentUrl: q.attachmentUrl,
          attachmentName: q.attachmentName,
        })
      );

      const [attempt] = await tx
        .insert(candidateTestAttempts)
        .values({
          submissionRef,
          assignmentId: assignment.id,
          questionnaireId: questionnaire.id,
          applicationId: assignment.applicationId,
          candidateId: assignment.candidateId,
          attemptNumber: nextAttemptNumber,
          questionnaireSnapshotJson: {
            title: questionnaire.title,
            categoryName: questionnaire.categoryName,
            instructions: questionnaire.instructions,
            passingPercentage: Number(questionnaire.passingPercentage || 60),
            estimatedDurationMinutes: questionnaire.estimatedDurationMinutes,
            actualTimeLimitMinutes: questionnaire.actualTimeLimitMinutes,
            enforceTimeLimit: questionnaire.enforceTimeLimit,
            questions: sanitizedSnapshotQuestions,
          },
          startedAt: now,
          expiresAt,
          totalMaxMarks: totalMaxMarks.toFixed(2),
          passingPercentage: questionnaire.passingPercentage,
          evaluationStatus: 'IN_PROGRESS',
          resultStatus: 'IN_PROGRESS',
        })
        .returning();

      const insertedAnswers = [];
      for (let i = 0; i < questions.length; i++) {
        const q = questions[i];
        const [ansRow] = await tx
          .insert(candidateTestAnswers)
          .values({
            attemptId: attempt.id,
            questionnaireQuestionId: q.id,
            questionBankId: q.questionBankId,
            displayOrder: i + 1,
            questionType: q.questionType,
            questionTextSnapshot: q.questionText,
            instructionsSnapshot: q.instructions,
            answerOptionsSnapshotJson: q.answerOptionsJson,
            correctAnswerSnapshotJson: q.correctAnswerJson, // Frozen server-side snapshot!
            isMandatorySnapshot: q.isMandatory,
            maxMarks: q.marks,
            allowPartialMarks: q.allowPartialMarks,
            attachmentUrlSnapshot: q.attachmentUrl,
            attachmentNameSnapshot: q.attachmentName,
            evaluationStatus: 'PENDING',
          })
          .returning();

        insertedAnswers.push(
          sanitizeQuestionForCandidate(
            { ...ansRow, maxMarks: Number(ansRow.maxMarks || 1) },
            { includeEvaluationOutcome: false }
          )
        );
      }

      await tx
        .update(candidateTestAssignments)
        .set({
          attemptsUsed: nextAttemptNumber,
          assignmentStatus: 'IN_PROGRESS',
          updatedAt: now,
        })
        .where(eq(candidateTestAssignments.id, assignment.id));

      return { attempt, answers: insertedAnswers };
    });

    res.status(201).json({
      attempt: {
        id: result.attempt.id,
        submissionRef: result.attempt.submissionRef,
        attemptNumber: result.attempt.attemptNumber,
        startedAt: result.attempt.startedAt,
        expiresAt: result.attempt.expiresAt,
        totalMaxMarks: Number(result.attempt.totalMaxMarks || 0),
        answers: result.answers,
      },
    });
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Unable to start assessment attempt' });
  }
});

candidatePortalRouter.put('/:token/attempts/:attemptId/answers', async (req, res) => {
  try {
    const resolved = await resolveCandidateAssignmentByToken(req.params.token);
    if (!resolved) return res.status(404).json({ error: 'Invalid assessment link.' });
    const { assignment } = resolved;
    const { attemptId } = req.params;
    const { answers = [] } = req.body;

    const [attempt] = await db
      .select()
      .from(candidateTestAttempts)
      .where(
        and(
          eq(candidateTestAttempts.id, attemptId),
          eq(candidateTestAttempts.assignmentId, assignment.id)
        )
      );

    if (!attempt) return res.status(404).json({ error: 'Attempt not found' });
    if (attempt.submittedAt || attempt.resultStatus !== 'IN_PROGRESS') {
      return res.status(400).json({ error: 'This attempt has already been submitted.' });
    }

    if (attempt.expiresAt && new Date(attempt.expiresAt) <= new Date()) {
      const expired = await db.transaction(async (tx) => {
        return finalizeOrAutoExpireAttemptTx(tx, attempt, assignment, true);
      });
      return res.status(409).json({
        error: 'Time limit exceeded; your answers were automatically submitted.',
        autoSubmitted: true,
        attempt: expired,
      });
    }

    for (const item of Array.isArray(answers) ? answers : []) {
      const [ansRow] = await db
        .select()
        .from(candidateTestAnswers)
        .where(and(eq(candidateTestAnswers.id, item.answerId), eq(candidateTestAnswers.attemptId, attempt.id)));
      if (!ansRow) continue;

      const provided = isCandidateAnswerProvided(
        ansRow.questionType as RecruitmentQuestionType,
        item.candidateAnswerJson,
        item.uploadedFileUrl ?? ansRow.uploadedFileUrl
      );

      await db
        .update(candidateTestAnswers)
        .set({
          candidateAnswerJson: item.candidateAnswerJson !== undefined ? item.candidateAnswerJson : ansRow.candidateAnswerJson,
          uploadedFileUrl: item.uploadedFileUrl !== undefined ? item.uploadedFileUrl : ansRow.uploadedFileUrl,
          uploadedFileName: item.uploadedFileName !== undefined ? item.uploadedFileName : ansRow.uploadedFileName,
          isAnswered: provided,
          updatedAt: new Date(),
        })
        .where(eq(candidateTestAnswers.id, ansRow.id));
    }

    res.json({ success: true, savedAt: new Date().toISOString() });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to save answers' });
  }
});

candidatePortalRouter.post('/:token/attempts/:attemptId/upload', async (req, res) => {
  try {
    const resolved = await resolveCandidateAssignmentByToken(req.params.token);
    if (!resolved) return res.status(404).json({ error: 'Invalid assessment link.' });
    const { assignment } = resolved;
    const { attemptId } = req.params;
    const { fileName, fileData } = req.body;

    if (!fileName || !fileData) {
      return res.status(400).json({ error: 'fileName and fileData are required' });
    }

    const [attempt] = await db
      .select()
      .from(candidateTestAttempts)
      .where(and(eq(candidateTestAttempts.id, attemptId), eq(candidateTestAttempts.assignmentId, assignment.id)));
    if (!attempt || attempt.submittedAt) {
      return res.status(400).json({ error: 'Active assessment attempt is required to upload files' });
    }

    const ext = path.extname(String(fileName)).toLowerCase();
    if (!ALLOWED_UPLOAD_EXTENSIONS.has(ext)) {
      return res.status(400).json({ error: `File extension ${ext} is not permitted.` });
    }

    const base64Data = String(fileData).replace(/^data:([A-Za-z-+/0-9.]+);base64,/, '');
    const buffer = Buffer.from(base64Data, 'base64');
    if (buffer.length > MAX_UPLOAD_BYTES) {
      return res.status(400).json({ error: 'File exceeds 20MB maximum limit.' });
    }

    const targetDir = path.resolve(process.cwd(), 'uploads', 'recruitment_assessments');
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    const safeBase = path
      .basename(String(fileName), ext)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 50);
    const storedFileName = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}_${safeBase}${ext}`;
    const destPath = path.resolve(targetDir, storedFileName);
    if (!destPath.startsWith(targetDir + path.sep)) {
      return res.status(400).json({ error: 'Invalid file path' });
    }

    fs.writeFileSync(destPath, buffer);
    const fileUrl = `/api/recruitment/candidate-portal/${encodeURIComponent(req.params.token)}/files/${encodeURIComponent(storedFileName)}`;

    res.status(201).json({
      success: true,
      fileUrl,
      fileName: String(fileName),
      storedFileName,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to upload answer file' });
  }
});

candidatePortalRouter.get('/:token/files/:fileName', async (req, res) => {
  try {
    const resolved = await resolveCandidateAssignmentByToken(req.params.token);
    if (!resolved) return res.status(404).json({ error: 'Invalid assessment link.' });

    const safeName = path.basename(req.params.fileName);
    const baseDir = path.resolve(process.cwd(), 'uploads', 'recruitment_assessments');
    const filePath = path.resolve(baseDir, safeName);
    if (!filePath.startsWith(baseDir + path.sep) || !fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'File not found' });
    }

    const ext = path.extname(safeName).toLowerCase();
    res.setHeader('Content-Type', MIME_BY_EXT[ext] || 'application/octet-stream');
    res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
    res.sendFile(filePath);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to serve file' });
  }
});

candidatePortalRouter.get('/:token/question-attachment/:answerId', async (req, res) => {
  try {
    const resolved = await resolveCandidateAssignmentByToken(req.params.token);
    if (!resolved) return res.status(404).json({ error: 'Invalid assessment link.' });

    const [ans] = await db
      .select({
        attachmentUrlSnapshot: candidateTestAnswers.attachmentUrlSnapshot,
        attemptId: candidateTestAnswers.attemptId,
      })
      .from(candidateTestAnswers)
      .innerJoin(candidateTestAttempts, eq(candidateTestAnswers.attemptId, candidateTestAttempts.id))
      .where(
        and(
          eq(candidateTestAnswers.id, req.params.answerId),
          eq(candidateTestAttempts.assignmentId, resolved.assignment.id)
        )
      )
      .limit(1);

    if (!ans?.attachmentUrlSnapshot) {
      return res.status(404).json({ error: 'Attachment not found' });
    }

    const match = ans.attachmentUrlSnapshot.match(/^\/api\/attachments\/file\/([^/]+)\/([^/]+)$/);
    if (!match) {
      return res.status(404).json({ error: 'Unsupported attachment source' });
    }

    const mod = match[1].replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
    const fileName = path.basename(decodeURIComponent(match[2]));
    const moduleDir = path.resolve(process.cwd(), 'uploads', mod);
    const filePath = path.resolve(moduleDir, fileName);
    if (!filePath.startsWith(moduleDir + path.sep) || !fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Attachment file missing on server' });
    }

    const ext = path.extname(fileName).toLowerCase();
    res.setHeader('Content-Type', MIME_BY_EXT[ext] || 'application/octet-stream');
    res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
    res.sendFile(filePath);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to load question attachment' });
  }
});

candidatePortalRouter.post('/:token/attempts/:attemptId/submit', async (req, res) => {
  try {
    const resolved = await resolveCandidateAssignmentByToken(req.params.token);
    if (!resolved) return res.status(404).json({ error: 'Invalid assessment link.' });
    const { assignment, questionnaire, candidate, application } = resolved;
    const { attemptId } = req.params;
    const { answers = [], autoSubmitted = false } = req.body;

    const updatedAttempt = await db.transaction(async (tx) => {
      const [attempt] = await tx
        .select()
        .from(candidateTestAttempts)
        .where(and(eq(candidateTestAttempts.id, attemptId), eq(candidateTestAttempts.assignmentId, assignment.id)));

      if (!attempt) throw new Error('ATTEMPT_NOT_FOUND');
      if (attempt.submittedAt && attempt.resultStatus !== 'IN_PROGRESS') {
        return attempt;
      }

      // Persist latest incoming answers prior to grading
      for (const item of Array.isArray(answers) ? answers : []) {
        const [ansRow] = await tx
          .select()
          .from(candidateTestAnswers)
          .where(and(eq(candidateTestAnswers.id, item.answerId), eq(candidateTestAnswers.attemptId, attempt.id)));
        if (!ansRow) continue;

        await tx
          .update(candidateTestAnswers)
          .set({
            candidateAnswerJson: item.candidateAnswerJson !== undefined ? item.candidateAnswerJson : ansRow.candidateAnswerJson,
            uploadedFileUrl: item.uploadedFileUrl !== undefined ? item.uploadedFileUrl : ansRow.uploadedFileUrl,
            uploadedFileName: item.uploadedFileName !== undefined ? item.uploadedFileName : ansRow.uploadedFileName,
            updatedAt: new Date(),
          })
          .where(eq(candidateTestAnswers.id, ansRow.id));
      }

      // Verify mandatory questions when manually submitted
      if (!autoSubmitted) {
        const allAnswers = await tx
          .select()
          .from(candidateTestAnswers)
          .where(eq(candidateTestAnswers.attemptId, attempt.id))
          .orderBy(asc(candidateTestAnswers.displayOrder));

        const missingMandatory = allAnswers.filter(
          (a) =>
            a.isMandatorySnapshot &&
            !isCandidateAnswerProvided(
              a.questionType as RecruitmentQuestionType,
              a.candidateAnswerJson,
              a.uploadedFileUrl
            )
        );
        if (missingMandatory.length > 0) {
          throw new Error(
            `MANDATORY_MISSING:${missingMandatory.map((m) => `Q${m.displayOrder}`).join(', ')}`
          );
        }
      }

      return finalizeOrAutoExpireAttemptTx(tx, attempt, assignment, Boolean(autoSubmitted));
    });

    await emitRecruitmentNotification({
      eventType: 'CANDIDATE_ASSESSMENT_SUBMITTED',
      companyId: assignment.companyId,
      recipientEmail: candidate.email,
      recipientName: candidate.fullName,
      subject: `Assessment Submitted: ${questionnaire.title}`,
      body: `Dear ${candidate.fullName}, we have received your submission (${updatedAttempt.submissionRef}) for "${questionnaire.title}" (Application ${application.applicationNumber}).`,
      sourceTransactionRef: updatedAttempt.submissionRef,
      idempotencyKey: `REC_SUB_CAND_${updatedAttempt.id}`,
    });

    if (questionnaire.createdBy) {
      await emitRecruitmentNotification({
        eventType:
          updatedAttempt.resultStatus === 'PENDING_EVALUATION'
            ? 'ASSESSMENT_PENDING_EVALUATION'
            : 'ASSESSMENT_SUBMITTED_HR',
        companyId: assignment.companyId,
        recipientUserId: questionnaire.createdBy,
        recipientName: 'Assessment Evaluator',
        subject:
          updatedAttempt.resultStatus === 'PENDING_EVALUATION'
            ? `Manual Evaluation Required: ${candidate.fullName} (${questionnaire.title})`
            : `Assessment Submitted: ${candidate.fullName} (${questionnaire.title})`,
        body: `Candidate ${candidate.fullName} submitted "${questionnaire.title}" (${updatedAttempt.submissionRef}). Status: ${updatedAttempt.resultStatus}.`,
        sourceTransactionRef: updatedAttempt.submissionRef,
        idempotencyKey: `REC_SUB_HR_${updatedAttempt.id}`,
      });
    }

    const canSeeResult = Boolean(assignment.resultsPublishedToCandidate || questionnaire.showResultsToCandidate);
    res.json({
      success: true,
      submissionRef: updatedAttempt.submissionRef,
      submittedAt: updatedAttempt.submittedAt,
      autoSubmitted: updatedAttempt.autoSubmitted,
      status: updatedAttempt.resultStatus === 'PENDING_EVALUATION' ? 'PENDING_EVALUATION' : 'SUBMITTED',
      ...(canSeeResult && updatedAttempt.resultStatus !== 'PENDING_EVALUATION'
        ? {
            obtainedMarks: Number(updatedAttempt.obtainedMarks || 0),
            totalMaxMarks: Number(updatedAttempt.totalMaxMarks || 0),
            percentage: Number(updatedAttempt.percentage || 0),
            resultStatus: updatedAttempt.resultStatus,
          }
        : {}),
    });
  } catch (error: any) {
    if (error?.message === 'ATTEMPT_NOT_FOUND') {
      return res.status(404).json({ error: 'Assessment attempt not found' });
    }
    if (String(error?.message || '').startsWith('MANDATORY_MISSING:')) {
      const qs = error.message.replace('MANDATORY_MISSING:', '');
      return res.status(400).json({ error: `Please answer all mandatory questions before submitting (${qs}).` });
    }
    res.status(500).json({ error: error.message || 'Failed to submit assessment' });
  }
});
