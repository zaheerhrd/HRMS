import { Router } from 'express';
import { randomUUID } from 'crypto';
import { and, desc, eq, ilike, or, sql, inArray } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { formatDate, parseDateToDb } from '../utils/dateUtils.ts';
import { nextOfferSequenceNumber } from '../utils/offerLetterHelper.ts';
import {
  candidateSources,
  recruitmentAgencies,
  jobDescriptions,
  manpowerRequisitions,
  requisitionApprovals,
  vacancies,
  candidates,
  candidateApplications,
  employeeReferrals,
  candidateResumes,
  candidateScreenings,
  candidateInterviews,
  interviewPanelMembers,
  interviewEvaluations,
  candidateAssessments,
  candidateSelections,
  candidateOffers,
  preEmploymentChecklists,
  candidateTestAttempts,
  recruitmentQuestionnaires,
  recruitmentComparisonConfigs,
  companies,
  locations,
  departments,
  sections,
  designations,
  jobPositions,
  grades,
  costCentres,
  shifts,
  employeeCategories,
  employmentTypes,
  employees,
  employeeAssignments,
  users,
  documentTemplates,
  approvalWorkflows,
  approvalLevels,
  systemSettings,
} from '../db/schema.ts';
import { logAudit } from '../middleware/audit.ts';
import { type AuthRequest } from '../middleware/auth.ts';
import { recruitmentAssessmentRouter, candidatePortalRouter } from './recruitmentAssessmentRoutes.ts';
import { computeWeightedCandidateComparison, round2 } from '../utils/assessmentScoring.ts';
import {
  IN_PROCESS_APPLICATION_STAGES,
  canApplyToVacancy,
  canConvertToVacancy,
  computeVacancyHeadcountSummary,
  isValidVacancyStatus,
  shouldAutoCloseRequisition,
  shouldAutoCloseVacancy,
} from '../utils/vacancyLifecycleHelper.ts';

export const recruitmentRouter = Router();

// Candidate Assessment Portal (token-authenticated) and HR Questionnaire & Evaluation APIs
recruitmentRouter.use('/candidate-portal', candidatePortalRouter);
recruitmentRouter.use('/', recruitmentAssessmentRouter);

async function reconcileVacancyFulfillment(vacancyId: string): Promise<{
  vacancyClosed: boolean;
  requisitionClosed: boolean;
  joinedCount: number;
  approvedHeadcount: number;
}> {
  const [vac] = await db.select().from(vacancies).where(eq(vacancies.id, vacancyId));
  if (!vac) {
    return { vacancyClosed: false, requisitionClosed: false, joinedCount: 0, approvedHeadcount: 0 };
  }

  const [joinedRes] = await db
    .select({ count: sql<number>`count(*)` })
    .from(candidateApplications)
    .where(and(eq(candidateApplications.vacancyId, vac.id), eq(candidateApplications.currentStage, 'JOINED')));

  const joinedCount = Number(joinedRes?.count || 0);
  let vacancyClosed = vac.status === 'CLOSED';
  let requisitionClosed = false;

  if (
    shouldAutoCloseVacancy({
      currentStatus: vac.status,
      approvedHeadcount: vac.approvedHeadcount,
      joinedCount,
    })
  ) {
    await db
      .update(vacancies)
      .set({
        status: 'CLOSED',
        updatedAt: new Date(),
      })
      .where(eq(vacancies.id, vac.id));
    vacancyClosed = true;
  }

  if (vacancyClosed && vac.requisitionId) {
    const [reqRow] = await db
      .select({ id: manpowerRequisitions.id, status: manpowerRequisitions.status })
      .from(manpowerRequisitions)
      .where(eq(manpowerRequisitions.id, vac.requisitionId));

    if (reqRow) {
      const linkedVacancies = await db
        .select({ status: vacancies.status })
        .from(vacancies)
        .where(eq(vacancies.requisitionId, vac.requisitionId));

      if (
        shouldAutoCloseRequisition({
          requisitionStatus: reqRow.status,
          linkedVacancies,
        })
      ) {
        await db
          .update(manpowerRequisitions)
          .set({
            status: 'CLOSED',
            updatedAt: new Date(),
          })
          .where(eq(manpowerRequisitions.id, reqRow.id));
        requisitionClosed = true;
      }
    }
  }

  return {
    vacancyClosed,
    requisitionClosed,
    joinedCount,
    approvedHeadcount: vac.approvedHeadcount,
  };
}

async function reconcileOpenFilledVacancies(companyId?: string): Promise<void> {
  try {
    const conditions = [or(eq(vacancies.status, 'OPEN'), eq(vacancies.status, 'ON_HOLD'))];
    if (companyId) {
      conditions.push(eq(vacancies.companyId, companyId));
    }

    const activeVacancies = await db
      .select({
        id: vacancies.id,
        status: vacancies.status,
        approvedHeadcount: vacancies.approvedHeadcount,
      })
      .from(vacancies)
      .where(and(...conditions));

    for (const v of activeVacancies) {
      await reconcileVacancyFulfillment(v.id);
    }
  } catch (err: any) {
    console.warn('[Recruitment] Open vacancy reconciliation notice:', err?.message || err);
  }
}

// ==========================================
// 1. RECRUITMENT DASHBOARD & KPI STATS
// ==========================================
recruitmentRouter.get('/stats', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;
    await reconcileOpenFilledVacancies(companyId);

    let reqQuery = db.select({ count: sql<number>`count(*)` }).from(manpowerRequisitions);
    let vacQuery = db.select({ count: sql<number>`count(*)` }).from(vacancies);
    let canQuery = db.select({ count: sql<number>`count(*)` }).from(candidates);
    let appQuery = db.select({ count: sql<number>`count(*)` }).from(candidateApplications);

    if (companyId) {
      reqQuery = reqQuery.where(eq(manpowerRequisitions.companyId, companyId)) as any;
      vacQuery = vacQuery.where(eq(vacancies.companyId, companyId)) as any;
    }

    const [totalRequisitions] = await reqQuery;
    const [openVacancies] = await db
      .select({ count: sql<number>`count(*)` })
      .from(vacancies)
      .where(companyId ? and(eq(vacancies.companyId, companyId), eq(vacancies.status, 'OPEN')) : eq(vacancies.status, 'OPEN'));

    const [totalCandidates] = await canQuery;
    const [totalApplications] = await appQuery;

    // Stage counts
    const stages = [
      'NEW',
      'SCREENING',
      'SHORTLISTED',
      'TEST',
      'INTERVIEW',
      'SELECTION',
      'OFFER',
      'PRE_EMPLOYMENT',
      'JOINING',
      'JOINED',
      'REJECTED',
    ];

    const stageCounts = await db
      .select({
        stage: candidateApplications.currentStage,
        count: sql<number>`count(*)`,
      })
      .from(candidateApplications)
      .groupBy(candidateApplications.currentStage);

    const stageMap: Record<string, number> = {};
    stageCounts.forEach((s) => {
      stageMap[s.stage] = Number(s.count);
    });

    const pipelineStages = stages.map((st) => ({
      stage: st,
      count: stageMap[st] || 0,
    }));

    res.json({
      openRequisitions: Number(totalRequisitions?.count || 0),
      openVacancies: Number(openVacancies?.count || 0),
      totalCandidates: Number(totalCandidates?.count || 0),
      activeApplications: Number(totalApplications?.count || 0),
      screeningPending: stageMap['SCREENING'] || 0,
      interviewsScheduled: stageMap['INTERVIEW'] || 0,
      testsPending: stageMap['TEST'] || 0,
      selectionPending: stageMap['SELECTION'] || 0,
      offersIssued: stageMap['OFFER'] || 0,
      offersAccepted: stageMap['PRE_EMPLOYMENT'] || 0,
      preEmploymentPending: stageMap['PRE_EMPLOYMENT'] || 0,
      readyToJoin: stageMap['JOINING'] || 0,
      hiredCount: stageMap['JOINED'] || 0,
      pipelineStages,
    });
  } catch (error: any) {
    console.error('Error fetching recruitment stats:', error);
    res.status(500).json({ error: error.message || 'Failed to load recruitment statistics' });
  }
});

// ==========================================
// 2. CANDIDATE SOURCES
// ==========================================
recruitmentRouter.get('/sources', async (req, res) => {
  try {
    const list = await db.select().from(candidateSources).orderBy(candidateSources.sourceName);
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch candidate sources' });
  }
});

recruitmentRouter.post('/sources', async (req: AuthRequest, res) => {
  try {
    const { sourceCode, sourceName, sourceType, description } = req.body;
    if (!sourceCode || !sourceName) {
      return res.status(400).json({ error: 'sourceCode and sourceName are required' });
    }

    const [created] = await db
      .insert(candidateSources)
      .values({
        sourceCode: sourceCode.toUpperCase().trim(),
        sourceName: sourceName.trim(),
        sourceType: sourceType || 'Direct',
        description,
      })
      .returning();

    res.status(201).json(created);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create candidate source' });
  }
});

// ==========================================
// 3. RECRUITMENT AGENCIES
// ==========================================
recruitmentRouter.get('/agencies', async (req, res) => {
  try {
    const companyId = req.query.companyId as string;
    let query = db.select().from(recruitmentAgencies);
    if (companyId) {
      query = query.where(eq(recruitmentAgencies.companyId, companyId)) as any;
    }
    const list = await query.orderBy(recruitmentAgencies.agencyName);
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch agencies' });
  }
});

recruitmentRouter.post('/agencies', async (req: AuthRequest, res) => {
  try {
    const body = req.body;
    if (!body.agencyName || !body.contactPerson || !body.phone || !body.email) {
      return res.status(400).json({ error: 'Agency name, contact person, phone, and email are required' });
    }

    const [created] = await db
      .insert(recruitmentAgencies)
      .values({
        companyId: body.companyId || null,
        agencyName: body.agencyName.trim(),
        contactPerson: body.contactPerson.trim(),
        phone: body.phone.trim(),
        email: body.email.trim(),
        address: body.address,
        commissionTerms: body.commissionTerms,
        agreementReference: body.agreementReference,
        status: body.status || 'ACTIVE',
      })
      .returning();

    res.status(201).json(created);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create recruitment agency' });
  }
});

// ==========================================
// 4. JOB DESCRIPTIONS
// ==========================================
recruitmentRouter.get('/job-descriptions', async (req, res) => {
  try {
    const companyId = req.query.companyId as string;
    let query = db
      .select({
        id: jobDescriptions.id,
        companyId: jobDescriptions.companyId,
        companyName: companies.companyName,
        companyCode: companies.companyCode,
        positionId: jobDescriptions.positionId,
        positionTitle: jobPositions.positionTitle,
        designationId: jobDescriptions.designationId,
        designationName: designations.designationName,
        departmentId: jobDescriptions.departmentId,
        departmentName: departments.departmentName,
        jdCode: jobDescriptions.jdCode,
        jobTitle: jobDescriptions.jobTitle,
        jobPurpose: jobDescriptions.jobPurpose,
        keyResponsibilities: jobDescriptions.keyResponsibilities,
        keyPerformanceIndicators: jobDescriptions.keyPerformanceIndicators,
        requiredQualification: jobDescriptions.requiredQualification,
        requiredExperience: jobDescriptions.requiredExperience,
        requiredSkills: jobDescriptions.requiredSkills,
        behavioralCompetencies: jobDescriptions.behavioralCompetencies,
        workingConditions: jobDescriptions.workingConditions,
        version: jobDescriptions.version,
        isCurrent: jobDescriptions.isCurrent,
        status: jobDescriptions.status,
        createdAt: jobDescriptions.createdAt,
        updatedAt: jobDescriptions.updatedAt,
      })
      .from(jobDescriptions)
      .innerJoin(companies, eq(jobDescriptions.companyId, companies.id))
      .innerJoin(departments, eq(jobDescriptions.departmentId, departments.id))
      .innerJoin(designations, eq(jobDescriptions.designationId, designations.id))
      .leftJoin(jobPositions, eq(jobDescriptions.positionId, jobPositions.id));

    if (companyId && companyId !== 'ALL' && companyId !== '') {
      query = query.where(eq(jobDescriptions.companyId, companyId)) as any;
    }

    const list = await query.orderBy(desc(jobDescriptions.createdAt));
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch job descriptions' });
  }
});

recruitmentRouter.post('/job-descriptions', async (req: AuthRequest, res) => {
  try {
    const b = req.body;
    if (!b.companyId || !b.departmentId || !b.designationId || !b.jobTitle || !b.jobPurpose) {
      return res.status(400).json({ error: 'Company, Department, Designation, Job Title and Purpose are required' });
    }

    const jdCode = b.jdCode || `JD-${Date.now().toString().slice(-6)}`;

    const [created] = await db
      .insert(jobDescriptions)
      .values({
        companyId: b.companyId,
        departmentId: b.departmentId,
        designationId: b.designationId,
        positionId: b.positionId || null,
        jdCode,
        jobTitle: b.jobTitle.trim(),
        jobPurpose: b.jobPurpose.trim(),
        keyResponsibilities: b.keyResponsibilities || '',
        keyPerformanceIndicators: b.keyPerformanceIndicators || null,
        requiredQualification: b.requiredQualification || 'Bachelor Degree in related field',
        requiredExperience: b.requiredExperience || '2-4 years relevant experience',
        requiredSkills: b.requiredSkills || '',
        behavioralCompetencies: b.behavioralCompetencies || null,
        workingConditions: b.workingConditions || null,
        version: b.version || '1.0',
        status: b.status || 'ACTIVE',
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    res.status(201).json(created);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create job description' });
  }
});

recruitmentRouter.put('/job-descriptions/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const b = req.body;

    const [updated] = await db
      .update(jobDescriptions)
      .set({
        companyId: b.companyId,
        departmentId: b.departmentId,
        designationId: b.designationId,
        positionId: b.positionId || null,
        jdCode: b.jdCode,
        jobTitle: b.jobTitle ? b.jobTitle.trim() : undefined,
        jobPurpose: b.jobPurpose ? b.jobPurpose.trim() : undefined,
        keyResponsibilities: b.keyResponsibilities !== undefined ? b.keyResponsibilities : undefined,
        keyPerformanceIndicators: b.keyPerformanceIndicators !== undefined ? b.keyPerformanceIndicators : undefined,
        requiredQualification: b.requiredQualification,
        requiredExperience: b.requiredExperience,
        requiredSkills: b.requiredSkills,
        behavioralCompetencies: b.behavioralCompetencies,
        workingConditions: b.workingConditions,
        version: b.version,
        status: b.status,
        updatedAt: new Date(),
      })
      .where(eq(jobDescriptions.id, id))
      .returning();

    if (!updated) {
      return res.status(404).json({ error: 'Job description not found' });
    }

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update job description' });
  }
});

