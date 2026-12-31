import { and, desc, eq, inArray, isNull, lte, or, sql, asc } from 'drizzle-orm';
import * as XLSX from '../../utils/excelAdapter.ts';
import { db } from '../../db/index.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import {
  polls,
  pollOptions,
  pollRecipients,
  pollVotes,
  pollComments,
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
  PollCategory,
  PollItem,
  PollOption,
  PollStats,
  PollStatus,
  PollTargetType,
  PollVoterRow,
} from '../../types/poll.ts';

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

export interface CreatePollInput {
  companyId?: string | null;
  title: string;
  description: string;
  category?: PollCategory;
  startDate: string | Date;
  closingDate: string | Date;
  allowMultiple?: boolean;
  isAnonymous?: boolean;
  showResultsToEmployees?: boolean;
  allowComments?: boolean;
  targetType?: PollTargetType;
  targetCompanies?: string[] | null;
  targetLocations?: string[] | null;
  targetDepartments?: string[] | null;
  targetDesignations?: string[] | null;
  targetEmployeeIds?: string[] | null;
  options: string[];
  status?: PollStatus;
}

export interface UpdatePollInput extends Partial<CreatePollInput> {
  cancellationReason?: string;
}

export class PollService {
  /**
   * Automatically activates scheduled polls whose start time has arrived
   * and closes active polls whose closing time has passed.
   */
  public static async autoActivateAndClosePolls(): Promise<{ activated: number; closed: number }> {
    try {
      const now = new Date();
      let activated = 0;
      let closed = 0;

      // 1. Activate SCHEDULED polls
      const scheduledList = await db
        .select()
        .from(polls)
        .where(and(eq(polls.status, 'SCHEDULED'), lte(polls.startDate, now)));

      for (const p of scheduledList) {
        await db
          .update(polls)
          .set({
            status: 'ACTIVE',
            publishedAt: now,
            updatedAt: now,
          })
          .where(eq(polls.id, p.id));

        await this.populateRecipients(p.id);
        await this.sendPollNotifications(p.id, 'PUBLISHED');
        activated++;
      }

      // 2. Close ACTIVE polls where closingDate <= now
      const expiredList = await db
        .select()
        .from(polls)
        .where(and(eq(polls.status, 'ACTIVE'), lte(polls.closingDate, now)));

      for (const p of expiredList) {
        await db
          .update(polls)
          .set({
            status: 'CLOSED',
            closedAt: now,
            updatedAt: now,
          })
          .where(eq(polls.id, p.id));

        await this.sendPollNotifications(p.id, 'CLOSED');
        closed++;
      }

      return { activated, closed };
    } catch (err) {
      console.error('[PollService] Error in autoActivateAndClosePolls:', err);
      return { activated: 0, closed: 0 };
    }
  }

  /**
   * Resolves target audience criteria and populates poll_recipients.
   */
  public static async populateRecipients(pollId: string): Promise<number> {
    try {
      const [p] = await db.select().from(polls).where(eq(polls.id, pollId));
      if (!p) return 0;

      const conditions = [
        or(
          eq(employees.status, 'ACTIVE'),
          eq(employees.employmentStatus, 'ACTIVE'),
          eq(employees.employmentStatus, 'CONFIRMED'),
          eq(employees.employmentStatus, 'PROBATION')
        ),
      ];

      if (p.companyId) {
        conditions.push(eq(employees.companyId, p.companyId));
      }

      if (p.targetType === 'MANAGEMENT') {
        const managersQuery = db
          .selectDistinct({ repId: employees.reportingToEmployeeId })
          .from(employees)
          .where(sql`${employees.reportingToEmployeeId} IS NOT NULL`);
        conditions.push(sql`${employees.id} IN (${managersQuery})`);
      } else if (p.targetType !== 'ALL') {
        const targetCompanies: string[] = p.targetCompanies ? JSON.parse(p.targetCompanies) : [];
        const targetLocations: string[] = p.targetLocations ? JSON.parse(p.targetLocations) : [];
        const targetDepartments: string[] = p.targetDepartments ? JSON.parse(p.targetDepartments) : [];
        const targetDesignations: string[] = p.targetDesignations ? JSON.parse(p.targetDesignations) : [];
        const targetEmployeeIds: string[] = p.targetEmployeeIds ? JSON.parse(p.targetEmployeeIds) : [];

        const categoryAndRules = [];
        if (targetCompanies.length > 0) categoryAndRules.push(inArray(employees.companyId, targetCompanies));
        if (targetLocations.length > 0) categoryAndRules.push(inArray(employees.locationId, targetLocations));
        if (targetDepartments.length > 0) categoryAndRules.push(inArray(employees.departmentId, targetDepartments));
        if (targetDesignations.length > 0) categoryAndRules.push(inArray(employees.designationId, targetDesignations));

        if (categoryAndRules.length > 0 && targetEmployeeIds.length > 0) {
          conditions.push(or(and(...categoryAndRules), inArray(employees.id, targetEmployeeIds)));
        } else if (categoryAndRules.length > 0) {
          conditions.push(and(...categoryAndRules));
        } else if (targetEmployeeIds.length > 0) {
          conditions.push(inArray(employees.id, targetEmployeeIds));
        }
      }

      const matchedEmployees = await db
        .select({
          id: employees.id,
          userId: employees.userId,
        })
        .from(employees)
        .where(and(...conditions));

      if (matchedEmployees.length === 0) {
        await db.update(polls).set({ totalEligibleCount: 0 }).where(eq(polls.id, pollId));
        return 0;
      }

      const recordsToInsert = matchedEmployees.map((emp) => ({
        pollId: p.id,
        employeeId: emp.id,
        userId: emp.userId || null,
        hasVoted: false,
      }));

      const CHUNK_SIZE = 200;
      let insertedCount = 0;
      for (let i = 0; i < recordsToInsert.length; i += CHUNK_SIZE) {
        const chunk = recordsToInsert.slice(i, i + CHUNK_SIZE);
        const res = await db
          .insert(pollRecipients)
          .values(chunk)
          .onConflictDoNothing()
          .returning({ id: pollRecipients.id });
        insertedCount += res.length;
      }

      // Update total eligible count
      const [countRes] = await db
        .select({ count: sql<number>`count(*)` })
        .from(pollRecipients)
        .where(eq(pollRecipients.pollId, pollId));

      const eligibleTotal = Number(countRes?.count || matchedEmployees.length);
      await db.update(polls).set({ totalEligibleCount: eligibleTotal }).where(eq(polls.id, pollId));

      return eligibleTotal;
    } catch (err) {
      console.error('[PollService] Error in populateRecipients:', err);
      return 0;
    }
  }

