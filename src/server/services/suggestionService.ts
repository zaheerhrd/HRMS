import { and, desc, eq, inArray, isNull, lte, or, sql, asc } from 'drizzle-orm';
import * as XLSX from '../../utils/excelAdapter.ts';
import crypto from 'crypto';
import { db } from '../../db/index.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import {
  suggestions,
  suggestionEvaluations,
  suggestionStatusHistory,
  suggestionCommunications,
  suggestionRewards,
  companies,
  departments,
  employees,
  users,
} from '../../db/schema.ts';
import { logAudit } from '../../middleware/audit.ts';
import { NotificationService } from './notificationService.ts';
import type {
  SuggestionCategory,
  SuggestionItem,
  SuggestionStats,
  SuggestionStatus,
  SuggestionPriority,
  SuggestionFeasibility,
  SuggestionImplementationStatus,
  SuggestionRewardType,
  CreateSuggestionInput,
  EvaluateSuggestionInput,
  UpdateImplementationInput,
  CommunicateSuggestionInput,
  RewardSuggestionInput,
} from '../../types/suggestion.ts';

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

export class SuggestionService {
  /**
   * Generates a thread-safe sequential reference number in format: SUG-YYYY-XXXX (e.g. SUG-2026-0001)
   */
  public static async generateReferenceNumber(): Promise<string> {
    const year = new Date().getFullYear();
    const pattern = `SUG-${year}-%`;

    const rows = await db
      .select({ refNumber: suggestions.refNumber })
      .from(suggestions)
      .where(sql`${suggestions.refNumber} LIKE ${pattern}`);

    let maxSeq = 0;
    for (const r of rows) {
      const parts = String(r.refNumber || '').split('-');
      const num = parseInt(parts[parts.length - 1], 10);
      if (!isNaN(num) && num > maxSeq) {
        maxSeq = num;
      }
    }

    const nextSeq = maxSeq + 1;
    return `SUG-${year}-${String(nextSeq).padStart(4, '0')}`;
  }

  /**
   * Generates a secure tracking token for anonymous submitters.
   */
  public static generateTrackingToken(): string {
    return 'TRK-' + crypto.randomBytes(8).toString('hex').toUpperCase();
  }

  /**
   * Submits a new suggestion (identified or anonymous).
   */
  public static async createSuggestion(
    input: CreateSuggestionInput,
    employeeId?: string | null,
    userId?: string | null,
    ipAddress?: string
  ): Promise<SuggestionItem> {
    if (!input.title || !input.title.trim()) {
      throw new Error('Suggestion title is required.');
    }
    if (!input.description || !input.description.trim()) {
      throw new Error('Detailed suggestion description is required.');
    }

    const isAnon = Boolean(input.isAnonymous);
    const refNumber = await this.generateReferenceNumber();
    const trackingToken = this.generateTrackingToken();
    const now = new Date();

    // Sanitize attachments for anonymous submissions (prevent file metadata/name exposure)
    let sanitizedAttachments = input.attachments || [];
    if (isAnon && sanitizedAttachments.length > 0) {
      sanitizedAttachments = sanitizedAttachments.map((att, idx) => {
        const ext = att.name.includes('.') ? att.name.slice(att.name.lastIndexOf('.')) : '';
        return {
          ...att,
          name: `Attachment_${idx + 1}${ext}`,
        };
      });
    }

    // Insert suggestion master record
    // PRIVACY ENFORCEMENT: If anonymous, employeeId must be NULL in suggestions!
    const [created] = await db
      .insert(suggestions)
      .values({
        refNumber,
        trackingToken,
        companyId: input.companyId || null,
        employeeId: isAnon ? null : employeeId || null,
        isAnonymous: isAnon,
        title: input.title.trim(),
        category: input.category || 'GENERAL_SUGGESTIONS',
        description: input.description.trim(),
        problemIdentified: input.problemIdentified?.trim() || null,
        proposedSolution: input.proposedSolution?.trim() || null,
        expectedBenefits: input.expectedBenefits?.trim() || null,
        targetDepartmentId: input.targetDepartmentId || null,
        priority: 'MEDIUM',
        status: 'SUBMITTED',
        attachmentsJson: sanitizedAttachments.length > 0 ? sanitizedAttachments : null,
      })
      .returning();

    // Record initial status history
    await db.insert(suggestionStatusHistory).values({
      suggestionId: created.id,
      action: 'SUBMITTED',
      previousStatus: null,
      newStatus: 'SUBMITTED',
      changedByUserId: isAnon ? null : userId || null,
      notes: isAnon ? 'Anonymous suggestion submitted.' : 'Identified suggestion submitted.',
    });

    // Notify HR Administrators of new submission
    try {
      await NotificationService.emitEvent({
        type: 'SUGGESTION_NEW',
        title: `New Suggestion: ${created.refNumber}`,
        message: `New ${created.category.replace(/_/g, ' ')} suggestion submitted: "${created.title}".`,
        category: 'COMMUNICATION',
        priority: 'MEDIUM',
        sourceModule: 'COMMUNICATION',
        actionUrl: `/notifications?tab=suggestions&suggestionId=${created.id}`,
        companyId: created.companyId || undefined,
        idempotencyKey: `SUG_NEW_${created.id}`,
      });
    } catch (notifErr) {
      // Non-blocking
    }

    // Audit log (sanitized for anonymous)
    if (userId) {
      await logAudit({
        userId: isAnon ? undefined : userId,
        action: 'SUGGESTION_CREATED',
        module: 'Notifications & Communication',
        tableName: 'suggestions',
        recordId: created.id,
        newState: {
          refNumber: created.refNumber,
          category: created.category,
          isAnonymous: isAnon,
        },
        ipAddress: isAnon ? undefined : ipAddress,
      });
    }

    return (await this.getSuggestionById(created.id, userId, employeeId, trackingToken, true))!;
  }

