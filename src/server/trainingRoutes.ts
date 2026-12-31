import { Router } from 'express';
import { db } from '../db/index.ts';
import { isEmployeeProfileLocked } from '../utils/employeeProfileLock.ts';
import {
  trainingPrograms,
  trainingProviders,
  trainingTrainers,
  trainingSessions,
  trainingNeeds,
  trainingRequests,
  trainingParticipants,
  trainingAttendance,
  trainingCosts,
  trainingEvaluations,
  trainingCertifications,
  skillsMaster,
  employeeSkillAssessments,
  individualDevelopmentPlans,
  idpActivities,
  trainingSettings,
  employees,
  companies,
  departments,
  locations,
  grades,
  jobPositions,
  competencyLibrary,
  leaveApplications,
  users,
} from '../db/schema.ts';
import { eq, and, desc, sql, inArray, gte, lte, or, ilike } from 'drizzle-orm';
import { type AuthRequest } from '../middleware/auth.ts';
import { logAudit } from '../middleware/audit.ts';
import { QuizService } from './services/quizService.ts';
import {
  isDuplicateParticipantError,
  isValidUuid,
  normalizeParticipantRecord,
} from '../utils/trainingEnrollmentHelper.ts';
import { parseDateToDb } from '../utils/dateUtils.ts';
import { resolveAttendanceStatusAndPct } from '../utils/trainingAttendanceHelper.ts';
import {
  encodeKeyTakeaways,
  isDuplicateEvaluationError,
  normalizeEvaluationRecord,
  parseStrictRating,
} from '../utils/trainingEvaluationHelper.ts';

export const trainingRouter = Router();