  /**
   * Dispatches notifications for poll events.
   */
  public static async sendPollNotifications(
    pollId: string,
    action: 'PUBLISHED' | 'CLOSING_SOON' | 'CLOSED'
  ): Promise<void> {
    try {
      const [p] = await db.select().from(polls).where(eq(polls.id, pollId));
      if (!p) return;

      const recipients = await db
        .select({
          employeeId: pollRecipients.employeeId,
          userId: pollRecipients.userId,
          hasVoted: pollRecipients.hasVoted,
        })
        .from(pollRecipients)
        .where(eq(pollRecipients.pollId, pollId));

      for (const r of recipients) {
        if (action === 'CLOSING_SOON' && r.hasVoted) continue; // Don't remind people who already voted!

        let title = '';
        let message = '';
        let priority: 'LOW' | 'MEDIUM' | 'HIGH' = 'MEDIUM';

        if (action === 'PUBLISHED') {
          title = `New Poll: ${p.title}`;
          message = `You are invited to cast your vote on "${p.title}". Voting is open until ${formatDate(p.closingDate)}.`;
        } else if (action === 'CLOSING_SOON') {
          title = `Reminder: Poll Closing Soon - ${p.title}`;
          message = `Voting for "${p.title}" closes soon. Please make your voice heard!`;
          priority = 'HIGH';
        } else if (action === 'CLOSED') {
          title = `Poll Results Available: ${p.title}`;
          message = `Voting has concluded for "${p.title}". Check out the participation results.`;
          priority = 'LOW';
        }

        await NotificationService.emitEvent({
          eventType: `POLL_${action}`,
          sourceModule: 'notifications',
          sourceTransactionRef: p.id,
          companyId: p.companyId,
          employeeId: r.employeeId,
          recipientType: 'EMPLOYEE',
          category: 'GENERAL',
          priority,
          templateCode: 'SYS_POLL_ALERT',
          payload: {
            pollTitle: p.title,
            actionUrl: '/notifications-inbox',
          },
          requiredChannels: ['IN_APP'],
          actionUrl: '/notifications-inbox',
          idempotencyKey: `POLL_${action}_${p.id}_${r.employeeId}`,
        });
      }
    } catch (err) {
      console.warn('[PollService] Non-blocking error in sendPollNotifications:', err);
    }
  }

