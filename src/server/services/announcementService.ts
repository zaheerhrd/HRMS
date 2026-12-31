import { and, desc, eq, ilike, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import path from 'path';
import fs from 'fs';
import * as XLSX from '../../utils/excelAdapter.ts';
import { db } from '../../db/index.ts';
import {
  announcements,
  announcementRecipients,
  announcementRevisions,
  companies,
  departments,
  designations,
  employees,
  locations,
  roles,
  userRoles,
  users,
} from '../../db/schema.ts';
import { logAudit } from '../../middleware/audit.ts';
import { sanitizeString } from '../utils/sanitize.ts';
import { NotificationService } from './notificationService.ts';

export interface CreateAnnouncementInput {
  companyId?: string | null;
  title: string;
  category: string;
  description: string;
  descriptionUrdu?: string | null;
  language?: 'EN' | 'UR' | 'BOTH';
  priority?: 'NORMAL' | 'IMPORTANT' | 'URGENT';
  status?: 'DRAFT' | 'SCHEDULED' | 'PUBLISHED' | 'ARCHIVED';
  targetType?: 'ALL' | 'MANAGEMENT' | 'CUSTOM';
  targetCompanies?: string[] | null;
  targetLocations?: string[] | null;
  targetDepartments?: string[] | null;
  targetDesignations?: string[] | null;
  targetEmployeeIds?: string[] | null;
  attachmentUrl?: string | null;
  attachmentName?: string | null;
  attachmentSize?: number | null;
  attachmentType?: string | null;
  acknowledgementRequired?: boolean;
  publishedAt?: Date | null;
  scheduledAt?: Date | null;
  expiresAt?: Date | null;
}

export interface UpdateAnnouncementInput extends Partial<CreateAnnouncementInput> {
  changeSummary?: string;
}

export class AnnouncementService {
  /**
   * Evaluates and automatically publishes scheduled announcements whose scheduled_at has arrived,
   * and automatically expires active announcements whose expires_at has passed.
   */
  public static async autoProcessLifecycle(): Promise<{ published: number; expired: number }> {
    try {
      const now = new Date();
      let published = 0;
      let expired = 0;

      // 1. Activate SCHEDULED announcements
      const scheduledList = await db
        .select()
        .from(announcements)
        .where(
          and(
            eq(announcements.status, 'SCHEDULED'),
            lte(announcements.scheduledAt, now)
          )
        );

      for (const ann of scheduledList) {
        await db
          .update(announcements)
          .set({
            status: 'PUBLISHED',
            publishedAt: now,
            updatedAt: now,
          })
          .where(eq(announcements.id, ann.id));

        // Populate recipients and dispatch in-app notifications
        await this.populateRecipients(ann.id);
        await this.sendAnnouncementNotifications(ann.id, 'PUBLISHED');
        published++;
      }

      // 2. Expire PUBLISHED announcements whose expiresAt has passed
      const expiredList = await db
        .select()
        .from(announcements)
        .where(
          and(
            eq(announcements.status, 'PUBLISHED'),
            sql`${announcements.expiresAt} IS NOT NULL`,
            lte(announcements.expiresAt, now)
          )
        );

      for (const ann of expiredList) {
        await db
          .update(announcements)
          .set({
            status: 'EXPIRED',
            updatedAt: now,
          })
          .where(eq(announcements.id, ann.id));
        expired++;
      }

      return { published, expired };
    } catch (err) {
      console.error('[AnnouncementService] Error in autoProcessLifecycle:', err);
      return { published: 0, expired: 0 };
    }
  }

  /**
   * Legacy alias for backward compatibility.
   */
  public static async autoPublishScheduled(): Promise<number> {
    const res = await this.autoProcessLifecycle();
    return res.published;
  }

  /**
   * Dispatches notifications to all targeted recipients of an announcement.
   */
  public static async sendAnnouncementNotifications(
    announcementId: string,
    action: 'PUBLISHED' | 'URGENT_REMINDER' = 'PUBLISHED'
  ): Promise<void> {
    try {
      const [ann] = await db.select().from(announcements).where(eq(announcements.id, announcementId));
      if (!ann) return;

      const recipients = await db
        .select({
          employeeId: announcementRecipients.employeeId,
          isAcknowledged: announcementRecipients.isAcknowledged,
        })
        .from(announcementRecipients)
        .where(eq(announcementRecipients.announcementId, announcementId));

      for (const r of recipients) {
        if (action === 'URGENT_REMINDER' && r.isAcknowledged) continue;

        await NotificationService.emitEvent({
          eventType: action === 'URGENT_REMINDER' ? 'ANNOUNCEMENT_REMINDER' : 'ANNOUNCEMENT_PUBLISHED',
          sourceModule: 'ANNOUNCEMENTS',
          sourceTransactionRef: ann.id,
          companyId: ann.companyId,
          employeeId: r.employeeId,
          recipientType: 'EMPLOYEE',
          category: 'GENERAL',
          priority: (ann.priority as any) || 'NORMAL',
          templateCode: 'ANNOUNCEMENT_ALERT',
          payload: {
            announcement_title: ann.title,
            announcement_category: ann.category,
            announcement_priority: ann.priority,
            actionUrl: '/notifications-announcements',
          },
          requiredChannels: ['IN_APP'],
          actionUrl: '/notifications-announcements',
          idempotencyKey: `ANN_${action}_${ann.id}_${r.employeeId}`,
        });
      }
    } catch (err) {
      console.warn('[AnnouncementService] Non-blocking notification emission error:', err);
    }
  }

  /**
   * Resolves target audience criteria and populates announcement_recipients.
   */
  public static async populateRecipients(announcementId: string): Promise<number> {
    try {
      const [ann] = await db
        .select()
        .from(announcements)
        .where(eq(announcements.id, announcementId));

      if (!ann) return 0;

      // 1. Fetch eligible active employees based on targeting criteria
      const conditions = [
        or(
          eq(employees.status, 'ACTIVE'),
          eq(employees.employmentStatus, 'ACTIVE'),
          eq(employees.employmentStatus, 'CONFIRMED'),
          eq(employees.employmentStatus, 'PROBATION')
        ),
      ];

      // Scope to single company if announcement has companyId
      if (ann.companyId) {
        conditions.push(eq(employees.companyId, ann.companyId));
      }

      if (ann.targetType === 'MANAGEMENT') {
        // Management users: employees who are managers or hold management user accounts
        // We match employees who have direct reports or are in management designations
        const managersQuery = db
          .selectDistinct({ repId: employees.reportingToEmployeeId })
          .from(employees)
          .where(sql`${employees.reportingToEmployeeId} IS NOT NULL`);
        
        conditions.push(sql`${employees.id} IN (${managersQuery})`);
      } else if (ann.targetType !== 'ALL') {
        const targetCompanies: string[] = ann.targetCompanies ? JSON.parse(ann.targetCompanies) : [];
        const targetLocations: string[] = ann.targetLocations ? JSON.parse(ann.targetLocations) : [];
        const targetDepartments: string[] = ann.targetDepartments ? JSON.parse(ann.targetDepartments) : [];
        const targetDesignations: string[] = ann.targetDesignations ? JSON.parse(ann.targetDesignations) : [];
        const targetEmployeeIds: string[] = ann.targetEmployeeIds ? JSON.parse(ann.targetEmployeeIds) : [];

        const categoryAndRules = [];

        if (targetCompanies.length > 0) {
          categoryAndRules.push(inArray(employees.companyId, targetCompanies));
        }
        if (targetLocations.length > 0) {
          categoryAndRules.push(inArray(employees.locationId, targetLocations));
        }
        if (targetDepartments.length > 0) {
          categoryAndRules.push(inArray(employees.departmentId, targetDepartments));
        }
        if (targetDesignations.length > 0) {
          categoryAndRules.push(inArray(employees.designationId, targetDesignations));
        }

        if (categoryAndRules.length > 0 && targetEmployeeIds.length > 0) {
          conditions.push(or(and(...categoryAndRules), inArray(employees.id, targetEmployeeIds)));
        } else if (categoryAndRules.length > 0) {
          conditions.push(and(...categoryAndRules));
        } else if (targetEmployeeIds.length > 0) {
          conditions.push(inArray(employees.id, targetEmployeeIds));
        }
      }

      // Query matched employees
      const matchedEmployees = await db
        .select({
          id: employees.id,
          userId: employees.userId,
        })
        .from(employees)
        .where(and(...conditions));

      if (matchedEmployees.length === 0) return 0;

      // Batch insert into announcementRecipients onConflictDoNothing
      const recordsToInsert = matchedEmployees.map((emp) => ({
        announcementId: ann.id,
        employeeId: emp.id,
        userId: emp.userId || null,
        isRead: false,
        isAcknowledged: false,
      }));

      const CHUNK_SIZE = 200;
      let insertedCount = 0;
      for (let i = 0; i < recordsToInsert.length; i += CHUNK_SIZE) {
        const chunk = recordsToInsert.slice(i, i + CHUNK_SIZE);
        const res = await db
          .insert(announcementRecipients)
          .values(chunk)
          .onConflictDoNothing()
          .returning({ id: announcementRecipients.id });

        insertedCount += res.length;
      }

      return insertedCount;
    } catch (err) {
      console.error('[AnnouncementService] Error in populateRecipients:', err);
      return 0;
    }
  }

  /**
   * Retrieves announcements with read/acknowledgement status for current user or admin overview.
   */
  public static async getAnnouncements(params: {
    userId?: string;
    employeeId?: string | null;
    companyId?: string | null;
    isAdminView?: boolean;
    status?: string;
    category?: string;
    priority?: string;
    search?: string;
    limit?: number;
    offset?: number;
  }) {
    // 1. Run auto-publish and auto-expire lifecycle check
    await this.autoProcessLifecycle();

    const {
      userId,
      employeeId,
      companyId,
      isAdminView = false,
      status,
      category,
      priority,
      search,
      limit = 50,
      offset = 0,
    } = params;

    const conditions = [];
    const now = new Date();

    if (isAdminView) {
      // HR Admin / Manager view: can filter by status
      if (status && status !== 'ALL') {
        conditions.push(eq(announcements.status, status));
      }
      if (companyId && companyId !== 'ALL') {
        conditions.push(or(eq(announcements.companyId, companyId), isNull(announcements.companyId)));
      }
    } else {
      // Employee view: ONLY published announcements, non-expired
      conditions.push(eq(announcements.status, 'PUBLISHED'));
      conditions.push(
        or(
          isNull(announcements.expiresAt),
          sql`${announcements.expiresAt} > ${now}`
        )
      );

      // Filter by recipient targeting:
      // Announcement matches if:
      // a) targeted to ALL
      // b) companyId matches or is null
      // c) employee is in announcement_recipients
      if (employeeId) {
        const recipientSubquery = db
          .select({ aId: announcementRecipients.announcementId })
          .from(announcementRecipients)
          .where(eq(announcementRecipients.employeeId, employeeId));

        conditions.push(
          or(
            eq(announcements.targetType, 'ALL'),
            sql`${announcements.id} IN (${recipientSubquery})`
          )
        );
      }
    }

    if (category && category !== 'ALL') {
      conditions.push(eq(announcements.category, category));
    }

    if (priority && priority !== 'ALL') {
      conditions.push(eq(announcements.priority, priority));
    }

    if (search && search.trim()) {
      const term = `%${search.trim()}%`;
      conditions.push(
        or(
          ilike(announcements.title, term),
          ilike(announcements.description, term),
          ilike(announcements.descriptionUrdu, term)
        )
      );
    }

    let query = db
      .select({
        id: announcements.id,
        companyId: announcements.companyId,
        companyName: companies.companyName,
        title: announcements.title,
        category: announcements.category,
        description: announcements.description,
        descriptionUrdu: announcements.descriptionUrdu,
        language: announcements.language,
        priority: announcements.priority,
        status: announcements.status,
        targetType: announcements.targetType,
        targetCompanies: announcements.targetCompanies,
        targetLocations: announcements.targetLocations,
        targetDepartments: announcements.targetDepartments,
        targetDesignations: announcements.targetDesignations,
        targetEmployeeIds: announcements.targetEmployeeIds,
        attachmentUrl: announcements.attachmentUrl,
        attachmentName: announcements.attachmentName,
        attachmentSize: announcements.attachmentSize,
        attachmentType: announcements.attachmentType,
        acknowledgementRequired: announcements.acknowledgementRequired,
        publishedAt: announcements.publishedAt,
        scheduledAt: announcements.scheduledAt,
        expiresAt: announcements.expiresAt,
        version: announcements.version,
        createdBy: announcements.createdBy,
        creatorName: sql<string>`concat(${users.firstName}, ' ', ${users.lastName})`,
        createdAt: announcements.createdAt,
        updatedAt: announcements.updatedAt,
      })
      .from(announcements)
      .leftJoin(companies, eq(announcements.companyId, companies.id))
      .leftJoin(users, eq(announcements.createdBy, users.id));

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const items = await query
      .orderBy(desc(announcements.publishedAt), desc(announcements.createdAt))
      .limit(limit)
      .offset(offset);

    // If employeeId is supplied, attach individual read and acknowledgement status
    const itemIds = items.map((i) => i.id);
    let recipientStatusMap: Record<
      string,
      { isRead: boolean; readAt: Date | null; isAcknowledged: boolean; acknowledgedAt: Date | null }
    > = {};

    let statsMap: Record<
      string,
      { totalRecipients: number; readCount: number; ackCount: number }
    > = {};

    if (itemIds.length > 0) {
      if (employeeId) {
        const statuses = await db
          .select({
            announcementId: announcementRecipients.announcementId,
            isRead: announcementRecipients.isRead,
            readAt: announcementRecipients.readAt,
            isAcknowledged: announcementRecipients.isAcknowledged,
            acknowledgedAt: announcementRecipients.acknowledgedAt,
          })
          .from(announcementRecipients)
          .where(
            and(
              inArray(announcementRecipients.announcementId, itemIds),
              eq(announcementRecipients.employeeId, employeeId)
            )
          );

        for (const s of statuses) {
          recipientStatusMap[s.announcementId] = {
            isRead: s.isRead,
            readAt: s.readAt,
            isAcknowledged: s.isAcknowledged,
            acknowledgedAt: s.acknowledgedAt,
          };
        }
      }

      // Aggregate stats for admin view
      if (isAdminView) {
        const stats = await db
          .select({
            announcementId: announcementRecipients.announcementId,
            totalRecipients: sql<number>`count(*)`,
            readCount: sql<number>`count(*) filter (where ${announcementRecipients.isRead} = true)`,
            ackCount: sql<number>`count(*) filter (where ${announcementRecipients.isAcknowledged} = true)`,
          })
          .from(announcementRecipients)
          .where(inArray(announcementRecipients.announcementId, itemIds))
          .groupBy(announcementRecipients.announcementId);

        for (const st of stats) {
          statsMap[st.announcementId] = {
            totalRecipients: Number(st.totalRecipients || 0),
            readCount: Number(st.readCount || 0),
            ackCount: Number(st.ackCount || 0),
          };
        }
      }
    }

    // Merge recipient tracking into results
    const enrichedItems = items.map((item) => {
      const rec = recipientStatusMap[item.id];
      const st = statsMap[item.id] || { totalRecipients: 0, readCount: 0, ackCount: 0 };
      return {
        ...item,
        isRead: rec ? rec.isRead : false,
        readAt: rec ? rec.readAt : null,
        isAcknowledged: rec ? rec.isAcknowledged : false,
        acknowledgedAt: rec ? rec.acknowledgedAt : null,
        stats: st,
      };
    });

    // Calculate unread announcements count for current user
    let unreadCount = 0;
    let pendingAckCount = 0;

    if (employeeId) {
      // Unread: published announcements that are active where isRead is false or no recipient row
      const unreadList = enrichedItems.filter((i) => i.status === 'PUBLISHED' && !i.isRead);
      unreadCount = unreadList.length;

      const pendingAckList = enrichedItems.filter(
        (i) => i.status === 'PUBLISHED' && i.acknowledgementRequired && !i.isAcknowledged
      );
      pendingAckCount = pendingAckList.length;
    }

    return {
      announcements: enrichedItems,
      total: enrichedItems.length,
      unreadCount,
      pendingAckCount,
      limit,
      offset,
    };
  }

  /**
   * Retrieves single announcement by ID with details, revisions, and recipient metrics.
   */
  public static async getAnnouncementById(
    id: string,
    userId?: string,
    employeeId?: string | null,
    isAdmin = false
  ) {
    const [item] = await db
      .select({
        id: announcements.id,
        companyId: announcements.companyId,
        companyName: companies.companyName,
        title: announcements.title,
        category: announcements.category,
        description: announcements.description,
        descriptionUrdu: announcements.descriptionUrdu,
        language: announcements.language,
        priority: announcements.priority,
        status: announcements.status,
        targetType: announcements.targetType,
        targetCompanies: announcements.targetCompanies,
        targetLocations: announcements.targetLocations,
        targetDepartments: announcements.targetDepartments,
        targetDesignations: announcements.targetDesignations,
        targetEmployeeIds: announcements.targetEmployeeIds,
        attachmentUrl: announcements.attachmentUrl,
        attachmentName: announcements.attachmentName,
        attachmentSize: announcements.attachmentSize,
        attachmentType: announcements.attachmentType,
        acknowledgementRequired: announcements.acknowledgementRequired,
        publishedAt: announcements.publishedAt,
        scheduledAt: announcements.scheduledAt,
        expiresAt: announcements.expiresAt,
        version: announcements.version,
        createdBy: announcements.createdBy,
        creatorName: sql<string>`concat(${users.firstName}, ' ', ${users.lastName})`,
        createdAt: announcements.createdAt,
        updatedAt: announcements.updatedAt,
      })
      .from(announcements)
      .leftJoin(companies, eq(announcements.companyId, companies.id))
      .leftJoin(users, eq(announcements.createdBy, users.id))
      .where(eq(announcements.id, id))
      .limit(1);

    if (!item) return null;

    // Recipient status for the viewer
    let userRecipient = null;
    if (employeeId) {
      const [rec] = await db
        .select()
        .from(announcementRecipients)
        .where(
          and(
            eq(announcementRecipients.announcementId, id),
            eq(announcementRecipients.employeeId, employeeId)
          )
        )
        .limit(1);

      userRecipient = rec || null;
    }

    // Revision history
    const revisions = await db
      .select({
        id: announcementRevisions.id,
        version: announcementRevisions.version,
        title: announcementRevisions.title,
        description: announcementRevisions.description,
        changeSummary: announcementRevisions.changeSummary,
        changedBy: announcementRevisions.changedBy,
        changerName: sql<string>`concat(${users.firstName}, ' ', ${users.lastName})`,
        createdAt: announcementRevisions.createdAt,
      })
      .from(announcementRevisions)
      .leftJoin(users, eq(announcementRevisions.changedBy, users.id))
      .where(eq(announcementRevisions.announcementId, id))
      .orderBy(desc(announcementRevisions.version));

    // Stats
    let stats = { totalRecipients: 0, readCount: 0, ackCount: 0, pendingAckCount: 0 };
    if (isAdmin) {
      const [st] = await db
        .select({
          totalRecipients: sql<number>`count(*)`,
          readCount: sql<number>`count(*) filter (where ${announcementRecipients.isRead} = true)`,
          ackCount: sql<number>`count(*) filter (where ${announcementRecipients.isAcknowledged} = true)`,
        })
        .from(announcementRecipients)
        .where(eq(announcementRecipients.announcementId, id));

      if (st) {
        const total = Number(st.totalRecipients || 0);
        const acks = Number(st.ackCount || 0);
        stats = {
          totalRecipients: total,
          readCount: Number(st.readCount || 0),
          ackCount: acks,
          pendingAckCount: Math.max(0, total - acks),
        };
      }
    }

    return {
      ...item,
      isRead: userRecipient?.isRead ?? false,
      readAt: userRecipient?.readAt ?? null,
      isAcknowledged: userRecipient?.isAcknowledged ?? false,
      acknowledgedAt: userRecipient?.acknowledgedAt ?? null,
      revisions,
      stats,
    };
  }

  /**
   * Creates a new announcement.
   */
  public static async createAnnouncement(
    input: CreateAnnouncementInput,
    userId?: string
  ) {
    const status = input.status || 'DRAFT';
    const now = new Date();
    const publishedAt = status === 'PUBLISHED' ? input.publishedAt || now : null;

    const [created] = await db
      .insert(announcements)
      .values({
        companyId: input.companyId || null,
        title: input.title.trim(),
        category: input.category || 'GENERAL',
        description: input.description.trim(),
        descriptionUrdu: input.descriptionUrdu ? input.descriptionUrdu.trim() : null,
        language: input.language || 'EN',
        priority: input.priority || 'NORMAL',
        status,
        targetType: input.targetType || 'ALL',
        targetCompanies: input.targetCompanies ? JSON.stringify(input.targetCompanies) : null,
        targetLocations: input.targetLocations ? JSON.stringify(input.targetLocations) : null,
        targetDepartments: input.targetDepartments ? JSON.stringify(input.targetDepartments) : null,
        targetDesignations: input.targetDesignations ? JSON.stringify(input.targetDesignations) : null,
        targetEmployeeIds: input.targetEmployeeIds ? JSON.stringify(input.targetEmployeeIds) : null,
        attachmentUrl: input.attachmentUrl || null,
        attachmentName: input.attachmentName || null,
        attachmentSize: input.attachmentSize || null,
        attachmentType: input.attachmentType || null,
        acknowledgementRequired: Boolean(input.acknowledgementRequired),
        publishedAt,
        scheduledAt: input.scheduledAt || null,
        expiresAt: input.expiresAt || null,
        version: 1,
        createdBy: userId || null,
        updatedBy: userId || null,
        publishedBy: status === 'PUBLISHED' ? userId || null : null,
      })
      .returning();

    // If published immediately, populate recipients and emit in-app notifications
    if (status === 'PUBLISHED') {
      await this.populateRecipients(created.id);
      await this.sendAnnouncementNotifications(created.id, 'PUBLISHED');
    }

    return created;
  }

  /**
   * Updates an announcement, preserving revision history if published.
   */
  public static async updateAnnouncement(
    id: string,
    input: UpdateAnnouncementInput,
    userId?: string
  ) {
    const [existing] = await db
      .select()
      .from(announcements)
      .where(eq(announcements.id, id))
      .limit(1);

    if (!existing) {
      throw new Error('Announcement not found');
    }

    const now = new Date();
    const isMaterialChange =
      (input.title && input.title !== existing.title) ||
      (input.description && input.description !== existing.description) ||
      (input.category && input.category !== existing.category) ||
      (input.priority && input.priority !== existing.priority);

    // Save revision history if previously published and content modified
    if (existing.status === 'PUBLISHED' && isMaterialChange) {
      await db.insert(announcementRevisions).values({
        announcementId: id,
        version: existing.version,
        title: existing.title,
        description: existing.description,
        changeSummary: input.changeSummary || 'Material content revision updated by HR Administrator',
        changedBy: userId || null,
      });
    }

    const nextVersion = isMaterialChange ? existing.version + 1 : existing.version;
    const nextStatus = input.status || existing.status;
    const wasJustPublished = existing.status !== 'PUBLISHED' && nextStatus === 'PUBLISHED';

    const [updated] = await db
      .update(announcements)
      .set({
        companyId: input.companyId !== undefined ? input.companyId : existing.companyId,
        title: input.title ? input.title.trim() : existing.title,
        category: input.category || existing.category,
        description: input.description ? input.description.trim() : existing.description,
        descriptionUrdu: input.descriptionUrdu !== undefined ? input.descriptionUrdu : existing.descriptionUrdu,
        language: input.language || existing.language,
        priority: input.priority || existing.priority,
        status: nextStatus,
        targetType: input.targetType || existing.targetType,
        targetCompanies: input.targetCompanies !== undefined ? JSON.stringify(input.targetCompanies) : existing.targetCompanies,
        targetLocations: input.targetLocations !== undefined ? JSON.stringify(input.targetLocations) : existing.targetLocations,
        targetDepartments: input.targetDepartments !== undefined ? JSON.stringify(input.targetDepartments) : existing.targetDepartments,
        targetDesignations: input.targetDesignations !== undefined ? JSON.stringify(input.targetDesignations) : existing.targetDesignations,
        targetEmployeeIds: input.targetEmployeeIds !== undefined ? JSON.stringify(input.targetEmployeeIds) : existing.targetEmployeeIds,
        attachmentUrl: input.attachmentUrl !== undefined ? input.attachmentUrl : existing.attachmentUrl,
        attachmentName: input.attachmentName !== undefined ? input.attachmentName : existing.attachmentName,
        attachmentSize: input.attachmentSize !== undefined ? input.attachmentSize : existing.attachmentSize,
        attachmentType: input.attachmentType !== undefined ? input.attachmentType : existing.attachmentType,
        acknowledgementRequired: input.acknowledgementRequired !== undefined ? Boolean(input.acknowledgementRequired) : existing.acknowledgementRequired,
        publishedAt: wasJustPublished ? now : input.publishedAt !== undefined ? input.publishedAt : existing.publishedAt,
        scheduledAt: input.scheduledAt !== undefined ? input.scheduledAt : existing.scheduledAt,
        expiresAt: input.expiresAt !== undefined ? input.expiresAt : existing.expiresAt,
        version: nextVersion,
        updatedBy: userId || existing.updatedBy,
        publishedBy: wasJustPublished ? userId || null : existing.publishedBy,
        updatedAt: now,
      })
      .where(eq(announcements.id, id))
      .returning();

    // Re-populate recipients if just published or targeting changed
    if (wasJustPublished || (nextStatus === 'PUBLISHED' && input.targetType !== undefined)) {
      await this.populateRecipients(id);
      if (wasJustPublished) {
        await this.sendAnnouncementNotifications(id, 'PUBLISHED');
      }
    }

    return updated;
  }

  /**
   * Withdraws a published announcement, marking it ARCHIVED and recording an audit trail.
   */
  public static async withdrawAnnouncement(id: string, userId?: string, reason?: string) {
    return this.updateAnnouncement(
      id,
      {
        status: 'ARCHIVED',
        changeSummary: reason ? `Withdrawn: ${reason}` : 'Withdrawn from circulation by HR Administrator',
      },
      userId
    );
  }

  /**
   * Archives an announcement for historical audit record retention.
   */
  public static async archiveAnnouncement(id: string, userId?: string) {
    return this.updateAnnouncement(
      id,
      {
        status: 'ARCHIVED',
        changeSummary: 'Archived into compliance historical records',
      },
      userId
    );
  }

  /**
   * Marks an announcement as read by employee.
   */
  public static async markAsRead(
    announcementId: string,
    employeeId: string,
    userId?: string
  ) {
    const now = new Date();

    const [existing] = await db
      .select()
      .from(announcementRecipients)
      .where(
        and(
          eq(announcementRecipients.announcementId, announcementId),
          eq(announcementRecipients.employeeId, employeeId)
        )
      )
      .limit(1);

    if (existing) {
      if (!existing.isRead) {
        await db
          .update(announcementRecipients)
          .set({ isRead: true, readAt: now })
          .where(eq(announcementRecipients.id, existing.id));
      }
      return { success: true, isRead: true, readAt: existing.readAt || now };
    } else {
      // Auto-create recipient row on read
      const [created] = await db
        .insert(announcementRecipients)
        .values({
          announcementId,
          employeeId,
          userId: userId || null,
          isRead: true,
          readAt: now,
          isAcknowledged: false,
        })
        .returning();

      return { success: true, isRead: true, readAt: created.readAt };
    }
  }

  /**
   * Acknowledges an announcement.
   */
  public static async acknowledge(
    announcementId: string,
    employeeId: string,
    userId?: string,
    notes?: string
  ) {
    const now = new Date();

    const [existing] = await db
      .select()
      .from(announcementRecipients)
      .where(
        and(
          eq(announcementRecipients.announcementId, announcementId),
          eq(announcementRecipients.employeeId, employeeId)
        )
      )
      .limit(1);

    if (existing) {
      const [updated] = await db
        .update(announcementRecipients)
        .set({
          isRead: true,
          readAt: existing.readAt || now,
          isAcknowledged: true,
          acknowledgedAt: now,
          acknowledgementNotes: notes ? notes.trim() : null,
        })
        .where(eq(announcementRecipients.id, existing.id))
        .returning();

      return { success: true, recipient: updated };
    } else {
      const [created] = await db
        .insert(announcementRecipients)
        .values({
          announcementId,
          employeeId,
          userId: userId || null,
          isRead: true,
          readAt: now,
          isAcknowledged: true,
          acknowledgedAt: now,
          acknowledgementNotes: notes ? notes.trim() : null,
        })
        .returning();

      return { success: true, recipient: created };
    }
  }

  /**
   * Retrieves detailed acknowledgement report for an announcement.
   */
  public static async getAcknowledgementReport(
    announcementId: string,
    filters?: {
      departmentId?: string;
      locationId?: string;
      status?: 'ALL' | 'READ' | 'UNREAD' | 'ACKNOWLEDGED' | 'PENDING';
      search?: string;
      limit?: number;
      offset?: number;
    }
  ) {
    const { departmentId, locationId, status = 'ALL', search, limit = 100, offset = 0 } = filters || {};

    const conditions = [eq(announcementRecipients.announcementId, announcementId)];

    if (departmentId && departmentId !== 'ALL') {
      conditions.push(eq(employees.departmentId, departmentId));
    }

    if (locationId && locationId !== 'ALL') {
      conditions.push(eq(employees.locationId, locationId));
    }

    if (status === 'READ') {
      conditions.push(eq(announcementRecipients.isRead, true));
    } else if (status === 'UNREAD') {
      conditions.push(eq(announcementRecipients.isRead, false));
    } else if (status === 'ACKNOWLEDGED') {
      conditions.push(eq(announcementRecipients.isAcknowledged, true));
    } else if (status === 'PENDING') {
      conditions.push(eq(announcementRecipients.isAcknowledged, false));
    }

    if (search && search.trim()) {
      const term = `%${search.trim()}%`;
      conditions.push(
        or(
          ilike(employees.fullName, term),
          ilike(employees.employeeId, term),
          ilike(employees.officialEmail, term)
        )
      );
    }

    const query = db
      .select({
        id: announcementRecipients.id,
        employeeId: employees.id,
        employeeCode: employees.employeeId,
        fullName: employees.fullName,
        email: employees.officialEmail,
        companyName: companies.companyName,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
        locationName: locations.locationName,
        isRead: announcementRecipients.isRead,
        readAt: announcementRecipients.readAt,
        isAcknowledged: announcementRecipients.isAcknowledged,
        acknowledgedAt: announcementRecipients.acknowledgedAt,
        acknowledgementNotes: announcementRecipients.acknowledgementNotes,
      })
      .from(announcementRecipients)
      .innerJoin(employees, eq(announcementRecipients.employeeId, employees.id))
      .leftJoin(companies, eq(employees.companyId, companies.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(locations, eq(employees.locationId, locations.id))
      .where(and(...conditions))
      .orderBy(employees.fullName)
      .limit(limit)
      .offset(offset);

    const rows = await query;

    // Overall metrics for this announcement
    const [stats] = await db
      .select({
        totalTargeted: sql<number>`count(*)`,
        totalRead: sql<number>`count(*) filter (where ${announcementRecipients.isRead} = true)`,
        totalAcknowledged: sql<number>`count(*) filter (where ${announcementRecipients.isAcknowledged} = true)`,
      })
      .from(announcementRecipients)
      .where(eq(announcementRecipients.announcementId, announcementId));

    const total = Number(stats?.totalTargeted || 0);
    const read = Number(stats?.totalRead || 0);
    const acked = Number(stats?.totalAcknowledged || 0);
    const pending = Math.max(0, total - acked);

    return {
      report: rows,
      summary: {
        totalTargeted: total,
        totalRead: read,
        totalAcknowledged: acked,
        pendingAcknowledgement: pending,
        readRatePercent: total > 0 ? Math.round((read / total) * 100) : 0,
        ackRatePercent: total > 0 ? Math.round((acked / total) * 100) : 0,
      },
      limit,
      offset,
    };
  }

  /**
   * Generates a comprehensive Excel (.xlsx) workbook for an announcement's recipient audit ledger.
   */
  public static async exportAcknowledgementReportToExcel(announcementId: string): Promise<Buffer> {
    const reportData = await this.getAcknowledgementReport(announcementId, { limit: 10000 });
    const [ann] = await db.select().from(announcements).where(eq(announcements.id, announcementId));

    if (!ann) {
      throw new Error('Announcement not found');
    }

    const wb = XLSX.utils.book_new();

    // Sheet 1: Executive Summary
    const summaryData = [
      ['HRMS ANNOUNCEMENT ACKNOWLEDGEMENT & READ RECEIPT REPORT'],
      ['Generated On', new Date().toLocaleString('en-PK', { timeZone: 'Asia/Karachi' }) + ' (PKT)'],
      [],
      ['METADATA ATTRIBUTE', 'VALUE'],
      ['Announcement Title', ann.title],
      ['Category', ann.category],
      ['Priority Level', ann.priority],
      ['Current Status', ann.status],
      ['Published At', ann.publishedAt ? new Date(ann.publishedAt).toLocaleString() : 'N/A'],
      ['Expiry Date', ann.expiresAt ? new Date(ann.expiresAt).toLocaleString() : 'No Expiry'],
      ['Acknowledgement Mandatory', ann.acknowledgementRequired ? 'YES' : 'NO'],
      ['Revision Version', `v${ann.version}`],
      [],
      ['RECIPIENT COMPLIANCE METRIC', 'COUNT', 'PERCENTAGE'],
      ['Total Targeted Recipients', reportData.summary.totalTargeted, '100%'],
      ['Total Viewed / Read', reportData.summary.totalRead, `${reportData.summary.readRatePercent}%`],
      ['Total Acknowledged', reportData.summary.totalAcknowledged, `${reportData.summary.ackRatePercent}%`],
      ['Pending Acknowledgement', reportData.summary.pendingAcknowledgement, `${100 - reportData.summary.ackRatePercent}%`],
    ];
    const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

    // Sheet 2: Recipient Audit Ledger
    const ledgerRows = reportData.report.map((r, idx) => ({
      'S.No': idx + 1,
      'Employee Code': r.employeeCode || 'N/A',
      'Employee Name': r.fullName,
      'Official Email': r.email || 'N/A',
      'Company': r.companyName || 'N/A',
      'Department': r.departmentName || 'N/A',
      'Designation': r.designationName || 'N/A',
      'Location / Plant': r.locationName || 'N/A',
      'Read Status': r.isRead ? 'READ' : 'UNREAD',
      'Read Timestamp': r.readAt ? new Date(r.readAt).toLocaleString('en-PK', { timeZone: 'Asia/Karachi' }) : 'Pending',
      'Acknowledgement Status': r.isAcknowledged ? 'ACKNOWLEDGED' : 'PENDING',
      'Acknowledged Timestamp': r.acknowledgedAt ? new Date(r.acknowledgedAt).toLocaleString('en-PK', { timeZone: 'Asia/Karachi' }) : 'Pending',
      'Employee Notes': r.acknowledgementNotes || '',
    }));
    const wsLedger = XLSX.utils.json_to_sheet(ledgerRows);
    XLSX.utils.book_append_sheet(wb, wsLedger, 'Recipient Ledger');

    return await XLSX.writeBuffer(wb);
  }

  /**
   * Retrieves overall HR KPI summary for announcements.
   */
  public static async getKpis(companyId?: string | null) {
    await this.autoProcessLifecycle();

    const companyCondition = companyId && companyId !== 'ALL'
      ? or(eq(announcements.companyId, companyId), isNull(announcements.companyId))
      : undefined;

    const [totals] = await db
      .select({
        totalAnnouncements: sql<number>`count(*)`,
        draftCount: sql<number>`count(*) filter (where ${announcements.status} = 'DRAFT')`,
        scheduledCount: sql<number>`count(*) filter (where ${announcements.status} = 'SCHEDULED')`,
        publishedCount: sql<number>`count(*) filter (where ${announcements.status} = 'PUBLISHED')`,
        expiredCount: sql<number>`count(*) filter (where ${announcements.status} = 'EXPIRED')`,
        archivedCount: sql<number>`count(*) filter (where ${announcements.status} = 'ARCHIVED')`,
        urgentCount: sql<number>`count(*) filter (where ${announcements.priority} = 'URGENT' and ${announcements.status} = 'PUBLISHED')`,
        importantCount: sql<number>`count(*) filter (where ${announcements.priority} = 'IMPORTANT' and ${announcements.status} = 'PUBLISHED')`,
      })
      .from(announcements)
      .where(companyCondition ? companyCondition : sql`1=1`);

    const [recipientStats] = await db
      .select({
        totalRecipients: sql<number>`count(*)`,
        totalRead: sql<number>`count(*) filter (where ${announcementRecipients.isRead} = true)`,
        totalAcknowledged: sql<number>`count(*) filter (where ${announcementRecipients.isAcknowledged} = true)`,
      })
      .from(announcementRecipients);

    const totalRecipients = Number(recipientStats?.totalRecipients || 0);
    const totalAcknowledged = Number(recipientStats?.totalAcknowledged || 0);

    return {
      totalAnnouncements: Number(totals?.totalAnnouncements || 0),
      draftCount: Number(totals?.draftCount || 0),
      scheduledCount: Number(totals?.scheduledCount || 0),
      publishedCount: Number(totals?.publishedCount || 0),
      expiredCount: Number(totals?.expiredCount || 0),
      archivedCount: Number(totals?.archivedCount || 0),
      urgentCount: Number(totals?.urgentCount || 0),
      importantCount: Number(totals?.importantCount || 0),
      totalRecipients,
      totalRead: Number(recipientStats?.totalRead || 0),
      totalAcknowledged,
      pendingAcknowledgements: Math.max(0, totalRecipients - totalAcknowledged),
    };
  }
}
