import { Router, type Response } from 'express';
import { and, desc, eq, ilike, inArray, isNull, or, sql } from 'drizzle-orm';
import path from 'path';
import fs from 'fs';
import { db } from '../db/index.ts';
import {
  announcements,
  announcementRecipients,
  announcementRevisions,
  companies,
  departments,
  designations,
  employees,
  locations,
  notificationDeliveryLogs,
  notificationEmailConfigs,
  notificationEvents,
  notificationPreferences,
  notifications,
  notificationTemplates,
  roles,
  userRoles,
  users,
} from '../db/schema.ts';
import { type AuthRequest } from '../middleware/auth.ts';
import { logAudit } from '../middleware/audit.ts';
import { NotificationService } from './services/notificationService.ts';
import { NotificationSchedulerService } from './services/notificationSchedulerService.ts';
import { AnnouncementService } from './services/announcementService.ts';
import { PollService } from './services/pollService.ts';
import { SurveyService } from './services/surveyService.ts';
import { SuggestionService } from './services/suggestionService.ts';
import { EventService } from './services/eventService.ts';
import { sanitizeUuid, sanitizeString, sanitizeNumber } from './utils/sanitize.ts';

export const notificationRouter = Router();

async function resolveCurrentEmployeeId(userEmail?: string): Promise<string | null> {
  if (!userEmail) return null;
  const [emp] = await db
    .select({ id: employees.id })
    .from(employees)
    .where(or(eq(employees.officialEmail, userEmail), eq(employees.personalEmail, userEmail)))
    .limit(1);
  return emp?.id || null;
}

// ==========================================
// 1. IN-APP NOTIFICATIONS (HEADER & INBOX)
// ==========================================

/**
 * GET /api/notifications
 * Retrieves user/employee in-app notifications with unread counts and filters.
 */
notificationRouter.get('/notifications', async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.dbUser?.id;
    const employeeId = req.dbUser?.employeeId || (await resolveCurrentEmployeeId(req.dbUser?.email));

    const filter = (req.query.filter as string) || 'all'; // 'all' | 'unread' | 'read'
    const category = req.query.category as string;
    const search = req.query.search as string;
    const limit = Math.min(parseInt(req.query.limit as string) || 30, 100);
    const offset = parseInt(req.query.offset as string) || 0;

    const userConditions = [];
    if (userId) userConditions.push(eq(notifications.userId, userId));
    if (employeeId) userConditions.push(eq(notifications.employeeId, employeeId));

    // Base target condition (matches current user OR current employee)
    // If neither userId nor employeeId is resolved, strictly return empty to prevent data leaks
    if (userConditions.length === 0) {
      return res.json({
        notifications: [],
        unreadCount: 0,
        total: 0,
        limit,
        offset,
      });
    }

    const baseTargetCondition = or(...userConditions)!;
    const conditions = [baseTargetCondition];

    // Restrict administrative notifications for non-admin employees
    const isAdmin = Boolean(
      req.dbUser?.isSuperAdmin ||
      (req.effectiveAccess?.roles || []).some((r: any) =>
        ['SUPER_ADMIN', 'SYS_ADMIN', 'HR_ADMIN', 'HR_MANAGER'].includes(r.roleCode?.toUpperCase())
      )
    );

    if (!isAdmin) {
      // Non-admin / ESS employees should never receive administrative system alerts or management approval tasks
      conditions.push(
        sql`(${notifications.category} IS NULL OR ${notifications.category} NOT IN ('SECURITY', 'SYSTEM_ADMIN'))`
      );
      conditions.push(
        sql`(${notifications.sourceModule} IS NULL OR ${notifications.sourceModule} NOT IN ('SECURITY', 'SYSTEM_ADMIN'))`
      );
      conditions.push(
        sql`(${notifications.title} NOT LIKE '%Pending % Approval%' AND ${notifications.title} NOT LIKE '%Notice: Probation%' AND ${notifications.title} NOT LIKE '%Contract Expiry%')`
      );
    }

    if (filter === 'unread') {
      conditions.push(eq(notifications.isRead, false));
    } else if (filter === 'read') {
      conditions.push(eq(notifications.isRead, true));
    }

    if (category && category !== 'ALL') {
      conditions.push(eq(notifications.category, category));
    }

    if (search && search.trim()) {
      const term = `%${search.trim()}%`;
      conditions.push(or(ilike(notifications.title, term), ilike(notifications.message, term)));
    }

    let query = db
      .select({
        id: notifications.id,
        companyId: notifications.companyId,
        title: notifications.title,
        message: notifications.message,
        type: notifications.type,
        category: notifications.category,
        priority: notifications.priority,
        sourceModule: notifications.sourceModule,
        actionUrl: notifications.actionUrl,
        isRead: notifications.isRead,
        createdAt: notifications.createdAt,
      })
      .from(notifications);

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const items = await query.orderBy(desc(notifications.createdAt)).limit(limit).offset(offset);

    // Calculate unread count
    const unreadConditions = [eq(notifications.isRead, false)];
    if (baseTargetCondition) unreadConditions.push(baseTargetCondition);

    const [unreadCountRes] = await db
      .select({ count: sql<number>`count(*)` })
      .from(notifications)
      .where(and(...unreadConditions));

    res.json({
      notifications: items,
      unreadCount: Number(unreadCountRes?.count || 0),
      total: items.length,
      limit,
      offset,
    });
  } catch (error: any) {
    console.error('[notificationRoutes] Failed to fetch notifications:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch notifications' });
  }
});

/**
 * PATCH /api/notifications/:id/read
 * Mark a single in-app notification as read.
 */
notificationRouter.patch('/notifications/:id/read', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const [updated] = await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.id, id))
      .returning();

    res.json({ success: true, notification: updated });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to mark notification as read' });
  }
});

/**
 * POST /api/notifications/mark-all-read
 * Mark all notifications as read for current user.
 */
notificationRouter.post('/notifications/mark-all-read', async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.dbUser?.id;
    const employeeId = await resolveCurrentEmployeeId(req.dbUser?.email);

    const userConditions = [];
    if (userId) userConditions.push(eq(notifications.userId, userId));
    if (employeeId) userConditions.push(eq(notifications.employeeId, employeeId));

    if (userConditions.length > 0) {
      await db
        .update(notifications)
        .set({ isRead: true })
        .where(and(or(...userConditions), eq(notifications.isRead, false)));
    } else {
      // Demo fallback: mark all unread notifications as read
      await db
        .update(notifications)
        .set({ isRead: true })
        .where(eq(notifications.isRead, false));
    }

    res.json({ success: true, message: 'All notifications marked as read' });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to mark all notifications as read' });
  }
});

// ==========================================
// 2. TEMPLATES MANAGEMENT (BILINGUAL EN / UR)
// ==========================================

/**
 * GET /api/notifications/templates
 */
notificationRouter.get('/notifications/templates', async (req: AuthRequest, res: Response) => {
  try {
    const category = req.query.category as string;
    const module = req.query.module as string;
    const language = req.query.language as string;

    const conditions = [];
    if (category && category !== 'ALL') conditions.push(eq(notificationTemplates.category, category));
    if (module && module !== 'ALL') conditions.push(eq(notificationTemplates.sourceModule, module));
    if (language && language !== 'ALL') conditions.push(eq(notificationTemplates.language, language));

    let query = db.select().from(notificationTemplates);
    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    let list = await query.orderBy(notificationTemplates.templateCode, notificationTemplates.language);

    // Auto seed default bilingual templates if table is currently empty
    if (list.length === 0) {
      await NotificationService.seedDefaultTemplates();
      list = await db.select().from(notificationTemplates).orderBy(notificationTemplates.templateCode);
    }

    res.json({ templates: list });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch templates' });
  }
});

/**
 * POST /api/notifications/templates
 */