  /**
   * Creates a new poll with answer options.
   */
  public static async createPoll(input: CreatePollInput, userId?: string, ipAddress?: string): Promise<PollItem> {
    if (!input.title || !input.title.trim()) {
      throw new Error('Poll title is required.');
    }
    if (!input.description || !input.description.trim()) {
      throw new Error('Poll description/question is required.');
    }
    if (!input.options || input.options.length < 2) {
      throw new Error('A poll requires at least 2 answer options.');
    }

    const startDate = new Date(input.startDate || new Date());
    const closingDate = new Date(input.closingDate);

    if (isNaN(closingDate.getTime())) {
      throw new Error('Valid closing date and time is required.');
    }
    if (closingDate <= startDate) {
      throw new Error('Closing date and time must be after the start date.');
    }

    const now = new Date();
    let initialStatus: PollStatus = input.status || 'DRAFT';
    if (initialStatus === 'ACTIVE' && startDate > now) {
      initialStatus = 'SCHEDULED';
    }

    const [created] = await db
      .insert(polls)
      .values({
        companyId: input.companyId || null,
        title: input.title.trim(),
        description: input.description.trim(),
        category: input.category || 'GENERAL',
        status: initialStatus,
        startDate,
        closingDate,
        allowMultiple: Boolean(input.allowMultiple),
        isAnonymous: input.isAnonymous !== undefined ? Boolean(input.isAnonymous) : true,
        showResultsToEmployees: input.showResultsToEmployees !== undefined ? Boolean(input.showResultsToEmployees) : true,
        allowComments: Boolean(input.allowComments),
        targetType: input.targetType || 'ALL',
        targetCompanies: input.targetCompanies ? JSON.stringify(input.targetCompanies) : null,
        targetLocations: input.targetLocations ? JSON.stringify(input.targetLocations) : null,
        targetDepartments: input.targetDepartments ? JSON.stringify(input.targetDepartments) : null,
        targetDesignations: input.targetDesignations ? JSON.stringify(input.targetDesignations) : null,
        targetEmployeeIds: input.targetEmployeeIds ? JSON.stringify(input.targetEmployeeIds) : null,
        totalEligibleCount: 0,
        totalVotesCount: 0,
        createdBy: userId || null,
        publishedBy: initialStatus === 'ACTIVE' ? userId || null : null,
        publishedAt: initialStatus === 'ACTIVE' ? now : null,
      })
      .returning();

    // Insert options
    const optionValues = input.options.map((optText, idx) => ({
      pollId: created.id,
      optionText: optText.trim(),
      displayOrder: idx + 1,
      voteCount: 0,
    }));

    const insertedOptions = await db.insert(pollOptions).values(optionValues).returning();

    // If published immediately, populate recipients and send notifications
    if (initialStatus === 'ACTIVE') {
      await this.populateRecipients(created.id);
      await this.sendPollNotifications(created.id, 'PUBLISHED');
    }

    // Log Audit
    if (userId) {
      await logAudit({
        userId,
        action: 'POLL_CREATED',
        module: 'Notifications & Polls',
        tableName: 'polls',
        recordId: created.id,
        newState: created,
        ipAddress,
      });
    }

    return {
      ...created,
      options: insertedOptions,
      startDate: safeIso(created.startDate),
      closingDate: safeIso(created.closingDate),
      createdAt: safeIso(created.createdAt),
      updatedAt: safeIso(created.updatedAt),
    };
  }