recruitmentRouter.delete('/job-descriptions/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const [deleted] = await db
      .delete(jobDescriptions)
      .where(eq(jobDescriptions.id, id))
      .returning();

    if (!deleted) {
      return res.status(404).json({ error: 'Job description not found' });
    }

    res.json({ message: 'Job description deleted successfully', id });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to delete job description' });
  }
});

recruitmentRouter.get('/job-descriptions/:id/employees', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const [jd] = await db
      .select({
        id: jobDescriptions.id,
        companyId: jobDescriptions.companyId,
        companyName: companies.companyName,
        companyCode: companies.companyCode,
        designationId: jobDescriptions.designationId,
        designationName: designations.designationName,
        departmentId: jobDescriptions.departmentId,
        departmentName: departments.departmentName,
        positionId: jobDescriptions.positionId,
        jdCode: jobDescriptions.jdCode,
        jobTitle: jobDescriptions.jobTitle,
        version: jobDescriptions.version,
        status: jobDescriptions.status,
      })
      .from(jobDescriptions)
      .innerJoin(companies, eq(jobDescriptions.companyId, companies.id))
      .innerJoin(designations, eq(jobDescriptions.designationId, designations.id))
      .innerJoin(departments, eq(jobDescriptions.departmentId, departments.id))
      .where(eq(jobDescriptions.id, id));

    if (!jd) {
      return res.status(404).json({ error: 'Job description not found' });
    }

    const assignedStaff = await db
      .select({
        id: employees.id,
        employeeId: employees.employeeId,
        fullName: employees.fullName,
        fatherName: employees.fatherName,
        officialEmail: employees.officialEmail,
        mobileNumber: employees.mobileNumber,
        joiningDate: employees.joiningDate,
        employmentStatus: employees.employmentStatus,
        status: employees.status,
        companyId: employees.companyId,
        companyName: companies.companyName,
        companyCode: companies.companyCode,
        locationId: employees.locationId,
        locationName: locations.locationName,
        departmentId: employees.departmentId,
        departmentName: departments.departmentName,
        designationId: employees.designationId,
        designationName: designations.designationName,
        positionId: employees.positionId,
        positionTitle: jobPositions.positionTitle,
      })
      .from(employees)
      .innerJoin(companies, eq(employees.companyId, companies.id))
      .innerJoin(designations, eq(employees.designationId, designations.id))
      .innerJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(locations, eq(employees.locationId, locations.id))
      .leftJoin(jobPositions, eq(employees.positionId, jobPositions.id))
      .where(
        and(
          eq(employees.designationId, jd.designationId),
          eq(employees.status, 'ACTIVE')
        )
      )
      .orderBy(employees.employeeId);

    res.json({
      jd,
      assignedStaff,
      totalCount: assignedStaff.length,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch assigned staff' });
  }
});

recruitmentRouter.post('/job-descriptions/:id/assign-employee', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { employeeId, effectiveFrom, notes } = req.body;

    if (!employeeId) {
      return res.status(400).json({ error: 'employeeId is required' });
    }

    const [jd] = await db
      .select()
      .from(jobDescriptions)
      .where(eq(jobDescriptions.id, id));

    if (!jd) {
      return res.status(404).json({ error: 'Job description not found' });
    }

    const [emp] = await db
      .select()
      .from(employees)
      .where(eq(employees.id, employeeId));

    if (!emp) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const effDate = effectiveFrom || new Date().toISOString().split('T')[0];

    // Update employee master record with this Designation and Department
    await db
      .update(employees)
      .set({
        designationId: jd.designationId,
        departmentId: jd.departmentId || emp.departmentId,
        positionId: jd.positionId || emp.positionId,
        updatedAt: new Date(),
      })
      .where(eq(employees.id, employeeId));

    // Archive current assignments
    await db
      .update(employeeAssignments)
      .set({ isCurrent: false, effectiveTo: effDate })
      .where(and(eq(employeeAssignments.employeeId, employeeId), eq(employeeAssignments.isCurrent, true)));

    // Insert new assignment record
    await db.insert(employeeAssignments).values({
      employeeId,
      companyId: emp.companyId,
      locationId: emp.locationId,
      departmentId: jd.departmentId || emp.departmentId,
      sectionId: emp.sectionId,
      designationId: jd.designationId,
      positionId: jd.positionId || emp.positionId,
      gradeId: emp.gradeId,
      costCentreId: emp.costCentreId,
      shiftId: emp.shiftId,
      reportingToEmployeeId: emp.reportingToEmployeeId,
      employmentTypeId: emp.employmentTypeId,
      employeeCategoryId: emp.employeeCategoryId,
      effectiveFrom: effDate,
      isCurrent: true,
      assignmentType: 'PERMANENT',
      reason: 'Job Description Assignment',
      notes: notes || `Directly assigned to Job Description: ${jd.jdCode} (${jd.jobTitle})`,
      createdBy: req.user?.id,
    });

    res.json({
      message: `Employee ${emp.fullName} (${emp.employeeId}) successfully assigned to ${jd.jobTitle}!`,
      employeeId,
      jdId: id,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to assign employee to job description' });
  }
});

// ==========================================
// 5. MANPOWER REQUISITIONS
// ==========================================
recruitmentRouter.get('/requisitions', async (req, res) => {
  try {
    const companyId = req.query.companyId as string;
    const status = req.query.status as string;

    let query = db
      .select({
        id: manpowerRequisitions.id,
        requisitionNumber: manpowerRequisitions.requisitionNumber,
        companyId: manpowerRequisitions.companyId,
        companyName: companies.companyName,
        locationId: manpowerRequisitions.locationId,
        locationName: locations.locationName,
        departmentId: manpowerRequisitions.departmentId,
        departmentName: departments.departmentName,
        sectionId: manpowerRequisitions.sectionId,
        sectionName: sections.sectionName,
        positionId: manpowerRequisitions.positionId,
        positionTitle: jobPositions.positionTitle,
        designationId: manpowerRequisitions.designationId,
        designationName: designations.designationName,
        gradeId: manpowerRequisitions.gradeId,
        gradeName: grades.gradeName,
        employmentTypeId: manpowerRequisitions.employmentTypeId,
        employmentTypeName: employmentTypes.typeName,
        employeeCategoryId: manpowerRequisitions.employeeCategoryId,
        employeeCategoryName: employeeCategories.categoryName,
        requisitionType: manpowerRequisitions.requisitionType,
        replacementForEmployeeId: manpowerRequisitions.replacementForEmployeeId,
        replacementEmployeeName: employees.fullName,
        requiredHeadcount: manpowerRequisitions.requiredHeadcount,
        targetJoiningDate: manpowerRequisitions.targetJoiningDate,
        minSalary: manpowerRequisitions.minSalary,
        maxSalary: manpowerRequisitions.maxSalary,
        justificationReason: manpowerRequisitions.justificationReason,
        requiredQualification: manpowerRequisitions.requiredQualification,
        requiredExperience: manpowerRequisitions.requiredExperience,
        requiredSkills: manpowerRequisitions.requiredSkills,
        requestedByUserId: manpowerRequisitions.requestedByUserId,
        requestedByName: sql<string>`concat(${users.firstName}, ' ', ${users.lastName})`,
        requestDate: manpowerRequisitions.requestDate,
        status: manpowerRequisitions.status,
        workflowId: manpowerRequisitions.workflowId,
        remarks: manpowerRequisitions.remarks,
        createdAt: manpowerRequisitions.createdAt,
        updatedAt: manpowerRequisitions.updatedAt,
      })
      .from(manpowerRequisitions)
      .innerJoin(companies, eq(manpowerRequisitions.companyId, companies.id))
      .innerJoin(locations, eq(manpowerRequisitions.locationId, locations.id))
      .innerJoin(departments, eq(manpowerRequisitions.departmentId, departments.id))
      .innerJoin(jobPositions, eq(manpowerRequisitions.positionId, jobPositions.id))
      .innerJoin(designations, eq(manpowerRequisitions.designationId, designations.id))
      .leftJoin(users, eq(manpowerRequisitions.requestedByUserId, users.id))
      .leftJoin(sections, eq(manpowerRequisitions.sectionId, sections.id))
      .leftJoin(grades, eq(manpowerRequisitions.gradeId, grades.id))
      .leftJoin(employmentTypes, eq(manpowerRequisitions.employmentTypeId, employmentTypes.id))
      .leftJoin(employeeCategories, eq(manpowerRequisitions.employeeCategoryId, employeeCategories.id))
      .leftJoin(employees, eq(manpowerRequisitions.replacementForEmployeeId, employees.id));

    const conditions = [];
    if (companyId) conditions.push(eq(manpowerRequisitions.companyId, companyId));
    if (status) conditions.push(eq(manpowerRequisitions.status, status));

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const list = await query.orderBy(desc(manpowerRequisitions.createdAt));
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch manpower requisitions' });
  }
});