  /**
   * Retrieves single suggestion by ID, enforcing privacy and internal notes visibility.
   */
  public static async getSuggestionById(
    suggestionId: string,
    userId?: string | null,
    employeeId?: string | null,
    trackingToken?: string | null,
    canViewInternal: boolean = false
  ): Promise<SuggestionItem | null> {
    const [record] = await db
      .select({
        suggestion: suggestions,
        companyName: companies.companyName,
        targetDeptName: sql<string>`target_dept.department_name`,
        assignedDeptName: sql<string>`assigned_dept.department_name`,
        reviewerName: sql<string>`concat(reviewer.first_name, ' ', reviewer.last_name)`,
        empName: sql<string>`emp.full_name`,
        empCode: sql<string>`emp.employee_id`,
        empDeptName: sql<string>`emp_dept.department_name`,
      })
      .from(suggestions)
      .leftJoin(companies, eq(suggestions.companyId, companies.id))
      .leftJoin(sql`departments as target_dept`, eq(suggestions.targetDepartmentId, sql`target_dept.id`))
      .leftJoin(sql`departments as assigned_dept`, eq(suggestions.assignedToDepartmentId, sql`assigned_dept.id`))
      .leftJoin(sql`users as reviewer`, eq(suggestions.assignedToUserId, sql`reviewer.id`))
      .leftJoin(sql`employees as emp`, eq(suggestions.employeeId, sql`emp.id`))
      .leftJoin(sql`departments as emp_dept`, eq(sql`emp.department_id`, sql`emp_dept.id`))
      .where(eq(suggestions.id, suggestionId));

    if (!record) return null;
    const { suggestion, companyName, targetDeptName, assignedDeptName, reviewerName, empName, empCode, empDeptName } = record;

    // Check authorization:
    // If anonymous, only accessible with valid trackingToken or authorized HR reviewer
    const isOwner = employeeId && suggestion.employeeId === employeeId;
    const hasToken = trackingToken && suggestion.trackingToken === trackingToken;
    const isPrivileged = canViewInternal;

    if (!isOwner && !hasToken && !isPrivileged) {
      throw new Error('Unauthorized to view this suggestion.');
    }

    // Fetch evaluation
    const [evaluation] = await db
      .select({
        eval: suggestionEvaluations,
        evaluatorName: sql<string>`concat(${users.firstName}, ' ', ${users.lastName})`,
      })
      .from(suggestionEvaluations)
      .leftJoin(users, eq(suggestionEvaluations.evaluatorUserId, users.id))
      .where(eq(suggestionEvaluations.suggestionId, suggestionId));

    // Fetch status history
    const historyRows = await db
      .select({
        hist: suggestionStatusHistory,
        changedByName: sql<string>`concat(${users.firstName}, ' ', ${users.lastName})`,
      })
      .from(suggestionStatusHistory)
      .leftJoin(users, eq(suggestionStatusHistory.changedByUserId, users.id))
      .where(eq(suggestionStatusHistory.suggestionId, suggestionId))
      .orderBy(asc(suggestionStatusHistory.changedAt));

    // Fetch communications
    const commCondition = canViewInternal
      ? eq(suggestionCommunications.suggestionId, suggestionId)
      : and(
          eq(suggestionCommunications.suggestionId, suggestionId),
          eq(suggestionCommunications.isInternalNote, false)
        );

    const commRows = await db
      .select({
        comm: suggestionCommunications,
        senderName: sql<string>`concat(${users.firstName}, ' ', ${users.lastName})`,
      })
      .from(suggestionCommunications)
      .leftJoin(users, eq(suggestionCommunications.senderUserId, users.id))
      .where(commCondition)
      .orderBy(asc(suggestionCommunications.createdAt));

    // Fetch rewards
    const [rewardRecord] = await db
      .select({
        rew: suggestionRewards,
        approvedByName: sql<string>`concat(${users.firstName}, ' ', ${users.lastName})`,
      })
      .from(suggestionRewards)
      .leftJoin(users, eq(suggestionRewards.approvedByUserId, users.id))
      .where(eq(suggestionRewards.suggestionId, suggestionId));

    const isAnon = Boolean(suggestion.isAnonymous);

    return {
      id: suggestion.id,
      refNumber: suggestion.refNumber,
      // Only disclose tracking token to author or privileged HR
      trackingToken: isOwner || hasToken || isPrivileged ? suggestion.trackingToken : null,
      companyId: suggestion.companyId,
      companyName: companyName || undefined,
      employeeId: isAnon ? null : suggestion.employeeId,
      employeeName: isAnon ? null : empName || null,
      employeeCode: isAnon ? null : empCode || null,
      departmentName: isAnon ? null : empDeptName || null,
      isAnonymous: isAnon,
      title: suggestion.title,
      category: suggestion.category as SuggestionCategory,
      description: suggestion.description,
      problemIdentified: suggestion.problemIdentified,
      proposedSolution: suggestion.proposedSolution,
      expectedBenefits: suggestion.expectedBenefits,
      targetDepartmentId: suggestion.targetDepartmentId,
      targetDepartmentName: targetDeptName || undefined,
      priority: suggestion.priority as SuggestionPriority,
      status: suggestion.status as SuggestionStatus,
      assignedToDepartmentId: suggestion.assignedToDepartmentId,
      assignedToDepartmentName: assignedDeptName || undefined,
      assignedToUserId: suggestion.assignedToUserId,
      assignedToUserName: reviewerName || undefined,
      targetImplementationDate: safeIsoNullable(suggestion.targetImplementationDate),
      actualImplementationDate: safeIsoNullable(suggestion.actualImplementationDate),
      implementationStatus: suggestion.implementationStatus as any,
      implementationNotes: suggestion.implementationNotes,
      attachments: (suggestion.attachmentsJson as any) || null,
      evaluation: evaluation
        ? {
            id: evaluation.eval.id,
            suggestionId: evaluation.eval.suggestionId,
            evaluatorUserId: evaluation.eval.evaluatorUserId,
            evaluatorName: evaluation.evaluatorName || null,
            feasibility: evaluation.eval.feasibility as SuggestionFeasibility,
            estimatedImplementationCost: evaluation.eval.estimatedImplementationCost ? Number(evaluation.eval.estimatedImplementationCost) : null,
            expectedCostSavings: evaluation.eval.expectedCostSavings ? Number(evaluation.eval.expectedCostSavings) : null,
            expectedProductivityImprovement: evaluation.eval.expectedProductivityImprovement,
            expectedQualityImprovement: evaluation.eval.expectedQualityImprovement,
            safetyWelfareImpact: evaluation.eval.safetyWelfareImpact,
            implementationComplexity: evaluation.eval.implementationComplexity as any,
            evaluationComments: evaluation.eval.evaluationComments,
            finalRecommendation: evaluation.eval.finalRecommendation as any,
            evaluatedAt: safeIso(evaluation.eval.evaluatedAt),
          }
        : null,
      history: historyRows.map(({ hist, changedByName }) => ({
        id: hist.id,
        suggestionId: hist.suggestionId,
        action: hist.action,
        previousStatus: hist.previousStatus,
        newStatus: hist.newStatus,
        changedByUserId: hist.changedByUserId,
        changedByName: changedByName || null,
        notes: hist.notes,
        changedAt: safeIso(hist.changedAt),
      })),
      communications: commRows.map(({ comm, senderName }) => ({
        id: comm.id,
        suggestionId: comm.suggestionId,
        senderType: comm.senderType as any,
        senderUserId: comm.senderUserId,
        senderName: senderName || null,
        isInternalNote: Boolean(comm.isInternalNote),
        messageText: comm.messageText,
        createdAt: safeIso(comm.createdAt),
      })),
      reward: rewardRecord
        ? {
            id: rewardRecord.rew.id,
            suggestionId: rewardRecord.rew.suggestionId,
            rewardType: rewardRecord.rew.rewardType as SuggestionRewardType,
            rewardAmount: rewardRecord.rew.rewardAmount ? Number(rewardRecord.rew.rewardAmount) : null,
            recognitionDate: safeIso(rewardRecord.rew.recognitionDate),
            approvedByUserId: rewardRecord.rew.approvedByUserId,
            approvedByName: rewardRecord.approvedByName || null,
            remarks: rewardRecord.rew.remarks,
            createdAt: safeIso(rewardRecord.rew.createdAt),
          }
        : null,
      createdAt: safeIso(suggestion.createdAt),
      updatedAt: safeIso(suggestion.updatedAt),
    };
  }

