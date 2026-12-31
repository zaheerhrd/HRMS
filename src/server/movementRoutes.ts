import { Router, type Request, type Response } from 'express';
import { db } from '../db/index.ts';
import { isEmployeeProfileLocked } from '../utils/employeeProfileLock.ts';
import {
  employeeMovementRequests,
  employeeMovementApprovals,
  successionCriticalPositions,
  successionCandidates,
  movementSettings,
  notifications,
  employeeAssignments,
  employees,
  companies,
  locations,
  departments,
  sections,
  jobPositions,
  designations,
  grades,
  costCentres,
  shifts,
  users,
  salaryRevisions,
  employeeCompensation,
  reportingHierarchies,
  performancePromotionRecommendations,
  individualDevelopmentPlans,
  auditLogs,
} from '../db/schema.ts';
import { eq, and, desc, asc, sql, count, or, inArray, isNull } from 'drizzle-orm';
import { logAudit } from '../middleware/audit.ts';
import { resolveEffectivePaymentMethod } from './payrollEngine.ts';

export const movementRouter = Router();

// ==========================================
// 1. DASHBOARD & ANALYTICS STATS
// ==========================================
movementRouter.get('/stats', async (req: Request, res: Response) => {
  try {
    const { companyId } = req.query;
    if (!companyId) {
      return res.status(400).json({ error: 'Company ID is required' });
    }

    const cId = String(companyId);

    // Get movement requests counts
    const requests = await db
      .select({
        status: employeeMovementRequests.status,
        movementType: employeeMovementRequests.movementType,
        isTemporary: employeeMovementRequests.isTemporary,
        count: count(employeeMovementRequests.id),
      })
      .from(employeeMovementRequests)
      .where(eq(employeeMovementRequests.companyId, cId))
      .groupBy(
        employeeMovementRequests.status,
        employeeMovementRequests.movementType,
        employeeMovementRequests.isTemporary
      );

    let pendingRequests = 0;
    let transfersThisMonth = 0;
    let promotionsThisMonth = 0;
    let demotionsCount = 0;
    let positionChangesCount = 0;
    let gradeChangesCount = 0;
    let managerChangesCount = 0;
    let activeTemporaryAssignments = 0;
    let pendingApprovalsCount = 0;

    requests.forEach((r) => {
      const cnt = Number(r.count);
      if (r.status === 'SUBMITTED' || r.status === 'APPROVAL_PENDING' || r.status === 'UNDER_REVIEW') {
        pendingRequests += cnt;
        pendingApprovalsCount += cnt;
      }
      if (r.movementType === 'DEPARTMENT_TRANSFER' || r.movementType === 'PLANT_TRANSFER') {
        transfersThisMonth += cnt;
      }
      if (r.movementType === 'PROMOTION') {
        promotionsThisMonth += cnt;
      }
      if (r.movementType === 'DEMOTION') {
        demotionsCount += cnt;
      }
      if (r.movementType === 'POSITION_CHANGE') {
        positionChangesCount += cnt;
      }
      if (r.movementType === 'GRADE_CHANGE') {
        gradeChangesCount += cnt;
      }
      if (r.movementType === 'REPORTING_MANAGER_CHANGE') {
        managerChangesCount += cnt;
      }
      if (r.isTemporary && r.status === 'IMPLEMENTED') {
        activeTemporaryAssignments += cnt;
      }
    });

    // Succession stats
    const [critPosCount] = await db
      .select({ val: count(successionCriticalPositions.id) })
      .from(successionCriticalPositions)
      .where(eq(successionCriticalPositions.companyId, cId));

    const candidates = await db
      .select({
        readinessLevel: successionCandidates.readinessLevel,
        count: count(successionCandidates.id),
      })
      .from(successionCandidates)
      .innerJoin(
        successionCriticalPositions,
        eq(successionCandidates.criticalPositionId, successionCriticalPositions.id)
      )
      .where(eq(successionCriticalPositions.companyId, cId))
      .groupBy(successionCandidates.readinessLevel);

    let totalSuccessors = 0;
    let readyNowCount = 0;

    candidates.forEach((c) => {
      const cnt = Number(c.count);
      totalSuccessors += cnt;
      if (c.readinessLevel === 'READY_NOW') {
        readyNowCount += cnt;
      }
    });

    const critCount = Number(critPosCount?.val || 0);
    const benchStrengthPct = critCount > 0 ? Math.min(100, Math.round((totalSuccessors / critCount) * 100)) : 0;

    res.json({
      pendingRequests,
      transfersThisMonth,
      promotionsThisMonth,
      demotionsCount,
      positionChangesCount,
      gradeChangesCount,
      managerChangesCount,
      activeTemporaryAssignments,
      pendingApprovalsCount,
      upcomingEffectiveMovements: pendingRequests,
      criticalPositionsCount: critCount,
      totalSuccessorsCount: totalSuccessors,
      readyNowSuccessorsCount: readyNowCount,
      successionBenchStrengthPct: benchStrengthPct,
    });
  } catch (err: any) {
    console.error('Error fetching movement stats:', err);
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 2. MOVEMENT REQUESTS CRUD & QUERIES
// ==========================================
movementRouter.get('/requests', async (req: Request, res: Response) => {
  try {
    const { companyId, movementType, status, employeeId, isTemporary } = req.query;
    if (!companyId) {
      return res.status(400).json({ error: 'Company ID is required' });
    }

    const conditions = [eq(employeeMovementRequests.companyId, String(companyId))];

    if (movementType) {
      conditions.push(eq(employeeMovementRequests.movementType, String(movementType) as any));
    }
    if (status) {
      conditions.push(eq(employeeMovementRequests.status, String(status) as any));
    }
    if (employeeId) {
      conditions.push(eq(employeeMovementRequests.employeeId, String(employeeId)));
    }
    if (isTemporary !== undefined) {
      conditions.push(eq(employeeMovementRequests.isTemporary, isTemporary === 'true'));
    }

    // Aliased tables for joins
    const currentLoc = db.select({ id: locations.id, name: locations.locationName }).from(locations).as('curr_loc');
    const propLoc = db.select({ id: locations.id, name: locations.locationName }).from(locations).as('prop_loc');
    const currentDept = db.select({ id: departments.id, name: departments.departmentName }).from(departments).as('curr_dept');
    const propDept = db.select({ id: departments.id, name: departments.departmentName }).from(departments).as('prop_dept');
    const currentDesig = db.select({ id: designations.id, name: designations.designationName }).from(designations).as('curr_desig');
    const propDesig = db.select({ id: designations.id, name: designations.designationName }).from(designations).as('prop_desig');
    const currentGrd = db.select({ id: grades.id, name: grades.gradeName }).from(grades).as('curr_grd');
    const propGrd = db.select({ id: grades.id, name: grades.gradeName }).from(grades).as('prop_grd');
    const currentPos = db.select({ id: jobPositions.id, title: jobPositions.positionTitle }).from(jobPositions).as('curr_pos');
    const propPos = db.select({ id: jobPositions.id, title: jobPositions.positionTitle }).from(jobPositions).as('prop_pos');
    const currentMgr = db.select({ id: employees.id, name: employees.fullName }).from(employees).as('curr_mgr');
    const propMgr = db.select({ id: employees.id, name: employees.fullName }).from(employees).as('prop_mgr');

    const list = await db
      .select({
        id: employeeMovementRequests.id,
        companyId: employeeMovementRequests.companyId,
        requestNumber: employeeMovementRequests.requestNumber,
        employeeId: employeeMovementRequests.employeeId,
        movementType: employeeMovementRequests.movementType,

        // Employee Info
        employeeName: employees.fullName,
        employeeCode: employees.employeeId,
        employeeAvatar: employees.profilePhotoUrl,
        officialEmail: employees.officialEmail,

        // Current snapshot
        currentLocationId: employeeMovementRequests.currentLocationId,
        currentLocationName: currentLoc.name,
        currentDepartmentId: employeeMovementRequests.currentDepartmentId,
        currentDepartmentName: currentDept.name,
        currentSectionId: employeeMovementRequests.currentSectionId,
        currentPositionId: employeeMovementRequests.currentPositionId,
        currentPositionTitle: currentPos.title,
        currentDesignationId: employeeMovementRequests.currentDesignationId,
        currentDesignationName: currentDesig.name,
        currentGradeId: employeeMovementRequests.currentGradeId,
        currentGradeName: currentGrd.name,
        currentCostCentreId: employeeMovementRequests.currentCostCentreId,
        currentReportingToEmployeeId: employeeMovementRequests.currentReportingToEmployeeId,
        currentReportingManagerName: currentMgr.name,
        currentBasicSalary: employeeMovementRequests.currentBasicSalary,
        currentGrossSalary: employeeMovementRequests.currentGrossSalary,

        // Proposed values
        proposedLocationId: employeeMovementRequests.proposedLocationId,
        proposedLocationName: propLoc.name,
        proposedDepartmentId: employeeMovementRequests.proposedDepartmentId,
        proposedDepartmentName: propDept.name,
        proposedSectionId: employeeMovementRequests.proposedSectionId,
        proposedPositionId: employeeMovementRequests.proposedPositionId,
        proposedPositionTitle: propPos.title,
        proposedDesignationId: employeeMovementRequests.proposedDesignationId,
        proposedDesignationName: propDesig.name,
        proposedGradeId: employeeMovementRequests.proposedGradeId,
        proposedGradeName: propGrd.name,
        proposedCostCentreId: employeeMovementRequests.proposedCostCentreId,
        proposedReportingToEmployeeId: employeeMovementRequests.proposedReportingToEmployeeId,
        proposedReportingManagerName: propMgr.name,
        proposedBasicSalary: employeeMovementRequests.proposedBasicSalary,
        proposedGrossSalary: employeeMovementRequests.proposedGrossSalary,
        proposedSalaryStructureId: employeeMovementRequests.proposedSalaryStructureId,

        // Temporary
        isTemporary: employeeMovementRequests.isTemporary,
        temporaryStartDate: employeeMovementRequests.temporaryStartDate,
        temporaryEndDate: employeeMovementRequests.temporaryEndDate,
        temporaryPurpose: employeeMovementRequests.temporaryPurpose,

        // Details
        effectiveDate: employeeMovementRequests.effectiveDate,
        reason: employeeMovementRequests.reason,
        justification: employeeMovementRequests.justification,
        supportingDocumentUrl: employeeMovementRequests.supportingDocumentUrl,
        documentReference: employeeMovementRequests.documentReference,

        // Linkages
        performanceScore: employeeMovementRequests.performanceScore,
        performanceRating: employeeMovementRequests.performanceRating,
        performanceReviewId: employeeMovementRequests.performanceReviewId,
        promotionRecommendationId: employeeMovementRequests.promotionRecommendationId,
        salaryRevisionId: employeeMovementRequests.salaryRevisionId,

        // Remarks
        employeeRemarks: employeeMovementRequests.employeeRemarks,
        managerRemarks: employeeMovementRequests.managerRemarks,
        hodRemarks: employeeMovementRequests.hodRemarks,
        hrRemarks: employeeMovementRequests.hrRemarks,

        // Status & Workflow
        status: employeeMovementRequests.status,
        currentApproverLevel: employeeMovementRequests.currentApproverLevel,
        approvedBy: employeeMovementRequests.approvedBy,
        approverName: sql<string>`CONCAT(${users.firstName}, ' ', ${users.lastName})`,
        approvedAt: employeeMovementRequests.approvedAt,
        approvalComments: employeeMovementRequests.approvalComments,
        implementedAt: employeeMovementRequests.implementedAt,
        createdAt: employeeMovementRequests.createdAt,
        updatedAt: employeeMovementRequests.updatedAt,
      })
      .from(employeeMovementRequests)
      .innerJoin(employees, eq(employeeMovementRequests.employeeId, employees.id))
      .leftJoin(currentLoc, eq(employeeMovementRequests.currentLocationId, currentLoc.id))
      .leftJoin(propLoc, eq(employeeMovementRequests.proposedLocationId, propLoc.id))
      .leftJoin(currentDept, eq(employeeMovementRequests.currentDepartmentId, currentDept.id))
      .leftJoin(propDept, eq(employeeMovementRequests.proposedDepartmentId, propDept.id))
      .leftJoin(currentDesig, eq(employeeMovementRequests.currentDesignationId, currentDesig.id))
      .leftJoin(propDesig, eq(employeeMovementRequests.proposedDesignationId, propDesig.id))
      .leftJoin(currentGrd, eq(employeeMovementRequests.currentGradeId, currentGrd.id))
      .leftJoin(propGrd, eq(employeeMovementRequests.proposedGradeId, propGrd.id))
      .leftJoin(currentPos, eq(employeeMovementRequests.currentPositionId, currentPos.id))
      .leftJoin(propPos, eq(employeeMovementRequests.proposedPositionId, propPos.id))
      .leftJoin(currentMgr, eq(employeeMovementRequests.currentReportingToEmployeeId, currentMgr.id))
      .leftJoin(propMgr, eq(employeeMovementRequests.proposedReportingToEmployeeId, propMgr.id))
      .leftJoin(users, eq(employeeMovementRequests.approvedBy, users.id))
      .where(and(...conditions))
      .orderBy(desc(employeeMovementRequests.createdAt));

    res.json(list);
  } catch (err: any) {
    console.error('Error fetching movement requests:', err);
    res.status(500).json({ error: err.message });
  }
});

movementRouter.get('/requests/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const [request] = await db
      .select()
      .from(employeeMovementRequests)
      .where(eq(employeeMovementRequests.id, id));

    if (!request) {
      return res.status(404).json({ error: 'Movement request not found' });
    }

    // Fetch approvals history
    const approvals = await db
      .select({
        id: employeeMovementApprovals.id,
        movementRequestId: employeeMovementApprovals.movementRequestId,
        levelOrder: employeeMovementApprovals.levelOrder,
        levelName: employeeMovementApprovals.levelName,
        approverId: employeeMovementApprovals.approverId,
        approverName: sql<string>`CONCAT(${users.firstName}, ' ', ${users.lastName})`,
        approverRole: employeeMovementApprovals.approverRole,
        action: employeeMovementApprovals.action,
        comments: employeeMovementApprovals.comments,
        actionDate: employeeMovementApprovals.actionDate,
        createdAt: employeeMovementApprovals.createdAt,
      })
      .from(employeeMovementApprovals)
      .leftJoin(users, eq(employeeMovementApprovals.approverId, users.id))
      .where(eq(employeeMovementApprovals.movementRequestId, id))
      .orderBy(asc(employeeMovementApprovals.levelOrder));

    res.json({
      ...request,
      approvals,
    });
  } catch (err: any) {
    console.error('Error fetching movement request detail:', err);
    res.status(500).json({ error: err.message });
  }
});

// Create a new Movement Request
movementRouter.post('/requests', async (req: Request, res: Response) => {
  try {
    const body = req.body;
    const { companyId, employeeId, movementType, effectiveDate, reason } = body;

    if (!companyId || !employeeId || !movementType || !effectiveDate || !reason) {
      return res.status(400).json({ error: 'Missing required movement request fields' });
    }

    // 1. Verify Employee and capture CURRENT assignment snapshot
    const [emp] = await db
      .select()
      .from(employees)
      .where(eq(employees.id, employeeId));

    if (!emp) {
      return res.status(404).json({ error: 'Employee not found' });
    }
    if (isEmployeeProfileLocked(emp)) {
      return res.status(403).json({
        code: 'EMPLOYEE_INACTIVE',
        error: 'Cannot create a transfer/movement request for an inactive/separated employee.',
      });
    }

    // Fetch latest compensation for salary snapshot
    const [comp] = await db
      .select()
      .from(employeeCompensation)
      .where(and(eq(employeeCompensation.employeeId, employeeId), eq(employeeCompensation.isCurrent, true)))
      .limit(1);

    // Generate Request Number
    const countResult = await db
      .select({ count: count(employeeMovementRequests.id) })
      .from(employeeMovementRequests)
      .where(eq(employeeMovementRequests.companyId, companyId));

    const seq = Number(countResult[0]?.count || 0) + 1;
    const requestNumber = `MOV-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}`;

    // 2. Insert Movement Request with snapshot
    const [created] = await db
      .insert(employeeMovementRequests)
      .values({
        companyId,
        requestNumber,
        employeeId,
        movementType,

        // Snapshot of Current State
        currentCompanyId: emp.companyId,
        currentLocationId: emp.locationId,
        currentDepartmentId: emp.departmentId,
        currentSectionId: emp.sectionId || null,
        currentPositionId: emp.positionId || null,
        currentDesignationId: emp.designationId,
        currentGradeId: emp.gradeId || null,
        currentCostCentreId: emp.costCentreId || null,
        currentShiftId: emp.shiftId || null,
        currentReportingToEmployeeId: emp.reportingToEmployeeId || null,
        currentBasicSalary: comp ? comp.basicSalary : null,
        currentGrossSalary: comp ? comp.grossSalary : null,

        // Proposed assignment values
        proposedCompanyId: body.proposedCompanyId || emp.companyId,
        proposedLocationId: body.proposedLocationId || emp.locationId,
        proposedDepartmentId: body.proposedDepartmentId || emp.departmentId,
        proposedSectionId: body.proposedSectionId || emp.sectionId,
        proposedPositionId: body.proposedPositionId || emp.positionId,
        proposedDesignationId: body.proposedDesignationId || emp.designationId,
        proposedGradeId: body.proposedGradeId || emp.gradeId,
        proposedCostCentreId: body.proposedCostCentreId || emp.costCentreId,
        proposedShiftId: body.proposedShiftId || emp.shiftId,
        proposedReportingToEmployeeId: body.proposedReportingToEmployeeId || emp.reportingToEmployeeId,
        proposedBasicSalary: body.proposedBasicSalary || (comp ? comp.basicSalary : null),
        proposedGrossSalary: body.proposedGrossSalary || (comp ? comp.grossSalary : null),
        proposedSalaryStructureId: body.proposedSalaryStructureId || null,

        // Temporary
        isTemporary: Boolean(body.isTemporary),
        temporaryStartDate: body.temporaryStartDate || null,
        temporaryEndDate: body.temporaryEndDate || null,
        temporaryPurpose: body.temporaryPurpose || null,

        // Justifications
        effectiveDate,
        reason,
        justification: body.justification || null,
        supportingDocumentUrl: body.supportingDocumentUrl || null,
        documentReference: body.documentReference || null,

        // Linkages
        performanceScore: body.performanceScore ? String(body.performanceScore) : null,
        performanceRating: body.performanceRating || null,
        performanceReviewId: body.performanceReviewId || null,
        promotionRecommendationId: body.promotionRecommendationId || null,

        // Remarks
        employeeRemarks: body.employeeRemarks || null,
        managerRemarks: body.managerRemarks || null,
        hodRemarks: body.hodRemarks || null,
        hrRemarks: body.hrRemarks || null,

        status: body.status || 'SUBMITTED',
        currentApproverLevel: 1,
        createdBy: (req as any).dbUser?.id || null,
      })
      .returning();

    // 3. Initialize multi-tier approval tracking steps
    const approvalSteps = [
      { levelOrder: 1, levelName: 'Line Supervisor Endorsement', approverRole: 'Direct Supervisor' },
      { levelOrder: 2, levelName: 'Department Head (HOD) Approval', approverRole: 'Department Head' },
      { levelOrder: 3, levelName: 'Human Resources Verification', approverRole: 'HR Manager' },
    ];

    if (movementType === 'PROMOTION' || movementType === 'DEMOTION' || body.proposedGrossSalary) {
      approvalSteps.push({ levelOrder: 4, levelName: 'Executive Management Sign-Off', approverRole: 'Management' });
    }

    for (const step of approvalSteps) {
      await db.insert(employeeMovementApprovals).values({
        movementRequestId: created.id,
        levelOrder: step.levelOrder,
        levelName: step.levelName,
        approverRole: step.approverRole,
        action: step.levelOrder === 1 ? 'PENDING' : 'PENDING',
      });
    }

    // 4. Create Notification
    await db.insert(notifications).values({
      companyId,
      employeeId,
      title: `New Movement Request: ${requestNumber}`,
      message: `${movementType.replace(/_/g, ' ')} initiated for ${emp.fullName}. Effective: ${effectiveDate}`,
      type: 'APPROVAL_REQUIRED',
      actionUrl: `/movement/requests/${created.id}`,
    });

    // 5. Audit Log
    await logAudit({
      userId: (req as any).dbUser?.id,
      action: 'CREATE',
      module: 'Employee Movement',
      tableName: 'employee_movement_requests',
      recordId: created.id,
      newState: created,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json(created);
  } catch (err: any) {
    console.error('Error creating movement request:', err);
    res.status(500).json({ error: err.message });
  }
});

// Update Movement Request
movementRouter.put('/requests/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const body = req.body;

    const [updated] = await db
      .update(employeeMovementRequests)
      .set({
        proposedLocationId: body.proposedLocationId,
        proposedDepartmentId: body.proposedDepartmentId,
        proposedSectionId: body.proposedSectionId,
        proposedPositionId: body.proposedPositionId,
        proposedDesignationId: body.proposedDesignationId,
        proposedGradeId: body.proposedGradeId,
        proposedCostCentreId: body.proposedCostCentreId,
        proposedShiftId: body.proposedShiftId,
        proposedReportingToEmployeeId: body.proposedReportingToEmployeeId,
        proposedBasicSalary: body.proposedBasicSalary,
        proposedGrossSalary: body.proposedGrossSalary,
        effectiveDate: body.effectiveDate,
        reason: body.reason,
        justification: body.justification,
        supportingDocumentUrl: body.supportingDocumentUrl,
        documentReference: body.documentReference,
        managerRemarks: body.managerRemarks,
        hodRemarks: body.hodRemarks,
        hrRemarks: body.hrRemarks,
        status: body.status,
        updatedAt: new Date(),
        updatedBy: (req as any).dbUser?.id || null,
      })
      .where(eq(employeeMovementRequests.id, id))
      .returning();

    res.json(updated);
  } catch (err: any) {
    console.error('Error updating movement request:', err);
    res.status(500).json({ error: err.message });
  }
});

// Approve a Movement Step or Request
movementRouter.post('/requests/:id/approve', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { comments, levelOrder } = req.body;
    const userId = (req as any).dbUser?.id || null;

    const [request] = await db
      .select()
      .from(employeeMovementRequests)
      .where(eq(employeeMovementRequests.id, id));

    if (!request) {
      return res.status(404).json({ error: 'Movement request not found' });
    }

    // Mark current approval step approved
    const currentLvl = levelOrder || request.currentApproverLevel;
    await db
      .update(employeeMovementApprovals)
      .set({
        action: 'APPROVED',
        approverId: userId,
        comments: comments || null,
        actionDate: new Date(),
      })
      .where(
        and(
          eq(employeeMovementApprovals.movementRequestId, id),
          eq(employeeMovementApprovals.levelOrder, currentLvl)
        )
      );

    // Check if next approval level exists
    const [nextLevel] = await db
      .select()
      .from(employeeMovementApprovals)
      .where(
        and(
          eq(employeeMovementApprovals.movementRequestId, id),
          eq(employeeMovementApprovals.levelOrder, currentLvl + 1)
        )
      );

    let newStatus = request.status;
    let newLevel = currentLvl;

    if (nextLevel) {
      newStatus = 'APPROVAL_PENDING';
      newLevel = currentLvl + 1;
    } else {
      // All levels approved!
      newStatus = 'APPROVED';
    }

    const [updated] = await db
      .update(employeeMovementRequests)
      .set({
        status: newStatus,
        currentApproverLevel: newLevel,
        approvedBy: newStatus === 'APPROVED' ? userId : request.approvedBy,
        approvedAt: newStatus === 'APPROVED' ? new Date() : request.approvedAt,
        approvalComments: comments || request.approvalComments,
        updatedAt: new Date(),
        updatedBy: userId,
      })
      .where(eq(employeeMovementRequests.id, id))
      .returning();

    // Audit log
    await logAudit({
      userId,
      action: 'UPDATE',
      module: 'Employee Movement',
      tableName: 'employee_movement_requests',
      recordId: id,
      newState: { status: newStatus, levelApproved: currentLvl },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(updated);
  } catch (err: any) {
    console.error('Error approving movement request:', err);
    res.status(500).json({ error: err.message });
  }
});

// Reject a Movement Request
movementRouter.post('/requests/:id/reject', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { comments } = req.body;
    const userId = (req as any).dbUser?.id || null;

    const [updated] = await db
      .update(employeeMovementRequests)
      .set({
        status: 'REJECTED',
        approvalComments: comments || 'Rejected by approver',
        updatedAt: new Date(),
        updatedBy: userId,
      })
      .where(eq(employeeMovementRequests.id, id))
      .returning();

    await logAudit({
      userId,
      action: 'UPDATE',
      module: 'Employee Movement',
      tableName: 'employee_movement_requests',
      recordId: id,
      newState: { status: 'REJECTED', comments },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(updated);
  } catch (err: any) {
    console.error('Error rejecting movement request:', err);
    res.status(500).json({ error: err.message });
  }
});

// ============================================================================
// 3. TRANSACTIONAL IMPLEMENTATION ENGINE (Safe Multi-Module Update)
// ============================================================================
movementRouter.post('/requests/:id/implement', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = (req as any).dbUser?.id || null;

    // Fetch the movement request
    const [request] = await db
      .select()
      .from(employeeMovementRequests)
      .where(eq(employeeMovementRequests.id, id));

    if (!request) {
      return res.status(404).json({ error: 'Movement request not found' });
    }

    if (request.status === 'IMPLEMENTED') {
      return res.status(400).json({ error: 'Movement request is already implemented' });
    }

    const empId = request.employeeId;
    const effectiveDate = request.effectiveDate;

    // Perform implementation in a safe database transaction
    const result = await db.transaction(async (tx) => {
      // 1. If Permanent Assignment Change:
      if (!request.isTemporary) {
        // Expire previous current assignment
        await tx
          .update(employeeAssignments)
          .set({
            isCurrent: false,
            effectiveTo: effectiveDate,
          })
          .where(
            and(
              eq(employeeAssignments.employeeId, empId),
              eq(employeeAssignments.isCurrent, true)
            )
          );

        // Insert new authoritative assignment
        await tx.insert(employeeAssignments).values({
          employeeId: empId,
          companyId: request.proposedCompanyId || request.companyId,
          locationId: request.proposedLocationId || request.currentLocationId!,
          departmentId: request.proposedDepartmentId || request.currentDepartmentId!,
          sectionId: request.proposedSectionId || request.currentSectionId || null,
          designationId: request.proposedDesignationId || request.currentDesignationId!,
          positionId: request.proposedPositionId || request.currentPositionId || null,
          gradeId: request.proposedGradeId || request.currentGradeId || null,
          costCentreId: request.proposedCostCentreId || request.currentCostCentreId || null,
          shiftId: request.proposedShiftId || request.currentShiftId || null,
          reportingToEmployeeId: request.proposedReportingToEmployeeId || request.currentReportingToEmployeeId || null,
          effectiveFrom: effectiveDate,
          isCurrent: true,
          assignmentType: 'PERMANENT',
          movementRequestId: request.id,
          reason: request.reason || request.movementType,
          notes: request.justification || null,
          createdBy: userId,
        });

        // Update current pointers on the permanent Employee Master
        await tx
          .update(employees)
          .set({
            companyId: request.proposedCompanyId || request.companyId,
            locationId: request.proposedLocationId || request.currentLocationId!,
            departmentId: request.proposedDepartmentId || request.currentDepartmentId!,
            sectionId: request.proposedSectionId || request.currentSectionId || null,
            designationId: request.proposedDesignationId || request.currentDesignationId!,
            positionId: request.proposedPositionId || request.currentPositionId || null,
            gradeId: request.proposedGradeId || request.currentGradeId || null,
            costCentreId: request.proposedCostCentreId || request.currentCostCentreId || null,
            shiftId: request.proposedShiftId || request.currentShiftId || null,
            reportingToEmployeeId: request.proposedReportingToEmployeeId || request.currentReportingToEmployeeId || null,
            updatedAt: new Date(),
            updatedBy: userId,
          })
          .where(eq(employees.id, empId));

        // 2. Reporting Manager Update in reportingHierarchies
        if (
          request.proposedReportingToEmployeeId &&
          request.proposedReportingToEmployeeId !== request.currentReportingToEmployeeId
        ) {
          // Expire previous direct reporting line
          await tx
            .update(reportingHierarchies)
            .set({
              status: 'INACTIVE',
              effectiveTo: effectiveDate,
            })
            .where(
              and(
                eq(reportingHierarchies.employeeId, empId),
                eq(reportingHierarchies.reportingType, 'Direct'),
                eq(reportingHierarchies.status, 'ACTIVE')
              )
            );

          // Insert new reporting hierarchy row
          await tx.insert(reportingHierarchies).values({
            companyId: request.companyId,
            employeeId: empId,
            reportsToEmployeeId: request.proposedReportingToEmployeeId,
            reportingType: 'Direct',
            effectiveFrom: effectiveDate,
            status: 'ACTIVE',
            createdBy: userId,
          });
        }

        // 3. Compensation & Salary Revision Integration (Phase 7 Payroll handoff)
        if (
          request.proposedBasicSalary &&
          Number(request.proposedBasicSalary) > 0 &&
          request.proposedGrossSalary &&
          Number(request.proposedGrossSalary) !== Number(request.currentGrossSalary)
        ) {
          const revCount = await tx
            .select({ count: count(salaryRevisions.id) })
            .from(salaryRevisions)
            .where(eq(salaryRevisions.companyId, request.companyId));
          const revSeq = Number(revCount[0]?.count || 0) + 1;
          const revisionNumber = `REV-${new Date().getFullYear()}-${String(revSeq).padStart(4, '0')}`;

          const [rev] = await tx
            .insert(salaryRevisions)
            .values({
              revisionNumber,
              employeeId: empId,
              companyId: request.companyId,
              previousBasic: String(request.currentBasicSalary || '0.00'),
              newBasic: String(request.proposedBasicSalary),
              previousGross: String(request.currentGrossSalary || '0.00'),
              newGross: String(request.proposedGrossSalary),
              effectiveDate,
              revisionType: request.movementType === 'PROMOTION' ? 'PROMOTION' : 'ADJUSTMENT',
              reason: `Implemented via Employee Movement (${request.requestNumber}) - ${request.reason}`,
              status: 'APPROVED',
              approvedBy: userId,
              approvalDate: new Date(),
            })
            .returning();

          const [currComp] = await tx
            .select()
            .from(employeeCompensation)
            .where(and(eq(employeeCompensation.employeeId, empId), eq(employeeCompensation.isCurrent, true)))
            .limit(1);
          const [empPayRow] = await tx
            .select({ salaryPaymentMethod: employees.salaryPaymentMethod, isOvertimeEligible: employees.isOvertimeEligible })
            .from(employees)
            .where(eq(employees.id, empId))
            .limit(1);
          const preservedPayMethod = resolveEffectivePaymentMethod(currComp, empPayRow);

          // Update active compensation record
          await tx
            .update(employeeCompensation)
            .set({ isCurrent: false, effectiveTo: effectiveDate })
            .where(and(eq(employeeCompensation.employeeId, empId), eq(employeeCompensation.isCurrent, true)));

          await tx.insert(employeeCompensation).values({
            employeeId: empId,
            companyId: request.companyId,
            salaryStructureId: request.proposedSalaryStructureId || currComp?.salaryStructureId || null,
            basicSalary: String(request.proposedBasicSalary),
            grossSalary: String(request.proposedGrossSalary),
            paymentMethod: preservedPayMethod,
            cashSalaryAllocation: currComp?.cashSalaryAllocation || '0.00',
            taxExemptCashAllocation: currComp?.taxExemptCashAllocation || '0.00',
            isTaxExemptionApproved: currComp ? Boolean(currComp.isTaxExemptionApproved) : false,
            taxExemptionApprovalRef: currComp?.taxExemptionApprovalRef || null,
            taxExemptionLegalBasis: currComp?.taxExemptionLegalBasis || null,
            isOvertimeEligible: currComp ? Boolean(currComp.isOvertimeEligible) : Boolean(empPayRow?.isOvertimeEligible),
            effectiveFrom: effectiveDate,
            isCurrent: true,
            status: 'ACTIVE',
            remarks: `Revised via Movement ${request.requestNumber}`,
            createdBy: userId,
          });

          // Link revision back to movement request
          await tx
            .update(employeeMovementRequests)
            .set({ salaryRevisionId: rev.id })
            .where(eq(employeeMovementRequests.id, request.id));
        }
      } else {
        // TEMPORARY ASSIGNMENT:
        // Do NOT overwrite permanent assignment. Insert a TEMPORARY assignment record!
        await tx.insert(employeeAssignments).values({
          employeeId: empId,
          companyId: request.proposedCompanyId || request.companyId,
          locationId: request.proposedLocationId || request.currentLocationId!,
          departmentId: request.proposedDepartmentId || request.currentDepartmentId!,
          sectionId: request.proposedSectionId || request.currentSectionId || null,
          designationId: request.proposedDesignationId || request.currentDesignationId!,
          positionId: request.proposedPositionId || request.currentPositionId || null,
          gradeId: request.proposedGradeId || request.currentGradeId || null,
          costCentreId: request.proposedCostCentreId || request.currentCostCentreId || null,
          shiftId: request.proposedShiftId || request.currentShiftId || null,
          reportingToEmployeeId: request.proposedReportingToEmployeeId || request.currentReportingToEmployeeId || null,
          effectiveFrom: request.temporaryStartDate || effectiveDate,
          effectiveTo: request.temporaryEndDate || null,
          isCurrent: true,
          assignmentType: 'TEMPORARY',
          movementRequestId: request.id,
          reason: `Temporary Assignment: ${request.reason}`,
          notes: request.temporaryPurpose || request.justification,
          createdBy: userId,
        });
      }

      // Mark request as IMPLEMENTED
      const [finalReq] = await tx
        .update(employeeMovementRequests)
        .set({
          status: 'IMPLEMENTED',
          implementedAt: new Date(),
          implementedBy: userId,
          updatedAt: new Date(),
        })
        .where(eq(employeeMovementRequests.id, request.id))
        .returning();

      // Create notification
      await tx.insert(notifications).values({
        companyId: request.companyId,
        employeeId: empId,
        title: `Movement Implemented: ${request.requestNumber}`,
        message: `Your ${request.movementType.replace(/_/g, ' ')} has been successfully implemented into active employee assignment records.`,
        type: 'APPROVED',
        actionUrl: `/movement/career-history`,
      });

      return finalReq;
    });

    res.json({
      message: 'Movement implemented successfully',
      request: result,
    });
  } catch (err: any) {
    console.error('Error implementing movement request:', err);
    res.status(500).json({ error: err.message });
  }
});