recruitmentRouter.post('/requisitions', async (req: AuthRequest, res) => {
  try {
    const b = req.body;
    if (!b.companyId || !b.locationId || !b.departmentId || !b.positionId || !b.designationId) {
      return res.status(400).json({ error: 'Company, Location, Department, Position and Designation are required' });
    }

    // Generate requisition number
    const count = await db.select({ count: sql<number>`count(*)` }).from(manpowerRequisitions);
    const seq = String(Number(count[0]?.count || 0) + 1).padStart(4, '0');
    const reqNum = `MR-${new Date().getFullYear()}-${seq}`;

    let reqUserId = req.dbUser?.id || b.requestedByUserId;
    if (!reqUserId) {
      const [u] = await db.select().from(users).limit(1);
      reqUserId = u?.id;
    }

    const [created] = await db
      .insert(manpowerRequisitions)
      .values({
        requisitionNumber: reqNum,
        companyId: b.companyId,
        locationId: b.locationId,
        departmentId: b.departmentId,
        sectionId: b.sectionId || null,
        positionId: b.positionId,
        designationId: b.designationId,
        gradeId: b.gradeId || null,
        employmentTypeId: b.employmentTypeId || null,
        employeeCategoryId: b.employeeCategoryId || null,
        requisitionType: b.requisitionType || 'New Position',
        replacementForEmployeeId: b.replacementForEmployeeId || null,
        requiredHeadcount: Number(b.requiredHeadcount || 1),
        targetJoiningDate: b.targetJoiningDate || new Date().toISOString().split('T')[0],
        minSalary: b.minSalary ? String(b.minSalary) : null,
        maxSalary: b.maxSalary ? String(b.maxSalary) : null,
        justificationReason: b.justificationReason || 'Business expansion / workload requirements',
        requiredQualification: b.requiredQualification,
        requiredExperience: b.requiredExperience,
        requiredSkills: b.requiredSkills,
        requestedByUserId: reqUserId,
        status: b.status || 'SUBMITTED',
        workflowId: b.workflowId || null,
        remarks: b.remarks,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Recruitment',
      tableName: 'manpower_requisitions',
      recordId: created.id,
      newState: created,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json(created);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create requisition' });
  }
});

recruitmentRouter.post('/requisitions/:id/approve', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { action, comments } = req.body; // APPROVED or REJECTED

    const [existing] = await db.select().from(manpowerRequisitions).where(eq(manpowerRequisitions.id, id));
    if (!existing) return res.status(404).json({ error: 'Requisition not found' });

    const newStatus = action === 'APPROVED' ? 'APPROVED' : 'REJECTED';

    const [updated] = await db
      .update(manpowerRequisitions)
      .set({
        status: newStatus,
        updatedAt: new Date(),
      })
      .where(eq(manpowerRequisitions.id, id))
      .returning();

    // Log approval history step safely
    try {
      let approverId = req.dbUser?.id || existing.requestedByUserId;
      if (!approverId) {
        const [fallbackUser] = await db.select({ id: users.id }).from(users).limit(1);
        approverId = fallbackUser?.id;
      }

      if (approverId) {
        await db.insert(requisitionApprovals).values({
          requisitionId: id,
          levelOrder: 1,
          levelName: 'Management Approval',
          approverUserId: approverId,
          action: newStatus,
          comments: comments || `Requisition ${newStatus.toLowerCase()} by authorized manager`,
          actionDate: new Date(),
        });
      }
    } catch (logErr: any) {
      console.warn('[Recruitment] Requisition approval log notice:', logErr.message);
    }

    // If approved, optionally auto-create or make ready for vacancy
    if (newStatus === 'APPROVED') {
      const vCount = await db.select({ count: sql<number>`count(*)` }).from(vacancies);
      const vSeq = String(Number(vCount[0]?.count || 0) + 1).padStart(4, '0');
      const vCode = `VAC-${new Date().getFullYear()}-${vSeq}`;

      const [desig] = await db.select().from(designations).where(eq(designations.id, existing.designationId));

      await db.insert(vacancies).values({
        vacancyCode: vCode,
        requisitionId: existing.id,
        companyId: existing.companyId,
        locationId: existing.locationId,
        departmentId: existing.departmentId,
        sectionId: existing.sectionId,
        positionId: existing.positionId,
        designationId: existing.designationId,
        gradeId: existing.gradeId,
        vacancyTitle: desig ? desig.designationName : 'Open Vacancy',
        approvedHeadcount: existing.requiredHeadcount,
        publishedDate: new Date().toISOString().split('T')[0],
        status: 'OPEN',
      });
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Recruitment',
      tableName: 'manpower_requisitions',
      recordId: id,
      previousState: existing,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to approve requisition' });
  }
});

// ==========================================
// 6. VACANCIES (POSITION / HEADCOUNT MANAGEMENT)
// ==========================================
recruitmentRouter.get('/vacancies', async (req, res) => {
  try {
    const companyId = req.query.companyId as string;
    const status = req.query.status as string;

    await reconcileOpenFilledVacancies(companyId);

    let query = db
      .select({
        id: vacancies.id,
        vacancyCode: vacancies.vacancyCode,
        requisitionId: vacancies.requisitionId,
        requisitionNumber: manpowerRequisitions.requisitionNumber,
        companyId: vacancies.companyId,
        companyName: companies.companyName,
        locationId: vacancies.locationId,
        locationName: locations.locationName,
        departmentId: vacancies.departmentId,
        departmentName: departments.departmentName,
        sectionId: vacancies.sectionId,
        sectionName: sections.sectionName,
        positionId: vacancies.positionId,
        positionTitle: jobPositions.positionTitle,
        approvedHeadcount: vacancies.approvedHeadcount,
        designationId: vacancies.designationId,
        designationName: designations.designationName,
        gradeId: vacancies.gradeId,
        gradeName: grades.gradeName,
        jdId: vacancies.jdId,
        vacancyTitle: vacancies.vacancyTitle,
        publishedDate: vacancies.publishedDate,
        targetClosureDate: vacancies.targetClosureDate,
        recruiterUserId: vacancies.recruiterUserId,
        recruiterName: sql<string>`concat(${users.firstName}, ' ', ${users.lastName})`,
        postingChannels: vacancies.postingChannels,
        status: vacancies.status,
        createdAt: vacancies.createdAt,
        updatedAt: vacancies.updatedAt,
      })
      .from(vacancies)
      .innerJoin(companies, eq(vacancies.companyId, companies.id))
      .innerJoin(locations, eq(vacancies.locationId, locations.id))
      .innerJoin(departments, eq(vacancies.departmentId, departments.id))
      .innerJoin(jobPositions, eq(vacancies.positionId, jobPositions.id))
      .innerJoin(designations, eq(vacancies.designationId, designations.id))
      .leftJoin(manpowerRequisitions, eq(vacancies.requisitionId, manpowerRequisitions.id))
      .leftJoin(sections, eq(vacancies.sectionId, sections.id))
      .leftJoin(grades, eq(vacancies.gradeId, grades.id))
      .leftJoin(users, eq(vacancies.recruiterUserId, users.id));

    const conditions = [];
    if (companyId) conditions.push(eq(vacancies.companyId, companyId));
    if (status) conditions.push(eq(vacancies.status, status));

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const list = await query.orderBy(desc(vacancies.createdAt));

    // Calculate filled headcount, joined hires, and candidates in process dynamically
    const enriched = await Promise.all(
      list.map(async (v) => {
        const [joinedRes] = await db
          .select({ count: sql<number>`count(*)` })
          .from(candidateApplications)
          .where(and(eq(candidateApplications.vacancyId, v.id), eq(candidateApplications.currentStage, 'JOINED')));

        // Current active employees assigned to this position
        const [activeAssigned] = await db
          .select({ count: sql<number>`count(*)` })
          .from(employeeAssignments)
          .where(and(eq(employeeAssignments.positionId, v.positionId), eq(employeeAssignments.isCurrent, true)));

        // Candidates currently in process for this vacancy
        const [appsCount] = await db
          .select({ count: sql<number>`count(*)` })
          .from(candidateApplications)
          .where(
            and(
              eq(candidateApplications.vacancyId, v.id),
              inArray(candidateApplications.currentStage, [...IN_PROCESS_APPLICATION_STAGES])
            )
          );

        const summary = computeVacancyHeadcountSummary({
          approvedHeadcount: v.approvedHeadcount,
          joinedCount: Number(joinedRes?.count || 0),
          activeAssignedCount: Number(activeAssigned?.count || 0),
          candidatesInProcessCount: Number(appsCount?.count || 0),
          status: v.status,
        });

        return {
          ...v,
          ...summary,
        };
      })
    );

    res.json(enriched);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch vacancies' });
  }
});

recruitmentRouter.post('/vacancies', async (req: AuthRequest, res) => {
  try {
    const b = req.body;
    if (!b.companyId || !b.locationId || !b.departmentId || !b.positionId || !b.designationId || !b.vacancyTitle) {
      return res.status(400).json({ error: 'Company, Location, Department, Position, Designation and Title are required' });
    }

    const count = await db.select({ count: sql<number>`count(*)` }).from(vacancies);
    const seq = String(Number(count[0]?.count || 0) + 1).padStart(4, '0');
    const vCode = `VAC-${new Date().getFullYear()}-${seq}`;

    const [created] = await db
      .insert(vacancies)
      .values({
        vacancyCode: vCode,
        requisitionId: b.requisitionId || null,
        companyId: b.companyId,
        locationId: b.locationId,
        departmentId: b.departmentId,
        sectionId: b.sectionId || null,
        positionId: b.positionId,
        designationId: b.designationId,
        gradeId: b.gradeId || null,
        jdId: b.jdId || null,
        vacancyTitle: b.vacancyTitle.trim(),
        approvedHeadcount: Number(b.approvedHeadcount || 1),
        publishedDate: b.publishedDate || new Date().toISOString().split('T')[0],
        targetClosureDate: b.targetClosureDate || null,
        recruiterUserId: b.recruiterUserId || req.dbUser?.id || null,
        postingChannels: b.postingChannels ? JSON.stringify(b.postingChannels) : '["Portal","LinkedIn"]',
        status: b.status || 'OPEN',
      })
      .returning();

    res.status(201).json(created);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create vacancy' });
  }
});

recruitmentRouter.patch('/vacancies/:id/status', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const nextStatus = String(req.body?.status || '').trim().toUpperCase();
    if (!isValidVacancyStatus(nextStatus)) {
      return res.status(400).json({ error: 'Valid vacancy status (OPEN, ON_HOLD, CLOSED, CANCELLED) is required.' });
    }

    const [existing] = await db.select().from(vacancies).where(eq(vacancies.id, id));
    if (!existing) {
      return res.status(404).json({ error: 'Vacancy not found' });
    }

    if (nextStatus === 'OPEN') {
      const [joinedRes] = await db
        .select({ count: sql<number>`count(*)` })
        .from(candidateApplications)
        .where(and(eq(candidateApplications.vacancyId, id), eq(candidateApplications.currentStage, 'JOINED')));
      const joinedCount = Number(joinedRes?.count || 0);
      if (joinedCount >= existing.approvedHeadcount) {
        return res.status(400).json({
          error: 'All approved headcount for this vacancy is already filled. Create a new requisition or vacancy for additional hiring.',
        });
      }
    }

    const [updated] = await db
      .update(vacancies)
      .set({ status: nextStatus, updatedAt: new Date() })
      .where(eq(vacancies.id, id))
      .returning();

    if (nextStatus === 'CLOSED' && existing.requisitionId) {
      const [reqRow] = await db
        .select({ id: manpowerRequisitions.id, status: manpowerRequisitions.status })
        .from(manpowerRequisitions)
        .where(eq(manpowerRequisitions.id, existing.requisitionId));
      if (reqRow) {
        const linked = await db
          .select({ status: vacancies.status })
          .from(vacancies)
          .where(eq(vacancies.requisitionId, existing.requisitionId));
        if (shouldAutoCloseRequisition({ requisitionStatus: reqRow.status, linkedVacancies: linked })) {
          await db
            .update(manpowerRequisitions)
            .set({ status: 'CLOSED', updatedAt: new Date() })
            .where(eq(manpowerRequisitions.id, reqRow.id));
        }
      }
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Recruitment',
      tableName: 'vacancies',
      recordId: id,
      previousState: existing,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update vacancy status' });
  }
});

