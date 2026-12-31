import { Router } from 'express';
import { and, desc, eq, ilike, or, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  candidateApplications,
  candidateOffers,
  candidates,
  companies,
  departments,
  designations,
  employeeAssignments,
  employeeBankAccounts,
  employeeCategories,
  employeeIdCards,
  employeeOrientations,
  employeePolicyAcknowledgements,
  employeeProbationRecords,
  employees,
  employmentTypes,
  grades,
  hrPolicies,
  jobPositions,
  locations,
  manpowerRequisitions,
  onboardingAccessRequests,
  onboardingAssetRequests,
  onboardingChecklistConfigs,
  onboardingDocumentVerifications,
  onboardingRecords,
  onboardingStatusHistory,
  onboardingTasks,
  onboardingUniformPpe,
  sections,
  shifts,
  users,
  vacancies,
} from '../db/schema.ts';
import { logAudit } from '../middleware/audit.ts';
import { type AuthRequest } from '../middleware/auth.ts';

export const onboardingRouter = Router();

// ==========================================
// 1. STATS / SUMMARY DASHBOARD METRICS
// ==========================================
onboardingRouter.get('/stats', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;

    const baseWhere = companyId ? eq(onboardingRecords.companyId, companyId) : undefined;

    const allRecords = await db.select().from(onboardingRecords).where(baseWhere);

    const totalOnboardings = allRecords.length;
    const activeOnboardings = allRecords.filter(r => !['COMPLETED', 'CANCELLED'].includes(r.status)).length;
    const pendingJoinings = allRecords.filter(r => r.joiningStatus === 'PENDING').length;
    
    const todayStr = new Date().toISOString().split('T')[0];
    const joinedToday = allRecords.filter(r => r.actualJoiningDate === todayStr).length;

    const pendingRegistration = allRecords.filter(r => r.joiningStatus === 'JOINED' && !r.employeeId).length;
    const completedOnboardings = allRecords.filter(r => r.status === 'COMPLETED').length;

    // Count pending tasks
    const allTasks = await db.select().from(onboardingTasks);
    const pendingTasks = allTasks.filter(t => ['PENDING', 'IN_PROGRESS'].includes(t.status)).length;
    const overdueTasks = allTasks.filter(t => t.dueDate && t.dueDate < todayStr && ['PENDING', 'IN_PROGRESS'].includes(t.status)).length;

    // Count pending docs
    const allDocs = await db.select().from(onboardingDocumentVerifications);
    const pendingDocuments = allDocs.filter(d => ['REQUIRED', 'SUBMITTED', 'UNDER_VERIFICATION'].includes(d.status)).length;

    // Count pending ID cards, assets, PPE, access
    const idCards = await db.select().from(employeeIdCards);
    const pendingIdCards = idCards.filter(c => c.cardStatus === 'PENDING').length;

    const assets = await db.select().from(onboardingAssetRequests);
    const pendingAssets = assets.filter(a => ['REQUESTED', 'APPROVED'].includes(a.status)).length;

    const ppe = await db.select().from(onboardingUniformPpe);
    const pendingUniformPpe = ppe.filter(p => p.status === 'PENDING').length;

    const access = await db.select().from(onboardingAccessRequests);
    const pendingAccess = access.filter(a => ['REQUESTED', 'APPROVED', 'IN_PROGRESS'].includes(a.status)).length;

    const probations = await db.select().from(employeeProbationRecords);
    const employeesInProbation = probations.filter(p => ['IN_PROGRESS', 'CONFIRMATION_DUE'].includes(p.status)).length;

    const avgCompletionRate = totalOnboardings > 0 ? Math.round((completedOnboardings / totalOnboardings) * 100) : 0;

    res.json({
      totalOnboardings,
      activeOnboardings,
      pendingJoinings,
      joinedToday,
      pendingRegistration,
      pendingDocuments,
      pendingTasks,
      overdueTasks,
      pendingIdCards,
      pendingAssets,
      pendingUniformPpe,
      pendingAccess,
      employeesInProbation,
      completedOnboardings,
      avgCompletionRate,
    });
  } catch (error) {
    console.error('Error fetching onboarding stats:', error);
    res.status(500).json({ error: 'Failed to fetch onboarding stats' });
  }
});

// ==========================================
// 2. ELIGIBLE CANDIDATES FOR ONBOARDING
// ==========================================
onboardingRouter.get('/eligible-candidates', async (req: AuthRequest, res) => {
  try {
    // Get candidate offers that are ACCEPTED or ISSUED, or applications in OFFER/PRE_EMPLOYMENT stage
    const offers = await db.select().from(candidateOffers);
    const existingOnboardings = await db.select({ candidateId: onboardingRecords.candidateId }).from(onboardingRecords);
    const existingCandidateIds = new Set(existingOnboardings.map(o => o.candidateId));

    const candidatesList = await db.select().from(candidates);
    const applicationsList = await db.select().from(candidateApplications);
    const vacanciesList = await db.select().from(vacancies);
    const positionsList = await db.select().from(jobPositions);
    const designationsList = await db.select().from(designations);
    const departmentsList = await db.select().from(departments);
    const locationsList = await db.select().from(locations);
    const companiesList = await db.select().from(companies);

    const eligible = offers
      .filter(o => !existingCandidateIds.has(o.candidateId) && ['ACCEPTED', 'ISSUED', 'APPROVED'].includes(o.offerStatus))
      .map(offer => {
        const candidate = candidatesList.find(c => c.id === offer.candidateId);
        const application = applicationsList.find(a => a.id === offer.applicationId);
        const vacancy = vacanciesList.find(v => v.id === application?.vacancyId);
        const position = positionsList.find(p => p.id === (offer.positionId || vacancy?.positionId));
        const designation = designationsList.find(d => d.id === (offer.designationId || vacancy?.designationId));
        const department = departmentsList.find(d => d.id === (vacancy?.departmentId || position?.departmentId));
        const location = locationsList.find(l => l.id === (vacancy?.locationId || position?.locationId));
        const company = companiesList.find(c => c.id === (vacancy?.companyId || position?.companyId || department?.companyId));

        return {
          candidateId: offer.candidateId,
          applicationId: offer.applicationId,
          offerId: offer.id,
          offerNumber: offer.offerNumber,
          offerStatus: offer.offerStatus,
          joiningDate: offer.joiningDate,
          baseSalary: offer.baseSalary,
          grossSalary: offer.grossSalary,
          candidateName: candidate?.fullName || 'Candidate',
          candidateNumber: candidate?.candidateNumber,
          email: candidate?.email,
          mobile: candidate?.mobile,
          vacancyId: vacancy?.id,
          vacancyTitle: vacancy?.vacancyTitle,
          positionId: position?.id,
          positionTitle: position?.positionTitle,
          designationId: designation?.id,
          designationName: designation?.designationName,
          departmentId: department?.id,
          departmentName: department?.departmentName,
          locationId: location?.id,
          locationName: location?.locationName,
          companyId: company?.id,
          companyName: company?.companyName,
        };
      });

    res.json(eligible);
  } catch (error) {
    console.error('Error fetching eligible candidates:', error);
    res.status(500).json({ error: 'Failed to fetch eligible candidates' });
  }
});