notificationRouter.post('/notifications/templates', async (req: AuthRequest, res: Response) => {
  try {
    const body = req.body;
    if (!body.templateCode || !body.templateName || !body.body) {
      return res.status(400).json({ error: 'templateCode, templateName, and body are required' });
    }

    const [created] = await db
      .insert(notificationTemplates)
      .values({
        templateCode: body.templateCode.toUpperCase().trim(),
        templateName: body.templateName.trim(),
        category: body.category || 'GENERAL',
        sourceModule: body.sourceModule || 'SYSTEM',
        eventType: body.eventType || body.templateCode.toUpperCase().trim(),
        channel: body.channel || 'ALL',
        language: body.language || 'EN',
        subject: sanitizeString(body.subject),
        body: body.body.trim(),
        availableVariablesJson: body.availableVariablesJson
          ? (typeof body.availableVariablesJson === 'string'
              ? body.availableVariablesJson
              : JSON.stringify(body.availableVariablesJson))
          : null,
        isMandatory: Boolean(body.isMandatory),
        isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Notifications',
      tableName: 'notification_templates',
      recordId: created.id,
      newState: created,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json(created);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create template' });
  }
});

/**
 * PUT /api/notifications/templates/:id
 */
notificationRouter.put('/notifications/templates/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const body = req.body;

    const [existing] = await db
      .select()
      .from(notificationTemplates)
      .where(eq(notificationTemplates.id, id));

    if (!existing) {
      return res.status(404).json({ error: 'Template not found' });
    }

    const [updated] = await db
      .update(notificationTemplates)
      .set({
        templateName: body.templateName?.trim() || existing.templateName,
        category: body.category || existing.category,
        sourceModule: body.sourceModule || existing.sourceModule,
        channel: body.channel || existing.channel,
        subject: body.subject !== undefined ? sanitizeString(body.subject) : existing.subject,
        body: body.body !== undefined ? body.body.trim() : existing.body,
        availableVariablesJson: body.availableVariablesJson !== undefined
          ? (typeof body.availableVariablesJson === 'string'
              ? body.availableVariablesJson
              : JSON.stringify(body.availableVariablesJson))
          : existing.availableVariablesJson,
        version: existing.version + 1,
        isMandatory: body.isMandatory !== undefined ? Boolean(body.isMandatory) : existing.isMandatory,
        isActive: body.isActive !== undefined ? Boolean(body.isActive) : existing.isActive,
        updatedAt: new Date(),
      })
      .where(eq(notificationTemplates.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Notifications',
      tableName: 'notification_templates',
      recordId: id,
      previousState: existing,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update template' });
  }
});

/**
 * POST /api/notifications/templates/preview
 * Live preview of subject and body with sample interpolation values.
 */
notificationRouter.post('/notifications/templates/preview', async (req: AuthRequest, res: Response) => {
  try {
    const { templateCode, language = 'EN', sampleData = {} } = req.body;
    const defaultSample = {
      employee_name: 'Muhammad Farhan',
      employee_id: 'EMP-10023',
      department_name: 'Operations & Engineering',
      company_name: 'Indus Industries Limited',
      leave_type: 'Annual Leave',
      request_reference: 'LR-2026-0941',
      start_date: '2026-11-15',
      end_date: '2026-11-18',
      days: '4',
      approver_name: 'Hassan Amjad (Operations Manager)',
      years_completed: '5',
      probation_end_date: '2026-12-01',
      days_left: '15 day(s)',
      document_type: 'CNIC / National Identity Card',
      document_number: '42101-9876543-1',
      expiry_date: '2026-12-31',
      attendance_date: '2026-11-08',
      exception_type: 'Missing IN Punch',
      shift_name: 'Morning Shift (09:00 - 18:00)',
      sla_deadline: '2026-11-10 17:00 PKT',
      module_name: 'Leave Application',
      rejection_reason: 'Operational exigency during audit week',
      ...sampleData,
    };

    const rendered = await NotificationService.renderTemplate(templateCode, language, defaultSample);
    const htmlPreview = NotificationService.wrapHtmlEmail(rendered.subject, rendered.body, '/preview', language);

    res.json({
      rendered,
      htmlPreview,
      language,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Template preview generation failed' });
  }
});

// ==========================================
// 3. EMAIL CONFIGURATION & TEST DISPATCH
// ==========================================

/**
 * GET /api/notifications/email-config
 */
notificationRouter.get('/notifications/email-config', async (req: AuthRequest, res: Response) => {
  try {
    const companyId = req.query.companyId as string;
    const config = await NotificationService.getActiveEmailConfig(companyId);

    // Mask password before returning to client
    const safeConfig = {
      ...config,
      smtpPassword: config.smtpPassword ? '••••••••••••' : '',
      hasPassword: Boolean(config.smtpPassword),
    };

    res.json(safeConfig);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch email configuration' });
  }
});

/**
 * POST /api/notifications/email-config
 */
notificationRouter.post('/notifications/email-config', async (req: AuthRequest, res: Response) => {
  try {
    const body = req.body;
    const targetCompanyId = sanitizeUuid(body.companyId);

    // Look for existing config for this scope
    const existing = await db
      .select()
      .from(notificationEmailConfigs)
      .where(targetCompanyId ? eq(notificationEmailConfigs.companyId, targetCompanyId) : isNull(notificationEmailConfigs.companyId))
      .limit(1);

    const passwordToStore =
      body.smtpPassword && body.smtpPassword !== '••••••••••••'
        ? body.smtpPassword
        : existing[0]?.smtpPassword || '';

    let savedConfig;
    if (existing.length > 0) {
      [savedConfig] = await db
        .update(notificationEmailConfigs)
        .set({
          providerType: body.providerType || 'SMTP',
          smtpHost: sanitizeString(body.smtpHost),
          smtpPort: sanitizeNumber(body.smtpPort, 587),
          smtpSecure: Boolean(body.smtpSecure),
          smtpUsername: sanitizeString(body.smtpUsername),
          smtpPassword: passwordToStore,
          senderEmail: sanitizeString(body.senderEmail) || 'noreply@indushrms.com',
          senderName: sanitizeString(body.senderName) || 'Indus HRMS Notifications',
          replyToEmail: sanitizeString(body.replyToEmail),
          isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
          updatedAt: new Date(),
        })
        .where(eq(notificationEmailConfigs.id, existing[0].id))
        .returning();
    } else {
      [savedConfig] = await db
        .insert(notificationEmailConfigs)
        .values({
          companyId: targetCompanyId,
          providerType: body.providerType || 'SMTP',
          smtpHost: sanitizeString(body.smtpHost),
          smtpPort: sanitizeNumber(body.smtpPort, 587),
          smtpSecure: Boolean(body.smtpSecure),
          smtpUsername: sanitizeString(body.smtpUsername),
          smtpPassword: passwordToStore,
          senderEmail: sanitizeString(body.senderEmail) || 'noreply@indushrms.com',
          senderName: sanitizeString(body.senderName) || 'Indus HRMS Notifications',
          replyToEmail: sanitizeString(body.replyToEmail),
          isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
        })
        .returning();
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Notifications',
      tableName: 'notification_email_configs',
      recordId: savedConfig.id,
      newState: { ...savedConfig, smtpPassword: '[PROTECTED]' },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({
      success: true,
      config: {
        ...savedConfig,
        smtpPassword: savedConfig.smtpPassword ? '••••••••••••' : '',
        hasPassword: Boolean(savedConfig.smtpPassword),
      },
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to save email configuration' });
  }
});

/**
 * POST /api/notifications/email-config/test
 * Sends a real live test email and measures diagnostic connection time.
 */
notificationRouter.post('/notifications/email-config/test', async (req: AuthRequest, res: Response) => {
  try {
    const { targetEmail, config } = req.body;
    if (!targetEmail || !targetEmail.includes('@')) {
      return res.status(400).json({ error: 'A valid recipient email address is required' });
    }

    // Resolve actual password if masked
    let effectiveConfig = config;
    if (!effectiveConfig || effectiveConfig.smtpPassword === '••••••••••••' || !effectiveConfig.smtpPassword) {
      const dbConfig = await NotificationService.getActiveEmailConfig(config?.companyId);
      effectiveConfig = {
        ...effectiveConfig,
        smtpPassword: dbConfig.smtpPassword,
        smtpHost: effectiveConfig?.smtpHost || dbConfig.smtpHost,
        smtpPort: effectiveConfig?.smtpPort || dbConfig.smtpPort,
        smtpSecure: effectiveConfig?.smtpSecure !== undefined ? effectiveConfig.smtpSecure : dbConfig.smtpSecure,
        smtpUsername: effectiveConfig?.smtpUsername || dbConfig.smtpUsername,
        senderEmail: effectiveConfig?.senderEmail || dbConfig.senderEmail,
        senderName: effectiveConfig?.senderName || dbConfig.senderName,
      };
    }

    const result = await NotificationService.testEmailConfig(effectiveConfig, targetEmail.trim());
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message || 'Test email failed' });
  }
});

// ==========================================
// 4. USER & EMPLOYEE PREFERENCES
// ==========================================

/**
 * GET /api/notifications/preferences
 */
notificationRouter.get('/notifications/preferences', async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.dbUser?.id;
    const employeeId = await resolveCurrentEmployeeId(req.dbUser?.email);

    const prefs = await NotificationService.getPreferences(userId, employeeId || undefined);
    res.json(prefs);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch preferences' });
  }
});

/**
 * PUT /api/notifications/preferences
 */
notificationRouter.put('/notifications/preferences', async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.dbUser?.id;
    const employeeId = await resolveCurrentEmployeeId(req.dbUser?.email);
    const body = req.body;

    const conditions = [];
    if (userId) conditions.push(eq(notificationPreferences.userId, userId));
    if (employeeId) conditions.push(eq(notificationPreferences.employeeId, employeeId));

    const existing = conditions.length > 0
      ? await db.select().from(notificationPreferences).where(or(...conditions)).limit(1)
      : [];

    let saved;
    if (existing.length > 0) {
      [saved] = await db
        .update(notificationPreferences)
        .set({
          preferredLanguage: body.preferredLanguage || existing[0].preferredLanguage,
          emailEnabled: body.emailEnabled !== undefined ? Boolean(body.emailEnabled) : existing[0].emailEnabled,
          inAppEnabled: body.inAppEnabled !== undefined ? Boolean(body.inAppEnabled) : existing[0].inAppEnabled,
          optionalBirthdayEnabled:
            body.optionalBirthdayEnabled !== undefined
              ? Boolean(body.optionalBirthdayEnabled)
              : existing[0].optionalBirthdayEnabled,
          optionalAnniversaryEnabled:
            body.optionalAnniversaryEnabled !== undefined
              ? Boolean(body.optionalAnniversaryEnabled)
              : existing[0].optionalAnniversaryEnabled,
          optionalAnnouncementsEnabled:
            body.optionalAnnouncementsEnabled !== undefined
              ? Boolean(body.optionalAnnouncementsEnabled)
              : existing[0].optionalAnnouncementsEnabled,
          updatedAt: new Date(),
        })
        .where(eq(notificationPreferences.id, existing[0].id))
        .returning();
    } else {
      [saved] = await db
        .insert(notificationPreferences)
        .values({
          userId: userId || null,
          employeeId: employeeId || null,
          preferredLanguage: body.preferredLanguage || 'EN',
          emailEnabled: body.emailEnabled !== undefined ? Boolean(body.emailEnabled) : true,
          inAppEnabled: body.inAppEnabled !== undefined ? Boolean(body.inAppEnabled) : true,
          optionalBirthdayEnabled:
            body.optionalBirthdayEnabled !== undefined ? Boolean(body.optionalBirthdayEnabled) : true,
          optionalAnniversaryEnabled:
            body.optionalAnniversaryEnabled !== undefined ? Boolean(body.optionalAnniversaryEnabled) : true,
          optionalAnnouncementsEnabled:
            body.optionalAnnouncementsEnabled !== undefined ? Boolean(body.optionalAnnouncementsEnabled) : true,
        })
        .returning();
    }

    res.json({ success: true, preferences: saved });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update preferences' });
  }
});

// ==========================================
// 5. DELIVERY LOGS, METRICS & RETRIES
// ==========================================

/**
 * GET /api/notifications/stats
 */
notificationRouter.get('/notifications/stats', async (req: AuthRequest, res: Response) => {
  try {
    const [totalEvents] = await db.select({ count: sql<number>`count(*)` }).from(notificationEvents);
    const [inAppCount] = await db.select({ count: sql<number>`count(*)` }).from(notifications);

    const [sentLogs] = await db
      .select({ count: sql<number>`count(*)` })
      .from(notificationDeliveryLogs)
      .where(or(eq(notificationDeliveryLogs.status, 'SENT'), eq(notificationDeliveryLogs.status, 'DELIVERED')));

    const [failedLogs] = await db
      .select({ count: sql<number>`count(*)` })
      .from(notificationDeliveryLogs)
      .where(eq(notificationDeliveryLogs.status, 'FAILED'));

    const [queuedEvents] = await db
      .select({ count: sql<number>`count(*)` })
      .from(notificationEvents)
      .where(eq(notificationEvents.status, 'PENDING'));

    const channelStats = await db
      .select({
        channel: notificationDeliveryLogs.channel,
        count: sql<number>`count(*)`,
      })
      .from(notificationDeliveryLogs)
      .groupBy(notificationDeliveryLogs.channel);

    res.json({
      totalGenerated: Number(totalEvents?.count || 0),
      inAppCount: Number(inAppCount?.count || 0),
      sentCount: Number(sentLogs?.count || 0),
      failedCount: Number(failedLogs?.count || 0),
      queuedCount: Number(queuedEvents?.count || 0),
      channels: channelStats.map((c) => ({ channel: c.channel, count: Number(c.count) })),
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to load stats' });
  }
});

/**
 * GET /api/notifications/delivery-logs
 */
notificationRouter.get('/notifications/delivery-logs', async (req: AuthRequest, res: Response) => {
  try {
    const channel = req.query.channel as string;
    const status = req.query.status as string;
    const limit = Math.min(parseInt(req.query.limit as string) || 50, 100);

    const conditions = [];
    if (channel && channel !== 'ALL') conditions.push(eq(notificationDeliveryLogs.channel, channel));
    if (status && status !== 'ALL') conditions.push(eq(notificationDeliveryLogs.status, status));

    let query = db.select().from(notificationDeliveryLogs);
    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const logs = await query.orderBy(desc(notificationDeliveryLogs.createdAt)).limit(limit);
    res.json({ logs });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch delivery logs' });
  }
});

/**
 * POST /api/notifications/delivery-logs/:id/retry
 * Manual retry for a failed delivery attempt.
 */
notificationRouter.post('/notifications/delivery-logs/:id/retry', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const [log] = await db
      .select()
      .from(notificationDeliveryLogs)
      .where(eq(notificationDeliveryLogs.id, id));

    if (!log) return res.status(404).json({ error: 'Delivery log not found' });

    if (log.channel === 'EMAIL' && log.recipient) {
      const emailConfig = await NotificationService.getActiveEmailConfig();
      const sendRes = await NotificationService.sendEmail({
        config: emailConfig,
        to: log.recipient,
        subject: 'Indus HRMS — Notification Delivery Retry',
        htmlBody: NotificationService.wrapHtmlEmail(
          'Indus HRMS — Notification Delivery Retry',
          'This is a re-dispatched notification from Indus HRMS.',
          undefined,
          'EN'
        ),
        textBody: 'Indus HRMS Notification Retry',
      });

      const nextStatus = sendRes.success ? 'SENT' : 'FAILED';
      const [updated] = await db
        .update(notificationDeliveryLogs)
        .set({
          status: nextStatus,
          attemptCount: log.attemptCount + 1,
          errorMessage: sendRes.error || null,
          sentAt: sendRes.success ? new Date() : log.sentAt,
        })
        .where(eq(notificationDeliveryLogs.id, id))
        .returning();

      return res.json({ success: sendRes.success, log: updated, details: sendRes });
    }

    res.json({ success: true, message: 'Retry processed' });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Retry failed' });
  }
});

// ==========================================
// 6. CENTRAL SCHEDULER EXECUTION
// ==========================================

/**
 * POST /api/notifications/scheduler/run-daily
 * Manually trigger daily automated reminder checks (Birthdays, Anniversaries, Expiries).
 */
notificationRouter.post('/notifications/scheduler/run-daily', async (req: AuthRequest, res: Response) => {
  try {
    const results = await NotificationSchedulerService.runDailyChecks();
    res.json({
      success: true,
      message: 'Daily automated notification checks completed successfully',
      results,
    });
  } catch (error: any) {
    console.error('[notificationRoutes] Failed to execute daily scheduler:', error);
    res.status(500).json({ error: error.message || 'Failed to execute daily scheduler' });
  }
});

// ==========================================
// 7. CENTRAL ANNOUNCEMENTS & OFFICIAL NOTICES
// ==========================================

async function isUserAuthorizedForAnnouncementAdmin(req: AuthRequest | string, isSuperAdminParam?: boolean): Promise<boolean> {
  let userId: string | undefined;
  let isSuperAdmin = false;
  let userPerms: string[] = [];

  if (typeof req === 'object' && req !== null && 'dbUser' in req) {
    userId = req.dbUser?.id;
    isSuperAdmin = Boolean(req.dbUser?.isSuperAdmin);
    userPerms = req.effectiveAccess?.effectivePermissions?.map((p: any) => p.permissionCode) || [];
  } else if (typeof req === 'string') {
    userId = req;
    isSuperAdmin = Boolean(isSuperAdminParam);
  }

  if (!userId) return false;
  if (isSuperAdmin) return true;

  if (
    userPerms.includes('notifications:announcements:create') ||
    userPerms.includes('notifications:announcements:edit') ||
    userPerms.includes('notifications:announcements:delete') ||
    userPerms.includes('notifications:announcements:view') ||
    userPerms.includes('admin:manage') ||
    userPerms.includes('notifications:notifications-dashboard:view')
  ) {
    return true;
  }

  try {
    const userRoleRows = await db
      .select({ roleCode: roles.roleCode })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(eq(userRoles.userId, userId));

    const roleCodes = userRoleRows.map((r) => r.roleCode);
    return roleCodes.some((code) =>
      ['SUPER_ADMIN', 'SYS_ADMIN', 'ADMIN', 'HR_ADMIN', 'HR_MANAGER', 'HR_OFFICER'].includes(code)
    );
  } catch (err) {
    console.warn('[AnnouncementAuth] Error checking user roles:', err);
    return false;
  }
}

/**
 * GET /api/announcements
 * Retrieve announcements list. Supports employee view and HR admin management view.
 */
notificationRouter.get('/announcements', async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.dbUser?.id;
    const employeeId = await resolveCurrentEmployeeId(req.dbUser?.email);
    const isAdmin = await isUserAuthorizedForAnnouncementAdmin(req);

    const viewMode = (req.query.view as string) || (isAdmin ? 'admin' : 'employee');
    const isAdminView = viewMode === 'admin' && isAdmin;

    const status = req.query.status as string;
    const category = req.query.category as string;
    const priority = req.query.priority as string;
    const search = req.query.search as string;
    const companyId = req.query.companyId as string;
    const limit = Math.min(parseInt(req.query.limit as string) || 50, 100);
    const offset = parseInt(req.query.offset as string) || 0;

    const result = await AnnouncementService.getAnnouncements({
      userId,
      employeeId,
      companyId,
      isAdminView,
      status,
      category,
      priority,
      search,
      limit,
      offset,
    });

    res.json(result);
  } catch (error: any) {
    console.error('[notificationRoutes] Failed to fetch announcements:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch announcements' });
  }
});