recruitmentRouter.post('/vacancies/:id/close-pending-applications', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const reason = String(req.body?.reason || 'Vacancy headcount filled by selected candidate').trim();

    const [vac] = await db.select().from(vacancies).where(eq(vacancies.id, id));
    if (!vac) {
      return res.status(404).json({ error: 'Vacancy not found' });
    }

    const pendingApps = await db
      .select({
        id: candidateApplications.id,
        candidateId: candidateApplications.candidateId,
      })
      .from(candidateApplications)
      .where(
        and(
          eq(candidateApplications.vacancyId, id),
          inArray(candidateApplications.currentStage, [...IN_PROCESS_APPLICATION_STAGES])
        )
      );

    if (pendingApps.length === 0) {
      return res.json({ closedCount: 0, message: 'No active pending applications found for this vacancy.' });
    }

    const appIds = pendingApps.map((a) => a.id);
    const candidateIds = Array.from(new Set(pendingApps.map((a) => a.candidateId)));

    await db
      .update(candidateApplications)
      .set({
        currentStage: 'WITHDRAWN',
        applicationStatus: 'WITHDRAWN',
        rejectionReason: reason,
        updatedAt: new Date(),
      })
      .where(inArray(candidateApplications.id, appIds));

    // Withdraw any unaccepted offers tied to these applications
    await db
      .update(candidateOffers)
      .set({
        offerStatus: 'WITHDRAWN',
        acceptanceNotes: reason,
        updatedAt: new Date(),
      })
      .where(
        and(
          inArray(candidateOffers.applicationId, appIds),
          inArray(candidateOffers.offerStatus, ['DRAFT', 'APPROVAL_PENDING', 'APPROVED', 'ISSUED'])
        )
      );

    // Restore non-hired candidates with no remaining active applications back to AVAILABLE
    for (const cId of candidateIds) {
      const [cand] = await db
        .select({ id: candidates.id, candidateStatus: candidates.candidateStatus })
        .from(candidates)
        .where(eq(candidates.id, cId));

      if (!cand || cand.candidateStatus === 'HIRED') continue;

      const [otherActive] = await db
        .select({ id: candidateApplications.id })
        .from(candidateApplications)
        .where(
          and(
            eq(candidateApplications.candidateId, cId),
            inArray(candidateApplications.currentStage, [...IN_PROCESS_APPLICATION_STAGES])
          )
        )
        .limit(1);

      if (!otherActive) {
        await db
          .update(candidates)
          .set({ candidateStatus: 'AVAILABLE', updatedAt: new Date() })
          .where(eq(candidates.id, cId));
      }
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Recruitment',
      tableName: 'candidate_applications',
      recordId: id,
      newState: { vacancyId: id, closedApplicationsCount: pendingApps.length, reason },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({
      closedCount: pendingApps.length,
      message: `Closed ${pendingApps.length} remaining in-process application${pendingApps.length === 1 ? '' : 's'} for ${vac.vacancyCode}.`,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to close pending applications' });
  }
});

// ==========================================
// 7. CANDIDATE DATABASE & REGISTRATION
// ==========================================
recruitmentRouter.get('/candidates/next-id', async (req, res) => {
  try {
    const [c] = await db.select({ count: sql<number>`count(*)` }).from(candidates);
    const nextSeq = Number(c?.count || 0) + 1;
    res.json({
      nextId: `CAN-${String(nextSeq).padStart(4, '0')}`,
      count: nextSeq,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to generate next candidate ID' });
  }
});

recruitmentRouter.get('/candidates', async (req, res) => {
  try {
    const search = req.query.search as string;
    const status = req.query.status as string;

    let query = db
      .select({
        id: candidates.id,
        candidateNumber: candidates.candidateNumber,
        firstName: candidates.firstName,
        middleName: candidates.middleName,
        lastName: candidates.lastName,
        fullName: candidates.fullName,
        fatherName: candidates.fatherName,
        identityNumber: candidates.identityNumber,
        dateOfBirth: candidates.dateOfBirth,
        gender: candidates.gender,
        mobile: candidates.mobile,
        email: candidates.email,
        city: candidates.city,
        province: candidates.province,
        country: candidates.country,
        currentEmployer: candidates.currentEmployer,
        currentDesignation: candidates.currentDesignation,
        currentSalary: candidates.currentSalary,
        expectedSalary: candidates.expectedSalary,
        noticePeriodDays: candidates.noticePeriodDays,
        totalExperienceYears: candidates.totalExperienceYears,
        relevantExperienceYears: candidates.relevantExperienceYears,
        highestQualification: candidates.highestQualification,
        primarySkills: candidates.primarySkills,
        sourceId: candidates.sourceId,
        sourceName: candidateSources.sourceName,
        candidateStatus: candidates.candidateStatus,
        convertedEmployeeId: candidates.convertedEmployeeId,
        convertedEmployeeCode: employees.employeeId,
        remarks: candidates.remarks,
        createdAt: candidates.createdAt,
        updatedAt: candidates.updatedAt,
      })
      .from(candidates)
      .leftJoin(candidateSources, eq(candidates.sourceId, candidateSources.id))
      .leftJoin(employees, eq(candidates.convertedEmployeeId, employees.id));

    const conditions = [];
    if (search) {
      conditions.push(
        or(
          ilike(candidates.fullName, `%${search}%`),
          ilike(candidates.candidateNumber, `%${search}%`),
          ilike(candidates.email, `%${search}%`),
          ilike(candidates.mobile, `%${search}%`),
          ilike(candidates.primarySkills, `%${search}%`),
          ilike(candidates.currentEmployer, `%${search}%`)
        )
      );
    }
    if (status) {
      conditions.push(eq(candidates.candidateStatus, status));
    }

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const list = await query.orderBy(desc(candidates.createdAt));
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch candidates' });
  }
});

recruitmentRouter.get('/candidates/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const [c] = await db
      .select({
        id: candidates.id,
        candidateNumber: candidates.candidateNumber,
        firstName: candidates.firstName,
        middleName: candidates.middleName,
        lastName: candidates.lastName,
        fullName: candidates.fullName,
        fatherName: candidates.fatherName,
        identityNumber: candidates.identityNumber,
        dateOfBirth: candidates.dateOfBirth,
        gender: candidates.gender,
        mobile: candidates.mobile,
        email: candidates.email,
        city: candidates.city,
        province: candidates.province,
        country: candidates.country,
        currentEmployer: candidates.currentEmployer,
        currentDesignation: candidates.currentDesignation,
        currentSalary: candidates.currentSalary,
        expectedSalary: candidates.expectedSalary,
        noticePeriodDays: candidates.noticePeriodDays,
        totalExperienceYears: candidates.totalExperienceYears,
        relevantExperienceYears: candidates.relevantExperienceYears,
        highestQualification: candidates.highestQualification,
        primarySkills: candidates.primarySkills,
        sourceId: candidates.sourceId,
        sourceName: candidateSources.sourceName,
        candidateStatus: candidates.candidateStatus,
        convertedEmployeeId: candidates.convertedEmployeeId,
        convertedEmployeeCode: employees.employeeId,
        remarks: candidates.remarks,
        createdAt: candidates.createdAt,
        updatedAt: candidates.updatedAt,
      })
      .from(candidates)
      .leftJoin(candidateSources, eq(candidates.sourceId, candidateSources.id))
      .leftJoin(employees, eq(candidates.convertedEmployeeId, employees.id))
      .where(eq(candidates.id, id));

    if (!c) return res.status(404).json({ error: 'Candidate not found' });

    // Applications of this candidate
    const apps = await db
      .select({
        id: candidateApplications.id,
        applicationNumber: candidateApplications.applicationNumber,
        vacancyId: candidateApplications.vacancyId,
        vacancyTitle: vacancies.vacancyTitle,
        applicationDate: candidateApplications.applicationDate,
        currentStage: candidateApplications.currentStage,
        applicationStatus: candidateApplications.applicationStatus,
      })
      .from(candidateApplications)
      .innerJoin(vacancies, eq(candidateApplications.vacancyId, vacancies.id))
      .where(eq(candidateApplications.candidateId, id));

    // Interviews
    const ints = await db
      .select()
      .from(candidateInterviews)
      .where(eq(candidateInterviews.candidateId, id))
      .orderBy(desc(candidateInterviews.scheduledDate));

    // Checklists
    const checks = await db
      .select()
      .from(preEmploymentChecklists)
      .where(eq(preEmploymentChecklists.candidateId, id));

    res.json({
      ...c,
      applications: apps,
      interviews: ints,
      checklists: checks,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch candidate dossier' });
  }
});

recruitmentRouter.post('/candidates', async (req: AuthRequest, res) => {
  try {
    const b = req.body;
    if (!b.firstName || !b.lastName || !b.mobile || !b.email) {
      return res.status(400).json({ error: 'First name, last name, mobile and email are required' });
    }

    const [c] = await db.select({ count: sql<number>`count(*)` }).from(candidates);
    const candidateNumber = b.candidateNumber || `CAN-${String(Number(c?.count || 0) + 1).padStart(4, '0')}`;
    const fullName = `${b.firstName.trim()} ${b.middleName ? b.middleName.trim() + ' ' : ''}${b.lastName.trim()}`.trim();

    const [created] = await db
      .insert(candidates)
      .values({
        candidateNumber,
        firstName: b.firstName.trim(),
        middleName: b.middleName?.trim() || null,
        lastName: b.lastName.trim(),
        fullName,
        fatherName: b.fatherName?.trim() || null,
        identityNumber: b.identityNumber?.trim() || null,
        dateOfBirth: b.dateOfBirth || null,
        gender: b.gender || 'Male',
        mobile: b.mobile.trim(),
        email: b.email.trim(),
        city: b.city || null,
        province: b.province || null,
        country: b.country || 'Pakistan',
        currentEmployer: b.currentEmployer || null,
        currentDesignation: b.currentDesignation || null,
        currentSalary: b.currentSalary ? String(b.currentSalary) : null,
        expectedSalary: b.expectedSalary ? String(b.expectedSalary) : null,
        noticePeriodDays: Number(b.noticePeriodDays || 30),
        totalExperienceYears: b.totalExperienceYears ? String(b.totalExperienceYears) : '0.0',
        relevantExperienceYears: b.relevantExperienceYears ? String(b.relevantExperienceYears) : '0.0',
        highestQualification: b.highestQualification || null,
        primarySkills: b.primarySkills || null,
        sourceId: b.sourceId || null,
        candidateStatus: b.candidateStatus || 'AVAILABLE',
        remarks: b.remarks || null,
      })
      .returning();

    // If an initial vacancyId was passed, auto-create application!
    if (b.applyVacancyId) {
      const aCount = await db.select({ count: sql<number>`count(*)` }).from(candidateApplications);
      const appNum = `APP-${new Date().getFullYear()}-${String(Number(aCount[0]?.count || 0) + 1).padStart(4, '0')}`;

      await db.insert(candidateApplications).values({
        applicationNumber: appNum,
        candidateId: created.id,
        vacancyId: b.applyVacancyId,
        sourceId: b.sourceId || null,
        agencyId: b.agencyId || null,
        recruiterUserId: req.dbUser?.id || null,
        currentStage: 'NEW',
        applicationStatus: 'NEW',
      });
    }

    res.status(201).json(created);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create candidate' });
  }
});

// ==========================================
// 8. APPLICATION PIPELINE & STAGES
// ==========================================
recruitmentRouter.get('/applications', async (req, res) => {
  try {
    const vacancyId = req.query.vacancyId as string;
    const stage = req.query.stage as string;

    let query = db
      .select({
        id: candidateApplications.id,
        applicationNumber: candidateApplications.applicationNumber,
        candidateId: candidateApplications.candidateId,
        candidateName: candidates.fullName,
        candidateEmail: candidates.email,
        candidateMobile: candidates.mobile,
        currentEmployer: candidates.currentEmployer,
        totalExperienceYears: candidates.totalExperienceYears,
        expectedSalary: candidates.expectedSalary,
        vacancyId: candidateApplications.vacancyId,
        vacancyTitle: vacancies.vacancyTitle,
        positionTitle: jobPositions.positionTitle,
        departmentName: departments.departmentName,
        locationName: locations.locationName,
        applicationDate: candidateApplications.applicationDate,
        sourceId: candidateApplications.sourceId,
        sourceName: candidateSources.sourceName,
        agencyId: candidateApplications.agencyId,
        agencyName: recruitmentAgencies.agencyName,
        recruiterUserId: candidateApplications.recruiterUserId,
        recruiterName: sql<string>`concat(${users.firstName}, ' ', ${users.lastName})`,
        currentStage: candidateApplications.currentStage,
        applicationStatus: candidateApplications.applicationStatus,
        rejectionReason: candidateApplications.rejectionReason,
        remarks: candidateApplications.remarks,
        createdAt: candidateApplications.createdAt,
        updatedAt: candidateApplications.updatedAt,
      })
      .from(candidateApplications)
      .innerJoin(candidates, eq(candidateApplications.candidateId, candidates.id))
      .innerJoin(vacancies, eq(candidateApplications.vacancyId, vacancies.id))
      .innerJoin(jobPositions, eq(vacancies.positionId, jobPositions.id))
      .innerJoin(departments, eq(vacancies.departmentId, departments.id))
      .innerJoin(locations, eq(vacancies.locationId, locations.id))
      .leftJoin(candidateSources, eq(candidateApplications.sourceId, candidateSources.id))
      .leftJoin(recruitmentAgencies, eq(candidateApplications.agencyId, recruitmentAgencies.id))
      .leftJoin(users, eq(candidateApplications.recruiterUserId, users.id));

    const conditions = [];
    if (vacancyId) conditions.push(eq(candidateApplications.vacancyId, vacancyId));
    if (stage) conditions.push(eq(candidateApplications.currentStage, stage));

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const list = await query.orderBy(desc(candidateApplications.createdAt));
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch applications' });
  }
});

recruitmentRouter.post('/applications', async (req: AuthRequest, res) => {
  try {
    const { candidateId, vacancyId, sourceId, agencyId, remarks } = req.body;
    if (!candidateId || !vacancyId) {
      return res.status(400).json({ error: 'Candidate and Vacancy are required' });
    }

    const [targetVac] = await db.select().from(vacancies).where(eq(vacancies.id, vacancyId));
    if (!targetVac) {
      return res.status(404).json({ error: 'Selected vacancy was not found' });
    }

    const [joinedRes] = await db
      .select({ count: sql<number>`count(*)` })
      .from(candidateApplications)
      .where(and(eq(candidateApplications.vacancyId, vacancyId), eq(candidateApplications.currentStage, 'JOINED')));
    const applyCheck = canApplyToVacancy({
      status: targetVac.status,
      approvedHeadcount: targetVac.approvedHeadcount,
      joinedCount: Number(joinedRes?.count || 0),
    });
    if (!applyCheck.allowed) {
      return res.status(400).json({ error: applyCheck.error });
    }

    // Check duplicate
    const [existing] = await db
      .select()
      .from(candidateApplications)
      .where(and(eq(candidateApplications.candidateId, candidateId), eq(candidateApplications.vacancyId, vacancyId)));
    if (existing) {
      return res.status(400).json({ error: 'Candidate already has an application for this vacancy' });
    }

    const aCount = await db.select({ count: sql<number>`count(*)` }).from(candidateApplications);
    const appNum = `APP-${new Date().getFullYear()}-${String(Number(aCount[0]?.count || 0) + 1).padStart(4, '0')}`;

    const [created] = await db
      .insert(candidateApplications)
      .values({
        applicationNumber: appNum,
        candidateId,
        vacancyId,
        sourceId: sourceId || null,
        agencyId: agencyId || null,
        recruiterUserId: req.dbUser?.id || null,
        currentStage: 'NEW',
        applicationStatus: 'NEW',
        remarks,
      })
      .returning();

    res.status(201).json(created);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create application' });
  }
});

recruitmentRouter.patch('/applications/:id/stage', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { stage, status, rejectionReason, remarks } = req.body;

    const [existing] = await db.select().from(candidateApplications).where(eq(candidateApplications.id, id));
    if (!existing) return res.status(404).json({ error: 'Application not found' });

    const [updated] = await db
      .update(candidateApplications)
      .set({
        currentStage: stage || existing.currentStage,
        applicationStatus: status || stage || existing.applicationStatus,
        rejectionReason: rejectionReason !== undefined ? rejectionReason : existing.rejectionReason,
        remarks: remarks !== undefined ? remarks : existing.remarks,
        updatedAt: new Date(),
      })
      .where(eq(candidateApplications.id, id))
      .returning();

    // If candidate status should be updated
    if (stage === 'REJECTED') {
      await db.update(candidates).set({ candidateStatus: 'REJECTED' }).where(eq(candidates.id, existing.candidateId));
    } else if (stage === 'SHORTLISTED') {
      await db.update(candidates).set({ candidateStatus: 'SHORTLISTED' }).where(eq(candidates.id, existing.candidateId));
    } else if (stage === 'OFFER') {
      await db.update(candidates).set({ candidateStatus: 'OFFERED' }).where(eq(candidates.id, existing.candidateId));
    } else if (stage === 'JOINED') {
      await db.update(candidates).set({ candidateStatus: 'HIRED', updatedAt: new Date() }).where(eq(candidates.id, existing.candidateId));
      await reconcileVacancyFulfillment(existing.vacancyId);
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Recruitment',
      tableName: 'candidate_applications',
      recordId: id,
      previousState: existing,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update application stage' });
  }
});

// ==========================================
// 9. SCREENING
// ==========================================
recruitmentRouter.get('/screenings', async (req, res) => {
  try {
    const applicationId = req.query.applicationId as string;
    let query = db
      .select({
        id: candidateScreenings.id,
        applicationId: candidateScreenings.applicationId,
        screenedByUserId: candidateScreenings.screenedByUserId,
        screenedByName: sql<string>`concat(${users.firstName}, ' ', ${users.lastName})`,
        screeningDate: candidateScreenings.screeningDate,
        qualificationMatch: candidateScreenings.qualificationMatch,
        experienceMatch: candidateScreenings.experienceMatch,
        skillsMatch: candidateScreenings.skillsMatch,
        salaryFit: candidateScreenings.salaryFit,
        noticePeriodAcceptable: candidateScreenings.noticePeriodAcceptable,
        screeningResult: candidateScreenings.screeningResult,
        recommendation: candidateScreenings.recommendation,
        comments: candidateScreenings.comments,
        createdAt: candidateScreenings.createdAt,
      })
      .from(candidateScreenings)
      .innerJoin(users, eq(candidateScreenings.screenedByUserId, users.id));

    if (applicationId) {
      query = query.where(eq(candidateScreenings.applicationId, applicationId)) as any;
    }

    const list = await query.orderBy(desc(candidateScreenings.createdAt));
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch screenings' });
  }
});

recruitmentRouter.post('/screenings', async (req: AuthRequest, res) => {
  try {
    const b = req.body;
    if (!b.applicationId || !b.screeningResult) {
      return res.status(400).json({ error: 'Application and screening result are required' });
    }

    const [created] = await db
      .insert(candidateScreenings)
      .values({
        applicationId: b.applicationId,
        screenedByUserId: req.dbUser?.id || b.screenedByUserId,
        screeningDate: b.screeningDate || new Date().toISOString().split('T')[0],
        qualificationMatch: b.qualificationMatch ?? true,
        experienceMatch: b.experienceMatch ?? true,
        skillsMatch: b.skillsMatch ?? true,
        salaryFit: b.salaryFit ?? true,
        noticePeriodAcceptable: b.noticePeriodAcceptable ?? true,
        screeningResult: b.screeningResult,
        recommendation: b.recommendation || 'SHORTLIST',
        comments: b.comments || null,
      })
      .returning();

    // Auto-advance stage based on recommendation
    if (b.screeningResult === 'PASS') {
      const nextStage = b.recommendation === 'PROCEED_TO_TEST' ? 'TEST' : 'INTERVIEW';
      await db
        .update(candidateApplications)
        .set({ currentStage: nextStage, applicationStatus: 'SCREENED', updatedAt: new Date() })
        .where(eq(candidateApplications.id, b.applicationId));
    } else if (b.screeningResult === 'FAIL') {
      await db
        .update(candidateApplications)
        .set({ currentStage: 'REJECTED', applicationStatus: 'REJECTED', rejectionReason: b.comments, updatedAt: new Date() })
        .where(eq(candidateApplications.id, b.applicationId));
    }

    res.status(201).json(created);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to record screening' });
  }
});

// ==========================================
// 10. INTERVIEWS & EVALUATIONS
// ==========================================
recruitmentRouter.get('/interviews', async (req, res) => {
  try {
    const applicationId = req.query.applicationId as string;
    const vacancyId = req.query.vacancyId as string;

    let query = db
      .select({
        id: candidateInterviews.id,
        applicationId: candidateInterviews.applicationId,
        candidateId: candidateInterviews.candidateId,
        candidateName: candidates.fullName,
        vacancyId: candidateInterviews.vacancyId,
        vacancyTitle: vacancies.vacancyTitle,
        roundNumber: candidateInterviews.roundNumber,
        interviewType: candidateInterviews.interviewType,
        interviewMode: candidateInterviews.interviewMode,
        scheduledDate: candidateInterviews.scheduledDate,
        scheduledTime: candidateInterviews.scheduledTime,
        locationVenue: candidateInterviews.locationVenue,
        meetingLink: candidateInterviews.meetingLink,
        interviewStatus: candidateInterviews.interviewStatus,
        overallResult: candidateInterviews.overallResult,
        remarks: candidateInterviews.remarks,
        createdAt: candidateInterviews.createdAt,
        updatedAt: candidateInterviews.updatedAt,
      })
      .from(candidateInterviews)
      .innerJoin(candidates, eq(candidateInterviews.candidateId, candidates.id))
      .innerJoin(vacancies, eq(candidateInterviews.vacancyId, vacancies.id));

    const conditions = [];
    if (applicationId) conditions.push(eq(candidateInterviews.applicationId, applicationId));
    if (vacancyId) conditions.push(eq(candidateInterviews.vacancyId, vacancyId));

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const list = await query.orderBy(desc(candidateInterviews.scheduledDate));

    // Attach panel members and evaluations
    const enriched = await Promise.all(
      list.map(async (item) => {
        const panels = await db
          .select({
            id: interviewPanelMembers.id,
            interviewId: interviewPanelMembers.interviewId,
            employeeId: interviewPanelMembers.employeeId,
            employeeName: employees.fullName,
            employeeDesignation: designations.designationName,
            externalInterviewerName: interviewPanelMembers.externalInterviewerName,
            roleInInterview: interviewPanelMembers.roleInInterview,
            sequence: interviewPanelMembers.sequence,
          })
          .from(interviewPanelMembers)
          .leftJoin(employees, eq(interviewPanelMembers.employeeId, employees.id))
          .leftJoin(designations, eq(employees.designationId, designations.id))
          .where(eq(interviewPanelMembers.interviewId, item.id));

        const evals = await db
          .select({
            id: interviewEvaluations.id,
            interviewId: interviewEvaluations.interviewId,
            evaluatorEmployeeId: interviewEvaluations.evaluatorEmployeeId,
            evaluatorEmployeeName: employees.fullName,
            evaluatorUserId: interviewEvaluations.evaluatorUserId,
            evaluatorUserName: sql<string>`concat(${users.firstName}, ' ', ${users.lastName})`,
            technicalRating: interviewEvaluations.technicalRating,
            jobKnowledgeRating: interviewEvaluations.jobKnowledgeRating,
            communicationRating: interviewEvaluations.communicationRating,
            problemSolvingRating: interviewEvaluations.problemSolvingRating,
            leadershipRating: interviewEvaluations.leadershipRating,
            culturalFitRating: interviewEvaluations.culturalFitRating,
            averageScore: interviewEvaluations.averageScore,
            recommendation: interviewEvaluations.recommendation,
            strengths: interviewEvaluations.strengths,
            weaknesses: interviewEvaluations.weaknesses,
            detailedComments: interviewEvaluations.detailedComments,
            evaluationDate: interviewEvaluations.evaluationDate,
            createdAt: interviewEvaluations.createdAt,
          })
          .from(interviewEvaluations)
          .leftJoin(employees, eq(interviewEvaluations.evaluatorEmployeeId, employees.id))
          .leftJoin(users, eq(interviewEvaluations.evaluatorUserId, users.id))
          .where(eq(interviewEvaluations.interviewId, item.id));

        return {
          ...item,
          panelMembers: panels,
          evaluations: evals,
        };
      })
    );

    res.json(enriched);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch interviews' });
  }
});

recruitmentRouter.post('/interviews', async (req: AuthRequest, res) => {
  try {
    const b = req.body;
    const applicationId = typeof b.applicationId === 'string' ? b.applicationId.trim() : '';
    let resolvedCandidateId = typeof b.candidateId === 'string' ? b.candidateId.trim() : '';
    let resolvedVacancyId = typeof b.vacancyId === 'string' ? b.vacancyId.trim() : '';
    const scheduledDate = typeof b.scheduledDate === 'string' ? b.scheduledDate.trim() : '';
    const scheduledTime = typeof b.scheduledTime === 'string' ? b.scheduledTime.trim().slice(0, 10) : '';

    if (applicationId && (!resolvedCandidateId || !resolvedVacancyId)) {
      const [app] = await db
        .select({
          candidateId: candidateApplications.candidateId,
          vacancyId: candidateApplications.vacancyId,
        })
        .from(candidateApplications)
        .where(eq(candidateApplications.id, applicationId));
      if (app) {
        resolvedCandidateId = resolvedCandidateId || app.candidateId;
        resolvedVacancyId = resolvedVacancyId || app.vacancyId;
      }
    }

    if (!applicationId) {
      return res.status(400).json({ error: 'Candidate Application is required' });
    }
    if (!resolvedCandidateId || !resolvedVacancyId) {
      return res.status(400).json({ error: 'Selected application could not be linked to a Candidate and Vacancy' });
    }
    if (!scheduledDate || !scheduledTime) {
      return res.status(400).json({ error: 'Scheduled Date and Time are required' });
    }

    const [created] = await db
      .insert(candidateInterviews)
      .values({
        applicationId,
        candidateId: resolvedCandidateId,
        vacancyId: resolvedVacancyId,
        roundNumber: Math.max(1, Number(b.roundNumber || 1)),
        interviewType: b.interviewType || 'HR Interview',
        interviewMode: b.interviewMode || 'In-Person',
        scheduledDate,
        scheduledTime,
        locationVenue: b.locationVenue || 'Head Office Conference Room',
        meetingLink: b.meetingLink || null,
        interviewStatus: 'SCHEDULED',
        remarks: b.remarks || null,
      })
      .returning();

    // Insert panel members if provided via either panelMemberIds or panelMembers
    const normalizedPanel: Array<{ employeeId: string; roleInInterview: string; sequence: number }> = [];
    if (Array.isArray(b.panelMembers) && b.panelMembers.length > 0) {
      b.panelMembers.forEach((m: any, idx: number) => {
        if (m?.employeeId) {
          normalizedPanel.push({
            employeeId: m.employeeId,
            roleInInterview: m.roleInInterview || (idx === 0 ? 'Lead Interviewer' : 'Panelist'),
            sequence: Number(m.sequence || idx + 1),
          });
        }
      });
    } else if (Array.isArray(b.panelMemberIds) && b.panelMemberIds.length > 0) {
      b.panelMemberIds.forEach((empId: string, idx: number) => {
        if (empId) {
          normalizedPanel.push({
            employeeId: empId,
            roleInInterview: idx === 0 ? 'Lead Interviewer' : 'Panelist',
            sequence: idx + 1,
          });
        }
      });
    }

    for (const member of normalizedPanel) {
      await db.insert(interviewPanelMembers).values({
        interviewId: created.id,
        employeeId: member.employeeId,
        roleInInterview: member.roleInInterview,
        sequence: member.sequence,
      });
    }

    // Set application stage to INTERVIEW
    await db
      .update(candidateApplications)
      .set({
        currentStage: 'INTERVIEW',
        applicationStatus: 'INTERVIEW_SCHEDULED',
        updatedAt: new Date(),
      })
      .where(eq(candidateApplications.id, applicationId));

    res.status(201).json(created);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to schedule interview' });
  }
});

recruitmentRouter.post('/interviews/:id/evaluations', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const b = req.body;

    const [interview] = await db.select().from(candidateInterviews).where(eq(candidateInterviews.id, id));
    if (!interview) return res.status(404).json({ error: 'Interview not found' });

    const ratings = [
      Number(b.technicalRating || 3),
      Number(b.jobKnowledgeRating || 3),
      Number(b.communicationRating || 3),
      Number(b.problemSolvingRating || 3),
      Number(b.leadershipRating || 3),
      Number(b.culturalFitRating || 3),
    ];
    const avg = (ratings.reduce((a, c) => a + c, 0) / ratings.length).toFixed(2);

    const [created] = await db
      .insert(interviewEvaluations)
      .values({
        interviewId: id,
        evaluatorEmployeeId: b.evaluatorEmployeeId || null,
        evaluatorUserId: req.dbUser?.id || null,
        technicalRating: ratings[0],
        jobKnowledgeRating: ratings[1],
        communicationRating: ratings[2],
        problemSolvingRating: ratings[3],
        leadershipRating: ratings[4],
        culturalFitRating: ratings[5],
        averageScore: avg,
        recommendation: b.recommendation || 'SELECT',
        strengths: b.strengths,
        weaknesses: b.weaknesses,
        detailedComments: b.detailedComments,
        evaluationDate: b.evaluationDate || new Date().toISOString().split('T')[0],
      })
      .returning();

    // Mark interview completed & record overall result
    await db
      .update(candidateInterviews)
      .set({
        interviewStatus: 'COMPLETED',
        overallResult: b.recommendation === 'SELECT' ? 'RECOMMENDED' : b.recommendation,
        updatedAt: new Date(),
      })
      .where(eq(candidateInterviews.id, id));

    // Update application stage if recommended for selection
    if (b.recommendation === 'SELECT') {
      await db
        .update(candidateApplications)
        .set({
          currentStage: 'SELECTION',
          applicationStatus: 'RECOMMENDED',
          updatedAt: new Date(),
        })
        .where(eq(candidateApplications.id, interview.applicationId));
    }

    res.status(201).json(created);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to submit interview evaluation' });
  }
});