// ==========================================
// 3. ONBOARDING RECORDS LIST & QUERY
// ==========================================
onboardingRouter.get('/records', async (req: AuthRequest, res) => {
  try {
    const { status, companyId, departmentId, search } = req.query;

    const conditions = [];
    if (status && status !== 'ALL') {
      conditions.push(eq(onboardingRecords.status, status as any));
    }
    if (companyId) {
      conditions.push(eq(onboardingRecords.companyId, companyId as string));
    }
    if (departmentId) {
      conditions.push(eq(onboardingRecords.departmentId, departmentId as string));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const records = await db
      .select()
      .from(onboardingRecords)
      .where(whereClause)
      .orderBy(desc(onboardingRecords.createdAt));

    // Fetch related auxiliary entities for display
    const [
      candidatesList,
      employeesList,
      offersList,
      companiesList,
      locationsList,
      departmentsList,
      sectionsList,
      positionsList,
      designationsList,
      gradesList,
      employmentTypesList,
      shiftsList,
      tasksList,
    ] = await Promise.all([
      db.select().from(candidates),
      db.select().from(employees),
      db.select().from(candidateOffers),
      db.select().from(companies),
      db.select().from(locations),
      db.select().from(departments),
      db.select().from(sections),
      db.select().from(jobPositions),
      db.select().from(designations),
      db.select().from(grades),
      db.select().from(employmentTypes),
      db.select().from(shifts),
      db.select().from(onboardingTasks),
    ]);

    const enriched = records.map(record => {
      const candidate = candidatesList.find(c => c.id === record.candidateId);
      const employee = employeesList.find(e => e.id === record.employeeId);
      const offer = offersList.find(o => o.id === record.offerId);
      const company = companiesList.find(c => c.id === record.companyId);
      const location = locationsList.find(l => l.id === record.locationId);
      const department = departmentsList.find(d => d.id === record.departmentId);
      const section = sectionsList.find(s => s.id === record.sectionId);
      const position = positionsList.find(p => p.id === record.positionId);
      const designation = designationsList.find(d => d.id === record.designationId);
      const grade = gradesList.find(g => g.id === record.gradeId);
      const employmentType = employmentTypesList.find(et => et.id === record.employmentTypeId);
      const shift = shiftsList.find(s => s.id === record.shiftId);
      const reportingManager = employeesList.find(e => e.id === record.reportingManagerEmployeeId);

      const recTasks = tasksList.filter(t => t.onboardingId === record.id);
      const completedTasks = recTasks.filter(t => ['COMPLETED', 'WAIVED', 'NOT_APPLICABLE'].includes(t.status)).length;
      const mandatoryPending = recTasks.filter(t => t.isMandatory && !['COMPLETED', 'WAIVED', 'NOT_APPLICABLE'].includes(t.status)).length;

      return {
        ...record,
        candidate: candidate ? {
          candidateNumber: candidate.candidateNumber,
          fullName: candidate.fullName,
          email: candidate.email,
          mobile: candidate.mobile,
          identityNumber: candidate.identityNumber,
          city: candidate.city,
        } : undefined,
        employee: employee ? {
          employeeId: employee.employeeId,
          fullName: employee.fullName,
          officialEmail: employee.officialEmail,
        } : undefined,
        offer: offer ? {
          offerNumber: offer.offerNumber,
          baseSalary: offer.baseSalary,
          grossSalary: offer.grossSalary,
          offerStatus: offer.offerStatus,
        } : undefined,
        company: company ? { companyName: company.companyName, companyCode: company.companyCode } : undefined,
        location: location ? { locationName: location.locationName } : undefined,
        department: department ? { departmentName: department.departmentName } : undefined,
        section: section ? { sectionName: section.sectionName } : undefined,
        position: position ? { positionTitle: position.positionTitle, positionCode: position.positionCode } : undefined,
        designation: designation ? { designationName: designation.designationName } : undefined,
        grade: grade ? { gradeName: grade.gradeName } : undefined,
        employmentType: employmentType ? { typeName: employmentType.typeName } : undefined,
        shift: shift ? { shiftName: shift.shiftName, startTime: shift.startTime, endTime: shift.endTime } : undefined,
        reportingManager: reportingManager ? { employeeId: reportingManager.employeeId, fullName: reportingManager.fullName } : undefined,
        tasksCount: {
          total: recTasks.length,
          completed: completedTasks,
          pending: recTasks.length - completedTasks,
          mandatoryPending,
        },
      };
    });

    if (search && typeof search === 'string') {
      const q = search.toLowerCase();
      const filtered = enriched.filter(
        r =>
          r.onboardingNumber.toLowerCase().includes(q) ||
          r.candidate?.fullName.toLowerCase().includes(q) ||
          r.candidate?.candidateNumber.toLowerCase().includes(q) ||
          r.employee?.employeeId.toLowerCase().includes(q) ||
          r.position?.positionTitle.toLowerCase().includes(q) ||
          r.department?.departmentName.toLowerCase().includes(q)
      );
      return res.json(filtered);
    }

    res.json(enriched);
  } catch (error) {
    console.error('Error fetching onboarding records:', error);
    res.status(500).json({ error: 'Failed to fetch onboarding records' });
  }
});

// ==========================================
// 4. ONBOARDING RECORD DETAILS (ALL SUB-ITEMS)
// ==========================================
onboardingRouter.get('/records/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;

    const [record] = await db.select().from(onboardingRecords).where(eq(onboardingRecords.id, id));
    if (!record) {
      return res.status(404).json({ error: 'Onboarding record not found' });
    }

    const [
      candidateRes,
      employeeRes,
      offerRes,
      companyRes,
      locationRes,
      departmentRes,
      sectionRes,
      positionRes,
      designationRes,
      gradeRes,
      employmentTypeRes,
      shiftRes,
      tasksRes,
      documentsRes,
      idCardsRes,
      assetsRes,
      uniformPpeRes,
      accessRes,
      orientationsRes,
      policiesRes,
      probationsRes,
      historyRes,
    ] = await Promise.all([
      db.select().from(candidates).where(eq(candidates.id, record.candidateId)),
      record.employeeId ? db.select().from(employees).where(eq(employees.id, record.employeeId)) : Promise.resolve([]),
      record.offerId ? db.select().from(candidateOffers).where(eq(candidateOffers.id, record.offerId)) : Promise.resolve([]),
      db.select().from(companies).where(eq(companies.id, record.companyId)),
      db.select().from(locations).where(eq(locations.id, record.locationId)),
      db.select().from(departments).where(eq(departments.id, record.departmentId)),
      record.sectionId ? db.select().from(sections).where(eq(sections.id, record.sectionId)) : Promise.resolve([]),
      db.select().from(jobPositions).where(eq(jobPositions.id, record.positionId)),
      db.select().from(designations).where(eq(designations.id, record.designationId)),
      record.gradeId ? db.select().from(grades).where(eq(grades.id, record.gradeId)) : Promise.resolve([]),
      record.employmentTypeId ? db.select().from(employmentTypes).where(eq(employmentTypes.id, record.employmentTypeId)) : Promise.resolve([]),
      record.shiftId ? db.select().from(shifts).where(eq(shifts.id, record.shiftId)) : Promise.resolve([]),
      db.select().from(onboardingTasks).where(eq(onboardingTasks.onboardingId, id)).orderBy(onboardingTasks.createdAt),
      db.select().from(onboardingDocumentVerifications).where(eq(onboardingDocumentVerifications.onboardingId, id)),
      db.select().from(employeeIdCards).where(eq(employeeIdCards.onboardingId, id)),
      db.select().from(onboardingAssetRequests).where(eq(onboardingAssetRequests.onboardingId, id)),
      db.select().from(onboardingUniformPpe).where(eq(onboardingUniformPpe.onboardingId, id)),
      db.select().from(onboardingAccessRequests).where(eq(onboardingAccessRequests.onboardingId, id)),
      db.select().from(employeeOrientations).where(eq(employeeOrientations.onboardingId, id)),
      db.select().from(employeePolicyAcknowledgements).where(eq(employeePolicyAcknowledgements.onboardingId, id)),
      db.select().from(employeeProbationRecords).where(eq(employeeProbationRecords.onboardingId, id)),
      db.select().from(onboardingStatusHistory).where(eq(onboardingStatusHistory.onboardingId, id)).orderBy(desc(onboardingStatusHistory.createdAt)),
    ]);

    res.json({
      ...record,
      candidate: candidateRes[0] || null,
      employee: employeeRes[0] || null,
      offer: offerRes[0] || null,
      company: companyRes[0] || null,
      location: locationRes[0] || null,
      department: departmentRes[0] || null,
      section: sectionRes[0] || null,
      position: positionRes[0] || null,
      designation: designationRes[0] || null,
      grade: gradeRes[0] || null,
      employmentType: employmentTypeRes[0] || null,
      shift: shiftRes[0] || null,
      tasks: tasksRes,
      documents: documentsRes,
      idCards: idCardsRes,
      assets: assetsRes,
      uniformPpe: uniformPpeRes,
      accessRequests: accessRes,
      orientations: orientationsRes,
      policies: policiesRes,
      probations: probationsRes,
      history: historyRes,
    });
  } catch (error) {
    console.error('Error fetching onboarding details:', error);
    res.status(500).json({ error: 'Failed to fetch onboarding record details' });
  }
});

