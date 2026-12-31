import { and, desc, eq, inArray, isNull, lte, or, sql, asc } from 'drizzle-orm';
import * as XLSX from '../../utils/excelAdapter.ts';
import { db } from '../../db/index.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import {
  surveys,
  surveyQuestions,
  surveyQuestionOptions,
  surveyRecipients,
  surveyResponses,
  surveyAnswers,
  companies,
  departments,
  designations,
  employees,
  locations,
  users,
} from '../../db/schema.ts';
import { logAudit } from '../../middleware/audit.ts';
import { NotificationService } from './notificationService.ts';
import type {
  SurveyCategory,
  SurveyItem,
  SurveyQuestionItem,
  SurveyQuestionInput,
  SurveyQuestionType,
  SurveyStats,
  SurveyStatus,
  SurveyTargetType,
  SurveyAnalyticsResponse,
  SurveyQuestionAnalytics,
  SubmitSurveyInput,
} from '../../types/survey.ts';

function safeIso(d: any): string {
  if (!d) return new Date().toISOString();
  if (d instanceof Date) return d.toISOString();
  const parsed = new Date(d);
  return isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
}

function safeIsoNullable(d: any): string | null {
  if (!d) return null;
  if (d instanceof Date) return d.toISOString();
  const parsed = new Date(d);
  return isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

export interface CreateSurveyInput {
  companyId?: string | null;
  title: string;
  description: string;
  category?: SurveyCategory;
  instructions?: string | null;
  startDate: string | Date;
  closingDate: string | Date;
  isAnonymous?: boolean;
  allowMultipleSubmissions?: boolean;
  allowEditingBeforeClosing?: boolean;
  showResultsToParticipants?: boolean;
  isMandatory?: boolean;
  estimatedMinutes?: number | null;
  targetType?: SurveyTargetType;
  targetCompanies?: string[] | null;
  targetLocations?: string[] | null;
  targetDepartments?: string[] | null;
  targetDesignations?: string[] | null;
  targetEmployeeIds?: string[] | null;
  questions: SurveyQuestionInput[];
  status?: SurveyStatus;
}

export class SurveyService {
  /**
   * Evaluates scheduled surveys that should be activated, and active surveys that should be closed.
   */
  public static async autoProcessLifecycle(): Promise<{ activated: number; closed: number }> {
    try {
      const now = new Date();
      let activated = 0;
      let closed = 0;

      // 1. Activate SCHEDULED surveys where startDate <= now
      const scheduledList = await db
        .select()
        .from(surveys)
        .where(and(eq(surveys.status, 'SCHEDULED'), lte(surveys.startDate, now)));

      for (const s of scheduledList) {
        await db
          .update(surveys)
          .set({
            status: 'ACTIVE',
            publishedAt: now,
            updatedAt: now,
          })
          .where(eq(surveys.id, s.id));

        await this.populateRecipients(s.id);
        await this.sendSurveyNotifications(s.id, 'PUBLISHED');
        activated++;
      }

      // 2. Close ACTIVE surveys where closingDate <= now
      const expiredList = await db
        .select()
        .from(surveys)
        .where(and(eq(surveys.status, 'ACTIVE'), lte(surveys.closingDate, now)));

      for (const s of expiredList) {
        await db
          .update(surveys)
          .set({
            status: 'CLOSED',
            closedAt: now,
            updatedAt: now,
          })
          .where(eq(surveys.id, s.id));

        await this.sendSurveyNotifications(s.id, 'CLOSED');
        closed++;
      }

      return { activated, closed };
    } catch (err) {
      console.error('[SurveyService] Error in autoProcessLifecycle:', err);
      return { activated: 0, closed: 0 };
    }
  }

  /**
   * Scopes and populates eligible employees into survey_recipients.
   */
  public static async populateRecipients(surveyId: string): Promise<number> {
    try {
      const [s] = await db.select().from(surveys).where(eq(surveys.id, surveyId));
      if (!s) return 0;

      const conditions = [
        or(
          eq(employees.status, 'ACTIVE'),
          eq(employees.employmentStatus, 'ACTIVE'),
          eq(employees.employmentStatus, 'CONFIRMED'),
          eq(employees.employmentStatus, 'PROBATION')
        ),
      ];

      if (s.companyId) {
        conditions.push(eq(employees.companyId, s.companyId));
      }

      if (s.targetType === 'MANAGEMENT') {
        const managersQuery = db
          .selectDistinct({ repId: employees.reportingToEmployeeId })
          .from(employees)
          .where(sql`${employees.reportingToEmployeeId} IS NOT NULL`);
        conditions.push(sql`${employees.id} IN (${managersQuery})`);
      } else if (s.targetType !== 'ALL') {
        const targetCompanies: string[] = s.targetCompanies ? JSON.parse(s.targetCompanies) : [];
        const targetLocations: string[] = s.targetLocations ? JSON.parse(s.targetLocations) : [];
        const targetDepartments: string[] = s.targetDepartments ? JSON.parse(s.targetDepartments) : [];
        const targetDesignations: string[] = s.targetDesignations ? JSON.parse(s.targetDesignations) : [];
        const targetEmployeeIds: string[] = s.targetEmployeeIds ? JSON.parse(s.targetEmployeeIds) : [];

        const subConditions: any[] = [];
        if (targetCompanies.length > 0) {
          subConditions.push(inArray(employees.companyId, targetCompanies));
        }
        if (targetLocations.length > 0) {
          subConditions.push(inArray(employees.locationId, targetLocations));
        }
        if (targetDepartments.length > 0) {
          subConditions.push(inArray(employees.departmentId, targetDepartments));
        }
        if (targetDesignations.length > 0) {
          subConditions.push(inArray(employees.designationId, targetDesignations));
        }
        if (targetEmployeeIds.length > 0) {
          subConditions.push(inArray(employees.id, targetEmployeeIds));
        }

        if (subConditions.length > 0) {
          conditions.push(or(...subConditions));
        }
      }

      // Query eligible employees
      const eligibleEmployees = await db
        .select({
          employeeId: employees.id,
          userId: employees.userId,
        })
        .from(employees)
        .where(and(...conditions));

      if (eligibleEmployees.length === 0) {
        await db.update(surveys).set({ totalEligibleCount: 0 }).where(eq(surveys.id, surveyId));
        return 0;
      }

      // Batch insert recipients
      const recipientValues = eligibleEmployees.map((e) => ({
        surveyId,
        employeeId: e.employeeId,
        userId: e.userId || null,
        status: 'PENDING',
      }));

      // Upsert / avoid duplicate primary conflict
      for (const chunk of chunkArray(recipientValues, 200)) {
        await db
          .insert(surveyRecipients)
          .values(chunk)
          .onConflictDoNothing({ target: [surveyRecipients.surveyId, surveyRecipients.employeeId] });
      }

      // Update totalEligibleCount on survey
      const [countResult] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(surveyRecipients)
        .where(eq(surveyRecipients.surveyId, surveyId));

      const totalEligible = countResult?.count || eligibleEmployees.length;

      await db
        .update(surveys)
        .set({
          totalEligibleCount: totalEligible,
          updatedAt: new Date(),
        })
        .where(eq(surveys.id, surveyId));

      return totalEligible;
    } catch (err) {
      console.error('[SurveyService] Error in populateRecipients:', err);
      return 0;
    }
  }

  /**
   * Dispatches notifications for survey events.
   */
  public static async sendSurveyNotifications(
    surveyId: string,
    action: 'PUBLISHED' | 'CLOSING_SOON' | 'CLOSED' | 'REMINDER'
  ): Promise<void> {
    try {
      const [s] = await db.select().from(surveys).where(eq(surveys.id, surveyId));
      if (!s) return;

      const recipients = await db
        .select({
          employeeId: surveyRecipients.employeeId,
          userId: surveyRecipients.userId,
          status: surveyRecipients.status,
        })
        .from(surveyRecipients)
        .where(eq(surveyRecipients.surveyId, surveyId));

      for (const r of recipients) {
        // If reminder or closing soon, skip recipients who already completed the survey
        if ((action === 'CLOSING_SOON' || action === 'REMINDER') && r.status === 'COMPLETED') {
          continue;
        }

        let title = '';
        let message = '';
        let priority: 'LOW' | 'MEDIUM' | 'HIGH' = 'MEDIUM';

        if (action === 'PUBLISHED') {
          title = `New Survey: ${s.title}`;
          message = `You are invited to complete the "${s.title}" survey. Submission is open until ${formatDate(s.closingDate)}.`;
        } else if (action === 'CLOSING_SOON') {
          title = `Survey Closing Soon: ${s.title}`;
          message = `The survey "${s.title}" is closing soon. Please share your feedback before the deadline.`;
          priority = 'HIGH';
        } else if (action === 'CLOSED') {
          title = `Survey Closed: ${s.title}`;
          message = `The survey "${s.title}" is now closed. Thank you to everyone who participated!`;
          priority = 'LOW';
        } else if (action === 'REMINDER') {
          title = `Reminder: Survey Pending - ${s.title}`;
          message = `You have a pending survey "${s.title}". Your input is important to us.`;
          priority = 'HIGH';
        }

        const now = new Date();
        const dedupeSuffix = action === 'REMINDER' ? `_${now.toISOString().slice(0, 10)}` : '';
        const idempotencyKey = `SURVEY_${action}_${s.id}_${r.employeeId}${dedupeSuffix}`;

        try {
          await NotificationService.emitEvent({
            type: `SURVEY_${action}`,
            title,
            message,
            category: 'SURVEY',
            priority,
            sourceModule: 'COMMUNICATION',
            actionUrl: `/notifications?tab=surveys&surveyId=${s.id}`,
            companyId: s.companyId || undefined,
            idempotencyKey,
            recipient: {
              employeeId: r.employeeId,
              userId: r.userId || undefined,
            },
          });
        } catch (notifErr) {
          // Non-blocking notification emission
        }
      }

      if (action === 'REMINDER') {
        await db
          .update(surveyRecipients)
          .set({ reminderSentAt: new Date() })
          .where(and(eq(surveyRecipients.surveyId, surveyId), sql`${surveyRecipients.status} != 'COMPLETED'`));
      }
    } catch (err) {
      console.error('[SurveyService] Error in sendSurveyNotifications:', err);
    }
  }

  /**
   * Returns executive KPIs for surveys dashboard.
   */
  public static async getStats(companyId?: string | null): Promise<SurveyStats> {
    await this.autoProcessLifecycle();

    const conditions: any[] = [];
    if (companyId) {
      conditions.push(or(eq(surveys.companyId, companyId), isNull(surveys.companyId)));
    }

    const allSurveys = await db
      .select({
        id: surveys.id,
        status: surveys.status,
        totalEligibleCount: surveys.totalEligibleCount,
        totalResponsesCount: surveys.totalResponsesCount,
      })
      .from(surveys)
      .where(conditions.length > 0 ? and(...conditions) : undefined);

    let draftCount = 0;
    let scheduledCount = 0;
    let activeCount = 0;
    let closedCount = 0;
    let archivedCount = 0;
    let totalEligibleParticipants = 0;
    let totalResponsesReceived = 0;

    for (const s of allSurveys) {
      if (s.status === 'DRAFT') draftCount++;
      else if (s.status === 'SCHEDULED') scheduledCount++;
      else if (s.status === 'ACTIVE') activeCount++;
      else if (s.status === 'CLOSED') closedCount++;
      else if (s.status === 'ARCHIVED') archivedCount++;

      totalEligibleParticipants += s.totalEligibleCount || 0;
      totalResponsesReceived += s.totalResponsesCount || 0;
    }

    const overallParticipationRate =
      totalEligibleParticipants > 0
        ? Math.round((totalResponsesReceived / totalEligibleParticipants) * 100)
        : 0;

    return {
      totalSurveys: allSurveys.length,
      draftCount,
      scheduledCount,
      activeCount,
      closedCount,
      archivedCount,
      totalEligibleParticipants,
      totalResponsesReceived,
      overallParticipationRate,
    };
  }

  /**
   * Retrieves surveys list with filters for admin management.
   */
  public static async getSurveys(params: {
    companyId?: string | null;
    status?: string | null;
    category?: string | null;
    search?: string | null;
  }): Promise<SurveyItem[]> {
    await this.autoProcessLifecycle();

    const conditions: any[] = [];

    if (params.companyId) {
      conditions.push(or(eq(surveys.companyId, params.companyId), isNull(surveys.companyId)));
    }
    if (params.status && params.status !== 'ALL') {
      conditions.push(eq(surveys.status, params.status));
    }
    if (params.category && params.category !== 'ALL') {
      conditions.push(eq(surveys.category, params.category));
    }
    if (params.search && params.search.trim()) {
      const q = `%${params.search.trim().toLowerCase()}%`;
      conditions.push(
        or(sql`LOWER(${surveys.title}) LIKE ${q}`, sql`LOWER(${surveys.description}) LIKE ${q}`)
      );
    }

    const list = await db
      .select({
        survey: surveys,
        companyName: companies.companyName,
      })
      .from(surveys)
      .leftJoin(companies, eq(surveys.companyId, companies.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(surveys.createdAt));

    // Get question counts per survey
    const questionCounts = await db
      .select({
        surveyId: surveyQuestions.surveyId,
        count: sql<number>`count(*)::int`,
      })
      .from(surveyQuestions)
      .groupBy(surveyQuestions.surveyId);

    const qCountMap = new Map<string, number>();
    questionCounts.forEach((q) => qCountMap.set(q.surveyId, q.count));

    return list.map(({ survey, companyName }) => {
      const eligible = survey.totalEligibleCount || 0;
      const responses = survey.totalResponsesCount || 0;
      const pct = eligible > 0 ? Math.round((responses / eligible) * 100) : 0;

      return {
        id: survey.id,
        companyId: survey.companyId,
        companyName: companyName || undefined,
        title: survey.title,
        description: survey.description,
        category: survey.category as SurveyCategory,
        instructions: survey.instructions,
        status: survey.status as SurveyStatus,
        startDate: safeIso(survey.startDate),
        closingDate: safeIso(survey.closingDate),
        isAnonymous: Boolean(survey.isAnonymous),
        allowMultipleSubmissions: Boolean(survey.allowMultipleSubmissions),
        allowEditingBeforeClosing: Boolean(survey.allowEditingBeforeClosing),
        showResultsToParticipants: Boolean(survey.showResultsToParticipants),
        isMandatory: Boolean(survey.isMandatory),
        estimatedMinutes: survey.estimatedMinutes,
        targetType: survey.targetType as SurveyTargetType,
        targetCompanies: survey.targetCompanies ? JSON.parse(survey.targetCompanies) : null,
        targetLocations: survey.targetLocations ? JSON.parse(survey.targetLocations) : null,
        targetDepartments: survey.targetDepartments ? JSON.parse(survey.targetDepartments) : null,
        targetDesignations: survey.targetDesignations ? JSON.parse(survey.targetDesignations) : null,
        targetEmployeeIds: survey.targetEmployeeIds ? JSON.parse(survey.targetEmployeeIds) : null,
        totalEligibleCount: eligible,
        totalResponsesCount: responses,
        participationPercentage: pct,
        questionsCount: qCountMap.get(survey.id) || 0,
        createdBy: survey.createdBy,
        publishedAt: safeIsoNullable(survey.publishedAt),
        closedAt: safeIsoNullable(survey.closedAt),
        archivedAt: safeIsoNullable(survey.archivedAt),
        createdAt: safeIso(survey.createdAt),
        updatedAt: safeIso(survey.updatedAt),
      };
    });
  }

  /**
   * Retrieves single survey by ID with full questions, options, and optionally recipient draft answers.
   */
  public static async getSurveyById(
    surveyId: string,
    employeeId?: string | null
  ): Promise<SurveyItem | null> {
    await this.autoProcessLifecycle();

    const [record] = await db
      .select({
        survey: surveys,
        companyName: companies.companyName,
      })
      .from(surveys)
      .leftJoin(companies, eq(surveys.companyId, companies.id))
      .where(eq(surveys.id, surveyId));

    if (!record) return null;
    const { survey, companyName } = record;

    // Fetch questions ordered by displayOrder
    const questionsList = await db
      .select()
      .from(surveyQuestions)
      .where(eq(surveyQuestions.surveyId, surveyId))
      .orderBy(asc(surveyQuestions.displayOrder));

    // Fetch options for all questions
    const optionsList = await db
      .select()
      .from(surveyQuestionOptions)
      .where(eq(surveyQuestionOptions.surveyId, surveyId))
      .orderBy(asc(surveyQuestionOptions.displayOrder));

    const optionsMap = new Map<string, any[]>();
    for (const opt of optionsList) {
      const arr = optionsMap.get(opt.questionId) || [];
      arr.push({
        id: opt.id,
        questionId: opt.questionId,
        surveyId: opt.surveyId,
        optionText: opt.optionText,
        displayOrder: opt.displayOrder,
      });
      optionsMap.set(opt.questionId, arr);
    }

    const structuredQuestions: SurveyQuestionItem[] = questionsList.map((q) => ({
      id: q.id,
      surveyId: q.surveyId,
      questionText: q.questionText,
      questionType: q.questionType as SurveyQuestionType,
      description: q.description,
      isRequired: Boolean(q.isRequired),
      displayOrder: q.displayOrder,
      config: q.config as any,
      options: optionsMap.get(q.id) || [],
    }));

    // Recipient specific status if employeeId provided
    let recipientStatus: any = undefined;
    let startedAt: string | null = null;
    let completedAt: string | null = null;
    let draftAnswers: any = null;

    if (employeeId) {
      const [r] = await db
        .select()
        .from(surveyRecipients)
        .where(
          and(eq(surveyRecipients.surveyId, surveyId), eq(surveyRecipients.employeeId, employeeId))
        );
      if (r) {
        recipientStatus = r.status;
        startedAt = safeIsoNullable(r.startedAt);
        completedAt = safeIsoNullable(r.completedAt);
        draftAnswers = r.draftAnswers;
      }
    }

    const eligible = survey.totalEligibleCount || 0;
    const responses = survey.totalResponsesCount || 0;
    const pct = eligible > 0 ? Math.round((responses / eligible) * 100) : 0;

    return {
      id: survey.id,
      companyId: survey.companyId,
      companyName: companyName || undefined,
      title: survey.title,
      description: survey.description,
      category: survey.category as SurveyCategory,
      instructions: survey.instructions,
      status: survey.status as SurveyStatus,
      startDate: safeIso(survey.startDate),
      closingDate: safeIso(survey.closingDate),
      isAnonymous: Boolean(survey.isAnonymous),
      allowMultipleSubmissions: Boolean(survey.allowMultipleSubmissions),
      allowEditingBeforeClosing: Boolean(survey.allowEditingBeforeClosing),
      showResultsToParticipants: Boolean(survey.showResultsToParticipants),
      isMandatory: Boolean(survey.isMandatory),
      estimatedMinutes: survey.estimatedMinutes,
      targetType: survey.targetType as SurveyTargetType,
      targetCompanies: survey.targetCompanies ? JSON.parse(survey.targetCompanies) : null,
      targetLocations: survey.targetLocations ? JSON.parse(survey.targetLocations) : null,
      targetDepartments: survey.targetDepartments ? JSON.parse(survey.targetDepartments) : null,
      targetDesignations: survey.targetDesignations ? JSON.parse(survey.targetDesignations) : null,
      targetEmployeeIds: survey.targetEmployeeIds ? JSON.parse(survey.targetEmployeeIds) : null,
      totalEligibleCount: eligible,
      totalResponsesCount: responses,
      participationPercentage: pct,
      questionsCount: structuredQuestions.length,
      questions: structuredQuestions,
      recipientStatus,
      startedAt,
      completedAt,
      draftAnswers,
      createdBy: survey.createdBy,
      publishedAt: safeIsoNullable(survey.publishedAt),
      closedAt: safeIsoNullable(survey.closedAt),
      archivedAt: safeIsoNullable(survey.archivedAt),
      createdAt: safeIso(survey.createdAt),
      updatedAt: safeIso(survey.updatedAt),
    };
  }

  /**
   * Retrieves surveys assigned to an employee for Self-Service.
   */
  public static async getMySurveys(employeeId: string): Promise<SurveyItem[]> {
    await this.autoProcessLifecycle();

    const recipientRows = await db
      .select({
        recipient: surveyRecipients,
        survey: surveys,
        companyName: companies.companyName,
      })
      .from(surveyRecipients)
      .innerJoin(surveys, eq(surveyRecipients.surveyId, surveys.id))
      .leftJoin(companies, eq(surveys.companyId, companies.id))
      .where(eq(surveyRecipients.employeeId, employeeId))
      .orderBy(desc(surveys.startDate));

    // Also count questions
    const questionCounts = await db
      .select({
        surveyId: surveyQuestions.surveyId,
        count: sql<number>`count(*)::int`,
      })
      .from(surveyQuestions)
      .groupBy(surveyQuestions.surveyId);

    const qCountMap = new Map<string, number>();
    questionCounts.forEach((q) => qCountMap.set(q.surveyId, q.count));

    return recipientRows.map(({ recipient, survey, companyName }) => ({
      id: survey.id,
      companyId: survey.companyId,
      companyName: companyName || undefined,
      title: survey.title,
      description: survey.description,
      category: survey.category as SurveyCategory,
      instructions: survey.instructions,
      status: survey.status as SurveyStatus,
      startDate: safeIso(survey.startDate),
      closingDate: safeIso(survey.closingDate),
      isAnonymous: Boolean(survey.isAnonymous),
      allowMultipleSubmissions: Boolean(survey.allowMultipleSubmissions),
      allowEditingBeforeClosing: Boolean(survey.allowEditingBeforeClosing),
      showResultsToParticipants: Boolean(survey.showResultsToParticipants),
      isMandatory: Boolean(survey.isMandatory),
      estimatedMinutes: survey.estimatedMinutes,
      targetType: survey.targetType as SurveyTargetType,
      totalEligibleCount: survey.totalEligibleCount,
      totalResponsesCount: survey.totalResponsesCount,
      questionsCount: qCountMap.get(survey.id) || 0,
      recipientStatus: recipient.status as any,
      startedAt: safeIsoNullable(recipient.startedAt),
      completedAt: safeIsoNullable(recipient.completedAt),
      draftAnswers: recipient.draftAnswers as any,
      createdAt: safeIso(survey.createdAt),
      updatedAt: safeIso(survey.updatedAt),
    }));
  }

  /**
   * Creates a new survey with questions and options.
   */
  public static async createSurvey(
    input: CreateSurveyInput,
    userId?: string,
    ipAddress?: string
  ): Promise<SurveyItem> {
    if (!input.title || !input.title.trim()) {
      throw new Error('Survey title is required.');
    }
    if (!input.startDate || !input.closingDate) {
      throw new Error('Start date and closing date are required.');
    }
    const start = new Date(input.startDate);
    const close = new Date(input.closingDate);
    if (close <= start) {
      throw new Error('Closing date must be after the start date.');
    }

    if (!input.questions || input.questions.length === 0) {
      throw new Error('At least one survey question is required.');
    }

    // Determine initial status
    let initialStatus: SurveyStatus = input.status || 'DRAFT';
    const now = new Date();

    if (initialStatus === 'ACTIVE' && start > now) {
      initialStatus = 'SCHEDULED';
    }

    const [created] = await db
      .insert(surveys)
      .values({
        companyId: input.companyId || null,
        title: input.title.trim(),
        description: input.description?.trim() || '',
        category: input.category || 'GENERAL_FEEDBACK',
        instructions: input.instructions?.trim() || null,
        status: initialStatus,
        startDate: start,
        closingDate: close,
        isAnonymous: input.isAnonymous ?? true,
        allowMultipleSubmissions: input.allowMultipleSubmissions ?? false,
        allowEditingBeforeClosing: input.allowEditingBeforeClosing ?? false,
        showResultsToParticipants: input.showResultsToParticipants ?? true,
        isMandatory: input.isMandatory ?? false,
        estimatedMinutes: input.estimatedMinutes ?? 5,
        targetType: input.targetType || 'ALL',
        targetCompanies: input.targetCompanies ? JSON.stringify(input.targetCompanies) : null,
        targetLocations: input.targetLocations ? JSON.stringify(input.targetLocations) : null,
        targetDepartments: input.targetDepartments ? JSON.stringify(input.targetDepartments) : null,
        targetDesignations: input.targetDesignations ? JSON.stringify(input.targetDesignations) : null,
        targetEmployeeIds: input.targetEmployeeIds ? JSON.stringify(input.targetEmployeeIds) : null,
        totalEligibleCount: 0,
        totalResponsesCount: 0,
        createdBy: userId || null,
        publishedBy: initialStatus === 'ACTIVE' ? userId || null : null,
        publishedAt: initialStatus === 'ACTIVE' ? now : null,
      })
      .returning();

    // Insert questions and options
    for (let i = 0; i < input.questions.length; i++) {
      const q = input.questions[i];
      const [insertedQ] = await db
        .insert(surveyQuestions)
        .values({
          surveyId: created.id,
          questionText: q.questionText.trim(),
          questionType: q.questionType,
          description: q.description?.trim() || null,
          isRequired: q.isRequired ?? true,
          displayOrder: q.displayOrder ?? i + 1,
          config: q.config || null,
        })
        .returning();

      // Options for choice questions
      if (
        (q.questionType === 'SINGLE_CHOICE' ||
          q.questionType === 'MULTIPLE_CHOICE' ||
          q.questionType === 'YES_NO' ||
          q.questionType === 'AGREEMENT_SCALE') &&
        q.options &&
        q.options.length > 0
      ) {
        for (let j = 0; j < q.options.length; j++) {
          const opt = q.options[j];
          const text = typeof opt === 'string' ? opt : opt.optionText;
          if (text && text.trim()) {
            await db.insert(surveyQuestionOptions).values({
              questionId: insertedQ.id,
              surveyId: created.id,
              optionText: text.trim(),
              displayOrder: j + 1,
            });
          }
        }
      }
    }

    // If published/active immediately, populate recipients and send notifications
    if (initialStatus === 'ACTIVE') {
      await this.populateRecipients(created.id);
      await this.sendSurveyNotifications(created.id, 'PUBLISHED');
    }

    if (userId) {
      await logAudit({
        userId,
        action: 'SURVEY_CREATED',
        module: 'Notifications & Communication',
        tableName: 'surveys',
        recordId: created.id,
        newState: created,
        ipAddress,
      });
    }

    return (await this.getSurveyById(created.id))!;
  }

  /**
   * Updates an existing survey and questions if in draft/scheduled status.
   */
  public static async updateSurvey(
    surveyId: string,
    input: Partial<CreateSurveyInput>,
    userId?: string,
    ipAddress?: string
  ): Promise<SurveyItem> {
    const [existing] = await db.select().from(surveys).where(eq(surveys.id, surveyId));
    if (!existing) throw new Error('Survey not found.');

    const now = new Date();
    const updateData: any = { updatedAt: now };

    if (input.title !== undefined) updateData.title = input.title.trim();
    if (input.description !== undefined) updateData.description = input.description.trim();
    if (input.category !== undefined) updateData.category = input.category;
    if (input.instructions !== undefined) updateData.instructions = input.instructions?.trim() || null;
    if (input.startDate !== undefined) updateData.startDate = new Date(input.startDate);
    if (input.closingDate !== undefined) updateData.closingDate = new Date(input.closingDate);
    if (input.isAnonymous !== undefined) updateData.isAnonymous = input.isAnonymous;
    if (input.allowMultipleSubmissions !== undefined)
      updateData.allowMultipleSubmissions = input.allowMultipleSubmissions;
    if (input.allowEditingBeforeClosing !== undefined)
      updateData.allowEditingBeforeClosing = input.allowEditingBeforeClosing;
    if (input.showResultsToParticipants !== undefined)
      updateData.showResultsToParticipants = input.showResultsToParticipants;
    if (input.isMandatory !== undefined) updateData.isMandatory = input.isMandatory;
    if (input.estimatedMinutes !== undefined) updateData.estimatedMinutes = input.estimatedMinutes;
    if (input.targetType !== undefined) updateData.targetType = input.targetType;
    if (input.targetCompanies !== undefined)
      updateData.targetCompanies = input.targetCompanies ? JSON.stringify(input.targetCompanies) : null;
    if (input.targetLocations !== undefined)
      updateData.targetLocations = input.targetLocations ? JSON.stringify(input.targetLocations) : null;
    if (input.targetDepartments !== undefined)
      updateData.targetDepartments = input.targetDepartments ? JSON.stringify(input.targetDepartments) : null;
    if (input.targetDesignations !== undefined)
      updateData.targetDesignations = input.targetDesignations ? JSON.stringify(input.targetDesignations) : null;
    if (input.targetEmployeeIds !== undefined)
      updateData.targetEmployeeIds = input.targetEmployeeIds ? JSON.stringify(input.targetEmployeeIds) : null;

    let transitioningToActive = false;
    if (input.status !== undefined && input.status !== existing.status) {
      updateData.status = input.status;
      if (input.status === 'ACTIVE' && existing.status !== 'ACTIVE') {
        transitioningToActive = true;
        updateData.publishedAt = now;
        updateData.publishedBy = userId || null;
      }
    }

    const [updated] = await db
      .update(surveys)
      .set(updateData)
      .where(eq(surveys.id, surveyId))
      .returning();

    // If survey is in DRAFT or SCHEDULED, questions can be updated
    if ((existing.status === 'DRAFT' || existing.status === 'SCHEDULED') && input.questions) {
      // Delete old questions (cascades options)
      await db.delete(surveyQuestions).where(eq(surveyQuestions.surveyId, surveyId));

      for (let i = 0; i < input.questions.length; i++) {
        const q = input.questions[i];
        const [insertedQ] = await db
          .insert(surveyQuestions)
          .values({
            surveyId,
            questionText: q.questionText.trim(),
            questionType: q.questionType,
            description: q.description?.trim() || null,
            isRequired: q.isRequired ?? true,
            displayOrder: q.displayOrder ?? i + 1,
            config: q.config || null,
          })
          .returning();

        if (q.options && q.options.length > 0) {
          for (let j = 0; j < q.options.length; j++) {
            const opt = q.options[j];
            const text = typeof opt === 'string' ? opt : opt.optionText;
            if (text && text.trim()) {
              await db.insert(surveyQuestionOptions).values({
                questionId: insertedQ.id,
                surveyId,
                optionText: text.trim(),
                displayOrder: j + 1,
              });
            }
          }
        }
      }
    }

    if (transitioningToActive) {
      await this.populateRecipients(surveyId);
      await this.sendSurveyNotifications(surveyId, 'PUBLISHED');
    }

    if (userId) {
      await logAudit({
        userId,
        action: 'SURVEY_UPDATED',
        module: 'Notifications & Communication',
        tableName: 'surveys',
        recordId: surveyId,
        previousState: existing,
        newState: updated,
        ipAddress,
      });
    }

    return (await this.getSurveyById(surveyId))!;
  }

  /**
   * Transitions a survey to ACTIVE.
   */
  public static async publishSurvey(
    surveyId: string,
    userId?: string,
    ipAddress?: string
  ): Promise<SurveyItem> {
    const [survey] = await db.select().from(surveys).where(eq(surveys.id, surveyId));
    if (!survey) throw new Error('Survey not found.');

    const questions = await db
      .select()
      .from(surveyQuestions)
      .where(eq(surveyQuestions.surveyId, surveyId));

    if (questions.length === 0) {
      throw new Error('A survey must contain at least one question before publishing.');
    }

    const now = new Date();
    let newStatus: SurveyStatus = 'ACTIVE';
    if (new Date(survey.startDate) > now) {
      newStatus = 'SCHEDULED';
    }

    const [updated] = await db
      .update(surveys)
      .set({
        status: newStatus,
        publishedBy: userId || null,
        publishedAt: newStatus === 'ACTIVE' ? now : null,
        updatedAt: now,
      })
      .where(eq(surveys.id, surveyId))
      .returning();

    if (newStatus === 'ACTIVE') {
      await this.populateRecipients(surveyId);
      await this.sendSurveyNotifications(surveyId, 'PUBLISHED');
    }

    if (userId) {
      await logAudit({
        userId,
        action: newStatus === 'ACTIVE' ? 'SURVEY_PUBLISHED' : 'SURVEY_SCHEDULED',
        module: 'Notifications & Communication',
        tableName: 'surveys',
        recordId: surveyId,
        newState: updated,
        ipAddress,
      });
    }

    return (await this.getSurveyById(surveyId))!;
  }

  /**
   * Closes an active survey.
   */
  public static async closeSurvey(
    surveyId: string,
    userId?: string,
    ipAddress?: string
  ): Promise<SurveyItem> {
    const [existing] = await db.select().from(surveys).where(eq(surveys.id, surveyId));
    if (!existing) throw new Error('Survey not found.');

    const now = new Date();
    const [updated] = await db
      .update(surveys)
      .set({
        status: 'CLOSED',
        closedBy: userId || null,
        closedAt: now,
        updatedAt: now,
      })
      .where(eq(surveys.id, surveyId))
      .returning();

    await this.sendSurveyNotifications(surveyId, 'CLOSED');

    if (userId) {
      await logAudit({
        userId,
        action: 'SURVEY_CLOSED',
        module: 'Notifications & Communication',
        tableName: 'surveys',
        recordId: surveyId,
        previousState: existing,
        newState: updated,
        ipAddress,
      });
    }

    return (await this.getSurveyById(surveyId))!;
  }

  /**
   * Safely archives a survey.
   */
  public static async archiveSurvey(
    surveyId: string,
    userId?: string,
    ipAddress?: string
  ): Promise<SurveyItem> {
    const [existing] = await db.select().from(surveys).where(eq(surveys.id, surveyId));
    if (!existing) throw new Error('Survey not found.');

    const now = new Date();
    const [updated] = await db
      .update(surveys)
      .set({
        status: 'ARCHIVED',
        archivedBy: userId || null,
        archivedAt: now,
        updatedAt: now,
      })
      .where(eq(surveys.id, surveyId))
      .returning();

    if (userId) {
      await logAudit({
        userId,
        action: 'SURVEY_ARCHIVED',
        module: 'Notifications & Communication',
        tableName: 'surveys',
        recordId: surveyId,
        previousState: existing,
        newState: updated,
        ipAddress,
      });
    }

    return (await this.getSurveyById(surveyId))!;
  }

  /**
   * Deletes a draft survey or safely archives a published/closed survey.
   */
  public static async deleteSurvey(
    surveyId: string,
    userId?: string,
    ipAddress?: string
  ): Promise<{ success: boolean; action: 'DELETED' | 'ARCHIVED'; message: string }> {
    const [existing] = await db.select().from(surveys).where(eq(surveys.id, surveyId));
    if (!existing) throw new Error('Survey not found.');

    if (existing.status === 'DRAFT') {
      await db.delete(surveys).where(eq(surveys.id, surveyId));
      if (userId) {
        await logAudit({
          userId,
          action: 'SURVEY_DELETED',
          module: 'Notifications & Communication',
          tableName: 'surveys',
          recordId: surveyId,
          previousState: existing,
          ipAddress,
        });
      }
      return { success: true, action: 'DELETED', message: 'Draft survey deleted successfully.' };
    } else {
      await this.archiveSurvey(surveyId, userId, ipAddress);
      return {
        success: true,
        action: 'ARCHIVED',
        message: 'Survey has been archived to preserve historical responses and audit logs.',
      };
    }
  }

  /**
   * Saves a participant's draft answers without submitting.
   */
  public static async saveDraft(
    surveyId: string,
    employeeId: string,
    userId?: string,
    draftAnswers?: Record<string, any>
  ): Promise<{ success: boolean; message: string }> {
    const [survey] = await db.select().from(surveys).where(eq(surveys.id, surveyId));
    if (!survey) throw new Error('Survey not found.');
    if (survey.status !== 'ACTIVE') {
      throw new Error(`Survey is currently ${survey.status.toLowerCase()} and cannot accept drafts.`);
    }

    const [recipient] = await db
      .select()
      .from(surveyRecipients)
      .where(
        and(eq(surveyRecipients.surveyId, surveyId), eq(surveyRecipients.employeeId, employeeId))
      );

    if (!recipient) {
      throw new Error('You are not in the assigned audience for this survey.');
    }
    if (recipient.status === 'COMPLETED' && !survey.allowEditingBeforeClosing) {
      throw new Error('You have already submitted this survey.');
    }

    const now = new Date();
    await db
      .update(surveyRecipients)
      .set({
        status: 'IN_PROGRESS',
        startedAt: recipient.startedAt || now,
        draftAnswers: draftAnswers || null,
        updatedAt: now,
      })
      .where(eq(surveyRecipients.id, recipient.id));

    return { success: true, message: 'Draft answers saved successfully.' };
  }

  /**
   * Submits a survey response with server-side validation and transaction safety.
   */
  public static async submitSurvey(
    surveyId: string,
    employeeId: string,
    userId?: string,
    ipAddress?: string,
    input?: SubmitSurveyInput
  ): Promise<{ success: boolean; message: string }> {
    if (!input || !input.answers || !Array.isArray(input.answers)) {
      throw new Error('Answers are required for submission.');
    }

    // 1. Verify survey status
    const [survey] = await db.select().from(surveys).where(eq(surveys.id, surveyId));
    if (!survey) throw new Error('Survey not found.');

    const now = new Date();
    if (survey.status !== 'ACTIVE') {
      throw new Error(`This survey is ${survey.status.toLowerCase()} and cannot accept responses.`);
    }
    if (now < survey.startDate) {
      throw new Error('This survey has not opened for responses yet.');
    }
    if (now > survey.closingDate) {
      throw new Error('This survey has closed.');
    }

    // 2. Verify recipient eligibility and duplicate submissions
    const [recipient] = await db
      .select()
      .from(surveyRecipients)
      .where(
        and(eq(surveyRecipients.surveyId, surveyId), eq(surveyRecipients.employeeId, employeeId))
      );

    if (!recipient) {
      throw new Error('You are not in the assigned audience for this survey.');
    }

    if (
      recipient.status === 'COMPLETED' &&
      !survey.allowMultipleSubmissions &&
      !survey.allowEditingBeforeClosing
    ) {
      throw new Error('You have already submitted this survey.');
    }

    // 3. Load questions and validate required answers
    const questionsList = await db
      .select()
      .from(surveyQuestions)
      .where(eq(surveyQuestions.surveyId, surveyId));

    const answerMap = new Map<string, any>();
    input.answers.forEach((a) => answerMap.set(a.questionId, a));

    for (const q of questionsList) {
      const ans = answerMap.get(q.id);
      if (q.isRequired) {
        if (!ans) {
          throw new Error(`Question "${q.questionText}" is required.`);
        }
        if (
          q.questionType === 'SINGLE_CHOICE' ||
          q.questionType === 'YES_NO' ||
          q.questionType === 'AGREEMENT_SCALE'
        ) {
          if (!ans.selectedOptionIds || ans.selectedOptionIds.length === 0) {
            throw new Error(`Question "${q.questionText}" requires an option selection.`);
          }
        } else if (q.questionType === 'MULTIPLE_CHOICE') {
          if (!ans.selectedOptionIds || ans.selectedOptionIds.length === 0) {
            throw new Error(`Question "${q.questionText}" requires at least one selection.`);
          }
        } else if (q.questionType === 'RATING_SCALE') {
          if (ans.numericRating === undefined || ans.numericRating === null) {
            throw new Error(`Question "${q.questionText}" requires a numerical rating.`);
          }
        } else if (q.questionType === 'TEXT_RESPONSE' || q.questionType === 'SHORT_ANSWER') {
          if (!ans.textAnswer || !ans.textAnswer.trim()) {
            throw new Error(`Question "${q.questionText}" requires a written answer.`);
          }
        }
      }
    }

    // 4. Execute atomic transaction
    await db.transaction(async (tx) => {
      // Step A: Insert response header
      // STRICT PRIVACY: If anonymous, NEVER associate employeeId, userId, or ipAddress in survey_responses!
      const [responseRecord] = await tx
        .insert(surveyResponses)
        .values({
          surveyId,
          employeeId: survey.isAnonymous ? null : employeeId,
          userId: survey.isAnonymous ? null : userId || null,
          ipAddress: survey.isAnonymous ? null : ipAddress || null,
          submittedAt: now,
        })
        .returning();

      // Step B: Insert individual answers
      for (const ans of input.answers) {
        await tx.insert(surveyAnswers).values({
          responseId: responseRecord.id,
          surveyId,
          questionId: ans.questionId,
          selectedOptionIds: ans.selectedOptionIds || null,
          numericRating: ans.numericRating !== undefined ? ans.numericRating : null,
          textAnswer: ans.textAnswer ? ans.textAnswer.trim() : null,
        });
      }

      // Step C: Update recipient status
      await tx
        .update(surveyRecipients)
        .set({
          status: 'COMPLETED',
          completedAt: now,
          draftAnswers: null,
          updatedAt: now,
        })
        .where(eq(surveyRecipients.id, recipient.id));

      // Step D: Increment total responses count on survey
      await tx
        .update(surveys)
        .set({
          totalResponsesCount: sql`${surveys.totalResponsesCount} + 1`,
          updatedAt: now,
        })
        .where(eq(surveys.id, surveyId));
    });

    return { success: true, message: 'Survey response submitted successfully. Thank you for your feedback!' };
  }

  /**
   * Computes analytics and aggregated results for each question in a survey.
   */
  public static async getAnalytics(
    surveyId: string,
    canViewIdentified: boolean = false
  ): Promise<SurveyAnalyticsResponse> {
    const survey = await this.getSurveyById(surveyId);
    if (!survey) throw new Error('Survey not found.');

    const totalEligible = survey.totalEligibleCount || 0;
    const totalResponses = survey.totalResponsesCount || 0;
    const participationPercentage =
      totalEligible > 0 ? Math.round((totalResponses / totalEligible) * 100) : 0;

    const questionsAnalytics: SurveyQuestionAnalytics[] = [];

    for (const q of survey.questions || []) {
      const qAnswers = await db
        .select({
          answer: surveyAnswers,
          response: surveyResponses,
          empCode: employees.employeeId,
          empName: employees.fullName,
          deptName: departments.departmentName,
        })
        .from(surveyAnswers)
        .innerJoin(surveyResponses, eq(surveyAnswers.responseId, surveyResponses.id))
        .leftJoin(employees, eq(surveyResponses.employeeId, employees.id))
        .leftJoin(departments, eq(employees.departmentId, departments.id))
        .where(and(eq(surveyAnswers.surveyId, surveyId), eq(surveyAnswers.questionId, q.id)));

      const totalAnswers = qAnswers.length;

      if (
        q.questionType === 'SINGLE_CHOICE' ||
        q.questionType === 'MULTIPLE_CHOICE' ||
        q.questionType === 'YES_NO' ||
        q.questionType === 'AGREEMENT_SCALE'
      ) {
        const optionCounts = new Map<string, number>();
        q.options?.forEach((opt) => optionCounts.set(opt.id, 0));

        let totalPicks = 0;
        for (const a of qAnswers) {
          const selected = a.answer.selectedOptionIds as string[];
          if (Array.isArray(selected)) {
            for (const optId of selected) {
              optionCounts.set(optId, (optionCounts.get(optId) || 0) + 1);
              totalPicks++;
            }
          }
        }

        const optionsBreakdown = (q.options || []).map((opt) => {
          const count = optionCounts.get(opt.id) || 0;
          const percentage = totalPicks > 0 ? Math.round((count / totalPicks) * 100) : 0;
          return {
            optionId: opt.id,
            optionText: opt.optionText,
            count,
            percentage,
          };
        });

        questionsAnalytics.push({
          questionId: q.id,
          questionText: q.questionText,
          questionType: q.questionType,
          isRequired: q.isRequired,
          totalAnswers,
          optionsBreakdown,
        });
      } else if (q.questionType === 'RATING_SCALE') {
        const ratings = qAnswers
          .map((a) => a.answer.numericRating)
          .filter((r): r is number => r !== null && r !== undefined);

        let averageRating = 0;
        let minRating = 0;
        let maxRating = 0;

        if (ratings.length > 0) {
          const sum = ratings.reduce((acc, curr) => acc + curr, 0);
          averageRating = Number((sum / ratings.length).toFixed(1));
          minRating = Math.min(...ratings);
          maxRating = Math.max(...ratings);
        }

        const ratingDistMap = new Map<number, number>();
        ratings.forEach((r) => ratingDistMap.set(r, (ratingDistMap.get(r) || 0) + 1));

        const minConfig = q.config?.minRating || 1;
        const maxConfig = q.config?.maxRating || 5;
        const ratingDistribution = [];

        for (let r = minConfig; r <= maxConfig; r++) {
          const count = ratingDistMap.get(r) || 0;
          const percentage = ratings.length > 0 ? Math.round((count / ratings.length) * 100) : 0;
          ratingDistribution.push({ rating: r, count, percentage });
        }

        questionsAnalytics.push({
          questionId: q.id,
          questionText: q.questionText,
          questionType: q.questionType,
          isRequired: q.isRequired,
          totalAnswers,
          averageRating,
          minRating,
          maxRating,
          ratingDistribution,
        });
      } else if (q.questionType === 'TEXT_RESPONSE' || q.questionType === 'SHORT_ANSWER') {
        const textResponses = qAnswers
          .filter((a) => a.answer.textAnswer && a.answer.textAnswer.trim().length > 0)
          .map((a) => ({
            text: a.answer.textAnswer!,
            submittedAt: safeIso(a.response.submittedAt),
            // Privacy protection: Only show employee identification if identified survey AND user has permission
            employeeName: !survey.isAnonymous && canViewIdentified ? a.empName : null,
            employeeCode: !survey.isAnonymous && canViewIdentified ? a.empCode : null,
            departmentName: !survey.isAnonymous && canViewIdentified ? a.deptName : null,
          }));

        questionsAnalytics.push({
          questionId: q.id,
          questionText: q.questionText,
          questionType: q.questionType,
          isRequired: q.isRequired,
          totalAnswers,
          textResponses,
        });
      }
    }

    return {
      survey,
      totalEligible,
      totalResponses,
      participationPercentage,
      questionsAnalytics,
    };
  }

  /**
   * Generates a multi-sheet Excel (.xlsx) report for survey results.
   */
  public static async exportSurveyToExcel(
    surveyId: string,
    canViewIdentified: boolean = false
  ): Promise<Buffer> {
    const analytics = await this.getAnalytics(surveyId, canViewIdentified);
    const { survey } = analytics;

    const wb = XLSX.utils.book_new();

    // Sheet 1: Executive Summary
    const summaryData: any[][] = [
      ['SURVEY EXECUTIVE SUMMARY & AUDIT OVERVIEW'],
      [],
      ['Survey Title', survey.title],
      ['Description', survey.description],
      ['Category', survey.category],
      ['Status', survey.status],
      ['Response Mode', survey.isAnonymous ? 'Strictly Anonymous' : 'Identified'],
      ['Multiple Submissions Allowed', survey.allowMultipleSubmissions ? 'YES' : 'NO'],
      ['Mandatory Participation', survey.isMandatory ? 'YES' : 'NO'],
      ['Start Date', new Date(survey.startDate).toLocaleString()],
      ['Closing Date', new Date(survey.closingDate).toLocaleString()],
      ['Total Eligible Participants', analytics.totalEligible],
      ['Total Responses Received', analytics.totalResponses],
      ['Participation Percentage', `${analytics.participationPercentage}%`],
      ['Total Questions Configured', survey.questionsCount || 0],
      [],
      ['Exported At', new Date().toLocaleString()],
    ];

    const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Executive Summary');

    // Sheet 2: Question Breakdown
    const qBreakdownData: any[][] = [
      ['QUESTION-BY-QUESTION ANALYTICS & DISTRIBUTION'],
      [],
      ['Q#', 'Question Text', 'Type', 'Required', 'Responses', 'Metrics / Breakdown'],
    ];

    analytics.questionsAnalytics.forEach((qa, idx) => {
      let metricsStr = '';
      if (qa.optionsBreakdown) {
        metricsStr = qa.optionsBreakdown
          .map((o) => `${o.optionText}: ${o.count} (${o.percentage}%)`)
          .join(' | ');
      } else if (qa.ratingDistribution) {
        metricsStr = `Avg: ${qa.averageRating || 0}/5. Dist: ` +
          qa.ratingDistribution.map((r) => `★${r.rating}: ${r.count}`).join(', ');
      } else if (qa.textResponses) {
        metricsStr = `${qa.textResponses.length} written responses received.`;
      }

      qBreakdownData.push([
        idx + 1,
        qa.questionText,
        qa.questionType,
        qa.isRequired ? 'YES' : 'NO',
        qa.totalAnswers,
        metricsStr,
      ]);
    });

    const wsQuestions = XLSX.utils.aoa_to_sheet(qBreakdownData);
    XLSX.utils.book_append_sheet(wb, wsQuestions, 'Question Analytics');

    // Sheet 3: Text Responses / Written Feedback
    const feedbackData: any[][] = [
      ['WRITTEN FEEDBACK & TEXT RESPONSES'],
      [],
      ['Q#', 'Question Text', 'Submission Date', 'Employee Code', 'Employee Name', 'Department', 'Feedback Response'],
    ];

    analytics.questionsAnalytics.forEach((qa, idx) => {
      if (qa.textResponses && qa.textResponses.length > 0) {
        qa.textResponses.forEach((t) => {
          feedbackData.push([
            idx + 1,
            qa.questionText,
            new Date(t.submittedAt).toLocaleString(),
            t.employeeCode || (survey.isAnonymous ? '[ANONYMOUS]' : 'N/A'),
            t.employeeName || (survey.isAnonymous ? '[ANONYMOUS]' : 'N/A'),
            t.departmentName || (survey.isAnonymous ? '[ANONYMOUS]' : 'N/A'),
            t.text,
          ]);
        });
      }
    });

    const wsFeedback = XLSX.utils.aoa_to_sheet(feedbackData);
    XLSX.utils.book_append_sheet(wb, wsFeedback, 'Written Feedback');

    return await XLSX.writeBuffer(wb);
  }
}

function chunkArray<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}