// ============================================================================
// 4. CAREER HISTORY (Aggregated Chronological Journey)
// ============================================================================
movementRouter.get('/career-history/:employeeId', async (req: Request, res: Response) => {
  try {
    const { employeeId } = req.params;

    // 1. Get employee basic info
    const [emp] = await db
      .select({
        id: employees.id,
        employeeId: employees.employeeId,
        fullName: employees.fullName,
        joiningDate: employees.joiningDate,
        profilePhotoUrl: employees.profilePhotoUrl,
        officialEmail: employees.officialEmail,
      })
      .from(employees)
      .where(eq(employees.id, employeeId));

    if (!emp) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    // 2. Fetch all assignments
    const assignments = await db
      .select({
        id: employeeAssignments.id,
        effectiveFrom: employeeAssignments.effectiveFrom,
        effectiveTo: employeeAssignments.effectiveTo,
        isCurrent: employeeAssignments.isCurrent,
        assignmentType: employeeAssignments.assignmentType,
        reason: employeeAssignments.reason,
        notes: employeeAssignments.notes,
        movementRequestId: employeeAssignments.movementRequestId,
        locationName: locations.locationName,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
        gradeName: grades.gradeName,
        positionTitle: jobPositions.positionTitle,
        managerName: employees.fullName,
      })
      .from(employeeAssignments)
      .leftJoin(locations, eq(employeeAssignments.locationId, locations.id))
      .leftJoin(departments, eq(employeeAssignments.departmentId, departments.id))
      .leftJoin(designations, eq(employeeAssignments.designationId, designations.id))
      .leftJoin(grades, eq(employeeAssignments.gradeId, grades.id))
      .leftJoin(jobPositions, eq(employeeAssignments.positionId, jobPositions.id))
      .leftJoin(employees, eq(employeeAssignments.reportingToEmployeeId, employees.id))
      .where(eq(employeeAssignments.employeeId, employeeId))
      .orderBy(desc(employeeAssignments.effectiveFrom));

    // 3. Fetch salary revisions from Phase 7
    const revisions = await db
      .select({
        id: salaryRevisions.id,
        revisionNumber: salaryRevisions.revisionNumber,
        effectiveDate: salaryRevisions.effectiveDate,
        previousGross: salaryRevisions.previousGross,
        newGross: salaryRevisions.newGross,
        revisionType: salaryRevisions.revisionType,
        reason: salaryRevisions.reason,
        status: salaryRevisions.status,
      })
      .from(salaryRevisions)
      .where(eq(salaryRevisions.employeeId, employeeId))
      .orderBy(desc(salaryRevisions.effectiveDate));

    // Build timeline items
    const timeline: any[] = [];

    // Add Initial Joining
    timeline.push({
      id: `joining-${emp.id}`,
      date: emp.joiningDate,
      type: 'JOINING',
      title: 'Inducted into Organization',
      fromValue: 'External',
      toValue: 'Active Employee',
      reason: 'Official Appointment & Onboarding',
      status: 'CONFIRMED',
      isCurrent: false,
    });

    // Add assignment movements
    assignments.forEach((asg) => {
      timeline.push({
        id: asg.id,
        date: asg.effectiveFrom,
        effectiveTo: asg.effectiveTo,
        type: asg.assignmentType === 'TEMPORARY' ? 'TEMPORARY_ASSIGNMENT' : asg.reason.toUpperCase().replace(/\s+/g, '_'),
        title: `${asg.designationName || 'Designation'} (${asg.gradeName || 'Grade'})`,
        fromValue: 'Previous Assignment',
        toValue: `${asg.departmentName} — ${asg.locationName}`,
        reason: asg.reason,
        status: asg.isCurrent ? 'ACTIVE' : 'COMPLETED',
        isCurrent: asg.isCurrent,
        isTemporary: asg.assignmentType === 'TEMPORARY',
        notes: asg.notes,
        referenceId: asg.movementRequestId,
      });
    });

    // Add salary adjustments
    revisions.forEach((rev) => {
      timeline.push({
        id: rev.id,
        date: rev.effectiveDate,
        type: 'SALARY_REVISION',
        title: `Salary Revision: ${rev.revisionType}`,
        fromValue: `PKR ${Number(rev.previousGross).toLocaleString()}`,
        toValue: `PKR ${Number(rev.newGross).toLocaleString()}`,
        reason: rev.reason,
        status: rev.status,
        isCurrent: false,
        referenceId: rev.revisionNumber,
      });
    });

    // Sort timeline descending by date
    timeline.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    res.json({
      employee: emp,
      timeline,
      currentAssignment: assignments.find((a) => a.isCurrent),
    });
  } catch (err: any) {
    console.error('Error fetching career history:', err);
    res.status(500).json({ error: err.message });
  }
});