// ==========================================
// 5. INITIATE ONBOARDING RECORD
// ==========================================
onboardingRouter.post('/records', async (req: AuthRequest, res) => {
  try {
    const {
      candidateId,
      applicationId,
      offerId,
      requisitionId,
      vacancyId,
      companyId,
      locationId,
      departmentId,
      sectionId,
      positionId,
      designationId,
      gradeId,
      employmentTypeId,
      employeeCategoryId,
      reportingManagerEmployeeId,
      shiftId,
      expectedJoiningDate,
      remarks,
    } = req.body;

    if (!candidateId || !applicationId || !companyId || !locationId || !departmentId || !positionId || !designationId || !expectedJoiningDate) {
      return res.status(400).json({ error: 'Missing required onboarding parameters' });
    }

    // Check if onboarding record already exists for this candidate/application
    const existing = await db
      .select()
      .from(onboardingRecords)
      .where(and(eq(onboardingRecords.candidateId, candidateId), eq(onboardingRecords.applicationId, applicationId)));

    if (existing.length > 0) {
      return res.status(409).json({ error: 'An onboarding record already exists for this candidate application' });
    }

    // Generate Onboarding Number sequence: ONB-YYYY-XXXX
    const currentYear = new Date().getFullYear();
    const countRes = await db
      .select({ count: sql<number>`count(*)` })
      .from(onboardingRecords)
      .where(sql`EXTRACT(YEAR FROM ${onboardingRecords.createdAt}) = ${currentYear}`);
    const nextSeq = (Number(countRes[0]?.count) || 0) + 1;
    const onboardingNumber = `ONB-${currentYear}-${String(nextSeq).padStart(4, '0')}`;

    // Create Onboarding Record
    const [record] = await db
      .insert(onboardingRecords)
      .values({
        onboardingNumber,
        candidateId,
        applicationId,
        offerId: offerId || null,
        requisitionId: requisitionId || null,
        vacancyId: vacancyId || null,
        companyId,
        locationId,
        departmentId,
        sectionId: sectionId || null,
        positionId,
        designationId,
        gradeId: gradeId || null,
        employmentTypeId: employmentTypeId || null,
        employeeCategoryId: employeeCategoryId || null,
        reportingManagerEmployeeId: reportingManagerEmployeeId || null,
        shiftId: shiftId || null,
        expectedJoiningDate,
        onboardingStartDate: new Date().toISOString().split('T')[0],
        status: 'INITIATED',
        joiningStatus: 'PENDING',
        remarks: remarks || null,
        createdBy: req.dbUser?.id,
        updatedBy: req.dbUser?.id,
      })
      .returning();

    // Generate Standard Onboarding Tasks from Checklist Configs
    const checklistConfigs = await db
      .select()
      .from(onboardingChecklistConfigs)
      .where(eq(onboardingChecklistConfigs.status, 'ACTIVE'))
      .orderBy(onboardingChecklistConfigs.sortOrder);

    if (checklistConfigs.length > 0) {
      const taskInserts = checklistConfigs.map(cfg => {
        const dueDate = new Date();
        dueDate.setDate(dueDate.getDate() + cfg.defaultDueDays);
        return {
          onboardingId: record.id,
          taskType: cfg.category.toUpperCase(),
          taskName: cfg.itemName,
          description: cfg.description,
          responsibleDepartment: cfg.responsibleDepartment,
          dueDate: dueDate.toISOString().split('T')[0],
          status: 'PENDING' as any,
          priority: cfg.isMandatory ? ('HIGH' as any) : ('MEDIUM' as any),
          isMandatory: cfg.isMandatory,
          remarks: `Generated from template rule: ${cfg.itemCode}`,
        };
      });

      await db.insert(onboardingTasks).values(taskInserts);
    }

    // Create standard Document Verification placeholders
    const defaultDocs = [
      { type: 'CNIC', title: 'National Identity Card (CNIC)', mandatory: true },
      { type: 'Degree', title: 'Educational Degrees & Transcripts', mandatory: true },
      { type: 'Experience', title: 'Relieving / Experience Certificate', mandatory: false },
      { type: 'Photo', title: 'Passport Size Photograph', mandatory: true },
      { type: 'Medical', title: 'Medical Fitness Certificate', mandatory: true },
      { type: 'Bank Proof', title: 'Bank Account IBAN Proof / Cheque Copy', mandatory: true },
    ];

    await db.insert(onboardingDocumentVerifications).values(
      defaultDocs.map(doc => ({
        onboardingId: record.id,
        candidateId,
        documentType: doc.type,
        documentTitle: doc.title,
        status: 'REQUIRED' as any,
        isMandatory: doc.mandatory,
      }))
    );

    // Initial Status History
    await db.insert(onboardingStatusHistory).values({
      onboardingId: record.id,
      previousStatus: null,
      newStatus: 'INITIATED',
      changeReason: 'Onboarding initiated upon candidate offer acceptance',
      changedByUserId: req.dbUser?.id,
    });

    // Update candidate application stage
    await db
      .update(candidateApplications)
      .set({ currentStage: 'PRE_EMPLOYMENT', updatedAt: sql`NOW()` })
      .where(eq(candidateApplications.id, applicationId));

    // Audit trail
    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Onboarding',
      tableName: 'onboarding_records',
      recordId: record.id,
      newState: record,
    });

    res.status(201).json(record);
  } catch (error) {
    console.error('Error initiating onboarding:', error);
    res.status(500).json({ error: 'Failed to initiate onboarding record' });
  }
});