/**
 * GET /api/announcements/kpis
 * HR Monitoring statistics.
 */
notificationRouter.get('/announcements/kpis', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForAnnouncementAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to view announcement KPIs' });
    }

    const companyId = req.query.companyId as string;
    const kpis = await AnnouncementService.getKpis(companyId);
    res.json(kpis);
  } catch (error: any) {
    console.error('[notificationRoutes] Failed to fetch announcement KPIs:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch announcement KPIs' });
  }
});

/**
 * GET /api/announcements/:id
 * Retrieve single announcement details with revisions and metrics.
 */
notificationRouter.get('/announcements/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.dbUser?.id;
    const employeeId = await resolveCurrentEmployeeId(req.dbUser?.email);
    const isAdmin = await isUserAuthorizedForAnnouncementAdmin(req);

    const announcement = await AnnouncementService.getAnnouncementById(id, userId, employeeId, isAdmin);
    if (!announcement) {
      return res.status(404).json({ error: 'Announcement not found' });
    }

    // Gating non-admin users from viewing non-published announcements
    if (!isAdmin && announcement.status !== 'PUBLISHED') {
      return res.status(403).json({ error: 'You are not authorized to view this announcement' });
    }

    res.json(announcement);
  } catch (error: any) {
    console.error('[notificationRoutes] Failed to fetch announcement:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch announcement' });
  }
});

/**
 * POST /api/announcements
 * Create an announcement (Draft, Scheduled, or Published).
 */
notificationRouter.post('/announcements', async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.dbUser?.id;
    const isAuthorized = await isUserAuthorizedForAnnouncementAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized. Only HR administrators and authorized management may create announcements.' });
    }

    const body = req.body;
    if (!body.title || !body.title.trim()) {
      return res.status(400).json({ error: 'Announcement title is required' });
    }
    if (!body.description || !body.description.trim()) {
      return res.status(400).json({ error: 'Announcement description is required' });
    }

    const created = await AnnouncementService.createAnnouncement(
      {
        companyId: sanitizeUuid(body.companyId),
        title: sanitizeString(body.title)!,
        category: body.category || 'GENERAL',
        description: body.description.trim(),
        descriptionUrdu: body.descriptionUrdu ? body.descriptionUrdu.trim() : null,
        language: body.language || 'EN',
        priority: body.priority || 'NORMAL',
        status: body.status || 'DRAFT',
        targetType: body.targetType || 'ALL',
        targetCompanies: Array.isArray(body.targetCompanies) ? body.targetCompanies : null,
        targetLocations: Array.isArray(body.targetLocations) ? body.targetLocations : null,
        targetDepartments: Array.isArray(body.targetDepartments) ? body.targetDepartments : null,
        targetDesignations: Array.isArray(body.targetDesignations) ? body.targetDesignations : null,
        targetEmployeeIds: Array.isArray(body.targetEmployeeIds) ? body.targetEmployeeIds : null,
        attachmentUrl: sanitizeString(body.attachmentUrl),
        attachmentName: sanitizeString(body.attachmentName),
        attachmentSize: sanitizeNumber(body.attachmentSize),
        attachmentType: sanitizeString(body.attachmentType),
        acknowledgementRequired: Boolean(body.acknowledgementRequired),
        publishedAt: body.publishedAt ? new Date(body.publishedAt) : null,
        scheduledAt: body.scheduledAt ? new Date(body.scheduledAt) : null,
        expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
      },
      userId
    );

    // If published, emit an in-app alert for the published announcement
    if (created.status === 'PUBLISHED') {
      try {
        await NotificationService.emitEvent({
          eventType: 'ANNOUNCEMENT_PUBLISHED',
          sourceModule: 'ANNOUNCEMENTS',
          sourceTransactionRef: created.id,
          companyId: created.companyId,
          recipientType: 'EMPLOYEE',
          category: 'GENERAL',
          priority: created.priority as any,
          templateCode: 'ANNOUNCEMENT_PUBLISHED',
          payload: {
            announcement_title: created.title,
            announcement_category: created.category,
            announcement_priority: created.priority,
          },
          requiredChannels: ['IN_APP'],
          actionUrl: '/notifications',
        });
      } catch (evtErr) {
        console.warn('[notificationRoutes] Non-critical notification event emission error:', evtErr);
      }
    }

    await logAudit({
      userId,
      action: 'CREATE',
      module: 'Announcements',
      tableName: 'announcements',
      recordId: created.id,
      newState: created,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json(created);
  } catch (error: any) {
    console.error('[notificationRoutes] Failed to create announcement:', error);
    res.status(500).json({ error: error.message || 'Failed to create announcement' });
  }
});