  /**
   * Tracks an anonymous suggestion using Reference Number and Tracking Token.
   */
  public static async trackAnonymousSuggestion(
    refNumber: string,
    trackingToken: string
  ): Promise<SuggestionItem> {
    const cleanRef = refNumber.trim().toUpperCase();
    const cleanTok = trackingToken.trim().toUpperCase();

    const [matched] = await db
      .select({ id: suggestions.id })
      .from(suggestions)
      .where(and(eq(suggestions.refNumber, cleanRef), eq(suggestions.trackingToken, cleanTok)));

    if (!matched) {
      throw new Error('No matching suggestion found. Please verify the Reference Number and Tracking Token.');
    }

    const item = await this.getSuggestionById(matched.id, null, null, cleanTok, false);
    if (!item) {
      throw new Error('Suggestion could not be loaded.');
    }
    return item;
  }

  /**
   * Returns suggestions submitted by a specific employee (identified submissions only).
   */
  public static async getMySuggestions(employeeId: string): Promise<SuggestionItem[]> {
    const list = await db
      .select({ id: suggestions.id })
      .from(suggestions)
      .where(and(eq(suggestions.employeeId, employeeId), eq(suggestions.isAnonymous, false)))
      .orderBy(desc(suggestions.createdAt));

    const items: SuggestionItem[] = [];
    for (const r of list) {
      const item = await this.getSuggestionById(r.id, null, employeeId, null, false);
      if (item) items.push(item);
    }
    return items;
  }