  /**
   * Updates an existing poll.
   */
  public static async updatePoll(
    pollId: string,
    input: UpdatePollInput,
    userId?: string,
    ipAddress?: string
  ): Promise<PollItem> {
    const [existing] = await db.select().from(polls).where(eq(polls.id, pollId));
    if (!existing) throw new Error('Poll not found.');

    if (existing.status === 'CLOSED' || existing.status === 'CANCELLED') {
      throw new Error(`Cannot modify a ${existing.status.toLowerCase()} poll.`);
    }

    const updates: any = {
      updatedAt: new Date(),
    };

    if (input.title !== undefined) updates.title = input.title.trim();
    if (input.description !== undefined) updates.description = input.description.trim();
    if (input.category !== undefined) updates.category = input.category;
    if (input.startDate !== undefined) updates.startDate = new Date(input.startDate);
    if (input.closingDate !== undefined) updates.closingDate = new Date(input.closingDate);
    if (input.allowMultiple !== undefined) updates.allowMultiple = Boolean(input.allowMultiple);
    if (input.isAnonymous !== undefined) updates.isAnonymous = Boolean(input.isAnonymous);
    if (input.showResultsToEmployees !== undefined) updates.showResultsToEmployees = Boolean(input.showResultsToEmployees);
    if (input.allowComments !== undefined) updates.allowComments = Boolean(input.allowComments);
    if (input.targetType !== undefined) updates.targetType = input.targetType;
    if (input.targetCompanies !== undefined) updates.targetCompanies = input.targetCompanies ? JSON.stringify(input.targetCompanies) : null;
    if (input.targetLocations !== undefined) updates.targetLocations = input.targetLocations ? JSON.stringify(input.targetLocations) : null;
    if (input.targetDepartments !== undefined) updates.targetDepartments = input.targetDepartments ? JSON.stringify(input.targetDepartments) : null;
    if (input.targetDesignations !== undefined) updates.targetDesignations = input.targetDesignations ? JSON.stringify(input.targetDesignations) : null;
    if (input.targetEmployeeIds !== undefined) updates.targetEmployeeIds = input.targetEmployeeIds ? JSON.stringify(input.targetEmployeeIds) : null;

    if (input.status !== undefined) {
      updates.status = input.status;
      if (input.status === 'ACTIVE' && existing.status !== 'ACTIVE') {
        updates.publishedBy = userId || null;
        updates.publishedAt = new Date();
      }
      if (input.status === 'CANCELLED') {
        updates.cancelledBy = userId || null;
        updates.cancelledAt = new Date();
        updates.cancellationReason = input.cancellationReason || 'Cancelled by administrator';
      }
      if (input.status === 'CLOSED') {
        updates.closedBy = userId || null;
        updates.closedAt = new Date();
      }
    }

    const [updated] = await db.update(polls).set(updates).where(eq(polls.id, pollId)).returning();

    // If options provided and poll has no votes yet, update options
    if (input.options && input.options.length >= 2 && existing.totalVotesCount === 0) {
      await db.delete(pollOptions).where(eq(pollOptions.pollId, pollId));
      const optionValues = input.options.map((optText, idx) => ({
        pollId,
        optionText: optText.trim(),
        displayOrder: idx + 1,
        voteCount: 0,
      }));
      await db.insert(pollOptions).values(optionValues);
    }

    // If poll was just activated, populate recipients
    if (updates.status === 'ACTIVE' && existing.status !== 'ACTIVE') {
      await this.populateRecipients(pollId);
      await this.sendPollNotifications(pollId, 'PUBLISHED');
    }

    if (userId) {
      await logAudit({
        userId,
        action: 'POLL_UPDATED',
        module: 'Notifications & Polls',
        tableName: 'polls',
        recordId: pollId,
        previousState: existing,
        newState: updated,
        ipAddress,
      });
    }

    const optionsList = await db
      .select()
      .from(pollOptions)
      .where(eq(pollOptions.pollId, pollId))
      .orderBy(asc(pollOptions.displayOrder));

    return {
      ...updated,
      options: optionsList,
      startDate: safeIso(updated.startDate),
      closingDate: safeIso(updated.closingDate),
      createdAt: safeIso(updated.createdAt),
      updatedAt: safeIso(updated.updatedAt),
    };
  }

  /**
   * Convenience method to publish a poll immediately.
   */
  public static async publishPoll(
    pollId: string,
    userId?: string,
    ipAddress?: string
  ): Promise<PollItem> {
    return this.updatePoll(pollId, { status: 'ACTIVE' }, userId, ipAddress);
  }

  /**
   * Convenience method to close an active poll.
   */
  public static async closePoll(
    pollId: string,
    userId?: string,
    ipAddress?: string
  ): Promise<PollItem> {
    return this.updatePoll(pollId, { status: 'CLOSED' }, userId, ipAddress);
  }

  /**
   * Convenience method to cancel a poll.
   */
  public static async cancelPoll(
    pollId: string,
    reason?: string,
    userId?: string,
    ipAddress?: string
  ): Promise<PollItem> {
    return this.updatePoll(
      pollId,
      { status: 'CANCELLED', cancellationReason: reason || 'Cancelled by administrator' },
      userId,
      ipAddress
    );
  }