// ==========================================
// 11. TESTS & ASSESSMENTS
// ==========================================
recruitmentRouter.get('/assessments', async (req, res) => {
  try {
    const applicationId = req.query.applicationId as string;
    const sourceType = req.query.sourceType as string;
    const conds: any[] = [];
    if (applicationId) conds.push(eq(candidateAssessments.applicationId, applicationId));
    if (sourceType && sourceType !== 'ALL') conds.push(eq(candidateAssessments.sourceType, sourceType));

    let query = db
      .select({
        id: candidateAssessments.id,
        applicationId: candidateAssessments.applicationId,
        candidateId: candidateAssessments.candidateId,
        candidateName: candidates.fullName,
        assessmentName: candidateAssessments.assessmentName,
        assessmentType: candidateAssessments.assessmentType,
        conductedDate: candidateAssessments.conductedDate,
        maxMarks: candidateAssessments.maxMarks,
        obtainedMarks: candidateAssessments.obtainedMarks,
        passingPercentage: candidateAssessments.passingPercentage,
        percentage: candidateAssessments.percentage,
        result: candidateAssessments.result,
        evaluatorUserId: candidateAssessments.evaluatorUserId,
        evaluatorName: sql<string>`concat(${users.firstName}, ' ', ${users.lastName})`,
        documentUrl: candidateAssessments.documentUrl,
        remarks: candidateAssessments.remarks,
        sourceType: candidateAssessments.sourceType,
        attemptId: candidateAssessments.attemptId,
        createdAt: candidateAssessments.createdAt,
      })
      .from(candidateAssessments)
      .innerJoin(candidates, eq(candidateAssessments.candidateId, candidates.id))
      .leftJoin(users, eq(candidateAssessments.evaluatorUserId, users.id));

    if (conds.length > 0) {
      query = query.where(and(...conds)) as any;
    }

    const list = await query.orderBy(desc(candidateAssessments.conductedDate));
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch assessments' });
  }
});

recruitmentRouter.post('/assessments', async (req: AuthRequest, res) => {
  try {
    const b = req.body;
    let resolvedCandidateId = b.candidateId as string | undefined;
    if (!resolvedCandidateId && b.applicationId) {
      const [app] = await db
        .select({ candidateId: candidateApplications.candidateId })
        .from(candidateApplications)
        .where(eq(candidateApplications.id, b.applicationId))
        .limit(1);
      resolvedCandidateId = app?.candidateId;
    }

    if (!b.applicationId || !resolvedCandidateId || !b.assessmentName || b.obtainedMarks === undefined) {
      return res.status(400).json({ error: 'Application, Candidate, Assessment Name and Marks are required' });
    }

    const max = Number(b.maxMarks || 100);
    const obt = Number(b.obtainedMarks);
    const pct = max > 0 ? ((obt / max) * 100).toFixed(2) : '0.00';
    const passingPct = Number(b.passingPercentage || 60);
    const result = Number(pct) >= passingPct ? 'PASS' : 'FAIL';

    const [created] = await db
      .insert(candidateAssessments)
      .values({
        applicationId: b.applicationId,
        candidateId: resolvedCandidateId,
        assessmentName: b.assessmentName.trim(),
        assessmentType: b.assessmentType || 'Technical Test',
        conductedDate: b.conductedDate || new Date().toISOString().split('T')[0],
        maxMarks: String(max),
        obtainedMarks: String(obt),
        passingPercentage: String(passingPct),
        percentage: pct,
        result,
        evaluatorUserId: req.dbUser?.id || null,
        documentUrl: b.documentUrl || null,
        remarks: b.remarks || null,
        sourceType: b.sourceType || 'INTERVIEWER_ASSESSMENT',
        attemptId: b.attemptId || null,
      })
      .returning();

    // Preserve existing manual score stage workflow
    if (result === 'PASS') {
      await db
        .update(candidateApplications)
        .set({ currentStage: 'INTERVIEW', applicationStatus: 'TEST_SCHEDULED', updatedAt: new Date() })
        .where(eq(candidateApplications.id, b.applicationId));
    }

    res.status(201).json(created);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to record assessment' });
  }
});