// ==========================================
// 6. CONFIRM CANDIDATE JOINING
// ==========================================
onboardingRouter.post('/records/:id/confirm-joining', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { actualJoiningDate, remarks } = req.body;

    const [record] = await db.select().from(onboardingRecords).where(eq(onboardingRecords.id, id));
    if (!record) {
      return res.status(404).json({ error: 'Onboarding record not found' });
    }

    const joiningDate = actualJoiningDate || new Date().toISOString().split('T')[0];
    const prevStatus = record.status;
    const nextStatus = 'JOINED';

    const [updated] = await db
      .update(onboardingRecords)
      .set({
        actualJoiningDate: joiningDate,
        joiningStatus: 'JOINED',
        status: nextStatus,
        remarks: remarks || record.remarks,
        updatedBy: req.dbUser?.id,
        updatedAt: sql`NOW()`,
      })
      .where(eq(onboardingRecords.id, id))
      .returning();

    // Record Status History
    await db.insert(onboardingStatusHistory).values({
      onboardingId: id,
      previousStatus: prevStatus,
      newStatus: nextStatus,
      changeReason: `Candidate officially reported for joining on ${joiningDate}. ${remarks || ''}`.trim(),
      changedByUserId: req.dbUser?.id,
    });

    // Update candidate status
    await db
      .update(candidates)
      .set({ candidateStatus: 'HIRED', updatedAt: sql`NOW()` })
      .where(eq(candidates.id, record.candidateId));

    // Update candidate application status
    await db
      .update(candidateApplications)
      .set({ currentStage: 'JOINED', applicationStatus: 'JOINED', updatedAt: sql`NOW()` })
      .where(eq(candidateApplications.id, record.applicationId));

    // Mark joining confirmation task complete
    await db
      .update(onboardingTasks)
      .set({
        status: 'COMPLETED',
        completedDate: joiningDate,
        completedByUserId: req.dbUser?.id,
        updatedAt: sql`NOW()`,
      })
      .where(and(eq(onboardingTasks.onboardingId, id), eq(onboardingTasks.taskName, 'Joining Date Reconfirmation')));

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Onboarding',
      tableName: 'onboarding_records',
      recordId: id,
      previousState: record,
      newState: updated,
    });

    res.json(updated);
  } catch (error) {
    console.error('Error confirming joining:', error);
    res.status(500).json({ error: 'Failed to confirm candidate joining' });
  }
});

// ==========================================
// 7. RECORD NO-SHOW / CANCELLATION
// ==========================================
onboardingRouter.post('/records/:id/no-show', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    const [record] = await db.select().from(onboardingRecords).where(eq(onboardingRecords.id, id));
    if (!record) {
      return res.status(404).json({ error: 'Onboarding record not found' });
    }

    const [updated] = await db
      .update(onboardingRecords)
      .set({
        joiningStatus: 'NO_SHOW',
        status: 'CANCELLED',
        remarks: reason || 'Candidate failed to report for joining (No Show)',
        updatedBy: req.dbUser?.id,
        updatedAt: sql`NOW()`,
      })
      .where(eq(onboardingRecords.id, id))
      .returning();

    await db.insert(onboardingStatusHistory).values({
      onboardingId: id,
      previousStatus: record.status,
      newStatus: 'CANCELLED',
      changeReason: reason || 'Candidate No Show',
      changedByUserId: req.dbUser?.id,
    });

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Onboarding',
      tableName: 'onboarding_records',
      recordId: id,
      previousState: record,
      newState: updated,
    });

    res.json(updated);
  } catch (error) {
    console.error('Error recording no-show:', error);
    res.status(500).json({ error: 'Failed to record candidate no-show' });
  }
});