/**
 * PUT /api/announcements/:id
 * Update an announcement with revision history logging.
 */
notificationRouter.put('/announcements/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.dbUser?.id;
    const isAuthorized = await isUserAuthorizedForAnnouncementAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to update announcements' });
    }

    const body = req.body;
    const updated = await AnnouncementService.updateAnnouncement(
      id,
      {
        companyId: body.companyId !== undefined ? sanitizeUuid(body.companyId) : undefined,
        title: body.title !== undefined ? sanitizeString(body.title) : undefined,
        category: body.category,
        description: body.description !== undefined ? body.description.trim() : undefined,
        descriptionUrdu: body.descriptionUrdu !== undefined ? (body.descriptionUrdu ? body.descriptionUrdu.trim() : null) : undefined,
        language: body.language,
        priority: body.priority,
        status: body.status,
        targetType: body.targetType,
        targetCompanies: Array.isArray(body.targetCompanies) ? body.targetCompanies : undefined,
        targetLocations: Array.isArray(body.targetLocations) ? body.targetLocations : undefined,
        targetDepartments: Array.isArray(body.targetDepartments) ? body.targetDepartments : undefined,
        targetDesignations: Array.isArray(body.targetDesignations) ? body.targetDesignations : undefined,
        targetEmployeeIds: Array.isArray(body.targetEmployeeIds) ? body.targetEmployeeIds : undefined,
        attachmentUrl: body.attachmentUrl !== undefined ? sanitizeString(body.attachmentUrl) : undefined,
        attachmentName: body.attachmentName !== undefined ? sanitizeString(body.attachmentName) : undefined,
        attachmentSize: body.attachmentSize !== undefined ? sanitizeNumber(body.attachmentSize) : undefined,
        attachmentType: body.attachmentType !== undefined ? sanitizeString(body.attachmentType) : undefined,
        acknowledgementRequired: body.acknowledgementRequired !== undefined ? Boolean(body.acknowledgementRequired) : undefined,
        publishedAt: body.publishedAt ? new Date(body.publishedAt) : undefined,
        scheduledAt: body.scheduledAt ? new Date(body.scheduledAt) : undefined,
        expiresAt: body.expiresAt ? new Date(body.expiresAt) : undefined,
        changeSummary: body.changeSummary || 'Updated by HR Administrator',
      },
      userId
    );

    await logAudit({
      userId,
      action: 'UPDATE',
      module: 'Announcements',
      tableName: 'announcements',
      recordId: id,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(updated);
  } catch (error: any) {
    console.error('[notificationRoutes] Failed to update announcement:', error);
    res.status(500).json({ error: error.message || 'Failed to update announcement' });
  }
});

/**
 * PATCH /api/announcements/:id/status
 * Transition announcement status (e.g., publish immediately, schedule, archive).
 */
notificationRouter.patch('/announcements/:id/status', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const userId = req.dbUser?.id;

    const isAuthorized = await isUserAuthorizedForAnnouncementAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to change announcement status' });
    }

    if (!['DRAFT', 'SCHEDULED', 'PUBLISHED', 'EXPIRED', 'ARCHIVED'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status value' });
    }

    const updated = await AnnouncementService.updateAnnouncement(id, { status }, userId);

    await logAudit({
      userId,
      action: 'UPDATE',
      module: 'Announcements',
      tableName: 'announcements',
      recordId: id,
      newState: { status },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to change announcement status' });
  }
});

/**
 * DELETE /api/announcements/:id
 * Delete a draft announcement, or safely archive/withdraw published announcements.
 */
notificationRouter.delete('/announcements/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.dbUser?.id;

    const isAuthorized = await isUserAuthorizedForAnnouncementAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to delete announcements' });
    }

    const [existing] = await db.select().from(announcements).where(eq(announcements.id, id));
    if (!existing) {
      return res.status(404).json({ error: 'Announcement not found' });
    }

    // Preserve published or expired announcements for audit history
    if (existing.status === 'PUBLISHED' || existing.status === 'EXPIRED') {
      const updated = await AnnouncementService.withdrawAnnouncement(
        id,
        userId,
        'Withdrawn and archived by HR Administrator'
      );

      await logAudit({
        userId,
        action: 'UPDATE',
        module: 'Announcements',
        tableName: 'announcements',
        recordId: id,
        newState: { status: 'ARCHIVED', action: 'WITHDRAWN' },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      });

      return res.json({
        success: true,
        message: 'Published announcement withdrawn and archived for audit compliance.',
        announcement: updated,
      });
    }

    // Drafts can be permanently deleted
    await db.delete(announcements).where(eq(announcements.id, id));

    await logAudit({
      userId,
      action: 'DELETE',
      module: 'Announcements',
      tableName: 'announcements',
      recordId: id,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({ success: true, message: 'Draft announcement deleted successfully' });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to delete announcement' });
  }
});

/**
 * POST /api/announcements/:id/withdraw
 * Explicitly withdraw an announcement from active circulation.
 */
notificationRouter.post('/announcements/:id/withdraw', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;
    const userId = req.dbUser?.id;

    const isAuthorized = await isUserAuthorizedForAnnouncementAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to withdraw announcements' });
    }

    const updated = await AnnouncementService.withdrawAnnouncement(id, userId, reason);

    await logAudit({
      userId,
      action: 'UPDATE',
      module: 'Announcements',
      tableName: 'announcements',
      recordId: id,
      newState: { status: 'ARCHIVED', reason: reason || 'Withdrawn' },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({ success: true, message: 'Announcement withdrawn successfully', announcement: updated });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to withdraw announcement' });
  }
});

/**
 * GET /api/announcements/:id/export
 * Export announcement recipient audit ledger to formatted Excel (.xlsx).
 */