  /**
   * Submits an employee's vote.
   * Transaction-safe, validates eligibility, enforces single/multiple selection, and guarantees zero-knowledge anonymity.
   */
  public static async submitVote(
    paramOrPollId:
      | string
      | {
          pollId: string;
          optionIds: string[];
          comment?: string;
          employeeId: string;
          userId?: string;
          ipAddress?: string;
        },
    voteInput?: { optionIds: string[]; comment?: string },
    employeeIdArg?: string,
    userIdArg?: string,
    ipAddressArg?: string
  ): Promise<{ success: boolean; message: string; results?: any }> {
    let pollId: string;
    let optionIds: string[];
    let comment: string | undefined;
    let employeeId: string;
    let userId: string | undefined;
    let ipAddress: string | undefined;

    if (typeof paramOrPollId === 'object') {
      pollId = paramOrPollId.pollId;
      optionIds = paramOrPollId.optionIds;
      comment = paramOrPollId.comment;
      employeeId = paramOrPollId.employeeId;
      userId = paramOrPollId.userId;
      ipAddress = paramOrPollId.ipAddress;
    } else {
      pollId = paramOrPollId;
      optionIds = voteInput?.optionIds || [];
      comment = voteInput?.comment;
      employeeId = employeeIdArg!;
      userId = userIdArg;
      ipAddress = ipAddressArg;
    }

    if (!optionIds || optionIds.length === 0) {
      throw new Error('Please select at least one option.');
    }

    // 1. Check poll state
    const [poll] = await db.select().from(polls).where(eq(polls.id, pollId));
    if (!poll) throw new Error('Poll does not exist.');

    const now = new Date();
    if (poll.status !== 'ACTIVE') {
      throw new Error(`This poll is ${poll.status.toLowerCase()} and cannot accept votes.`);
    }
    if (now < poll.startDate) {
      throw new Error('Voting has not started yet.');
    }
    if (now > poll.closingDate) {
      throw new Error('This poll has closed.');
    }

    // 2. Validate multiple choice setting
    if (!poll.allowMultiple && optionIds.length > 1) {
      throw new Error('This poll only allows a single choice.');
    }

    // 3. Verify options exist and belong to this poll
    const validOptions = await db
      .select()
      .from(pollOptions)
      .where(and(eq(pollOptions.pollId, pollId), inArray(pollOptions.id, optionIds)));

    if (validOptions.length !== optionIds.length) {
      throw new Error('Invalid option selection.');
    }

    // 4. Verify recipient eligibility and duplicate vote prevention
    const [recipient] = await db
      .select()
      .from(pollRecipients)
      .where(and(eq(pollRecipients.pollId, pollId), eq(pollRecipients.employeeId, employeeId)));

    if (!recipient) {
      throw new Error('You are not in the eligible audience for this poll.');
    }
    if (recipient.hasVoted) {
      throw new Error('You have already cast your vote in this poll.');
    }

    // 5. Execute voting transaction
    await db.transaction(async (tx) => {
      // Step A: Record votes
      const voteRecords = optionIds.map((optId) => ({
        pollId,
        optionId: optId,
        // STRICT ANONYMITY: If anonymous, NEVER record employeeId, userId, or IP address in pollVotes!
        employeeId: poll.isAnonymous ? null : employeeId,
        userId: poll.isAnonymous ? null : userId || null,
        ipAddress: poll.isAnonymous ? null : ipAddress || null,
      }));

      await tx.insert(pollVotes).values(voteRecords);

      // Step B: Increment option vote counts
      for (const optId of optionIds) {
        await tx
          .update(pollOptions)
          .set({ voteCount: sql`${pollOptions.voteCount} + 1` })
          .where(eq(pollOptions.id, optId));
      }

      // Step C: Mark recipient as voted
      await tx
        .update(pollRecipients)
        .set({
          hasVoted: true,
          votedAt: now,
        })
        .where(and(eq(pollRecipients.pollId, pollId), eq(pollRecipients.employeeId, employeeId)));

      // Step D: Increment poll totalVotesCount
      await tx
        .update(polls)
        .set({
          totalVotesCount: sql`${polls.totalVotesCount} + 1`,
          updatedAt: now,
        })
        .where(eq(polls.id, pollId));

      // Step E: Record optional comment if allowed
      if (poll.allowComments && comment && comment.trim()) {
        await tx.insert(pollComments).values({
          pollId,
          employeeId: poll.isAnonymous ? null : employeeId,
          userId: poll.isAnonymous ? null : userId || null,
          commentText: comment.trim(),
        });
      }
    });

    // Return updated results if permitted
    let results = undefined;
    if (poll.showResultsToEmployees) {
      results = await this.getPollResults(pollId);
    }

    return {
      success: true,
      message: 'Your vote has been securely and successfully recorded.',
      results,
    };
  }

  /**
   * Retrieves results for a poll (breakdown of options, counts, and percentages).
   */
  public static async getPollResults(pollId: string) {
    const [poll] = await db.select().from(polls).where(eq(polls.id, pollId));
    if (!poll) return null;

    const optionsList = await db
      .select()
      .from(pollOptions)
      .where(eq(pollOptions.pollId, pollId))
      .orderBy(asc(pollOptions.displayOrder));

    const totalVotes = poll.totalVotesCount || 0;
    const totalEligible = poll.totalEligibleCount || 0;
    const turnoutPercent = totalEligible > 0 ? Number(((totalVotes / totalEligible) * 100).toFixed(1)) : 0;

    const sumOptionVotes = optionsList.reduce((acc, curr) => acc + (curr.voteCount || 0), 0);

    const calculatedOptions = optionsList.map((opt) => ({
      ...opt,
      percentage: sumOptionVotes > 0 ? Number((((opt.voteCount || 0) / sumOptionVotes) * 100).toFixed(1)) : 0,
    }));

    return {
      pollId: poll.id,
      title: poll.title,
      totalEligible,
      totalVotes,
      totalVoted: totalVotes,
      turnoutPercent,
      turnoutPercentage: turnoutPercent,
      isAnonymous: poll.isAnonymous,
      options: calculatedOptions,
    };
  }

