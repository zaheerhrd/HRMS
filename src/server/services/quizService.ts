import * as XLSX from '../../utils/excelAdapter.ts';
import { db } from '../../db/index.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import {
  trainingQuizzes,
  trainingQuizQuestions,
  trainingQuestionBank,
  trainingQuizAssignments,
  trainingQuizAttempts,
  trainingQuizAttemptAnswers,
  trainingPrograms,
  trainingSessions,
  trainingParticipants,
  employees,
  departments,
  sections,
  locations,
  designations,
  users,
} from '../../db/schema.ts';
import { eq, and, desc, asc, inArray, or, sql, gte, lte } from 'drizzle-orm';
import { NotificationService } from './notificationService.ts';
import { logAudit } from '../../middleware/audit.ts';
import {
  type QuizQuestionType,
  type QuizDifficulty,
  type QuizStatus,
  type QuizTargetType,
  type QuestionOption,
  type QuestionBankItem,
  type QuizQuestionItem,
  type QuizItem,
  type QuizAttemptItem,
  type QuizAttemptAnswerItem,
  type EmployeeQuizCard,
  type QuizDashboardStats,
} from '../../types/quiz.ts';

function parseJsonArray(val: any): string[] {
  if (!val) return [];
  if (Array.isArray(val)) return val.map(String);
  try {
    const parsed = typeof val === 'string' ? JSON.parse(val) : val;
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export class QuizService {
  // ==========================================================================
  // 1. QUESTION BANK
  // ==========================================================================

  public static async getQuestionBank(
    companyId: string,
    filters?: { category?: string; difficulty?: string; questionType?: string; search?: string },
  ): Promise<QuestionBankItem[]> {
    const conditions = [eq(trainingQuestionBank.companyId, companyId)];

    if (filters?.category && filters.category !== 'ALL') {
      conditions.push(eq(trainingQuestionBank.category, filters.category));
    }
    if (filters?.difficulty && filters.difficulty !== 'ALL') {
      conditions.push(eq(trainingQuestionBank.difficultyLevel, filters.difficulty as any));
    }
    if (filters?.questionType && filters.questionType !== 'ALL') {
      conditions.push(eq(trainingQuestionBank.questionType, filters.questionType as any));
    }
    if (filters?.search && filters.search.trim()) {
      const term = `%${filters.search.trim().toLowerCase()}%`;
      conditions.push(
        or(
          sql`LOWER(${trainingQuestionBank.questionText}) LIKE ${term}`,
          sql`LOWER(COALESCE(${trainingQuestionBank.topic}, '')) LIKE ${term}`,
        )!,
      );
    }

    const items = await db
      .select()
      .from(trainingQuestionBank)
      .where(and(...conditions))
      .orderBy(desc(trainingQuestionBank.createdAt));

    return items.map((q) => ({
      id: q.id,
      companyId: q.companyId,
      category: q.category,
      topic: q.topic,
      difficultyLevel: q.difficultyLevel as QuizDifficulty,
      questionType: q.questionType as QuizQuestionType,
      questionText: q.questionText,
      instructions: q.instructions,
      answerOptionsJson: q.answerOptionsJson as QuestionOption[] | null,
      correctAnswersJson: q.correctAnswersJson as string[] | null,
      defaultMarks: parseFloat(q.defaultMarks) || 1,
      allowPartialMarks: q.allowPartialMarks,
      attachmentUrl: q.attachmentUrl,
      attachmentName: q.attachmentName,
      isActive: q.isActive,
      createdAt: q.createdAt?.toISOString(),
      updatedAt: q.updatedAt?.toISOString(),
    }));
  }

  public static async createQuestionBankItem(
    companyId: string,
    data: Partial<QuestionBankItem>,
    userId?: string,
  ): Promise<QuestionBankItem> {
    const [inserted] = await db
      .insert(trainingQuestionBank)
      .values({
        companyId,
        category: data.category || 'GENERAL',
        topic: data.topic || null,
        difficultyLevel: (data.difficultyLevel as any) || 'MEDIUM',
        questionType: data.questionType || 'MULTIPLE_CHOICE_SINGLE',
        questionText: data.questionText || '',
        instructions: data.instructions || null,
        answerOptionsJson: data.answerOptionsJson || null,
        correctAnswersJson: data.correctAnswersJson || null,
        defaultMarks: (data.defaultMarks !== undefined ? data.defaultMarks : 1).toFixed(2),
        allowPartialMarks: Boolean(data.allowPartialMarks),
        attachmentUrl: data.attachmentUrl || null,
        attachmentName: data.attachmentName || null,
        isActive: data.isActive !== undefined ? data.isActive : true,
        createdBy: userId || null,
      })
      .returning();

    return {
      id: inserted.id,
      companyId: inserted.companyId,
      category: inserted.category,
      topic: inserted.topic,
      difficultyLevel: inserted.difficultyLevel as QuizDifficulty,
      questionType: inserted.questionType as QuizQuestionType,
      questionText: inserted.questionText,
      instructions: inserted.instructions,
      answerOptionsJson: inserted.answerOptionsJson as QuestionOption[] | null,
      correctAnswersJson: inserted.correctAnswersJson as string[] | null,
      defaultMarks: parseFloat(inserted.defaultMarks) || 1,
      allowPartialMarks: inserted.allowPartialMarks,
      attachmentUrl: inserted.attachmentUrl,
      attachmentName: inserted.attachmentName,
      isActive: inserted.isActive,
      createdAt: inserted.createdAt?.toISOString(),
      updatedAt: inserted.updatedAt?.toISOString(),
    };
  }

  public static async updateQuestionBankItem(
    id: string,
    data: Partial<QuestionBankItem>,
  ): Promise<QuestionBankItem> {
    const updateData: any = { updatedAt: new Date() };
    if (data.category !== undefined) updateData.category = data.category;
    if (data.topic !== undefined) updateData.topic = data.topic;
    if (data.difficultyLevel !== undefined) updateData.difficultyLevel = data.difficultyLevel;
    if (data.questionType !== undefined) updateData.questionType = data.questionType;
    if (data.questionText !== undefined) updateData.questionText = data.questionText;
    if (data.instructions !== undefined) updateData.instructions = data.instructions;
    if (data.answerOptionsJson !== undefined) updateData.answerOptionsJson = data.answerOptionsJson;
    if (data.correctAnswersJson !== undefined) updateData.correctAnswersJson = data.correctAnswersJson;
    if (data.defaultMarks !== undefined) updateData.defaultMarks = data.defaultMarks.toFixed(2);
    if (data.allowPartialMarks !== undefined) updateData.allowPartialMarks = data.allowPartialMarks;
    if (data.attachmentUrl !== undefined) updateData.attachmentUrl = data.attachmentUrl;
    if (data.attachmentName !== undefined) updateData.attachmentName = data.attachmentName;
    if (data.isActive !== undefined) updateData.isActive = data.isActive;

    const [updated] = await db
      .update(trainingQuestionBank)
      .set(updateData)
      .where(eq(trainingQuestionBank.id, id))
      .returning();

    return {
      id: updated.id,
      companyId: updated.companyId,
      category: updated.category,
      topic: updated.topic,
      difficultyLevel: updated.difficultyLevel as QuizDifficulty,
      questionType: updated.questionType as QuizQuestionType,
      questionText: updated.questionText,
      instructions: updated.instructions,
      answerOptionsJson: updated.answerOptionsJson as QuestionOption[] | null,
      correctAnswersJson: updated.correctAnswersJson as string[] | null,
      defaultMarks: parseFloat(updated.defaultMarks) || 1,
      allowPartialMarks: updated.allowPartialMarks,
      attachmentUrl: updated.attachmentUrl,
      attachmentName: updated.attachmentName,
      isActive: updated.isActive,
      createdAt: updated.createdAt?.toISOString(),
      updatedAt: updated.updatedAt?.toISOString(),
    };
  }

  public static async deleteQuestionBankItem(id: string): Promise<boolean> {
    await db.delete(trainingQuestionBank).where(eq(trainingQuestionBank.id, id));
    return true;
  }

  // ==========================================================================
  // 2. QUIZ CRUD & MANAGEMENT
  // ==========================================================================

  public static async listQuizzes(
    companyId: string,
    filters?: { status?: string; programId?: string; search?: string },
  ): Promise<QuizItem[]> {
    const conditions = [eq(trainingQuizzes.companyId, companyId)];

    if (filters?.status && filters.status !== 'ALL') {
      conditions.push(eq(trainingQuizzes.status, filters.status as any));
    }
    if (filters?.programId && filters.programId !== 'ALL') {
      conditions.push(eq(trainingQuizzes.programId, filters.programId));
    }
    if (filters?.search && filters.search.trim()) {
      const term = `%${filters.search.trim().toLowerCase()}%`;
      conditions.push(
        or(
          sql`LOWER(${trainingQuizzes.title}) LIKE ${term}`,
          sql`LOWER(${trainingQuizzes.quizCode}) LIKE ${term}`,
          sql`LOWER(COALESCE(${trainingQuizzes.topic}, '')) LIKE ${term}`,
        )!,
      );
    }

    const quizzes = await db
      .select({
        quiz: trainingQuizzes,
        programName: trainingPrograms.programName,
        programCode: trainingPrograms.programCode,
        sessionTitle: trainingSessions.sessionTitle,
        sessionCode: trainingSessions.sessionCode,
        creatorFirstName: users.firstName,
        creatorLastName: users.lastName,
      })
      .from(trainingQuizzes)
      .leftJoin(trainingPrograms, eq(trainingQuizzes.programId, trainingPrograms.id))
      .leftJoin(trainingSessions, eq(trainingQuizzes.sessionId, trainingSessions.id))
      .leftJoin(users, eq(trainingQuizzes.createdBy, users.id))
      .where(and(...conditions))
      .orderBy(desc(trainingQuizzes.createdAt));

    // Aggregate counts for each quiz
    const quizIds = quizzes.map((q) => q.quiz.id);

    // Questions counts
    const qCountMap = new Map<string, number>();
    if (quizIds.length > 0) {
      const qCounts = await db
        .select({
          quizId: trainingQuizQuestions.quizId,
          count: sql<number>`count(*)`,
        })
        .from(trainingQuizQuestions)
        .where(inArray(trainingQuizQuestions.quizId, quizIds))
        .groupBy(trainingQuizQuestions.quizId);

      qCounts.forEach((qc) => qCountMap.set(qc.quizId, Number(qc.count)));
    }

    // Assignment & Completion counts
    const assignMap = new Map<
      string,
      { assigned: number; completed: number; passed: number; failed: number; pending: number }
    >();

    if (quizIds.length > 0) {
      const assigns = await db
        .select({
          quizId: trainingQuizAssignments.quizId,
          assigned: sql<number>`count(*)`,
          completed: sql<number>`count(case when ${trainingQuizAssignments.status} = 'COMPLETED' then 1 end)`,
        })
        .from(trainingQuizAssignments)
        .where(inArray(trainingQuizAssignments.quizId, quizIds))
        .groupBy(trainingQuizAssignments.quizId);

      assigns.forEach((a) => {
        assignMap.set(a.quizId, {
          assigned: Number(a.assigned),
          completed: Number(a.completed),
          passed: 0,
          failed: 0,
          pending: 0,
        });
      });

      // Pass / Fail from attempts
      const attemptsStats = await db
        .select({
          quizId: trainingQuizAttempts.quizId,
          passed: sql<number>`count(case when ${trainingQuizAttempts.isPassed} = true and ${trainingQuizAttempts.status} = 'SUBMITTED' then 1 end)`,
          failed: sql<number>`count(case when ${trainingQuizAttempts.isPassed} = false and ${trainingQuizAttempts.status} = 'SUBMITTED' and ${trainingQuizAttempts.evaluationStatus} = 'FULLY_EVALUATED' then 1 end)`,
          pendingEval: sql<number>`count(case when ${trainingQuizAttempts.evaluationStatus} = 'EVALUATION_PENDING' then 1 end)`,
        })
        .from(trainingQuizAttempts)
        .where(inArray(trainingQuizAttempts.quizId, quizIds))
        .groupBy(trainingQuizAttempts.quizId);

      attemptsStats.forEach((att) => {
        const item = assignMap.get(att.quizId) || {
          assigned: 0,
          completed: 0,
          passed: 0,
          failed: 0,
          pending: 0,
        };
        item.passed = Number(att.passed);
        item.failed = Number(att.failed);
        item.pending = Number(att.pendingEval);
        assignMap.set(att.quizId, item);
      });
    }

    return quizzes.map(({ quiz, programName, programCode, sessionTitle, sessionCode, creatorFirstName, creatorLastName }) => {
      const creatorName = creatorFirstName ? `${creatorFirstName} ${creatorLastName || ''}`.trim() : undefined;
      const stats = assignMap.get(quiz.id) || {
        assigned: 0,
        completed: 0,
        passed: 0,
        failed: 0,
        pending: 0,
      };

      return {
        id: quiz.id,
        companyId: quiz.companyId,
        programId: quiz.programId,
        programCode,
        programName,
        sessionId: quiz.sessionId,
        sessionTitle,
        sessionCode,
        quizCode: quiz.quizCode,
        title: quiz.title,
        description: quiz.description,
        topic: quiz.topic,
        instructions: quiz.instructions,
        totalMarks: parseFloat(quiz.totalMarks) || 100,
        passingPercentage: parseFloat(quiz.passingPercentage) || 60,
        timeLimitMinutes: quiz.timeLimitMinutes,
        maxAttempts: quiz.maxAttempts,
        startDate: quiz.startDate.toISOString(),
        closingDate: quiz.closingDate.toISOString(),
        targetType: quiz.targetType as QuizTargetType,
        targetCompanies: parseJsonArray(quiz.targetCompanies),
        targetLocations: parseJsonArray(quiz.targetLocations),
        targetDepartments: parseJsonArray(quiz.targetDepartments),
        targetSections: parseJsonArray(quiz.targetSections),
        targetDesignations: parseJsonArray(quiz.targetDesignations),
        targetEmployees: parseJsonArray(quiz.targetEmployees),
        isMandatory: quiz.isMandatory,
        randomizeQuestions: quiz.randomizeQuestions,
        allowReviewAnswers: quiz.allowReviewAnswers,
        showResultsMode: quiz.showResultsMode as any,
        scoringMethod: quiz.scoringMethod as any,
        retakeWaitingHours: quiz.retakeWaitingHours,
        status: quiz.status as QuizStatus,
        questionsCount: qCountMap.get(quiz.id) || 0,
        assignedCount: stats.assigned,
        completedCount: stats.completed,
        passedCount: stats.passed,
        failedCount: stats.failed,
        evaluationPendingCount: stats.pending,
        createdByName: creatorName,
        createdAt: quiz.createdAt.toISOString(),
        updatedAt: quiz.updatedAt.toISOString(),
      };
    });
  }

  public static async getQuizById(
    quizId: string,
    includeAnswersKey: boolean = false,
  ): Promise<{ quiz: QuizItem; questions: QuizQuestionItem[] } | null> {
    const [row] = await db
      .select({
        quiz: trainingQuizzes,
        programName: trainingPrograms.programName,
        programCode: trainingPrograms.programCode,
        sessionTitle: trainingSessions.sessionTitle,
        sessionCode: trainingSessions.sessionCode,
        creatorFirstName: users.firstName,
        creatorLastName: users.lastName,
      })
      .from(trainingQuizzes)
      .leftJoin(trainingPrograms, eq(trainingQuizzes.programId, trainingPrograms.id))
      .leftJoin(trainingSessions, eq(trainingQuizzes.sessionId, trainingSessions.id))
      .leftJoin(users, eq(trainingQuizzes.createdBy, users.id))
      .where(eq(trainingQuizzes.id, quizId))
      .limit(1);

    if (!row) return null;

    const { quiz, programName, programCode, sessionTitle, sessionCode, creatorFirstName, creatorLastName } = row;
    const creatorName = creatorFirstName ? `${creatorFirstName} ${creatorLastName || ''}`.trim() : undefined;

    // Load questions ordered by displayOrder
    const dbQuestions = await db
      .select()
      .from(trainingQuizQuestions)
      .where(eq(trainingQuizQuestions.quizId, quizId))
      .orderBy(asc(trainingQuizQuestions.displayOrder));

    const questions: QuizQuestionItem[] = dbQuestions.map((q) => {
      const qItem: QuizQuestionItem = {
        id: q.id,
        quizId: q.quizId,
        questionBankId: q.questionBankId,
        questionType: q.questionType as QuizQuestionType,
        questionText: q.questionText,
        instructions: q.instructions,
        answerOptionsJson: q.answerOptionsJson as QuestionOption[] | null,
        marks: parseFloat(q.marks) || 1,
        allowPartialMarks: q.allowPartialMarks,
        displayOrder: q.displayOrder,
        isMandatory: q.isMandatory,
        explanation: q.explanation,
        attachmentUrl: q.attachmentUrl,
        attachmentName: q.attachmentName,
      };

      // Expose answer keys ONLY if explicitly requested (e.g. for quiz author/editor, NEVER candidate!)
      if (includeAnswersKey) {
        qItem.correctAnswersJson = q.correctAnswersJson as string[] | null;
      }

      return qItem;
    });

    const quizItem: QuizItem = {
      id: quiz.id,
      companyId: quiz.companyId,
      programId: quiz.programId,
      programCode,
      programName,
      sessionId: quiz.sessionId,
      sessionTitle,
      sessionCode,
      quizCode: quiz.quizCode,
      title: quiz.title,
      description: quiz.description,
      topic: quiz.topic,
      instructions: quiz.instructions,
      totalMarks: parseFloat(quiz.totalMarks) || 100,
      passingPercentage: parseFloat(quiz.passingPercentage) || 60,
      timeLimitMinutes: quiz.timeLimitMinutes,
      maxAttempts: quiz.maxAttempts,
      startDate: quiz.startDate.toISOString(),
      closingDate: quiz.closingDate.toISOString(),
      targetType: quiz.targetType as QuizTargetType,
      targetCompanies: parseJsonArray(quiz.targetCompanies),
      targetLocations: parseJsonArray(quiz.targetLocations),
      targetDepartments: parseJsonArray(quiz.targetDepartments),
      targetSections: parseJsonArray(quiz.targetSections),
      targetDesignations: parseJsonArray(quiz.targetDesignations),
      targetEmployees: parseJsonArray(quiz.targetEmployees),
      isMandatory: quiz.isMandatory,
      randomizeQuestions: quiz.randomizeQuestions,
      allowReviewAnswers: quiz.allowReviewAnswers,
      showResultsMode: quiz.showResultsMode as any,
      scoringMethod: quiz.scoringMethod as any,
      retakeWaitingHours: quiz.retakeWaitingHours,
      status: quiz.status as QuizStatus,
      questionsCount: questions.length,
      createdByName: creatorName,
      createdAt: quiz.createdAt.toISOString(),
      updatedAt: quiz.updatedAt.toISOString(),
    };

    return { quiz: quizItem, questions };
  }

  public static async createQuiz(
    companyId: string,
    data: {
      programId?: string | null;
      sessionId?: string | null;
      title: string;
      description?: string | null;
      topic?: string | null;
      instructions?: string | null;
      totalMarks?: number;
      passingPercentage?: number;
      timeLimitMinutes?: number;
      maxAttempts?: number;
      startDate: string;
      closingDate: string;
      targetType?: QuizTargetType;
      targetCompanies?: string[];
      targetLocations?: string[];
      targetDepartments?: string[];
      targetSections?: string[];
      targetDesignations?: string[];
      targetEmployees?: string[];
      isMandatory?: boolean;
      randomizeQuestions?: boolean;
      allowReviewAnswers?: boolean;
      showResultsMode?: string;
      scoringMethod?: string;
      retakeWaitingHours?: number;
      questions?: Array<Partial<QuizQuestionItem>>;
    },
    userId?: string,
  ): Promise<QuizItem> {
    const quizCode = `QZ-${Date.now().toString().slice(-6)}`;
    const totalMarks = data.totalMarks !== undefined ? data.totalMarks : 100;

    // Validate that questions match total marks if questions are provided
    if (data.questions && data.questions.length > 0) {
      const sumMarks = data.questions.reduce((sum, q) => sum + (q.marks || 1), 0);
      if (Math.abs(sumMarks - totalMarks) > 0.01) {
        throw new Error(
          `Total question marks (${sumMarks.toFixed(2)}) must equal quiz configured total marks (${totalMarks.toFixed(2)}).`,
        );
      }
    }

    const [inserted] = await db
      .insert(trainingQuizzes)
      .values({
        companyId,
        programId: data.programId || null,
        sessionId: data.sessionId || null,
        quizCode,
        title: data.title,
        description: data.description || null,
        topic: data.topic || null,
        instructions: data.instructions || null,
        totalMarks: totalMarks.toFixed(2),
        passingPercentage: (data.passingPercentage !== undefined ? data.passingPercentage : 60).toFixed(2),
        timeLimitMinutes: data.timeLimitMinutes || 30,
        maxAttempts: data.maxAttempts || 1,
        startDate: new Date(data.startDate),
        closingDate: new Date(data.closingDate),
        targetType: data.targetType || 'ALL',
        targetCompanies: data.targetCompanies || null,
        targetLocations: data.targetLocations || null,
        targetDepartments: data.targetDepartments || null,
        targetSections: data.targetSections || null,
        targetDesignations: data.targetDesignations || null,
        targetEmployees: data.targetEmployees || null,
        isMandatory: Boolean(data.isMandatory),
        randomizeQuestions: Boolean(data.randomizeQuestions),
        allowReviewAnswers: data.allowReviewAnswers !== undefined ? Boolean(data.allowReviewAnswers) : true,
        showResultsMode: data.showResultsMode || 'IMMEDIATELY',
        scoringMethod: data.scoringMethod || 'HIGHEST_SCORE',
        retakeWaitingHours: data.retakeWaitingHours || 0,
        status: 'DRAFT',
        createdBy: userId || null,
      })
      .returning();

    // Insert questions if provided
    if (data.questions && data.questions.length > 0) {
      let order = 1;
      for (const q of data.questions) {
        await db.insert(trainingQuizQuestions).values({
          quizId: inserted.id,
          questionBankId: q.questionBankId || null,
          questionType: q.questionType || 'MULTIPLE_CHOICE_SINGLE',
          questionText: q.questionText || '',
          instructions: q.instructions || null,
          answerOptionsJson: q.answerOptionsJson || null,
          correctAnswersJson: q.correctAnswersJson || null,
          marks: (q.marks || 1).toFixed(2),
          allowPartialMarks: Boolean(q.allowPartialMarks),
          displayOrder: q.displayOrder || order++,
          isMandatory: q.isMandatory !== undefined ? Boolean(q.isMandatory) : true,
          explanation: q.explanation || null,
          attachmentUrl: q.attachmentUrl || null,
          attachmentName: q.attachmentName || null,
        });
      }
    }

    const created = await this.getQuizById(inserted.id, true);
    return created!.quiz;
  }

  public static async updateQuiz(
    quizId: string,
    data: Partial<QuizItem> & { questions?: Array<Partial<QuizQuestionItem>> },
    userId?: string,
  ): Promise<QuizItem> {
    const [existing] = await db.select().from(trainingQuizzes).where(eq(trainingQuizzes.id, quizId));
    if (!existing) throw new Error('Quiz not found');

    const updateFields: any = { updatedAt: new Date() };
    if (data.title !== undefined) updateFields.title = data.title;
    if (data.description !== undefined) updateFields.description = data.description;
    if (data.topic !== undefined) updateFields.topic = data.topic;
    if (data.instructions !== undefined) updateFields.instructions = data.instructions;
    if (data.programId !== undefined) updateFields.programId = data.programId;
    if (data.sessionId !== undefined) updateFields.sessionId = data.sessionId;
    if (data.totalMarks !== undefined) updateFields.totalMarks = data.totalMarks.toFixed(2);
    if (data.passingPercentage !== undefined) updateFields.passingPercentage = data.passingPercentage.toFixed(2);
    if (data.timeLimitMinutes !== undefined) updateFields.timeLimitMinutes = data.timeLimitMinutes;
    if (data.maxAttempts !== undefined) updateFields.maxAttempts = data.maxAttempts;
    if (data.startDate !== undefined) updateFields.startDate = new Date(data.startDate);
    if (data.closingDate !== undefined) updateFields.closingDate = new Date(data.closingDate);
    if (data.targetType !== undefined) updateFields.targetType = data.targetType;
    if (data.targetCompanies !== undefined) updateFields.targetCompanies = data.targetCompanies;
    if (data.targetLocations !== undefined) updateFields.targetLocations = data.targetLocations;
    if (data.targetDepartments !== undefined) updateFields.targetDepartments = data.targetDepartments;
    if (data.targetSections !== undefined) updateFields.targetSections = data.targetSections;
    if (data.targetDesignations !== undefined) updateFields.targetDesignations = data.targetDesignations;
    if (data.targetEmployees !== undefined) updateFields.targetEmployees = data.targetEmployees;
    if (data.isMandatory !== undefined) updateFields.isMandatory = data.isMandatory;
    if (data.randomizeQuestions !== undefined) updateFields.randomizeQuestions = data.randomizeQuestions;
    if (data.allowReviewAnswers !== undefined) updateFields.allowReviewAnswers = data.allowReviewAnswers;
    if (data.showResultsMode !== undefined) updateFields.showResultsMode = data.showResultsMode;
    if (data.scoringMethod !== undefined) updateFields.scoringMethod = data.scoringMethod;
    if (data.retakeWaitingHours !== undefined) updateFields.retakeWaitingHours = data.retakeWaitingHours;
    if (data.status !== undefined) updateFields.status = data.status;

    // Validate marks if questions updated
    if (data.questions && data.questions.length > 0) {
      const targetTotal = data.totalMarks !== undefined ? data.totalMarks : parseFloat(existing.totalMarks);
      const sumMarks = data.questions.reduce((sum, q) => sum + (q.marks || 1), 0);
      if (Math.abs(sumMarks - targetTotal) > 0.01) {
        throw new Error(
          `Total question marks (${sumMarks.toFixed(2)}) must equal quiz configured total marks (${targetTotal.toFixed(2)}).`,
        );
      }

      // Replace existing questions
      await db.delete(trainingQuizQuestions).where(eq(trainingQuizQuestions.quizId, quizId));
      let order = 1;
      for (const q of data.questions) {
        await db.insert(trainingQuizQuestions).values({
          quizId,
          questionBankId: q.questionBankId || null,
          questionType: q.questionType || 'MULTIPLE_CHOICE_SINGLE',
          questionText: q.questionText || '',
          instructions: q.instructions || null,
          answerOptionsJson: q.answerOptionsJson || null,
          correctAnswersJson: q.correctAnswersJson || null,
          marks: (q.marks || 1).toFixed(2),
          allowPartialMarks: Boolean(q.allowPartialMarks),
          displayOrder: q.displayOrder || order++,
          isMandatory: q.isMandatory !== undefined ? Boolean(q.isMandatory) : true,
          explanation: q.explanation || null,
          attachmentUrl: q.attachmentUrl || null,
          attachmentName: q.attachmentName || null,
        });
      }
    }

    await db.update(trainingQuizzes).set(updateFields).where(eq(trainingQuizzes.id, quizId));
    const result = await this.getQuizById(quizId, true);
    return result!.quiz;
  }

  public static async duplicateQuiz(quizId: string, userId?: string): Promise<QuizItem> {
    const existing = await this.getQuizById(quizId, true);
    if (!existing) throw new Error('Source quiz not found');

    const clonedTitle = `${existing.quiz.title} (Copy)`;
    const cloned = await this.createQuiz(
      existing.quiz.companyId,
      {
        ...existing.quiz,
        title: clonedTitle,
        startDate: new Date().toISOString(),
        closingDate: new Date(Date.now() + 14 * 86400000).toISOString(),
        questions: existing.questions,
      },
      userId,
    );

    return cloned;
  }

  public static async publishQuiz(quizId: string, userId?: string): Promise<QuizItem> {
    const [quiz] = await db.select().from(trainingQuizzes).where(eq(trainingQuizzes.id, quizId));
    if (!quiz) throw new Error('Quiz not found');

    // Verify quiz has at least one question
    const questions = await db
      .select()
      .from(trainingQuizQuestions)
      .where(eq(trainingQuizQuestions.quizId, quizId));

    if (questions.length === 0) {
      throw new Error('Cannot publish a quiz with zero questions. Please add questions first.');
    }

    const now = new Date();
    const nextStatus = quiz.startDate > now ? 'SCHEDULED' : 'PUBLISHED';

    await db
      .update(trainingQuizzes)
      .set({ status: nextStatus, updatedAt: now })
      .where(eq(trainingQuizzes.id, quizId));

    // Populate assignments to target audience
    await this.populateAssignments(quizId);

    const updated = await this.getQuizById(quizId, true);
    return updated!.quiz;
  }

  public static async closeQuiz(quizId: string): Promise<QuizItem> {
    await db
      .update(trainingQuizzes)
      .set({ status: 'CLOSED', updatedAt: new Date() })
      .where(eq(trainingQuizzes.id, quizId));

    const updated = await this.getQuizById(quizId, true);
    return updated!.quiz;
  }

  public static async archiveQuiz(quizId: string): Promise<QuizItem> {
    await db
      .update(trainingQuizzes)
      .set({ status: 'ARCHIVED', updatedAt: new Date() })
      .where(eq(trainingQuizzes.id, quizId));

    const updated = await this.getQuizById(quizId, true);
    return updated!.quiz;
  }

  public static async deleteQuiz(quizId: string): Promise<boolean> {
    // Only allow deletion of draft or archived quizzes
    const [q] = await db.select().from(trainingQuizzes).where(eq(trainingQuizzes.id, quizId));
    if (!q) return false;
    if (q.status === 'PUBLISHED') {
      throw new Error('Published quizzes cannot be deleted. Please close or archive the quiz instead.');
    }
    await db.delete(trainingQuizzes).where(eq(trainingQuizzes.id, quizId));
    return true;
  }

  // ==========================================================================
  // 3. TARGET AUDIENCE RESOLUTION & ASSIGNMENTS
  // ==========================================================================

  public static async populateAssignments(quizId: string): Promise<number> {
    const [quiz] = await db.select().from(trainingQuizzes).where(eq(trainingQuizzes.id, quizId));
    if (!quiz) return 0;

    let targetEmployeeIds: string[] = [];

    if (quiz.targetType === 'ENROLLED_TRAINING' && (quiz.sessionId || quiz.programId)) {
      // Employees nominated/enrolled for this training session or program
      const conditions = [];
      if (quiz.sessionId) conditions.push(eq(trainingParticipants.sessionId, quiz.sessionId));
      if (quiz.programId && !quiz.sessionId) {
        // Find all sessions for this program
        const sessionsQuery = db
          .select({ id: trainingSessions.id })
          .from(trainingSessions)
          .where(eq(trainingSessions.programId, quiz.programId));
        conditions.push(inArray(trainingParticipants.sessionId, sessionsQuery));
      }

      const participants = await db
        .select({ employeeId: trainingParticipants.employeeId })
        .from(trainingParticipants)
        .where(and(...conditions));

      targetEmployeeIds = participants.map((p) => p.employeeId);
    } else if (quiz.targetType === 'ALL') {
      const emps = await db
        .select({ id: employees.id })
        .from(employees)
        .where(and(eq(employees.companyId, quiz.companyId), eq(employees.status, 'ACTIVE')));
      targetEmployeeIds = emps.map((e) => e.id);
    } else {
      // Filtered targeting
      const conditions: any[] = [
        eq(employees.companyId, quiz.companyId),
        eq(employees.status, 'ACTIVE'),
      ];

      const targetCompanies = parseJsonArray(quiz.targetCompanies);
      const targetLocations = parseJsonArray(quiz.targetLocations);
      const targetDepartments = parseJsonArray(quiz.targetDepartments);
      const targetSections = parseJsonArray(quiz.targetSections);
      const targetDesignations = parseJsonArray(quiz.targetDesignations);
      const specificEmployees = parseJsonArray(quiz.targetEmployees);

      const subConditions: any[] = [];
      if (targetCompanies.length > 0) subConditions.push(inArray(employees.companyId, targetCompanies));
      if (targetLocations.length > 0) subConditions.push(inArray(employees.locationId, targetLocations));
      if (targetDepartments.length > 0) subConditions.push(inArray(employees.departmentId, targetDepartments));
      if (targetSections.length > 0) subConditions.push(inArray(employees.sectionId, targetSections));
      if (targetDesignations.length > 0) subConditions.push(inArray(employees.designationId, targetDesignations));
      if (specificEmployees.length > 0) subConditions.push(inArray(employees.id, specificEmployees));

      if (subConditions.length > 0) {
        conditions.push(or(...subConditions));
      }

      const emps = await db.select({ id: employees.id }).from(employees).where(and(...conditions));
      targetEmployeeIds = emps.map((e) => e.id);
    }

    if (targetEmployeeIds.length === 0) return 0;

    let assignedCount = 0;
    for (const empId of targetEmployeeIds) {
      const [res] = await db
        .insert(trainingQuizAssignments)
        .values({
          quizId,
          employeeId: empId,
          isMandatory: quiz.isMandatory,
          dueDate: quiz.closingDate,
          status: 'PENDING',
        })
        .onConflictDoNothing()
        .returning();

      if (res) {
        assignedCount++;
        // Emit assignment notification
        try {
          await NotificationService.emitEvent({
            type: 'QUIZ_ASSIGNED',
            title: `Quiz Assigned: ${quiz.title}`,
            message: `You have been assigned the training quiz "${quiz.title}". Passing threshold: ${parseFloat(
              quiz.passingPercentage,
            )}%. Deadline: ${formatDate(quiz.closingDate)}.`,
            category: 'GENERAL',
            priority: quiz.isMandatory ? 'HIGH' : 'MEDIUM',
            sourceModule: 'TRAINING_QUIZZES',
            actionUrl: `/ess?tab=training&view=quizzes&quizId=${quiz.id}`,
            companyId: quiz.companyId,
            idempotencyKey: `QUIZ_ASSIGN_${quiz.id}_${empId}`,
            recipient: { employeeId: empId },
          });
        } catch (err) {
          console.error('Failed to emit assignment notification:', err);
        }
      }
    }

    return assignedCount;
  }

  // ==========================================================================
  // 4. EMPLOYEE SELF-SERVICE: QUIZ TAKING & ATTEMPTS
  // ==========================================================================

  public static async getEmployeeQuizzes(employeeId: string): Promise<EmployeeQuizCard[]> {
    const now = new Date();

    // Query assignments for this employee
    const assignedRows = await db
      .select({
        assignment: trainingQuizAssignments,
        quiz: trainingQuizzes,
        programName: trainingPrograms.programName,
        sessionTitle: trainingSessions.sessionTitle,
      })
      .from(trainingQuizAssignments)
      .innerJoin(trainingQuizzes, eq(trainingQuizAssignments.quizId, trainingQuizzes.id))
      .leftJoin(trainingPrograms, eq(trainingQuizzes.programId, trainingPrograms.id))
      .leftJoin(trainingSessions, eq(trainingQuizzes.sessionId, trainingSessions.id))
      .where(
        and(
          eq(trainingQuizAssignments.employeeId, employeeId),
          inArray(trainingQuizzes.status, ['PUBLISHED', 'CLOSED']),
        ),
      )
      .orderBy(desc(trainingQuizzes.startDate));

    const resultCards: EmployeeQuizCard[] = [];

    for (const { assignment, quiz, programName, sessionTitle } of assignedRows) {
      // Query attempts made by this employee for this quiz
      const attempts = await db
        .select()
        .from(trainingQuizAttempts)
        .where(
          and(
            eq(trainingQuizAttempts.quizId, quiz.id),
            eq(trainingQuizAttempts.employeeId, employeeId),
          ),
        )
        .orderBy(desc(trainingQuizAttempts.attemptNumber));

      const attemptsUsed = attempts.length;
      const activeAttempt = attempts.find((a) => a.status === 'IN_PROGRESS');
      const latestAttempt = attempts[0];

      // Calculate scores
      let bestScore: number | null = null;
      let latestScore: number | null = null;
      let isPassed: boolean | null = null;

      const completedAttempts = attempts.filter((a) => a.status === 'SUBMITTED');
      if (completedAttempts.length > 0) {
        latestScore = parseFloat(completedAttempts[0].percentageObtained) || 0;
        const scores = completedAttempts.map((a) => parseFloat(a.percentageObtained) || 0);
        bestScore = Math.max(...scores);
        isPassed = completedAttempts.some((a) => a.isPassed);
      }

      // Determine card status
      let cardStatus: any = 'AVAILABLE';
      let canStart = false;
      let canRetake = false;

      if (quiz.startDate > now) {
        cardStatus = 'UPCOMING';
      } else if (now > quiz.closingDate) {
        cardStatus = isPassed !== null ? (isPassed ? 'PASSED' : 'FAILED') : 'EXPIRED';
      } else if (activeAttempt) {
        cardStatus = 'IN_PROGRESS';
        canStart = true;
      } else if (latestAttempt && latestAttempt.evaluationStatus === 'EVALUATION_PENDING') {
        cardStatus = 'EVALUATION_PENDING';
      } else if (isPassed === true) {
        cardStatus = 'PASSED';
      } else if (attemptsUsed > 0 && !isPassed) {
        cardStatus = 'FAILED';
        if (attemptsUsed < quiz.maxAttempts) {
          canRetake = true;
          canStart = true;
        }
      } else if (attemptsUsed < quiz.maxAttempts) {
        cardStatus = 'AVAILABLE';
        canStart = true;
      }

      resultCards.push({
        quizId: quiz.id,
        quizCode: quiz.quizCode,
        title: quiz.title,
        description: quiz.description,
        topic: quiz.topic,
        programName,
        sessionTitle,
        timeLimitMinutes: quiz.timeLimitMinutes,
        maxAttempts: quiz.maxAttempts,
        attemptsUsed,
        bestScore,
        latestScore,
        isPassed,
        startDate: quiz.startDate.toISOString(),
        closingDate: quiz.closingDate.toISOString(),
        isMandatory: quiz.isMandatory,
        cardStatus,
        canStart,
        canRetake,
        activeAttemptId: activeAttempt?.id || null,
        latestAttemptId: latestAttempt?.id || null,
      });
    }

    return resultCards;
  }

  /**
   * Starts a quiz attempt for an employee with backend timer & anti-cheat snapshot.
   */
  public static async startQuizAttempt(
    quizId: string,
    employeeId: string,
  ): Promise<{ attempt: QuizAttemptItem; questions: QuizQuestionItem[] }> {
    const [quiz] = await db.select().from(trainingQuizzes).where(eq(trainingQuizzes.id, quizId));
    if (!quiz) throw new Error('Quiz not found');

    const now = new Date();
    if (quiz.status !== 'PUBLISHED') {
      throw new Error('This quiz is not currently available for submission.');
    }
    if (now < quiz.startDate) {
      throw new Error(`This quiz will open on ${formatDate(quiz.startDate)}.`);
    }
    if (now > quiz.closingDate) {
      throw new Error(`This quiz closed on ${formatDate(quiz.closingDate)}.`);
    }

    // Check assignment
    const [assignment] = await db
      .select()
      .from(trainingQuizAssignments)
      .where(
        and(
          eq(trainingQuizAssignments.quizId, quizId),
          eq(trainingQuizAssignments.employeeId, employeeId),
        ),
      );

    if (!assignment) {
      throw new Error('You have not been assigned to this quiz.');
    }

    // Check existing attempts
    const previousAttempts = await db
      .select()
      .from(trainingQuizAttempts)
      .where(
        and(
          eq(trainingQuizAttempts.quizId, quizId),
          eq(trainingQuizAttempts.employeeId, employeeId),
        ),
      )
      .orderBy(desc(trainingQuizAttempts.attemptNumber));

    // If an in-progress attempt already exists, recover and resume it safely
    const inProgress = previousAttempts.find((a) => a.status === 'IN_PROGRESS');
    if (inProgress) {
      const qSnapshot: QuizQuestionItem[] = (inProgress.questionsSnapshot as any) || [];
      return {
        attempt: {
          id: inProgress.id,
          quizId: inProgress.quizId,
          assignmentId: inProgress.assignmentId,
          employeeId: inProgress.employeeId,
          attemptNumber: inProgress.attemptNumber,
          startedAt: inProgress.startedAt.toISOString(),
          submittedAt: inProgress.submittedAt?.toISOString() || null,
          durationSeconds: inProgress.durationSeconds || 0,
          totalScoreObtained: parseFloat(inProgress.totalScoreObtained || '0') || 0,
          maxPossibleScore: parseFloat(inProgress.maxPossibleScore || '0') || 0,
          percentageObtained: parseFloat(inProgress.percentageObtained || '0') || 0,
          isPassed: inProgress.isPassed || false,
          evaluationStatus: inProgress.evaluationStatus as any,
          status: inProgress.status as any,
        },
        questions: qSnapshot,
      };
    }

    // Verify maximum attempts
    if (previousAttempts.length >= quiz.maxAttempts) {
      throw new Error(
        `Maximum attempt limit reached (${quiz.maxAttempts} attempt(s)). Retakes are not permitted.`,
      );
    }

    // Check retake waiting period
    if (previousAttempts.length > 0 && quiz.retakeWaitingHours > 0) {
      const lastAttempt = previousAttempts[0];
      if (lastAttempt.submittedAt) {
        const waitingMs = quiz.retakeWaitingHours * 3600 * 1000;
        const eligibleAt = new Date(lastAttempt.submittedAt.getTime() + waitingMs);
        if (now < eligibleAt) {
          throw new Error(
            `A minimum waiting period of ${quiz.retakeWaitingHours} hour(s) is required between attempts. You can re-attempt on ${eligibleAt.toLocaleString()}.`,
          );
        }
      }
    }

    // Fetch quiz questions
    let dbQuestions = await db
      .select()
      .from(trainingQuizQuestions)
      .where(eq(trainingQuizQuestions.quizId, quizId))
      .orderBy(asc(trainingQuizQuestions.displayOrder));

    if (dbQuestions.length === 0) {
      throw new Error('This quiz has no questions configured.');
    }

    // Randomize questions if configured
    if (quiz.randomizeQuestions) {
      dbQuestions = [...dbQuestions].sort(() => Math.random() - 0.5);
    }

    // Sanitize questions snapshot (STRIP ANSWER KEYS FOR CANDIDATE!)
    const sanitizedQuestions: QuizQuestionItem[] = dbQuestions.map((q, idx) => ({
      id: q.id,
      quizId: q.quizId,
      questionBankId: q.questionBankId,
      questionType: q.questionType as QuizQuestionType,
      questionText: q.questionText,
      instructions: q.instructions,
      answerOptionsJson: q.answerOptionsJson as QuestionOption[] | null,
      marks: parseFloat(q.marks) || 1,
      allowPartialMarks: q.allowPartialMarks,
      displayOrder: idx + 1,
      isMandatory: q.isMandatory,
      explanation: null, // Hidden during taking!
      attachmentUrl: q.attachmentUrl,
      attachmentName: q.attachmentName,
    }));

    const attemptNumber = previousAttempts.length + 1;
    const maxScore = sanitizedQuestions.reduce((sum, q) => sum + q.marks, 0);

    const [newAttempt] = await db
      .insert(trainingQuizAttempts)
      .values({
        quizId,
        assignmentId: assignment.id,
        employeeId,
        attemptNumber,
        startedAt: now,
        maxPossibleScore: maxScore.toFixed(2),
        questionsSnapshot: sanitizedQuestions,
        status: 'IN_PROGRESS',
      })
      .returning();

    // Mark assignment in progress
    await db
      .update(trainingQuizAssignments)
      .set({ status: 'IN_PROGRESS' })
      .where(eq(trainingQuizAssignments.id, assignment.id));

    return {
      attempt: {
        id: newAttempt.id,
        quizId: newAttempt.quizId,
        assignmentId: newAttempt.assignmentId,
        employeeId: newAttempt.employeeId,
        attemptNumber: newAttempt.attemptNumber,
        startedAt: newAttempt.startedAt.toISOString(),
        submittedAt: null,
        durationSeconds: 0,
        totalScoreObtained: 0,
        maxPossibleScore: maxScore,
        percentageObtained: 0,
        isPassed: false,
        evaluationStatus: 'AUTO_EVALUATED',
        status: 'IN_PROGRESS',
      },
      questions: sanitizedQuestions,
    };
  }

  /**
   * Submits and evaluates a completed quiz attempt.
   */
  public static async submitQuizAttempt(
    attemptId: string,
    employeeId: string,
    answers: Array<{ questionId: string; answer: any }>,
  ): Promise<QuizAttemptItem> {
    const [attempt] = await db
      .select()
      .from(trainingQuizAttempts)
      .where(eq(trainingQuizAttempts.id, attemptId));

    if (!attempt) throw new Error('Attempt not found');
    if (attempt.employeeId !== employeeId) throw new Error('Unauthorized attempt access');
    if (attempt.status !== 'IN_PROGRESS') {
      throw new Error(`This quiz attempt has already been ${attempt.status.toLowerCase()}.`);
    }

    const [quiz] = await db.select().from(trainingQuizzes).where(eq(trainingQuizzes.id, attempt.quizId));
    if (!quiz) throw new Error('Quiz not found');

    const now = new Date();
    const durationSeconds = Math.round((now.getTime() - attempt.startedAt.getTime()) / 1000);

    // Backend time limit validation (+ 120s network tolerance)
    const timeLimitSeconds = quiz.timeLimitMinutes * 60 + 120;
    const isTimedOut = durationSeconds > timeLimitSeconds;

    // Load original question definitions with answer keys
    const originalQuestions = await db
      .select()
      .from(trainingQuizQuestions)
      .where(eq(trainingQuizQuestions.quizId, quiz.id));

    const qMap = new Map<string, typeof originalQuestions[0]>();
    originalQuestions.forEach((q) => qMap.set(q.id, q));

    let totalScoreObtained = 0;
    let maxPossibleScore = 0;
    let hasSubjectiveQuestions = false;

    // Clear any previous draft answers for this attempt
    await db.delete(trainingQuizAttemptAnswers).where(eq(trainingQuizAttemptAnswers.attemptId, attemptId));

    for (const q of originalQuestions) {
      const qMarks = parseFloat(q.marks) || 1;
      maxPossibleScore += qMarks;

      const userAnsObj = answers.find((a) => a.questionId === q.id);
      let userAns: any = userAnsObj ? (userAnsObj as any).answer : null;
      if (userAns === undefined || userAns === null) {
        if (userAnsObj) {
          if ((userAnsObj as any).selectedOptions && Array.isArray((userAnsObj as any).selectedOptions) && (userAnsObj as any).selectedOptions.length > 0) {
            userAns = (q.questionType === 'MULTIPLE_CHOICE_MULTIPLE' || q.questionType === 'MULTIPLE_CHOICE')
              ? (userAnsObj as any).selectedOptions
              : (userAnsObj as any).selectedOptions[0];
          } else if ((userAnsObj as any).answerText !== undefined && (userAnsObj as any).answerText !== null) {
            userAns = (userAnsObj as any).answerText;
          } else if ((userAnsObj as any).ratingValue !== undefined && (userAnsObj as any).ratingValue !== null) {
            userAns = (userAnsObj as any).ratingValue;
          }
        }
      }

      let marksAwarded = 0;
      let isCorrect: boolean | null = false;

      const correctList: string[] = parseJsonArray(q.correctAnswersJson);

      // Evaluate question by type
      switch (q.questionType) {
        case 'MULTIPLE_CHOICE_SINGLE':
        case 'SINGLE_CHOICE': {
          const selectedOption = userAns ? String(userAns).trim() : '';
          const matched = correctList.some((c) => c.toLowerCase() === selectedOption.toLowerCase());
          if (matched) {
            isCorrect = true;
            marksAwarded = qMarks;
          }
          break;
        }

        case 'MULTIPLE_CHOICE_MULTIPLE':
        case 'MULTIPLE_CHOICE': {
          const selectedOptions: string[] = Array.isArray(userAns) ? userAns.map(String) : [];
          if (selectedOptions.length > 0 && correctList.length > 0) {
            // Count matching correct options
            const correctSet = new Set(correctList.map((c) => c.toLowerCase()));
            const userSet = new Set(selectedOptions.map((s) => s.toLowerCase()));

            let correctCount = 0;
            let wrongCount = 0;

            for (const s of userSet) {
              if (correctSet.has(s)) correctCount++;
              else wrongCount++;
            }

            if (wrongCount === 0 && correctCount === correctSet.size) {
              isCorrect = true;
              marksAwarded = qMarks;
            } else if (q.allowPartialMarks && wrongCount === 0 && correctCount > 0) {
              isCorrect = null; // Partial
              marksAwarded = (correctCount / correctSet.size) * qMarks;
            }
          }
          break;
        }

        case 'TRUE_FALSE':
        case 'YES_NO': {
          const selected = userAns !== undefined && userAns !== null ? String(userAns).trim().toLowerCase() : '';
          const correct = correctList[0]?.toLowerCase() || '';
          if (selected === correct) {
            isCorrect = true;
            marksAwarded = qMarks;
          }
          break;
        }

        case 'SHORT_ANSWER': {
          const written = userAns ? String(userAns).trim().toLowerCase() : '';
          const exactMatch = correctList.some((c) => c.toLowerCase() === written);
          if (exactMatch && written.length > 0) {
            isCorrect = true;
            marksAwarded = qMarks;
          } else {
            // Needs manual review
            hasSubjectiveQuestions = true;
            isCorrect = null;
            marksAwarded = 0;
          }
          break;
        }

        case 'DESCRIPTIVE': {
          // Strictly manual evaluation by Trainer/HR
          hasSubjectiveQuestions = true;
          isCorrect = null;
          marksAwarded = 0;
          break;
        }

        case 'RATING_SCALE': {
          // Full marks awarded for completion of scale
          if (userAns !== undefined && userAns !== null) {
            isCorrect = true;
            marksAwarded = qMarks;
          }
          break;
        }
      }

      totalScoreObtained += marksAwarded;

      // Save answer record
      await db.insert(trainingQuizAttemptAnswers).values({
        attemptId,
        questionId: q.id,
        questionType: q.questionType,
        questionTextSnapshot: q.questionText,
        employeeAnswerJson: userAns,
        isCorrect,
        marksAwarded: marksAwarded.toFixed(2),
        maxMarks: qMarks.toFixed(2),
      });
    }

    const percentageObtained =
      maxPossibleScore > 0 ? (totalScoreObtained / maxPossibleScore) * 100 : 0;
    const isPassed =
      !hasSubjectiveQuestions && percentageObtained >= parseFloat(quiz.passingPercentage);

    const evaluationStatus = hasSubjectiveQuestions
      ? 'EVALUATION_PENDING'
      : 'FULLY_EVALUATED';

    const finalStatus = isTimedOut ? 'TIMED_OUT' : 'SUBMITTED';

    // Update attempt record
    const [updatedAttempt] = await db
      .update(trainingQuizAttempts)
      .set({
        submittedAt: now,
        durationSeconds,
        totalScoreObtained: totalScoreObtained.toFixed(2),
        maxPossibleScore: maxPossibleScore.toFixed(2),
        percentageObtained: percentageObtained.toFixed(2),
        isPassed,
        evaluationStatus,
        status: finalStatus,
        updatedAt: now,
      })
      .where(eq(trainingQuizAttempts.id, attemptId))
      .returning();

    // Update assignment status
    if (attempt.assignmentId) {
      const assignmentStatus = isPassed ? 'COMPLETED' : 'PENDING';
      await db
        .update(trainingQuizAssignments)
        .set({
          status: assignmentStatus,
          completedAt: isPassed ? now : null,
        })
        .where(eq(trainingQuizAssignments.id, attempt.assignmentId));
    }

    // Link score to training session nomination if applicable
    if (quiz.sessionId && isPassed) {
      await db
        .update(trainingParticipants)
        .set({
          postTestScore: percentageObtained.toFixed(2),
          resultStatus: 'PASSED',
          updatedAt: now,
        })
        .where(
          and(
            eq(trainingParticipants.sessionId, quiz.sessionId),
            eq(trainingParticipants.employeeId, employeeId),
          ),
        );
    }

    // Send confirmation notification
    try {
      await NotificationService.emitEvent({
        type: 'QUIZ_SUBMITTED',
        title: `Quiz Submitted: ${quiz.title}`,
        message: hasSubjectiveQuestions
          ? `Your quiz has been submitted. It includes descriptive responses currently under trainer review.`
          : `Your quiz has been evaluated. Score: ${percentageObtained.toFixed(1)}% (${
              isPassed ? 'PASSED' : 'FAILED'
            }).`,
        category: 'GENERAL',
        priority: 'MEDIUM',
        sourceModule: 'TRAINING_QUIZZES',
        actionUrl: `/ess?tab=training&view=quizzes&quizId=${quiz.id}`,
        companyId: quiz.companyId,
        idempotencyKey: `QUIZ_SUBMIT_${attempt.id}`,
        recipient: { employeeId },
      });
    } catch (err) {
      console.error('Failed to emit submit notification:', err);
    }

    return {
      id: updatedAttempt.id,
      quizId: updatedAttempt.quizId,
      assignmentId: updatedAttempt.assignmentId,
      employeeId: updatedAttempt.employeeId,
      attemptNumber: updatedAttempt.attemptNumber,
      startedAt: updatedAttempt.startedAt.toISOString(),
      submittedAt: updatedAttempt.submittedAt?.toISOString(),
      durationSeconds: updatedAttempt.durationSeconds || 0,
      totalScoreObtained: parseFloat(updatedAttempt.totalScoreObtained || '0') || 0,
      maxPossibleScore: parseFloat(updatedAttempt.maxPossibleScore || '0') || 0,
      percentageObtained: parseFloat(updatedAttempt.percentageObtained || '0') || 0,
      isPassed: updatedAttempt.isPassed || false,
      evaluationStatus: updatedAttempt.evaluationStatus as any,
      status: updatedAttempt.status as any,
    };
  }

  // ==========================================================================
  // 5. MANUAL EVALUATION QUEUE (TRAINERS / HR)
  // ==========================================================================

  public static async getPendingEvaluations(companyId: string, quizId?: string): Promise<QuizAttemptItem[]> {
    const conditions = [
      eq(trainingQuizzes.companyId, companyId),
      eq(trainingQuizAttempts.evaluationStatus, 'EVALUATION_PENDING'),
    ];

    if (quizId && quizId !== 'ALL') {
      conditions.push(eq(trainingQuizAttempts.quizId, quizId));
    }

    const attempts = await db
      .select({
        attempt: trainingQuizAttempts,
        quizTitle: trainingQuizzes.title,
        quizCode: trainingQuizzes.quizCode,
        employeeName: employees.fullName,
        employeeCode: employees.employeeId,
        departmentName: departments.departmentName,
      })
      .from(trainingQuizAttempts)
      .innerJoin(trainingQuizzes, eq(trainingQuizAttempts.quizId, trainingQuizzes.id))
      .innerJoin(employees, eq(trainingQuizAttempts.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(and(...conditions))
      .orderBy(desc(trainingQuizAttempts.submittedAt));

    return attempts.map(({ attempt, quizTitle, quizCode, employeeName, employeeCode, departmentName }) => ({
      id: attempt.id,
      quizId: attempt.quizId,
      quizTitle,
      quizCode,
      assignmentId: attempt.assignmentId,
      employeeId: attempt.employeeId,
      employeeCode,
      employeeName,
      departmentName,
      attemptNumber: attempt.attemptNumber,
      startedAt: attempt.startedAt.toISOString(),
      submittedAt: attempt.submittedAt?.toISOString() || null,
      durationSeconds: attempt.durationSeconds || 0,
      totalScoreObtained: parseFloat(attempt.totalScoreObtained || '0') || 0,
      maxPossibleScore: parseFloat(attempt.maxPossibleScore || '0') || 0,
      percentageObtained: parseFloat(attempt.percentageObtained || '0') || 0,
      isPassed: attempt.isPassed || false,
      evaluationStatus: attempt.evaluationStatus as any,
      status: attempt.status as any,
    }));
  }

  public static async getAttemptDetail(attemptId: string): Promise<QuizAttemptItem | null> {
    const [row] = await db
      .select({
        attempt: trainingQuizAttempts,
        quizTitle: trainingQuizzes.title,
        quizCode: trainingQuizzes.quizCode,
        employeeName: employees.fullName,
        employeeCode: employees.employeeId,
        departmentName: departments.departmentName,
        evaluatorFirstName: users.firstName,
        evaluatorLastName: users.lastName,
      })
      .from(trainingQuizAttempts)
      .innerJoin(trainingQuizzes, eq(trainingQuizAttempts.quizId, trainingQuizzes.id))
      .innerJoin(employees, eq(trainingQuizAttempts.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(users, eq(trainingQuizAttempts.evaluatorUserId, users.id))
      .where(eq(trainingQuizAttempts.id, attemptId))
      .limit(1);

    if (!row) return null;

    const { attempt, quizTitle, quizCode, employeeName, employeeCode, departmentName, evaluatorFirstName, evaluatorLastName } = row;
    const evaluatorName = evaluatorFirstName ? `${evaluatorFirstName} ${evaluatorLastName || ''}`.trim() : undefined;

    const answers = await db
      .select()
      .from(trainingQuizAttemptAnswers)
      .where(eq(trainingQuizAttemptAnswers.attemptId, attemptId))
      .orderBy(asc(trainingQuizAttemptAnswers.createdAt));

    const answerItems: QuizAttemptAnswerItem[] = answers.map((a) => ({
      id: a.id,
      attemptId: a.attemptId,
      questionId: a.questionId,
      questionType: a.questionType as QuizQuestionType,
      questionTextSnapshot: a.questionTextSnapshot,
      employeeAnswerJson: a.employeeAnswerJson,
      isCorrect: a.isCorrect,
      marksAwarded: parseFloat(a.marksAwarded || '0') || 0,
      maxMarks: parseFloat(a.maxMarks) || 1,
      evaluatorFeedback: a.evaluatorFeedback,
      evaluatedBy: a.evaluatedBy,
      evaluatedAt: a.evaluatedAt?.toISOString() || null,
    }));

    return {
      id: attempt.id,
      quizId: attempt.quizId,
      quizTitle,
      quizCode,
      assignmentId: attempt.assignmentId,
      employeeId: attempt.employeeId,
      employeeCode,
      employeeName,
      departmentName,
      attemptNumber: attempt.attemptNumber,
      startedAt: attempt.startedAt.toISOString(),
      submittedAt: attempt.submittedAt?.toISOString() || null,
      durationSeconds: attempt.durationSeconds || 0,
      totalScoreObtained: parseFloat(attempt.totalScoreObtained || '0') || 0,
      maxPossibleScore: parseFloat(attempt.maxPossibleScore || '0') || 0,
      percentageObtained: parseFloat(attempt.percentageObtained || '0') || 0,
      isPassed: attempt.isPassed || false,
      evaluationStatus: attempt.evaluationStatus as any,
      evaluatorUserId: attempt.evaluatorUserId,
      evaluatorName,
      evaluatorRemarks: attempt.evaluatorRemarks,
      evaluatedAt: attempt.evaluatedAt?.toISOString() || null,
      status: attempt.status as any,
      answers: answerItems,
    };
  }

  public static async evaluateAttempt(
    attemptId: string,
    evaluatorUserId: string,
    grades: Array<{ questionId: string; marksAwarded: number; feedback?: string }>,
    generalRemarks?: string,
  ): Promise<QuizAttemptItem> {
    const [attempt] = await db
      .select()
      .from(trainingQuizAttempts)
      .where(eq(trainingQuizAttempts.id, attemptId));

    if (!attempt) throw new Error('Attempt not found');

    const [quiz] = await db.select().from(trainingQuizzes).where(eq(trainingQuizzes.id, attempt.quizId));
    if (!quiz) throw new Error('Quiz not found');

    const now = new Date();

    // Update each graded question
    for (const g of grades) {
      await db
        .update(trainingQuizAttemptAnswers)
        .set({
          marksAwarded: g.marksAwarded.toFixed(2),
          isCorrect: g.marksAwarded > 0,
          evaluatorFeedback: g.feedback || null,
          evaluatedBy: evaluatorUserId,
          evaluatedAt: now,
        })
        .where(
          and(
            eq(trainingQuizAttemptAnswers.attemptId, attemptId),
            eq(trainingQuizAttemptAnswers.questionId, g.questionId),
          ),
        );
    }

    // Recalculate total score
    const allAnswers = await db
      .select()
      .from(trainingQuizAttemptAnswers)
      .where(eq(trainingQuizAttemptAnswers.attemptId, attemptId));

    const totalScoreObtained = allAnswers.reduce(
      (sum, a) => sum + (parseFloat(a.marksAwarded || '0') || 0),
      0,
    );
    const maxPossibleScore = allAnswers.reduce((sum, a) => sum + (parseFloat(a.maxMarks) || 1), 0);
    const percentageObtained =
      maxPossibleScore > 0 ? (totalScoreObtained / maxPossibleScore) * 100 : 0;
    const isPassed = percentageObtained >= parseFloat(quiz.passingPercentage);

    await db
      .update(trainingQuizAttempts)
      .set({
        totalScoreObtained: totalScoreObtained.toFixed(2),
        percentageObtained: percentageObtained.toFixed(2),
        isPassed,
        evaluationStatus: 'FULLY_EVALUATED',
        evaluatorUserId,
        evaluatorRemarks: generalRemarks || null,
        evaluatedAt: now,
        updatedAt: now,
      })
      .where(eq(trainingQuizAttempts.id, attemptId));

    // Update assignment status
    if (attempt.assignmentId && isPassed) {
      await db
        .update(trainingQuizAssignments)
        .set({ status: 'COMPLETED', completedAt: now })
        .where(eq(trainingQuizAssignments.id, attempt.assignmentId));
    }

    // Link score to training session participant if passed
    if (quiz.sessionId && isPassed) {
      await db
        .update(trainingParticipants)
        .set({
          postTestScore: percentageObtained.toFixed(2),
          resultStatus: 'PASSED',
          updatedAt: now,
        })
        .where(
          and(
            eq(trainingParticipants.sessionId, quiz.sessionId),
            eq(trainingParticipants.employeeId, attempt.employeeId),
          ),
        );
    }

    // Notify employee
    try {
      await NotificationService.emitEvent({
        type: 'QUIZ_EVALUATED',
        title: `Quiz Results Available: ${quiz.title}`,
        message: `Your quiz has been evaluated by your trainer. Final Score: ${percentageObtained.toFixed(
          1,
        )}% (${isPassed ? 'PASSED' : 'FAILED'}).`,
        category: 'GENERAL',
        priority: 'HIGH',
        sourceModule: 'TRAINING_QUIZZES',
        actionUrl: `/ess?tab=training&view=quizzes&quizId=${quiz.id}`,
        companyId: quiz.companyId,
        idempotencyKey: `QUIZ_EVAL_${attempt.id}`,
        recipient: { employeeId: attempt.employeeId },
      });
    } catch (err) {
      console.error('Failed to emit evaluated notification:', err);
    }

    const updated = await this.getAttemptDetail(attemptId);
    return updated!;
  }

  // ==========================================================================
  // 6. DASHBOARD & EXCEL EXPORTS
  // ==========================================================================

  public static async getDashboardStats(companyId: string): Promise<QuizDashboardStats> {
    const now = new Date();

    const [qStats] = await db
      .select({
        total: sql<number>`count(*)`,
        published: sql<number>`count(case when ${trainingQuizzes.status} = 'PUBLISHED' then 1 end)`,
        scheduled: sql<number>`count(case when ${trainingQuizzes.status} = 'SCHEDULED' or (${trainingQuizzes.status} = 'PUBLISHED' and ${trainingQuizzes.startDate} > ${now}) then 1 end)`,
        active: sql<number>`count(case when ${trainingQuizzes.status} = 'PUBLISHED' and ${trainingQuizzes.startDate} <= ${now} and ${trainingQuizzes.closingDate} >= ${now} then 1 end)`,
        closed: sql<number>`count(case when ${trainingQuizzes.status} = 'CLOSED' or (${trainingQuizzes.status} = 'PUBLISHED' and ${trainingQuizzes.closingDate} < ${now}) then 1 end)`,
      })
      .from(trainingQuizzes)
      .where(eq(trainingQuizzes.companyId, companyId));

    const [assignStats] = await db
      .select({
        totalAssigned: sql<number>`count(*)`,
        completed: sql<number>`count(case when ${trainingQuizAssignments.status} = 'COMPLETED' then 1 end)`,
        pending: sql<number>`count(case when ${trainingQuizAssignments.status} = 'PENDING' or ${trainingQuizAssignments.status} = 'IN_PROGRESS' then 1 end)`,
      })
      .from(trainingQuizAssignments)
      .innerJoin(trainingQuizzes, eq(trainingQuizAssignments.quizId, trainingQuizzes.id))
      .where(eq(trainingQuizzes.companyId, companyId));

    const [attemptStats] = await db
      .select({
        passed: sql<number>`count(case when ${trainingQuizAttempts.isPassed} = true then 1 end)`,
        failed: sql<number>`count(case when ${trainingQuizAttempts.isPassed} = false and ${trainingQuizAttempts.status} = 'SUBMITTED' and ${trainingQuizAttempts.evaluationStatus} = 'FULLY_EVALUATED' then 1 end)`,
        evalPending: sql<number>`count(case when ${trainingQuizAttempts.evaluationStatus} = 'EVALUATION_PENDING' then 1 end)`,
      })
      .from(trainingQuizAttempts)
      .innerJoin(trainingQuizzes, eq(trainingQuizAttempts.quizId, trainingQuizzes.id))
      .where(eq(trainingQuizzes.companyId, companyId));

    return {
      totalQuizzes: Number(qStats?.total || 0),
      publishedQuizzes: Number(qStats?.published || 0),
      scheduledQuizzes: Number(qStats?.scheduled || 0),
      activeQuizzes: Number(qStats?.active || 0),
      closedQuizzes: Number(qStats?.closed || 0),
      totalAssignedEmployees: Number(assignStats?.totalAssigned || 0),
      completedAttempts: Number(assignStats?.completed || 0),
      pendingAttempts: Number(assignStats?.pending || 0),
      passedEmployees: Number(attemptStats?.passed || 0),
      failedEmployees: Number(attemptStats?.failed || 0),
      evaluationPending: Number(attemptStats?.evalPending || 0),
    };
  }

  public static async exportQuizResultsToExcel(quizId: string): Promise<Buffer> {
    const quizDetail = await this.getQuizById(quizId, true);
    if (!quizDetail) throw new Error('Quiz not found');

    const { quiz, questions } = quizDetail;

    // Load attempts
    const attempts = await db
      .select({
        attempt: trainingQuizAttempts,
        employeeName: employees.fullName,
        employeeCode: employees.employeeId,
        departmentName: departments.departmentName,
      })
      .from(trainingQuizAttempts)
      .innerJoin(employees, eq(trainingQuizAttempts.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(eq(trainingQuizAttempts.quizId, quizId))
      .orderBy(desc(trainingQuizAttempts.percentageObtained));

    const wb = XLSX.utils.book_new();

    // Sheet 1: Executive Summary
    const summaryData: any[][] = [
      ['ENTERPRISE HRMS - TRAINING QUIZ RESULTS & PERFORMANCE REPORT'],
      ['Generated On', new Date().toLocaleString()],
      ['Quiz Code', quiz.quizCode],
      ['Quiz Title', quiz.title],
      ['Associated Program', quiz.programName || 'Standalone Assessment'],
      ['Total Marks Configured', quiz.totalMarks],
      ['Passing Percentage Required', `${quiz.passingPercentage}%`],
      ['Total Enrolled/Assigned', quiz.assignedCount || 0],
      ['Total Completed Attempts', attempts.length],
      [
        'Passed Participants',
        attempts.filter((a) => a.attempt.isPassed).length,
      ],
      [
        'Failed Participants',
        attempts.filter((a) => !a.attempt.isPassed && a.attempt.evaluationStatus === 'FULLY_EVALUATED')
          .length,
      ],
      [
        'Pending Manual Grading',
        attempts.filter((a) => a.attempt.evaluationStatus === 'EVALUATION_PENDING').length,
      ],
      [],
      ['SUMMARY OF CONFIGURED QUESTIONS'],
      ['#', 'Question Type', 'Question Text', 'Marks', 'Mandatory'],
      ...questions.map((q) => [
        q.displayOrder,
        q.questionType,
        q.questionText,
        q.marks,
        q.isMandatory ? 'YES' : 'NO',
      ]),
    ];

    const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

    // Sheet 2: Participant Results Ledger
    const participantData: any[][] = [
      [
        'Emp Code',
        'Employee Name',
        'Department',
        'Attempt #',
        'Started At',
        'Submitted At',
        'Duration (mins)',
        'Score Obtained',
        'Max Score',
        'Percentage',
        'Evaluation Status',
        'Result',
      ],
      ...attempts.map(({ attempt, employeeName, employeeCode, departmentName }) => [
        employeeCode,
        employeeName,
        departmentName || '-',
        attempt.attemptNumber,
        attempt.startedAt.toISOString().slice(0, 16).replace('T', ' '),
        attempt.submittedAt ? attempt.submittedAt.toISOString().slice(0, 16).replace('T', ' ') : '-',
        Math.round((attempt.durationSeconds || 0) / 60),
        parseFloat(attempt.totalScoreObtained || '0') || 0,
        parseFloat(attempt.maxPossibleScore || '0') || 0,
        `${parseFloat(attempt.percentageObtained || '0') || 0}%`,
        attempt.evaluationStatus,
        attempt.evaluationStatus === 'EVALUATION_PENDING'
          ? 'PENDING EVALUATION'
          : attempt.isPassed
          ? 'PASSED'
          : 'FAILED',
      ]),
    ];

    const wsParticipants = XLSX.utils.aoa_to_sheet(participantData);
    XLSX.utils.book_append_sheet(wb, wsParticipants, 'Participant Ledger');

    return await XLSX.writeBuffer(wb);
  }
}