notificationRouter.get('/announcements/:id/export', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const isAuthorized = await isUserAuthorizedForAnnouncementAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to export announcement reports' });
    }

    const buffer = await AnnouncementService.exportAcknowledgementReportToExcel(id);

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="Announcement_Compliance_Report_${id}.xlsx"`
    );
    res.send(buffer);
  } catch (error: any) {
    console.error('[notificationRoutes] Excel export error:', error);
    res.status(500).json({ error: error.message || 'Failed to export announcement report' });
  }
});

/**
 * POST /api/announcements/:id/remind
 * Dispatch reminder notifications to employees with pending acknowledgements.
 */
notificationRouter.post('/announcements/:id/remind', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const isAuthorized = await isUserAuthorizedForAnnouncementAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to send announcement reminders' });
    }

    await AnnouncementService.sendAnnouncementNotifications(id, 'URGENT_REMINDER');
    res.json({ success: true, message: 'Reminders dispatched to pending recipients' });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to dispatch reminders' });
  }
});

/**
 * POST /api/announcements/:id/read
 * Mark an announcement as read by the current authenticated employee.
 */
notificationRouter.post('/announcements/:id/read', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.dbUser?.id;
    const employeeId = await resolveCurrentEmployeeId(req.dbUser?.email);

    if (!employeeId) {
      // Demo/admin fallback: if user has no employee record, succeed gracefully
      return res.json({ success: true, isRead: true });
    }

    const result = await AnnouncementService.markAsRead(id, employeeId, userId);
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to mark announcement as read' });
  }
});

/**
 * POST /api/announcements/:id/acknowledge
 * Acknowledge an announcement where acknowledgement is required.
 */
notificationRouter.post('/announcements/:id/acknowledge', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { notes } = req.body;
    const userId = req.dbUser?.id;
    const employeeId = await resolveCurrentEmployeeId(req.dbUser?.email);

    if (!employeeId) {
      return res.status(400).json({ error: 'No employee record associated with current user session' });
    }

    const result = await AnnouncementService.acknowledge(id, employeeId, userId, notes);
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to acknowledge announcement' });
  }
});

/**
 * GET /api/announcements/:id/acknowledgements
 * Detailed employee acknowledgement and read status report for HR administration.
 */
notificationRouter.get('/announcements/:id/acknowledgements', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.dbUser?.id;
    const isAuthorized = await isUserAuthorizedForAnnouncementAdmin(req);

    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to access acknowledgement reports' });
    }

    const departmentId = req.query.departmentId as string;
    const locationId = req.query.locationId as string;
    const status = (req.query.status as any) || 'ALL';
    const search = req.query.search as string;
    const limit = Math.min(parseInt(req.query.limit as string) || 100, 250);
    const offset = parseInt(req.query.offset as string) || 0;

    const report = await AnnouncementService.getAcknowledgementReport(id, {
      departmentId,
      locationId,
      status,
      search,
      limit,
      offset,
    });

    res.json(report);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to load acknowledgement report' });
  }
});

/**
 * POST /api/announcements/upload-attachment
 * Upload an announcement attachment (PDF, image, document) securely.
 */
notificationRouter.post('/announcements/upload-attachment', async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.dbUser?.id;
    const isAuthorized = await isUserAuthorizedForAnnouncementAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to upload attachments' });
    }

    const { fileName, fileType, fileData } = req.body;
    if (!fileName || !fileData) {
      return res.status(400).json({ error: 'fileName and fileData (base64) are required' });
    }

    // Allowed extensions
    const allowedExtensions = ['.pdf', '.png', '.jpg', '.jpeg', '.doc', '.docx', '.xls', '.xlsx'];
    const ext = path.extname(fileName).toLowerCase();
    if (!allowedExtensions.includes(ext)) {
      return res.status(400).json({ error: `File type ${ext} is not allowed. Allowed types: ${allowedExtensions.join(', ')}` });
    }

    // Ensure upload directory exists
    const uploadsDir = path.resolve(process.cwd(), 'uploads', 'announcements');
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    // Parse base64
    const base64Data = fileData.replace(/^data:([A-Za-z-+/]+);base64,/, '');
    const buffer = Buffer.from(base64Data, 'base64');

    // 15MB limit check
    if (buffer.length > 15 * 1024 * 1024) {
      return res.status(400).json({ error: 'File size exceeds maximum permitted limit of 15MB' });
    }

    const safeBaseName = path.basename(fileName, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
    const storedFileName = `${Date.now()}_${safeBaseName}${ext}`;
    const destinationPath = path.join(uploadsDir, storedFileName);

    fs.writeFileSync(destinationPath, buffer);

    const relativeUrl = `/api/announcements/files/${storedFileName}`;

    res.status(201).json({
      success: true,
      attachmentUrl: relativeUrl,
      attachmentName: fileName,
      attachmentSize: buffer.length,
      attachmentType: fileType || 'application/octet-stream',
    });
  } catch (error: any) {
    console.error('[notificationRoutes] Attachment upload error:', error);
    res.status(500).json({ error: error.message || 'Failed to upload attachment' });
  }
});

/**
 * GET /api/announcements/files/:fileName
 * Secure attachment retrieval. Validates that user is authenticated and authorized.
 */
notificationRouter.get('/announcements/files/:fileName', async (req: AuthRequest, res: Response) => {
  try {
    const { fileName } = req.params;
    const sanitizedFileName = path.basename(fileName);
    const filePath = path.resolve(process.cwd(), 'uploads', 'announcements', sanitizedFileName);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Attachment file not found' });
    }

    // Determine content type
    const ext = path.extname(sanitizedFileName).toLowerCase();
    const mimeTypes: Record<string, string> = {
      '.pdf': 'application/pdf',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.doc': 'application/msword',
      '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      '.xls': 'application/vnd.ms-excel',
      '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    };

    const contentType = mimeTypes[ext] || 'application/octet-stream';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `inline; filename="${sanitizedFileName}"`);

    const stream = fs.createReadStream(filePath);
    stream.pipe(res);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to download attachment' });
  }
});

// ==========================================
// 8. POLLS & VOTING SYSTEM (INTEGRATED)
// ==========================================

async function isUserAuthorizedForPollAdmin(req: AuthRequest): Promise<boolean> {
  const userId = req.dbUser?.id;
  if (!userId) return false;
  if (req.dbUser?.isSuperAdmin) return true;

  const userPerms = req.effectiveAccess?.effectivePermissions?.map((p) => p.permissionCode) || [];
  if (
    userPerms.includes('notifications:polls:create') ||
    userPerms.includes('notifications:polls:edit') ||
    userPerms.includes('admin:manage') ||
    userPerms.includes('notifications:notifications-dashboard:view')
  ) {
    return true;
  }

  try {
    const userRoleRows = await db
      .select({ roleCode: roles.roleCode })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(eq(userRoles.userId, userId));

    const roleCodes = userRoleRows.map((r) => r.roleCode);
    return roleCodes.some((code) =>
      ['SUPER_ADMIN', 'SYS_ADMIN', 'ADMIN', 'HR_ADMIN', 'HR_MANAGER', 'HR_OFFICER', 'MANAGEMENT'].includes(code)
    );
  } catch (err) {
    return false;
  }
}

/**
 * GET /api/polls
 * Administrative list of polls with filters (company, status, category, search)
 */
notificationRouter.get('/polls', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForPollAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to view administrative polls' });
    }

    const { companyId, status, category, search } = req.query;
    const list = await PollService.getPollsAdmin({
      companyId: (companyId as string) || null,
      status: (status as string) || undefined,
      category: (category as string) || undefined,
      search: (search as string) || undefined,
    });

    res.json({ polls: list });
  } catch (error: any) {
    console.error('[PollsRouter] GET /polls error:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch polls' });
  }
});

/**
 * GET /api/polls/stats
 * Summary stats for administrative cards
 */
notificationRouter.get('/polls/stats', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForPollAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to view poll metrics' });
    }

    const companyId = (req.query.companyId as string) || null;
    const stats = await PollService.getPollStats(companyId);
    res.json(stats);
  } catch (error: any) {
    console.error('[PollsRouter] GET /polls/stats error:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch poll stats' });
  }
});

/**
 * GET /api/polls/my-polls
 * Returns active and closed polls where current employee is eligible to participate
 */
notificationRouter.get('/polls/my-polls', async (req: AuthRequest, res: Response) => {
  try {
    const employeeId = req.dbUser?.employeeId || (await resolveCurrentEmployeeId(req.dbUser?.email));
    if (!employeeId) {
      return res.json({ polls: [] });
    }

    const myPolls = await PollService.getMyPolls(employeeId);
    res.json({ polls: myPolls });
  } catch (error: any) {
    console.error('[PollsRouter] GET /polls/my-polls error:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch your polls' });
  }
});

/**
 * GET /api/polls/:id
 * Retrieve details of a specific poll
 */
notificationRouter.get('/polls/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const employeeId = req.dbUser?.employeeId || (await resolveCurrentEmployeeId(req.dbUser?.email));
    const poll = await PollService.getPollById(id, employeeId);
    res.json(poll);
  } catch (error: any) {
    console.error('[PollsRouter] GET /polls/:id error:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch poll' });
  }
});

/**
 * POST /api/polls
 * Create a new poll with answer options
 */
notificationRouter.post('/polls', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForPollAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized. Only HR administrators and authorized management may create polls.' });
    }

    const created = await PollService.createPoll(req.body, req.dbUser?.id, req.ip);
    res.status(201).json(created);
  } catch (error: any) {
    console.error('[PollsRouter] POST /polls error:', error);
    res.status(400).json({ error: error.message || 'Failed to create poll' });
  }
});

/**
 * PUT /api/polls/:id
 * Update an existing poll
 */
notificationRouter.put('/polls/:id', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForPollAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to update polls' });
    }

    const { id } = req.params;
    const updated = await PollService.updatePoll(id, req.body, req.dbUser?.id, req.ip);
    res.json(updated);
  } catch (error: any) {
    console.error('[PollsRouter] PUT /polls/:id error:', error);
    res.status(400).json({ error: error.message || 'Failed to update poll' });
  }
});

/**
 * POST /api/polls/:id/publish
 * Publish a draft or scheduled poll immediately
 */
notificationRouter.post('/polls/:id/publish', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForPollAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to publish polls' });
    }

    const { id } = req.params;
    const updated = await PollService.updatePoll(id, { status: 'ACTIVE' }, req.dbUser?.id, req.ip);
    res.json({ success: true, poll: updated });
  } catch (error: any) {
    console.error('[PollsRouter] POST /polls/:id/publish error:', error);
    res.status(400).json({ error: error.message || 'Failed to publish poll' });
  }
});

/**
 * POST /api/polls/:id/close
 * Close an active poll immediately
 */
notificationRouter.post('/polls/:id/close', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForPollAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to close polls' });
    }

    const { id } = req.params;
    const updated = await PollService.updatePoll(id, { status: 'CLOSED' }, req.dbUser?.id, req.ip);
    res.json({ success: true, poll: updated });
  } catch (error: any) {
    console.error('[PollsRouter] POST /polls/:id/close error:', error);
    res.status(400).json({ error: error.message || 'Failed to close poll' });
  }
});

/**
 * POST /api/polls/:id/cancel
 * Cancel a poll with reason
 */
notificationRouter.post('/polls/:id/cancel', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForPollAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to cancel polls' });
    }

    const { id } = req.params;
    const { reason } = req.body;
    const updated = await PollService.updatePoll(
      id,
      { status: 'CANCELLED', cancellationReason: reason || 'Cancelled by administrator' },
      req.dbUser?.id,
      req.ip
    );
    res.json({ success: true, poll: updated });
  } catch (error: any) {
    console.error('[PollsRouter] POST /polls/:id/cancel error:', error);
    res.status(400).json({ error: error.message || 'Failed to cancel poll' });
  }
});

/**
 * POST /api/polls/:id/vote
 * Submit vote for an employee
 */
notificationRouter.post('/polls/:id/vote', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { optionIds, comment } = req.body;

    const employeeId = req.dbUser?.employeeId || (await resolveCurrentEmployeeId(req.dbUser?.email));
    if (!employeeId) {
      return res.status(403).json({ error: 'Only registered employees can submit votes.' });
    }

    const voteResult = await PollService.submitVote({
      pollId: id,
      optionIds,
      comment,
      employeeId,
      userId: req.dbUser?.id,
      ipAddress: req.ip,
    });

    res.json(voteResult);
  } catch (error: any) {
    console.error('[PollsRouter] POST /polls/:id/vote error:', error);
    res.status(400).json({ error: error.message || 'Failed to submit vote' });
  }
});

/**
 * GET /api/polls/:id/results
 * Get aggregated results, option percentages, and participation
 */
notificationRouter.get('/polls/:id/results', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const results = await PollService.getPollResults(id);
    if (!results) return res.status(404).json({ error: 'Poll not found' });
    res.json(results);
  } catch (error: any) {
    console.error('[PollsRouter] GET /polls/:id/results error:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch poll results' });
  }
});

/**
 * GET /api/polls/:id/voters
 * Employee-wise voting breakdown for non-anonymous polls.
 * STRICT ANONYMITY: If poll is anonymous, returns { anonymous: true, voters: [] }
 */
notificationRouter.get('/polls/:id/voters', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForPollAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to view individual voting records' });
    }

    const { id } = req.params;
    const voterReport = await PollService.getPollVoters(id);
    res.json(voterReport);
  } catch (error: any) {
    console.error('[PollsRouter] GET /polls/:id/voters error:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch voters' });
  }
});

/**
 * GET /api/polls/:id/export
 * Export poll results to Excel spreadsheet
 */
notificationRouter.get('/polls/:id/export', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForPollAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to export poll results' });
    }

    const { id } = req.params;
    const excelBuffer = await PollService.exportPollResultsToExcel(id);

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="poll_results_${id}.xlsx"`);
    res.send(excelBuffer);
  } catch (error: any) {
    console.error('[PollsRouter] GET /polls/:id/export error:', error);
    res.status(500).json({ error: error.message || 'Failed to export poll results' });
  }
});

/**
 * POST /api/polls/:id/remind
 * Send closing reminder notification to employees who haven't voted yet
 */
notificationRouter.post('/polls/:id/remind', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForPollAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to send poll reminders' });
    }

    const { id } = req.params;
    await PollService.sendPollNotifications(id, 'CLOSING_SOON');
    res.json({ success: true, message: 'Closing reminder sent to pending voters.' });
  } catch (error: any) {
    console.error('[PollsRouter] POST /polls/:id/remind error:', error);
    res.status(500).json({ error: error.message || 'Failed to send reminders' });
  }
});

// =========================================================================
// EMPLOYEE SURVEYS & FEEDBACK API ENDPOINTS
// =========================================================================

async function isUserAuthorizedForSurveyAdmin(req: AuthRequest): Promise<boolean> {
  const userId = req.dbUser?.id;
  if (!userId) return false;
  if (req.dbUser?.isSuperAdmin) return true;

  const userPerms = req.effectiveAccess?.effectivePermissions?.map((p: any) => p.permissionCode) || [];
  if (
    userPerms.some((code: string) =>
      [
        'notifications:surveys:view',
        'notifications:surveys:create',
        'notifications:surveys:edit',
        'notifications:surveys:delete',
        'notifications:surveys:results',
        'notifications:surveys:manage',
        'admin:settings:manage',
      ].includes(code)
    )
  ) {
    return true;
  }

  const userRoleRecords = await db
    .select({ roleCode: roles.roleCode })
    .from(userRoles)
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(eq(userRoles.userId, userId));

  const roleCodes = userRoleRecords.map((r) => r.roleCode?.toUpperCase());
  return roleCodes.some((rc) => ['SUPER_ADMIN', 'SYS_ADMIN', 'HR_ADMIN', 'MANAGEMENT'].includes(rc || ''));
}