  /**
   * Retrieves administrative overview of all polls with search, company, location, department, and category filters.
   */
  public static async getPollsAdmin(params: {
    companyId?: string | null;
    status?: string;
    category?: string;
    search?: string;
  }) {
    await this.autoActivateAndClosePolls();

    const conditions = [];

    if (params.companyId && params.companyId !== 'ALL') {
      conditions.push(or(eq(polls.companyId, params.companyId), isNull(polls.companyId)));
    }
    if (params.status && params.status !== 'ALL') {
      conditions.push(eq(polls.status, params.status));
    }
    if (params.category && params.category !== 'ALL') {
      conditions.push(eq(polls.category, params.category));
    }
    if (params.search && params.search.trim()) {
      conditions.push(
        or(
          sql`LOWER(${polls.title}) LIKE ${'%' + params.search.toLowerCase() + '%'}`,
          sql`LOWER(${polls.description}) LIKE ${'%' + params.search.toLowerCase() + '%'}`
        )
      );
    }

    const query = db
      .select({
        poll: polls,
        companyName: companies.companyName,
        creatorName: sql<string>`CONCAT(${users.firstName}, ' ', ${users.lastName})`,
      })
      .from(polls)
      .leftJoin(companies, eq(polls.companyId, companies.id))
      .leftJoin(users, eq(polls.createdBy, users.id))
      .orderBy(desc(polls.createdAt));

    const rows = conditions.length > 0 ? await query.where(and(...conditions)) : await query;

    // Fetch options for each poll
    const pollIds = rows.map((r) => r.poll.id);
    const allOptions =
      pollIds.length > 0
        ? await db
            .select()
            .from(pollOptions)
            .where(inArray(pollOptions.pollId, pollIds))
            .orderBy(asc(pollOptions.displayOrder))
        : [];

    return rows.map((r) => {
      const p = r.poll;
      const opts = allOptions.filter((o) => o.pollId === p.id);
      const totalVotes = p.totalVotesCount || 0;
      const totalEligible = p.totalEligibleCount || 0;
      const turnoutPercentage = totalEligible > 0 ? Number(((totalVotes / totalEligible) * 100).toFixed(1)) : 0;
      const sumOptionVotes = opts.reduce((acc, curr) => acc + (curr.voteCount || 0), 0);

      const computedOptions = opts.map((opt) => ({
        ...opt,
        percentage: sumOptionVotes > 0 ? Number((((opt.voteCount || 0) / sumOptionVotes) * 100).toFixed(1)) : 0,
      }));

      return {
        ...p,
        companyName: r.companyName || 'All Companies',
        creatorName: r.creatorName || 'System Admin',
        targetCompanies: p.targetCompanies ? JSON.parse(p.targetCompanies) : [],
        targetLocations: p.targetLocations ? JSON.parse(p.targetLocations) : [],
        targetDepartments: p.targetDepartments ? JSON.parse(p.targetDepartments) : [],
        targetDesignations: p.targetDesignations ? JSON.parse(p.targetDesignations) : [],
        targetEmployeeIds: p.targetEmployeeIds ? JSON.parse(p.targetEmployeeIds) : [],
        turnoutPercentage,
        options: computedOptions,
        startDate: safeIso(p.startDate),
        closingDate: safeIso(p.closingDate),
        createdAt: safeIso(p.createdAt),
        updatedAt: safeIso(p.updatedAt),
      };
    });
  }

  /**
   * Retrieves active & closed polls eligible for a specific employee.
   */
  public static async getMyPolls(employeeId: string) {
    await this.autoActivateAndClosePolls();

    // Find polls where employee is recipient
    const recipientRows = await db
      .select({
        poll: polls,
        recipient: pollRecipients,
      })
      .from(pollRecipients)
      .innerJoin(polls, eq(pollRecipients.pollId, polls.id))
      .where(
        and(
          eq(pollRecipients.employeeId, employeeId),
          or(eq(polls.status, 'ACTIVE'), eq(polls.status, 'CLOSED'))
        )
      )
      .orderBy(desc(polls.startDate));

    if (recipientRows.length === 0) return [];

    const pollIds = recipientRows.map((r) => r.poll.id);
    const allOptions = await db
      .select()
      .from(pollOptions)
      .where(inArray(pollOptions.pollId, pollIds))
      .orderBy(asc(pollOptions.displayOrder));

    // For non-anonymous polls, find what the employee voted
    const myVotes = await db
      .select({
        pollId: pollVotes.pollId,
        optionId: pollVotes.optionId,
      })
      .from(pollVotes)
      .where(and(eq(pollVotes.employeeId, employeeId), inArray(pollVotes.pollId, pollIds)));

    return recipientRows.map((r) => {
      const p = r.poll;
      const rec = r.recipient;
      const opts = allOptions.filter((o) => o.pollId === p.id);
      const sumOptionVotes = opts.reduce((acc, curr) => acc + (curr.voteCount || 0), 0);

      const computedOptions = opts.map((opt) => ({
        ...opt,
        percentage: sumOptionVotes > 0 ? Number((((opt.voteCount || 0) / sumOptionVotes) * 100).toFixed(1)) : 0,
      }));

      const myVotedOptionIds = myVotes.filter((v) => v.pollId === p.id).map((v) => v.optionId);

      return {
        ...p,
        hasVoted: rec.hasVoted,
        votedAt: safeIsoNullable(rec.votedAt),
        userSelectedOptionIds: myVotedOptionIds,
        turnoutPercentage:
          p.totalEligibleCount > 0
            ? Number(((p.totalVotesCount / p.totalEligibleCount) * 100).toFixed(1))
            : 0,
        options: computedOptions,
        startDate: safeIso(p.startDate),
        closingDate: safeIso(p.closingDate),
        createdAt: safeIso(p.createdAt),
        updatedAt: safeIso(p.updatedAt),
      };
    });
  }