// ==========================================
// 12. CANDIDATE COMPARISON SCREEN DATA
// ==========================================
recruitmentRouter.get('/comparison', async (req, res) => {
  try {
    const vacancyId = req.query.vacancyId as string;
    if (!vacancyId) return res.status(400).json({ error: 'vacancyId is required for comparison' });

    const [cfgRow] = await db
      .select()
      .from(recruitmentComparisonConfigs)
      .where(eq(recruitmentComparisonConfigs.vacancyId, vacancyId));

    const comparisonConfig = cfgRow
      ? {
          vacancyId,
          technicalWeight: Number(cfgRow.technicalWeight),
          aptitudeWeight: Number(cfgRow.aptitudeWeight),
          codingPracticalWeight: Number(cfgRow.codingPracticalWeight),
          caseStudyWeight: Number(cfgRow.caseStudyWeight),
          interviewWeight: Number(cfgRow.interviewWeight),
          otherAssessmentWeight: Number(cfgRow.otherAssessmentWeight),
        }
      : {
          vacancyId,
          technicalWeight: 30,
          aptitudeWeight: 15,
          codingPracticalWeight: 15,
          caseStudyWeight: 15,
          interviewWeight: 25,
          otherAssessmentWeight: 0,
        };

    // Shortlisted / in-process applications for this vacancy
    const apps = await db
      .select({
        applicationId: candidateApplications.id,
        applicationNumber: candidateApplications.applicationNumber,
        currentStage: candidateApplications.currentStage,
        applicationStatus: candidateApplications.applicationStatus,
        candidateId: candidates.id,
        candidateNumber: candidates.candidateNumber,
        fullName: candidates.fullName,
        email: candidates.email,
        mobile: candidates.mobile,
        currentEmployer: candidates.currentEmployer,
        currentDesignation: candidates.currentDesignation,
        currentSalary: candidates.currentSalary,
        expectedSalary: candidates.expectedSalary,
        noticePeriodDays: candidates.noticePeriodDays,
        totalExperienceYears: candidates.totalExperienceYears,
        relevantExperienceYears: candidates.relevantExperienceYears,
        highestQualification: candidates.highestQualification,
        primarySkills: candidates.primarySkills,
        sourceName: candidateSources.sourceName,
      })
      .from(candidateApplications)
      .innerJoin(candidates, eq(candidateApplications.candidateId, candidates.id))
      .leftJoin(candidateSources, eq(candidateApplications.sourceId, candidateSources.id))
      .where(eq(candidateApplications.vacancyId, vacancyId));

    // Fetch tests (consolidated without double counting) and evaluations for each candidate
    const compared = await Promise.all(
      apps.map(async (app) => {
        const tests = await db
          .select({
            id: candidateAssessments.id,
            assessmentName: candidateAssessments.assessmentName,
            assessmentType: candidateAssessments.assessmentType,
            percentage: candidateAssessments.percentage,
            result: candidateAssessments.result,
            sourceType: candidateAssessments.sourceType,
          })
          .from(candidateAssessments)
          .where(eq(candidateAssessments.applicationId, app.applicationId));

        const pendingAttempts = await db
          .select({
            id: candidateTestAttempts.id,
            percentage: candidateTestAttempts.percentage,
            categoryName: recruitmentQuestionnaires.categoryName,
          })
          .from(candidateTestAttempts)
          .innerJoin(recruitmentQuestionnaires, eq(candidateTestAttempts.questionnaireId, recruitmentQuestionnaires.id))
          .where(
            and(
              eq(candidateTestAttempts.applicationId, app.applicationId),
              eq(candidateTestAttempts.resultStatus, 'PENDING_EVALUATION')
            )
          );

        const evals = await db
          .select({
            averageScore: interviewEvaluations.averageScore,
            recommendation: interviewEvaluations.recommendation,
          })
          .from(interviewEvaluations)
          .innerJoin(candidateInterviews, eq(interviewEvaluations.interviewId, candidateInterviews.id))
          .where(eq(candidateInterviews.applicationId, app.applicationId));

        const avgEvalNum =
          evals.length > 0
            ? round2(evals.reduce((sum, e) => sum + Number(e.averageScore || 0), 0) / evals.length)
            : null;
        const avgEvalStr = avgEvalNum !== null ? avgEvalNum.toFixed(2) : '—';
        const lastRec = evals[evals.length - 1]?.recommendation || 'PENDING';

        const weighted = computeWeightedCandidateComparison({
          assessments: [
            ...tests.map((t) => ({
              assessmentType: t.assessmentType,
              percentage: t.percentage,
              result: t.result,
            })),
            ...pendingAttempts.map((p) => ({
              assessmentType: p.categoryName,
              percentage: p.percentage,
              result: 'PENDING_EVALUATION',
            })),
          ],
          interviewAvgOutOf5: avgEvalNum,
          config: comparisonConfig,
        });

        const avgTestOverall =
          tests.length > 0
            ? round2(tests.reduce((sum, t) => sum + Number(t.percentage || 0), 0) / tests.length)
            : null;

        return {
          ...app,
          id: app.applicationId,
          candidateName: app.fullName,
          assessments: tests,
          pendingEvaluationsCount: pendingAttempts.length,
          testScore: weighted.technicalScore ?? avgTestOverall,
          categoryScores: {
            technical: weighted.technicalScore,
            aptitude: weighted.aptitudeScore,
            codingPractical: weighted.codingPracticalScore,
            caseStudy: weighted.caseStudyScore,
            other: weighted.otherAssessmentScore,
          },
          interviewScore: avgEvalNum !== null ? avgEvalNum.toFixed(2) : null,
          interviewPercentage: weighted.interviewPercentage,
          evaluationScore: avgEvalStr,
          weightedOverallScore: weighted.weightedOverallScore,
          overallStatus: weighted.overallStatus,
          panelRecommendation: lastRec,
          latestRecommendation: lastRec,
        };
      })
    );

    res.json({
      vacancyId,
      comparisonConfig,
      candidates: compared,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to load comparison data' });
  }
});

// ==========================================
// 13. SELECTION & APPROVAL
// ==========================================
recruitmentRouter.get('/selections', async (req, res) => {
  try {
    const list = await db
      .select({
        id: candidateSelections.id,
        applicationId: candidateSelections.applicationId,
        candidateId: candidateSelections.candidateId,
        candidateName: candidates.fullName,
        vacancyId: candidateSelections.vacancyId,
        vacancyTitle: vacancies.vacancyTitle,
        recommendedDesignationId: candidateSelections.recommendedDesignationId,
        recommendedDesignationName: designations.designationName,
        recommendedGradeId: candidateSelections.recommendedGradeId,
        recommendedGradeName: grades.gradeName,
        proposedSalary: candidateSelections.proposedSalary,
        employmentTypeId: candidateSelections.employmentTypeId,
        employmentTypeName: employmentTypes.typeName,
        employeeCategoryId: candidateSelections.employeeCategoryId,
        employeeCategoryName: employeeCategories.categoryName,
        proposedJoiningDate: candidateSelections.proposedJoiningDate,
        reportingManagerEmployeeId: candidateSelections.reportingManagerEmployeeId,
        reportingManagerName: employees.fullName,
        costCentreId: candidateSelections.costCentreId,
        costCentreName: costCentres.costCentreName,
        selectionStatus: candidateSelections.selectionStatus,
        selectionRemarks: candidateSelections.selectionRemarks,
        approvedByUserId: candidateSelections.approvedByUserId,
        approvedByName: sql<string>`concat(${users.firstName}, ' ', ${users.lastName})`,
        approvalDate: candidateSelections.approvalDate,
        createdAt: candidateSelections.createdAt,
      })
      .from(candidateSelections)
      .innerJoin(candidates, eq(candidateSelections.candidateId, candidates.id))
      .innerJoin(vacancies, eq(candidateSelections.vacancyId, vacancies.id))
      .innerJoin(designations, eq(candidateSelections.recommendedDesignationId, designations.id))
      .innerJoin(grades, eq(candidateSelections.recommendedGradeId, grades.id))
      .leftJoin(employmentTypes, eq(candidateSelections.employmentTypeId, employmentTypes.id))
      .leftJoin(employeeCategories, eq(candidateSelections.employeeCategoryId, employeeCategories.id))
      .leftJoin(employees, eq(candidateSelections.reportingManagerEmployeeId, employees.id))
      .leftJoin(costCentres, eq(candidateSelections.costCentreId, costCentres.id))
      .leftJoin(users, eq(candidateSelections.approvedByUserId, users.id))
      .orderBy(desc(candidateSelections.createdAt));

    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch selections' });
  }
});

recruitmentRouter.post('/selections', async (req: AuthRequest, res) => {
  try {
    const b = req.body;
    let resolvedCandidateId = b.candidateId as string | undefined;
    let resolvedVacancyId = b.vacancyId as string | undefined;

    if (b.applicationId && (!resolvedCandidateId || !resolvedVacancyId)) {
      const [app] = await db
        .select({
          candidateId: candidateApplications.candidateId,
          vacancyId: candidateApplications.vacancyId,
        })
        .from(candidateApplications)
        .where(eq(candidateApplications.id, b.applicationId));
      if (app) {
        resolvedCandidateId = resolvedCandidateId || app.candidateId;
        resolvedVacancyId = resolvedVacancyId || app.vacancyId;
      }
    }

    if (!b.applicationId || !resolvedCandidateId || !resolvedVacancyId || !b.recommendedDesignationId || !b.proposedSalary) {
      return res.status(400).json({ error: 'Application, Candidate, Vacancy, Designation and Salary are required' });
    }

    const [created] = await db
      .insert(candidateSelections)
      .values({
        applicationId: b.applicationId,
        candidateId: resolvedCandidateId,
        vacancyId: resolvedVacancyId,
        recommendedDesignationId: b.recommendedDesignationId,
        recommendedGradeId: b.recommendedGradeId || b.gradeId,
        proposedSalary: String(b.proposedSalary),
        employmentTypeId: b.employmentTypeId || null,
        employeeCategoryId: b.employeeCategoryId || null,
        proposedJoiningDate: b.proposedJoiningDate || new Date().toISOString().split('T')[0],
        reportingManagerEmployeeId: b.reportingManagerEmployeeId || null,
        costCentreId: b.costCentreId || null,
        selectionStatus: b.selectionStatus || 'PENDING_APPROVAL',
        selectionRemarks: b.selectionRemarks || null,
      })
      .returning();

    // Advance application stage
    await db
      .update(candidateApplications)
      .set({
        currentStage: 'SELECTION',
        applicationStatus: 'RECOMMENDED',
        updatedAt: new Date(),
      })
      .where(eq(candidateApplications.id, b.applicationId));

    res.status(201).json(created);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to record selection' });
  }
});

recruitmentRouter.post('/selections/:id/approve', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { action } = req.body; // APPROVED or REJECTED

    const [sel] = await db.select().from(candidateSelections).where(eq(candidateSelections.id, id));
    if (!sel) return res.status(404).json({ error: 'Selection record not found' });

    const newStatus = action === 'APPROVED' ? 'APPROVED' : 'REJECTED';

    const [updated] = await db
      .update(candidateSelections)
      .set({
        selectionStatus: newStatus,
        approvedByUserId: req.dbUser?.id || null,
        approvalDate: new Date(),
      })
      .where(eq(candidateSelections.id, id))
      .returning();

    if (newStatus === 'APPROVED') {
      // Advance application stage to OFFER
      await db
        .update(candidateApplications)
        .set({
          currentStage: 'OFFER',
          applicationStatus: 'OFFER_PENDING',
          updatedAt: new Date(),
        })
        .where(eq(candidateApplications.id, sel.applicationId));
    }

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to approve selection' });
  }
});

// ==========================================
// 14. OFFER LETTERS
// ==========================================
recruitmentRouter.get('/offers', async (req, res) => {
  try {
    const list = await db
      .select({
        id: candidateOffers.id,
        offerNumber: candidateOffers.offerNumber,
        applicationId: candidateOffers.applicationId,
        candidateId: candidateOffers.candidateId,
        candidateName: candidates.fullName,
        positionId: candidateOffers.positionId,
        positionTitle: jobPositions.positionTitle,
        designationId: candidateOffers.designationId,
        designationName: designations.designationName,
        gradeId: candidateOffers.gradeId,
        gradeName: grades.gradeName,
        templateId: candidateOffers.templateId,
        baseSalary: candidateOffers.baseSalary,
        allowancesBreakdown: candidateOffers.allowancesBreakdown,
        grossSalary: candidateOffers.grossSalary,
        benefitsSummary: candidateOffers.benefitsSummary,
        offerDate: candidateOffers.offerDate,
        joiningDate: candidateOffers.joiningDate,
        expiryDate: candidateOffers.expiryDate,
        offerStatus: candidateOffers.offerStatus,
        generatedOfferLetterText: candidateOffers.generatedOfferLetterText,
        candidateSignedDocumentUrl: candidateOffers.candidateSignedDocumentUrl,
        acceptanceRejectionDate: candidateOffers.acceptanceRejectionDate,
        acceptanceNotes: candidateOffers.acceptanceNotes,
        createdAt: candidateOffers.createdAt,
        updatedAt: candidateOffers.updatedAt,
      })
      .from(candidateOffers)
      .innerJoin(candidates, eq(candidateOffers.candidateId, candidates.id))
      .innerJoin(jobPositions, eq(candidateOffers.positionId, jobPositions.id))
      .innerJoin(designations, eq(candidateOffers.designationId, designations.id))
      .innerJoin(grades, eq(candidateOffers.gradeId, grades.id))
      .orderBy(desc(candidateOffers.createdAt));

    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch offers' });
  }
});