/**
 * GET /api/surveys/stats
 * Executive KPI cards for Surveys.
 */
notificationRouter.get('/surveys/stats', async (req: AuthRequest, res: Response) => {
  try {
    const companyId = req.query.companyId as string;
    const stats = await SurveyService.getStats(companyId);
    res.json(stats);
  } catch (error: any) {
    console.error('[SurveyRouter] GET /surveys/stats error:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch survey stats' });
  }
});

/**
 * GET /api/surveys/my-surveys
 * Employee Self-Service assigned surveys.
 */
notificationRouter.get('/surveys/my-surveys', async (req: AuthRequest, res: Response) => {
  try {
    const employeeId = await resolveCurrentEmployeeId(req.user?.email || req.dbUser?.email);
    if (!employeeId) {
      return res.json({ surveys: [] });
    }
    const mySurveys = await SurveyService.getMySurveys(employeeId);
    res.json({ surveys: mySurveys });
  } catch (error: any) {
    console.error('[SurveyRouter] GET /surveys/my-surveys error:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch assigned surveys' });
  }
});

/**
 * GET /api/surveys
 * Admin management surveys list with filters.
 */
notificationRouter.get('/surveys', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForSurveyAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to manage surveys' });
    }

    const { companyId, status, category, search } = req.query;
    const list = await SurveyService.getSurveys({
      companyId: companyId as string,
      status: status as string,
      category: category as string,
      search: search as string,
    });
    res.json({ surveys: list });
  } catch (error: any) {
    console.error('[SurveyRouter] GET /surveys error:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch surveys' });
  }
});

/**
 * GET /api/surveys/:id
 * Retrieve survey details by ID.
 */
notificationRouter.get('/surveys/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const employeeId = await resolveCurrentEmployeeId(req.user?.email || req.dbUser?.email);
    const survey = await SurveyService.getSurveyById(id, employeeId);
    if (!survey) {
      return res.status(404).json({ error: 'Survey not found' });
    }
    res.json({ survey });
  } catch (error: any) {
    console.error('[SurveyRouter] GET /surveys/:id error:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch survey' });
  }
});

/**
 * POST /api/surveys
 * Create a new survey.
 */
notificationRouter.post('/surveys', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForSurveyAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to create surveys' });
    }

    const created = await SurveyService.createSurvey(req.body, req.dbUser?.id, req.ip);
    res.status(201).json({ success: true, survey: created });
  } catch (error: any) {
    console.error('[SurveyRouter] POST /surveys error:', error);
    res.status(400).json({ error: error.message || 'Failed to create survey' });
  }
});

/**
 * PUT /api/surveys/:id
 * Update an existing survey.
 */
notificationRouter.put('/surveys/:id', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForSurveyAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to edit surveys' });
    }

    const { id } = req.params;
    const updated = await SurveyService.updateSurvey(id, req.body, req.dbUser?.id, req.ip);
    res.json({ success: true, survey: updated });
  } catch (error: any) {
    console.error('[SurveyRouter] PUT /surveys/:id error:', error);
    res.status(400).json({ error: error.message || 'Failed to update survey' });
  }
});

/**
 * POST /api/surveys/:id/publish
 * Transition a survey to ACTIVE.
 */
notificationRouter.post('/surveys/:id/publish', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForSurveyAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to publish surveys' });
    }

    const { id } = req.params;
    const published = await SurveyService.publishSurvey(id, req.dbUser?.id, req.ip);
    res.json({ success: true, survey: published });
  } catch (error: any) {
    console.error('[SurveyRouter] POST /surveys/:id/publish error:', error);
    res.status(400).json({ error: error.message || 'Failed to publish survey' });
  }
});

/**
 * POST /api/surveys/:id/close
 * Close an active survey.
 */
notificationRouter.post('/surveys/:id/close', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForSurveyAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to close surveys' });
    }

    const { id } = req.params;
    const closed = await SurveyService.closeSurvey(id, req.dbUser?.id, req.ip);
    res.json({ success: true, survey: closed });
  } catch (error: any) {
    console.error('[SurveyRouter] POST /surveys/:id/close error:', error);
    res.status(400).json({ error: error.message || 'Failed to close survey' });
  }
});

/**
 * POST /api/surveys/:id/archive
 * Archive a survey.
 */
notificationRouter.post('/surveys/:id/archive', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForSurveyAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to archive surveys' });
    }

    const { id } = req.params;
    const archived = await SurveyService.archiveSurvey(id, req.dbUser?.id, req.ip);
    res.json({ success: true, survey: archived });
  } catch (error: any) {
    console.error('[SurveyRouter] POST /surveys/:id/archive error:', error);
    res.status(400).json({ error: error.message || 'Failed to archive survey' });
  }
});

/**
 * DELETE /api/surveys/:id
 * Delete draft or archive published/closed survey.
 */
notificationRouter.delete('/surveys/:id', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForSurveyAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to delete surveys' });
    }

    const { id } = req.params;
    const result = await SurveyService.deleteSurvey(id, req.dbUser?.id, req.ip);
    res.json(result);
  } catch (error: any) {
    console.error('[SurveyRouter] DELETE /surveys/:id error:', error);
    res.status(400).json({ error: error.message || 'Failed to delete survey' });
  }
});

/**
 * POST /api/surveys/:id/draft
 * Save participant draft answers.
 */
notificationRouter.post('/surveys/:id/draft', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const employeeId = await resolveCurrentEmployeeId(req.user?.email || req.dbUser?.email);
    if (!employeeId) {
      return res.status(400).json({ error: 'Employee record not found for current user' });
    }

    const result = await SurveyService.saveDraft(id, employeeId, req.dbUser?.id, req.body.draftAnswers);
    res.json(result);
  } catch (error: any) {
    console.error('[SurveyRouter] POST /surveys/:id/draft error:', error);
    res.status(400).json({ error: error.message || 'Failed to save draft' });
  }
});

/**
 * POST /api/surveys/:id/submit
 * Submit survey response.
 */
notificationRouter.post('/surveys/:id/submit', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const employeeId = await resolveCurrentEmployeeId(req.user?.email || req.dbUser?.email);
    if (!employeeId) {
      return res.status(400).json({ error: 'Employee record not found for current user' });
    }

    const result = await SurveyService.submitSurvey(
      id,
      employeeId,
      req.dbUser?.id,
      req.ip,
      req.body
    );
    res.json(result);
  } catch (error: any) {
    console.error('[SurveyRouter] POST /surveys/:id/submit error:', error);
    res.status(400).json({ error: error.message || 'Failed to submit survey' });
  }
});

/**
 * GET /api/surveys/:id/analytics
 * Question analytics and participation breakdown.
 */
notificationRouter.get('/surveys/:id/analytics', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const isAuthorized = await isUserAuthorizedForSurveyAdmin(req);
    const userPerms = req.effectiveAccess?.effectivePermissions?.map((p: any) => p.permissionCode) || [];
    const canViewIdentified =
      Boolean(req.dbUser?.isSuperAdmin) ||
      userPerms.includes('notifications:surveys:view_identified');

    const analytics = await SurveyService.getAnalytics(id, canViewIdentified);
    res.json(analytics);
  } catch (error: any) {
    console.error('[SurveyRouter] GET /surveys/:id/analytics error:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch analytics' });
  }
});

/**
 * GET /api/surveys/:id/export
 * Download Excel workbook of survey results.
 */