  /**
   * Retrieves single poll by ID.
   */
  public static async getPollById(pollId: string, employeeId?: string | null) {
    const [p] = await db.select().from(polls).where(eq(polls.id, pollId));
    if (!p) throw new Error('Poll not found.');

    const optionsList = await db
      .select()
      .from(pollOptions)
      .where(eq(pollOptions.pollId, pollId))
      .orderBy(asc(pollOptions.displayOrder));

    let hasVoted = false;
    let votedAt = null;
    let userSelectedOptionIds: string[] = [];

    if (employeeId) {
      const [rec] = await db
        .select()
        .from(pollRecipients)
        .where(and(eq(pollRecipients.pollId, pollId), eq(pollRecipients.employeeId, employeeId)));
      if (rec) {
        hasVoted = rec.hasVoted;
        votedAt = safeIsoNullable(rec.votedAt);
      }
      if (!p.isAnonymous && hasVoted) {
        const votes = await db
          .select({ optionId: pollVotes.optionId })
          .from(pollVotes)
          .where(and(eq(pollVotes.pollId, pollId), eq(pollVotes.employeeId, employeeId)));
        userSelectedOptionIds = votes.map((v) => v.optionId);
      }
    }

    const commentsList = p.allowComments
      ? await db
          .select({
            id: pollComments.id,
            pollId: pollComments.pollId,
            commentText: pollComments.commentText,
            createdAt: pollComments.createdAt,
            employeeName: p.isAnonymous ? sql<string>`'Anonymous Voter'` : employees.fullName,
            employeeCode: p.isAnonymous ? sql<string>`'***'` : employees.employeeCode,
          })
          .from(pollComments)
          .leftJoin(employees, eq(pollComments.employeeId, employees.id))
          .where(eq(pollComments.pollId, pollId))
          .orderBy(desc(pollComments.createdAt))
      : [];

    const sumOptionVotes = optionsList.reduce((acc, curr) => acc + (curr.voteCount || 0), 0);
    const computedOptions = optionsList.map((opt) => ({
      ...opt,
      percentage: sumOptionVotes > 0 ? Number((((opt.voteCount || 0) / sumOptionVotes) * 100).toFixed(1)) : 0,
    }));

    return {
      ...p,
      hasVoted,
      votedAt,
      userSelectedOptionIds,
      options: computedOptions,
      comments: commentsList.map((c) => ({
        ...c,
        createdAt: safeIso(c.createdAt),
      })),
      startDate: safeIso(p.startDate),
      closingDate: safeIso(p.closingDate),
      createdAt: safeIso(p.createdAt),
      updatedAt: safeIso(p.updatedAt),
    };
  }