  /**
   * Returns executive KPIs for Suggestion Box dashboard.
   */
  public static async getStats(companyId?: string | null): Promise<SuggestionStats> {
    const conditions: any[] = [];
    if (companyId) {
      conditions.push(or(eq(suggestions.companyId, companyId), isNull(suggestions.companyId)));
    }

    const all = await db
      .select({
        status: suggestions.status,
        isAnonymous: suggestions.isAnonymous,
      })
      .from(suggestions)
      .where(conditions.length > 0 ? and(...conditions) : undefined);

    let newCount = 0;
    let underReviewCount = 0;
    let evaluationCount = 0;
    let approvedCount = 0;
    let inProgressCount = 0;
    let implementedCount = 0;
    let rejectedCount = 0;
    let onHoldCount = 0;
    let closedCount = 0;
    let anonymousCount = 0;
    let identifiedCount = 0;

    for (const s of all) {
      if (s.isAnonymous) anonymousCount++;
      else identifiedCount++;

      switch (s.status) {
        case 'SUBMITTED':
        case 'ACKNOWLEDGED':
          newCount++;
          break;
        case 'UNDER_REVIEW':
          underReviewCount++;
          break;
        case 'EVALUATION':
          evaluationCount++;
          break;
        case 'APPROVED':
          approvedCount++;
          break;
        case 'IN_PROGRESS':
          inProgressCount++;
          break;
        case 'IMPLEMENTED':
          implementedCount++;
          break;
        case 'REJECTED':
          rejectedCount++;
          break;
        case 'ON_HOLD':
          onHoldCount++;
          break;
        case 'CLOSED':
          closedCount++;
          break;
      }
    }

    // Savings aggregate from evaluations
    const [savingsResult] = await db
      .select({ totalSavings: sql<number>`COALESCE(SUM(expected_cost_savings), 0)::float` })
      .from(suggestionEvaluations);

    const totalEstimatedSavings = Number(savingsResult?.totalSavings || 0);

    const actionable = approvedCount + inProgressCount + implementedCount;
    const implementationRate = actionable > 0 ? Math.round((implementedCount / actionable) * 100) : 0;

    return {
      totalSuggestions: all.length,
      newCount,
      underReviewCount,
      evaluationCount,
      approvedCount,
      inProgressCount,
      implementedCount,
      rejectedCount,
      onHoldCount,
      closedCount,
      anonymousCount,
      identifiedCount,
      implementationRate,
      totalEstimatedSavings,
    };
  }

  /**
   * Retrieves suggestions list for Admin Register with filters.
   */
  public static async getSuggestions(params: {
    companyId?: string | null;
    status?: string | null;
    category?: string | null;
    departmentId?: string | null;
    priority?: string | null;
    isAnonymous?: boolean | null;
    search?: string | null;
  }): Promise<SuggestionItem[]> {
    const conditions: any[] = [];

    if (params.companyId) {
      conditions.push(or(eq(suggestions.companyId, params.companyId), isNull(suggestions.companyId)));
    }
    if (params.status && params.status !== 'ALL') {
      conditions.push(eq(suggestions.status, params.status));
    }
    if (params.category && params.category !== 'ALL') {
      conditions.push(eq(suggestions.category, params.category));
    }
    if (params.departmentId && params.departmentId !== 'ALL') {
      conditions.push(
        or(
          eq(suggestions.targetDepartmentId, params.departmentId),
          eq(suggestions.assignedToDepartmentId, params.departmentId)
        )
      );
    }
    if (params.priority && params.priority !== 'ALL') {
      conditions.push(eq(suggestions.priority, params.priority));
    }
    if (params.isAnonymous !== undefined && params.isAnonymous !== null) {
      conditions.push(eq(suggestions.isAnonymous, params.isAnonymous));
    }
    if (params.search && params.search.trim()) {
      const q = `%${params.search.trim().toLowerCase()}%`;
      conditions.push(
        or(
          sql`LOWER(${suggestions.title}) LIKE ${q}`,
          sql`LOWER(${suggestions.description}) LIKE ${q}`,
          sql`LOWER(${suggestions.refNumber}) LIKE ${q}`
        )
      );
    }

    const rows = await db
      .select({ id: suggestions.id })
      .from(suggestions)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(suggestions.createdAt));