notificationRouter.get('/surveys/:id/export', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForSurveyAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to export survey reports' });
    }

    const { id } = req.params;
    const userPerms = req.effectiveAccess?.effectivePermissions?.map((p: any) => p.permissionCode) || [];
    const canViewIdentified =
      Boolean(req.dbUser?.isSuperAdmin) ||
      userPerms.includes('notifications:surveys:view_identified');

    const excelBuffer = await SurveyService.exportSurveyToExcel(id, canViewIdentified);

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="survey_report_${id}.xlsx"`);
    res.send(excelBuffer);
  } catch (error: any) {
    console.error('[SurveyRouter] GET /surveys/:id/export error:', error);
    res.status(500).json({ error: error.message || 'Failed to export survey report' });
  }
});

/**
 * POST /api/surveys/:id/remind
 * Dispatch reminder to pending participants.
 */
notificationRouter.post('/surveys/:id/remind', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForSurveyAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to send survey reminders' });
    }

    const { id } = req.params;
    await SurveyService.sendSurveyNotifications(id, 'REMINDER');
    res.json({ success: true, message: 'Participation reminder dispatched to pending participants.' });
  } catch (error: any) {
    console.error('[SurveyRouter] POST /surveys/:id/remind error:', error);
    res.status(500).json({ error: error.message || 'Failed to send reminders' });
  }
});

// =========================================================================
// SUGGESTION BOX & CONTINUOUS IMPROVEMENT HUB API ENDPOINTS
// =========================================================================

async function isUserAuthorizedForSuggestionAdmin(req: AuthRequest): Promise<boolean> {
  const userId = req.dbUser?.id;
  if (!userId) return false;
  if (req.dbUser?.isSuperAdmin) return true;

  const userPerms = req.effectiveAccess?.effectivePermissions?.map((p: any) => p.permissionCode) || [];
  if (
    userPerms.some((code: string) =>
      [
        'notifications:suggestions:view',
        'notifications:suggestions:review',
        'notifications:suggestions:evaluate',
        'notifications:suggestions:approve',
        'notifications:suggestions:manage_implementation',
        'notifications:suggestions:view_internal',
        'notifications:suggestions:export',
        'admin:settings:manage',
      ].includes(code)
    )
  ) {
    return true;
  }

  const userRoleRecords = await db
    .select({ roleCode: roles.roleCode })
    .from(userRoles)
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(eq(userRoles.userId, userId));

  const roleCodes = userRoleRecords.map((r) => r.roleCode?.toUpperCase());
  return roleCodes.some((rc) => ['SUPER_ADMIN', 'SYS_ADMIN', 'HR_ADMIN', 'MANAGEMENT'].includes(rc || ''));
}

/**
 * GET /api/suggestions/stats
 * Executive KPI cards for Suggestion Box.
 */
notificationRouter.get('/suggestions/stats', async (req: AuthRequest, res: Response) => {
  try {
    const companyId = req.query.companyId as string;
    const stats = await SuggestionService.getStats(companyId);
    res.json(stats);
  } catch (error: any) {
    console.error('[SuggestionRouter] GET /suggestions/stats error:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch suggestion stats' });
  }
});

/**
 * GET /api/suggestions
 * Admin management suggestion register with filters.
 */
notificationRouter.get('/suggestions', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForSuggestionAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to view suggestions register' });
    }

    const { companyId, status, category, departmentId, priority, isAnonymous, search } = req.query;
    const isAnonBool = isAnonymous === 'true' ? true : isAnonymous === 'false' ? false : undefined;

    const list = await SuggestionService.getSuggestions({
      companyId: companyId as string,
      status: status as string,
      category: category as string,
      departmentId: departmentId as string,
      priority: priority as string,
      isAnonymous: isAnonBool,
      search: search as string,
    });
    res.json({ suggestions: list });
  } catch (error: any) {
    console.error('[SuggestionRouter] GET /suggestions error:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch suggestions' });
  }
});

/**
 * GET /api/suggestions/my-suggestions
 * Employee Self-Service: view own identified suggestions.
 */
notificationRouter.get('/suggestions/my-suggestions', async (req: AuthRequest, res: Response) => {
  try {
    const employeeId = await resolveCurrentEmployeeId(req.user?.email || req.dbUser?.email);
    if (!employeeId) {
      return res.json({ suggestions: [] });
    }
    const mySuggestions = await SuggestionService.getMySuggestions(employeeId);
    res.json({ suggestions: mySuggestions });
  } catch (error: any) {
    console.error('[SuggestionRouter] GET /suggestions/my-suggestions error:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch my suggestions' });
  }
});

/**
 * POST /api/suggestions/track
 * Track an anonymous suggestion using Reference Number & Tracking Token.
 */
notificationRouter.post('/suggestions/track', async (req: Request, res: Response) => {
  try {
    const { refNumber, trackingToken } = req.body;
    if (!refNumber || !trackingToken) {
      return res.status(400).json({ error: 'Both Reference Number and Tracking Token are required.' });
    }

    const suggestion = await SuggestionService.trackAnonymousSuggestion(refNumber, trackingToken);
    res.json({ suggestion });
  } catch (error: any) {
    console.error('[SuggestionRouter] POST /suggestions/track error:', error);
    res.status(404).json({ error: error.message || 'Suggestion not found' });
  }
});

/**
 * GET /api/suggestions/export
 * Download Excel report of suggestions register.
 */
notificationRouter.get('/suggestions/export', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForSuggestionAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to export suggestion reports' });
    }

    const { companyId, status, category, departmentId, priority, isAnonymous, search } = req.query;
    const isAnonBool = isAnonymous === 'true' ? true : isAnonymous === 'false' ? false : undefined;

    const excelBuffer = await SuggestionService.exportSuggestionsToExcel({
      companyId: companyId as string,
      status: status as string,
      category: category as string,
      departmentId: departmentId as string,
      priority: priority as string,
      isAnonymous: isAnonBool,
      search: search as string,
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="suggestions_register.xlsx"');
    res.send(excelBuffer);
  } catch (error: any) {
    console.error('[SuggestionRouter] GET /suggestions/export error:', error);
    res.status(500).json({ error: error.message || 'Failed to export suggestions' });
  }
});

/**
 * GET /api/suggestions/:id
 * Retrieve details of a suggestion.
 */
notificationRouter.get('/suggestions/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const isAuthorized = await isUserAuthorizedForSuggestionAdmin(req);
    const employeeId = await resolveCurrentEmployeeId(req.user?.email || req.dbUser?.email);
    const trackingToken = req.query.trackingToken as string;

    const suggestion = await SuggestionService.getSuggestionById(
      id,
      req.dbUser?.id,
      employeeId,
      trackingToken,
      isAuthorized
    );

    if (!suggestion) {
      return res.status(404).json({ error: 'Suggestion not found' });
    }
    res.json({ suggestion });
  } catch (error: any) {
    console.error('[SuggestionRouter] GET /suggestions/:id error:', error);
    res.status(403).json({ error: error.message || 'Failed to fetch suggestion' });
  }
});

/**
 * POST /api/suggestions
 * Submit a new suggestion.
 */
notificationRouter.post('/suggestions', async (req: AuthRequest, res: Response) => {
  try {
    const employeeId = await resolveCurrentEmployeeId(req.user?.email || req.dbUser?.email);
    const created = await SuggestionService.createSuggestion(
      req.body,
      employeeId,
      req.dbUser?.id,
      req.ip
    );
    res.status(201).json({ success: true, suggestion: created });
  } catch (error: any) {
    console.error('[SuggestionRouter] POST /suggestions error:', error);
    res.status(400).json({ error: error.message || 'Failed to submit suggestion' });
  }
});

/**
 * POST /api/suggestions/:id/assign
 * Assign suggestion to department, reviewer, and set priority.
 */
notificationRouter.post('/suggestions/:id/assign', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForSuggestionAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to assign suggestions' });
    }

    const { id } = req.params;
    const { departmentId, reviewerUserId, priority } = req.body;

    const updated = await SuggestionService.assignSuggestion(
      id,
      departmentId,
      reviewerUserId,
      priority,
      req.dbUser?.id,
      req.ip
    );
    res.json({ success: true, suggestion: updated });
  } catch (error: any) {
    console.error('[SuggestionRouter] POST /suggestions/:id/assign error:', error);
    res.status(400).json({ error: error.message || 'Failed to assign suggestion' });
  }
});

/**
 * POST /api/suggestions/:id/evaluate
 * Record feasibility and cost-benefit evaluation.
 */
notificationRouter.post('/suggestions/:id/evaluate', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForSuggestionAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to evaluate suggestions' });
    }

    const { id } = req.params;
    const updated = await SuggestionService.evaluateSuggestion(
      id,
      req.body,
      req.dbUser?.id,
      req.ip
    );
    res.json({ success: true, suggestion: updated });
  } catch (error: any) {
    console.error('[SuggestionRouter] POST /suggestions/:id/evaluate error:', error);
    res.status(400).json({ error: error.message || 'Failed to evaluate suggestion' });
  }
});

/**
 * PATCH /api/suggestions/:id/status
 * Update suggestion status.
 */
notificationRouter.patch('/suggestions/:id/status', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForSuggestionAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to update suggestion status' });
    }

    const { id } = req.params;
    const { status, notes } = req.body;

    const updated = await SuggestionService.updateStatus(
      id,
      status,
      notes,
      req.dbUser?.id,
      req.ip
    );
    res.json({ success: true, suggestion: updated });
  } catch (error: any) {
    console.error('[SuggestionRouter] PATCH /suggestions/:id/status error:', error);
    res.status(400).json({ error: error.message || 'Failed to update status' });
  }
});

/**
 * POST /api/suggestions/:id/implementation
 * Update implementation progress and actual dates.
 */
notificationRouter.post('/suggestions/:id/implementation', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForSuggestionAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to update implementation' });
    }

    const { id } = req.params;
    const updated = await SuggestionService.updateImplementation(
      id,
      req.body,
      req.dbUser?.id,
      req.ip
    );
    res.json({ success: true, suggestion: updated });
  } catch (error: any) {
    console.error('[SuggestionRouter] POST /suggestions/:id/implementation error:', error);
    res.status(400).json({ error: error.message || 'Failed to update implementation' });
  }
});

/**
 * POST /api/suggestions/:id/communicate
 * Post an official response or internal note.
 */
notificationRouter.post('/suggestions/:id/communicate', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForSuggestionAdmin(req);
    const { id } = req.params;
    const { messageText, isInternalNote } = req.body;

    // Non-admin can only post public employee communications
    const internal = isAuthorized ? Boolean(isInternalNote) : false;
    const senderType = isAuthorized ? 'HR' : 'EMPLOYEE';

    const updated = await SuggestionService.postCommunication(
      id,
      { messageText, isInternalNote: internal },
      senderType,
      req.dbUser?.id,
      req.ip
    );
    res.json({ success: true, suggestion: updated });
  } catch (error: any) {
    console.error('[SuggestionRouter] POST /suggestions/:id/communicate error:', error);
    res.status(400).json({ error: error.message || 'Failed to post communication' });
  }
});

/**
 * POST /api/suggestions/:id/reward
 * Record recognition or rewards for an implemented suggestion.
 */
notificationRouter.post('/suggestions/:id/reward', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForSuggestionAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to record recognition or rewards' });
    }

    const { id } = req.params;
    const updated = await SuggestionService.recordReward(
      id,
      req.body,
      req.dbUser?.id,
      req.ip
    );
    res.json({ success: true, suggestion: updated });
  } catch (error: any) {
    console.error('[SuggestionRouter] POST /suggestions/:id/reward error:', error);
    res.status(400).json({ error: error.message || 'Failed to record reward' });
  }
});

// =========================================================================
// EVENTS & INVITATIONS API ENDPOINTS
// =========================================================================

async function isUserAuthorizedForEventAdmin(req: AuthRequest): Promise<boolean> {
  const userId = req.dbUser?.id;
  if (!userId) return false;
  if (req.dbUser?.isSuperAdmin) return true;

  const userPerms = req.effectiveAccess?.effectivePermissions?.map((p: any) => p.permissionCode) || [];
  if (
    userPerms.some((code: string) =>
      [
        'notifications:events:view',
        'notifications:events:create',
        'notifications:events:edit',
        'notifications:events:publish',
        'notifications:events:cancel',
        'notifications:events:manage_invitations',
        'notifications:events:manage_registrations',
        'notifications:events:record_attendance',
        'notifications:events:feedback',
        'notifications:events:export',
        'admin:settings:manage',
      ].includes(code)
    )
  ) {
    return true;
  }

  const userRoleRecords = await db
    .select({ roleCode: roles.roleCode })
    .from(userRoles)
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(eq(userRoles.userId, userId));

  const roleCodes = userRoleRecords.map((r) => r.roleCode);
  return roleCodes.some((rc) => ['SUPER_ADMIN', 'SYS_ADMIN', 'HR_ADMIN', 'MANAGEMENT'].includes(rc));
}

/**
 * GET /api/events/stats
 * Returns executive event KPIs.
 */
notificationRouter.get('/events/stats', async (req: AuthRequest, res: Response) => {
  try {
    const companyId = req.query.companyId as string | undefined;
    const stats = await EventService.getStats(companyId || null);
    res.json({ stats });
  } catch (error: any) {
    console.error('[EventRouter] GET /events/stats error:', error);
    res.status(500).json({ error: error.message || 'Failed to load event stats' });
  }
});

/**
 * GET /api/events
 * List events with filtering.
 */
notificationRouter.get('/events', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId, category, eventType, status, departmentId, search, startDate, endDate, limit, offset } = req.query;
    const data = await EventService.getEvents({
      companyId: (companyId as string) || null,
      category: category as string,
      eventType: eventType as string,
      status: status as string,
      departmentId: departmentId as string,
      search: search as string,
      startDate: startDate as string,
      endDate: endDate as string,
      limit: limit ? Number(limit) : 100,
      offset: offset ? Number(offset) : 0,
    });
    res.json(data);
  } catch (error: any) {
    console.error('[EventRouter] GET /events error:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch events' });
  }
});

/**
 * GET /api/events/my-events
 * Returns events intended for current employee.
 */
notificationRouter.get('/events/my-events', async (req: AuthRequest, res: Response) => {
  try {
    const empId = await resolveCurrentEmployeeId(req.dbUser?.email);
    if (!empId) {
      return res.json({ events: [] });
    }

    const { tab, category, search } = req.query;
    const data = await EventService.getMyEvents(empId, {
      tab: tab as string,
      category: category as string,
      search: search as string,
    });
    res.json(data);
  } catch (error: any) {
    console.error('[EventRouter] GET /events/my-events error:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch my events' });
  }
});

/**
 * GET /api/events/export
 * Export events register to Excel.
 */
notificationRouter.get('/events/export', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForEventAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to export event registers' });
    }

    const { companyId, status, category } = req.query;
    const buffer = await EventService.exportEventsToExcel({
      companyId: companyId as string,
      status: status as string,
      category: category as string,
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="HRMS_Events_Register_${new Date().toISOString().slice(0, 10)}.xlsx"`
    );
    res.send(buffer);
  } catch (error: any) {
    console.error('[EventRouter] GET /events/export error:', error);
    res.status(500).json({ error: error.message || 'Failed to export events register' });
  }
});