// ==========================================
// 8. EMPLOYEE REGISTRATION (CANDIDATE -> EMPLOYEE)
// ==========================================
onboardingRouter.post('/records/:id/register-employee', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const {
      officialEmail,
      personalEmail,
      maritalStatus,
      bloodGroup,
      religion,
      nationality,
      dateOfBirth,
      gender,
      probationMonths = 3,
      bankName,
      accountTitle,
      accountNumber,
      iban,
      addressLine1,
      city,
      province,
    } = req.body;

    const [record] = await db.select().from(onboardingRecords).where(eq(onboardingRecords.id, id));
    if (!record) {
      return res.status(404).json({ error: 'Onboarding record not found' });
    }

    if (record.employeeId) {
      return res.status(409).json({ error: 'Employee profile is already registered for this onboarding record' });
    }

    const [candidate] = await db.select().from(candidates).where(eq(candidates.id, record.candidateId));
    if (!candidate) {
      return res.status(404).json({ error: 'Candidate profile not found' });
    }

    // Generate EMP-XXXX code sequence
    const empCountRes = await db.select({ count: sql<number>`count(*)` }).from(employees);
    const nextEmpSeq = (Number(empCountRes[0]?.count) || 0) + 1;
    const employeeId = `EMP-${String(nextEmpSeq).padStart(4, '0')}`;

    const joiningDate = record.actualJoiningDate || record.expectedJoiningDate || new Date().toISOString().split('T')[0];

    // Calculate confirmation date based on probation
    const confDate = new Date(joiningDate);
    confDate.setMonth(confDate.getMonth() + Number(probationMonths));
    const confirmationDateStr = confDate.toISOString().split('T')[0];

    const candFirst = (candidate.firstName || '').trim();
    const candMiddle = candidate.middleName?.trim() || null;
    const candLastRaw = (candidate.lastName || '').trim();
    const cleanCandLast = !candLastRaw || candLastRaw === '.' ? ' ' : candLastRaw;
    const hasCandValidLast = cleanCandLast.trim().length > 0 && cleanCandLast.trim() !== '.';
    const cleanCandFull =
      candidate.fullName && candidate.fullName.trim() !== '.' && !candidate.fullName.endsWith(' .')
        ? candidate.fullName.trim()
        : [candFirst, candMiddle, hasCandValidLast ? cleanCandLast : null].filter(Boolean).join(' ');

    // 1. Create Employee in existing Employee Master
    const [newEmployee] = await db
      .insert(employees)
      .values({
        employeeId,
        firstName: candFirst,
        middleName: candMiddle,
        lastName: cleanCandLast,
        fullName: cleanCandFull,
        fatherName: candidate.fatherName || 'Father Name',
        gender: gender || candidate.gender || 'Male',
        dateOfBirth: dateOfBirth || candidate.dateOfBirth || '1995-01-01',
        maritalStatus: maritalStatus || 'Single',
        nationality: nationality || candidate.country || 'Pakistani',
        bloodGroup: bloodGroup || 'O+',
        religion: religion || 'Islam',
        personalEmail: personalEmail || candidate.email,
        officialEmail: officialEmail || `${candidate.firstName.toLowerCase()}.${candidate.lastName.toLowerCase()}@alphaindustries.pk`,
        mobileNumber: candidate.mobile,
        joiningDate,
        confirmationDate: confirmationDateStr,
        companyId: record.companyId,
        locationId: record.locationId,
        departmentId: record.departmentId,
        sectionId: record.sectionId,
        positionId: record.positionId,
        designationId: record.designationId,
        gradeId: record.gradeId,
        employmentTypeId: record.employmentTypeId,
        employeeCategoryId: record.employeeCategoryId,
        reportingToEmployeeId: record.reportingManagerEmployeeId,
        shiftId: record.shiftId,
        employmentStatus: 'PROBATION',
        status: 'ACTIVE',
        createdBy: req.dbUser?.id,
        updatedBy: req.dbUser?.id,
      })
      .returning();

    // 2. Create Initial Employee Assignment Record in Employee Master
    await db.insert(employeeAssignments).values({
      employeeId: newEmployee.id,
      companyId: record.companyId,
      locationId: record.locationId,
      departmentId: record.departmentId,
      sectionId: record.sectionId,
      designationId: record.designationId,
      positionId: record.positionId,
      gradeId: record.gradeId,
      shiftId: record.shiftId,
      reportingToEmployeeId: record.reportingManagerEmployeeId,
      employmentTypeId: record.employmentTypeId,
      employeeCategoryId: record.employeeCategoryId,
      effectiveFrom: joiningDate,
      isCurrent: true,
      reason: 'Onboarding / Initial Joining Placement',
      notes: `Registered from Onboarding ${record.onboardingNumber}`,
      createdBy: req.dbUser?.id,
    });

    // 3. Link back to Onboarding Record and Candidates Master
    await db
      .update(onboardingRecords)
      .set({
        employeeId: newEmployee.id,
        status: 'TASKS_IN_PROGRESS',
        updatedBy: req.dbUser?.id,
        updatedAt: sql`NOW()`,
      })
      .where(eq(onboardingRecords.id, id));

    await db
      .update(candidates)
      .set({
        convertedEmployeeId: newEmployee.id,
        candidateStatus: 'HIRED',
        updatedAt: sql`NOW()`,
      })
      .where(eq(candidates.id, record.candidateId));

    // 4. Setup Probation Record
    await db.insert(employeeProbationRecords).values({
      onboardingId: record.id,
      employeeId: newEmployee.id,
      probationRequired: true,
      probationStartDate: joiningDate,
      probationPeriodMonths: Number(probationMonths),
      probationEndDate: confirmationDateStr,
      confirmationDueDate: confirmationDateStr,
      reportingManagerEmployeeId: record.reportingManagerEmployeeId,
      status: 'IN_PROGRESS',
      reviewNotes: `Probation of ${probationMonths} months initiated at joining`,
    });

    // 5. If Bank Information provided, insert into employee_bank_accounts
    if (bankName && accountNumber) {
      await db.insert(employeeBankAccounts).values({
        employeeId: newEmployee.id,
        bankName,
        accountTitle: accountTitle || newEmployee.fullName,
        accountNumber,
        iban: iban || null,
        accountType: 'Salary',
        isPrimary: true,
        verificationStatus: 'Verified',
      });
    }

    // 6. Record Status History
    await db.insert(onboardingStatusHistory).values({
      onboardingId: id,
      previousStatus: record.status,
      newStatus: 'TASKS_IN_PROGRESS',
      changeReason: `Candidate successfully registered as Employee ${newEmployee.employeeId}`,
      changedByUserId: req.dbUser?.id,
    });

    // 7. Mark Registration Task Complete
    await db
      .update(onboardingTasks)
      .set({
        status: 'COMPLETED',
        completedDate: joiningDate,
        completedByUserId: req.dbUser?.id,
        updatedAt: sql`NOW()`,
      })
      .where(
        and(
          eq(onboardingTasks.onboardingId, id),
          or(
            ilike(onboardingTasks.taskName, '%Registration%'),
            ilike(onboardingTasks.taskName, '%Employee Master%')
          )
        )
      );

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Onboarding',
      tableName: 'employees',
      recordId: newEmployee.id,
      newState: newEmployee,
    });

    res.status(201).json({
      message: 'Employee registered successfully',
      employee: newEmployee,
    });
  } catch (error) {
    console.error('Error registering employee in onboarding:', error);
    res.status(500).json({ error: 'Failed to register employee' });
  }
});