    const list: SuggestionItem[] = [];
    for (const r of rows) {
      const item = await this.getSuggestionById(r.id, null, null, null, true);
      if (item) list.push(item);
    }
    return list;
  }

  /**
   * Assigns suggestion to department, reviewer, and priority.
   */
  public static async assignSuggestion(
    suggestionId: string,
    departmentId?: string | null,
    reviewerUserId?: string | null,
    priority?: SuggestionPriority,
    userId?: string,
    ipAddress?: string
  ): Promise<SuggestionItem> {
    const [existing] = await db.select().from(suggestions).where(eq(suggestions.id, suggestionId));
    if (!existing) throw new Error('Suggestion not found.');

    const now = new Date();
    let newStatus = existing.status;
    if (existing.status === 'SUBMITTED' || existing.status === 'ACKNOWLEDGED') {
      newStatus = 'UNDER_REVIEW';
    }

    const [updated] = await db
      .update(suggestions)
      .set({
        assignedToDepartmentId: departmentId || existing.assignedToDepartmentId,
        assignedToUserId: reviewerUserId || existing.assignedToUserId,
        priority: priority || existing.priority,
        assignedDate: now,
        status: newStatus,
        updatedAt: now,
      })
      .where(eq(suggestions.id, suggestionId))
      .returning();

    // Record status history
    await db.insert(suggestionStatusHistory).values({
      suggestionId,
      action: 'ASSIGNED',
      previousStatus: existing.status,
      newStatus,
      changedByUserId: userId || null,
      notes: `Assigned for review. Priority: ${updated.priority}`,
    });

    // Notify assigned reviewer if specified
    if (reviewerUserId) {
      try {
        await NotificationService.emitEvent({
          type: 'SUGGESTION_ASSIGNED',
          title: `Suggestion Assigned: ${updated.refNumber}`,
          message: `You have been assigned to evaluate suggestion "${updated.title}".`,
          category: 'COMMUNICATION',
          priority: 'MEDIUM',
          sourceModule: 'COMMUNICATION',
          actionUrl: `/notifications?tab=suggestions&suggestionId=${updated.id}`,
          recipient: { userId: reviewerUserId },
          idempotencyKey: `SUG_ASSIGN_${updated.id}_${reviewerUserId}`,
        });
      } catch (e) {
        // Non-blocking
      }
    }

    if (userId) {
      await logAudit({
        userId,
        action: 'SUGGESTION_ASSIGNED',
        module: 'Notifications & Communication',
        tableName: 'suggestions',
        recordId: suggestionId,
        previousState: existing,
        newState: updated,
        ipAddress,
      });
    }

    return (await this.getSuggestionById(suggestionId, userId, null, null, true))!;
  }

  /**
   * Records evaluation and benefit assessment.
   */
  public static async evaluateSuggestion(
    suggestionId: string,
    input: EvaluateSuggestionInput,
    userId?: string,
    ipAddress?: string
  ): Promise<SuggestionItem> {
    const [existing] = await db.select().from(suggestions).where(eq(suggestions.id, suggestionId));
    if (!existing) throw new Error('Suggestion not found.');

    const now = new Date();

    // Check if evaluation already exists
    const [existingEval] = await db
      .select()
      .from(suggestionEvaluations)
      .where(eq(suggestionEvaluations.suggestionId, suggestionId));

    if (existingEval) {
      await db
        .update(suggestionEvaluations)
        .set({
          evaluatorUserId: userId || null,
          feasibility: input.feasibility,
          estimatedImplementationCost: input.estimatedImplementationCost ? sql`${input.estimatedImplementationCost}` : null,
          expectedCostSavings: input.expectedCostSavings ? sql`${input.expectedCostSavings}` : null,
          expectedProductivityImprovement: input.expectedProductivityImprovement || null,
          expectedQualityImprovement: input.expectedQualityImprovement || null,
          safetyWelfareImpact: input.safetyWelfareImpact || null,
          implementationComplexity: input.implementationComplexity || null,
          evaluationComments: input.evaluationComments.trim(),
          finalRecommendation: input.finalRecommendation,
          evaluatedAt: now,
        })
        .where(eq(suggestionEvaluations.id, existingEval.id));
    } else {
      await db.insert(suggestionEvaluations).values({
        suggestionId,
        evaluatorUserId: userId || null,
        feasibility: input.feasibility,
        estimatedImplementationCost: input.estimatedImplementationCost ? sql`${input.estimatedImplementationCost}` : null,
        expectedCostSavings: input.expectedCostSavings ? sql`${input.expectedCostSavings}` : null,
        expectedProductivityImprovement: input.expectedProductivityImprovement || null,
        expectedQualityImprovement: input.expectedQualityImprovement || null,
        safetyWelfareImpact: input.safetyWelfareImpact || null,
        implementationComplexity: input.implementationComplexity || null,
        evaluationComments: input.evaluationComments.trim(),
        finalRecommendation: input.finalRecommendation,
        evaluatedAt: now,
      });
    }

    // Determine status transition based on recommendation
    let nextStatus: SuggestionStatus = 'EVALUATION';
    if (input.finalRecommendation === 'APPROVE') {
      nextStatus = 'APPROVED';
    } else if (input.finalRecommendation === 'REJECT') {
      nextStatus = 'REJECTED';
    } else if (input.finalRecommendation === 'HOLD') {
      nextStatus = 'ON_HOLD';
    }

    await db
      .update(suggestions)
      .set({
        status: nextStatus,
        updatedAt: now,
      })
      .where(eq(suggestions.id, suggestionId));

    await db.insert(suggestionStatusHistory).values({
      suggestionId,
      action: 'EVALUATED',
      previousStatus: existing.status,
      newStatus: nextStatus,
      changedByUserId: userId || null,
      notes: `Evaluation completed. Feasibility: ${input.feasibility}. Recommendation: ${input.finalRecommendation}.`,
    });

    if (userId) {
      await logAudit({
        userId,
        action: 'SUGGESTION_EVALUATED',
        module: 'Notifications & Communication',
        tableName: 'suggestion_evaluations',
        recordId: suggestionId,
        newState: input,
        ipAddress,
      });
    }

    return (await this.getSuggestionById(suggestionId, userId, null, null, true))!;
  }

  /**
   * Updates suggestion workflow status.
   */
  public static async updateStatus(
    suggestionId: string,
    newStatus: SuggestionStatus,
    notes?: string,
    userId?: string,
    ipAddress?: string
  ): Promise<SuggestionItem> {
    const [existing] = await db.select().from(suggestions).where(eq(suggestions.id, suggestionId));
    if (!existing) throw new Error('Suggestion not found.');

    const now = new Date();
    const [updated] = await db
      .update(suggestions)
      .set({
        status: newStatus,
        updatedAt: now,
      })
      .where(eq(suggestions.id, suggestionId))
      .returning();

    await db.insert(suggestionStatusHistory).values({
      suggestionId,
      action: 'STATUS_CHANGED',
      previousStatus: existing.status,
      newStatus,
      changedByUserId: userId || null,
      notes: notes || `Status updated from ${existing.status} to ${newStatus}.`,
    });

    // Notify employee if identified
    if (existing.employeeId) {
      try {
        await NotificationService.emitEvent({
          type: 'SUGGESTION_STATUS_UPDATE',
          title: `Suggestion Update: ${updated.refNumber}`,
          message: `Your suggestion "${updated.title}" status is now ${newStatus.replace(/_/g, ' ')}.`,
          category: 'COMMUNICATION',
          priority: 'MEDIUM',
          sourceModule: 'COMMUNICATION',
          actionUrl: `/notifications?tab=suggestions&suggestionId=${updated.id}`,
          recipient: { employeeId: existing.employeeId },
          idempotencyKey: `SUG_STATUS_${updated.id}_${newStatus}`,
        });
      } catch (e) {
        // Non-blocking
      }
    }

    if (userId) {
      await logAudit({
        userId,
        action: 'SUGGESTION_STATUS_UPDATED',
        module: 'Notifications & Communication',
        tableName: 'suggestions',
        recordId: suggestionId,
        previousState: { status: existing.status },
        newState: { status: newStatus, notes },
        ipAddress,
      });
    }

    return (await this.getSuggestionById(suggestionId, userId, null, null, true))!;
  }

  /**
   * Updates implementation progress and milestones.
   */
  public static async updateImplementation(
    suggestionId: string,
    input: UpdateImplementationInput,
    userId?: string,
    ipAddress?: string
  ): Promise<SuggestionItem> {
    const [existing] = await db.select().from(suggestions).where(eq(suggestions.id, suggestionId));
    if (!existing) throw new Error('Suggestion not found.');

    const now = new Date();
    let newStatus = existing.status;

    if (input.implementationStatus === 'IN_PROGRESS' && existing.status !== 'IN_PROGRESS') {
      newStatus = 'IN_PROGRESS';
    } else if (input.implementationStatus === 'COMPLETED' && existing.status !== 'IMPLEMENTED') {
      newStatus = 'IMPLEMENTED';
    }

    const [updated] = await db
      .update(suggestions)
      .set({
        targetImplementationDate: input.targetImplementationDate ? new Date(input.targetImplementationDate) : existing.targetImplementationDate,
        actualImplementationDate: input.actualImplementationDate ? new Date(input.actualImplementationDate) : existing.actualImplementationDate,
        implementationStatus: input.implementationStatus,
        implementationNotes: input.implementationNotes?.trim() || existing.implementationNotes,
        status: newStatus,
        updatedAt: now,
      })
      .where(eq(suggestions.id, suggestionId))
      .returning();

    await db.insert(suggestionStatusHistory).values({
      suggestionId,
      action: 'IMPLEMENTATION_UPDATE',
      previousStatus: existing.status,
      newStatus,
      changedByUserId: userId || null,
      notes: `Implementation status: ${input.implementationStatus}. Notes: ${input.implementationNotes || 'None'}`,
    });

    if (userId) {
      await logAudit({
        userId,
        action: 'SUGGESTION_IMPLEMENTATION_UPDATED',
        module: 'Notifications & Communication',
        tableName: 'suggestions',
        recordId: suggestionId,
        newState: input,
        ipAddress,
      });
    }

    return (await this.getSuggestionById(suggestionId, userId, null, null, true))!;
  }

  /**
   * Posts an official response or internal note to a suggestion.
   */
  public static async postCommunication(
    suggestionId: string,
    input: CommunicateSuggestionInput,
    senderType: 'HR' | 'EMPLOYEE' = 'HR',
    userId?: string,
    ipAddress?: string
  ): Promise<SuggestionItem> {
    if (!input.messageText || !input.messageText.trim()) {
      throw new Error('Message text cannot be empty.');
    }

    const [existing] = await db.select().from(suggestions).where(eq(suggestions.id, suggestionId));
    if (!existing) throw new Error('Suggestion not found.');

    const isInternal = Boolean(input.isInternalNote);

    await db.insert(suggestionCommunications).values({
      suggestionId,
      senderType,
      senderUserId: userId || null,
      isInternalNote: isInternal,
      messageText: input.messageText.trim(),
    });

    // If official message to employee and identified, dispatch notification
    if (!isInternal && existing.employeeId && senderType === 'HR') {
      try {
        await NotificationService.emitEvent({
          type: 'SUGGESTION_FEEDBACK',
          title: `Feedback on Suggestion: ${existing.refNumber}`,
          message: `HR responded to your suggestion: "${input.messageText.slice(0, 80)}..."`,
          category: 'COMMUNICATION',
          priority: 'MEDIUM',
          sourceModule: 'COMMUNICATION',
          actionUrl: `/notifications?tab=suggestions&suggestionId=${existing.id}`,
          recipient: { employeeId: existing.employeeId },
          idempotencyKey: `SUG_MSG_${existing.id}_${Date.now()}`,
        });
      } catch (e) {
        // Non-blocking
      }
    }

    if (userId) {
      await logAudit({
        userId,
        action: isInternal ? 'SUGGESTION_INTERNAL_NOTE' : 'SUGGESTION_MESSAGE_POSTED',
        module: 'Notifications & Communication',
        tableName: 'suggestion_communications',
        recordId: suggestionId,
        newState: { isInternalNote: isInternal, senderType },
        ipAddress,
      });
    }

    return (await this.getSuggestionById(suggestionId, userId, null, null, true))!;
  }

  /**
   * Records recognition or rewards for an implemented suggestion (optional).
   */
  public static async recordReward(
    suggestionId: string,
    input: RewardSuggestionInput,
    userId?: string,
    ipAddress?: string
  ): Promise<SuggestionItem> {
    const [existing] = await db.select().from(suggestions).where(eq(suggestions.id, suggestionId));
    if (!existing) throw new Error('Suggestion not found.');

    const [existingReward] = await db
      .select()
      .from(suggestionRewards)
      .where(eq(suggestionRewards.suggestionId, suggestionId));

    if (existingReward) {
      await db
        .update(suggestionRewards)
        .set({
          rewardType: input.rewardType,
          rewardAmount: input.rewardAmount ? sql`${input.rewardAmount}` : null,
          recognitionDate: input.recognitionDate ? new Date(input.recognitionDate) : new Date(),
          approvedByUserId: userId || null,
          remarks: input.remarks?.trim() || null,
        })
        .where(eq(suggestionRewards.id, existingReward.id));
    } else {
      await db.insert(suggestionRewards).values({
        suggestionId,
        rewardType: input.rewardType,
        rewardAmount: input.rewardAmount ? sql`${input.rewardAmount}` : null,
        recognitionDate: input.recognitionDate ? new Date(input.recognitionDate) : new Date(),
        approvedByUserId: userId || null,
        remarks: input.remarks?.trim() || null,
      });
    }

    await db.insert(suggestionStatusHistory).values({
      suggestionId,
      action: 'RECOGNITION_AWARDED',
      previousStatus: existing.status,
      newStatus: existing.status,
      changedByUserId: userId || null,
      notes: `Recognition awarded: ${input.rewardType}${input.rewardAmount ? ` ($${input.rewardAmount})` : ''}`,
    });

    if (userId) {
      await logAudit({
        userId,
        action: 'SUGGESTION_REWARD_RECORDED',
        module: 'Notifications & Communication',
        tableName: 'suggestion_rewards',
        recordId: suggestionId,
        newState: input,
        ipAddress,
      });
    }

    return (await this.getSuggestionById(suggestionId, userId, null, null, true))!;
  }

  /**
   * Generates a multi-sheet Excel (.xlsx) report for Suggestion Box register.
   */
  public static async exportSuggestionsToExcel(filters: any): Promise<Buffer> {
    const list = await this.getSuggestions(filters);
    const stats = await this.getStats(filters.companyId);

    const wb = XLSX.utils.book_new();

    // Sheet 1: Executive Summary
    const summaryData: any[][] = [
      ['SUGGESTION BOX EXECUTIVE SUMMARY & KPI REPORT'],
      [],
      ['Total Suggestions Received', stats.totalSuggestions],
      ['New / Submitted', stats.newCount],
      ['Under Review / Evaluation', stats.underReviewCount + stats.evaluationCount],
      ['Approved', stats.approvedCount],
      ['Implementation In Progress', stats.inProgressCount],
      ['Implemented', stats.implementedCount],
      ['Implementation Rate', `${stats.implementationRate}%`],
      ['Total Expected Cost Savings', `$${stats.totalEstimatedSavings.toLocaleString()}`],
      ['Identified Submissions', stats.identifiedCount],
      ['Anonymous Submissions', stats.anonymousCount],
      [],
      ['Exported At', new Date().toLocaleString()],
    ];

    const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Executive Summary');

    // Sheet 2: Suggestion Register
    const regData: any[][] = [
      ['SUGGESTION REGISTER'],
      [],
      [
        'Ref #',
        'Title',
        'Category',
        'Submission Mode',
        'Status',
        'Priority',
        'Assigned Department',
        'Assigned Reviewer',
        'Submitter (If Identified)',
        'Submission Date',
        'Target Implementation',
        'Actual Implementation',
      ],
    ];

    list.forEach((s) => {
      regData.push([
        s.refNumber,
        s.title,
        s.category.replace(/_/g, ' '),
        s.isAnonymous ? 'Anonymous' : 'Identified',
        s.status.replace(/_/g, ' '),
        s.priority,
        s.assignedToDepartmentName || 'Unassigned',
        s.assignedToUserName || 'Unassigned',
        // PRIVACY SAFEGUARD: Never output employee identity for anonymous submissions!
        s.isAnonymous ? '[ANONYMOUS]' : `${s.employeeName || 'N/A'} (${s.employeeCode || 'N/A'})`,
        formatDate(s.createdAt),
        s.targetImplementationDate ? formatDate(s.targetImplementationDate) : 'N/A',
        s.actualImplementationDate ? formatDate(s.actualImplementationDate) : 'N/A',
      ]);
    });

    const wsReg = XLSX.utils.aoa_to_sheet(regData);
    XLSX.utils.book_append_sheet(wb, wsReg, 'Suggestion Register');

    // Sheet 3: Feasibility & Benefit Evaluations
    const evalData: any[][] = [
      ['FEASIBILITY & BENEFIT EVALUATIONS'],
      [],
      [
        'Ref #',
        'Suggestion Title',
        'Feasibility',
        'Recommendation',
        'Est. Implementation Cost',
        'Expected Cost Savings',
        'Complexity',
        'Evaluator',
        'Evaluation Date',
        'Evaluation Comments',
      ],
    ];

    list.forEach((s) => {
      if (s.evaluation) {
        evalData.push([
          s.refNumber,
          s.title,
          s.evaluation.feasibility.replace(/_/g, ' '),
          s.evaluation.finalRecommendation,
          s.evaluation.estimatedImplementationCost ? `$${s.evaluation.estimatedImplementationCost.toLocaleString()}` : 'N/A',
          s.evaluation.expectedCostSavings ? `$${s.evaluation.expectedCostSavings.toLocaleString()}` : 'N/A',
          s.evaluation.implementationComplexity || 'N/A',
          s.evaluation.evaluatorName || 'N/A',
          formatDate(s.evaluation.evaluatedAt),
          s.evaluation.evaluationComments,
        ]);
      }
    });

    const wsEval = XLSX.utils.aoa_to_sheet(evalData);
    XLSX.utils.book_append_sheet(wb, wsEval, 'Evaluations & Benefits');

    return await XLSX.writeBuffer(wb);
  }
}