/**
 * GET /api/events/:id
 * Retrieve event details.
 */
notificationRouter.get('/events/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const empId = await resolveCurrentEmployeeId(req.dbUser?.email);
    const event = await EventService.getEventById(id, empId || undefined);
    if (!event) return res.status(404).json({ error: 'Event not found' });
    res.json({ event });
  } catch (error: any) {
    console.error('[EventRouter] GET /events/:id error:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch event details' });
  }
});

/**
 * GET /api/events/:id/roster
 * Retrieve attendee roster, registrations, attendance, and feedback for an event.
 */
notificationRouter.get('/events/:id/roster', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForEventAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to view event roster' });
    }

    const { id } = req.params;
    const roster = await EventService.getEventRoster(id);
    res.json(roster);
  } catch (error: any) {
    console.error('[EventRouter] GET /events/:id/roster error:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch event roster' });
  }
});

/**
 * POST /api/events
 * Create new event.
 */
notificationRouter.post('/events', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForEventAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to create events' });
    }

    const event = await EventService.createEvent(req.body, req.dbUser?.id, req.ip);
    res.status(201).json({ success: true, event });
  } catch (error: any) {
    console.error('[EventRouter] POST /events error:', error);
    res.status(400).json({ error: error.message || 'Failed to create event' });
  }
});

/**
 * PUT /api/events/:id
 * Update event.
 */
notificationRouter.put('/events/:id', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForEventAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to edit events' });
    }

    const { id } = req.params;
    const event = await EventService.updateEvent(id, req.body, req.dbUser?.id, req.ip);
    res.json({ success: true, event });
  } catch (error: any) {
    console.error('[EventRouter] PUT /events/:id error:', error);
    res.status(400).json({ error: error.message || 'Failed to update event' });
  }
});

/**
 * POST /api/events/:id/publish
 * Publish event.
 */
notificationRouter.post('/events/:id/publish', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForEventAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to publish events' });
    }

    const { id } = req.params;
    const event = await EventService.publishEvent(id, req.dbUser?.id, req.ip);
    res.json({ success: true, event });
  } catch (error: any) {
    console.error('[EventRouter] POST /events/:id/publish error:', error);
    res.status(400).json({ error: error.message || 'Failed to publish event' });
  }
});

/**
 * POST /api/events/:id/cancel
 * Cancel event.
 */
notificationRouter.post('/events/:id/cancel', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForEventAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to cancel events' });
    }

    const { id } = req.params;
    const { cancellationReason } = req.body;
    const event = await EventService.cancelEvent(id, cancellationReason, req.dbUser?.id, req.ip);
    res.json({ success: true, event });
  } catch (error: any) {
    console.error('[EventRouter] POST /events/:id/cancel error:', error);
    res.status(400).json({ error: error.message || 'Failed to cancel event' });
  }
});

/**
 * POST /api/events/:id/complete
 * Complete event.
 */
notificationRouter.post('/events/:id/complete', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForEventAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to complete events' });
    }

    const { id } = req.params;
    const event = await EventService.completeEvent(id, req.dbUser?.id, req.ip);
    res.json({ success: true, event });
  } catch (error: any) {
    console.error('[EventRouter] POST /events/:id/complete error:', error);
    res.status(400).json({ error: error.message || 'Failed to complete event' });
  }
});

/**
 * DELETE /api/events/:id
 * Delete draft event.
 */
notificationRouter.delete('/events/:id', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForEventAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to delete events' });
    }

    const { id } = req.params;
    await EventService.deleteEvent(id, req.dbUser?.id, req.ip);
    res.json({ success: true, message: 'Draft event deleted.' });
  } catch (error: any) {
    console.error('[EventRouter] DELETE /events/:id error:', error);
    res.status(400).json({ error: error.message || 'Failed to delete event' });
  }
});

/**
 * POST /api/events/:id/rsvp
 * Submit employee RSVP response.
 */
notificationRouter.post('/events/:id/rsvp', async (req: AuthRequest, res: Response) => {
  try {
    const empId = await resolveCurrentEmployeeId(req.dbUser?.email);
    if (!empId) {
      return res.status(400).json({ error: 'No employee record linked to current user account' });
    }

    const { id } = req.params;
    const invitation = await EventService.submitRsvp(id, empId, req.body, req.dbUser?.id);
    res.json({ success: true, invitation });
  } catch (error: any) {
    console.error('[EventRouter] POST /events/:id/rsvp error:', error);
    res.status(400).json({ error: error.message || 'Failed to submit RSVP' });
  }
});

/**
 * POST /api/events/:id/register
 * Register employee for event.
 */
notificationRouter.post('/events/:id/register', async (req: AuthRequest, res: Response) => {
  try {
    const empId = await resolveCurrentEmployeeId(req.dbUser?.email);
    if (!empId) {
      return res.status(400).json({ error: 'No employee record linked to current user account' });
    }

    const { id } = req.params;
    const registration = await EventService.registerForEvent(id, empId, req.body, req.dbUser?.id);
    res.json({ success: true, registration });
  } catch (error: any) {
    console.error('[EventRouter] POST /events/:id/register error:', error);
    res.status(400).json({ error: error.message || 'Failed to register for event' });
  }
});

/**
 * POST /api/events/:id/cancel-registration
 * Cancel employee registration.
 */
notificationRouter.post('/events/:id/cancel-registration', async (req: AuthRequest, res: Response) => {
  try {
    const empId = await resolveCurrentEmployeeId(req.dbUser?.email);
    if (!empId) {
      return res.status(400).json({ error: 'No employee record linked to current user account' });
    }

    const { id } = req.params;
    const { cancellationReason } = req.body;
    const registration = await EventService.cancelRegistration(id, empId, cancellationReason);
    res.json({ success: true, registration });
  } catch (error: any) {
    console.error('[EventRouter] POST /events/:id/cancel-registration error:', error);
    res.status(400).json({ error: error.message || 'Failed to cancel registration' });
  }
});

/**
 * POST /api/events/:id/attendance
 * Record single employee attendance.
 */
notificationRouter.post('/events/:id/attendance', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForEventAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to record event attendance' });
    }

    const { id } = req.params;
    const attendance = await EventService.recordAttendance(id, req.body, req.dbUser?.id);
    res.json({ success: true, attendance });
  } catch (error: any) {
    console.error('[EventRouter] POST /events/:id/attendance error:', error);
    res.status(400).json({ error: error.message || 'Failed to record attendance' });
  }
});

/**
 * POST /api/events/:id/attendance/bulk
 * Bulk record attendance.
 */
notificationRouter.post('/events/:id/attendance/bulk', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForEventAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to record bulk event attendance' });
    }

    const { id } = req.params;
    const result = await EventService.bulkRecordAttendance(id, req.body, req.dbUser?.id);
    res.json({ success: true, ...result });
  } catch (error: any) {
    console.error('[EventRouter] POST /events/:id/attendance/bulk error:', error);
    res.status(400).json({ error: error.message || 'Failed to record bulk attendance' });
  }
});

/**
 * POST /api/events/:id/checkin-qr
 * Check-in by QR code / Ticket code.
 */
notificationRouter.post('/events/:id/checkin-qr', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForEventAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to process check-in' });
    }

    const { id } = req.params;
    const result = await EventService.checkInByQrCode(id, req.body, req.dbUser?.id);
    res.json({ success: true, ...result });
  } catch (error: any) {
    console.error('[EventRouter] POST /events/:id/checkin-qr error:', error);
    res.status(400).json({ error: error.message || 'Failed to process QR check-in' });
  }
});

/**
 * POST /api/events/:id/feedback
 * Submit post-event feedback.
 */
notificationRouter.post('/events/:id/feedback', async (req: AuthRequest, res: Response) => {
  try {
    const empId = await resolveCurrentEmployeeId(req.dbUser?.email);
    if (!empId) {
      return res.status(400).json({ error: 'No employee record linked to current user account' });
    }

    const { id } = req.params;
    const feedback = await EventService.submitFeedback(id, empId, req.body);
    res.json({ success: true, feedback });
  } catch (error: any) {
    console.error('[EventRouter] POST /events/:id/feedback error:', error);
    res.status(400).json({ error: error.message || 'Failed to submit feedback' });
  }
});

/**
 * POST /api/events/:id/remind
 * Dispatch manual reminder to pending invitees.
 */
notificationRouter.post('/events/:id/remind', async (req: AuthRequest, res: Response) => {
  try {
    const isAuthorized = await isUserAuthorizedForEventAdmin(req);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Unauthorized to send event reminders' });
    }

    const { id } = req.params;
    await EventService.sendEventNotifications(id, 'REMINDER');
    res.json({ success: true, message: 'Reminder dispatched to invited attendees.' });
  } catch (error: any) {
    console.error('[EventRouter] POST /events/:id/remind error:', error);
    res.status(500).json({ error: error.message || 'Failed to send reminders' });
  }
});