// ==========================================
// 9. ALLOCATION: DEPT, POSITION, SHIFT, MANAGER
// ==========================================
onboardingRouter.patch('/records/:id/allocate', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const {
      departmentId,
      sectionId,
      positionId,
      designationId,
      shiftId,
      reportingManagerEmployeeId,
      reason,
    } = req.body;

    const [record] = await db.select().from(onboardingRecords).where(eq(onboardingRecords.id, id));
    if (!record) {
      return res.status(404).json({ error: 'Onboarding record not found' });
    }

    const [updated] = await db
      .update(onboardingRecords)
      .set({
        departmentId: departmentId || record.departmentId,
        sectionId: sectionId !== undefined ? sectionId : record.sectionId,
        positionId: positionId || record.positionId,
        designationId: designationId || record.designationId,
        shiftId: shiftId !== undefined ? shiftId : record.shiftId,
        reportingManagerEmployeeId: reportingManagerEmployeeId !== undefined ? reportingManagerEmployeeId : record.reportingManagerEmployeeId,
        updatedBy: req.dbUser?.id,
        updatedAt: sql`NOW()`,
      })
      .where(eq(onboardingRecords.id, id))
      .returning();

    // If employee is registered, update current assignment in employee_assignments
    if (record.employeeId) {
      await db
        .update(employeeAssignments)
        .set({
          departmentId: departmentId || record.departmentId,
          sectionId: sectionId !== undefined ? sectionId : record.sectionId,
          positionId: positionId || record.positionId,
          designationId: designationId || record.designationId,
          shiftId: shiftId !== undefined ? shiftId : record.shiftId,
          reportingToEmployeeId: reportingManagerEmployeeId !== undefined ? reportingManagerEmployeeId : record.reportingManagerEmployeeId,
          reason: reason || 'Onboarding allocation adjustment',
        })
        .where(and(eq(employeeAssignments.employeeId, record.employeeId), eq(employeeAssignments.isCurrent, true)));

      // Also update employee record
      await db
        .update(employees)
        .set({
          departmentId: departmentId || record.departmentId,
          sectionId: sectionId !== undefined ? sectionId : record.sectionId,
          positionId: positionId || record.positionId,
          designationId: designationId || record.designationId,
          shiftId: shiftId !== undefined ? shiftId : record.shiftId,
          reportingToEmployeeId: reportingManagerEmployeeId !== undefined ? reportingManagerEmployeeId : record.reportingManagerEmployeeId,
          updatedAt: sql`NOW()`,
        })
        .where(eq(employees.id, record.employeeId));
    }

    res.json(updated);
  } catch (error) {
    console.error('Error updating onboarding allocation:', error);
    res.status(500).json({ error: 'Failed to update allocation' });
  }
});

// ==========================================
// 10. ONBOARDING TASKS MANAGEMENT & WAIVERS
// ==========================================
onboardingRouter.get('/records/:id/tasks', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const tasks = await db.select().from(onboardingTasks).where(eq(onboardingTasks.onboardingId, id)).orderBy(onboardingTasks.createdAt);
    res.json(tasks);
  } catch (error) {
    console.error('Error fetching onboarding tasks:', error);
    res.status(500).json({ error: 'Failed to fetch tasks' });
  }
});

onboardingRouter.post('/records/:id/tasks', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { taskType, taskName, description, responsibleDepartment, dueDate, priority, isMandatory } = req.body;

    const [task] = await db
      .insert(onboardingTasks)
      .values({
        onboardingId: id,
        taskType: taskType || 'CUSTOM',
        taskName,
        description,
        responsibleDepartment: responsibleDepartment || 'HR',
        dueDate: dueDate || null,
        priority: priority || 'MEDIUM',
        isMandatory: isMandatory !== undefined ? isMandatory : true,
        status: 'PENDING',
      })
      .returning();

    res.status(201).json(task);
  } catch (error) {
    console.error('Error creating task:', error);
    res.status(500).json({ error: 'Failed to create task' });
  }
});

onboardingRouter.patch('/tasks/:taskId', async (req: AuthRequest, res) => {
  try {
    const { taskId } = req.params;
    const { status, remarks } = req.body;

    const [existing] = await db.select().from(onboardingTasks).where(eq(onboardingTasks.id, taskId));
    if (!existing) {
      return res.status(404).json({ error: 'Task not found' });
    }

    const isCompleted = status === 'COMPLETED';

    const [updated] = await db
      .update(onboardingTasks)
      .set({
        status,
        completedDate: isCompleted ? new Date().toISOString().split('T')[0] : existing.completedDate,
        completedByUserId: isCompleted ? req.dbUser?.id : existing.completedByUserId,
        remarks: remarks || existing.remarks,
        updatedAt: sql`NOW()`,
      })
      .where(eq(onboardingTasks.id, taskId))
      .returning();

    res.json(updated);
  } catch (error) {
    console.error('Error updating task:', error);
    res.status(500).json({ error: 'Failed to update task' });
  }
});

// WAIVE MANDATORY TASK
onboardingRouter.post('/tasks/:taskId/waive', async (req: AuthRequest, res) => {
  try {
    const { taskId } = req.params;
    const { waiverReason } = req.body;

    if (!waiverReason) {
      return res.status(400).json({ error: 'Formal waiver reason is strictly required' });
    }

    const [existing] = await db.select().from(onboardingTasks).where(eq(onboardingTasks.id, taskId));
    if (!existing) {
      return res.status(404).json({ error: 'Task not found' });
    }

    const [updated] = await db
      .update(onboardingTasks)
      .set({
        status: 'WAIVED',
        isWaived: true,
        waiverReason,
        waivedByUserId: req.dbUser?.id,
        waivedAt: sql`NOW()`,
        updatedAt: sql`NOW()`,
      })
      .where(eq(onboardingTasks.id, taskId))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Onboarding',
      tableName: 'onboarding_tasks',
      recordId: taskId,
      previousState: existing,
      newState: updated,
    });

    res.json(updated);
  } catch (error) {
    console.error('Error waiving task:', error);
    res.status(500).json({ error: 'Failed to waive task' });
  }
});

// ==========================================
// 11. DOCUMENT VERIFICATIONS
// ==========================================
onboardingRouter.get('/records/:id/documents', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const docs = await db.select().from(onboardingDocumentVerifications).where(eq(onboardingDocumentVerifications.onboardingId, id));
    res.json(docs);
  } catch (error) {
    console.error('Error fetching documents:', error);
    res.status(500).json({ error: 'Failed to fetch document verifications' });
  }
});

onboardingRouter.patch('/documents/:docId/verify', async (req: AuthRequest, res) => {
  try {
    const { docId } = req.params;
    const { status, remarks, rejectionReason } = req.body;

    const [existing] = await db.select().from(onboardingDocumentVerifications).where(eq(onboardingDocumentVerifications.id, docId));
    if (!existing) {
      return res.status(404).json({ error: 'Document verification record not found' });
    }

    const [updated] = await db
      .update(onboardingDocumentVerifications)
      .set({
        status,
        verifiedByUserId: req.dbUser?.id,
        verificationDate: status === 'VERIFIED' ? new Date().toISOString().split('T')[0] : existing.verificationDate,
        remarks: remarks || existing.remarks,
        rejectionReason: rejectionReason || existing.rejectionReason,
        updatedAt: sql`NOW()`,
      })
      .where(eq(onboardingDocumentVerifications.id, docId))
      .returning();

    res.json(updated);
  } catch (error) {
    console.error('Error verifying document:', error);
    res.status(500).json({ error: 'Failed to update document verification' });
  }
});