// ============================================================================
// 5. SUCCESSION PLANNING (Critical Positions & Successor Candidates)
// ============================================================================

// List critical positions
movementRouter.get('/succession/critical-positions', async (req: Request, res: Response) => {
  try {
    const { companyId } = req.query;
    if (!companyId) {
      return res.status(400).json({ error: 'Company ID is required' });
    }

    const positions = await db
      .select({
        id: successionCriticalPositions.id,
        companyId: successionCriticalPositions.companyId,
        positionId: successionCriticalPositions.positionId,
        positionTitle: jobPositions.positionTitle,
        positionCode: jobPositions.positionCode,
        locationId: successionCriticalPositions.locationId,
        locationName: locations.locationName,
        departmentId: successionCriticalPositions.departmentId,
        departmentName: departments.departmentName,
        criticalityLevel: successionCriticalPositions.criticalityLevel,
        businessImpact: successionCriticalPositions.businessImpact,
        vacancyRisk: successionCriticalPositions.vacancyRisk,
        replacementDifficulty: successionCriticalPositions.replacementDifficulty,
        requiredExperienceYears: successionCriticalPositions.requiredExperienceYears,
        keyCompetencies: successionCriticalPositions.keyCompetencies,
        impactDescription: successionCriticalPositions.impactDescription,
        status: successionCriticalPositions.status,
        reviewDate: successionCriticalPositions.reviewDate,
        createdAt: successionCriticalPositions.createdAt,
        updatedAt: successionCriticalPositions.updatedAt,
      })
      .from(successionCriticalPositions)
      .innerJoin(jobPositions, eq(successionCriticalPositions.positionId, jobPositions.id))
      .leftJoin(locations, eq(successionCriticalPositions.locationId, locations.id))
      .leftJoin(departments, eq(successionCriticalPositions.departmentId, departments.id))
      .where(eq(successionCriticalPositions.companyId, String(companyId)))
      .orderBy(desc(successionCriticalPositions.criticalityLevel));

    // For each critical position, find successor count
    const enriched = await Promise.all(
      positions.map(async (p) => {
        const [candCount] = await db
          .select({
            total: count(successionCandidates.id),
            readyNow: sql<number>`COUNT(CASE WHEN ${successionCandidates.readinessLevel} = 'READY_NOW' THEN 1 END)`,
          })
          .from(successionCandidates)
          .where(eq(successionCandidates.criticalPositionId, p.id));

        // Find current position holder
        const [holder] = await db
          .select({
            holderId: employees.id,
            holderName: employees.fullName,
          })
          .from(employees)
          .where(and(eq(employees.positionId, p.positionId), eq(employees.status, 'ACTIVE')))
          .limit(1);

        return {
          ...p,
          successorCount: Number(candCount?.total || 0),
          readyNowCount: Number(candCount?.readyNow || 0),
          currentHolderName: holder?.holderName || 'Vacant / Unassigned',
          currentHolderId: holder?.holderId || null,
        };
      })
    );

    res.json(enriched);
  } catch (err: any) {
    console.error('Error fetching critical positions:', err);
    res.status(500).json({ error: err.message });
  }
});