  /**
   * Retrieves voter audit logs for non-anonymous polls.
   * STRICT ANONYMITY: If poll is anonymous, returns empty array and anonymous: true.
   */
  public static async getPollVoters(pollId: string): Promise<{ anonymous: boolean; voters: PollVoterRow[] }> {
    const [p] = await db.select().from(polls).where(eq(polls.id, pollId));
    if (!p) throw new Error('Poll not found.');

    if (p.isAnonymous) {
      return { anonymous: true, voters: [] };
    }

    const voterRows = await db
      .select({
        voteId: pollVotes.id,
        employeeId: pollVotes.employeeId,
        employeeCode: employees.employeeCode,
        fullName: employees.fullName,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
        locationName: locations.locationName,
        optionText: pollOptions.optionText,
        votedAt: pollVotes.createdAt,
      })
      .from(pollVotes)
      .innerJoin(pollOptions, eq(pollVotes.optionId, pollOptions.id))
      .leftJoin(employees, eq(pollVotes.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(locations, eq(employees.locationId, locations.id))
      .where(eq(pollVotes.pollId, pollId))
      .orderBy(desc(pollVotes.createdAt));

    return {
      anonymous: false,
      voters: voterRows.map((v) => ({
        ...v,
        employeeId: v.employeeId || undefined,
        employeeCode: v.employeeCode || undefined,
        fullName: v.fullName || undefined,
        departmentName: v.departmentName || undefined,
        designationName: v.designationName || undefined,
        locationName: v.locationName || undefined,
        votedAt: safeIso(v.votedAt),
      })),
    };
  }

  /**
   * Returns executive KPI metrics for polls.
   */
  public static async getPollStats(companyId?: string | null): Promise<PollStats> {
    await this.autoActivateAndClosePolls();

    const conditions = [];
    if (companyId && companyId !== 'ALL') {
      conditions.push(or(eq(polls.companyId, companyId), isNull(polls.companyId)));
    }

    const allPolls = conditions.length > 0 ? await db.select().from(polls).where(and(...conditions)) : await db.select().from(polls);

    const totalPolls = allPolls.length;
    const draftCount = allPolls.filter((p) => p.status === 'DRAFT').length;
    const scheduledCount = allPolls.filter((p) => p.status === 'SCHEDULED').length;
    const activeCount = allPolls.filter((p) => p.status === 'ACTIVE').length;
    const closedCount = allPolls.filter((p) => p.status === 'CLOSED').length;
    const cancelledCount = allPolls.filter((p) => p.status === 'CANCELLED').length;

    const totalEligibleParticipants = allPolls.reduce((acc, curr) => acc + (curr.totalEligibleCount || 0), 0);
    const totalVotesCast = allPolls.reduce((acc, curr) => acc + (curr.totalVotesCount || 0), 0);
    const overallParticipationRate =
      totalEligibleParticipants > 0
        ? Number(((totalVotesCast / totalEligibleParticipants) * 100).toFixed(1))
        : 0;

    return {
      totalPolls,
      draftCount,
      scheduledCount,
      activeCount,
      closedCount,
      cancelledCount,
      totalEligibleParticipants,
      totalVotesCast,
      overallParticipationRate,
    };
  }

  /**
   * Exports poll results to Excel buffer.
   */
  public static async exportPollResultsToExcel(pollId: string): Promise<Buffer> {
    const [poll] = await db.select().from(polls).where(eq(polls.id, pollId));
    if (!poll) throw new Error('Poll not found.');

    const optionsList = await db
      .select()
      .from(pollOptions)
      .where(eq(pollOptions.pollId, pollId))
      .orderBy(asc(pollOptions.displayOrder));

    const totalVotes = poll.totalVotesCount || 0;
    const totalEligible = poll.totalEligibleCount || 0;
    const turnoutRate = totalEligible > 0 ? ((totalVotes / totalEligible) * 100).toFixed(1) + '%' : '0%';

    const wb = XLSX.utils.book_new();

    // Sheet 1: Summary & Results
    const summaryData = [
      ['Poll Title', poll.title],
      ['Category', poll.category],
      ['Status', poll.status],
      ['Anonymous Voting', poll.isAnonymous ? 'YES' : 'NO'],
      ['Multiple Selections Allowed', poll.allowMultiple ? 'YES' : 'NO'],
      ['Start Date', new Date(poll.startDate).toLocaleString()],
      ['Closing Date', new Date(poll.closingDate).toLocaleString()],
      ['Total Eligible Voters', totalEligible],
      ['Total Votes Cast', totalVotes],
      ['Turnout Rate', turnoutRate],
      [],
      ['Option #', 'Answer Option', 'Votes Received', 'Percentage'],
    ];

    const sumVotes = optionsList.reduce((acc, curr) => acc + (curr.voteCount || 0), 0);
    optionsList.forEach((opt, idx) => {
      const pct = sumVotes > 0 ? (((opt.voteCount || 0) / sumVotes) * 100).toFixed(1) + '%' : '0%';
      summaryData.push([idx + 1, opt.optionText, opt.voteCount, pct]);
    });

    const summaryWs = XLSX.utils.aoa_to_sheet(summaryData);
    XLSX.utils.book_append_sheet(wb, summaryWs, 'Poll Results');

    // Sheet 2: Voter List (ONLY IF NOT ANONYMOUS)
    if (!poll.isAnonymous) {
      const { voters } = await this.getPollVoters(pollId);
      const voterData = [
        ['Employee Code', 'Employee Name', 'Department', 'Designation', 'Plant / Location', 'Selected Option', 'Voted Timestamp'],
        ...voters.map((v) => [
          v.employeeCode || '',
          v.fullName || '',
          v.departmentName || '',
          v.designationName || '',
          v.locationName || '',
          v.optionText || '',
          new Date(v.votedAt).toLocaleString(),
        ]),
      ];
      const voterWs = XLSX.utils.aoa_to_sheet(voterData);
      XLSX.utils.book_append_sheet(wb, voterWs, 'Voter Ledger');
    }

    const excelBuffer = await XLSX.writeBuffer(wb);
    return excelBuffer;
  }
}