// ==========================================
// 12. EMPLOYEE ID / CARD ISSUANCE
// ==========================================
onboardingRouter.get('/id-cards', async (req: AuthRequest, res) => {
  try {
    const cards = await db.select().from(employeeIdCards).orderBy(desc(employeeIdCards.createdAt));
    const emps = await db.select().from(employees);
    const enriched = cards.map(c => ({
      ...c,
      employee: emps.find(e => e.id === c.employeeId),
    }));
    res.json(enriched);
  } catch (error) {
    console.error('Error fetching id cards:', error);
    res.status(500).json({ error: 'Failed to fetch ID cards' });
  }
});

onboardingRouter.post('/id-cards', async (req: AuthRequest, res) => {
  try {
    const { onboardingId, employeeId, cardNumber, cardType, cardStatus, remarks } = req.body;

    if (!employeeId || !cardNumber) {
      return res.status(400).json({ error: 'Employee ID and Card Number are required' });
    }

    const [card] = await db
      .insert(employeeIdCards)
      .values({
        onboardingId: onboardingId || null,
        employeeId,
        cardNumber,
        cardType: cardType || 'Standard RFID Smart Card',
        cardStatus: cardStatus || 'ISSUED',
        issuedByUserId: req.dbUser?.id,
        issueDate: new Date().toISOString().split('T')[0],
        remarks,
      })
      .returning();

    res.status(201).json(card);
  } catch (error) {
    console.error('Error issuing id card:', error);
    res.status(500).json({ error: 'Failed to issue ID card' });
  }
});

// ==========================================
// 13. ASSETS ISSUANCE
// ==========================================
onboardingRouter.get('/assets', async (req: AuthRequest, res) => {
  try {
    const assets = await db.select().from(onboardingAssetRequests).orderBy(desc(onboardingAssetRequests.createdAt));
    res.json(assets);
  } catch (error) {
    console.error('Error fetching assets:', error);
    res.status(500).json({ error: 'Failed to fetch asset requests' });
  }
});

onboardingRouter.post('/assets', async (req: AuthRequest, res) => {
  try {
    const { onboardingId, employeeId, assetCategory, itemName, specifications, serialNumber, assetTag, status } = req.body;

    const [asset] = await db
      .insert(onboardingAssetRequests)
      .values({
        onboardingId,
        employeeId: employeeId || null,
        assetCategory: assetCategory || 'Laptop',
        itemName,
        specifications,
        serialNumber,
        assetTag,
        status: status || 'REQUESTED',
        issuedByUserId: status === 'ISSUED' ? req.dbUser?.id : null,
        issuedDate: status === 'ISSUED' ? new Date().toISOString().split('T')[0] : null,
      })
      .returning();

    res.status(201).json(asset);
  } catch (error) {
    console.error('Error creating asset request:', error);
    res.status(500).json({ error: 'Failed to create asset request' });
  }
});

onboardingRouter.patch('/assets/:assetId', async (req: AuthRequest, res) => {
  try {
    const { assetId } = req.params;
    const { status, serialNumber, assetTag, remarks, acknowledgedByEmployee } = req.body;

    const [updated] = await db
      .update(onboardingAssetRequests)
      .set({
        status,
        serialNumber,
        assetTag,
        remarks,
        acknowledgedByEmployee: acknowledgedByEmployee || false,
        issuedByUserId: status === 'ISSUED' ? req.dbUser?.id : undefined,
        issuedDate: status === 'ISSUED' ? new Date().toISOString().split('T')[0] : undefined,
        updatedAt: sql`NOW()`,
      })
      .where(eq(onboardingAssetRequests.id, assetId))
      .returning();

    res.json(updated);
  } catch (error) {
    console.error('Error updating asset:', error);
    res.status(500).json({ error: 'Failed to update asset' });
  }
});

// ==========================================
// 14. UNIFORM / PPE ISSUANCE
// ==========================================
onboardingRouter.get('/uniform-ppe', async (req: AuthRequest, res) => {
  try {
    const items = await db.select().from(onboardingUniformPpe).orderBy(desc(onboardingUniformPpe.createdAt));
    res.json(items);
  } catch (error) {
    console.error('Error fetching uniform/ppe:', error);
    res.status(500).json({ error: 'Failed to fetch items' });
  }
});

onboardingRouter.post('/uniform-ppe', async (req: AuthRequest, res) => {
  try {
    const { onboardingId, employeeId, itemType, itemName, sizeSpec, quantity, status } = req.body;

    const [item] = await db
      .insert(onboardingUniformPpe)
      .values({
        onboardingId,
        employeeId: employeeId || null,
        itemType: itemType || 'Uniform',
        itemName,
        sizeSpec,
        quantity: quantity || 1,
        status: status || 'ISSUED',
        issuedByUserId: req.dbUser?.id,
        issueDate: new Date().toISOString().split('T')[0],
      })
      .returning();

    res.status(201).json(item);
  } catch (error) {
    console.error('Error issuing uniform/ppe:', error);
    res.status(500).json({ error: 'Failed to issue uniform/ppe' });
  }
});

// ==========================================
// 15. SYSTEM / EMAIL ACCESS REQUESTS
// ==========================================
onboardingRouter.get('/access-requests', async (req: AuthRequest, res) => {
  try {
    const requests = await db.select().from(onboardingAccessRequests).orderBy(desc(onboardingAccessRequests.createdAt));
    res.json(requests);
  } catch (error) {
    console.error('Error fetching access requests:', error);
    res.status(500).json({ error: 'Failed to fetch access requests' });
  }
});

onboardingRouter.post('/access-requests', async (req: AuthRequest, res) => {
  try {
    const { onboardingId, employeeId, accessType, systemName, accountIdentifier, status } = req.body;

    const [item] = await db
      .insert(onboardingAccessRequests)
      .values({
        onboardingId,
        employeeId: employeeId || null,
        accessType: accessType || 'Company Email',
        systemName,
        accountIdentifier,
        status: status || 'REQUESTED',
        requestedByUserId: req.dbUser?.id,
      })
      .returning();

    res.status(201).json(item);
  } catch (error) {
    console.error('Error creating access request:', error);
    res.status(500).json({ error: 'Failed to create access request' });
  }
});

onboardingRouter.patch('/access-requests/:reqId', async (req: AuthRequest, res) => {
  try {
    const { reqId } = req.params;
    const { status, remarks } = req.body;

    const [updated] = await db
      .update(onboardingAccessRequests)
      .set({
        status,
        remarks,
        completedDate: status === 'COMPLETED' ? new Date().toISOString().split('T')[0] : null,
        responsibleUserId: req.dbUser?.id,
        updatedAt: sql`NOW()`,
      })
      .where(eq(onboardingAccessRequests.id, reqId))
      .returning();

    res.json(updated);
  } catch (error) {
    console.error('Error updating access request:', error);
    res.status(500).json({ error: 'Failed to update access request' });
  }
});

// ==========================================
// 16. ORIENTATION SESSIONS
// ==========================================
onboardingRouter.get('/orientations', async (req: AuthRequest, res) => {
  try {
    const orientations = await db.select().from(employeeOrientations).orderBy(desc(employeeOrientations.createdAt));
    res.json(orientations);
  } catch (error) {
    console.error('Error fetching orientations:', error);
    res.status(500).json({ error: 'Failed to fetch orientations' });
  }
});