// ==========================================
// 1. DASHBOARD & SUMMARY METRICS
// ==========================================
trainingRouter.get('/dashboard/stats', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;

    const compCondition = companyId ? eq(trainingPrograms.companyId, companyId) : undefined;
    const sessionCompCondition = companyId ? eq(trainingSessions.companyId, companyId) : undefined;

    const [progCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(trainingPrograms)
      .where(compCondition);

    const [sessionCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(trainingSessions)
      .where(sessionCompCondition);

    const [upcomingSessions] = await db
      .select({ count: sql<number>`count(*)` })
      .from(trainingSessions)
      .where(
        sessionCompCondition
          ? and(sessionCompCondition, or(eq(trainingSessions.status, 'SCHEDULED'), eq(trainingSessions.status, 'OPEN')))
          : or(eq(trainingSessions.status, 'SCHEDULED'), eq(trainingSessions.status, 'OPEN'))
      );

    const [trainedParticipants] = await db
      .select({ count: sql<number>`count(distinct ${trainingParticipants.employeeId})` })
      .from(trainingParticipants)
      .where(eq(trainingParticipants.completionStatus, 'COMPLETED'));

    const [totalHours] = await db
      .select({ total: sql<string>`coalesce(sum(${trainingSessions.totalDurationHours}), 0)` })
      .from(trainingSessions)
      .where(sessionCompCondition ? and(sessionCompCondition, eq(trainingSessions.status, 'COMPLETED')) : eq(trainingSessions.status, 'COMPLETED'));

    const [totalCost] = await db
      .select({ total: sql<string>`coalesce(sum(${trainingCosts.amount}), 0)` })
      .from(trainingCosts);

    const [pendingRequests] = await db
      .select({ count: sql<number>`count(*)` })
      .from(trainingRequests)
      .where(companyId ? and(eq(trainingRequests.companyId, companyId), eq(trainingRequests.approvalStatus, 'SUBMITTED')) : eq(trainingRequests.approvalStatus, 'SUBMITTED'));

    const [openNeeds] = await db
      .select({ count: sql<number>`count(*)` })
      .from(trainingNeeds)
      .where(companyId ? and(eq(trainingNeeds.companyId, companyId), eq(trainingNeeds.status, 'IDENTIFIED')) : eq(trainingNeeds.status, 'IDENTIFIED'));

    const [activeCerts] = await db
      .select({ count: sql<number>`count(*)` })
      .from(trainingCertifications)
      .where(companyId ? and(eq(trainingCertifications.companyId, companyId), eq(trainingCertifications.status, 'ACTIVE')) : eq(trainingCertifications.status, 'ACTIVE'));

    const [expiringCerts] = await db
      .select({ count: sql<number>`count(*)` })
      .from(trainingCertifications)
      .where(companyId ? and(eq(trainingCertifications.companyId, companyId), eq(trainingCertifications.status, 'EXPIRING')) : eq(trainingCertifications.status, 'EXPIRING'));

    const [activeIdps] = await db
      .select({ count: sql<number>`count(*)` })
      .from(individualDevelopmentPlans)
      .where(companyId ? and(eq(individualDevelopmentPlans.companyId, companyId), eq(individualDevelopmentPlans.status, 'ACTIVE')) : eq(individualDevelopmentPlans.status, 'ACTIVE'));

    res.json({
      programsCount: Number(progCount?.count || 0),
      sessionsCount: Number(sessionCount?.count || 0),
      upcomingSessionsCount: Number(upcomingSessions?.count || 0),
      trainedEmployeesCount: Number(trainedParticipants?.count || 0),
      totalTrainingHours: Number(totalHours?.total || 0),
      totalTrainingCost: Number(totalCost?.total || 0),
      pendingRequestsCount: Number(pendingRequests?.count || 0),
      openNeedsCount: Number(openNeeds?.count || 0),
      activeCertificationsCount: Number(activeCerts?.count || 0),
      expiringCertificationsCount: Number(expiringCerts?.count || 0),
      activeIdpsCount: Number(activeIdps?.count || 0),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 2. TRAINING PROGRAMS MASTER
// ==========================================
trainingRouter.get('/programs', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const category = req.query.category as string;
    const trainingType = req.query.trainingType as string;
    const search = req.query.search as string;

    const conditions: any[] = [];
    if (companyId) conditions.push(eq(trainingPrograms.companyId, companyId));
    if (category) conditions.push(eq(trainingPrograms.category, category));
    if (trainingType) conditions.push(eq(trainingPrograms.trainingType, trainingType));
    if (search) {
      conditions.push(
        or(
          ilike(trainingPrograms.programName, `%${search}%`),
          ilike(trainingPrograms.programCode, `%${search}%`),
          ilike(trainingPrograms.category, `%${search}%`)
        )
      );
    }

    const programs = await db
      .select({
        id: trainingPrograms.id,
        companyId: trainingPrograms.companyId,
        programCode: trainingPrograms.programCode,
        programName: trainingPrograms.programName,
        category: trainingPrograms.category,
        trainingType: trainingPrograms.trainingType,
        deliveryMethod: trainingPrograms.deliveryMethod,
        durationHours: trainingPrograms.durationHours,
        description: trainingPrograms.description,
        objectives: trainingPrograms.objectives,
        learningOutcomes: trainingPrograms.learningOutcomes,
        targetAudience: trainingPrograms.targetAudience,
        applicableGradeId: trainingPrograms.applicableGradeId,
        applicableDepartmentId: trainingPrograms.applicableDepartmentId,
        applicableCategoryId: trainingPrograms.applicableCategoryId,
        competencyId: trainingPrograms.competencyId,
        isCertificationApplicable: trainingPrograms.isCertificationApplicable,
        validityMonths: trainingPrograms.validityMonths,
        isActive: trainingPrograms.isActive,
        status: trainingPrograms.status,
        remarks: trainingPrograms.remarks,
        createdAt: trainingPrograms.createdAt,
        departmentName: departments.departmentName,
        competencyName: competencyLibrary.competencyName,
      })
      .from(trainingPrograms)
      .leftJoin(departments, eq(trainingPrograms.applicableDepartmentId, departments.id))
      .leftJoin(competencyLibrary, eq(trainingPrograms.competencyId, competencyLibrary.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(trainingPrograms.createdAt));

    res.json(programs);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

trainingRouter.post('/programs', async (req: AuthRequest, res) => {
  try {
    const data = req.body;
    if (!data.companyId || !data.programName || !data.programCode) {
      return res.status(400).json({ error: 'Company, Program Code and Program Name are required' });
    }

    const [newProgram] = await db
      .insert(trainingPrograms)
      .values({
        companyId: data.companyId,
        programCode: data.programCode.toUpperCase().trim(),
        programName: data.programName.trim(),
        category: data.category || 'TECHNICAL',
        trainingType: data.trainingType || 'INTERNAL',
        deliveryMethod: data.deliveryMethod || 'CLASSROOM',
        durationHours: String(data.durationHours || '8.00'),
        description: data.description || null,
        objectives: data.objectives || null,
        learningOutcomes: data.learningOutcomes || null,
        targetAudience: data.targetAudience || null,
        applicableGradeId: data.applicableGradeId || null,
        applicableDepartmentId: data.applicableDepartmentId || null,
        applicableCategoryId: data.applicableCategoryId || null,
        competencyId: data.competencyId || null,
        isCertificationApplicable: Boolean(data.isCertificationApplicable),
        validityMonths: data.validityMonths ? Number(data.validityMonths) : 12,
        isActive: data.isActive !== undefined ? Boolean(data.isActive) : true,
        status: data.status || 'ACTIVE',
        remarks: data.remarks || null,
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'TRAINING',
      tableName: 'training_programs',
      recordId: newProgram.id,
      newState: newProgram,
    });

    res.status(201).json(newProgram);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

trainingRouter.put('/programs/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const data = req.body;

    const [existing] = await db.select().from(trainingPrograms).where(eq(trainingPrograms.id, id));
    if (!existing) return res.status(404).json({ error: 'Training program not found' });

    const [updated] = await db
      .update(trainingPrograms)
      .set({
        programName: data.programName !== undefined ? data.programName.trim() : existing.programName,
        category: data.category !== undefined ? data.category : existing.category,
        trainingType: data.trainingType !== undefined ? data.trainingType : existing.trainingType,
        deliveryMethod: data.deliveryMethod !== undefined ? data.deliveryMethod : existing.deliveryMethod,
        durationHours: data.durationHours !== undefined ? String(data.durationHours) : existing.durationHours,
        description: data.description !== undefined ? data.description : existing.description,
        objectives: data.objectives !== undefined ? data.objectives : existing.objectives,
        learningOutcomes: data.learningOutcomes !== undefined ? data.learningOutcomes : existing.learningOutcomes,
        targetAudience: data.targetAudience !== undefined ? data.targetAudience : existing.targetAudience,
        applicableDepartmentId: data.applicableDepartmentId !== undefined ? data.applicableDepartmentId : existing.applicableDepartmentId,
        applicableGradeId: data.applicableGradeId !== undefined ? data.applicableGradeId : existing.applicableGradeId,
        competencyId: data.competencyId !== undefined ? data.competencyId : existing.competencyId,
        isCertificationApplicable: data.isCertificationApplicable !== undefined ? Boolean(data.isCertificationApplicable) : existing.isCertificationApplicable,
        validityMonths: data.validityMonths !== undefined ? Number(data.validityMonths) : existing.validityMonths,
        isActive: data.isActive !== undefined ? Boolean(data.isActive) : existing.isActive,
        status: data.status !== undefined ? data.status : existing.status,
        remarks: data.remarks !== undefined ? data.remarks : existing.remarks,
        updatedAt: new Date(),
      })
      .where(eq(trainingPrograms.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'TRAINING',
      tableName: 'training_programs',
      recordId: id,
      previousState: existing,
      newState: updated,
    });

    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// ==========================================
// 3. TRAINING PROVIDERS MASTER
// ==========================================
trainingRouter.get('/providers', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const conditions = companyId ? [eq(trainingProviders.companyId, companyId)] : [];

    const providers = await db
      .select()
      .from(trainingProviders)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(trainingProviders.createdAt));

    res.json(providers);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

trainingRouter.post('/providers', async (req: AuthRequest, res) => {
  try {
    const data = req.body;
    if (!data.companyId || !data.providerName || !data.providerCode) {
      return res.status(400).json({ error: 'Company, Provider Code and Provider Name are required' });
    }

    const [provider] = await db
      .insert(trainingProviders)
      .values({
        companyId: data.companyId,
        providerCode: data.providerCode.toUpperCase().trim(),
        providerName: data.providerName.trim(),
        providerType: data.providerType || 'INSTITUTE',
        contactPerson: data.contactPerson || null,
        email: data.email || null,
        phone: data.phone || null,
        address: data.address || null,
        city: data.city || null,
        rating: data.rating ? String(data.rating) : '5.00',
        status: data.status || 'ACTIVE',
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'TRAINING',
      tableName: 'training_providers',
      recordId: provider.id,
      newState: provider,
    });

    res.status(201).json(provider);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// ==========================================
// 4. TRAINING TRAINERS MASTER
// ==========================================
trainingRouter.get('/trainers', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const trainerType = req.query.trainerType as string;

    const conditions: any[] = [];
    if (companyId) conditions.push(eq(trainingTrainers.companyId, companyId));
    if (trainerType) conditions.push(eq(trainingTrainers.trainerType, trainerType));

    const rows = await db
      .select({
        id: trainingTrainers.id,
        companyId: trainingTrainers.companyId,
        trainerType: trainingTrainers.trainerType,
        employeeId: trainingTrainers.employeeId,
        trainerName: trainingTrainers.trainerName,
        organization: trainingTrainers.organization,
        email: trainingTrainers.email,
        phone: trainingTrainers.phone,
        expertise: trainingTrainers.expertise,
        certifications: trainingTrainers.certifications,
        experienceYears: trainingTrainers.experienceYears,
        feePerDay: trainingTrainers.feePerDay,
        feePerHour: trainingTrainers.feePerHour,
        currency: trainingTrainers.currency,
        rating: trainingTrainers.rating,
        status: trainingTrainers.status,
        createdAt: trainingTrainers.createdAt,
        employeeCode: employees.employeeId,
        employeeFullName: employees.fullName,
        employeeDesignationId: employees.designationId,
      })
      .from(trainingTrainers)
      .leftJoin(employees, eq(trainingTrainers.employeeId, employees.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(trainingTrainers.createdAt));

    const trainers = rows.map((r) => {
      const parts = (r.trainerName || r.employeeFullName || '').trim().split(/\s+/);
      const firstName = parts[0] || '';
      const lastName = parts.slice(1).join(' ');
      return {
        ...r,
        firstName,
        lastName,
        specializationArea: r.expertise || '',
        hourlyRate: r.feePerHour || '0',
        averageRating: r.rating || '5.00',
        providerName: r.organization || '',
      };
    });

    res.json(trainers);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

trainingRouter.post('/trainers', async (req: AuthRequest, res) => {
  try {
    const data = req.body;
    const resolvedTrainerName = String(
      data.trainerName || [data.firstName, data.lastName].filter(Boolean).join(' ')
    ).trim();
    if (!data.companyId || !resolvedTrainerName) {
      return res.status(400).json({ error: 'Company and Trainer Name are required' });
    }

    const resolvedExpertise = (data.expertise ?? data.specializationArea) || null;
    const resolvedFeePerHour = data.feePerHour ?? data.hourlyRate;
    const resolvedOrganization = (data.organization ?? data.providerName) || null;

    const [trainer] = await db
      .insert(trainingTrainers)
      .values({
        companyId: data.companyId,
        trainerType: data.trainerType || 'INTERNAL',
        employeeId: data.trainerType === 'INTERNAL' ? data.employeeId || null : null,
        trainerName: resolvedTrainerName,
        organization: resolvedOrganization,
        email: data.email || null,
        phone: data.phone || null,
        expertise: resolvedExpertise,
        certifications: data.certifications || null,
        experienceYears: data.experienceYears ? Number(data.experienceYears) : 0,
        feePerDay: data.feePerDay ? String(data.feePerDay) : '0',
        feePerHour: resolvedFeePerHour ? String(resolvedFeePerHour) : '0',
        currency: data.currency || 'PKR',
        rating: data.rating ? String(data.rating) : '5.00',
        status: data.status || 'ACTIVE',
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'TRAINING',
      tableName: 'training_trainers',
      recordId: trainer.id,
      newState: trainer,
    });

    res.status(201).json(trainer);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// ==========================================
// 5. TRAINING SESSIONS / CALENDAR
// ==========================================
trainingRouter.get('/sessions', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const status = req.query.status as string;
    const sessionType = req.query.sessionType as string;
    const fromDate = req.query.fromDate as string;
    const toDate = req.query.toDate as string;

    const conditions: any[] = [];
    if (companyId) conditions.push(eq(trainingSessions.companyId, companyId));
    if (status) conditions.push(eq(trainingSessions.status, status));
    if (sessionType) conditions.push(eq(trainingSessions.sessionType, sessionType));
    if (fromDate) conditions.push(gte(trainingSessions.startDate, fromDate));
    if (toDate) conditions.push(lte(trainingSessions.endDate, toDate));

    const sessions = await db
      .select({
        id: trainingSessions.id,
        companyId: trainingSessions.companyId,
        sessionCode: trainingSessions.sessionCode,
        programId: trainingSessions.programId,
        sessionType: trainingSessions.sessionType,
        trainerId: trainingSessions.trainerId,
        providerId: trainingSessions.providerId,
        sessionTitle: trainingSessions.sessionTitle,
        startDate: trainingSessions.startDate,
        endDate: trainingSessions.endDate,
        startTime: trainingSessions.startTime,
        endTime: trainingSessions.endTime,
        locationId: trainingSessions.locationId,
        venue: trainingSessions.venue,
        capacity: trainingSessions.capacity,
        totalDurationHours: trainingSessions.totalDurationHours,
        budgetedCost: trainingSessions.budgetedCost,
        actualCost: trainingSessions.actualCost,
        status: trainingSessions.status,
        organizer: trainingSessions.organizer,
        remarks: trainingSessions.remarks,
        createdAt: trainingSessions.createdAt,
        programCode: trainingPrograms.programCode,
        programName: trainingPrograms.programName,
        programCategory: trainingPrograms.category,
        trainerName: trainingTrainers.trainerName,
        providerName: trainingProviders.providerName,
        locationName: locations.locationName,
      })
      .from(trainingSessions)
      .innerJoin(trainingPrograms, eq(trainingSessions.programId, trainingPrograms.id))
      .leftJoin(trainingTrainers, eq(trainingSessions.trainerId, trainingTrainers.id))
      .leftJoin(trainingProviders, eq(trainingSessions.providerId, trainingProviders.id))
      .leftJoin(locations, eq(trainingSessions.locationId, locations.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(trainingSessions.startDate));

    // Also get participant count for each session
    const participantCounts = await db
      .select({
        sessionId: trainingParticipants.sessionId,
        count: sql<number>`count(*)`,
        attendedCount: sql<number>`sum(case when ${trainingParticipants.attendanceStatus} in ('ATTENDED', 'PARTIALLY_ATTENDED') then 1 else 0 end)`,
      })
      .from(trainingParticipants)
      .groupBy(trainingParticipants.sessionId);

    const countMap = new Map(participantCounts.map((p) => [p.sessionId, { total: Number(p.count), attended: Number(p.attendedCount || 0) }]));

    const enriched = sessions.map((s) => {
      const enrolled = countMap.get(s.id)?.total || 0;
      const attended = countMap.get(s.id)?.attended || 0;
      const deliveryMode = ['CLASSROOM', 'VIRTUAL', 'HYBRID'].includes(s.sessionType)
        ? s.sessionType
        : s.venue && /^https?:\/\//i.test(s.venue)
          ? 'VIRTUAL'
          : 'CLASSROOM';
      return {
        ...s,
        batchNumber: s.sessionCode,
        deliveryMode,
        dailyStartTime: s.startTime,
        dailyEndTime: s.endTime,
        venueName: s.venue,
        virtualMeetingUrl: s.venue && /^https?:\/\//i.test(s.venue) ? s.venue : undefined,
        maxCapacity: s.capacity,
        budgetAllocated: s.budgetedCost,
        notes: s.remarks,
        enrolledCount: enrolled,
        enrolledParticipants: enrolled,
        attendedParticipants: attended,
      };
    });

    res.json(enriched);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

trainingRouter.post('/sessions', async (req: AuthRequest, res) => {
  try {
    const data = req.body;
    const resolvedSessionCode = (data.sessionCode || data.batchNumber || '').toString().trim().toUpperCase();
    const resolvedProgramId = (data.programId || '').toString().trim();
    const resolvedStartDate = (data.startDate || '').toString().trim();
    const resolvedEndDate = (data.endDate || '').toString().trim();
    let resolvedCompanyId = (data.companyId || req.dbUser?.companyId || '').toString().trim();

    if (!resolvedCompanyId && resolvedProgramId) {
      const [prog] = await db
        .select({ companyId: trainingPrograms.companyId })
        .from(trainingPrograms)
        .where(eq(trainingPrograms.id, resolvedProgramId));
      if (prog?.companyId) resolvedCompanyId = prog.companyId;
    }

    if (!resolvedCompanyId) {
      return res.status(400).json({ error: 'Company could not be determined for this training batch' });
    }
    if (!resolvedProgramId) {
      return res.status(400).json({ error: 'Program Curriculum is required' });
    }
    if (!resolvedSessionCode) {
      return res.status(400).json({ error: 'Batch Number / Session Code is required' });
    }
    if (!resolvedStartDate || !resolvedEndDate) {
      return res.status(400).json({ error: 'Start Date and End Date are required' });
    }
    if (resolvedEndDate < resolvedStartDate) {
      return res.status(400).json({ error: 'End Date cannot be earlier than Start Date' });
    }

    const resolvedStartTime = String(data.startTime || data.dailyStartTime || '09:00').trim().slice(0, 10) || '09:00';
    const resolvedEndTime = String(data.endTime || data.dailyEndTime || '17:00').trim().slice(0, 10) || '17:00';
    const resolvedVenue =
      data.venue ||
      (data.deliveryMode === 'VIRTUAL' ? data.virtualMeetingUrl : data.venueName) ||
      data.venueName ||
      data.virtualMeetingUrl ||
      'Corporate Training Hall';
    const resolvedCapacity = data.capacity ?? data.maxCapacity ?? 25;
    const resolvedBudget = data.budgetedCost ?? data.budgetAllocated ?? '0';
    const resolvedSessionType = data.sessionType || data.deliveryMode || 'INTERNAL';
    const resolvedRemarks = data.remarks ?? data.notes ?? null;

    const [session] = await db
      .insert(trainingSessions)
      .values({
        companyId: resolvedCompanyId,
        sessionCode: resolvedSessionCode,
        programId: resolvedProgramId,
        sessionType: resolvedSessionType,
        trainerId: data.trainerId || null,
        providerId: data.providerId || null,
        sessionTitle: data.sessionTitle ? String(data.sessionTitle).trim() : 'Scheduled Training Session',
        startDate: resolvedStartDate,
        endDate: resolvedEndDate,
        startTime: resolvedStartTime,
        endTime: resolvedEndTime,
        locationId: data.locationId || null,
        venue: resolvedVenue,
        capacity: Math.max(1, Number(resolvedCapacity) || 25),
        totalDurationHours: data.totalDurationHours ? String(data.totalDurationHours) : '8.00',
        budgetedCost: String(resolvedBudget),
        actualCost: data.actualCost ? String(data.actualCost) : '0',
        status: data.status || 'SCHEDULED',
        organizer: data.organizer || 'HR L&D Department',
        remarks: resolvedRemarks,
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'TRAINING',
      tableName: 'training_sessions',
      recordId: session.id,
      newState: session,
    });

    res.status(201).json({
      ...session,
      batchNumber: session.sessionCode,
      deliveryMode: data.deliveryMode || resolvedSessionType,
      dailyStartTime: session.startTime,
      dailyEndTime: session.endTime,
      venueName: session.venue,
      maxCapacity: session.capacity,
      enrolledCount: 0,
    });
  } catch (err: any) {
    if (err?.code === '23505') {
      return res.status(409).json({
        error: 'A training batch with this Batch Number / Session Code already exists for the selected company.',
      });
    }
    res.status(400).json({ error: err.message });
  }
});

trainingRouter.put('/sessions/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const data = req.body;

    const [existing] = await db.select().from(trainingSessions).where(eq(trainingSessions.id, id));
    if (!existing) return res.status(404).json({ error: 'Session not found' });

    const nextStartTime = data.startTime !== undefined ? data.startTime : data.dailyStartTime;
    const nextEndTime = data.endTime !== undefined ? data.endTime : data.dailyEndTime;
    const nextVenue = data.venue !== undefined ? data.venue : data.venueName ?? data.virtualMeetingUrl;
    const nextCapacity = data.capacity !== undefined ? data.capacity : data.maxCapacity;
    const nextBudget = data.budgetedCost !== undefined ? data.budgetedCost : data.budgetAllocated;
    const nextRemarks = data.remarks !== undefined ? data.remarks : data.notes;

    const [updated] = await db
      .update(trainingSessions)
      .set({
        sessionTitle: data.sessionTitle !== undefined ? data.sessionTitle.trim() : existing.sessionTitle,
        trainerId: data.trainerId !== undefined ? data.trainerId : existing.trainerId,
        providerId: data.providerId !== undefined ? data.providerId : existing.providerId,
        startDate: data.startDate !== undefined ? data.startDate : existing.startDate,
        endDate: data.endDate !== undefined ? data.endDate : existing.endDate,
        startTime: nextStartTime !== undefined ? nextStartTime : existing.startTime,
        endTime: nextEndTime !== undefined ? nextEndTime : existing.endTime,
        venue: nextVenue !== undefined ? nextVenue : existing.venue,
        capacity: nextCapacity !== undefined ? Number(nextCapacity) : existing.capacity,
        totalDurationHours: data.totalDurationHours !== undefined ? String(data.totalDurationHours) : existing.totalDurationHours,
        budgetedCost: nextBudget !== undefined ? String(nextBudget) : existing.budgetedCost,
        actualCost: data.actualCost !== undefined ? String(data.actualCost) : existing.actualCost,
        status: data.status !== undefined ? data.status : existing.status,
        remarks: nextRemarks !== undefined ? nextRemarks : existing.remarks,
        updatedAt: new Date(),
      })
      .where(eq(trainingSessions.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'TRAINING',
      tableName: 'training_sessions',
      recordId: id,
      previousState: existing,
      newState: updated,
    });

    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

trainingRouter.patch('/sessions/:id/status', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    if (!status) return res.status(400).json({ error: 'Status is required' });

    const [existing] = await db.select().from(trainingSessions).where(eq(trainingSessions.id, id));
    if (!existing) return res.status(404).json({ error: 'Session not found' });

    const [updated] = await db
      .update(trainingSessions)
      .set({ status, updatedAt: new Date() })
      .where(eq(trainingSessions.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'TRAINING',
      tableName: 'training_sessions',
      recordId: id,
      previousState: existing,
      newState: updated,
    });

    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// ==========================================
// 6. TRAINING NEEDS ANALYSIS (TNA)
// ==========================================
trainingRouter.get('/needs', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const status = req.query.status as string;
    const priority = req.query.priority as string;
    const employeeId = req.query.employeeId as string;

    const conditions: any[] = [];
    if (companyId) conditions.push(eq(trainingNeeds.companyId, companyId));
    if (status) conditions.push(eq(trainingNeeds.status, status));
    if (priority) conditions.push(eq(trainingNeeds.priority, priority));
    if (employeeId) conditions.push(eq(trainingNeeds.employeeId, employeeId));

    const needs = await db
      .select({
        id: trainingNeeds.id,
        companyId: trainingNeeds.companyId,
        employeeId: trainingNeeds.employeeId,
        departmentId: trainingNeeds.departmentId,
        positionId: trainingNeeds.positionId,
        gradeId: trainingNeeds.gradeId,
        competencyId: trainingNeeds.competencyId,
        skillName: trainingNeeds.skillName,
        currentProficiency: trainingNeeds.currentProficiency,
        requiredProficiency: trainingNeeds.requiredProficiency,
        gapIdentified: trainingNeeds.gapIdentified,
        trainingObjective: trainingNeeds.trainingObjective,
        source: trainingNeeds.source,
        priority: trainingNeeds.priority,
        recommendedProgramId: trainingNeeds.recommendedProgramId,
        proposedDate: trainingNeeds.proposedDate,
        recommendedBy: trainingNeeds.recommendedBy,
        status: trainingNeeds.status,
        remarks: trainingNeeds.remarks,
        createdAt: trainingNeeds.createdAt,
        employeeCode: employees.employeeId,
        employeeFullName: employees.fullName,
        departmentName: departments.departmentName,
        competencyName: competencyLibrary.competencyName,
        recommendedProgramName: trainingPrograms.programName,
      })
      .from(trainingNeeds)
      .innerJoin(employees, eq(trainingNeeds.employeeId, employees.id))
      .leftJoin(departments, eq(trainingNeeds.departmentId, departments.id))
      .leftJoin(competencyLibrary, eq(trainingNeeds.competencyId, competencyLibrary.id))
      .leftJoin(trainingPrograms, eq(trainingNeeds.recommendedProgramId, trainingPrograms.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(trainingNeeds.createdAt));

    res.json(needs);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

trainingRouter.post('/needs', async (req: AuthRequest, res) => {
  try {
    const data = req.body;
    if (!data.companyId || !data.employeeId || !data.skillName) {
      return res.status(400).json({ error: 'Company, Employee and Skill Name are required' });
    }

    const currentProf = Number(data.currentProficiency || 1);
    const reqProf = Number(data.requiredProficiency || 3);
    const gap = Math.max(0, reqProf - currentProf);

    const [need] = await db
      .insert(trainingNeeds)
      .values({
        companyId: data.companyId,
        employeeId: data.employeeId,
        departmentId: data.departmentId || null,
        positionId: data.positionId || null,
        gradeId: data.gradeId || null,
        competencyId: data.competencyId || null,
        skillName: data.skillName.trim(),
        currentProficiency: currentProf,
        requiredProficiency: reqProf,
        gapIdentified: gap,
        trainingObjective: data.trainingObjective || null,
        source: data.source || 'SUPERVISOR_RECOMMENDATION',
        priority: data.priority || 'MEDIUM',
        recommendedProgramId: data.recommendedProgramId || null,
        proposedDate: data.proposedDate || null,
        recommendedBy: data.recommendedBy || null,
        status: data.status || 'IDENTIFIED',
        remarks: data.remarks || null,
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'TRAINING',
      tableName: 'training_needs',
      recordId: need.id,
      newState: need,
    });

    res.status(201).json(need);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// ==========================================
// 7. TRAINING REQUESTS & APPROVALS
// ==========================================
trainingRouter.get('/requests', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const approvalStatus = req.query.approvalStatus as string;
    const employeeId = req.query.employeeId as string;

    const conditions: any[] = [];
    if (companyId) conditions.push(eq(trainingRequests.companyId, companyId));
    if (approvalStatus) conditions.push(eq(trainingRequests.approvalStatus, approvalStatus));
    if (employeeId) conditions.push(eq(trainingRequests.employeeId, employeeId));

    const requests = await db
      .select({
        id: trainingRequests.id,
        companyId: trainingRequests.companyId,
        requestCode: trainingRequests.requestCode,
        employeeId: trainingRequests.employeeId,
        needId: trainingRequests.needId,
        programId: trainingRequests.programId,
        trainingType: trainingRequests.trainingType,
        proposedDate: trainingRequests.proposedDate,
        estimatedDurationHours: trainingRequests.estimatedDurationHours,
        estimatedCost: trainingRequests.estimatedCost,
        justification: trainingRequests.justification,
        approvalStatus: trainingRequests.approvalStatus,
        currentApproverLevel: trainingRequests.currentApproverLevel,
        approvedBy: trainingRequests.approvedBy,
        approvedAt: trainingRequests.approvedAt,
        approvalComments: trainingRequests.approvalComments,
        createdAt: trainingRequests.createdAt,
        employeeCode: employees.employeeId,
        employeeFullName: employees.fullName,
        programName: trainingPrograms.programName,
        approverName: users.firstName,
      })
      .from(trainingRequests)
      .innerJoin(employees, eq(trainingRequests.employeeId, employees.id))
      .leftJoin(trainingPrograms, eq(trainingRequests.programId, trainingPrograms.id))
      .leftJoin(users, eq(trainingRequests.approvedBy, users.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(trainingRequests.createdAt));

    res.json(requests);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

trainingRouter.post('/requests', async (req: AuthRequest, res) => {
  try {
    const data = req.body;
    if (!data.companyId || !data.employeeId || !data.justification) {
      return res.status(400).json({ error: 'Company, Employee and Justification are required' });
    }

    const [targetEmp] = await db
      .select({ id: employees.id, status: employees.status, employmentStatus: employees.employmentStatus })
      .from(employees)
      .where(eq(employees.id, data.employeeId));
    if (!targetEmp) {
      return res.status(404).json({ error: 'Employee not found' });
    }
    if (isEmployeeProfileLocked(targetEmp)) {
      return res.status(403).json({
        code: 'EMPLOYEE_INACTIVE',
        error: 'Cannot create a training request for an inactive/separated employee.',
      });
    }

    const requestCode = `TRQ-${Date.now().toString().slice(-6)}`;

    const [request] = await db
      .insert(trainingRequests)
      .values({
        companyId: data.companyId,
        requestCode,
        employeeId: data.employeeId,
        needId: data.needId || null,
        programId: data.programId || null,
        trainingType: data.trainingType || 'INTERNAL',
        proposedDate: data.proposedDate || null,
        estimatedDurationHours: data.estimatedDurationHours ? String(data.estimatedDurationHours) : '8.00',
        estimatedCost: data.estimatedCost ? String(data.estimatedCost) : '0',
        justification: data.justification.trim(),
        approvalStatus: 'SUBMITTED',
        currentApproverLevel: 1,
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'TRAINING',
      tableName: 'training_requests',
      recordId: request.id,
      newState: request,
    });

    res.status(201).json(request);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

trainingRouter.post('/requests/:id/approve', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { comments } = req.body;

    const [existing] = await db.select().from(trainingRequests).where(eq(trainingRequests.id, id));
    if (!existing) return res.status(404).json({ error: 'Request not found' });

    const [approved] = await db
      .update(trainingRequests)
      .set({
        approvalStatus: 'APPROVED',
        approvedBy: req.dbUser?.id || null,
        approvedAt: new Date(),
        approvalComments: comments || 'Approved by authorized manager/HR',
        updatedAt: new Date(),
      })
      .where(eq(trainingRequests.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'TRAINING',
      tableName: 'training_requests',
      recordId: id,
      previousState: existing,
      newState: approved,
    });

    res.json(approved);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

trainingRouter.post('/requests/:id/reject', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { comments } = req.body;

    const [existing] = await db.select().from(trainingRequests).where(eq(trainingRequests.id, id));
    if (!existing) return res.status(404).json({ error: 'Request not found' });

    const [rejected] = await db
      .update(trainingRequests)
      .set({
        approvalStatus: 'REJECTED',
        approvedBy: req.dbUser?.id || null,
        approvedAt: new Date(),
        approvalComments: comments || 'Rejected',
        updatedAt: new Date(),
      })
      .where(eq(trainingRequests.id, id))
      .returning();

    res.json(rejected);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// ==========================================
// 8. PARTICIPANTS / NOMINATIONS (WITH LEAVE CONFLICT CHECK)
// ==========================================
async function fetchParticipantsList(filters: { sessionId?: string; companyId?: string }) {
  const conditions = [];
  const rawSessionId = filters.sessionId ? String(filters.sessionId).trim() : '';

  if (rawSessionId && rawSessionId !== 'ALL') {
    if (!isValidUuid(rawSessionId)) {
      return { invalidSessionId: true as const, rows: [] as any[] };
    }
    conditions.push(eq(trainingParticipants.sessionId, rawSessionId));
  }
  if (filters.companyId && isValidUuid(String(filters.companyId).trim())) {
    conditions.push(eq(trainingSessions.companyId, String(filters.companyId).trim()));
  }

  const rows = await db
    .select({
      id: trainingParticipants.id,
      sessionId: trainingParticipants.sessionId,
      employeeId: trainingParticipants.employeeId,
      nominationSource: trainingParticipants.nominationSource,
      nominatedBy: trainingParticipants.nominatedBy,
      approvalStatus: trainingParticipants.approvalStatus,
      attendanceStatus: trainingParticipants.attendanceStatus,
      completionStatus: trainingParticipants.completionStatus,
      preTestScore: trainingParticipants.preTestScore,
      postTestScore: trainingParticipants.postTestScore,
      resultStatus: trainingParticipants.resultStatus,
      isCertified: trainingParticipants.isCertified,
      remarks: trainingParticipants.remarks,
      createdAt: trainingParticipants.createdAt,
      employeeCode: employees.employeeId,
      employeeFullName: employees.fullName,
      departmentName: departments.departmentName,
      batchNumber: trainingSessions.sessionCode,
      sessionTitle: trainingSessions.sessionTitle,
    })
    .from(trainingParticipants)
    .innerJoin(employees, eq(trainingParticipants.employeeId, employees.id))
    .innerJoin(trainingSessions, eq(trainingParticipants.sessionId, trainingSessions.id))
    .leftJoin(departments, eq(employees.departmentId, departments.id))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(employees.fullName);

  return {
    invalidSessionId: false as const,
    rows: rows.map((row) => normalizeParticipantRecord(row)),
  };
}

async function enrollSessionParticipant(
  req: AuthRequest,
  sessionIdInput: unknown,
  body: Record<string, any>
) {
  const sessionId = String(sessionIdInput || '').trim();
  const employeeId = String(body.employeeId || '').trim();
  const nominationSource = String(body.nominationSource || body.nominationType || 'HR_NOMINATION')
    .trim()
    .slice(0, 50) || 'HR_NOMINATION';
  const remarks = body.remarks !== undefined && body.remarks !== null ? String(body.remarks).trim() : '';

  if (!sessionId || !isValidUuid(sessionId)) {
    return { status: 400, payload: { error: 'A valid Target Batch (session) is required.' } };
  }
  if (!employeeId || !isValidUuid(employeeId)) {
    return { status: 400, payload: { error: 'A valid Employee selection is required.' } };
  }

  // 1. Fetch session dates to verify session & check leave conflict
  const [session] = await db.select().from(trainingSessions).where(eq(trainingSessions.id, sessionId));
  if (!session) {
    return { status: 404, payload: { error: 'Training batch/session not found.' } };
  }

  // 2. Verify employee exists and is active
  const [emp] = await db
    .select({
      id: employees.id,
      fullName: employees.fullName,
      employeeId: employees.employeeId,
      status: employees.status,
      employmentStatus: employees.employmentStatus,
    })
    .from(employees)
    .where(eq(employees.id, employeeId));
  if (!emp) {
    return { status: 404, payload: { error: 'Selected employee was not found.' } };
  }
  if (isEmployeeProfileLocked(emp)) {
    return {
      status: 403,
      payload: {
        code: 'EMPLOYEE_INACTIVE',
        error: 'Cannot enroll an inactive/separated employee in training.',
      },
    };
  }

  // 3. Guard against duplicate batch enrollment
  const [duplicate] = await db
    .select({ id: trainingParticipants.id })
    .from(trainingParticipants)
    .where(
      and(
        eq(trainingParticipants.sessionId, sessionId),
        eq(trainingParticipants.employeeId, employeeId)
      )
    );
  if (duplicate) {
    return {
      status: 409,
      payload: { error: `${emp.fullName} (${emp.employeeId}) is already enrolled in this batch.` },
    };
  }

  // 4. Check for conflicting approved leaves in leaveApplications
  const conflictingLeaves = await db
    .select()
    .from(leaveApplications)
    .where(
      and(
        eq(leaveApplications.employeeId, employeeId),
        eq(leaveApplications.approvalStatus, 'APPROVED'),
        lte(leaveApplications.fromDate, session.endDate),
        gte(leaveApplications.toDate, session.startDate)
      )
    );

  let conflictWarning: string | null = null;
  if (conflictingLeaves.length > 0) {
    conflictWarning = `Notice: Employee has an approved leave (${conflictingLeaves[0].fromDate} to ${conflictingLeaves[0].toDate}). Please coordinate with supervisor.`;
  }

  const requestedApproval = body.approvalStatus ? String(body.approvalStatus).trim().toUpperCase() : '';
  const initialApprovalStatus =
    requestedApproval && ['PENDING', 'APPROVED', 'CONFIRMED', 'NOMINATED'].includes(requestedApproval)
      ? requestedApproval
      : nominationSource === 'SELF'
        ? 'PENDING'
        : 'CONFIRMED';

  const [participant] = await db
    .insert(trainingParticipants)
    .values({
      sessionId,
      employeeId,
      nominationSource,
      nominatedBy: req.dbUser?.id || null,
      approvalStatus: initialApprovalStatus,
      attendanceStatus: initialApprovalStatus === 'PENDING' ? 'NOMINATED' : 'CONFIRMED',
      completionStatus: 'PENDING',
      remarks: conflictWarning
        ? remarks
          ? `${conflictWarning} | ${remarks}`
          : conflictWarning
        : remarks || null,
    })
    .returning();

  await logAudit({
    userId: req.dbUser?.id,
    action: 'CREATE',
    module: 'TRAINING',
    tableName: 'training_participants',
    recordId: participant.id,
    newState: participant,
  });

  const normalized = normalizeParticipantRecord({
    ...participant,
    employeeCode: emp.employeeId,
    employeeFullName: emp.fullName,
  });

  return { status: 201, payload: { participant: normalized, conflictWarning } };
}

trainingRouter.get('/participants', async (req: AuthRequest, res) => {
  try {
    const sessionId = req.query.sessionId as string | undefined;
    const companyId = req.query.companyId as string | undefined;
    const result = await fetchParticipantsList({ sessionId, companyId });
    if (result.invalidSessionId) {
      return res.status(400).json({ error: 'Invalid sessionId format.' });
    }
    res.json(result.rows);
  } catch (err: any) {
    res.status(500).json({ error: err?.cause?.message || err.message });
  }
});

trainingRouter.get('/sessions/:sessionId/participants', async (req: AuthRequest, res) => {
  try {
    const result = await fetchParticipantsList({ sessionId: req.params.sessionId });
    if (result.invalidSessionId) {
      return res.status(400).json({ error: 'Invalid sessionId format.' });
    }
    res.json(result.rows);
  } catch (err: any) {
    res.status(500).json({ error: err?.cause?.message || err.message });
  }
});

trainingRouter.post('/participants', async (req: AuthRequest, res) => {
  try {
    const result = await enrollSessionParticipant(req, req.body?.sessionId, req.body || {});
    res.status(result.status).json(result.payload);
  } catch (err: any) {
    if (isDuplicateParticipantError(err)) {
      return res.status(409).json({ error: 'Employee is already enrolled in this batch.' });
    }
    res.status(400).json({ error: err?.cause?.message || err.message || 'Failed to enroll participant' });
  }
});

trainingRouter.post('/sessions/:sessionId/participants', async (req: AuthRequest, res) => {
  try {
    const result = await enrollSessionParticipant(req, req.params.sessionId, req.body || {});
    res.status(result.status).json(result.payload);
  } catch (err: any) {
    if (isDuplicateParticipantError(err)) {
      return res.status(409).json({ error: 'Employee is already enrolled in this batch.' });
    }
    res.status(400).json({ error: err?.cause?.message || err.message || 'Failed to enroll participant' });
  }
});

trainingRouter.patch('/participants/:id/approval', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    if (!isValidUuid(id)) {
      return res.status(400).json({ error: 'Invalid participant ID.' });
    }
    const approvalStatus = String(req.body?.approvalStatus || '').trim().toUpperCase();
    if (!['APPROVED', 'REJECTED', 'CONFIRMED', 'PENDING', 'CANCELLED'].includes(approvalStatus)) {
      return res.status(400).json({ error: 'Invalid approval status.' });
    }

    const [existing] = await db.select().from(trainingParticipants).where(eq(trainingParticipants.id, id));
    if (!existing) return res.status(404).json({ error: 'Participant record not found' });

    const [updated] = await db
      .update(trainingParticipants)
      .set({
        approvalStatus,
        attendanceStatus:
          approvalStatus === 'REJECTED' || approvalStatus === 'CANCELLED'
            ? 'CANCELLED'
            : approvalStatus === 'APPROVED' || approvalStatus === 'CONFIRMED'
              ? 'CONFIRMED'
              : existing.attendanceStatus,
        remarks: req.body?.remarks !== undefined ? String(req.body.remarks) : existing.remarks,
        updatedAt: new Date(),
      })
      .where(eq(trainingParticipants.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'TRAINING',
      tableName: 'training_participants',
      recordId: updated.id,
      previousState: existing,
      newState: updated,
    });

    res.json(normalizeParticipantRecord(updated));
  } catch (err: any) {
    res.status(400).json({ error: err?.cause?.message || err.message });
  }
});

trainingRouter.put('/participants/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    if (!isValidUuid(id)) {
      return res.status(400).json({ error: 'Invalid participant ID.' });
    }
    const data = req.body;

    const [existing] = await db.select().from(trainingParticipants).where(eq(trainingParticipants.id, id));
    if (!existing) return res.status(404).json({ error: 'Participant record not found' });

    const [updated] = await db
      .update(trainingParticipants)
      .set({
        approvalStatus: data.approvalStatus !== undefined ? data.approvalStatus : existing.approvalStatus,
        attendanceStatus: data.attendanceStatus !== undefined ? data.attendanceStatus : existing.attendanceStatus,
        completionStatus: data.completionStatus !== undefined ? data.completionStatus : existing.completionStatus,
        preTestScore: data.preTestScore !== undefined ? String(data.preTestScore) : existing.preTestScore,
        postTestScore: data.postTestScore !== undefined ? String(data.postTestScore) : existing.postTestScore,
        resultStatus: data.resultStatus !== undefined ? data.resultStatus : existing.resultStatus,
        isCertified: data.isCertified !== undefined ? Boolean(data.isCertified) : existing.isCertified,
        remarks: data.remarks !== undefined ? data.remarks : existing.remarks,
        updatedAt: new Date(),
      })
      .where(eq(trainingParticipants.id, id))
      .returning();

    res.json(normalizeParticipantRecord(updated));
  } catch (err: any) {
    res.status(400).json({ error: err?.cause?.message || err.message });
  }
});

// ==========================================
// 9. TRAINING ATTENDANCE ROLL
// ==========================================
async function fetchSessionAttendanceRows(filters: { sessionId: string; attendanceDate?: string }) {
  const sessionId = String(filters.sessionId || '').trim();
  if (!isValidUuid(sessionId)) {
    return { status: 400 as const, payload: { error: 'A valid Cohort Batch (sessionId) is required.' } };
  }

  const [session] = await db
    .select({ id: trainingSessions.id, totalDurationHours: trainingSessions.totalDurationHours })
    .from(trainingSessions)
    .where(eq(trainingSessions.id, sessionId));

  const expectedHours = Number(session?.totalDurationHours) > 0 ? Number(session.totalDurationHours) : 8;
  const conditions = [eq(trainingAttendance.sessionId, sessionId)];
  if (filters.attendanceDate) {
    const dbDate = parseDateToDb(filters.attendanceDate);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dbDate)) {
      return { status: 400 as const, payload: { error: 'Invalid attendanceDate format.' } };
    }
    conditions.push(eq(trainingAttendance.attendanceDate, dbDate));
  }

  const rows = await db
    .select({
      id: trainingAttendance.id,
      sessionId: trainingAttendance.sessionId,
      employeeId: trainingAttendance.employeeId,
      attendanceDate: trainingAttendance.attendanceDate,
      checkInTime: trainingAttendance.checkInTime,
      checkOutTime: trainingAttendance.checkOutTime,
      attendanceStatus: trainingAttendance.attendanceStatus,
      attendancePercentage: trainingAttendance.attendancePercentage,
      remarks: trainingAttendance.remarks,
      createdAt: trainingAttendance.createdAt,
      employeeCode: employees.employeeId,
      employeeFullName: employees.fullName,
    })
    .from(trainingAttendance)
    .innerJoin(employees, eq(trainingAttendance.employeeId, employees.id))
    .where(and(...conditions))
    .orderBy(trainingAttendance.attendanceDate, employees.fullName);

  const enriched = rows.map((row) => {
    const isPresent = row.attendanceStatus !== 'ABSENT' && row.attendanceStatus !== 'CANCELLED';
    const pct = Number(row.attendancePercentage || 0);
    const hoursAttended = isPresent ? ((pct / 100) * expectedHours).toFixed(2) : '0.00';
    return {
      ...row,
      isPresent,
      hoursAttended,
      employeeName: row.employeeFullName,
    };
  });

  return { status: 200 as const, payload: enriched };
}

async function saveBulkTrainingAttendance(
  req: AuthRequest,
  sessionIdInput: unknown,
  body: Record<string, any>
) {
  const sessionId = String(sessionIdInput || '').trim();
  const rawDate = body?.attendanceDate;
  const records = body?.records;

  if (!sessionId || !isValidUuid(sessionId)) {
    return { status: 400 as const, payload: { error: 'A valid Cohort Batch (sessionId) is required.' } };
  }
  const attendanceDate = parseDateToDb(rawDate);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(attendanceDate)) {
    return { status: 400 as const, payload: { error: 'A valid Session Attendance Date is required.' } };
  }
  if (!Array.isArray(records) || records.length === 0) {
    return { status: 400 as const, payload: { error: 'At least one participant attendance record is required.' } };
  }

  const [session] = await db
    .select({
      id: trainingSessions.id,
      startTime: trainingSessions.startTime,
      endTime: trainingSessions.endTime,
      totalDurationHours: trainingSessions.totalDurationHours,
    })
    .from(trainingSessions)
    .where(eq(trainingSessions.id, sessionId));

  if (!session) {
    return { status: 404 as const, payload: { error: 'Training cohort batch not found.' } };
  }

  const expectedSessionHours = Number(session.totalDurationHours) > 0 ? Number(session.totalDurationHours) : 8;
  const savedRecords: any[] = [];
  let presentCount = 0;
  let absentCount = 0;

  for (const item of records) {
    const employeeId = String(item?.employeeId || '').trim();
    if (!isValidUuid(employeeId)) {
      return { status: 400 as const, payload: { error: 'Invalid employee identifier in attendance records.' } };
    }

    const resolved = resolveAttendanceStatusAndPct({
      isPresent: item?.isPresent,
      attendanceStatus: item?.attendanceStatus,
      hoursAttended: item?.hoursAttended,
      attendancePercentage: item?.attendancePercentage,
      expectedSessionHours,
    });

    if (resolved.attendanceStatus === 'ABSENT') {
      absentCount += 1;
    } else {
      presentCount += 1;
    }

    const remarksVal = item?.remarks !== undefined && item?.remarks !== null ? String(item.remarks).trim() : '';

    const [existing] = await db
      .select()
      .from(trainingAttendance)
      .where(
        and(
          eq(trainingAttendance.sessionId, sessionId),
          eq(trainingAttendance.employeeId, employeeId),
          eq(trainingAttendance.attendanceDate, attendanceDate)
        )
      );

    let savedRow: any;
    if (existing) {
      const [updated] = await db
        .update(trainingAttendance)
        .set({
          checkInTime: item?.checkInTime || existing.checkInTime || session.startTime || '09:00',
          checkOutTime: item?.checkOutTime || existing.checkOutTime || session.endTime || '17:00',
          attendanceStatus: resolved.attendanceStatus,
          attendancePercentage: resolved.attendancePercentage,
          remarks: item?.remarks !== undefined ? remarksVal || null : existing.remarks,
          verifiedBy: req.dbUser?.id || null,
        })
        .where(eq(trainingAttendance.id, existing.id))
        .returning();
      savedRow = updated;
    } else {
      const [inserted] = await db
        .insert(trainingAttendance)
        .values({
          sessionId,
          employeeId,
          attendanceDate,
          checkInTime: item?.checkInTime || session.startTime || '09:00',
          checkOutTime: item?.checkOutTime || session.endTime || '17:00',
          attendanceStatus: resolved.attendanceStatus,
          attendancePercentage: resolved.attendancePercentage,
          remarks: remarksVal || null,
          verifiedBy: req.dbUser?.id || null,
        })
        .returning();
      savedRow = inserted;
    }

    // Keep trainingParticipants attendanceStatus aligned for dashboard/batch summary counts
    await db
      .update(trainingParticipants)
      .set({
        attendanceStatus: resolved.participantAttendanceStatus,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(trainingParticipants.sessionId, sessionId),
          eq(trainingParticipants.employeeId, employeeId)
        )
      );

    savedRecords.push({
      ...savedRow,
      isPresent: resolved.attendanceStatus !== 'ABSENT',
      hoursAttended: resolved.hoursAttended,
    });
  }

  await logAudit({
    userId: req.dbUser?.id,
    action: 'UPDATE',
    module: 'TRAINING',
    tableName: 'training_attendance',
    recordId: sessionId,
    newState: { attendanceDate, presentCount, absentCount, total: savedRecords.length },
  });

  return {
    status: 200 as const,
    payload: {
      message: `Recorded attendance for ${savedRecords.length} participants`,
      records: savedRecords,
      summary: {
        total: savedRecords.length,
        presentCount,
        absentCount,
      },
    },
  };
}

trainingRouter.get('/attendance', async (req: AuthRequest, res) => {
  try {
    const sessionId = String(req.query.sessionId || '').trim();
    if (!sessionId) {
      return res.json([]);
    }
    const attendanceDate = req.query.attendanceDate ? String(req.query.attendanceDate) : undefined;
    const result = await fetchSessionAttendanceRows({ sessionId, attendanceDate });
    res.status(result.status).json(result.payload);
  } catch (err: any) {
    res.status(500).json({ error: err?.cause?.message || err.message });
  }
});

trainingRouter.post('/attendance/bulk', async (req: AuthRequest, res) => {
  try {
    const result = await saveBulkTrainingAttendance(req, req.body?.sessionId, req.body || {});
    res.status(result.status).json(result.payload);
  } catch (err: any) {
    res.status(400).json({ error: err?.cause?.message || err.message || 'Failed to save attendance logs' });
  }
});

trainingRouter.get('/sessions/:sessionId/attendance', async (req: AuthRequest, res) => {
  try {
    const attendanceDate = req.query.attendanceDate ? String(req.query.attendanceDate) : undefined;
    const result = await fetchSessionAttendanceRows({ sessionId: req.params.sessionId, attendanceDate });
    res.status(result.status).json(result.payload);
  } catch (err: any) {
    res.status(500).json({ error: err?.cause?.message || err.message });
  }
});

trainingRouter.post('/sessions/:sessionId/attendance', async (req: AuthRequest, res) => {
  try {
    const result = await saveBulkTrainingAttendance(req, req.params.sessionId, req.body || {});
    res.status(result.status).json(result.payload);
  } catch (err: any) {
    res.status(400).json({ error: err?.cause?.message || err.message || 'Failed to save attendance logs' });
  }
});

// ==========================================
// 10. TRAINING COSTS MANAGEMENT
// ==========================================
trainingRouter.get('/sessions/:sessionId/costs', async (req: AuthRequest, res) => {
  try {
    const { sessionId } = req.params;

    const costs = await db
      .select()
      .from(trainingCosts)
      .where(eq(trainingCosts.sessionId, sessionId))
      .orderBy(desc(trainingCosts.createdAt));

    const [sumRes] = await db
      .select({ total: sql<string>`coalesce(sum(${trainingCosts.amount}), 0)` })
      .from(trainingCosts)
      .where(eq(trainingCosts.sessionId, sessionId));

    res.json({ costs, totalAmount: Number(sumRes?.total || 0) });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

trainingRouter.post('/sessions/:sessionId/costs', async (req: AuthRequest, res) => {
  try {
    const { sessionId } = req.params;
    const data = req.body;

    if (!data.costCategory || !data.amount) {
      return res.status(400).json({ error: 'Cost Category and Amount are required' });
    }

    const [cost] = await db
      .insert(trainingCosts)
      .values({
        sessionId,
        costCategory: data.costCategory,
        amount: String(data.amount),
        currency: data.currency || 'PKR',
        vendor: data.vendor || null,
        invoiceReference: data.invoiceReference || null,
        expenseDate: data.expenseDate || new Date().toISOString().split('T')[0],
        approvedAmount: data.approvedAmount ? String(data.approvedAmount) : String(data.amount),
        actualAmount: String(data.amount),
        remarks: data.remarks || null,
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    // Update actualCost on session
    const [totalSum] = await db
      .select({ total: sql<string>`sum(${trainingCosts.amount})` })
      .from(trainingCosts)
      .where(eq(trainingCosts.sessionId, sessionId));

    if (totalSum?.total) {
      await db
        .update(trainingSessions)
        .set({ actualCost: totalSum.total, updatedAt: new Date() })
        .where(eq(trainingSessions.id, sessionId));
    }

    res.status(201).json(cost);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// ==========================================
// 11. TRAINING EVALUATION & EFFECTIVENESS
// ==========================================
async function fetchTrainingEvaluations(params: { sessionId?: string; companyId?: string }) {
  const sessionId = String(params.sessionId || '').trim();
  const companyId = String(params.companyId || '').trim();

  if (sessionId && sessionId !== 'ALL' && !isValidUuid(sessionId)) {
    return { status: 400 as const, payload: { error: 'Invalid training session identifier.' } };
  }
  if (companyId && !isValidUuid(companyId)) {
    return { status: 400 as const, payload: { error: 'Invalid company identifier.' } };
  }

  const conditions: any[] = [];
  if (sessionId && sessionId !== 'ALL') {
    conditions.push(eq(trainingEvaluations.sessionId, sessionId));
  }
  if (companyId) {
    conditions.push(eq(trainingSessions.companyId, companyId));
  }

  const rows = await db
    .select({
      id: trainingEvaluations.id,
      sessionId: trainingEvaluations.sessionId,
      employeeId: trainingEvaluations.employeeId,
      evaluatorType: trainingEvaluations.evaluatorType,
      contentRating: trainingEvaluations.contentRating,
      trainerRating: trainingEvaluations.trainerRating,
      logisticsRating: trainingEvaluations.logisticsRating,
      overallSatisfaction: trainingEvaluations.overallSatisfaction,
      learningGainedScore: trainingEvaluations.learningGainedScore,
      recommendationScore: trainingEvaluations.recommendationScore,
      keyTakeaways: trainingEvaluations.keyTakeaways,
      comments: trainingEvaluations.comments,
      feedbackDate: trainingEvaluations.feedbackDate,
      createdAt: trainingEvaluations.createdAt,
      employeeCode: employees.employeeId,
      employeeFullName: employees.fullName,
      batchNumber: trainingSessions.sessionCode,
      sessionTitle: trainingSessions.sessionTitle,
    })
    .from(trainingEvaluations)
    .innerJoin(employees, eq(trainingEvaluations.employeeId, employees.id))
    .innerJoin(trainingSessions, eq(trainingEvaluations.sessionId, trainingSessions.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(trainingEvaluations.createdAt));

  return {
    status: 200 as const,
    payload: rows.map((row) => normalizeEvaluationRecord(row)),
  };
}

async function createTrainingEvaluation(req: AuthRequest, sessionIdInput: unknown, body: any) {
  const sessionId = String(sessionIdInput || '').trim();
  const employeeId = String(body?.employeeId || '').trim();

  if (!sessionId || !isValidUuid(sessionId)) {
    return { status: 400 as const, payload: { error: 'A valid Cohort Batch (sessionId) is required.' } };
  }
  if (!employeeId || !isValidUuid(employeeId)) {
    return { status: 400 as const, payload: { error: 'A valid Employee Participant (employeeId) is required.' } };
  }

  const trainerParsed = parseStrictRating(body?.trainerRating, 4, 'Trainer');
  if (trainerParsed.error) return { status: 400 as const, payload: { error: trainerParsed.error } };

  const contentParsed = parseStrictRating(body?.contentRating, 4, 'Content');
  if (contentParsed.error) return { status: 400 as const, payload: { error: contentParsed.error } };

  const facilitiesParsed = parseStrictRating(body?.facilitiesRating ?? body?.logisticsRating, 4, 'Facility');
  if (facilitiesParsed.error) return { status: 400 as const, payload: { error: facilitiesParsed.error } };

  const overallParsed = parseStrictRating(body?.overallRating ?? body?.overallSatisfaction, 4, 'Overall');
  if (overallParsed.error) return { status: 400 as const, payload: { error: overallParsed.error } };

  const learningParsed = parseStrictRating(
    body?.learningGainedScore ?? overallParsed.value,
    Number(overallParsed.value),
    'Learning'
  );
  if (learningParsed.error) return { status: 400 as const, payload: { error: learningParsed.error } };

  const recParsed =
    body?.recommendationScore !== undefined && body?.recommendationScore !== null && body?.recommendationScore !== ''
      ? parseStrictRating(body.recommendationScore, 5, 'Recommendation')
      : { value: body?.recommendToColleagues === false ? '1.0' : '5.0' };
  if (recParsed.error) return { status: 400 as const, payload: { error: recParsed.error } };

  const evaluatorType =
    String(body?.evaluationLevel || body?.evaluatorType || 'LEVEL_1_REACTION').trim().slice(0, 30) ||
    'LEVEL_1_REACTION';

  const hasSplitFields = body?.keyLearnings !== undefined || body?.applicabilityToWork !== undefined;
  const keyTakeaways = hasSplitFields
    ? encodeKeyTakeaways(String(body?.keyLearnings || ''), String(body?.applicabilityToWork || ''))
    : String(body?.keyTakeaways || '').trim() || null;

  const comments = String(body?.feedbackComments ?? body?.comments ?? '').trim() || null;
  const feedbackDate = parseDateToDb(body?.feedbackDate) || new Date().toISOString().split('T')[0];

  const [session] = await db
    .select({
      id: trainingSessions.id,
      batchNumber: trainingSessions.sessionCode,
      sessionTitle: trainingSessions.sessionTitle,
    })
    .from(trainingSessions)
    .where(eq(trainingSessions.id, sessionId));

  if (!session) {
    return { status: 404 as const, payload: { error: 'Selected training batch does not exist.' } };
  }

  const [emp] = await db
    .select({
      id: employees.id,
      employeeCode: employees.employeeId,
      fullName: employees.fullName,
    })
    .from(employees)
    .where(eq(employees.id, employeeId));

  if (!emp) {
    return { status: 404 as const, payload: { error: 'Selected employee participant does not exist.' } };
  }

  const [existing] = await db
    .select({ id: trainingEvaluations.id })
    .from(trainingEvaluations)
    .where(
      and(
        eq(trainingEvaluations.sessionId, sessionId),
        eq(trainingEvaluations.employeeId, employeeId),
        eq(trainingEvaluations.evaluatorType, evaluatorType)
      )
    );

  if (existing) {
    return {
      status: 409 as const,
      payload: { error: 'This participant has already submitted an evaluation for this batch.' },
    };
  }

  try {
    const [evaluation] = await db
      .insert(trainingEvaluations)
      .values({
        sessionId,
        employeeId,
        evaluatorType,
        contentRating: contentParsed.value,
        trainerRating: trainerParsed.value,
        logisticsRating: facilitiesParsed.value,
        overallSatisfaction: overallParsed.value,
        learningGainedScore: learningParsed.value,
        recommendationScore: recParsed.value,
        keyTakeaways,
        comments,
        feedbackDate,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'TRAINING',
      tableName: 'training_evaluations',
      recordId: evaluation.id,
      newState: {
        sessionId,
        employeeId,
        evaluatorType,
        overallRating: overallParsed.value,
      },
    });

    return {
      status: 201 as const,
      payload: normalizeEvaluationRecord({
        ...evaluation,
        employeeCode: emp.employeeCode,
        employeeFullName: emp.fullName,
        batchNumber: session.batchNumber,
        sessionTitle: session.sessionTitle,
      }),
    };
  } catch (err: any) {
    if (isDuplicateEvaluationError(err)) {
      return {
        status: 409 as const,
        payload: { error: 'This participant has already submitted an evaluation for this batch.' },
      };
    }
    throw err;
  }
}

trainingRouter.get('/evaluations', async (req: AuthRequest, res) => {
  try {
    const result = await fetchTrainingEvaluations({
      sessionId: req.query.sessionId as string | undefined,
      companyId: req.query.companyId as string | undefined,
    });
    res.status(result.status).json(result.payload);
  } catch (err: any) {
    res.status(500).json({ error: err?.cause?.message || err.message || 'Failed to fetch evaluations' });
  }
});

trainingRouter.post('/evaluations', async (req: AuthRequest, res) => {
  try {
    const result = await createTrainingEvaluation(req, req.body?.sessionId, req.body || {});
    res.status(result.status).json(result.payload);
  } catch (err: any) {
    res.status(400).json({ error: err?.cause?.message || err.message || 'Failed to submit evaluation' });
  }
});

trainingRouter.get('/sessions/:sessionId/evaluations', async (req: AuthRequest, res) => {
  try {
    const result = await fetchTrainingEvaluations({ sessionId: req.params.sessionId });
    if (result.status !== 200) {
      return res.status(result.status).json(result.payload);
    }

    const evaluations = result.payload;
    const count = evaluations.length;
    const avg = (getter: (item: any) => number) =>
      count > 0 ? (evaluations.reduce((sum, item) => sum + getter(item), 0) / count).toFixed(1) : '0.0';

    res.json({
      evaluations,
      averages: {
        content: avg((item) => item.contentRating),
        trainer: avg((item) => item.trainerRating),
        logistics: avg((item) => item.facilitiesRating),
        overall: avg((item) => item.overallRating),
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.cause?.message || err.message });
  }
});

trainingRouter.post('/sessions/:sessionId/evaluations', async (req: AuthRequest, res) => {
  try {
    const result = await createTrainingEvaluation(req, req.params.sessionId, req.body || {});
    res.status(result.status).json(result.payload);
  } catch (err: any) {
    res.status(400).json({ error: err?.cause?.message || err.message || 'Failed to submit evaluation' });
  }
});

// ==========================================
// 12. TRAINING CERTIFICATIONS
// ==========================================
trainingRouter.get('/certifications', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const employeeId = req.query.employeeId as string;
    const status = req.query.status as string;

    const conditions: any[] = [];
    if (companyId) conditions.push(eq(trainingCertifications.companyId, companyId));
    if (employeeId) conditions.push(eq(trainingCertifications.employeeId, employeeId));
    if (status) conditions.push(eq(trainingCertifications.status, status));

    const certs = await db
      .select({
        id: trainingCertifications.id,
        companyId: trainingCertifications.companyId,
        employeeId: trainingCertifications.employeeId,
        programId: trainingCertifications.programId,
        sessionId: trainingCertifications.sessionId,
        certificateNumber: trainingCertifications.certificateNumber,
        certificateName: trainingCertifications.certificateName,
        issuingOrganization: trainingCertifications.issuingOrganization,
        issueDate: trainingCertifications.issueDate,
        expiryDate: trainingCertifications.expiryDate,
        documentUrl: trainingCertifications.documentUrl,
        status: trainingCertifications.status,
        createdAt: trainingCertifications.createdAt,
        employeeCode: employees.employeeId,
        employeeFullName: employees.fullName,
        programName: trainingPrograms.programName,
        sessionCode: trainingSessions.sessionCode,
      })
      .from(trainingCertifications)
      .innerJoin(employees, eq(trainingCertifications.employeeId, employees.id))
      .leftJoin(trainingPrograms, eq(trainingCertifications.programId, trainingPrograms.id))
      .leftJoin(trainingSessions, eq(trainingCertifications.sessionId, trainingSessions.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(trainingCertifications.issueDate));

    res.json(certs);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

trainingRouter.post('/certifications', async (req: AuthRequest, res) => {
  try {
    const data = req.body;
    if (!data.companyId || !data.employeeId || !data.certificateName || !data.issuingOrganization || !data.issueDate) {
      return res.status(400).json({ error: 'Company, Employee, Certificate Name, Issuing Org, and Issue Date are required' });
    }

    const certNumber = data.certificateNumber || `CERT-${Date.now().toString().slice(-6)}`;

    const [cert] = await db
      .insert(trainingCertifications)
      .values({
        companyId: data.companyId,
        employeeId: data.employeeId,
        programId: data.programId || null,
        sessionId: data.sessionId || null,
        certificateNumber: certNumber,
        certificateName: data.certificateName.trim(),
        issuingOrganization: data.issuingOrganization.trim(),
        issueDate: data.issueDate,
        expiryDate: data.expiryDate || null,
        documentUrl: data.documentUrl || null,
        status: data.status || 'ACTIVE',
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'TRAINING',
      tableName: 'training_certifications',
      recordId: cert.id,
      newState: cert,
    });

    res.status(201).json(cert);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// ==========================================
// 13. EMPLOYEE TRAINING HISTORY (INSIDE EMPLOYEE PROFILE)
// ==========================================
trainingRouter.get('/employee-history/:employeeId', async (req: AuthRequest, res) => {
  try {
    const { employeeId } = req.params;

    const attendedSessions = await db
      .select({
        participantId: trainingParticipants.id,
        sessionId: trainingSessions.id,
        sessionCode: trainingSessions.sessionCode,
        sessionTitle: trainingSessions.sessionTitle,
        programName: trainingPrograms.programName,
        category: trainingPrograms.category,
        trainingType: trainingSessions.sessionType,
        startDate: trainingSessions.startDate,
        endDate: trainingSessions.endDate,
        totalDurationHours: trainingSessions.totalDurationHours,
        attendanceStatus: trainingParticipants.attendanceStatus,
        completionStatus: trainingParticipants.completionStatus,
        resultStatus: trainingParticipants.resultStatus,
        isCertified: trainingParticipants.isCertified,
        trainerName: trainingTrainers.trainerName,
      })
      .from(trainingParticipants)
      .innerJoin(trainingSessions, eq(trainingParticipants.sessionId, trainingSessions.id))
      .innerJoin(trainingPrograms, eq(trainingSessions.programId, trainingPrograms.id))
      .leftJoin(trainingTrainers, eq(trainingSessions.trainerId, trainingTrainers.id))
      .where(eq(trainingParticipants.employeeId, employeeId))
      .orderBy(desc(trainingSessions.startDate));

    const certifications = await db
      .select()
      .from(trainingCertifications)
      .where(eq(trainingCertifications.employeeId, employeeId))
      .orderBy(desc(trainingCertifications.issueDate));

    const skills = await db
      .select({
        id: employeeSkillAssessments.id,
        skillId: employeeSkillAssessments.skillId,
        skillCode: skillsMaster.skillCode,
        skillName: skillsMaster.skillName,
        category: skillsMaster.category,
        currentProficiency: employeeSkillAssessments.currentProficiency,
        requiredProficiency: employeeSkillAssessments.requiredProficiency,
        proficiencyGap: employeeSkillAssessments.proficiencyGap,
        lastAssessedDate: employeeSkillAssessments.lastAssessedDate,
      })
      .from(employeeSkillAssessments)
      .innerJoin(skillsMaster, eq(employeeSkillAssessments.skillId, skillsMaster.id))
      .where(eq(employeeSkillAssessments.employeeId, employeeId));

    res.json({
      attendedSessions,
      certifications,
      skills,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 14. SKILLS MASTER & SKILLS MATRIX
// ==========================================
trainingRouter.get('/skills', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const category = req.query.category as string;

    const conditions: any[] = [];
    if (companyId) conditions.push(eq(skillsMaster.companyId, companyId));
    if (category) conditions.push(eq(skillsMaster.category, category));

    const skills = await db
      .select()
      .from(skillsMaster)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(skillsMaster.skillName);

    res.json(skills);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

trainingRouter.post('/skills', async (req: AuthRequest, res) => {
  try {
    const data = req.body;
    if (!data.companyId || !data.skillCode || !data.skillName) {
      return res.status(400).json({ error: 'Company, Skill Code, and Skill Name are required' });
    }

    const [skill] = await db
      .insert(skillsMaster)
      .values({
        companyId: data.companyId,
        skillCode: data.skillCode.toUpperCase().trim(),
        skillName: data.skillName.trim(),
        category: data.category || 'TECHNICAL',
        description: data.description || null,
        status: data.status || 'ACTIVE',
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    res.status(201).json(skill);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

trainingRouter.get('/skills/matrix', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const departmentId = req.query.departmentId as string;

    const empConditions: any[] = [eq(employees.status, 'ACTIVE')];
    if (companyId) empConditions.push(eq(employees.companyId, companyId));
    if (departmentId) empConditions.push(eq(employees.departmentId, departmentId));

    const activeEmployees = await db
      .select({
        id: employees.id,
        employeeCode: employees.employeeId,
        fullName: employees.fullName,
        departmentName: departments.departmentName,
      })
      .from(employees)
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(and(...empConditions))
      .orderBy(employees.fullName)
      .limit(50);

    const skills = await db
      .select()
      .from(skillsMaster)
      .where(companyId ? eq(skillsMaster.companyId, companyId) : undefined)
      .orderBy(skillsMaster.skillName);

    const assessmentConditions: any[] = [];
    if (companyId) assessmentConditions.push(eq(employees.companyId, companyId));
    if (departmentId) assessmentConditions.push(eq(employees.departmentId, departmentId));

    const assessments = await db
      .select({
        id: employeeSkillAssessments.id,
        employeeId: employeeSkillAssessments.employeeId,
        skillId: employeeSkillAssessments.skillId,
        currentProficiency: employeeSkillAssessments.currentProficiency,
        requiredProficiency: employeeSkillAssessments.requiredProficiency,
        proficiencyGap: employeeSkillAssessments.proficiencyGap,
        lastAssessedDate: employeeSkillAssessments.lastAssessedDate,
        evidenceReference: employeeSkillAssessments.evidenceReference,
        developmentAction: employeeSkillAssessments.developmentAction,
        employeeCode: employees.employeeId,
        employeeName: employees.fullName,
        departmentName: departments.departmentName,
        skillCode: skillsMaster.skillCode,
        skillName: skillsMaster.skillName,
        category: skillsMaster.category,
      })
      .from(employeeSkillAssessments)
      .innerJoin(employees, eq(employeeSkillAssessments.employeeId, employees.id))
      .innerJoin(skillsMaster, eq(employeeSkillAssessments.skillId, skillsMaster.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(assessmentConditions.length ? and(...assessmentConditions) : undefined)
      .orderBy(employees.fullName, skillsMaster.skillName);

    res.json({
      employees: activeEmployees,
      skills,
      assessments,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

trainingRouter.post('/skills/assess', async (req: AuthRequest, res) => {
  try {
    const { employeeId, skillId, currentProficiency, requiredProficiency, evidenceReference, developmentAction } = req.body;

    if (!employeeId || !skillId) {
      return res.status(400).json({ error: 'Employee and Skill are required' });
    }

    const curr = Number(currentProficiency || 1);
    const reqP = Number(requiredProficiency || 3);
    const gap = Math.max(0, reqP - curr);

    const [existing] = await db
      .select()
      .from(employeeSkillAssessments)
      .where(and(eq(employeeSkillAssessments.employeeId, employeeId), eq(employeeSkillAssessments.skillId, skillId)));

    if (existing) {
      const [updated] = await db
        .update(employeeSkillAssessments)
        .set({
          currentProficiency: curr,
          requiredProficiency: reqP,
          proficiencyGap: gap,
          lastAssessedDate: new Date().toISOString().split('T')[0],
          assessedBy: req.dbUser?.id || null,
          evidenceReference: evidenceReference || existing.evidenceReference,
          developmentAction: developmentAction || existing.developmentAction,
          updatedAt: new Date(),
        })
        .where(eq(employeeSkillAssessments.id, existing.id))
        .returning();
      return res.json(updated);
    }

    const [inserted] = await db
      .insert(employeeSkillAssessments)
      .values({
        employeeId,
        skillId,
        currentProficiency: curr,
        requiredProficiency: reqP,
        proficiencyGap: gap,
        lastAssessedDate: new Date().toISOString().split('T')[0],
        assessedBy: req.dbUser?.id || null,
        evidenceReference: evidenceReference || null,
        developmentAction: developmentAction || null,
      })
      .returning();

    res.status(201).json(inserted);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// ==========================================
// 15. INDIVIDUAL DEVELOPMENT PLANS (IDP)
// ==========================================
trainingRouter.get('/idps', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const employeeId = req.query.employeeId as string;
    const status = req.query.status as string;

    const conditions: any[] = [];
    if (companyId) conditions.push(eq(individualDevelopmentPlans.companyId, companyId));
    if (employeeId) conditions.push(eq(individualDevelopmentPlans.employeeId, employeeId));
    if (status) conditions.push(eq(individualDevelopmentPlans.status, status));

    const idps = await db
      .select({
        id: individualDevelopmentPlans.id,
        companyId: individualDevelopmentPlans.companyId,
        employeeId: individualDevelopmentPlans.employeeId,
        planTitle: individualDevelopmentPlans.planTitle,
        developmentObjective: individualDevelopmentPlans.developmentObjective,
        competencyId: individualDevelopmentPlans.competencyId,
        targetDate: individualDevelopmentPlans.targetDate,
        reviewDate: individualDevelopmentPlans.reviewDate,
        mentorEmployeeId: individualDevelopmentPlans.mentorEmployeeId,
        progressPercentage: individualDevelopmentPlans.progressPercentage,
        status: individualDevelopmentPlans.status,
        notes: individualDevelopmentPlans.notes,
        createdAt: individualDevelopmentPlans.createdAt,
        employeeCode: employees.employeeId,
        employeeFullName: employees.fullName,
        competencyName: competencyLibrary.competencyName,
      })
      .from(individualDevelopmentPlans)
      .innerJoin(employees, eq(individualDevelopmentPlans.employeeId, employees.id))
      .leftJoin(competencyLibrary, eq(individualDevelopmentPlans.competencyId, competencyLibrary.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(individualDevelopmentPlans.createdAt));

    // Get activities for each IDP
    const allActivities = await db.select().from(idpActivities);
    const actMap = new Map<string, any[]>();
    for (const act of allActivities) {
      const list = actMap.get(act.idpId) || [];
      list.push(act);
      actMap.set(act.idpId, list);
    }

    const enriched = idps.map((p) => ({
      ...p,
      activities: actMap.get(p.id) || [],
    }));

    res.json(enriched);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

trainingRouter.post('/idps', async (req: AuthRequest, res) => {
  try {
    const data = req.body;
    if (!data.companyId || !data.employeeId || !data.planTitle || !data.developmentObjective || !data.targetDate) {
      return res.status(400).json({ error: 'Company, Employee, Plan Title, Objective and Target Date are required' });
    }

    const [idp] = await db
      .insert(individualDevelopmentPlans)
      .values({
        companyId: data.companyId,
        employeeId: data.employeeId,
        planTitle: data.planTitle.trim(),
        developmentObjective: data.developmentObjective.trim(),
        competencyId: data.competencyId || null,
        targetDate: data.targetDate,
        reviewDate: data.reviewDate || null,
        mentorEmployeeId: data.mentorEmployeeId || null,
        progressPercentage: '0.00',
        status: data.status || 'ACTIVE',
        notes: data.notes || null,
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    // If initial activities provided
    if (Array.isArray(data.activities) && data.activities.length > 0) {
      for (const act of data.activities) {
        if (act.title) {
          await db.insert(idpActivities).values({
            idpId: idp.id,
            activityType: act.activityType || 'TRAINING',
            title: act.title,
            description: act.description || null,
            targetDate: act.targetDate || data.targetDate,
            status: 'PENDING',
          });
        }
      }
    }

    res.status(201).json(idp);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

trainingRouter.post('/idps/:id/activities', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const data = req.body;

    if (!data.title) return res.status(400).json({ error: 'Title is required' });

    const [activity] = await db
      .insert(idpActivities)
      .values({
        idpId: id,
        activityType: data.activityType || 'TRAINING',
        title: data.title.trim(),
        description: data.description || null,
        programId: data.programId || null,
        targetDate: data.targetDate || null,
        progressPercentage: data.progressPercentage ? String(data.progressPercentage) : '0.00',
        status: data.status || 'PENDING',
      })
      .returning();

    res.status(201).json(activity);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// ==========================================
// 16. TRAINING SETTINGS
// ==========================================
trainingRouter.get('/settings', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    if (!companyId) return res.status(400).json({ error: 'companyId is required' });

    let [settings] = await db.select().from(trainingSettings).where(eq(trainingSettings.companyId, companyId));

    if (!settings) {
      [settings] = await db
        .insert(trainingSettings)
        .values({
          companyId,
          passingScorePercentage: '70.00',
          annualTrainingHoursTarget: 40,
          certExpiryWarningDays: 30,
          allowSelfNomination: true,
          requireManagerApproval: true,
          defaultEvaluationScale: '5_POINT',
        })
        .returning();
    }

    res.json(settings);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

trainingRouter.post('/settings', async (req: AuthRequest, res) => {
  try {
    const data = req.body;
    if (!data.companyId) return res.status(400).json({ error: 'companyId is required' });

    let [existing] = await db.select().from(trainingSettings).where(eq(trainingSettings.companyId, data.companyId));

    if (existing) {
      const [updated] = await db
        .update(trainingSettings)
        .set({
          passingScorePercentage: data.passingScorePercentage !== undefined ? String(data.passingScorePercentage) : existing.passingScorePercentage,
          annualTrainingHoursTarget: data.annualTrainingHoursTarget !== undefined ? Number(data.annualTrainingHoursTarget) : existing.annualTrainingHoursTarget,
          certExpiryWarningDays: data.certExpiryWarningDays !== undefined ? Number(data.certExpiryWarningDays) : existing.certExpiryWarningDays,
          allowSelfNomination: data.allowSelfNomination !== undefined ? Boolean(data.allowSelfNomination) : existing.allowSelfNomination,
          requireManagerApproval: data.requireManagerApproval !== undefined ? Boolean(data.requireManagerApproval) : existing.requireManagerApproval,
          defaultEvaluationScale: data.defaultEvaluationScale || existing.defaultEvaluationScale,
          updatedAt: new Date(),
          updatedBy: req.dbUser?.id || null,
        })
        .where(eq(trainingSettings.id, existing.id))
        .returning();
      return res.json(updated);
    }

    const [created] = await db
      .insert(trainingSettings)
      .values({
        companyId: data.companyId,
        passingScorePercentage: data.passingScorePercentage ? String(data.passingScorePercentage) : '70.00',
        annualTrainingHoursTarget: data.annualTrainingHoursTarget ? Number(data.annualTrainingHoursTarget) : 40,
        certExpiryWarningDays: data.certExpiryWarningDays ? Number(data.certExpiryWarningDays) : 30,
        allowSelfNomination: data.allowSelfNomination !== undefined ? Boolean(data.allowSelfNomination) : true,
        requireManagerApproval: data.requireManagerApproval !== undefined ? Boolean(data.requireManagerApproval) : true,
        defaultEvaluationScale: data.defaultEvaluationScale || '5_POINT',
        updatedBy: req.dbUser?.id || null,
      })
      .returning();

    res.status(201).json(created);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// ==========================================
// 17. REPORTS & EXPORT AGGREGATES
// ==========================================
trainingRouter.get('/reports/summary', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;

    const programs = await db
      .select({
        category: trainingPrograms.category,
        count: sql<number>`count(*)`,
        totalDuration: sql<string>`sum(${trainingPrograms.durationHours})`,
      })
      .from(trainingPrograms)
      .where(companyId ? eq(trainingPrograms.companyId, companyId) : undefined)
      .groupBy(trainingPrograms.category);

    const sessionStatusBreakdown = await db
      .select({
        status: trainingSessions.status,
        count: sql<number>`count(*)`,
      })
      .from(trainingSessions)
      .where(companyId ? eq(trainingSessions.companyId, companyId) : undefined)
      .groupBy(trainingSessions.status);

    const costBreakdown = await db
      .select({
        costCategory: trainingCosts.costCategory,
        total: sql<string>`sum(${trainingCosts.amount})`,
      })
      .from(trainingCosts)
      .groupBy(trainingCosts.costCategory);

    res.json({
      programsByCategory: programs,
      sessionsByStatus: sessionStatusBreakdown,
      costsByCategory: costBreakdown,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 18. DEMO SEEDER ENDPOINT
// ==========================================
trainingRouter.post('/seed-demo', async (_req, res) => {
  return res.status(410).json({ error: 'Seed demo endpoints have been permanently decommissioned.' });
  try {
    let companyId = (req.body.companyId || req.query.companyId) as string;

    if (!companyId) {
      const [firstComp] = await db.select().from(companies).limit(1);
      if (!firstComp) {
        return res.status(400).json({ error: 'No company found. Please seed organization first.' });
      }
      companyId = firstComp.id;
    }

    // Get employees of this company
    const compEmployees = await db.select().from(employees).where(eq(employees.companyId, companyId)).limit(10);
    const [dept1] = await db.select().from(departments).where(eq(departments.companyId, companyId)).limit(1);
    const [loc1] = await db.select().from(locations).where(eq(locations.companyId, companyId)).limit(1);

    // 1. Seed Training Settings
    await db
      .insert(trainingSettings)
      .values({
        companyId,
        passingScorePercentage: '75.00',
        annualTrainingHoursTarget: 40,
        certExpiryWarningDays: 45,
        allowSelfNomination: true,
        requireManagerApproval: true,
        defaultEvaluationScale: '5_POINT',
      })
      .onConflictDoNothing();

    // 2. Seed Providers
    const [prov1] = await db
      .insert(trainingProviders)
      .values({
        companyId,
        providerCode: 'PROV-GLOBAL-01',
        providerName: 'Global Corporate Academy & Certifications',
        providerType: 'CERTIFICATION_BODY',
        contactPerson: 'David Vance',
        email: 'contact@globalacademy.org',
        phone: '+1-555-019-2831',
        city: 'Metropolis',
        rating: '4.85',
        status: 'ACTIVE',
      })
      .onConflictDoNothing()
      .returning();

    const [prov2] = await db
      .insert(trainingProviders)
      .values({
        companyId,
        providerCode: 'PROV-APEX-02',
        providerName: 'Apex Cloud & Software Institute',
        providerType: 'INSTITUTE',
        contactPerson: 'Elena Rostova',
        email: 'admissions@apexcloud.edu',
        phone: '+1-555-014-9922',
        city: 'San Francisco',
        rating: '4.92',
        status: 'ACTIVE',
      })
      .onConflictDoNothing()
      .returning();

    const providerId = prov1?.id || prov2?.id;

    // 3. Seed Programs
    const seededPrograms = await db
      .insert(trainingPrograms)
      .values([
        {
          companyId,
          programCode: 'TRN-SEC-001',
          programName: 'Information Security & Data Protection (ISO 27001)',
          category: 'COMPLIANCE',
          trainingType: 'INTERNAL',
          deliveryMethod: 'VIRTUAL',
          durationHours: '12.00',
          description: 'Mandatory annual cybersecurity compliance training covering phishing awareness, encryption, password policies, and GDPR data handling.',
          objectives: 'Ensure 100% adherence to information security standards and eliminate insider data risks.',
          learningOutcomes: 'Employees understand threat vectors, data privacy fundamentals, and incident reporting channels.',
          targetAudience: 'All active employees and contractors across all corporate departments.',
          applicableDepartmentId: dept1?.id || null,
          isCertificationApplicable: true,
          validityMonths: 12,
          isActive: true,
          status: 'ACTIVE',
        },
        {
          companyId,
          programCode: 'TRN-DEV-002',
          programName: 'Full-Stack TypeScript & React Architecture Mastery',
          category: 'TECHNICAL',
          trainingType: 'HYBRID',
          deliveryMethod: 'WORKSHOP',
          durationHours: '32.00',
          description: 'Advanced modern web engineering curriculum: Strict typing, modern React 19 architecture, asynchronous state patterns, and API integration.',
          objectives: 'Upskill engineers to build scalable, fault-tolerant enterprise web applications.',
          learningOutcomes: 'Write clean idiomatic TypeScript, handle complex client-server synchronization, and prevent UI regressions.',
          targetAudience: 'Software Engineers, Frontend Developers, Tech Leads.',
          isCertificationApplicable: true,
          validityMonths: 24,
          isActive: true,
          status: 'ACTIVE',
        },
        {
          companyId,
          programCode: 'TRN-LDR-003',
          programName: 'Executive Leadership & High-Performance Team Coaching',
          category: 'LEADERSHIP',
          trainingType: 'EXTERNAL',
          deliveryMethod: 'CLASSROOM',
          durationHours: '16.00',
          description: 'Intensive coaching for team leaders, department heads, and managers on situational leadership, active listening, and conflict de-escalation.',
          objectives: 'Foster inspiring managerial leadership, reduce turnover, and elevate employee engagement.',
          learningOutcomes: 'Master constructive performance reviews, delegation matrices, and motivational frameworks.',
          targetAudience: 'Supervisors, Team Leads, Assistant Managers, Department Heads.',
          isCertificationApplicable: true,
          validityMonths: 36,
          isActive: true,
          status: 'ACTIVE',
        },
        {
          companyId,
          programCode: 'TRN-HSE-004',
          programName: 'Occupational Health, Safety & Emergency Response',
          category: 'HEALTH_SAFETY',
          trainingType: 'INTERNAL',
          deliveryMethod: 'CLASSROOM',
          durationHours: '8.00',
          description: 'Workplace hazard identification, emergency evacuation protocols, first aid fundamentals, and physical security compliance.',
          objectives: 'Zero workplace accidents and total preparedness for facility emergencies.',
          learningOutcomes: 'Operate fire suppression apparatus, administer basic CPR/AED, and conduct job safety analyses.',
          targetAudience: 'Plant staff, office floor wardens, operations team, facilities personnel.',
          isCertificationApplicable: true,
          validityMonths: 12,
          isActive: true,
          status: 'ACTIVE',
        },
        {
          companyId,
          programCode: 'TRN-SFT-005',
          programName: 'Strategic Business Communication & Executive Presentations',
          category: 'SOFT_SKILLS',
          trainingType: 'INTERNAL',
          deliveryMethod: 'WORKSHOP',
          durationHours: '10.00',
          description: 'Refining verbal presentation presence, structured email diplomacy, storytelling with metrics, and stakeholder negotiations.',
          objectives: 'Empower staff to articulate strategic ideas with clarity, brevity, and persuasive conviction.',
          learningOutcomes: 'Structure slide decks effectively, deliver boardroom briefings without anxiety, and handle hostile questions.',
          targetAudience: 'Product Managers, Business Analysts, Operations Executives, Sales Staff.',
          isCertificationApplicable: false,
          validityMonths: 0,
          isActive: true,
          status: 'ACTIVE',
        },
      ])
      .onConflictDoNothing()
      .returning();

    // 4. Seed Trainers
    const [trainer1] = await db
      .insert(trainingTrainers)
      .values({
        companyId,
        trainerType: 'EXTERNAL',
        trainerName: 'Marcus Sterling',
        organization: 'Global Corporate Academy & Certifications',
        email: 'marcus.sterling@globalacademy.org',
        phone: '+1-555-081-3329',
        expertise: 'ISO 27001 Security, CISSP, Threat Modeling',
        feePerDay: '1200.00',
        rating: '4.90',
        status: 'ACTIVE',
      })
      .onConflictDoNothing()
      .returning();

    let internalEmpId = compEmployees[0]?.id;
    const [trainer2] = await db
      .insert(trainingTrainers)
      .values({
        companyId,
        trainerType: 'INTERNAL',
        employeeId: internalEmpId || null,
        trainerName: compEmployees[0]?.fullName || 'Sarah Jenkins',
        organization: 'Internal Faculty',
        email: compEmployees[0]?.officialEmail || 'sarah.j@company.com',
        expertise: 'Software Engineering, Full-Stack Architecture',
        feePerDay: '0.00',
        rating: '4.80',
        status: 'ACTIVE',
      })
      .onConflictDoNothing()
      .returning();

    // 5. Seed Sessions & Batches
    const prog1 = seededPrograms[0] || (await db.select().from(trainingPrograms).where(eq(trainingPrograms.companyId, companyId)).limit(1))[0];
    const prog2 = seededPrograms[1] || prog1;

    let sess1: any = null;
    let sess2: any = null;

    if (prog1) {
      [sess1] = await db
        .insert(trainingSessions)
        .values({
          companyId,
          sessionCode: 'BATCH-2026-Q4-01',
          sessionTitle: 'Q4 Enterprise Cybersecurity & Data Privacy Bootcamp',
          programId: prog1.id,
          sessionType: 'INTERNAL',
          trainerId: trainer1?.id || null,
          startDate: '2026-10-15',
          endDate: '2026-10-18',
          startTime: '09:00',
          endTime: '12:00',
          venue: 'Virtual Enterprise Classroom (Meet)',
          totalDurationHours: '12.00',
          capacity: 40,
          status: 'SCHEDULED',
          budgetedCost: '4500.00',
          actualCost: '3200.00',
          remarks: 'Mandatory attendance for all certified staff. Recordings available on intranet.',
        })
        .onConflictDoNothing()
        .returning();
    }

    if (prog2) {
      [sess2] = await db
        .insert(trainingSessions)
        .values({
          companyId,
          sessionCode: 'BATCH-2026-Q3-02',
          sessionTitle: 'Full-Stack TypeScript & Design Patterns Cohort',
          programId: prog2.id,
          sessionType: 'INTERNAL',
          trainerId: trainer2?.id || null,
          locationId: loc1?.id || null,
          venue: 'Executive Tech Lab - Floor 3',
          startDate: '2026-09-01',
          endDate: '2026-09-10',
          startTime: '14:00',
          endTime: '17:00',
          totalDurationHours: '32.00',
          capacity: 25,
          status: 'COMPLETED',
          budgetedCost: '6000.00',
          actualCost: '5400.00',
          remarks: 'Completed with outstanding participant satisfaction score.',
        })
        .onConflictDoNothing()
        .returning();
    }

    // 6. Seed Participants & Enrollments
    const activeSession = sess1 || sess2;
    if (activeSession && compEmployees.length > 0) {
      for (let i = 0; i < Math.min(compEmployees.length, 4); i++) {
        const emp = compEmployees[i];
        await db
          .insert(trainingParticipants)
          .values({
            sessionId: activeSession.id,
            employeeId: emp.id,
            nominationSource: i === 0 ? 'MANDATORY' : i === 1 ? 'SELF' : 'SUPERVISOR',
            approvalStatus: 'APPROVED',
            attendanceStatus: 'CONFIRMED',
            completionStatus: activeSession.status === 'COMPLETED' ? 'COMPLETED' : 'PENDING',
            preTestScore: String(60 + i * 5),
            postTestScore: activeSession.status === 'COMPLETED' ? String(85 + i * 3) : null,
            resultStatus: activeSession.status === 'COMPLETED' ? 'PASSED' : 'PENDING',
            isCertified: activeSession.status === 'COMPLETED',
          })
          .onConflictDoNothing();

        // Seed attendance
        if (activeSession.status === 'COMPLETED') {
          await db
            .insert(trainingAttendance)
            .values({
              sessionId: activeSession.id,
              employeeId: emp.id,
              attendanceDate: '2026-09-05',
              attendanceStatus: 'PRESENT',
              attendancePercentage: '100.00',
              remarks: 'On time, active participation throughout all modules.',
            })
            .onConflictDoNothing();

          // Seed evaluation
          await db
            .insert(trainingEvaluations)
            .values({
              sessionId: activeSession.id,
              employeeId: emp.id,
              evaluatorType: 'PARTICIPANT',
              trainerRating: '5.0',
              contentRating: '5.0',
              logisticsRating: '4.0',
              overallSatisfaction: '5.0',
              learningGainedScore: '5.0',
              recommendationScore: '5.0',
              keyTakeaways: 'Gained profound clarity on TypeScript type narrowing, strict schemas, and error boundaries.',
              comments: 'Exceptional training. Hands-on coding exercises were extremely insightful.',
            })
            .onConflictDoNothing();

          // Seed certification (including 1 expiring soon to showcase alert)
          const isExpiring = i === 0;
          await db
            .insert(trainingCertifications)
            .values({
              companyId,
              certificateNumber: `CERT-${2026000 + i}`,
              employeeId: emp.id,
              programId: activeSession.programId,
              sessionId: activeSession.id,
              certificateName: 'Enterprise TypeScript Certified Practitioner',
              issuingOrganization: 'Apex Cloud & Software Institute',
              issueDate: isExpiring ? '2025-10-20' : '2026-09-10',
              expiryDate: isExpiring ? '2026-10-20' : '2028-09-10', // Expiring in 16 days!
              status: isExpiring ? 'EXPIRING' : 'ACTIVE',
            })
            .onConflictDoNothing();
        }
      }
    }

    // 7. Seed Costs
    if (activeSession) {
      await db
        .insert(trainingCosts)
        .values([
          {
            sessionId: activeSession.id,
            costCategory: 'TRAINER_FEE',
            remarks: 'Professional instructor honorarium and coaching fee',
            amount: '2800.00',
            currency: 'USD',
            vendor: 'Apex Cloud Institute',
            invoiceReference: 'INV-TRN-9021',
            expenseDate: '2026-09-12',
            approvedAmount: '2800.00',
            actualAmount: '2800.00',
          },
          {
            sessionId: activeSession.id,
            costCategory: 'TRAINING_MATERIAL',
            remarks: 'Lab cloud environment credits & official e-book licenses',
            amount: '1400.00',
            currency: 'USD',
            vendor: 'Apex Cloud Institute',
            invoiceReference: 'INV-TRN-9022',
            expenseDate: '2026-09-12',
            approvedAmount: '1400.00',
            actualAmount: '1400.00',
          },
          {
            sessionId: activeSession.id,
            costCategory: 'MEALS',
            remarks: 'Lunch and refreshment catering during in-person sessions',
            amount: '1200.00',
            currency: 'USD',
            vendor: 'Corporate Catering Services',
            invoiceReference: 'INV-TRN-9023',
            expenseDate: '2026-09-12',
            approvedAmount: '1200.00',
            actualAmount: '1200.00',
          },
        ])
        .onConflictDoNothing();
    }

    // 8. Seed Skills Master & Assessments
    const seededSkills = await db
      .insert(skillsMaster)
      .values([
        {
          companyId,
          skillCode: 'SKL-TS-01',
          skillName: 'TypeScript & JavaScript Deep Internals',
          category: 'TECHNICAL',
          description: 'Type algebra, utility types, AST transforms, strict null checks, and async runtime semantics.',
          status: 'ACTIVE',
        },
        {
          companyId,
          skillCode: 'SKL-SEC-02',
          skillName: 'Application Security & Pen-Testing',
          category: 'TECHNICAL',
          description: 'OWASP Top 10 mitigation, OAuth2 implementation, CSRF/XSS defenses, and secure code review.',
          status: 'ACTIVE',
        },
        {
          companyId,
          skillCode: 'SKL-LDR-03',
          skillName: 'Cross-Functional Team Leadership',
          category: 'LEADERSHIP',
          description: 'Managing remote teams, objective setting (OKRs), agile sprint ceremonies, and executive stakeholder alignment.',
          status: 'ACTIVE',
        },
        {
          companyId,
          skillCode: 'SKL-DAT-04',
          skillName: 'Relational Database Design & SQL Optimization',
          category: 'FUNCTIONAL',
          description: 'PostgreSQL indexing, query plan analysis, ACID transactions, and ORM performance tuning.',
          status: 'ACTIVE',
        },
      ])
      .onConflictDoNothing()
      .returning();

    if (compEmployees.length > 0 && seededSkills.length > 0) {
      for (let i = 0; i < Math.min(compEmployees.length, 3); i++) {
        const emp = compEmployees[i];
        const sk = seededSkills[i % seededSkills.length];
        await db
          .insert(employeeSkillAssessments)
          .values({
            employeeId: emp.id,
            skillId: sk.id,
            currentProficiency: 2 + i,
            requiredProficiency: 4,
            proficiencyGap: Math.max(0, 4 - (2 + i)),
            lastAssessedDate: '2026-09-15',
            evidenceReference: 'Annual Performance Appraisal 2026 & Technical Code Review',
            developmentAction: 'Enrolled in Phase 9 Specialized Masterclass',
          })
          .onConflictDoNothing();
      }
    }

    // 9. Seed Training Needs Identification (TNI / TNA)
    if (compEmployees.length > 0) {
      await db
        .insert(trainingNeeds)
        .values([
          {
            companyId,
            employeeId: compEmployees[0].id,
            skillName: 'Advanced Cloud Infrastructure Security',
            currentProficiency: 2,
            requiredProficiency: 4,
            gapIdentified: 2,
            source: 'PERFORMANCE_APPRAISAL',
            priority: 'CRITICAL',
            recommendedProgramId: prog1?.id || null,
            trainingObjective: 'Identified during annual performance appraisal as critical for upcoming SOC-2 audit compliance.',
            status: 'IDENTIFIED',
          },
          {
            companyId,
            employeeId: compEmployees[1]?.id || compEmployees[0].id,
            skillName: 'Enterprise Presentation & Stakeholder Communication',
            currentProficiency: 2,
            requiredProficiency: 3,
            gapIdentified: 1,
            source: 'SUPERVISOR_RECOMMENDATION',
            priority: 'HIGH',
            trainingObjective: 'Required by departmental director to improve presentation clarity in monthly steering committees.',
            status: 'REQUESTED',
          },
        ])
        .onConflictDoNothing();
    }

    // 10. Seed Training Requests
    if (compEmployees.length > 1) {
      await db
        .insert(trainingRequests)
        .values({
          companyId,
          requestCode: 'REQ-TRN-2026-042',
          employeeId: compEmployees[1].id,
          programId: prog2?.id || null,
          trainingType: 'INTERNAL',
          estimatedCost: '1800.00',
          justification: 'Requesting specialized certification program to lead next quarter microservices migration.',
          approvalStatus: 'SUBMITTED',
        })
        .onConflictDoNothing();
    }

    // 11. Seed Individual Development Plans (IDP)
    if (compEmployees.length > 0) {
      const [idp] = await db
        .insert(individualDevelopmentPlans)
        .values({
          companyId,
          employeeId: compEmployees[0].id,
          planTitle: 'Senior Technical Lead Fast-Track Career Path (2026-2027)',
          developmentObjective: 'Transition from Senior Developer to Principal Architect by mastering enterprise system design, security, and mentoring junior engineers.',
          targetDate: '2027-06-30',
          mentorEmployeeId: compEmployees[1]?.id || compEmployees[0].id,
          progressPercentage: '45.00',
          status: 'ACTIVE',
          notes: 'Bi-weekly 1:1 check-ins with engineering director. Formal review every quarter.',
        })
        .onConflictDoNothing()
        .returning();

      if (idp) {
        await db
          .insert(idpActivities)
          .values([
            {
              idpId: idp.id,
              activityType: 'TRAINING',
              title: 'Complete ISO 27001 Cybersecurity Certification',
              programId: prog1?.id || null,
              targetDate: '2026-10-31',
              progressPercentage: '100.00',
              status: 'COMPLETED',
              outcome: 'Certified with Distinction. Passed final examination with 94%.',
            },
            {
              idpId: idp.id,
              activityType: 'PROJECT',
              title: 'Architect Distributed Caching & Rate-Limiting Layer',
              targetDate: '2026-12-15',
              progressPercentage: '50.00',
              status: 'IN_PROGRESS',
              outcome: 'Design document approved by Architecture Review Board.',
            },
            {
              idpId: idp.id,
              activityType: 'MENTORING',
              title: 'Mentor 2 Junior Frontend Developers through PR Reviews',
              targetDate: '2027-03-31',
              progressPercentage: '25.00',
              status: 'IN_PROGRESS',
              outcome: 'Conducted 4 weekly pairing sessions.',
            },
          ])
          .onConflictDoNothing();
      }
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'TRAINING',
      tableName: 'training_programs',
      recordId: companyId,
      newState: { seeded: true, timestamp: new Date().toISOString() },
    });

    res.json({
      success: true,
      message: 'Comprehensive Phase 9 Training & Development demo dataset seeded successfully!',
    });
  } catch (err: any) {
    console.error('Error seeding training demo data:', err);
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 16. TRAINING QUIZZES & ASSESSMENTS
// ==========================================

// GET /api/training/quizzes/stats
trainingRouter.get('/quizzes/stats', async (req: AuthRequest, res) => {
  try {
    const companyId = (req.query.companyId as string) || req.dbUser?.companyId;
    if (!companyId) return res.status(400).json({ error: 'Company ID is required' });

    const stats = await QuizService.getDashboardStats(companyId);
    res.json(stats);
  } catch (err: any) {
    console.error('Failed to get quiz dashboard stats:', err);
    res.status(500).json({ error: err.message || 'Failed to retrieve stats' });
  }
});

// GET /api/training/quizzes/evaluations/pending
trainingRouter.get('/quizzes/evaluations/pending', async (req: AuthRequest, res) => {
  try {
    const companyId = (req.query.companyId as string) || req.dbUser?.companyId;
    if (!companyId) return res.status(400).json({ error: 'Company ID is required' });

    const quizId = req.query.quizId as string | undefined;
    const pending = await QuizService.getPendingEvaluations(companyId, quizId);
    res.json(pending);
  } catch (err: any) {
    console.error('Failed to get pending evaluations:', err);
    res.status(500).json({ error: err.message || 'Failed to retrieve pending evaluations' });
  }
});

// GET /api/training/quizzes/attempts/:attemptId
trainingRouter.get('/quizzes/attempts/:attemptId', async (req: AuthRequest, res) => {
  try {
    const { attemptId } = req.params;
    const detail = await QuizService.getAttemptDetail(attemptId);
    if (!detail) return res.status(404).json({ error: 'Attempt not found' });
    res.json(detail);
  } catch (err: any) {
    console.error('Failed to get attempt detail:', err);
    res.status(500).json({ error: err.message || 'Failed to retrieve attempt' });
  }
});

// POST /api/training/quizzes/attempts/:attemptId/evaluate
trainingRouter.post('/quizzes/attempts/:attemptId/evaluate', async (req: AuthRequest, res) => {
  try {
    const { attemptId } = req.params;
    const { grades, remarks } = req.body;
    if (!Array.isArray(grades)) {
      return res.status(400).json({ error: 'Grades array is required' });
    }

    const evaluatorUserId = req.dbUser?.id || '';
    const updated = await QuizService.evaluateAttempt(attemptId, evaluatorUserId, grades, remarks);

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'TRAINING',
      tableName: 'training_quiz_attempts',
      recordId: attemptId,
      newState: updated,
    });

    res.json(updated);
  } catch (err: any) {
    console.error('Failed to evaluate quiz attempt:', err);
    res.status(500).json({ error: err.message || 'Failed to evaluate attempt' });
  }
});

// GET /api/training/quizzes
trainingRouter.get('/quizzes', async (req: AuthRequest, res) => {
  try {
    const companyId = (req.query.companyId as string) || req.dbUser?.companyId;
    if (!companyId) return res.status(400).json({ error: 'Company ID is required' });

    const status = req.query.status as string | undefined;
    const programId = req.query.programId as string | undefined;
    const search = req.query.search as string | undefined;

    const list = await QuizService.listQuizzes(companyId, { status, programId, search });
    res.json(list);
  } catch (err: any) {
    console.error('Failed to list quizzes:', err);
    res.status(500).json({ error: err.message || 'Failed to list quizzes' });
  }
});

// GET /api/training/quizzes/:id
trainingRouter.get('/quizzes/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const detail = await QuizService.getQuizById(id, true);
    if (!detail) return res.status(404).json({ error: 'Quiz not found' });
    res.json(detail);
  } catch (err: any) {
    console.error('Failed to get quiz:', err);
    res.status(500).json({ error: err.message || 'Failed to get quiz' });
  }
});

// POST /api/training/quizzes
trainingRouter.post('/quizzes', async (req: AuthRequest, res) => {
  try {
    const companyId = req.body.companyId || req.dbUser?.companyId;
    if (!companyId) return res.status(400).json({ error: 'Company ID is required' });

    const created = await QuizService.createQuiz(companyId, req.body, req.dbUser?.id);

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'TRAINING',
      tableName: 'training_quizzes',
      recordId: created.id,
      newState: created,
    });

    res.status(201).json(created);
  } catch (err: any) {
    console.error('Failed to create quiz:', err);
    res.status(400).json({ error: err.message || 'Failed to create quiz' });
  }
});

// PUT /api/training/quizzes/:id
trainingRouter.put('/quizzes/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const updated = await QuizService.updateQuiz(id, req.body, req.dbUser?.id);

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'TRAINING',
      tableName: 'training_quizzes',
      recordId: id,
      newState: updated,
    });

    res.json(updated);
  } catch (err: any) {
    console.error('Failed to update quiz:', err);
    res.status(400).json({ error: err.message || 'Failed to update quiz' });
  }
});

// POST /api/training/quizzes/:id/duplicate
trainingRouter.post('/quizzes/:id/duplicate', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const duplicated = await QuizService.duplicateQuiz(id, req.dbUser?.id);
    res.status(201).json(duplicated);
  } catch (err: any) {
    console.error('Failed to duplicate quiz:', err);
    res.status(500).json({ error: err.message || 'Failed to duplicate quiz' });
  }
});

// POST /api/training/quizzes/:id/publish
trainingRouter.post('/quizzes/:id/publish', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const published = await QuizService.publishQuiz(id, req.dbUser?.id);

    await logAudit({
      userId: req.dbUser?.id,
      action: 'PUBLISH',
      module: 'TRAINING',
      tableName: 'training_quizzes',
      recordId: id,
      newState: published,
    });

    res.json(published);
  } catch (err: any) {
    console.error('Failed to publish quiz:', err);
    res.status(400).json({ error: err.message || 'Failed to publish quiz' });
  }
});

// POST /api/training/quizzes/:id/close
trainingRouter.post('/quizzes/:id/close', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const closed = await QuizService.closeQuiz(id);
    res.json(closed);
  } catch (err: any) {
    console.error('Failed to close quiz:', err);
    res.status(500).json({ error: err.message || 'Failed to close quiz' });
  }
});

// POST /api/training/quizzes/:id/archive
trainingRouter.post('/quizzes/:id/archive', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const archived = await QuizService.archiveQuiz(id);
    res.json(archived);
  } catch (err: any) {
    console.error('Failed to archive quiz:', err);
    res.status(500).json({ error: err.message || 'Failed to archive quiz' });
  }
});

// DELETE /api/training/quizzes/:id
trainingRouter.delete('/quizzes/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    await QuizService.deleteQuiz(id);
    res.json({ success: true, message: 'Quiz deleted successfully' });
  } catch (err: any) {
    console.error('Failed to delete quiz:', err);
    res.status(400).json({ error: err.message || 'Failed to delete quiz' });
  }
});

// GET /api/training/quizzes/:id/export
trainingRouter.get('/quizzes/:id/export', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const buffer = await QuizService.exportQuizResultsToExcel(id);

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', `attachment; filename="Quiz_Results_${id}.xlsx"`);
    res.send(buffer);
  } catch (err: any) {
    console.error('Failed to export quiz results:', err);
    res.status(500).json({ error: err.message || 'Failed to export results' });
  }
});

// ==========================================
// 17. QUESTION BANK ENDPOINTS
// ==========================================

// GET /api/training/question-bank
trainingRouter.get('/question-bank', async (req: AuthRequest, res) => {
  try {
    const companyId = (req.query.companyId as string) || req.dbUser?.companyId;
    if (!companyId) return res.status(400).json({ error: 'Company ID is required' });

    const category = req.query.category as string | undefined;
    const difficulty = req.query.difficulty as string | undefined;
    const questionType = req.query.questionType as string | undefined;
    const search = req.query.search as string | undefined;

    const list = await QuizService.getQuestionBank(companyId, {
      category,
      difficulty,
      questionType,
      search,
    });
    res.json(list);
  } catch (err: any) {
    console.error('Failed to get question bank:', err);
    res.status(500).json({ error: err.message || 'Failed to load question bank' });
  }
});

// POST /api/training/question-bank
trainingRouter.post('/question-bank', async (req: AuthRequest, res) => {
  try {
    const companyId = req.body.companyId || req.dbUser?.companyId;
    if (!companyId) return res.status(400).json({ error: 'Company ID is required' });

    const created = await QuizService.createQuestionBankItem(companyId, req.body, req.dbUser?.id);
    res.status(201).json(created);
  } catch (err: any) {
    console.error('Failed to create question bank item:', err);
    res.status(400).json({ error: err.message || 'Failed to create question' });
  }
});

// PUT /api/training/question-bank/:id
trainingRouter.put('/question-bank/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const updated = await QuizService.updateQuestionBankItem(id, req.body);
    res.json(updated);
  } catch (err: any) {
    console.error('Failed to update question bank item:', err);
    res.status(400).json({ error: err.message || 'Failed to update question' });
  }
});

// DELETE /api/training/question-bank/:id
trainingRouter.delete('/question-bank/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    await QuizService.deleteQuestionBankItem(id);
    res.json({ success: true, message: 'Question deleted successfully' });
  } catch (err: any) {
    console.error('Failed to delete question bank item:', err);
    res.status(500).json({ error: err.message || 'Failed to delete question' });
  }
});