recruitmentRouter.post('/offers', async (req: AuthRequest, res) => {
  try {
    const b = req.body;
    const applicationId = typeof b.applicationId === 'string' ? b.applicationId.trim() : '';
    let resolvedCandidateId = typeof b.candidateId === 'string' ? b.candidateId.trim() : '';
    let resolvedPositionId = typeof b.positionId === 'string' ? b.positionId.trim() : '';
    const designationId = typeof b.designationId === 'string' ? b.designationId.trim() : '';
    const gradeId = typeof b.gradeId === 'string' ? b.gradeId.trim() : '';
    const joiningDate = parseDateToDb(b.joiningDate);
    const expiryDate = parseDateToDb(b.expiryDate);
    const offerDate = parseDateToDb(b.offerDate) || new Date().toISOString().split('T')[0];

    if (applicationId && (!resolvedCandidateId || !resolvedPositionId)) {
      const [app] = await db
        .select({
          candidateId: candidateApplications.candidateId,
          vacancyId: candidateApplications.vacancyId,
        })
        .from(candidateApplications)
        .where(eq(candidateApplications.id, applicationId));
      if (app) {
        resolvedCandidateId = resolvedCandidateId || app.candidateId;
        if (!resolvedPositionId && app.vacancyId) {
          const [vac] = await db
            .select({ positionId: vacancies.positionId })
            .from(vacancies)
            .where(eq(vacancies.id, app.vacancyId));
          if (vac) resolvedPositionId = vac.positionId;
        }
      }
    }

    if (!applicationId) {
      return res.status(400).json({ error: 'Target Candidate Application is required' });
    }
    if (!resolvedCandidateId || !resolvedPositionId) {
      return res.status(400).json({ error: 'Candidate and Position could not be resolved for this application' });
    }
    if (!designationId || !gradeId) {
      return res.status(400).json({ error: 'Designation and Grade are required' });
    }
    if (!(Number(b.grossSalary) > 0)) {
      return res.status(400).json({ error: 'Gross Salary must be greater than zero' });
    }
    if (!joiningDate || !expiryDate) {
      return res.status(400).json({ error: 'Expected Joining Date and Offer Expiry Date are required' });
    }

    const currentYear = new Date().getFullYear();
    const existingOfferRows = await db
      .select({ offerNumber: candidateOffers.offerNumber })
      .from(candidateOffers)
      .where(ilike(candidateOffers.offerNumber, `OFF-${currentYear}-%`));
    const offNum = nextOfferSequenceNumber(
      existingOfferRows.map((r) => r.offerNumber),
      currentYear
    );

    // Look up candidate, designation, and company for letter text generation
    const [cand] = await db.select().from(candidates).where(eq(candidates.id, resolvedCandidateId));
    const [desig] = await db.select().from(designations).where(eq(designations.id, designationId));
    const [comp] = await db.select().from(companies).limit(1);

    if (!cand) {
      return res.status(400).json({ error: 'Selected candidate record was not found' });
    }
    if (!desig) {
      return res.status(400).json({ error: 'Selected designation record was not found' });
    }

    const grossNumeric = Number(b.grossSalary);
    const baseNumeric = b.baseSalary !== undefined && b.baseSalary !== null && b.baseSalary !== ''
      ? Number(b.baseSalary)
      : grossNumeric;

    const letterText = `OFFER OF EMPLOYMENT\n\nDate: ${formatDate(offerDate)}\nTo: ${cand.fullName}\n\nDear ${cand.fullName},\n\nWe are pleased to offer you employment with ${comp?.companyName || 'our company'} as ${desig.designationName}.\n\nGross Compensation: PKR ${grossNumeric.toLocaleString()}/-\nProposed Joining Date: ${formatDate(joiningDate)}\nOffer Valid Until: ${formatDate(expiryDate)}\n\nPlease sign and return this offer letter before the expiry date.\n\nSincerely,\nHuman Resources Department`;

    const now = new Date();
    const valuesToInsert = {
      id: randomUUID(),
      offerNumber: offNum,
      applicationId,
      candidateId: resolvedCandidateId,
      positionId: resolvedPositionId,
      designationId,
      gradeId,
      templateId: b.templateId || null,
      baseSalary: baseNumeric.toFixed(2),
      grossSalary: grossNumeric.toFixed(2),
      allowancesBreakdown: b.allowancesBreakdown && typeof b.allowancesBreakdown === 'object' ? b.allowancesBreakdown : {},
      benefitsSummary: b.benefitsSummary || 'Company health insurance, annual leave entitlements, EOBI registration.',
      offerDate,
      joiningDate,
      expiryDate,
      offerStatus: 'ISSUED',
      generatedOfferLetterText: letterText,
      createdAt: now,
      updatedAt: now,
    };

    let created;
    try {
      [created] = await db.insert(candidateOffers).values(valuesToInsert).returning();
    } catch (insertErr: any) {
      const pgCode = insertErr?.cause?.code || insertErr?.code;
      const pgConstraint = String(insertErr?.cause?.constraint || '');
      if (pgCode === '23505' && pgConstraint.includes('offer_number')) {
        const retryOfferNum = `OFF-${currentYear}-${Date.now().toString().slice(-6)}`;
        [created] = await db
          .insert(candidateOffers)
          .values({ ...valuesToInsert, offerNumber: retryOfferNum })
          .returning();
      } else {
        throw insertErr;
      }
    }

    // Advance application stage
    await db
      .update(candidateApplications)
      .set({
        currentStage: 'OFFER',
        applicationStatus: 'OFFER_ISSUED',
        updatedAt: new Date(),
      })
      .where(eq(candidateApplications.id, applicationId));

    res.status(201).json(created);
  } catch (error: any) {
    const pgErr = error?.cause || error;
    const pgCode = pgErr?.code;
    const detail = pgErr?.detail || pgErr?.message || error?.message || 'Failed to issue offer letter';
    console.error('[POST /api/recruitment/offers] Error:', detail);

    if (pgCode === '23503') {
      return res.status(400).json({ error: `Invalid reference selected (Position, Designation, Grade, or Application): ${pgErr?.detail || detail}` });
    }
    if (pgCode === '23505') {
      return res.status(409).json({ error: `Duplicate offer number conflict: ${pgErr?.detail || detail}` });
    }
    if (pgCode === '23502') {
      return res.status(400).json({ error: `Missing required database value (${pgErr?.column || 'column'}): ${detail}` });
    }
    if (pgCode === '22P02') {
      return res.status(400).json({ error: `Invalid ID, date, or numeric format: ${detail}` });
    }
    res.status(500).json({ error: detail });
  }
});

recruitmentRouter.post('/offers/:id/decision', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { decision, notes } = req.body; // ACCEPTED or REJECTED

    const [off] = await db.select().from(candidateOffers).where(eq(candidateOffers.id, id));
    if (!off) return res.status(404).json({ error: 'Offer not found' });

    const newStatus = decision === 'ACCEPTED' ? 'ACCEPTED' : 'REJECTED';

    const [updated] = await db
      .update(candidateOffers)
      .set({
        offerStatus: newStatus,
        acceptanceRejectionDate: new Date().toISOString().split('T')[0],
        acceptanceNotes: notes || null,
        updatedAt: new Date(),
      })
      .where(eq(candidateOffers.id, id))
      .returning();

    if (newStatus === 'ACCEPTED') {
      // Advance to PRE_EMPLOYMENT and auto-populate standard pre-employment checklist
      await db
        .update(candidateApplications)
        .set({
          currentStage: 'PRE_EMPLOYMENT',
          applicationStatus: 'CHECKLIST_PENDING',
          updatedAt: new Date(),
        })
        .where(eq(candidateApplications.id, off.applicationId));

      // Auto-create standard checklist items
      const standardItems = [
        { checkType: 'CNIC', itemName: 'Valid CNIC copy (front & back)', isMandatory: true },
        { checkType: 'Degree', itemName: 'Attested Academic Degrees / Transcripts', isMandatory: true },
        { checkType: 'Experience', itemName: 'Relieving / Experience Letter from Previous Employer', isMandatory: true },
        { checkType: 'Medical', itemName: 'Medical Fitness Certificate from Approved Panel Clinic', isMandatory: true },
        { checkType: 'Background', itemName: 'Professional Reference Verification', isMandatory: false },
        { checkType: 'Police', itemName: 'Police Clearance / Character Certificate', isMandatory: false },
      ];

      for (const item of standardItems) {
        await db.insert(preEmploymentChecklists).values({
          applicationId: off.applicationId,
          candidateId: off.candidateId,
          checkType: item.checkType,
          itemName: item.itemName,
          isMandatory: item.isMandatory,
          verificationStatus: 'PENDING',
        });
      }
    } else {
      await db
        .update(candidateApplications)
        .set({
          currentStage: 'REJECTED',
          applicationStatus: 'OFFER_REJECTED',
          rejectionReason: notes || 'Offer declined by candidate',
          updatedAt: new Date(),
        })
        .where(eq(candidateApplications.id, off.applicationId));
    }

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to record offer decision' });
  }
});

// ==========================================
// 15. PRE-EMPLOYMENT & MEDICAL CHECKLISTS
// ==========================================
recruitmentRouter.get('/checklists', async (req, res) => {
  try {
    const applicationId = req.query.applicationId as string;
    const candidateId = req.query.candidateId as string;

    let query = db
      .select({
        id: preEmploymentChecklists.id,
        applicationId: preEmploymentChecklists.applicationId,
        candidateId: preEmploymentChecklists.candidateId,
        candidateName: candidates.fullName,
        checkType: preEmploymentChecklists.checkType,
        itemName: preEmploymentChecklists.itemName,
        isMandatory: preEmploymentChecklists.isMandatory,
        isSubmitted: preEmploymentChecklists.isSubmitted,
        documentReferenceUrl: preEmploymentChecklists.documentReferenceUrl,
        verificationStatus: preEmploymentChecklists.verificationStatus,
        verifiedByUserId: preEmploymentChecklists.verifiedByUserId,
        verifiedByName: sql<string>`concat(${users.firstName}, ' ', ${users.lastName})`,
        verifiedDate: preEmploymentChecklists.verifiedDate,
        overrideReason: preEmploymentChecklists.overrideReason,
        overrideByUserId: preEmploymentChecklists.overrideByUserId,
        remarks: preEmploymentChecklists.remarks,
        createdAt: preEmploymentChecklists.createdAt,
      })
      .from(preEmploymentChecklists)
      .innerJoin(candidates, eq(preEmploymentChecklists.candidateId, candidates.id))
      .leftJoin(users, eq(preEmploymentChecklists.verifiedByUserId, users.id));

    const conditions = [];
    if (applicationId) conditions.push(eq(preEmploymentChecklists.applicationId, applicationId));
    if (candidateId) conditions.push(eq(preEmploymentChecklists.candidateId, candidateId));

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const list = await query.orderBy(preEmploymentChecklists.createdAt);
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch checklists' });
  }
});

recruitmentRouter.patch('/checklists/:id/verify', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { verificationStatus, overrideReason, remarks } = req.body;

    const [item] = await db.select().from(preEmploymentChecklists).where(eq(preEmploymentChecklists.id, id));
    if (!item) return res.status(404).json({ error: 'Checklist item not found' });

    const [updated] = await db
      .update(preEmploymentChecklists)
      .set({
        verificationStatus: verificationStatus || 'VERIFIED',
        isSubmitted: true,
        verifiedByUserId: req.dbUser?.id || null,
        verifiedDate: new Date().toISOString().split('T')[0],
        overrideReason: overrideReason || null,
        overrideByUserId: overrideReason ? req.dbUser?.id : null,
        remarks: remarks || null,
      })
      .where(eq(preEmploymentChecklists.id, id))
      .returning();

    // Check if ALL mandatory checklist items for this application are verified/overridden
    const allItems = await db
      .select()
      .from(preEmploymentChecklists)
      .where(eq(preEmploymentChecklists.applicationId, item.applicationId));

    const mandatoryIncomplete = allItems.some(
      (it) => it.isMandatory && it.verificationStatus !== 'VERIFIED' && it.verificationStatus !== 'OVERRIDDEN'
    );

    if (!mandatoryIncomplete) {
      // Auto advance to JOINING!
      await db
        .update(candidateApplications)
        .set({
          currentStage: 'JOINING',
          applicationStatus: 'READY_TO_JOIN',
          updatedAt: new Date(),
        })
        .where(eq(candidateApplications.id, item.applicationId));
    }

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update checklist' });
  }
});

// ==========================================
// 16. CANDIDATE-TO-EMPLOYEE CONVERSION
// ==========================================
recruitmentRouter.post('/candidates/:id/convert-to-employee', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;

    const [cand] = await db.select().from(candidates).where(eq(candidates.id, id));
    if (!cand) return res.status(404).json({ error: 'Candidate not found' });

    if (cand.convertedEmployeeId) {
      return res.status(400).json({ error: 'Candidate has already been converted to an employee' });
    }

    // Find latest application & vacancy
    const [app] = await db
      .select()
      .from(candidateApplications)
      .where(eq(candidateApplications.candidateId, id))
      .orderBy(desc(candidateApplications.createdAt));

    if (!app) {
      return res.status(400).json({ error: 'Candidate must have an application to be converted' });
    }

    const [vac] = await db.select().from(vacancies).where(eq(vacancies.id, app.vacancyId));
    if (!vac) {
      return res.status(400).json({ error: 'Associated vacancy not found' });
    }

    const [joinedBefore] = await db
      .select({ count: sql<number>`count(*)` })
      .from(candidateApplications)
      .where(and(eq(candidateApplications.vacancyId, vac.id), eq(candidateApplications.currentStage, 'JOINED')));

    const conversionCheck = canConvertToVacancy({
      status: vac.status,
      approvedHeadcount: vac.approvedHeadcount,
      joinedCount: Number(joinedBefore?.count || 0),
    });
    if (!conversionCheck.allowed) {
      return res.status(400).json({ error: conversionCheck.error });
    }

    // Check selection or offer details
    const [offer] = await db
      .select()
      .from(candidateOffers)
      .where(eq(candidateOffers.applicationId, app.id))
      .orderBy(desc(candidateOffers.createdAt));

    const [sel] = await db
      .select()
      .from(candidateSelections)
      .where(eq(candidateSelections.applicationId, app.id))
      .orderBy(desc(candidateSelections.createdAt));

    // Generate new controlled Employee ID
    const [empCount] = await db.select({ count: sql<number>`count(*)` }).from(employees);
    const nextSeq = Number(empCount?.count || 0) + 1;
    const newEmployeeId = `EMP-${String(nextSeq).padStart(4, '0')}`;

    const joiningDate = offer?.joiningDate || sel?.proposedJoiningDate || new Date().toISOString().split('T')[0];

    // Create Employee record
    const [newEmp] = await db
      .insert(employees)
      .values({
        employeeId: newEmployeeId,
        firstName: cand.firstName,
        middleName: cand.middleName,
        lastName: cand.lastName,
        fullName: cand.fullName,
        fatherName: cand.fatherName || 'Not Recorded',
        gender: cand.gender || 'Male',
        dateOfBirth: cand.dateOfBirth || '1995-01-01',
        maritalStatus: 'Single',
        nationality: cand.country || 'Pakistani',
        personalEmail: cand.email,
        officialEmail: cand.email,
        mobileNumber: cand.mobile,
        joiningDate,
        employmentStatus: 'PROBATION',
        status: 'ACTIVE',
        companyId: vac.companyId,
        locationId: vac.locationId,
        departmentId: vac.departmentId,
        sectionId: vac.sectionId,
        designationId: vac.designationId,
        positionId: vac.positionId,
        gradeId: vac.gradeId,
        costCentreId: sel?.costCentreId || null,
        employmentTypeId: sel?.employmentTypeId || null,
        employeeCategoryId: sel?.employeeCategoryId || null,
        reportingToEmployeeId: sel?.reportingManagerEmployeeId || null,
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    // Create initial employee assignment
    await db.insert(employeeAssignments).values({
      employeeId: newEmp.id,
      companyId: vac.companyId,
      locationId: vac.locationId,
      departmentId: vac.departmentId,
      sectionId: vac.sectionId,
      designationId: vac.designationId,
      positionId: vac.positionId,
      gradeId: vac.gradeId,
      costCentreId: sel?.costCentreId || null,
      employmentTypeId: sel?.employmentTypeId || null,
      employeeCategoryId: sel?.employeeCategoryId || null,
      reportingToEmployeeId: sel?.reportingManagerEmployeeId || null,
      effectiveFrom: joiningDate,
      isCurrent: true,
      reason: 'Recruitment - Initial Joining',
      notes: `Hired via vacancy ${vac.vacancyCode} and application ${app.applicationNumber}`,
      createdBy: req.dbUser?.id || null,
    });

    // Update candidate status & preserve employee linkage
    await db
      .update(candidates)
      .set({
        candidateStatus: 'HIRED',
        convertedEmployeeId: newEmp.id,
        updatedAt: new Date(),
      })
      .where(eq(candidates.id, id));

    // Update application stage & status
    await db
      .update(candidateApplications)
      .set({
        currentStage: 'JOINED',
        applicationStatus: 'JOINED',
        updatedAt: new Date(),
      })
      .where(eq(candidateApplications.id, app.id));

    // Automatically close vacancy (and linked manpower requisition) once approved headcount is fulfilled
    const fulfillment = await reconcileVacancyFulfillment(vac.id);

    const [pendingRemainingRes] = await db
      .select({ count: sql<number>`count(*)` })
      .from(candidateApplications)
      .where(
        and(
          eq(candidateApplications.vacancyId, vac.id),
          inArray(candidateApplications.currentStage, [...IN_PROCESS_APPLICATION_STAGES])
        )
      );
    const remainingPendingApplications = Number(pendingRemainingRes?.count || 0);

    // Log complete audit trail
    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Recruitment',
      tableName: 'candidates',
      recordId: id,
      newState: {
        candidateId: id,
        createdEmployeeId: newEmp.id,
        employeeCode: newEmployeeId,
        vacancyId: vac.id,
        vacancyClosed: fulfillment.vacancyClosed,
        requisitionClosed: fulfillment.requisitionClosed,
      },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({
      success: true,
      message: fulfillment.vacancyClosed
        ? `Candidate ${cand.fullName} converted to employee ${newEmployeeId}. Vacancy ${vac.vacancyCode} is now filled and closed!`
        : `Candidate ${cand.fullName} successfully converted to employee ${newEmployeeId}!`,
      employee: newEmp,
      vacancyCode: vac.vacancyCode,
      vacancyClosed: fulfillment.vacancyClosed,
      requisitionClosed: fulfillment.requisitionClosed,
      remainingPendingApplications,
    });
  } catch (error: any) {
    console.error('Error converting candidate to employee:', error);
    res.status(500).json({ error: error.message || 'Failed to convert candidate to employee' });
  }
});