onboardingRouter.post('/orientations', async (req: AuthRequest, res) => {
  try {
    const { onboardingId, employeeId, orientationDate, locationVenue, trainerName, topicsCovered, employeeAttended, status } = req.body;

    const [item] = await db
      .insert(employeeOrientations)
      .values({
        onboardingId,
        employeeId: employeeId || null,
        orientationDate,
        locationVenue,
        trainerName,
        topicsCovered,
        employeeAttended: employeeAttended || false,
        status: status || 'SCHEDULED',
      })
      .returning();

    res.status(201).json(item);
  } catch (error) {
    console.error('Error scheduling orientation:', error);
    res.status(500).json({ error: 'Failed to schedule orientation' });
  }
});

// ==========================================
// 17. POLICY ACKNOWLEDGEMENTS
// ==========================================
onboardingRouter.get('/policies', async (req: AuthRequest, res) => {
  try {
    const acks = await db.select().from(employeePolicyAcknowledgements).orderBy(desc(employeePolicyAcknowledgements.createdAt));
    res.json(acks);
  } catch (error) {
    console.error('Error fetching policy acks:', error);
    res.status(500).json({ error: 'Failed to fetch policy acknowledgements' });
  }
});

onboardingRouter.post('/policies', async (req: AuthRequest, res) => {
  try {
    const { onboardingId, employeeId, policyId, policyCode, policyName, policyVersion, acknowledgementMethod, status, notes } = req.body;

    const [item] = await db
      .insert(employeePolicyAcknowledgements)
      .values({
        onboardingId: onboardingId || null,
        employeeId,
        policyId,
        policyCode,
        policyName,
        policyVersion,
        acknowledgementDate: new Date().toISOString().split('T')[0],
        acknowledgementMethod: acknowledgementMethod || 'DIGITAL_SIGNATURE',
        status: status || 'ACKNOWLEDGED',
        notes,
      })
      .returning();

    res.status(201).json(item);
  } catch (error) {
    console.error('Error acknowledging policy:', error);
    res.status(500).json({ error: 'Failed to record policy acknowledgement' });
  }
});

// ==========================================
// 18. PROBATION RECORDS
// ==========================================
onboardingRouter.get('/probations', async (req: AuthRequest, res) => {
  try {
    const probations = await db.select().from(employeeProbationRecords).orderBy(desc(employeeProbationRecords.createdAt));
    const emps = await db.select().from(employees);
    const enriched = probations.map(p => ({
      ...p,
      employee: emps.find(e => e.id === p.employeeId),
      reportingManager: emps.find(e => e.id === p.reportingManagerEmployeeId),
    }));
    res.json(enriched);
  } catch (error) {
    console.error('Error fetching probation records:', error);
    res.status(500).json({ error: 'Failed to fetch probation records' });
  }
});

onboardingRouter.patch('/probations/:probationId', async (req: AuthRequest, res) => {
  try {
    const { probationId } = req.params;
    const { status, reviewNotes, extendedUntilDate, evaluationDate } = req.body;

    const [updated] = await db
      .update(employeeProbationRecords)
      .set({
        status,
        reviewNotes,
        extendedUntilDate: extendedUntilDate || null,
        evaluationDate: evaluationDate || new Date().toISOString().split('T')[0],
        evaluatedByUserId: req.dbUser?.id,
        updatedAt: sql`NOW()`,
      })
      .where(eq(employeeProbationRecords.id, probationId))
      .returning();

    // If confirmed, update employee employment_status to CONFIRMED
    if (status === 'CONFIRMED' && updated.employeeId) {
      await db
        .update(employees)
        .set({
          employmentStatus: 'CONFIRMED',
          confirmationDate: new Date().toISOString().split('T')[0],
          updatedAt: sql`NOW()`,
        })
        .where(eq(employees.id, updated.employeeId));
    }

    res.json(updated);
  } catch (error) {
    console.error('Error updating probation:', error);
    res.status(500).json({ error: 'Failed to update probation record' });
  }
});

// ==========================================
// 19. FINALIZE / COMPLETE ONBOARDING
// ==========================================
onboardingRouter.post('/records/:id/complete', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;

    const [record] = await db.select().from(onboardingRecords).where(eq(onboardingRecords.id, id));
    if (!record) {
      return res.status(404).json({ error: 'Onboarding record not found' });
    }

    if (!record.employeeId) {
      return res.status(400).json({ error: 'Cannot complete onboarding: Employee registration has not been performed yet' });
    }

    // Check mandatory tasks: must be completed, waived, or not applicable
    const tasks = await db.select().from(onboardingTasks).where(eq(onboardingTasks.onboardingId, id));
    const incompleteMandatoryTasks = tasks.filter(
      t => t.isMandatory && !['COMPLETED', 'WAIVED', 'NOT_APPLICABLE'].includes(t.status)
    );

    if (incompleteMandatoryTasks.length > 0) {
      return res.status(400).json({
        error: `Cannot complete onboarding: ${incompleteMandatoryTasks.length} mandatory task(s) are still pending. They must either be completed or formally waived.`,
        pendingTasks: incompleteMandatoryTasks.map(t => t.taskName),
      });
    }

    const todayStr = new Date().toISOString().split('T')[0];

    const [updated] = await db
      .update(onboardingRecords)
      .set({
        status: 'COMPLETED',
        onboardingCompletionDate: todayStr,
        updatedBy: req.dbUser?.id,
        updatedAt: sql`NOW()`,
      })
      .where(eq(onboardingRecords.id, id))
      .returning();

    await db.insert(onboardingStatusHistory).values({
      onboardingId: id,
      previousStatus: record.status,
      newStatus: 'COMPLETED',
      changeReason: 'All mandatory onboarding requirements, employee registration, and tasks successfully verified and completed.',
      changedByUserId: req.dbUser?.id,
    });

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Onboarding',
      tableName: 'onboarding_records',
      recordId: id,
      previousState: record,
      newState: updated,
    });

    res.json({
      message: 'Onboarding successfully completed',
      record: updated,
    });
  } catch (error) {
    console.error('Error completing onboarding:', error);
    res.status(500).json({ error: 'Failed to complete onboarding' });
  }
});

// ==========================================
// 20. CHECKLIST CONFIGS CRUD
// ==========================================
onboardingRouter.get('/checklist-configs', async (req: AuthRequest, res) => {
  try {
    const configs = await db.select().from(onboardingChecklistConfigs).orderBy(onboardingChecklistConfigs.sortOrder);
    res.json(configs);
  } catch (error) {
    console.error('Error fetching checklist configs:', error);
    res.status(500).json({ error: 'Failed to fetch checklist configs' });
  }
});