// Create critical position
movementRouter.post('/succession/critical-positions', async (req: Request, res: Response) => {
  try {
    const body = req.body;
    const { companyId, positionId, criticalityLevel, businessImpact, vacancyRisk } = body;

    if (!companyId || !positionId) {
      return res.status(400).json({ error: 'Company ID and Position ID are required' });
    }

    const [created] = await db
      .insert(successionCriticalPositions)
      .values({
        companyId,
        positionId,
        locationId: body.locationId || null,
        departmentId: body.departmentId || null,
        criticalityLevel: criticalityLevel || 'HIGH',
        businessImpact: businessImpact || 'SEVERE',
        vacancyRisk: vacancyRisk || 'MEDIUM',
        replacementDifficulty: body.replacementDifficulty || 'DIFFICULT',
        requiredExperienceYears: body.requiredExperienceYears || 5,
        keyCompetencies: body.keyCompetencies || null,
        impactDescription: body.impactDescription || null,
        status: body.status || 'ACTIVE',
        reviewDate: body.reviewDate || null,
        createdBy: (req as any).dbUser?.id || null,
      })
      .returning();

    res.status(201).json(created);
  } catch (err: any) {
    console.error('Error creating critical position:', err);
    res.status(500).json({ error: err.message });
  }
});

// List successor candidates
movementRouter.get('/succession/candidates', async (req: Request, res: Response) => {
  try {
    const { criticalPositionId, companyId } = req.query;

    const conditions = [];
    if (criticalPositionId) {
      conditions.push(eq(successionCandidates.criticalPositionId, String(criticalPositionId)));
    }

    const candidates = await db
      .select({
        id: successionCandidates.id,
        criticalPositionId: successionCandidates.criticalPositionId,
        criticalPositionTitle: jobPositions.positionTitle,
        candidateEmployeeId: successionCandidates.candidateEmployeeId,
        candidateName: employees.fullName,
        candidateCode: employees.employeeId,
        candidateDepartment: departments.departmentName,
        candidateDesignation: designations.designationName,
        candidateGrade: grades.gradeName,
        candidateAvatar: employees.profilePhotoUrl,
        readinessLevel: successionCandidates.readinessLevel,
        readinessTargetDate: successionCandidates.readinessTargetDate,
        strengths: successionCandidates.strengths,
        competencyGaps: successionCandidates.competencyGaps,
        developmentPlan: successionCandidates.developmentPlan,
        idpId: successionCandidates.idpId,
        riskLevel: successionCandidates.riskLevel,
        emergencySuccessor: successionCandidates.emergencySuccessor,
        status: successionCandidates.status,
        hrRemarks: successionCandidates.hrRemarks,
        assessedBy: successionCandidates.assessedBy,
        assessedByName: sql<string>`CONCAT(${users.firstName}, ' ', ${users.lastName})`,
        assessedAt: successionCandidates.assessedAt,
        createdAt: successionCandidates.createdAt,
      })
      .from(successionCandidates)
      .innerJoin(
        successionCriticalPositions,
        eq(successionCandidates.criticalPositionId, successionCriticalPositions.id)
      )
      .innerJoin(jobPositions, eq(successionCriticalPositions.positionId, jobPositions.id))
      .innerJoin(employees, eq(successionCandidates.candidateEmployeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(grades, eq(employees.gradeId, grades.id))
      .leftJoin(users, eq(successionCandidates.assessedBy, users.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(asc(successionCandidates.readinessLevel));

    res.json(candidates);
  } catch (err: any) {
    console.error('Error fetching succession candidates:', err);
    res.status(500).json({ error: err.message });
  }
});

// Add successor candidate
movementRouter.post('/succession/candidates', async (req: Request, res: Response) => {
  try {
    const body = req.body;
    const { criticalPositionId, candidateEmployeeId, readinessLevel } = body;

    if (!criticalPositionId || !candidateEmployeeId) {
      return res.status(400).json({ error: 'Critical Position ID and Candidate Employee ID are required' });
    }

    const [created] = await db
      .insert(successionCandidates)
      .values({
        criticalPositionId,
        candidateEmployeeId,
        readinessLevel: readinessLevel || 'READY_1_YEAR',
        readinessTargetDate: body.readinessTargetDate || null,
        strengths: body.strengths || null,
        competencyGaps: body.competencyGaps || null,
        developmentPlan: body.developmentPlan || null,
        idpId: body.idpId || null,
        riskLevel: body.riskLevel || 'LOW',
        emergencySuccessor: Boolean(body.emergencySuccessor),
        status: body.status || 'ACTIVE',
        hrRemarks: body.hrRemarks || null,
        assessedBy: (req as any).dbUser?.id || null,
        assessedAt: new Date(),
      })
      .returning();

    res.status(201).json(created);
  } catch (err: any) {
    console.error('Error adding successor candidate:', err);
    res.status(500).json({ error: err.message });
  }
});

// ============================================================================
// 6. MOVEMENT SETTINGS
// ============================================================================
movementRouter.get('/settings', async (req: Request, res: Response) => {
  try {
    const { companyId } = req.query;
    if (!companyId) {
      return res.status(400).json({ error: 'Company ID is required' });
    }

    let [settings] = await db
      .select()
      .from(movementSettings)
      .where(eq(movementSettings.companyId, String(companyId)));

    if (!settings) {
      // Create defaults
      [settings] = await db
        .insert(movementSettings)
        .values({
          companyId: String(companyId),
          requireHodApproval: true,
          requireHrApproval: true,
          requireManagementApprovalForPromotions: true,
          allowSelfRequest: false,
          maxTemporaryAssignmentMonths: 6,
          autoExpireTemporaryAssignments: true,
          defaultHandoverDays: 14,
        })
        .onConflictDoNothing()
        .returning();
    }

    res.json(settings);
  } catch (err: any) {
    console.error('Error fetching movement settings:', err);
    res.status(500).json({ error: err.message });
  }
});

movementRouter.put('/settings', async (req: Request, res: Response) => {
  try {
    const { companyId, ...fields } = req.body;
    if (!companyId) {
      return res.status(400).json({ error: 'Company ID is required' });
    }

    const [updated] = await db
      .insert(movementSettings)
      .values({
        companyId,
        ...fields,
        updatedAt: new Date(),
        updatedBy: (req as any).dbUser?.id || null,
      })
      .onConflictDoUpdate({
        target: [movementSettings.companyId],
        set: {
          ...fields,
          updatedAt: new Date(),
          updatedBy: (req as any).dbUser?.id || null,
        },
      })
      .returning();

    res.json(updated);
  } catch (err: any) {
    console.error('Error updating movement settings:', err);
    res.status(500).json({ error: err.message });
  }
});

// ============================================================================
// 7. DEMO DATA SEEDING (Comprehensive Phase 10 Scenario)
// ============================================================================
movementRouter.post('/seed-demo', async (_req: Request, res: Response) => {
  return res.status(410).json({ error: 'Seed demo endpoints have been permanently decommissioned.' });
  try {
    const { companyId } = req.body;
    if (!companyId) {
      return res.status(400).json({ error: 'Company ID is required' });
    }

    // Fetch existing company employees, departments, locations, positions, designations, grades
    const compEmployees = await db.select().from(employees).where(eq(employees.companyId, companyId)).limit(6);
    const compDepts = await db.select().from(departments).where(eq(departments.companyId, companyId));
    const compLocs = await db.select().from(locations).where(eq(locations.companyId, companyId));
    const compPositions = await db.select().from(jobPositions).where(eq(jobPositions.companyId, companyId));
    const compDesigs = await db.select().from(designations).where(eq(designations.companyId, companyId));
    const compGrades = await db.select().from(grades).where(eq(grades.companyId, companyId));

    if (compEmployees.length < 2) {
      return res.status(400).json({ error: 'Company needs at least 2 employees to seed movement demo' });
    }

    const emp1 = compEmployees[0];
    const emp2 = compEmployees[1];
    const emp3 = compEmployees[2] || emp1;

    const dept1 = compDepts[0];
    const dept2 = compDepts[1] || dept1;
    const loc1 = compLocs[0];
    const loc2 = compLocs[1] || loc1;
    const desig1 = compDesigs[0];
    const desig2 = compDesigs[1] || desig1;
    const grade1 = compGrades[0];
    const grade2 = compGrades[1] || grade1;
    const pos1 = compPositions[0];
    const pos2 = compPositions[1] || pos1;

    // 1. Seed Movement Requests
    await db
      .insert(employeeMovementRequests)
      .values([
        {
          companyId,
          requestNumber: 'MOV-2026-0001',
          employeeId: emp1.id,
          movementType: 'PROMOTION',
          currentLocationId: emp1.locationId,
          proposedLocationId: emp1.locationId,
          currentDepartmentId: emp1.departmentId,
          proposedDepartmentId: dept2.id,
          currentDesignationId: emp1.designationId,
          proposedDesignationId: desig2.id,
          currentGradeId: emp1.gradeId,
          proposedGradeId: grade2.id,
          currentPositionId: emp1.positionId,
          proposedPositionId: pos2.id,
          currentBasicSalary: '140000.00',
          currentGrossSalary: '200000.00',
          proposedBasicSalary: '175000.00',
          proposedGrossSalary: '250000.00',
          effectiveDate: '2026-11-01',
          reason: 'Annual Performance Appraisal Promotion to Lead Architect',
          justification: 'Exceeded all Q3 & Q4 delivery milestones with outstanding 4.85 review rating.',
          performanceScore: '4.85',
          performanceRating: 'Outstanding',
          status: 'APPROVAL_PENDING',
          currentApproverLevel: 2,
        },
        {
          companyId,
          requestNumber: 'MOV-2026-0002',
          employeeId: emp2.id,
          movementType: 'PLANT_TRANSFER',
          currentLocationId: loc1.id,
          proposedLocationId: loc2.id,
          currentDepartmentId: emp2.departmentId,
          proposedDepartmentId: dept1.id,
          currentDesignationId: emp2.designationId,
          proposedDesignationId: emp2.designationId,
          currentGradeId: emp2.gradeId,
          proposedGradeId: emp2.gradeId,
          effectiveDate: '2026-11-15',
          reason: 'Relocation to Sheikhupura Manufacturing Plant',
          justification: 'Plant capacity expansion requires specialized on-site quality engineering leadership.',
          status: 'APPROVED',
          currentApproverLevel: 3,
        },
        {
          companyId,
          requestNumber: 'MOV-2026-0003',
          employeeId: emp3.id,
          movementType: 'TEMPORARY_ASSIGNMENT',
          currentLocationId: emp3.locationId,
          proposedLocationId: emp3.locationId,
          currentDepartmentId: emp3.departmentId,
          proposedDepartmentId: dept2.id,
          currentDesignationId: emp3.designationId,
          proposedDesignationId: desig2.id,
          isTemporary: true,
          temporaryStartDate: '2026-11-01',
          temporaryEndDate: '2027-04-30',
          temporaryPurpose: 'Acting Head of Operations during special enterprise modernization rollout.',
          effectiveDate: '2026-11-01',
          reason: 'Acting Operations Head Appointment',
          status: 'SUBMITTED',
          currentApproverLevel: 1,
        },
      ])
      .onConflictDoNothing();

    // 2. Seed Critical Positions for Succession
    if (pos1) {
      const [crit1] = await db
        .insert(successionCriticalPositions)
        .values({
          companyId,
          positionId: pos1.id,
          locationId: loc1.id,
          departmentId: dept1.id,
          criticalityLevel: 'CRITICAL',
          businessImpact: 'SEVERE',
          vacancyRisk: 'HIGH',
          replacementDifficulty: 'HARD_TO_FILL',
          requiredExperienceYears: 8,
          keyCompetencies: 'High-Scale Systems, Executive Leadership, Incident Response',
          impactDescription: 'Direct revenue impact on plant manufacturing line continuous operation.',
          status: 'ACTIVE',
        })
        .onConflictDoNothing()
        .returning();

      if (crit1 && emp2) {
        await db
          .insert(successionCandidates)
          .values({
            criticalPositionId: crit1.id,
            candidateEmployeeId: emp2.id,
            readinessLevel: 'READY_NOW',
            readinessTargetDate: '2026-12-01',
            strengths: 'Proven team management, strong ISO quality background, deep plant domain expertise.',
            competencyGaps: 'Needs advanced executive crisis leadership training.',
            riskLevel: 'LOW',
            emergencySuccessor: true,
            status: 'ACTIVE',
          })
          .onConflictDoNothing();
      }
    }

    res.json({ message: 'Phase 10 demo movement & succession data successfully seeded' });
  } catch (err: any) {
    console.error('Error seeding movement demo:', err);
    res.status(500).json({ error: err.message });
  }
});