// ==========================================
// 17. EMPLOYEE REFERRALS
// ==========================================
recruitmentRouter.get('/referrals', async (req, res) => {
  try {
    const list = await db
      .select({
        id: employeeReferrals.id,
        referringEmployeeId: employeeReferrals.referringEmployeeId,
        referringEmployeeName: employees.fullName,
        referringEmployeeIdCode: employees.employeeId,
        candidateId: employeeReferrals.candidateId,
        candidateName: candidates.fullName,
        vacancyId: employeeReferrals.vacancyId,
        vacancyTitle: vacancies.vacancyTitle,
        applicationId: employeeReferrals.applicationId,
        referralDate: employeeReferrals.referralDate,
        relationship: employeeReferrals.relationship,
        referralBonusEligible: employeeReferrals.referralBonusEligible,
        referralStatus: employeeReferrals.referralStatus,
        remarks: employeeReferrals.remarks,
        createdAt: employeeReferrals.createdAt,
      })
      .from(employeeReferrals)
      .innerJoin(employees, eq(employeeReferrals.referringEmployeeId, employees.id))
      .innerJoin(candidates, eq(employeeReferrals.candidateId, candidates.id))
      .leftJoin(vacancies, eq(employeeReferrals.vacancyId, vacancies.id))
      .orderBy(desc(employeeReferrals.createdAt));

    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch referrals' });
  }
});

recruitmentRouter.post('/referrals', async (req: AuthRequest, res) => {
  try {
    const b = req.body;
    if (!b.referringEmployeeId || !b.candidateId) {
      return res.status(400).json({ error: 'Referring employee and candidate are required' });
    }

    const [created] = await db
      .insert(employeeReferrals)
      .values({
        referringEmployeeId: b.referringEmployeeId,
        candidateId: b.candidateId,
        vacancyId: b.vacancyId || null,
        applicationId: b.applicationId || null,
        referralDate: b.referralDate || new Date().toISOString().split('T')[0],
        relationship: b.relationship || 'Former Colleague',
        referralBonusEligible: b.referralBonusEligible ?? true,
        referralStatus: 'SUBMITTED',
        remarks: b.remarks || null,
      })
      .returning();

    res.status(201).json(created);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to submit referral' });
  }
});

// ==========================================
// 18. RECRUITMENT REPORTS & SUMMARY
// ==========================================
recruitmentRouter.get('/reports/summary', async (req, res) => {
  try {
    const companyId = req.query.companyId as string;

    // Source breakdown
    const sourceBreakdown = await db
      .select({
        sourceName: candidateSources.sourceName,
        count: sql<number>`count(*)`,
      })
      .from(candidateApplications)
      .leftJoin(candidateSources, eq(candidateApplications.sourceId, candidateSources.id))
      .groupBy(candidateSources.sourceName);

    // Department breakdown
    const deptBreakdown = await db
      .select({
        departmentName: departments.departmentName,
        count: sql<number>`count(*)`,
      })
      .from(vacancies)
      .innerJoin(departments, eq(vacancies.departmentId, departments.id))
      .groupBy(departments.departmentName);

    // Conversions
    const [hired] = await db
      .select({ count: sql<number>`count(*)` })
      .from(candidates)
      .where(eq(candidates.candidateStatus, 'HIRED'));

    res.json({
      sourceBreakdown,
      departmentBreakdown: deptBreakdown,
      totalHired: Number(hired?.count || 0),
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to generate recruitment reports' });
  }
});

// ==========================================
// 19. DEMO SEEDING FOR RECRUITMENT
// ==========================================
recruitmentRouter.post('/seed-demo', async (_req, res) => {
  return res.status(410).json({ error: 'Seed demo endpoints have been permanently decommissioned.' });
  try {
    const existingCan = await db.select().from(candidates).limit(1);
    if (existingCan.length > 0) {
      return res.status(400).json({ message: 'Recruitment candidates already exist. Seeding skipped.' });
    }

    const [comp] = await db.select().from(companies).limit(1);
    const [loc] = await db.select().from(locations).limit(1);
    const [dept] = await db.select().from(departments).limit(1);
    const [desig] = await db.select().from(designations).limit(1);
    const [pos] = await db.select().from(jobPositions).limit(1);
    const [grd] = await db.select().from(grades).limit(1);
    let [usr] = await db.select().from(users).limit(1);
    if (!usr) {
      [usr] = await db
        .insert(users)
        .values({
          uid: 'system_admin_recruiter',
          email: 'zaheer.hrd@gmail.com',
          firstName: 'Zaheer',
          lastName: 'Khan',
          isSuperAdmin: true,
          status: 'ACTIVE',
        })
        .returning();
    }
    const [src] = await db.select().from(candidateSources).limit(1);

    if (!comp || !dept || !desig || !pos) {
      return res.status(400).json({ error: 'Please ensure organization foundation is created first' });
    }

    // 1. Manpower Requisition
    const [req1] = await db
      .insert(manpowerRequisitions)
      .values({
        requisitionNumber: 'MR-2026-0001',
        companyId: comp.id,
        locationId: loc?.id || comp.id,
        departmentId: dept.id,
        positionId: pos.id,
        designationId: desig.id,
        gradeId: grd?.id || null,
        requiredHeadcount: 2,
        targetJoiningDate: '2026-11-01',
        minSalary: '120000',
        maxSalary: '160000',
        justificationReason: 'Expanding plant operations requires additional supervisory manpower.',
        requestedByUserId: usr.id,
        status: 'APPROVED',
      })
      .returning();

    // 2. Job Description
    const [jd1] = await db
      .insert(jobDescriptions)
      .values({
        companyId: comp.id,
        departmentId: dept.id,
        designationId: desig.id,
        positionId: pos.id,
        jdCode: 'JD-CORP-001',
        jobTitle: desig.designationName,
        jobPurpose: 'To oversee day-to-day departmental operations, ensure SLA adherence and regulatory compliance.',
        keyResponsibilities: '1. Supervise shift activities\n2. Maintain quality records\n3. Coordinate cross-functional delivery',
        requiredQualification: 'BS Engineering / Business Administration from HEC recognized university',
        requiredExperience: '3-5 years relevant industrial experience',
        requiredSkills: 'Operational oversight, team leadership, ERP systems',
        createdBy: usr.id,
      })
      .returning();

    // 3. Vacancy
    const [vac1] = await db
      .insert(vacancies)
      .values({
        vacancyCode: 'VAC-2026-0001',
        requisitionId: req1.id,
        companyId: comp.id,
        locationId: loc?.id || comp.id,
        departmentId: dept.id,
        positionId: pos.id,
        designationId: desig.id,
        gradeId: grd?.id || null,
        jdId: jd1.id,
        vacancyTitle: `${desig.designationName} - Regular`,
        approvedHeadcount: 2,
        publishedDate: '2026-09-15',
        recruiterUserId: usr.id,
        status: 'OPEN',
      })
      .returning();

    // 4. Candidates across pipeline stages
    const candidateData = [
      {
        num: 'CAN-0001',
        first: 'Hamza',
        last: 'Farooq',
        mobile: '+92 301 2345678',
        email: 'hamza.farooq@example.com',
        employer: 'National Mills Corp',
        designation: 'Senior Associate',
        curSal: '115000',
        expSal: '145000',
        exp: '4.5',
        qual: 'BS Electrical Engineering',
        skills: 'PLC, Automation, Six Sigma, Lean',
        stage: 'INTERVIEW',
        appStatus: 'INTERVIEW_SCHEDULED',
      },
      {
        num: 'CAN-0002',
        first: 'Ayesha',
        last: 'Siddiqui',
        mobile: '+92 333 9876543',
        email: 'ayesha.siddiqui@example.com',
        employer: 'Global Logistics Pvt',
        designation: 'Operations Lead',
        curSal: '130000',
        expSal: '160000',
        exp: '6.0',
        qual: 'MBA Supply Chain',
        skills: 'ERP, Inventory, Vendor Management, Team Leadership',
        stage: 'PRE_EMPLOYMENT',
        appStatus: 'CHECKLIST_PENDING',
      },
      {
        num: 'CAN-0003',
        first: 'Bilal',
        last: 'Rehman',
        mobile: '+92 321 5551234',
        email: 'bilal.rehman@example.com',
        employer: 'Apex Technologies',
        designation: 'Junior Engineer',
        curSal: '90000',
        expSal: '120000',
        exp: '2.5',
        qual: 'BE Mechanical',
        skills: 'AutoCAD, Maintenance, Equipment Troubleshooting',
        stage: 'SCREENING',
        appStatus: 'SCREENED',
      },
      {
        num: 'CAN-0004',
        first: 'Sana',
        last: 'Mirza',
        mobile: '+92 345 7778899',
        email: 'sana.mirza@example.com',
        employer: 'Premier Industrial Ltd',
        designation: 'QA Analyst',
        curSal: '100000',
        expSal: '135000',
        exp: '3.5',
        qual: 'BS Chemistry',
        skills: 'Quality Assurance, ISO 9001, Lab Testing',
        stage: 'NEW',
        appStatus: 'NEW',
      },
    ];

    for (let i = 0; i < candidateData.length; i++) {
      const cd = candidateData[i];
      const [cand] = await db
        .insert(candidates)
        .values({
          candidateNumber: cd.num,
          firstName: cd.first,
          lastName: cd.last,
          fullName: `${cd.first} ${cd.last}`,
          fatherName: 'Muhammad Tariq',
          mobile: cd.mobile,
          email: cd.email,
          city: 'Karachi',
          province: 'Sindh',
          currentEmployer: cd.employer,
          currentDesignation: cd.designation,
          currentSalary: cd.curSal,
          expectedSalary: cd.expSal,
          totalExperienceYears: cd.exp,
          highestQualification: cd.qual,
          primarySkills: cd.skills,
          sourceId: src?.id || null,
          candidateStatus: cd.stage === 'PRE_EMPLOYMENT' ? 'SELECTED' : 'IN_PROCESS',
        })
        .returning();

      const [app] = await db
        .insert(candidateApplications)
        .values({
          applicationNumber: `APP-2026-000${i + 1}`,
          candidateId: cand.id,
          vacancyId: vac1.id,
          sourceId: src?.id || null,
          recruiterUserId: usr.id,
          currentStage: cd.stage as any,
          applicationStatus: cd.appStatus as any,
        })
        .returning();

      // For CAN-0001 (INTERVIEW stage), schedule an interview
      if (cd.stage === 'INTERVIEW') {
        await db.insert(candidateInterviews).values({
          applicationId: app.id,
          candidateId: cand.id,
          vacancyId: vac1.id,
          roundNumber: 1,
          interviewType: 'Technical Interview',
          interviewMode: 'In-Person',
          scheduledDate: new Date(Date.now() + 86400000 * 2).toISOString().split('T')[0],
          scheduledTime: '11:00',
          locationVenue: 'Executive Conference Room B',
          interviewStatus: 'SCHEDULED',
        });
      }

      // For CAN-0002 (PRE_EMPLOYMENT stage), create offer and checklist
      if (cd.stage === 'PRE_EMPLOYMENT') {
        await db.insert(candidateOffers).values({
          offerNumber: 'OFF-2026-0001',
          applicationId: app.id,
          candidateId: cand.id,
          positionId: pos.id,
          designationId: desig.id,
          gradeId: grd?.id || desig.id,
          baseSalary: '135000',
          grossSalary: '155000',
          benefitsSummary: 'Provident fund, medical insurance, 20 days annual leave.',
          joiningDate: '2026-11-01',
          expiryDate: '2026-10-25',
          offerStatus: 'ACCEPTED',
          acceptanceRejectionDate: new Date().toISOString().split('T')[0],
        });

        await db.insert(preEmploymentChecklists).values({
          applicationId: app.id,
          candidateId: cand.id,
          checkType: 'CNIC',
          itemName: 'Valid CNIC copy (front & back)',
          isMandatory: true,
          verificationStatus: 'VERIFIED',
          verifiedDate: new Date().toISOString().split('T')[0],
        });

        await db.insert(preEmploymentChecklists).values({
          applicationId: app.id,
          candidateId: cand.id,
          checkType: 'Medical',
          itemName: 'Medical Fitness Certificate from Approved Panel Clinic',
          isMandatory: true,
          verificationStatus: 'PENDING',
        });
      }
    }

    res.json({ success: true, message: 'Seeded recruitment demo records successfully!' });
  } catch (error: any) {
    console.error('Error seeding recruitment demo:', error);
    res.status(500).json({ error: error.message || 'Failed to seed recruitment demo data', stack: error.stack });
  }
});
