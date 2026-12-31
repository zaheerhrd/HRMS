import { db } from '../../db/index.ts';
import {
  events,
  eventInvitations,
  eventRegistrations,
  eventAttendance,
  eventFeedback,
  employees,
  departments,
  users,
  companies,
} from '../../db/schema.ts';
import { eq, and, or, sql, inArray, isNull, desc, asc, lte, gte } from 'drizzle-orm';
import crypto from 'crypto';
import * as XLSX from '../../utils/excelAdapter.ts';
import { logAudit } from '../../middleware/audit.ts';
import { NotificationService } from './notificationService.ts';
import type {
  EventItem,
  EventInvitationItem,
  EventRegistrationItem,
  EventAttendanceItem,
  EventFeedbackItem,
  EventStats,
  EventStatus,
  EventCategory,
  EventType,
  EventTargetType,
  EventRsvpStatus,
  EventRegistrationStatus,
  EventAttendanceStatus,
  CreateEventInput,
  SubmitRsvpInput,
  RegisterEventInput,
  RecordAttendanceInput,
  BulkAttendanceInput,
  QrCheckInInput,
  SubmitFeedbackInput,
} from '../../types/event.ts';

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

function parseJsonArray(val: any): string[] {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function parseJsonArrayNullable(val: any): string[] | null {
  if (!val) return null;
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
}

export class EventService {
  /**
   * Generates a human-friendly unique registration ticket code: EVT-REG-XXXXXX
   */
  public static generateTicketCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return `EVT-REG-${code}`;
  }

  /**
   * Auto-processes scheduled event activation and past event completions.
   */
  public static async autoProcessLifecycle(): Promise<{ activated: number; completed: number }> {
    try {
      const now = new Date();
      const todayStr = now.toISOString().slice(0, 10);
      let activated = 0;
      let completed = 0;

      // 1. Activate SCHEDULED events where eventDate <= today
      const scheduledEvents = await db
        .select()
        .from(events)
        .where(and(eq(events.status, 'SCHEDULED'), lte(events.eventDate, todayStr as any)));

      for (const ev of scheduledEvents) {
        await db
          .update(events)
          .set({ status: 'PUBLISHED', publishedAt: now, updatedAt: now })
          .where(eq(events.id, ev.id));

        await this.populateInvitations(ev.id);
        await this.sendEventNotifications(ev.id, 'PUBLISHED');
        activated++;
      }

      return { activated, completed };
    } catch (err) {
      console.error('[EventService] Error in autoProcessLifecycle:', err);
      return { activated: 0, completed: 0 };
    }
  }

  /**
   * Populates invited employees into event_invitations based on target criteria.
   */
  public static async populateInvitations(eventId: string): Promise<number> {
    try {
      const [ev] = await db.select().from(events).where(eq(events.id, eventId));
      if (!ev) return 0;

      const conditions: any[] = [
        or(
          eq(employees.status, 'ACTIVE'),
          eq(employees.employmentStatus, 'ACTIVE'),
          eq(employees.employmentStatus, 'CONFIRMED'),
          eq(employees.employmentStatus, 'PROBATION')
        ),
      ];

      if (ev.companyId) {
        conditions.push(eq(employees.companyId, ev.companyId));
      }

      if (ev.targetType === 'MANAGEMENT') {
        const managersQuery = db
          .selectDistinct({ repId: employees.reportingToEmployeeId })
          .from(employees)
          .where(sql`${employees.reportingToEmployeeId} IS NOT NULL`);
        conditions.push(sql`${employees.id} IN (${managersQuery})`);
      } else if (ev.targetType !== 'ALL') {
        const targetCompanies = parseJsonArray(ev.targetCompanies);
        const targetLocations = parseJsonArray(ev.targetLocations);
        const targetDepartments = parseJsonArray(ev.targetDepartments);
        const targetSections = parseJsonArray(ev.targetSections);
        const targetDesignations = parseJsonArray(ev.targetDesignations);
        const targetEmployeeIds = parseJsonArray(ev.targetEmployeeIds);

        const subConditions: any[] = [];
        if (targetCompanies.length > 0) subConditions.push(inArray(employees.companyId, targetCompanies));
        if (targetLocations.length > 0) subConditions.push(inArray(employees.locationId, targetLocations));
        if (targetDepartments.length > 0) subConditions.push(inArray(employees.departmentId, targetDepartments));
        if (targetSections.length > 0) subConditions.push(inArray(employees.sectionId, targetSections));
        if (targetDesignations.length > 0) subConditions.push(inArray(employees.designationId, targetDesignations));
        if (targetEmployeeIds.length > 0) subConditions.push(inArray(employees.id, targetEmployeeIds));

        if (subConditions.length > 0) {
          conditions.push(or(...subConditions));
        }
      }

      const eligibleEmployees = await db
        .select({ id: employees.id, userId: employees.userId })
        .from(employees)
        .where(and(...conditions));

      if (eligibleEmployees.length === 0) return 0;

      let insertedCount = 0;
      for (const emp of eligibleEmployees) {
        const res = await db
          .insert(eventInvitations)
          .values({
            eventId,
            employeeId: emp.id,
            userId: emp.userId || null,
            invitationStatus: 'INVITED',
            rsvpStatus: 'PENDING',
          })
          .onConflictDoNothing()
          .returning();

        if (res.length > 0) insertedCount++;
      }

      // Update total invited count
      const [totalCount] = await db
        .select({ count: sql<number>`count(*)` })
        .from(eventInvitations)
        .where(eq(eventInvitations.eventId, eventId));

      await db
        .update(events)
        .set({ totalInvitedCount: Number(totalCount?.count || 0) })
        .where(eq(events.id, eventId));

      return insertedCount;
    } catch (err) {
      console.error('[EventService] Error in populateInvitations:', err);
      return 0;
    }
  }

  /**
   * Dispatches notifications for event publishing, reminders, rescheduling, or cancellation.
   */
  public static async sendEventNotifications(
    eventId: string,
    action: 'PUBLISHED' | 'REMINDER' | 'RESCHEDULED' | 'CANCELLED'
  ): Promise<void> {
    try {
      const [ev] = await db.select().from(events).where(eq(events.id, eventId));
      if (!ev) return;

      const invitees = await db
        .select({
          employeeId: eventInvitations.employeeId,
          userId: eventInvitations.userId,
          rsvpStatus: eventInvitations.rsvpStatus,
        })
        .from(eventInvitations)
        .where(eq(eventInvitations.eventId, eventId));

      for (const inv of invitees) {
        // If reminder, skip employees who declined
        if (action === 'REMINDER' && inv.rsvpStatus === 'DECLINED') {
          continue;
        }

        let title = '';
        let message = '';
        let priority: 'LOW' | 'MEDIUM' | 'HIGH' = 'MEDIUM';

        switch (action) {
          case 'PUBLISHED':
            title = `Invitation: ${ev.title}`;
            message = `You are invited to ${ev.title} on ${ev.eventDate} at ${ev.startTime}. Venue: ${ev.venue || ev.meetingPlatform || 'TBD'}. Please RSVP.`;
            break;
          case 'REMINDER':
            title = `Upcoming Event Reminder: ${ev.title}`;
            message = `Reminder: ${ev.title} is scheduled for tomorrow at ${ev.startTime} (${ev.venue || ev.meetingPlatform || 'Online'}).`;
            priority = 'HIGH';
            break;
          case 'RESCHEDULED':
            title = `Event Rescheduled: ${ev.title}`;
            message = `Notice: ${ev.title} has been rescheduled to ${ev.eventDate} from ${ev.startTime} to ${ev.endTime}. Venue: ${ev.venue || ev.meetingPlatform || 'TBD'}.`;
            priority = 'HIGH';
            break;
          case 'CANCELLED':
            title = `Event Cancelled: ${ev.title}`;
            message = `Notice: ${ev.title} originally scheduled for ${ev.eventDate} has been cancelled. Reason: ${ev.cancellationReason || 'Unforeseen circumstances.'}`;
            priority = 'HIGH';
            break;
        }

        const idempotencyKey = `EVENT_${action}_${eventId}_${inv.employeeId}`;

        try {
          await NotificationService.emitEvent({
            type: `EVENT_${action}`,
            title,
            message,
            category: 'GENERAL',
            priority,
            sourceModule: 'COMMUNICATION_EVENTS',
            actionUrl: `/notifications?tab=events&eventId=${ev.id}`,
            companyId: ev.companyId || undefined,
            idempotencyKey,
            recipient: {
              employeeId: inv.employeeId,
              userId: inv.userId || undefined,
            },
          } as any);
        } catch (notifErr) {
          console.warn('[EventService] Failed to emit notification:', notifErr);
        }
      }
    } catch (err) {
      console.error('[EventService] Error in sendEventNotifications:', err);
    }
  }

  /**
   * Returns executive KPIs for Events & Invitations dashboard.
   */
  public static async getStats(companyId?: string | null): Promise<EventStats> {
    await this.autoProcessLifecycle();

    const conditions: any[] = [];
    if (companyId) {
      conditions.push(or(eq(events.companyId, companyId), isNull(events.companyId)));
    }

    const allEvents = await db
      .select({
        id: events.id,
        status: events.status,
        eventDate: events.eventDate,
        totalInvitedCount: events.totalInvitedCount,
        totalAcceptedCount: events.totalAcceptedCount,
        totalDeclinedCount: events.totalDeclinedCount,
        totalRegisteredCount: events.totalRegisteredCount,
        totalAttendedCount: events.totalAttendedCount,
      })
      .from(events)
      .where(conditions.length > 0 ? and(...conditions) : undefined);

    let draftCount = 0;
    let upcomingCount = 0;
    let activeCount = 0;
    let completedCount = 0;
    let cancelledCount = 0;

    let totalInvitations = 0;
    let totalAccepted = 0;
    let totalDeclined = 0;
    let totalRegistrations = 0;
    let totalAttendance = 0;

    for (const ev of allEvents) {
      if (ev.status === 'DRAFT') draftCount++;
      else if (ev.status === 'SCHEDULED' || ev.status === 'PUBLISHED') upcomingCount++;
      else if (ev.status === 'ACTIVE') activeCount++;
      else if (ev.status === 'COMPLETED') completedCount++;
      else if (ev.status === 'CANCELLED') cancelledCount++;

      totalInvitations += ev.totalInvitedCount || 0;
      totalAccepted += ev.totalAcceptedCount || 0;
      totalDeclined += ev.totalDeclinedCount || 0;
      totalRegistrations += ev.totalRegisteredCount || 0;
      totalAttendance += ev.totalAttendedCount || 0;
    }

    const totalPending = Math.max(0, totalInvitations - (totalAccepted + totalDeclined));

    return {
      totalEvents: allEvents.length,
      draftCount,
      upcomingCount,
      activeCount,
      completedCount,
      cancelledCount,
      totalInvitations,
      totalAccepted,
      totalDeclined,
      totalPending,
      totalRegistrations,
      totalAttendance,
    };
  }

  /**
   * Creates a new event.
   */
  public static async createEvent(
    input: CreateEventInput,
    userId?: string,
    ipAddress?: string
  ): Promise<EventItem> {
    if (!input.title?.trim()) throw new Error('Event title is required.');
    if (!input.description?.trim()) throw new Error('Event description is required.');
    if (!input.eventDate) throw new Error('Event date is required.');
    if (!input.startTime) throw new Error('Start time is required.');
    if (!input.endTime) throw new Error('End time is required.');
    if (!input.contactPersonName?.trim()) throw new Error('Contact person name is required.');
    if (!input.contactDetails?.trim()) throw new Error('Contact details are required.');

    const initialStatus: EventStatus = input.status || 'DRAFT';
    const now = new Date();

    const [created] = await db
      .insert(events)
      .values({
        companyId: input.companyId || null,
        title: input.title.trim(),
        category: input.category || 'COMPANY_MEETING',
        description: input.description.trim(),
        objectives: input.objectives?.trim() || null,
        eventDate: input.eventDate as any,
        startTime: input.startTime,
        endTime: input.endTime,
        eventType: input.eventType || 'PHYSICAL',
        venue: input.venue?.trim() || null,
        meetingPlatform: input.meetingPlatform?.trim() || null,
        meetingLink: input.meetingLink?.trim() || null,
        organizerDepartmentId: input.organizerDepartmentId || null,
        contactPersonName: input.contactPersonName.trim(),
        contactDetails: input.contactDetails.trim(),
        targetType: input.targetType || 'ALL',
        targetCompanies: input.targetCompanies || null,
        targetLocations: input.targetLocations || null,
        targetDepartments: input.targetDepartments || null,
        targetSections: input.targetSections || null,
        targetDesignations: input.targetDesignations || null,
        targetEmployeeIds: input.targetEmployeeIds || null,
        isRegistrationRequired: input.isRegistrationRequired ?? false,
        registrationDeadline: input.registrationDeadline ? new Date(input.registrationDeadline) : null,
        maxCapacity: input.maxCapacity || null,
        allowGuestParticipation: input.allowGuestParticipation ?? false,
        maxGuestsPerEmployee: input.maxGuestsPerEmployee || 0,
        attachments: input.attachments ? (input.attachments as any) : null,
        bannerUrl: input.bannerUrl || null,
        status: initialStatus,
        feedbackEnabled: input.feedbackEnabled ?? false,
        createdBy: userId || null,
        publishedAt: initialStatus === 'PUBLISHED' || initialStatus === 'ACTIVE' ? now : null,
      })
      .returning();

    if (initialStatus === 'PUBLISHED' || initialStatus === 'ACTIVE') {
      await this.populateInvitations(created.id);
      await this.sendEventNotifications(created.id, 'PUBLISHED');
    }

    if (userId) {
      await logAudit({
        userId,
        action: 'EVENT_CREATED',
        module: 'Notifications & Communication',
        tableName: 'events',
        recordId: created.id,
        newState: created,
        ipAddress,
      });
    }

    return (await this.getEventById(created.id))!;
  }

  /**
   * Updates an existing event.
   */
  public static async updateEvent(
    eventId: string,
    input: Partial<CreateEventInput>,
    userId?: string,
    ipAddress?: string
  ): Promise<EventItem> {
    const [existing] = await db.select().from(events).where(eq(events.id, eventId));
    if (!existing) throw new Error('Event not found.');

    const now = new Date();
    const updateData: any = { updatedAt: now };

    if (input.title !== undefined) updateData.title = input.title.trim();
    if (input.category !== undefined) updateData.category = input.category;
    if (input.description !== undefined) updateData.description = input.description.trim();
    if (input.objectives !== undefined) updateData.objectives = input.objectives ? input.objectives.trim() : null;
    if (input.eventDate !== undefined) updateData.eventDate = input.eventDate;
    if (input.startTime !== undefined) updateData.startTime = input.startTime;
    if (input.endTime !== undefined) updateData.endTime = input.endTime;
    if (input.eventType !== undefined) updateData.eventType = input.eventType;
    if (input.venue !== undefined) updateData.venue = input.venue ? input.venue.trim() : null;
    if (input.meetingPlatform !== undefined) updateData.meetingPlatform = input.meetingPlatform ? input.meetingPlatform.trim() : null;
    if (input.meetingLink !== undefined) updateData.meetingLink = input.meetingLink ? input.meetingLink.trim() : null;
    if (input.organizerDepartmentId !== undefined) updateData.organizerDepartmentId = input.organizerDepartmentId || null;
    if (input.contactPersonName !== undefined) updateData.contactPersonName = input.contactPersonName.trim();
    if (input.contactDetails !== undefined) updateData.contactDetails = input.contactDetails.trim();
    if (input.targetType !== undefined) updateData.targetType = input.targetType;
    if (input.targetCompanies !== undefined) updateData.targetCompanies = input.targetCompanies || null;
    if (input.targetLocations !== undefined) updateData.targetLocations = input.targetLocations || null;
    if (input.targetDepartments !== undefined) updateData.targetDepartments = input.targetDepartments || null;
    if (input.targetSections !== undefined) updateData.targetSections = input.targetSections || null;
    if (input.targetDesignations !== undefined) updateData.targetDesignations = input.targetDesignations || null;
    if (input.targetEmployeeIds !== undefined) updateData.targetEmployeeIds = input.targetEmployeeIds || null;
    if (input.isRegistrationRequired !== undefined) updateData.isRegistrationRequired = input.isRegistrationRequired;
    if (input.registrationDeadline !== undefined) updateData.registrationDeadline = input.registrationDeadline ? new Date(input.registrationDeadline) : null;
    if (input.maxCapacity !== undefined) updateData.maxCapacity = input.maxCapacity;
    if (input.allowGuestParticipation !== undefined) updateData.allowGuestParticipation = input.allowGuestParticipation;
    if (input.maxGuestsPerEmployee !== undefined) updateData.maxGuestsPerEmployee = input.maxGuestsPerEmployee;
    if (input.attachments !== undefined) updateData.attachments = input.attachments as any;
    if (input.bannerUrl !== undefined) updateData.bannerUrl = input.bannerUrl;
    if (input.status !== undefined) updateData.status = input.status;
    if (input.feedbackEnabled !== undefined) updateData.feedbackEnabled = input.feedbackEnabled;

    const [updated] = await db
      .update(events)
      .set(updateData)
      .where(eq(events.id, eventId))
      .returning();

    // Check if reschedule occurred
    const isRescheduled =
      (input.eventDate && input.eventDate !== existing.eventDate) ||
      (input.startTime && input.startTime !== existing.startTime) ||
      (input.venue && input.venue !== existing.venue);

    if (isRescheduled && (existing.status === 'PUBLISHED' || existing.status === 'ACTIVE')) {
      await this.sendEventNotifications(eventId, 'RESCHEDULED');
    }

    if (userId) {
      await logAudit({
        userId,
        action: 'EVENT_UPDATED',
        module: 'Notifications & Communication',
        tableName: 'events',
        recordId: eventId,
        previousState: existing,
        newState: updated,
        ipAddress,
      });
    }

    return (await this.getEventById(eventId))!;
  }

  /**
   * Transitions event to PUBLISHED and dispatches invitations.
   */
  public static async publishEvent(
    eventId: string,
    userId?: string,
    ipAddress?: string
  ): Promise<EventItem> {
    const [existing] = await db.select().from(events).where(eq(events.id, eventId));
    if (!existing) throw new Error('Event not found.');

    const now = new Date();
    const [updated] = await db
      .update(events)
      .set({
        status: 'PUBLISHED',
        publishedAt: now,
        updatedAt: now,
      })
      .where(eq(events.id, eventId))
      .returning();

    await this.populateInvitations(eventId);
    await this.sendEventNotifications(eventId, 'PUBLISHED');

    if (userId) {
      await logAudit({
        userId,
        action: 'EVENT_PUBLISHED',
        module: 'Notifications & Communication',
        tableName: 'events',
        recordId: eventId,
        previousState: existing,
        newState: updated,
        ipAddress,
      });
    }

    return (await this.getEventById(eventId))!;
  }

  /**
   * Cancels an event with notification to invitees.
   */
  public static async cancelEvent(
    eventId: string,
    cancellationReason: string,
    userId?: string,
    ipAddress?: string
  ): Promise<EventItem> {
    const [existing] = await db.select().from(events).where(eq(events.id, eventId));
    if (!existing) throw new Error('Event not found.');

    const now = new Date();
    const [updated] = await db
      .update(events)
      .set({
        status: 'CANCELLED',
        cancellationReason: cancellationReason.trim() || 'Event cancelled by HR management.',
        cancelledAt: now,
        updatedAt: now,
      })
      .where(eq(events.id, eventId))
      .returning();

    await this.sendEventNotifications(eventId, 'CANCELLED');

    if (userId) {
      await logAudit({
        userId,
        action: 'EVENT_CANCELLED',
        module: 'Notifications & Communication',
        tableName: 'events',
        recordId: eventId,
        previousState: existing,
        newState: updated,
        ipAddress,
      });
    }

    return (await this.getEventById(eventId))!;
  }

  /**
   * Marks an event as COMPLETED.
   */
  public static async completeEvent(
    eventId: string,
    userId?: string,
    ipAddress?: string
  ): Promise<EventItem> {
    const [existing] = await db.select().from(events).where(eq(events.id, eventId));
    if (!existing) throw new Error('Event not found.');

    const now = new Date();
    const [updated] = await db
      .update(events)
      .set({
        status: 'COMPLETED',
        completedAt: now,
        updatedAt: now,
      })
      .where(eq(events.id, eventId))
      .returning();

    if (userId) {
      await logAudit({
        userId,
        action: 'EVENT_COMPLETED',
        module: 'Notifications & Communication',
        tableName: 'events',
        recordId: eventId,
        previousState: existing,
        newState: updated,
        ipAddress,
      });
    }

    return (await this.getEventById(eventId))!;
  }

  /**
   * Deletes an event (only if in DRAFT status).
   */
  public static async deleteEvent(eventId: string, userId?: string, ipAddress?: string): Promise<void> {
    const [existing] = await db.select().from(events).where(eq(events.id, eventId));
    if (!existing) throw new Error('Event not found.');
    if (existing.status !== 'DRAFT') {
      throw new Error('Only draft events can be permanently deleted. Use Cancel Event instead.');
    }

    await db.delete(events).where(eq(events.id, eventId));

    if (userId) {
      await logAudit({
        userId,
        action: 'EVENT_DELETED',
        module: 'Notifications & Communication',
        tableName: 'events',
        recordId: eventId,
        previousState: existing,
        ipAddress,
      });
    }
  }

  /**
   * Submits an employee's RSVP response (ACCEPTED, DECLINED, MAYBE).
   */
  public static async submitRsvp(
    eventId: string,
    employeeId: string,
    input: SubmitRsvpInput,
    userId?: string
  ): Promise<EventInvitationItem> {
    const [ev] = await db.select().from(events).where(eq(events.id, eventId));
    if (!ev) throw new Error('Event not found.');
    if (ev.status === 'CANCELLED' || ev.status === 'COMPLETED') {
      throw new Error(`Cannot submit RSVP for a ${ev.status.toLowerCase()} event.`);
    }

    // Check if registration deadline passed
    if (ev.registrationDeadline && new Date() > new Date(ev.registrationDeadline)) {
      throw new Error('RSVP and registration deadline has passed.');
    }

    const now = new Date();

    const [existingInv] = await db
      .select()
      .from(eventInvitations)
      .where(and(eq(eventInvitations.eventId, eventId), eq(eventInvitations.employeeId, employeeId)));

    let updatedInv: any;

    if (existingInv) {
      const [res] = await db
        .update(eventInvitations)
        .set({
          rsvpStatus: input.rsvpStatus,
          rsvpAt: now,
          rsvpNotes: input.rsvpNotes ? input.rsvpNotes.trim() : null,
          updatedAt: now,
        })
        .where(eq(eventInvitations.id, existingInv.id))
        .returning();
      updatedInv = res;
    } else {
      const [res] = await db
        .insert(eventInvitations)
        .values({
          eventId,
          employeeId,
          userId: userId || null,
          invitationStatus: 'INVITED',
          rsvpStatus: input.rsvpStatus,
          rsvpAt: now,
          rsvpNotes: input.rsvpNotes ? input.rsvpNotes.trim() : null,
        })
        .returning();
      updatedInv = res;
    }

    // Recalculate accepted & declined counts on event
    const [counts] = await db
      .select({
        accepted: sql<number>`count(*) filter (where ${eventInvitations.rsvpStatus} = 'ACCEPTED')`,
        declined: sql<number>`count(*) filter (where ${eventInvitations.rsvpStatus} = 'DECLINED')`,
      })
      .from(eventInvitations)
      .where(eq(eventInvitations.eventId, eventId));

    await db
      .update(events)
      .set({
        totalAcceptedCount: Number(counts?.accepted || 0),
        totalDeclinedCount: Number(counts?.declined || 0),
        updatedAt: now,
      })
      .where(eq(events.id, eventId));

    return {
      id: updatedInv.id,
      eventId: updatedInv.eventId,
      employeeId: updatedInv.employeeId,
      invitationStatus: updatedInv.invitationStatus,
      rsvpStatus: updatedInv.rsvpStatus,
      rsvpAt: safeIsoNullable(updatedInv.rsvpAt),
      rsvpNotes: updatedInv.rsvpNotes,
      notifiedAt: safeIsoNullable(updatedInv.notifiedAt),
      reminderSentAt: safeIsoNullable(updatedInv.reminderSentAt),
      createdAt: safeIso(updatedInv.createdAt),
    };
  }

  /**
   * Registers an employee for an event with capacity limit and waitlisting.
   */
  public static async registerForEvent(
    eventId: string,
    employeeId: string,
    input: RegisterEventInput,
    userId?: string
  ): Promise<EventRegistrationItem> {
    const [ev] = await db.select().from(events).where(eq(events.id, eventId));
    if (!ev) throw new Error('Event not found.');
    if (ev.status === 'CANCELLED' || ev.status === 'COMPLETED') {
      throw new Error(`Cannot register for a ${ev.status.toLowerCase()} event.`);
    }

    if (ev.registrationDeadline && new Date() > new Date(ev.registrationDeadline)) {
      throw new Error('Registration deadline has passed for this event.');
    }

    // Check if already registered
    const [existingReg] = await db
      .select()
      .from(eventRegistrations)
      .where(and(eq(eventRegistrations.eventId, eventId), eq(eventRegistrations.employeeId, employeeId)));

    if (existingReg && existingReg.registrationStatus !== 'CANCELLED') {
      throw new Error('You are already registered for this event.');
    }

    // Determine status based on capacity
    let regStatus: EventRegistrationStatus = 'CONFIRMED';

    if (ev.maxCapacity && ev.maxCapacity > 0) {
      const [confirmedCount] = await db
        .select({ count: sql<number>`count(*)` })
        .from(eventRegistrations)
        .where(
          and(
            eq(eventRegistrations.eventId, eventId),
            eq(eventRegistrations.registrationStatus, 'CONFIRMED')
          )
        );

      if (Number(confirmedCount?.count || 0) >= ev.maxCapacity) {
        regStatus = 'WAITLISTED';
      }
    }

    const ticketCode = this.generateTicketCode();
    const guestCount = ev.allowGuestParticipation ? Math.min(input.guestCount || 0, ev.maxGuestsPerEmployee || 0) : 0;
    const now = new Date();

    let regRecord: any;

    if (existingReg) {
      const [res] = await db
        .update(eventRegistrations)
        .set({
          registrationStatus: regStatus,
          ticketCode,
          guestCount,
          specialRequirements: input.specialRequirements?.trim() || null,
          registeredAt: now,
          cancelledAt: null,
          cancellationReason: null,
        })
        .where(eq(eventRegistrations.id, existingReg.id))
        .returning();
      regRecord = res;
    } else {
      const [res] = await db
        .insert(eventRegistrations)
        .values({
          eventId,
          employeeId,
          userId: userId || null,
          registrationStatus: regStatus,
          ticketCode,
          guestCount,
          specialRequirements: input.specialRequirements?.trim() || null,
          registeredAt: now,
        })
        .returning();
      regRecord = res;
    }

    // Also update RSVP to ACCEPTED in event_invitations
    await this.submitRsvp(eventId, employeeId, { rsvpStatus: 'ACCEPTED' }, userId);

    // Update total registered count
    const [totalReg] = await db
      .select({ count: sql<number>`count(*)` })
      .from(eventRegistrations)
      .where(
        and(
          eq(eventRegistrations.eventId, eventId),
          eq(eventRegistrations.registrationStatus, 'CONFIRMED')
        )
      );

    await db
      .update(events)
      .set({
        totalRegisteredCount: Number(totalReg?.count || 0),
        updatedAt: now,
      })
      .where(eq(events.id, eventId));

    return {
      id: regRecord.id,
      eventId: regRecord.eventId,
      employeeId: regRecord.employeeId,
      registrationStatus: regRecord.registrationStatus,
      ticketCode: regRecord.ticketCode,
      guestCount: regRecord.guestCount,
      specialRequirements: regRecord.specialRequirements,
      registeredAt: safeIso(regRecord.registeredAt),
      cancelledAt: safeIsoNullable(regRecord.cancelledAt),
      cancellationReason: regRecord.cancellationReason,
    };
  }

  /**
   * Cancels registration and automatically promotes the oldest waitlisted employee.
   */
  public static async cancelRegistration(
    eventId: string,
    employeeId: string,
    cancellationReason?: string
  ): Promise<EventRegistrationItem> {
    const [reg] = await db
      .select()
      .from(eventRegistrations)
      .where(and(eq(eventRegistrations.eventId, eventId), eq(eventRegistrations.employeeId, employeeId)));

    if (!reg) throw new Error('Registration not found.');
    if (reg.registrationStatus === 'CANCELLED') {
      throw new Error('Registration is already cancelled.');
    }

    const wasConfirmed = reg.registrationStatus === 'CONFIRMED';
    const now = new Date();

    const [updated] = await db
      .update(eventRegistrations)
      .set({
        registrationStatus: 'CANCELLED',
        cancelledAt: now,
        cancellationReason: cancellationReason?.trim() || 'Cancelled by employee.',
      })
      .where(eq(eventRegistrations.id, reg.id))
      .returning();

    // Auto-promote oldest waitlisted registration if capacity was freed
    if (wasConfirmed) {
      const [oldestWaitlisted] = await db
        .select()
        .from(eventRegistrations)
        .where(
          and(
            eq(eventRegistrations.eventId, eventId),
            eq(eventRegistrations.registrationStatus, 'WAITLISTED')
          )
        )
        .orderBy(asc(eventRegistrations.registeredAt))
        .limit(1);

      if (oldestWaitlisted) {
        await db
          .update(eventRegistrations)
          .set({ registrationStatus: 'CONFIRMED' })
          .where(eq(eventRegistrations.id, oldestWaitlisted.id));

        // Notify promoted employee
        const [ev] = await db.select().from(events).where(eq(events.id, eventId));
        if (ev) {
          try {
            await NotificationService.emitEvent({
              type: 'EVENT_WAITLIST_PROMOTED',
              title: `Registration Confirmed: ${ev.title}`,
              message: `A seat became available! Your registration for ${ev.title} has been promoted from the waitlist to confirmed. Pass code: ${oldestWaitlisted.ticketCode}.`,
              category: 'GENERAL',
              priority: 'HIGH',
              sourceModule: 'COMMUNICATION_EVENTS',
              actionUrl: `/notifications?tab=events&eventId=${ev.id}`,
              companyId: ev.companyId || undefined,
              idempotencyKey: `EVENT_PROMOTED_${eventId}_${oldestWaitlisted.employeeId}`,
              recipient: {
                employeeId: oldestWaitlisted.employeeId,
                userId: oldestWaitlisted.userId || undefined,
              },
            } as any);
          } catch (notifErr) {
            console.warn('[EventService] Failed to emit promotion notification:', notifErr);
          }
        }
      }
    }

    // Update total registered count
    const [totalReg] = await db
      .select({ count: sql<number>`count(*)` })
      .from(eventRegistrations)
      .where(
        and(
          eq(eventRegistrations.eventId, eventId),
          eq(eventRegistrations.registrationStatus, 'CONFIRMED')
        )
      );

    await db
      .update(events)
      .set({
        totalRegisteredCount: Number(totalReg?.count || 0),
        updatedAt: now,
      })
      .where(eq(events.id, eventId));

    return {
      id: updated.id,
      eventId: updated.eventId,
      employeeId: updated.employeeId,
      registrationStatus: updated.registrationStatus,
      ticketCode: updated.ticketCode,
      guestCount: updated.guestCount,
      specialRequirements: updated.specialRequirements,
      registeredAt: safeIso(updated.registeredAt),
      cancelledAt: safeIsoNullable(updated.cancelledAt),
      cancellationReason: updated.cancellationReason,
    };
  }

  /**
   * Records attendance for an employee (Manual Check-in).
   */
  public static async recordAttendance(
    eventId: string,
    input: RecordAttendanceInput,
    userId?: string
  ): Promise<EventAttendanceItem> {
    const [ev] = await db.select().from(events).where(eq(events.id, eventId));
    if (!ev) throw new Error('Event not found.');

    const now = new Date();

    const [existing] = await db
      .select()
      .from(eventAttendance)
      .where(and(eq(eventAttendance.eventId, eventId), eq(eventAttendance.employeeId, input.employeeId)));

    let attRecord: any;

    if (existing) {
      const [res] = await db
        .update(eventAttendance)
        .set({
          attendanceStatus: input.attendanceStatus,
          checkInMethod: input.checkInMethod || 'MANUAL',
          checkInTime: now,
          markedByUserId: userId || null,
          notes: input.notes ? input.notes.trim() : null,
        })
        .where(eq(eventAttendance.id, existing.id))
        .returning();
      attRecord = res;
    } else {
      const [res] = await db
        .insert(eventAttendance)
        .values({
          eventId,
          employeeId: input.employeeId,
          attendanceStatus: input.attendanceStatus,
          checkInMethod: input.checkInMethod || 'MANUAL',
          checkInTime: now,
          markedByUserId: userId || null,
          notes: input.notes ? input.notes.trim() : null,
        })
        .returning();
      attRecord = res;
    }

    // Update total attended count
    const [attendedCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(eventAttendance)
      .where(
        and(
          eq(eventAttendance.eventId, eventId),
          eq(eventAttendance.attendanceStatus, 'PRESENT')
        )
      );

    await db
      .update(events)
      .set({
        totalAttendedCount: Number(attendedCount?.count || 0),
        updatedAt: now,
      })
      .where(eq(events.id, eventId));

    return {
      id: attRecord.id,
      eventId: attRecord.eventId,
      employeeId: attRecord.employeeId,
      attendanceStatus: attRecord.attendanceStatus,
      checkInMethod: attRecord.checkInMethod,
      checkInTime: safeIso(attRecord.checkInTime),
      markedByUserId: attRecord.markedByUserId,
      notes: attRecord.notes,
    };
  }

  /**
   * Bulk marks attendance from employee IDs list.
   */
  public static async bulkRecordAttendance(
    eventId: string,
    input: BulkAttendanceInput,
    userId?: string
  ): Promise<{ updatedCount: number }> {
    let count = 0;
    for (const record of input.attendanceRecords) {
      await this.recordAttendance(
        eventId,
        {
          employeeId: record.employeeId,
          attendanceStatus: record.attendanceStatus,
          checkInMethod: 'BULK_UPLOAD',
          notes: record.notes,
        },
        userId
      );
      count++;
    }
    return { updatedCount: count };
  }

  /**
   * QR Code / Ticket Code Check-in Verification.
   */
  public static async checkInByQrCode(
    eventId: string,
    input: QrCheckInInput,
    userId?: string
  ): Promise<{ success: boolean; employeeName: string; employeeCode: string; checkInTime: string }> {
    const [ev] = await db.select().from(events).where(eq(events.id, eventId));
    if (!ev) throw new Error('Event not found.');

    let targetEmployeeId = input.employeeId;

    if (input.ticketCode) {
      const [reg] = await db
        .select()
        .from(eventRegistrations)
        .where(
          and(
            eq(eventRegistrations.eventId, eventId),
            eq(eventRegistrations.ticketCode, input.ticketCode.trim().toUpperCase())
          )
        );

      if (!reg) {
        throw new Error('Invalid ticket pass code for this event.');
      }
      if (reg.registrationStatus !== 'CONFIRMED') {
        throw new Error(`Cannot check in. Registration status is ${reg.registrationStatus}.`);
      }
      targetEmployeeId = reg.employeeId;
    }

    if (!targetEmployeeId) {
      throw new Error('Employee ID or Ticket Code is required for check-in.');
    }

    // Check if already checked in
    const [existingAtt] = await db
      .select()
      .from(eventAttendance)
      .where(and(eq(eventAttendance.eventId, eventId), eq(eventAttendance.employeeId, targetEmployeeId)));

    if (existingAtt && existingAtt.attendanceStatus === 'PRESENT') {
      throw new Error(`Employee is already checked in (Check-in time: ${new Date(existingAtt.checkInTime).toLocaleTimeString()}).`);
    }

    const [emp] = await db
      .select({
        id: employees.id,
        name: sql<string>`concat(${employees.firstName}, ' ', ${employees.lastName})`,
        code: employees.employeeId,
      })
      .from(employees)
      .where(eq(employees.id, targetEmployeeId));

    if (!emp) throw new Error('Employee record not found.');

    const res = await this.recordAttendance(
      eventId,
      {
        employeeId: targetEmployeeId,
        attendanceStatus: 'PRESENT',
        checkInMethod: 'QR_CODE',
        notes: `QR Check-in verified ticket: ${input.ticketCode || 'N/A'}`,
      },
      userId
    );

    return {
      success: true,
      employeeName: emp.name,
      employeeCode: emp.code,
      checkInTime: res.checkInTime || new Date().toISOString(),
    };
  }

  /**
   * Submits post-event feedback.
   */
  public static async submitFeedback(
    eventId: string,
    employeeId: string,
    input: SubmitFeedbackInput
  ): Promise<EventFeedbackItem> {
    const [ev] = await db.select().from(events).where(eq(events.id, eventId));
    if (!ev) throw new Error('Event not found.');
    if (!ev.feedbackEnabled) {
      throw new Error('Feedback collection is not enabled for this event.');
    }

    const isAnonymous = input.isAnonymous ?? true;

    const [feedback] = await db
      .insert(eventFeedback)
      .values({
        eventId,
        employeeId: isAnonymous ? null : employeeId,
        isAnonymous,
        overallRating: Math.min(5, Math.max(1, input.overallRating)),
        organizationRating: Math.min(5, Math.max(1, input.organizationRating)),
        venueRating: Math.min(5, Math.max(1, input.venueRating)),
        contentRating: Math.min(5, Math.max(1, input.contentRating)),
        suggestions: input.suggestions?.trim() || null,
        comments: input.comments?.trim() || null,
      })
      .returning();

    return {
      id: feedback.id,
      eventId: feedback.eventId,
      employeeId: feedback.employeeId,
      isAnonymous: feedback.isAnonymous,
      overallRating: feedback.overallRating,
      organizationRating: feedback.organizationRating,
      venueRating: feedback.venueRating,
      contentRating: feedback.contentRating,
      suggestions: feedback.suggestions,
      comments: feedback.comments,
      createdAt: safeIso(feedback.createdAt),
    };
  }

  /**
   * Fetches event by ID, optionally populated with logged-in employee's personal state.
   */
  public static async getEventById(eventId: string, currentEmployeeId?: string): Promise<EventItem | null> {
    const [ev] = await db
      .select({
        event: events,
        deptName: departments.departmentName,
        companyName: companies.companyName,
      })
      .from(events)
      .leftJoin(departments, eq(events.organizerDepartmentId, departments.id))
      .leftJoin(companies, eq(events.companyId, companies.id))
      .where(eq(events.id, eventId));

    if (!ev) return null;

    // Waiting list count & remaining capacity
    const [waitlist] = await db
      .select({ count: sql<number>`count(*)` })
      .from(eventRegistrations)
      .where(
        and(
          eq(eventRegistrations.eventId, eventId),
          eq(eventRegistrations.registrationStatus, 'WAITLISTED')
        )
      );

    const remainingCapacity =
      ev.event.maxCapacity && ev.event.maxCapacity > 0
        ? Math.max(0, ev.event.maxCapacity - ev.event.totalRegisteredCount)
        : null;

    let myInvitation: EventInvitationItem | null = null;
    let myRegistration: EventRegistrationItem | null = null;
    let myAttendance: EventAttendanceItem | null = null;
    let myFeedback: EventFeedbackItem | null = null;

    if (currentEmployeeId) {
      const [inv] = await db
        .select()
        .from(eventInvitations)
        .where(and(eq(eventInvitations.eventId, eventId), eq(eventInvitations.employeeId, currentEmployeeId)));
      if (inv) {
        myInvitation = {
          id: inv.id,
          eventId: inv.eventId,
          employeeId: inv.employeeId,
          invitationStatus: inv.invitationStatus as any,
          rsvpStatus: inv.rsvpStatus as any,
          rsvpAt: safeIsoNullable(inv.rsvpAt),
          rsvpNotes: inv.rsvpNotes,
          notifiedAt: safeIsoNullable(inv.notifiedAt),
          reminderSentAt: safeIsoNullable(inv.reminderSentAt),
          createdAt: safeIso(inv.createdAt),
        };
      }

      const [reg] = await db
        .select()
        .from(eventRegistrations)
        .where(and(eq(eventRegistrations.eventId, eventId), eq(eventRegistrations.employeeId, currentEmployeeId)));
      if (reg) {
        myRegistration = {
          id: reg.id,
          eventId: reg.eventId,
          employeeId: reg.employeeId,
          registrationStatus: reg.registrationStatus as any,
          ticketCode: reg.ticketCode,
          guestCount: reg.guestCount,
          specialRequirements: reg.specialRequirements,
          registeredAt: safeIso(reg.registeredAt),
          cancelledAt: safeIsoNullable(reg.cancelledAt),
          cancellationReason: reg.cancellationReason,
        };
      }

      const [att] = await db
        .select()
        .from(eventAttendance)
        .where(and(eq(eventAttendance.eventId, eventId), eq(eventAttendance.employeeId, currentEmployeeId)));
      if (att) {
        myAttendance = {
          id: att.id,
          eventId: att.eventId,
          employeeId: att.employeeId,
          attendanceStatus: att.attendanceStatus as any,
          checkInMethod: att.checkInMethod as any,
          checkInTime: safeIso(att.checkInTime),
          markedByUserId: att.markedByUserId,
          notes: att.notes,
        };
      }

      const [fb] = await db
        .select()
        .from(eventFeedback)
        .where(and(eq(eventFeedback.eventId, eventId), eq(eventFeedback.employeeId, currentEmployeeId)));
      if (fb) {
        myFeedback = {
          id: fb.id,
          eventId: fb.eventId,
          employeeId: fb.employeeId,
          isAnonymous: fb.isAnonymous,
          overallRating: fb.overallRating,
          organizationRating: fb.organizationRating,
          venueRating: fb.venueRating,
          contentRating: fb.contentRating,
          suggestions: fb.suggestions,
          comments: fb.comments,
          createdAt: safeIso(fb.createdAt),
        };
      }
    }

    return {
      id: ev.event.id,
      companyId: ev.event.companyId,
      companyName: ev.companyName,
      title: ev.event.title,
      category: ev.event.category as EventCategory,
      description: ev.event.description,
      objectives: ev.event.objectives,
      eventDate: String(ev.event.eventDate),
      startTime: ev.event.startTime,
      endTime: ev.event.endTime,
      eventType: ev.event.eventType as EventType,
      venue: ev.event.venue,
      meetingPlatform: ev.event.meetingPlatform,
      meetingLink: ev.event.meetingLink,
      organizerDepartmentId: ev.event.organizerDepartmentId,
      organizerDepartmentName: ev.deptName,
      contactPersonName: ev.event.contactPersonName,
      contactDetails: ev.event.contactDetails,
      targetType: ev.event.targetType as EventTargetType,
      targetCompanies: parseJsonArrayNullable(ev.event.targetCompanies),
      targetLocations: parseJsonArrayNullable(ev.event.targetLocations),
      targetDepartments: parseJsonArrayNullable(ev.event.targetDepartments),
      targetSections: parseJsonArrayNullable(ev.event.targetSections),
      targetDesignations: parseJsonArrayNullable(ev.event.targetDesignations),
      targetEmployeeIds: parseJsonArrayNullable(ev.event.targetEmployeeIds),
      isRegistrationRequired: ev.event.isRegistrationRequired,
      registrationDeadline: safeIsoNullable(ev.event.registrationDeadline),
      maxCapacity: ev.event.maxCapacity,
      allowGuestParticipation: ev.event.allowGuestParticipation,
      maxGuestsPerEmployee: ev.event.maxGuestsPerEmployee,
      attachments: ev.event.attachments as any,
      bannerUrl: ev.event.bannerUrl,
      status: ev.event.status as EventStatus,
      cancellationReason: ev.event.cancellationReason,
      feedbackEnabled: ev.event.feedbackEnabled,
      totalInvitedCount: ev.event.totalInvitedCount,
      totalAcceptedCount: ev.event.totalAcceptedCount,
      totalDeclinedCount: ev.event.totalDeclinedCount,
      totalRegisteredCount: ev.event.totalRegisteredCount,
      totalAttendedCount: ev.event.totalAttendedCount,
      waitingListCount: Number(waitlist?.count || 0),
      remainingCapacity,
      myInvitation,
      myRegistration,
      myAttendance,
      myFeedback,
      publishedAt: safeIsoNullable(ev.event.publishedAt),
      cancelledAt: safeIsoNullable(ev.event.cancelledAt),
      completedAt: safeIsoNullable(ev.event.completedAt),
      createdAt: safeIso(ev.event.createdAt),
      updatedAt: safeIso(ev.event.updatedAt),
    };
  }

  /**
   * Returns list of events matching filters.
   */
  public static async getEvents(filters: {
    companyId?: string | null;
    category?: string;
    eventType?: string;
    status?: string;
    departmentId?: string;
    search?: string;
    startDate?: string;
    endDate?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ events: EventItem[]; total: number }> {
    await this.autoProcessLifecycle();

    const conditions: any[] = [];

    if (filters.companyId) {
      conditions.push(or(eq(events.companyId, filters.companyId), isNull(events.companyId)));
    }
    if (filters.category && filters.category !== 'ALL') {
      conditions.push(eq(events.category, filters.category));
    }
    if (filters.eventType && filters.eventType !== 'ALL') {
      conditions.push(eq(events.eventType, filters.eventType));
    }
    if (filters.status && filters.status !== 'ALL') {
      conditions.push(eq(events.status, filters.status));
    }
    if (filters.departmentId && filters.departmentId !== 'ALL') {
      conditions.push(eq(events.organizerDepartmentId, filters.departmentId));
    }
    if (filters.startDate) {
      conditions.push(gte(events.eventDate, filters.startDate as any));
    }
    if (filters.endDate) {
      conditions.push(lte(events.eventDate, filters.endDate as any));
    }
    if (filters.search && filters.search.trim()) {
      const q = `%${filters.search.trim()}%`;
      conditions.push(
        or(
          sql`${events.title} ILIKE ${q}`,
          sql`${events.description} ILIKE ${q}`,
          sql`${events.venue} ILIKE ${q}`,
          sql`${events.contactPersonName} ILIKE ${q}`
        )
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [countRes] = await db
      .select({ count: sql<number>`count(*)` })
      .from(events)
      .where(whereClause);

    const total = Number(countRes?.count || 0);

    const records = await db
      .select({
        event: events,
        deptName: departments.departmentName,
        companyName: companies.companyName,
      })
      .from(events)
      .leftJoin(departments, eq(events.organizerDepartmentId, departments.id))
      .leftJoin(companies, eq(events.companyId, companies.id))
      .where(whereClause)
      .orderBy(desc(events.eventDate), desc(events.startTime))
      .limit(filters.limit || 100)
      .offset(filters.offset || 0);

    const list: EventItem[] = records.map((r) => ({
      id: r.event.id,
      companyId: r.event.companyId,
      companyName: r.companyName,
      title: r.event.title,
      category: r.event.category as EventCategory,
      description: r.event.description,
      objectives: r.event.objectives,
      eventDate: String(r.event.eventDate),
      startTime: r.event.startTime,
      endTime: r.event.endTime,
      eventType: r.event.eventType as EventType,
      venue: r.event.venue,
      meetingPlatform: r.event.meetingPlatform,
      meetingLink: r.event.meetingLink,
      organizerDepartmentId: r.event.organizerDepartmentId,
      organizerDepartmentName: r.deptName,
      contactPersonName: r.event.contactPersonName,
      contactDetails: r.event.contactDetails,
      targetType: r.event.targetType as EventTargetType,
      targetCompanies: parseJsonArrayNullable(r.event.targetCompanies),
      targetLocations: parseJsonArrayNullable(r.event.targetLocations),
      targetDepartments: parseJsonArrayNullable(r.event.targetDepartments),
      targetSections: parseJsonArrayNullable(r.event.targetSections),
      targetDesignations: parseJsonArrayNullable(r.event.targetDesignations),
      targetEmployeeIds: parseJsonArrayNullable(r.event.targetEmployeeIds),
      isRegistrationRequired: r.event.isRegistrationRequired,
      registrationDeadline: safeIsoNullable(r.event.registrationDeadline),
      maxCapacity: r.event.maxCapacity,
      allowGuestParticipation: r.event.allowGuestParticipation,
      maxGuestsPerEmployee: r.event.maxGuestsPerEmployee,
      attachments: r.event.attachments as any,
      bannerUrl: r.event.bannerUrl,
      status: r.event.status as EventStatus,
      cancellationReason: r.event.cancellationReason,
      feedbackEnabled: r.event.feedbackEnabled,
      totalInvitedCount: r.event.totalInvitedCount,
      totalAcceptedCount: r.event.totalAcceptedCount,
      totalDeclinedCount: r.event.totalDeclinedCount,
      totalRegisteredCount: r.event.totalRegisteredCount,
      totalAttendedCount: r.event.totalAttendedCount,
      remainingCapacity:
        r.event.maxCapacity && r.event.maxCapacity > 0
          ? Math.max(0, r.event.maxCapacity - r.event.totalRegisteredCount)
          : null,
      publishedAt: safeIsoNullable(r.event.publishedAt),
      cancelledAt: safeIsoNullable(r.event.cancelledAt),
      completedAt: safeIsoNullable(r.event.completedAt),
      createdAt: safeIso(r.event.createdAt),
      updatedAt: safeIso(r.event.updatedAt),
    }));

    return { events: list, total };
  }

  /**
   * Fetches events intended for the current employee (ESS view).
   */
  public static async getMyEvents(
    employeeId: string,
    filters?: { tab?: string; category?: string; search?: string }
  ): Promise<{ events: EventItem[] }> {
    await this.autoProcessLifecycle();

    // Query event_invitations for employee
    const myInvitedEventIds = await db
      .select({ eventId: eventInvitations.eventId })
      .from(eventInvitations)
      .where(eq(eventInvitations.employeeId, employeeId));

    const invitedIds = myInvitedEventIds.map((i) => i.eventId);

    if (invitedIds.length === 0) {
      return { events: [] };
    }

    const conditions: any[] = [
      inArray(events.id, invitedIds),
      or(
        eq(events.status, 'PUBLISHED'),
        eq(events.status, 'ACTIVE'),
        eq(events.status, 'COMPLETED'),
        eq(events.status, 'CANCELLED')
      ),
    ];

    if (filters?.category && filters.category !== 'ALL') {
      conditions.push(eq(events.category, filters.category));
    }

    if (filters?.search?.trim()) {
      const q = `%${filters.search.trim()}%`;
      conditions.push(
        or(
          sql`${events.title} ILIKE ${q}`,
          sql`${events.description} ILIKE ${q}`,
          sql`${events.venue} ILIKE ${q}`
        )
      );
    }

    const records = await db
      .select({
        event: events,
        deptName: departments.departmentName,
      })
      .from(events)
      .leftJoin(departments, eq(events.organizerDepartmentId, departments.id))
      .where(and(...conditions))
      .orderBy(asc(events.eventDate), asc(events.startTime));

    const items: EventItem[] = [];
    for (const r of records) {
      const item = await this.getEventById(r.event.id, employeeId);
      if (item) {
        // Tab-specific filtering
        if (filters?.tab === 'invitations' && item.myInvitation?.rsvpStatus !== 'PENDING') {
          continue;
        }
        if (filters?.tab === 'attending' && item.myInvitation?.rsvpStatus !== 'ACCEPTED') {
          continue;
        }
        if (filters?.tab === 'declined' && item.myInvitation?.rsvpStatus !== 'DECLINED') {
          continue;
        }
        if (filters?.tab === 'registration' && !item.isRegistrationRequired) {
          continue;
        }
        if (filters?.tab === 'past' && item.status !== 'COMPLETED' && item.eventDate >= new Date().toISOString().slice(0, 10)) {
          continue;
        }
        items.push(item);
      }
    }

    return { events: items };
  }

  /**
   * Fetches attendee roster, registrations, and feedback for an event.
   */
  public static async getEventRoster(eventId: string): Promise<{
    invitations: EventInvitationItem[];
    registrations: EventRegistrationItem[];
    attendance: EventAttendanceItem[];
    feedback: EventFeedbackItem[];
  }> {
    const invRecords = await db
      .select({
        inv: eventInvitations,
        empName: sql<string>`concat(${employees.firstName}, ' ', ${employees.lastName})`,
        empCode: employees.employeeId,
        deptName: departments.departmentName,
      })
      .from(eventInvitations)
      .innerJoin(employees, eq(eventInvitations.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(eq(eventInvitations.eventId, eventId))
      .orderBy(asc(employees.firstName));

    const regRecords = await db
      .select({
        reg: eventRegistrations,
        empName: sql<string>`concat(${employees.firstName}, ' ', ${employees.lastName})`,
        empCode: employees.employeeId,
        deptName: departments.departmentName,
      })
      .from(eventRegistrations)
      .innerJoin(employees, eq(eventRegistrations.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(eq(eventRegistrations.eventId, eventId))
      .orderBy(asc(eventRegistrations.registeredAt));

    const attRecords = await db
      .select({
        att: eventAttendance,
        empName: sql<string>`concat(${employees.firstName}, ' ', ${employees.lastName})`,
        empCode: employees.employeeId,
        deptName: departments.departmentName,
        markerName: sql<string>`concat(${users.firstName}, ' ', ${users.lastName})`,
      })
      .from(eventAttendance)
      .innerJoin(employees, eq(eventAttendance.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(users, eq(eventAttendance.markedByUserId, users.id))
      .where(eq(eventAttendance.eventId, eventId));

    const fbRecords = await db
      .select({
        fb: eventFeedback,
        empName: sql<string>`concat(${employees.firstName}, ' ', ${employees.lastName})`,
      })
      .from(eventFeedback)
      .leftJoin(employees, eq(eventFeedback.employeeId, employees.id))
      .where(eq(eventFeedback.eventId, eventId))
      .orderBy(desc(eventFeedback.createdAt));

    return {
      invitations: invRecords.map((r) => ({
        id: r.inv.id,
        eventId: r.inv.eventId,
        employeeId: r.inv.employeeId,
        employeeName: r.empName,
        employeeCode: r.empCode,
        departmentName: r.deptName,
        invitationStatus: r.inv.invitationStatus as any,
        rsvpStatus: r.inv.rsvpStatus as any,
        rsvpAt: safeIsoNullable(r.inv.rsvpAt),
        rsvpNotes: r.inv.rsvpNotes,
        notifiedAt: safeIsoNullable(r.inv.notifiedAt),
        reminderSentAt: safeIsoNullable(r.inv.reminderSentAt),
        createdAt: safeIso(r.inv.createdAt),
      })),
      registrations: regRecords.map((r) => ({
        id: r.reg.id,
        eventId: r.reg.eventId,
        employeeId: r.reg.employeeId,
        employeeName: r.empName,
        employeeCode: r.empCode,
        departmentName: r.deptName,
        registrationStatus: r.reg.registrationStatus as any,
        ticketCode: r.reg.ticketCode,
        guestCount: r.reg.guestCount,
        specialRequirements: r.reg.specialRequirements,
        registeredAt: safeIso(r.reg.registeredAt),
        cancelledAt: safeIsoNullable(r.reg.cancelledAt),
        cancellationReason: r.reg.cancellationReason,
      })),
      attendance: attRecords.map((r) => ({
        id: r.att.id,
        eventId: r.att.eventId,
        employeeId: r.att.employeeId,
        employeeName: r.empName,
        employeeCode: r.empCode,
        departmentName: r.deptName,
        attendanceStatus: r.att.attendanceStatus as any,
        checkInMethod: r.att.checkInMethod as any,
        checkInTime: safeIso(r.att.checkInTime),
        markedByUserId: r.att.markedByUserId,
        markedByName: r.markerName,
        notes: r.att.notes,
      })),
      feedback: fbRecords.map((r) => ({
        id: r.fb.id,
        eventId: r.fb.eventId,
        employeeId: r.fb.employeeId,
        employeeName: r.fb.isAnonymous ? 'Anonymous' : r.empName,
        isAnonymous: r.fb.isAnonymous,
        overallRating: r.fb.overallRating,
        organizationRating: r.fb.organizationRating,
        venueRating: r.fb.venueRating,
        contentRating: r.fb.contentRating,
        suggestions: r.fb.suggestions,
        comments: r.fb.comments,
        createdAt: safeIso(r.fb.createdAt),
      })),
    };
  }

  /**
   * Generates formatted Excel workbook (.xlsx) for events.
   */
  public static async exportEventsToExcel(filters: { companyId?: string | null; status?: string; category?: string }): Promise<Buffer> {
    const { events: eventList } = await this.getEvents({ ...filters, limit: 1000 });
    const stats = await this.getStats(filters.companyId);

    const wb = XLSX.utils.book_new();

    // Sheet 1: Executive Summary
    const summaryData: any[][] = [
      ['EVENTS & INVITATIONS EXECUTIVE SUMMARY'],
      [],
      ['Metric', 'Value'],
      ['Total Company Events', stats.totalEvents],
      ['Draft Events', stats.draftCount],
      ['Upcoming / Scheduled', stats.upcomingCount],
      ['Active / In Progress', stats.activeCount],
      ['Completed Events', stats.completedCount],
      ['Cancelled Events', stats.cancelledCount],
      ['Total Invitations Dispatched', stats.totalInvitations],
      ['Accepted RSVPs', stats.totalAccepted],
      ['Declined RSVPs', stats.totalDeclined],
      ['Pending RSVPs', stats.totalPending],
      ['Total Confirmed Registrations', stats.totalRegistrations],
      ['Total Verified Attendance', stats.totalAttendance],
    ];
    const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Executive Summary');

    // Sheet 2: Event Register
    const registerData: any[][] = [
      [
        'Title',
        'Category',
        'Type',
        'Event Date',
        'Start Time',
        'End Time',
        'Venue / Link',
        'Organizer Dept',
        'Status',
        'Invited',
        'Accepted',
        'Registered',
        'Attended',
      ],
    ];

    for (const ev of eventList) {
      registerData.push([
        ev.title,
        ev.category.replace(/_/g, ' '),
        ev.eventType,
        ev.eventDate,
        ev.startTime,
        ev.endTime,
        ev.venue || ev.meetingPlatform || 'Online',
        ev.organizerDepartmentName || 'HR Team',
        ev.status,
        ev.totalInvitedCount,
        ev.totalAcceptedCount,
        ev.totalRegisteredCount,
        ev.totalAttendedCount,
      ]);
    }
    const wsRegister = XLSX.utils.aoa_to_sheet(registerData);
    XLSX.utils.book_append_sheet(wb, wsRegister, 'Event Register');

    return await XLSX.writeBuffer(wb);
  }
}
