import { Router, type Response } from 'express';
import { and, desc, eq, gte, ilike, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  employees,
  employeeAssignments,
  companies,
  departments,
  sections,
  designations,
  jobPositions,
  grades,
  locations,
  shifts,
  users,
  dailyAttendance,
  attendancePunches,
  attendanceRegularizations,
  attendanceAdjustments,
  attendanceOvertimeRecords,
  leaveApplications,
  leaveApprovalHistory,
  leaveTypes,
  leaveEntitlements,
  leaveYears,
  performanceReviews,
  performanceGoals,
  employeePerformanceKras,
  performanceCycles,
  performanceTemplates,
  manpowerRequisitions,
  requisitionApprovals,
  trainingRequests,
  trainingPrograms,
  trainingNeeds,
  disciplineCases,
  disciplineMisconductCategories,
  managerDelegations,
  notifications,
  auditLogs,
  employmentTypes,
  resignationRequests,
  separationCases,
  separationCaseHistory,
} from '../db/schema.ts';
import { type AuthRequest } from '../middleware/auth.ts';
import { logAudit } from '../middleware/audit.ts';
import { processEmployeeDailyAttendance } from './attendanceEngine.ts';
import { TeamAvailabilityService } from './services/teamAvailabilityService.ts';
import { checkAttendanceConflict } from './leaveRoutes.ts';
import {
  applyApprovedLeaveEffectsInTx,
  releasePendingLeaveHold,
} from './services/leaveBalanceService.ts';

export const mssRouter = Router();

// ============================================================================
// HELPER: Resolve authenticated Manager Employee & Authorized Team Scope
// ============================================================================
export interface ManagerScope {
  managerEmployee: typeof employees.$inferSelect;
  teamEmployeeIds: string[];
  directReportIds: string[];
  hodDepartmentIds: string[];
  sectionHeadIds: string[];
  delegatedManagerIds: string[];
  isSuperAdminOrHr: boolean;
}

export async function resolveManagerScope(req: AuthRequest): Promise<ManagerScope | null> {
  const asManagerId =
    (req.query.asManagerId as string) ||
    (req.headers['x-mss-manager-id'] as string) ||
    (req.query.asEmployeeId as string);

  let managerEmp: typeof employees.$inferSelect | null = null;

  const isSuperAdminOrSysAdmin = Boolean(
    req.dbUser?.isSuperAdmin ||
    (req.effectiveAccess?.roles || []).some(
      (r: any) => r.roleCode === 'SUPER_ADMIN' || r.roleCode === 'SYS_ADMIN'
    )
  );

  // 1. If impersonation/switcher requested (ONLY allowed for SUPER_ADMIN or SYS_ADMIN)
  if (asManagerId && isSuperAdminOrSysAdmin) {
    const [emp] = await db
      .select()
      .from(employees)
      .where(or(eq(employees.id, asManagerId), eq(employees.employeeId, asManagerId)))
      .limit(1);
    if (emp) managerEmp = emp;
  }

  // 2. Try matching by logged-in user id or explicit employeeId link
  if (!managerEmp && req.dbUser) {
    if (req.dbUser.employeeId) {
      const [empById] = await db
        .select()
        .from(employees)
        .where(or(eq(employees.id, req.dbUser.employeeId), eq(employees.employeeId, req.dbUser.employeeId)))
        .limit(1);
      if (empById) managerEmp = empById;
    }

    // Direct database query on users table to ensure linked employee is resolved even if session cache was old
    if (!managerEmp && req.dbUser.id) {
      const [userRec] = await db
        .select({ employeeId: users.employeeId })
        .from(users)
        .where(eq(users.id, req.dbUser.id))
        .limit(1);
      if (userRec?.employeeId) {
        const [empByDb] = await db
          .select()
          .from(employees)
          .where(or(eq(employees.id, userRec.employeeId), eq(employees.employeeId, userRec.employeeId)))
          .limit(1);
        if (empByDb) managerEmp = empByDb;
      }
    }

    if (!managerEmp && req.dbUser.id) {
      const [empByUser] = await db
        .select()
        .from(employees)
        .where(eq(employees.userId, req.dbUser.id))
        .limit(1);
      if (empByUser) managerEmp = empByUser;
    }
  }

  // 3. Try matching by email
  if (!managerEmp && req.dbUser?.email) {
    const [empByEmail] = await db
      .select()
      .from(employees)
      .where(
        or(
          ilike(employees.officialEmail, req.dbUser.email),
          ilike(employees.personalEmail, req.dbUser.email)
        )
      )
      .limit(1);
    if (empByEmail) managerEmp = empByEmail;
  }

  // 4. Default fallback: ONLY for Super Admin testing if no employee matched
  if (!managerEmp && isSuperAdminOrSysAdmin) {
    const supervisors = await db
      .select({ reportingToEmployeeId: employees.reportingToEmployeeId })
      .from(employees)
      .where(sql`${employees.reportingToEmployeeId} IS NOT NULL`)
      .groupBy(employees.reportingToEmployeeId)
      .limit(1);

    if (supervisors.length > 0 && supervisors[0].reportingToEmployeeId) {
      const [sup] = await db
        .select()
        .from(employees)
        .where(eq(employees.id, supervisors[0].reportingToEmployeeId))
        .limit(1);
      if (sup) managerEmp = sup;
    }

    if (!managerEmp) {
      const [firstActive] = await db
        .select()
        .from(employees)
        .where(eq(employees.status, 'ACTIVE'))
        .orderBy(employees.employeeId)
        .limit(1);
      managerEmp = firstActive || null;
    }
  }

  if (!managerEmp) return null;

  const managerId = managerEmp.id;
  const isSuperAdminOrHr = Boolean(req.dbUser?.isSuperAdmin);

  // A. Direct Reports
  const directReports = await db
    .select({ id: employees.id })
    .from(employees)
    .where(eq(employees.reportingToEmployeeId, managerId));
  const directReportIds = directReports.map((d) => d.id);

  // B. Department Head (HOD) departments
  const hodDepts = await db
    .select({ id: departments.id })
    .from(departments)
    .where(eq(departments.departmentHeadEmployeeId, managerId));
  const hodDepartmentIds = hodDepts.map((d) => d.id);

  let deptMemberIds: string[] = [];
  if (hodDepartmentIds.length > 0) {
    const deptMembers = await db
      .select({ id: employees.id })
      .from(employees)
      .where(inArray(employees.departmentId, hodDepartmentIds));
    deptMemberIds = deptMembers.map((m) => m.id);
  }

  // C. Section Head sections
  const secHeads = await db
    .select({ id: sections.id })
    .from(sections)
    .where(eq(sections.sectionHeadEmployeeId, managerId));
  const sectionHeadIds = secHeads.map((s) => s.id);

  let sectionMemberIds: string[] = [];
  if (sectionHeadIds.length > 0) {
    const secMembers = await db
      .select({ id: employees.id })
      .from(employees)
      .where(inArray(employees.sectionId, sectionHeadIds));
    sectionMemberIds = secMembers.map((m) => m.id);
  }

  // D. Active Delegated Approvals (where current manager is the delegate)
  const todayStr = new Date().toISOString().split('T')[0];
  const activeDelegations = await db
    .select()
    .from(managerDelegations)
    .where(
      and(
        eq(managerDelegations.delegateEmployeeId, managerId),
        eq(managerDelegations.status, 'ACTIVE'),
        lte(managerDelegations.startDate, todayStr),
        gte(managerDelegations.endDate, todayStr)
      )
    );

  const delegatedManagerIds = activeDelegations.map((d) => d.delegatorEmployeeId);
  let delegatedMemberIds: string[] = [];
  if (delegatedManagerIds.length > 0) {
    const delegatedReports = await db
      .select({ id: employees.id })
      .from(employees)
      .where(inArray(employees.reportingToEmployeeId, delegatedManagerIds));
    delegatedMemberIds = delegatedReports.map((d) => d.id);
  }

  // Aggregate unique team member IDs (excluding manager themselves from team approvals)
  const allTeamIdsSet = new Set<string>([
    ...directReportIds,
    ...deptMemberIds,
    ...sectionMemberIds,
    ...delegatedMemberIds,
  ]);
  allTeamIdsSet.delete(managerId); // Self cannot be in team approvals

  return {
    managerEmployee: managerEmp,
    teamEmployeeIds: Array.from(allTeamIdsSet),
    directReportIds,
    hodDepartmentIds,
    sectionHeadIds,
    delegatedManagerIds,
    isSuperAdminOrHr,
  };
}

// ============================================================================
// 1. MSS IDENTITY & PERSONA SWITCHER
// ============================================================================

// List managers/supervisors/HODs for the switcher dropdown (SUPER_ADMIN / SYS_ADMIN only)
mssRouter.get('/managers-list', async (req: AuthRequest, res: Response) => {
  try {
    const isSuperAdminOrSysAdmin = Boolean(
      req.dbUser?.isSuperAdmin ||
      (req.effectiveAccess?.roles || []).some(
        (r: any) => r.roleCode === 'SUPER_ADMIN' || r.roleCode === 'SYS_ADMIN'
      )
    );

    if (!isSuperAdminOrSysAdmin) {
      return res.json([]);
    }

    const allEmployees = await db
      .select({
        id: employees.id,
        employeeId: employees.employeeId,
        fullName: employees.fullName,
        officialEmail: employees.officialEmail,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
        locationName: locations.locationName,
      })
      .from(employees)
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(locations, eq(employees.locationId, locations.id))
      .where(eq(employees.status, 'ACTIVE'))
      .orderBy(employees.fullName);

    // Count direct reports per employee
    const directCounts = await db
      .select({
        reportingToEmployeeId: employees.reportingToEmployeeId,
        count: sql<number>`count(*)`,
      })
      .from(employees)
      .where(and(eq(employees.status, 'ACTIVE'), sql`${employees.reportingToEmployeeId} IS NOT NULL`))
      .groupBy(employees.reportingToEmployeeId);

    const reportCountMap = new Map(directCounts.map((d) => [d.reportingToEmployeeId, Number(d.count)]));

    // Get HOD department IDs
    const hodDepts = await db
      .select({
        deptHeadId: departments.departmentHeadEmployeeId,
        departmentName: departments.departmentName,
      })
      .from(departments)
      .where(sql`${departments.departmentHeadEmployeeId} IS NOT NULL`);

    const hodMap = new Map<string, string[]>();
    for (const h of hodDepts) {
      if (h.deptHeadId) {
        const cur = hodMap.get(h.deptHeadId) || [];
        cur.push(h.departmentName);
        hodMap.set(h.deptHeadId, cur);
      }
    }

    const managers = allEmployees
      .map((e) => {
        const reports = reportCountMap.get(e.id) || 0;
        const depts = hodMap.get(e.id) || [];
        return {
          ...e,
          directReportCount: reports,
          isHod: depts.length > 0,
          hodDepartments: depts,
          roleLabel: depts.length > 0 ? `HOD (${depts.join(', ')})` : reports > 0 ? `Manager (${reports} reports)` : 'Supervisor / Team Member',
        };
      })
      .filter((m) => m.isHod || m.directReportCount > 0);

    // Prioritize actual managers/HODs at the top
    managers.sort((a, b) => b.directReportCount - a.directReportCount);

    res.json(managers);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch managers list' });
  }
});

// Get current manager scope and active profile
mssRouter.get('/profile', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) {
      return res.status(404).json({ error: 'Manager profile could not be resolved' });
    }

    // Enrich manager details
    const [enriched] = await db
      .select({
        id: employees.id,
        employeeId: employees.employeeId,
        fullName: employees.fullName,
        officialEmail: employees.officialEmail,
        mobileNumber: employees.mobileNumber,
        departmentId: employees.departmentId,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
        locationName: locations.locationName,
        companyId: employees.companyId,
        companyName: companies.companyName,
      })
      .from(employees)
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(locations, eq(employees.locationId, locations.id))
      .leftJoin(companies, eq(employees.companyId, companies.id))
      .where(eq(employees.id, scope.managerEmployee.id))
      .limit(1);

    res.json({
      manager: enriched || scope.managerEmployee,
      scope: {
        teamCount: scope.teamEmployeeIds.length,
        directReportsCount: scope.directReportIds.length,
        hodDepartmentsCount: scope.hodDepartmentIds.length,
        delegatedManagersCount: scope.delegatedManagerIds.length,
        teamEmployeeIds: scope.teamEmployeeIds,
      },
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch manager profile' });
  }
});

// ============================================================================
// 2. MY TEAM DASHBOARD (Section 5)
// ============================================================================
mssRouter.get('/dashboard', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const todayStr = new Date().toISOString().split('T')[0];
    const teamIds = scope.teamEmployeeIds;

    // If no team members yet, return clean empty dashboard structure
    if (teamIds.length === 0) {
      return res.json({
        teamOverview: {
          totalTeam: 0,
          activeCount: 0,
          probationCount: 0,
          confirmedCount: 0,
          onLeaveCount: 0,
          presentToday: 0,
          absentToday: 0,
          lateToday: 0,
          missingPunchToday: 0,
          overtimeHoursToday: '0.00',
          newJoinersCount: 0,
          expiringContractsCount: 0,
        },
        pendingApprovals: {
          leaves: 0,
          regularizations: 0,
          overtimes: 0,
          performanceReviews: 0,
          trainingRequests: 0,
          requisitions: 0,
          disciplinaryRecommendations: 0,
          totalPending: 0,
        },
        attendanceToday: [],
        recentRequests: [],
        upcomingEvents: [],
      });
    }

    // A. Team Overview Counts
    const teamEmps = await db
      .select({
        id: employees.id,
        employmentStatus: employees.employmentStatus,
        status: employees.status,
        joiningDate: employees.joiningDate,
        confirmationStatus: employees.confirmationStatus,
      })
      .from(employees)
      .where(inArray(employees.id, teamIds));

    const totalTeam = teamEmps.length;
    const activeCount = teamEmps.filter((e) => e.status === 'ACTIVE').length;
    const probationCount = teamEmps.filter((e) => e.employmentStatus === 'PROBATION' || e.confirmationStatus === 'PROBATION').length;
    const confirmedCount = teamEmps.filter((e) => e.employmentStatus === 'CONFIRMED' || e.confirmationStatus === 'CONFIRMED').length;

    // New joiners in past 30 days
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const newJoinersCount = teamEmps.filter((e) => e.joiningDate >= thirtyDaysAgo).length;

    // B. Today's Attendance for Team
    const todayAtt = await db
      .select({
        id: dailyAttendance.id,
        employeeId: dailyAttendance.employeeId,
        status: dailyAttendance.attendanceStatus,
        lateMinutes: dailyAttendance.lateMinutes,
        firstIn: dailyAttendance.actualIn,
        lastOut: dailyAttendance.actualOut,
        isMissingPunch: sql<boolean>`CASE WHEN ${dailyAttendance.attendanceStatus} = 'MISSING_PUNCH' OR (${dailyAttendance.actualIn} IS NOT NULL AND ${dailyAttendance.actualOut} IS NULL) THEN TRUE ELSE FALSE END`,
        overtimeMinutes: dailyAttendance.overtimeMinutes,
        fullName: employees.fullName,
        employeeCode: employees.employeeId,
        designationName: designations.designationName,
        departmentName: departments.departmentName,
      })
      .from(dailyAttendance)
      .innerJoin(employees, eq(dailyAttendance.employeeId, employees.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(and(eq(dailyAttendance.attendanceDate, todayStr), inArray(dailyAttendance.employeeId, teamIds)));

    const presentToday = todayAtt.filter((a) => ['PRESENT', 'LATE', 'HALF_DAY'].includes(a.status)).length;
    const lateToday = todayAtt.filter((a) => a.lateMinutes && a.lateMinutes > 0).length;
    const absentToday = todayAtt.filter((a) => ['ABSENT', 'UNEXCUSED_ABSENCE'].includes(a.status)).length;
    const onLeaveToday = todayAtt.filter((a) => ['ON_LEAVE', 'HALF_DAY_LEAVE'].includes(a.status)).length;
    const missingPunchToday = todayAtt.filter((a) => a.isMissingPunch).length;

    const totalOtMins = todayAtt.reduce((sum, a) => sum + (Number(a.overtimeMinutes) || 0), 0);
    const overtimeHoursToday = (totalOtMins / 60).toFixed(2);

    // C. Pending Approvals Counts
    const [pendingLeavesCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(leaveApplications)
      .where(and(inArray(leaveApplications.employeeId, teamIds), eq(leaveApplications.status, 'PENDING_APPROVAL')));

    const [pendingRegCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(attendanceRegularizations)
      .where(and(inArray(attendanceRegularizations.employeeId, teamIds), eq(attendanceRegularizations.status, 'SUBMITTED')));

    const [pendingOtCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(attendanceOvertimeRecords)
      .where(and(inArray(attendanceOvertimeRecords.employeeId, teamIds), inArray(attendanceOvertimeRecords.status, ['CALCULATED', 'REQUESTED'])));

    const [pendingPerfCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(performanceReviews)
      .where(and(inArray(performanceReviews.employeeId, teamIds), inArray(performanceReviews.status, ['SUPERVISOR_REVIEW', 'HOD_REVIEW'])));

    const [pendingTrainingCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(trainingRequests)
      .where(and(inArray(trainingRequests.employeeId, teamIds), inArray(trainingRequests.approvalStatus, ['SUBMITTED', 'UNDER_REVIEW', 'APPROVAL_PENDING'])));

    const [pendingReqCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(manpowerRequisitions)
      .where(and(eq(manpowerRequisitions.requestedByUserId, scope.managerEmployee.userId || '00000000-0000-0000-0000-000000000000'), inArray(manpowerRequisitions.status, ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW'])));

    const [pendingDiscCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(disciplineCases)
      .where(and(eq(disciplineCases.reportedByEmployeeId, scope.managerEmployee.id), inArray(disciplineCases.status, ['REPORTED', 'UNDER_REVIEW'])));

    const [pendingRsgCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(resignationRequests)
      .where(and(inArray(resignationRequests.employeeId, teamIds), inArray(resignationRequests.status, ['SUBMITTED', 'PENDING_MANAGER_APPROVAL'])));

    const leaves = Number(pendingLeavesCount?.count || 0);
    const regularizations = Number(pendingRegCount?.count || 0);
    const overtimes = Number(pendingOtCount?.count || 0);
    const performanceReviewsCount = Number(pendingPerfCount?.count || 0);
    const trainings = Number(pendingTrainingCount?.count || 0);
    const requisitions = Number(pendingReqCount?.count || 0);
    const disciplinary = Number(pendingDiscCount?.count || 0);
    const resignations = Number(pendingRsgCount?.count || 0);
    const totalPending = leaves + regularizations + overtimes + performanceReviewsCount + trainings + requisitions + disciplinary + resignations;

    // D. Recent Requests Preview (combining latest 5 requests)
    const recentLeaves = await db
      .select({
        id: leaveApplications.id,
        type: sql<string>`'LEAVE'`,
        title: leaveTypes.leaveName,
        employeeName: employees.fullName,
        employeeCode: employees.employeeId,
        date: leaveApplications.submittedAt,
        status: leaveApplications.status,
      })
      .from(leaveApplications)
      .innerJoin(employees, eq(leaveApplications.employeeId, employees.id))
      .innerJoin(leaveTypes, eq(leaveApplications.leaveTypeId, leaveTypes.id))
      .where(inArray(leaveApplications.employeeId, teamIds))
      .orderBy(desc(leaveApplications.submittedAt))
      .limit(5);

    res.json({
      teamOverview: {
        totalTeam,
        activeCount,
        probationCount,
        confirmedCount,
        onLeaveCount: onLeaveToday,
        presentToday,
        absentToday,
        lateToday,
        missingPunchToday,
        overtimeHoursToday,
        newJoinersCount,
        expiringContractsCount: 0,
      },
      pendingApprovals: {
        leaves,
        regularizations,
        overtimes,
        performanceReviews: performanceReviewsCount,
        trainingRequests: trainings,
        requisitions,
        disciplinaryRecommendations: disciplinary,
        resignations,
        totalPending,
      },
      attendanceToday: todayAtt.slice(0, 10),
      recentRequests: recentLeaves,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to load manager dashboard' });
  }
});

// ============================================================================
// 3. TEAM DIRECTORY (Section 6)
// ============================================================================
mssRouter.get('/team', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const search = req.query.search as string;
    const departmentId = req.query.departmentId as string;
    const sectionId = req.query.sectionId as string;
    const status = req.query.status as string;

    const teamIds = scope.teamEmployeeIds;
    if (teamIds.length === 0) return res.json([]);

    let query = db
      .select({
        id: employees.id,
        employeeId: employees.employeeId,
        firstName: employees.firstName,
        lastName: employees.lastName,
        fullName: employees.fullName,
        gender: employees.gender,
        officialEmail: employees.officialEmail,
        mobileNumber: employees.mobileNumber,
        joiningDate: employees.joiningDate,
        employmentStatus: employees.employmentStatus,
        status: employees.status,
        isOvertimeEligible: employees.isOvertimeEligible,
        companyId: employees.companyId,
        companyName: companies.companyName,
        locationId: employees.locationId,
        locationName: locations.locationName,
        departmentId: employees.departmentId,
        departmentName: departments.departmentName,
        sectionId: employees.sectionId,
        sectionName: sections.sectionName,
        designationId: employees.designationId,
        designationName: designations.designationName,
        positionTitle: jobPositions.positionTitle,
        gradeName: grades.gradeName,
        shiftName: shifts.shiftName,
        reportingToEmployeeId: employees.reportingToEmployeeId,
      })
      .from(employees)
      .leftJoin(companies, eq(employees.companyId, companies.id))
      .leftJoin(locations, eq(employees.locationId, locations.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(sections, eq(employees.sectionId, sections.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(jobPositions, eq(employees.positionId, jobPositions.id))
      .leftJoin(grades, eq(employees.gradeId, grades.id))
      .leftJoin(shifts, eq(employees.shiftId, shifts.id));

    const conditions = [inArray(employees.id, teamIds)];

    if (departmentId) conditions.push(eq(employees.departmentId, departmentId));
    if (sectionId) conditions.push(eq(employees.sectionId, sectionId));
    if (status) conditions.push(eq(employees.employmentStatus, status));
    if (search && search.trim()) {
      const term = `%${search.trim()}%`;
      const searchCond = or(
        ilike(employees.fullName, term),
        ilike(employees.employeeId, term),
        ilike(employees.officialEmail, term),
        ilike(designations.designationName, term)
      );
      if (searchCond) conditions.push(searchCond);
    }

    const list = await query.where(and(...conditions)).orderBy(employees.fullName);

    // Filter out confidential financial/medical information per Section 6
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch team directory' });
  }
});

// Drill-down into permitted employee overview profile
mssRouter.get('/team/:id', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const { id } = req.params;

    // Security check: ID must belong to authorized team
    if (!scope.teamEmployeeIds.includes(id) && !scope.isSuperAdminOrHr) {
      return res.status(403).json({ error: 'Access denied: Employee is not within your authorized team scope' });
    }

    const [emp] = await db
      .select({
        id: employees.id,
        employeeId: employees.employeeId,
        fullName: employees.fullName,
        fatherName: employees.fatherName,
        gender: employees.gender,
        officialEmail: employees.officialEmail,
        mobileNumber: employees.mobileNumber,
        joiningDate: employees.joiningDate,
        confirmationDate: employees.confirmationDate,
        confirmationStatus: employees.confirmationStatus,
        employmentStatus: employees.employmentStatus,
        status: employees.status,
        isOvertimeEligible: employees.isOvertimeEligible,
        companyName: companies.companyName,
        locationName: locations.locationName,
        departmentName: departments.departmentName,
        sectionName: sections.sectionName,
        designationName: designations.designationName,
        positionTitle: jobPositions.positionTitle,
        gradeName: grades.gradeName,
        shiftName: shifts.shiftName,
        employmentTypeName: employmentTypes.typeName,
      })
      .from(employees)
      .leftJoin(companies, eq(employees.companyId, companies.id))
      .leftJoin(locations, eq(employees.locationId, locations.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(sections, eq(employees.sectionId, sections.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(jobPositions, eq(employees.positionId, jobPositions.id))
      .leftJoin(grades, eq(employees.gradeId, grades.id))
      .leftJoin(shifts, eq(employees.shiftId, shifts.id))
      .leftJoin(employmentTypes, eq(employees.employmentTypeId, employmentTypes.id))
      .where(eq(employees.id, id))
      .limit(1);

    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    // Include recent attendance summary & leave balances
    const leaveBalances = await db
      .select({
        leaveTypeId: leaveEntitlements.leaveTypeId,
        leaveTypeName: leaveTypes.leaveName,
        allocatedDays: leaveEntitlements.entitledDays,
        consumedDays: leaveEntitlements.consumed,
        balanceDays: leaveEntitlements.closingBalance,
      })
      .from(leaveEntitlements)
      .innerJoin(leaveTypes, eq(leaveEntitlements.leaveTypeId, leaveTypes.id))
      .where(eq(leaveEntitlements.employeeId, id));

    res.json({
      employee: emp,
      leaveBalances,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch team member profile' });
  }
});

// ============================================================================
// 4. TEAM ATTENDANCE (Section 7)
// ============================================================================
mssRouter.get('/attendance', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const teamIds = scope.teamEmployeeIds;
    if (teamIds.length === 0) return res.json([]);

    const date = (req.query.date as string) || new Date().toISOString().split('T')[0];
    const status = req.query.status as string;
    const search = req.query.search as string;

    const conditions = [
      eq(dailyAttendance.attendanceDate, date),
      inArray(dailyAttendance.employeeId, teamIds),
    ];

    if (status) conditions.push(eq(dailyAttendance.attendanceStatus, status));

    let query = db
      .select({
        id: dailyAttendance.id,
        employeeId: dailyAttendance.employeeId,
        attendanceDate: dailyAttendance.attendanceDate,
        shiftId: dailyAttendance.shiftId,
        shiftName: shifts.shiftName,
        shiftStartTime: shifts.startTime,
        shiftEndTime: shifts.endTime,
        firstIn: dailyAttendance.actualIn,
        lastOut: dailyAttendance.actualOut,
        status: dailyAttendance.attendanceStatus,
        lateMinutes: dailyAttendance.lateMinutes,
        earlyDepartureMinutes: dailyAttendance.earlyDepartureMinutes,
        workedHours: dailyAttendance.workedHours,
        overtimeMinutes: dailyAttendance.overtimeMinutes,
        isMissingPunch: sql<boolean>`CASE WHEN ${dailyAttendance.attendanceStatus} = 'MISSING_PUNCH' OR (${dailyAttendance.actualIn} IS NOT NULL AND ${dailyAttendance.actualOut} IS NULL) THEN TRUE ELSE FALSE END`,
        isHalfDay: dailyAttendance.isHalfDay,
        remarks: dailyAttendance.remarks,
        employeeCode: employees.employeeId,
        fullName: employees.fullName,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
      })
      .from(dailyAttendance)
      .innerJoin(employees, eq(dailyAttendance.employeeId, employees.id))
      .leftJoin(shifts, eq(dailyAttendance.shiftId, shifts.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .where(and(...conditions))
      .orderBy(employees.fullName);

    const list = await query;
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch team attendance' });
  }
});

// Monthly team attendance summary
mssRouter.get('/attendance/monthly', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const teamIds = scope.teamEmployeeIds;
    if (teamIds.length === 0) return res.json({ records: [], summary: {} });

    const monthStr = (req.query.month as string) || new Date().toISOString().slice(0, 7); // YYYY-MM
    const startDate = `${monthStr}-01`;
    const endDate = `${monthStr}-31`;

    const records = await db
      .select({
        id: dailyAttendance.id,
        employeeId: dailyAttendance.employeeId,
        attendanceDate: dailyAttendance.attendanceDate,
        status: dailyAttendance.attendanceStatus,
        lateMinutes: dailyAttendance.lateMinutes,
        workedHours: dailyAttendance.workedHours,
        overtimeMinutes: dailyAttendance.overtimeMinutes,
        firstIn: dailyAttendance.actualIn,
        lastOut: dailyAttendance.actualOut,
        fullName: employees.fullName,
        employeeCode: employees.employeeId,
      })
      .from(dailyAttendance)
      .innerJoin(employees, eq(dailyAttendance.employeeId, employees.id))
      .where(
        and(
          inArray(dailyAttendance.employeeId, teamIds),
          gte(dailyAttendance.attendanceDate, startDate),
          lte(dailyAttendance.attendanceDate, endDate)
        )
      )
      .orderBy(dailyAttendance.attendanceDate);

    res.json({ records });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch monthly attendance' });
  }
});

// ============================================================================
// 5. LEAVE APPROVAL (Section 8)
// ============================================================================
mssRouter.get('/leaves/pending', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const teamIds = scope.teamEmployeeIds;
    if (teamIds.length === 0) return res.json([]);

    const list = await db
      .select({
        id: leaveApplications.id,
        applicationNumber: leaveApplications.applicationNumber,
        employeeId: leaveApplications.employeeId,
        employeeCode: employees.employeeId,
        employeeName: employees.fullName,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
        leaveTypeId: leaveApplications.leaveTypeId,
        leaveTypeName: leaveTypes.leaveName,
        fromDate: leaveApplications.fromDate,
        toDate: leaveApplications.toDate,
        totalCalendarDays: leaveApplications.totalCalendarDays,
        workingDaysDeducted: leaveApplications.workingDaysDeducted,
        isHalfDay: leaveApplications.isHalfDay,
        halfDayType: leaveApplications.halfDayType,
        reason: leaveApplications.reason,
        status: leaveApplications.status,
        submittedAt: leaveApplications.submittedAt,
        supportingDocumentUrl: leaveApplications.supportingDocumentUrl,
        supportingDocumentName: leaveApplications.supportingDocumentName,
      })
      .from(leaveApplications)
      .innerJoin(employees, eq(leaveApplications.employeeId, employees.id))
      .innerJoin(leaveTypes, eq(leaveApplications.leaveTypeId, leaveTypes.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .where(
        and(
          inArray(leaveApplications.employeeId, teamIds),
          eq(leaveApplications.status, 'PENDING_APPROVAL')
        )
      )
      .orderBy(desc(leaveApplications.submittedAt));

    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch pending leaves' });
  }
});

mssRouter.post('/leaves/:id/approve', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const { id } = req.params;
    const { remarks } = req.body || {};

    const [app] = await db
      .select()
      .from(leaveApplications)
      .where(eq(leaveApplications.id, id))
      .limit(1);

    if (!app) return res.status(404).json({ error: 'Leave application not found' });

    // Access & Self-Approval Prevention (Section 4 & 8)
    if (app.employeeId === scope.managerEmployee.id) {
      return res.status(400).json({ error: 'Security policy violation: Managers cannot approve their own leave application.' });
    }

    if (!scope.teamEmployeeIds.includes(app.employeeId) && !scope.isSuperAdminOrHr) {
      return res.status(403).json({ error: 'Unauthorized: This employee is not within your authorized team scope.' });
    }

    if (app.status !== 'PENDING_APPROVAL') {
      return res.status(400).json({ error: `Cannot approve leave application: current status is ${app.status}` });
    }

    const [lt] = await db.select().from(leaveTypes).where(eq(leaveTypes.id, app.leaveTypeId));
    const [emp] = await db.select().from(employees).where(eq(employees.id, app.employeeId));
    const [ent] = await db
      .select()
      .from(leaveEntitlements)
      .where(
        and(
          eq(leaveEntitlements.employeeId, app.employeeId),
          eq(leaveEntitlements.leaveTypeId, app.leaveTypeId),
          eq(leaveEntitlements.leaveYearId, app.leaveYearId)
        )
      );

    const workingDays = Number(app.workingDaysDeducted || 0);
    const balanceBefore = ent ? Number(ent.closingBalance || 0) : 0;

    if (lt && lt.paidOrUnpaid !== 'UNPAID' && !lt.allowNegativeBalance && balanceBefore < workingDays) {
      return res.status(400).json({
        error: `Cannot approve: Insufficient balance at approval time! Available: ${balanceBefore}, Required: ${workingDays}`,
      });
    }

    const attConflict = await checkAttendanceConflict(
      app.employeeId,
      app.fromDate,
      app.toDate,
      Boolean(app.isHalfDay)
    );
    if (attConflict.hasConflict) {
      return res.status(400).json({
        error: `Cannot approve leave: Attendance is already marked on ${attConflict.conflictDates.join(', ')}. As per standard HR rules, leave and attendance are mutually exclusive.`,
        conflictDates: attConflict.conflictDates,
      });
    }

    const now = new Date();
    const actorUserId = req.dbUser?.id || null;

    // 1. Atomically update application, entitlement, ledger, attendance, and history
    const updated = await db.transaction(async (tx) => {
      const [claimed] = await tx
        .update(leaveApplications)
        .set({
          status: 'APPROVED',
          approvalStatus: 'APPROVED',
          approvedBy: actorUserId,
          approvedAt: now,
          approvalRemarks: remarks?.trim() || 'Approved by Manager via MSS Portal',
          updatedAt: now,
        })
        .where(and(eq(leaveApplications.id, id), eq(leaveApplications.status, 'PENDING_APPROVAL')))
        .returning();

      if (!claimed) return null;

      await applyApprovedLeaveEffectsInTx(tx, {
        app: claimed,
        leaveType: lt,
        employee: emp,
        actorUserId,
      });

      await tx.insert(leaveApprovalHistory).values({
        applicationId: claimed.id,
        approverId: actorUserId,
        approverUserId: actorUserId,
        levelOrder: 1,
        levelName: 'Manager / HOD Approval',
        action: 'APPROVED',
        comments: remarks?.trim() || 'Approved via Manager Portal',
        previousStatus: 'PENDING_APPROVAL',
        newStatus: 'APPROVED',
        actionDate: now,
      });

      return claimed;
    });

    if (!updated) {
      return res.status(409).json({ error: 'Leave application was already processed by another request.' });
    }

    // 2. Log audit
    await logAudit({
      userId: req.dbUser?.id,
      action: 'APPROVE',
      module: 'Leave',
      tableName: 'leave_applications',
      recordId: id,
      previousState: app,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    // 3. Notify employee
    try {
      if (emp?.userId) {
        await db.insert(notifications).values({
          userId: emp.userId,
          title: 'Leave Application Approved',
          message: `Your leave application (${app.fromDate} to ${app.toDate}) was approved by your manager.`,
          type: 'LEAVE',
          actionUrl: '/ess/leave',
          isRead: false,
        });
      }
    } catch (e) {
      console.warn('Failed to send leave notification:', e);
    }

    res.json({ message: 'Leave application approved successfully', application: updated });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to approve leave application' });
  }
});

mssRouter.post('/leaves/:id/reject', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const { id } = req.params;
    const { remarks } = req.body || {};

    if (!remarks || !remarks.trim()) {
      return res.status(400).json({ error: 'Rejection remarks/reason are required.' });
    }

    const [app] = await db
      .select()
      .from(leaveApplications)
      .where(eq(leaveApplications.id, id))
      .limit(1);

    if (!app) return res.status(404).json({ error: 'Leave application not found' });

    if (app.employeeId === scope.managerEmployee.id) {
      return res.status(400).json({ error: 'Security policy violation: Cannot reject your own application.' });
    }

    if (!scope.teamEmployeeIds.includes(app.employeeId) && !scope.isSuperAdminOrHr) {
      return res.status(403).json({ error: 'Unauthorized: This employee is not within your authorized team scope.' });
    }

    if (app.status !== 'PENDING_APPROVAL') {
      return res.status(400).json({ error: `Cannot reject leave application: current status is ${app.status}` });
    }

    const now = new Date();
    const actorUserId = req.dbUser?.id || null;
    const workingDays = Number(app.workingDaysDeducted || 0);

    const updated = await db.transaction(async (tx) => {
      const [claimed] = await tx
        .update(leaveApplications)
        .set({
          status: 'REJECTED',
          approvalStatus: 'REJECTED',
          rejectedBy: actorUserId,
          rejectedAt: now,
          rejectionReason: remarks.trim(),
          updatedAt: now,
        })
        .where(and(eq(leaveApplications.id, id), eq(leaveApplications.status, 'PENDING_APPROVAL')))
        .returning();

      if (!claimed) return null;

      await releasePendingLeaveHold(tx, {
        employeeId: claimed.employeeId,
        leaveTypeId: claimed.leaveTypeId,
        leaveYearId: claimed.leaveYearId,
        workingDays,
      });

      await tx.insert(leaveApprovalHistory).values({
        applicationId: claimed.id,
        approverId: actorUserId,
        approverUserId: actorUserId,
        levelOrder: 1,
        levelName: 'Manager / HOD Review',
        action: 'REJECTED',
        comments: remarks.trim(),
        previousStatus: app.status,
        newStatus: 'REJECTED',
        actionDate: now,
      });

      return claimed;
    });

    if (!updated) {
      return res.status(409).json({ error: 'Leave application was already processed by another request.' });
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'REJECT',
      module: 'Leave',
      tableName: 'leave_applications',
      recordId: id,
      previousState: app,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({ message: 'Leave application rejected', application: updated });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to reject leave application' });
  }
});

// ============================================================================
// 6. ATTENDANCE REGULARIZATION APPROVAL (Section 9 & 11)
// ============================================================================
mssRouter.get('/regularizations/pending', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const teamIds = scope.teamEmployeeIds;
    if (teamIds.length === 0) return res.json([]);

    const list = await db
      .select({
        id: attendanceRegularizations.id,
        employeeId: attendanceRegularizations.employeeId,
        attendanceDate: attendanceRegularizations.attendanceDate,
        regularizationType: attendanceRegularizations.regularizationType,
        requestedIn: attendanceRegularizations.requestedIn,
        requestedOut: attendanceRegularizations.requestedOut,
        reason: attendanceRegularizations.reason,
        status: attendanceRegularizations.status,
        requestedAt: attendanceRegularizations.requestedAt,
        supportingDocumentUrl: attendanceRegularizations.supportingDocumentUrl,
        employeeCode: employees.employeeId,
        employeeName: employees.fullName,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
      })
      .from(attendanceRegularizations)
      .innerJoin(employees, eq(attendanceRegularizations.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .where(
        and(
          inArray(attendanceRegularizations.employeeId, teamIds),
          eq(attendanceRegularizations.status, 'SUBMITTED')
        )
      )
      .orderBy(desc(attendanceRegularizations.requestedAt));

    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch regularizations' });
  }
});

mssRouter.post('/regularizations/:id/approve', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const { id } = req.params;
    const { remarks } = req.body || {};

    const [reg] = await db
      .select()
      .from(attendanceRegularizations)
      .where(eq(attendanceRegularizations.id, id))
      .limit(1);

    if (!reg) return res.status(404).json({ error: 'Regularization request not found' });

    if (reg.employeeId === scope.managerEmployee.id) {
      return res.status(400).json({ error: 'Security policy violation: Cannot approve your own attendance regularization.' });
    }

    if (!scope.teamEmployeeIds.includes(reg.employeeId) && !scope.isSuperAdminOrHr) {
      return res.status(403).json({ error: 'Unauthorized: Employee is not within your team scope.' });
    }

    const now = new Date();

    const [updated] = await db
      .update(attendanceRegularizations)
      .set({
        status: 'APPROVED',
        approvedBy: req.dbUser?.id || null,
        approvedAt: now,
        approvalRemarks: remarks?.trim() || 'Approved by Manager via MSS Portal',
        updatedAt: now,
      })
      .where(eq(attendanceRegularizations.id, id))
      .returning();

    // If linked to daily attendance record, log immutable adjustment and reprocess
    if (reg.dailyAttendanceId) {
      const [curAtt] = await db
        .select()
        .from(dailyAttendance)
        .where(eq(dailyAttendance.id, reg.dailyAttendanceId))
        .limit(1);

      if (curAtt) {
        await db.insert(attendanceAdjustments).values({
          dailyAttendanceId: curAtt.id,
          regularizationId: reg.id,
          originalIn: (curAtt.actualIn || curAtt.firstPunchIn || null)?.slice(0, 10),
          originalOut: (curAtt.actualOut || curAtt.lastPunchOut || null)?.slice(0, 10),
          originalStatus: curAtt.attendanceStatus,
          adjustedIn: (reg.requestedIn || curAtt.actualIn || '09:00')?.slice(0, 10),
          adjustedOut: (reg.requestedOut || curAtt.actualOut || '18:00')?.slice(0, 10),
          adjustedStatus: 'PRESENT',
          adjustmentReason: `Regularization Approved: ${reg.reason}`,
          adjustedBy: req.dbUser?.id || null,
        });

        // Update daily attendance status without overwriting raw punches
        await db
          .update(dailyAttendance)
          .set({
            attendanceStatus: 'PRESENT',
            actualIn: reg.requestedIn || curAtt.actualIn || '09:00',
            actualOut: reg.requestedOut || curAtt.actualOut || '18:00',
            remarks: `Regularized via MSS by Manager (${remarks || 'Approved'})`,
            updatedAt: now,
          })
          .where(eq(dailyAttendance.id, curAtt.id));
      }
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'APPROVE',
      module: 'Attendance',
      tableName: 'attendance_regularizations',
      recordId: id,
      previousState: reg,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({ message: 'Attendance regularization approved successfully', regularization: updated });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to approve regularization' });
  }
});

mssRouter.post('/regularizations/:id/reject', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const { id } = req.params;
    const { remarks } = req.body || {};

    if (!remarks || !remarks.trim()) {
      return res.status(400).json({ error: 'Rejection reason is required.' });
    }

    const [reg] = await db
      .select()
      .from(attendanceRegularizations)
      .where(eq(attendanceRegularizations.id, id))
      .limit(1);

    if (!reg) return res.status(404).json({ error: 'Regularization request not found' });

    if (reg.employeeId === scope.managerEmployee.id) {
      return res.status(400).json({ error: 'Security policy violation: Cannot reject your own regularization.' });
    }

    if (!scope.teamEmployeeIds.includes(reg.employeeId) && !scope.isSuperAdminOrHr) {
      return res.status(403).json({ error: 'Unauthorized: Employee is not within your team scope.' });
    }

    const now = new Date();

    const [updated] = await db
      .update(attendanceRegularizations)
      .set({
        status: 'REJECTED',
        approvedBy: req.dbUser?.id || null,
        approvedAt: now,
        approvalRemarks: remarks.trim(),
        updatedAt: now,
      })
      .where(eq(attendanceRegularizations.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'REJECT',
      module: 'Attendance',
      tableName: 'attendance_regularizations',
      recordId: id,
      previousState: reg,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({ message: 'Attendance regularization rejected', regularization: updated });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to reject regularization' });
  }
});

// ============================================================================
// 7. OVERTIME APPROVAL (Section 10)
// ============================================================================
mssRouter.get('/overtimes/pending', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const teamIds = scope.teamEmployeeIds;
    if (teamIds.length === 0) return res.json([]);

    const list = await db
      .select({
        id: attendanceOvertimeRecords.id,
        employeeId: attendanceOvertimeRecords.employeeId,
        overtimeDate: attendanceOvertimeRecords.overtimeDate,
        overtimeType: attendanceOvertimeRecords.overtimeType,
        eligibleMinutes: attendanceOvertimeRecords.eligibleMinutes,
        eligibleHours: attendanceOvertimeRecords.eligibleHours,
        requestedHours: attendanceOvertimeRecords.requestedHours,
        approvedHours: attendanceOvertimeRecords.approvedHours,
        status: attendanceOvertimeRecords.status,
        rateMultiplier: attendanceOvertimeRecords.rateMultiplier,
        employeeCode: employees.employeeId,
        employeeName: employees.fullName,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
        shiftName: shifts.shiftName,
        firstIn: dailyAttendance.actualIn,
        lastOut: dailyAttendance.actualOut,
        workedHours: dailyAttendance.workedHours,
      })
      .from(attendanceOvertimeRecords)
      .innerJoin(employees, eq(attendanceOvertimeRecords.employeeId, employees.id))
      .leftJoin(dailyAttendance, eq(attendanceOvertimeRecords.dailyAttendanceId, dailyAttendance.id))
      .leftJoin(shifts, eq(dailyAttendance.shiftId, shifts.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .where(
        and(
          inArray(attendanceOvertimeRecords.employeeId, teamIds),
          inArray(attendanceOvertimeRecords.status, ['CALCULATED', 'REQUESTED'])
        )
      )
      .orderBy(desc(attendanceOvertimeRecords.overtimeDate));

    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch pending overtimes' });
  }
});

mssRouter.post('/overtimes/:id/approve', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const { id } = req.params;
    const { approvedHours, remarks } = req.body || {};

    const [ot] = await db
      .select()
      .from(attendanceOvertimeRecords)
      .where(eq(attendanceOvertimeRecords.id, id))
      .limit(1);

    if (!ot) return res.status(404).json({ error: 'Overtime record not found' });

    if (ot.employeeId === scope.managerEmployee.id) {
      return res.status(400).json({ error: 'Security policy violation: Cannot approve your own overtime.' });
    }

    if (!scope.teamEmployeeIds.includes(ot.employeeId) && !scope.isSuperAdminOrHr) {
      return res.status(403).json({ error: 'Unauthorized: Employee is not within your team scope.' });
    }

    const hours = approvedHours !== undefined ? Number(approvedHours) : Number(ot.eligibleHours || ot.requestedHours || 0);

    const [updated] = await db
      .update(attendanceOvertimeRecords)
      .set({
        status: 'APPROVED',
        approvedHours: hours.toFixed(2),
        approvedBy: req.dbUser?.id || null,
        approvalRemarks: remarks?.trim() || 'Approved by Manager via MSS Portal',
      })
      .where(eq(attendanceOvertimeRecords.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'APPROVE',
      module: 'Attendance',
      tableName: 'attendance_overtime_records',
      recordId: id,
      previousState: ot,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({ message: 'Overtime approved successfully', overtime: updated });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to approve overtime' });
  }
});

mssRouter.post('/overtimes/:id/reject', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const { id } = req.params;
    const { remarks } = req.body || {};

    const [ot] = await db
      .select()
      .from(attendanceOvertimeRecords)
      .where(eq(attendanceOvertimeRecords.id, id))
      .limit(1);

    if (!ot) return res.status(404).json({ error: 'Overtime record not found' });

    if (ot.employeeId === scope.managerEmployee.id) {
      return res.status(400).json({ error: 'Security policy violation: Cannot reject your own overtime.' });
    }

    if (!scope.teamEmployeeIds.includes(ot.employeeId) && !scope.isSuperAdminOrHr) {
      return res.status(403).json({ error: 'Unauthorized: Employee is not within your team scope.' });
    }

    const [updated] = await db
      .update(attendanceOvertimeRecords)
      .set({
        status: 'REJECTED',
        approvedHours: '0.00',
        approvedBy: req.dbUser?.id || null,
        approvalRemarks: remarks?.trim() || 'Rejected by Manager',
      })
      .where(eq(attendanceOvertimeRecords.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'REJECT',
      module: 'Attendance',
      tableName: 'attendance_overtime_records',
      recordId: id,
      previousState: ot,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({ message: 'Overtime rejected', overtime: updated });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to reject overtime' });
  }
});

// ============================================================================
// 8. PERFORMANCE REVIEWS (Section 13)
// ============================================================================
mssRouter.get('/performance/reviews', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const managerId = scope.managerEmployee.id;

    // Retrieve reviews where manager is supervisor or HOD, or where employee is in team
    const reviews = await db
      .select({
        id: performanceReviews.id,
        employeeId: performanceReviews.employeeId,
        performanceCycleId: performanceReviews.performanceCycleId,
        cycleName: performanceCycles.cycleName,
        startDate: performanceCycles.startDate,
        endDate: performanceCycles.endDate,
        status: performanceReviews.status,
        selfScore: performanceReviews.selfScore,
        selfSubmittedAt: performanceReviews.selfSubmittedAt,
        supervisorScore: performanceReviews.supervisorScore,
        supervisorSubmittedAt: performanceReviews.supervisorSubmittedAt,
        hodScore: performanceReviews.hodScore,
        hodReviewedAt: performanceReviews.hodReviewedAt,
        calculatedFinalScore: performanceReviews.calculatedFinalScore,
        finalRating: performanceReviews.finalRating,
        employeeCode: employees.employeeId,
        employeeName: employees.fullName,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
        supervisorEmployeeId: performanceReviews.supervisorEmployeeId,
        hodEmployeeId: performanceReviews.hodEmployeeId,
      })
      .from(performanceReviews)
      .innerJoin(employees, eq(performanceReviews.employeeId, employees.id))
      .innerJoin(performanceCycles, eq(performanceReviews.performanceCycleId, performanceCycles.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .where(
        or(
          eq(performanceReviews.supervisorEmployeeId, managerId),
          eq(performanceReviews.hodEmployeeId, managerId),
          inArray(performanceReviews.employeeId, scope.teamEmployeeIds)
        )
      )
      .orderBy(desc(performanceReviews.createdAt));

    res.json(reviews);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch performance reviews' });
  }
});

mssRouter.post('/performance/reviews/:id/assess', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const { id } = req.params;
    const body = req.body || {};

    const [review] = await db
      .select()
      .from(performanceReviews)
      .where(eq(performanceReviews.id, id))
      .limit(1);

    if (!review) return res.status(404).json({ error: 'Performance review not found' });

    if (review.employeeId === scope.managerEmployee.id) {
      return res.status(400).json({ error: 'Security policy violation: Cannot conduct assessment on yourself.' });
    }

    const now = new Date();
    const isHod = review.hodEmployeeId === scope.managerEmployee.id || scope.hodDepartmentIds.length > 0;

    let updateData: any = {
      updatedAt: now,
    };

    if (isHod && (review.status === 'HOD_REVIEW' || body.reviewStage === 'HOD')) {
      updateData.hodScore = body.score !== undefined ? Number(body.score).toFixed(2) : review.hodScore;
      updateData.hodReviewedAt = now;
      updateData.hodComments = body.comments || review.hodComments;
      updateData.status = 'CALIBRATION'; // Proceed to HR calibration
    } else {
      // Supervisor Assessment
      updateData.supervisorScore = body.score !== undefined ? Number(body.score).toFixed(2) : review.supervisorScore;
      updateData.supervisorSubmittedAt = now;
      updateData.supervisorComments = body.comments || review.supervisorComments;
      updateData.strengths = body.strengths || review.strengths;
      updateData.areasForImprovement = body.areasForImprovement || review.areasForImprovement;
      updateData.developmentNeeds = body.developmentNeeds || review.developmentNeeds;
      updateData.status = 'HOD_REVIEW'; // Proceed to HOD review stage
    }

    const [updated] = await db
      .update(performanceReviews)
      .set(updateData)
      .where(eq(performanceReviews.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Performance',
      tableName: 'performance_reviews',
      recordId: id,
      previousState: review,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({ message: 'Performance assessment saved successfully', review: updated });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to submit performance review' });
  }
});

// ============================================================================
// 9. MANPOWER REQUISITIONS (Section 14)
// ============================================================================
mssRouter.get('/requisitions', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const conditions = [];

    // HOD or Manager sees requisitions they raised or for their department
    if (scope.hodDepartmentIds.length > 0) {
      conditions.push(
        or(
          eq(manpowerRequisitions.requestedByUserId, scope.managerEmployee.userId || '00000000-0000-0000-0000-000000000000'),
          inArray(manpowerRequisitions.departmentId, scope.hodDepartmentIds)
        )
      );
    } else if (scope.managerEmployee.userId) {
      conditions.push(eq(manpowerRequisitions.requestedByUserId, scope.managerEmployee.userId));
    }

    let query = db
      .select({
        id: manpowerRequisitions.id,
        requisitionNumber: manpowerRequisitions.requisitionNumber,
        companyName: companies.companyName,
        departmentName: departments.departmentName,
        sectionName: sections.sectionName,
        positionTitle: jobPositions.positionTitle,
        designationName: designations.designationName,
        gradeName: grades.gradeName,
        requisitionType: manpowerRequisitions.requisitionType,
        requiredHeadcount: manpowerRequisitions.requiredHeadcount,
        targetJoiningDate: manpowerRequisitions.targetJoiningDate,
        status: manpowerRequisitions.status,
        requestDate: manpowerRequisitions.requestDate,
        justificationReason: manpowerRequisitions.justificationReason,
        minSalary: manpowerRequisitions.minSalary,
        maxSalary: manpowerRequisitions.maxSalary,
      })
      .from(manpowerRequisitions)
      .leftJoin(companies, eq(manpowerRequisitions.companyId, companies.id))
      .leftJoin(departments, eq(manpowerRequisitions.departmentId, departments.id))
      .leftJoin(sections, eq(manpowerRequisitions.sectionId, sections.id))
      .leftJoin(jobPositions, eq(manpowerRequisitions.positionId, jobPositions.id))
      .leftJoin(designations, eq(manpowerRequisitions.designationId, designations.id))
      .leftJoin(grades, eq(manpowerRequisitions.gradeId, grades.id));

    if (conditions.length > 0) {
      query = query.where(or(...conditions)) as any;
    }

    const list = await query.orderBy(desc(manpowerRequisitions.requestDate));
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch requisitions' });
  }
});

mssRouter.post('/requisitions', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const body = req.body || {};
    if (!body.departmentId || !body.positionId || !body.designationId || !body.targetJoiningDate || !body.justificationReason) {
      return res.status(400).json({
        error: 'Required fields: departmentId, positionId, designationId, targetJoiningDate, justificationReason',
      });
    }

    const targetCompanyId = body.companyId || scope.managerEmployee.companyId;
    const targetLocationId = body.locationId || scope.managerEmployee.locationId;

    // Generate unique requisition code: MR-YYYY-XXXX
    const year = new Date().getFullYear();
    const [existingCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(manpowerRequisitions);
    const nextNum = (Number(existingCount?.count || 0) + 1).toString().padStart(4, '0');
    const reqCode = `MR-${year}-${nextNum}`;

    const [created] = await db
      .insert(manpowerRequisitions)
      .values({
        requisitionNumber: reqCode,
        companyId: targetCompanyId,
        locationId: targetLocationId,
        departmentId: body.departmentId,
        sectionId: body.sectionId || null,
        positionId: body.positionId,
        designationId: body.designationId,
        gradeId: body.gradeId || null,
        employmentTypeId: body.employmentTypeId || null,
        employeeCategoryId: body.employeeCategoryId || null,
        requisitionType: body.requisitionType || 'New Position',
        replacementForEmployeeId: body.replacementForEmployeeId || null,
        requiredHeadcount: Number(body.requiredHeadcount || 1),
        targetJoiningDate: body.targetJoiningDate,
        minSalary: body.minSalary ? String(body.minSalary) : null,
        maxSalary: body.maxSalary ? String(body.maxSalary) : null,
        justificationReason: body.justificationReason.trim(),
        requiredQualification: body.requiredQualification || null,
        requiredExperience: body.requiredExperience || null,
        requiredSkills: body.requiredSkills || null,
        requestedByUserId: req.dbUser?.id || scope.managerEmployee.userId || '00000000-0000-0000-0000-000000000000',
        requestDate: new Date().toISOString().split('T')[0],
        status: 'SUBMITTED', // Enters recruitment workflow
        remarks: body.remarks || 'Submitted by Manager via MSS Portal',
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

    res.status(201).json({ message: 'Manpower requisition submitted successfully', requisition: created });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to submit manpower requisition' });
  }
});

// ============================================================================
// 10. TRAINING REQUESTS (Section 15)
// ============================================================================
mssRouter.get('/training/requests', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const teamIds = scope.teamEmployeeIds;
    if (teamIds.length === 0) return res.json([]);

    const list = await db
      .select({
        id: trainingRequests.id,
        requestCode: trainingRequests.requestCode,
        employeeId: trainingRequests.employeeId,
        employeeCode: employees.employeeId,
        employeeName: employees.fullName,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
        programName: trainingPrograms.programName,
        trainingType: trainingRequests.trainingType,
        proposedDate: trainingRequests.proposedDate,
        estimatedDurationHours: trainingRequests.estimatedDurationHours,
        estimatedCost: trainingRequests.estimatedCost,
        justification: trainingRequests.justification,
        approvalStatus: trainingRequests.approvalStatus,
        createdAt: trainingRequests.createdAt,
      })
      .from(trainingRequests)
      .innerJoin(employees, eq(trainingRequests.employeeId, employees.id))
      .leftJoin(trainingPrograms, eq(trainingRequests.programId, trainingPrograms.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .where(inArray(trainingRequests.employeeId, teamIds))
      .orderBy(desc(trainingRequests.createdAt));

    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch training requests' });
  }
});

mssRouter.post('/training/requests', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const body = req.body || {};
    const targetEmployeeIds: string[] = Array.isArray(body.employeeIds)
      ? body.employeeIds
      : body.employeeId
      ? [body.employeeId]
      : [];

    if (targetEmployeeIds.length === 0 || !body.justification) {
      return res.status(400).json({ error: 'At least one employee and justification are required.' });
    }

    // Verify all employee IDs belong to manager's authorized team
    for (const eid of targetEmployeeIds) {
      if (!scope.teamEmployeeIds.includes(eid) && !scope.isSuperAdminOrHr) {
        return res.status(403).json({ error: `Unauthorized: Employee ID ${eid} is not in your authorized team.` });
      }
    }

    const createdRecords = [];
    const timestamp = Date.now().toString().slice(-4);

    for (let i = 0; i < targetEmployeeIds.length; i++) {
      const eid = targetEmployeeIds[i];
      const reqCode = `TR-${new Date().getFullYear()}-${timestamp}-${i + 1}`;

      const [record] = await db
        .insert(trainingRequests)
        .values({
          companyId: scope.managerEmployee.companyId,
          requestCode: reqCode,
          employeeId: eid,
          programId: body.programId || null,
          needId: body.needId || null,
          trainingType: body.trainingType || 'INTERNAL',
          proposedDate: body.proposedDate || null,
          estimatedDurationHours: body.estimatedDurationHours ? String(body.estimatedDurationHours) : '8.00',
          estimatedCost: body.estimatedCost ? String(body.estimatedCost) : '0.00',
          justification: body.justification.trim(),
          approvalStatus: 'SUBMITTED', // Enters existing training workflow
          createdBy: req.dbUser?.id || null,
        })
        .returning();

      createdRecords.push(record);
    }

    res.status(201).json({
      message: `Submitted training request for ${createdRecords.length} team member(s).`,
      requests: createdRecords,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to submit training request' });
  }
});

// ============================================================================
// 11. DISCIPLINARY RECOMMENDATIONS (Section 16)
// ============================================================================
mssRouter.get('/discipline/recommendations', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const cases = await db
      .select({
        id: disciplineCases.id,
        caseNumber: disciplineCases.caseNumber,
        employeeId: disciplineCases.employeeId,
        employeeCode: employees.employeeId,
        employeeName: employees.fullName,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
        categoryName: disciplineMisconductCategories.categoryName,
        allegedViolation: disciplineCases.allegedViolation,
        incidentDate: disciplineCases.incidentDate,
        reportedDate: disciplineCases.reportedDate,
        incidentLocation: disciplineCases.incidentLocation,
        description: disciplineCases.description,
        priority: disciplineCases.priority,
        status: disciplineCases.status,
        currentStage: disciplineCases.currentStage,
        finalDecision: disciplineCases.finalDecision,
      })
      .from(disciplineCases)
      .innerJoin(employees, eq(disciplineCases.employeeId, employees.id))
      .leftJoin(disciplineMisconductCategories, eq(disciplineCases.categoryId, disciplineMisconductCategories.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .where(
        or(
          eq(disciplineCases.reportedByEmployeeId, scope.managerEmployee.id),
          and(inArray(disciplineCases.employeeId, scope.teamEmployeeIds), eq(disciplineCases.sourceType, 'SUPERVISOR'))
        )
      )
      .orderBy(desc(disciplineCases.reportedDate));

    res.json(cases);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch disciplinary recommendations' });
  }
});

mssRouter.post('/discipline/recommendations', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const body = req.body || {};
    if (!body.employeeId || !body.incidentDate || !body.allegedViolation || !body.description) {
      return res.status(400).json({
        error: 'Required fields: employeeId, incidentDate, allegedViolation, description',
      });
    }

    if (!scope.teamEmployeeIds.includes(body.employeeId) && !scope.isSuperAdminOrHr) {
      return res.status(403).json({ error: 'Unauthorized: Employee is not within your authorized team.' });
    }

    // Generate Case Number: DSC-YYYY-XXXX
    const year = new Date().getFullYear();
    const [existingCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(disciplineCases);
    const nextNum = (Number(existingCount?.count || 0) + 1).toString().padStart(4, '0');
    const caseNumber = `DSC-${year}-${nextNum}`;

    const [emp] = await db.select().from(employees).where(eq(employees.id, body.employeeId));

    const [newCase] = await db
      .insert(disciplineCases)
      .values({
        caseNumber,
        companyId: emp?.companyId || scope.managerEmployee.companyId,
        employeeId: body.employeeId,
        sourceType: 'SUPERVISOR',
        sourceNotes: body.managerRecommendation || 'Manager recommendation via MSS Portal',
        categoryId: body.categoryId || null,
        allegedViolation: body.allegedViolation.trim(),
        incidentDate: body.incidentDate,
        reportedDate: new Date().toISOString().split('T')[0],
        incidentLocation: body.incidentLocation || null,
        description: body.description.trim(),
        reportedByUserId: req.dbUser?.id || null,
        reportedByEmployeeId: scope.managerEmployee.id,
        reportedByName: scope.managerEmployee.fullName,
        departmentId: emp?.departmentId || null,
        sectionId: emp?.sectionId || null,
        designationId: emp?.designationId || null,
        locationId: emp?.locationId || null,
        witnessesJson: body.witnesses ? JSON.stringify(body.witnesses) : null,
        initialEvidence: body.initialEvidence || null,
        priority: body.priority || 'MEDIUM',
        status: 'REPORTED', // Enters HR review; manager does not unilaterally impose penalties (Section 16)
        currentStage: 'INITIAL_REVIEW',
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Discipline',
      tableName: 'discipline_cases',
      recordId: newCase.id,
      newState: newCase,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json({
      message: 'Disciplinary recommendation submitted for HR initial review',
      case: newCase,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to submit disciplinary recommendation' });
  }
});

// ============================================================================
// 11B. TEAM RESIGNATION REQUESTS & MANAGER APPROVAL
// ============================================================================
mssRouter.get('/resignations/pending', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const teamIds = scope.teamEmployeeIds;
    if (teamIds.length === 0) return res.json([]);

    const list = await db
      .select({
        id: resignationRequests.id,
        resignationNumber: resignationRequests.resignationNumber,
        caseId: resignationRequests.caseId,
        employeeId: resignationRequests.employeeId,
        employeeCode: employees.employeeId,
        employeeName: employees.fullName,
        departmentName: departments.departmentName,
        submissionDate: resignationRequests.submissionDate,
        proposedLastWorkingDate: resignationRequests.proposedLastWorkingDate,
        noticePeriodDays: resignationRequests.noticePeriodDays,
        reasonCategory: resignationRequests.reasonCategory,
        reasonDetails: resignationRequests.reasonDetails,
        status: resignationRequests.status,
      })
      .from(resignationRequests)
      .innerJoin(employees, eq(resignationRequests.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(
        and(
          inArray(resignationRequests.employeeId, teamIds),
          inArray(resignationRequests.status, ['SUBMITTED', 'PENDING_MANAGER_APPROVAL'])
        )
      )
      .orderBy(desc(resignationRequests.createdAt));

    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch pending team resignations' });
  }
});

mssRouter.post('/resignations/:id/approve', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const { id } = req.params;
    const { remarks } = req.body || {};

    const [rsg] = await db.select().from(resignationRequests).where(eq(resignationRequests.id, id)).limit(1);
    if (!rsg) return res.status(404).json({ error: 'Resignation request not found' });

    if (rsg.employeeId === scope.managerEmployee.id) {
      return res.status(400).json({ error: 'Managers cannot approve their own resignation request.' });
    }
    if (!scope.teamEmployeeIds.includes(rsg.employeeId) && !scope.isSuperAdminOrHr) {
      return res.status(403).json({ error: 'Unauthorized: Employee is outside your team scope.' });
    }

    const todayStr = new Date().toISOString().split('T')[0];
    const [updated] = await db
      .update(resignationRequests)
      .set({
        managerDecision: 'APPROVED',
        managerDecisionDate: todayStr,
        managerRemarks: remarks?.trim() || 'Approved by Reporting Manager via MSS',
        status: 'PENDING_HR_APPROVAL',
        updatedAt: new Date(),
      })
      .where(eq(resignationRequests.id, id))
      .returning();

    await db
      .update(separationCases)
      .set({
        status: 'APPROVAL_PENDING',
        currentStage: 'APPROVAL',
        updatedAt: new Date(),
      })
      .where(eq(separationCases.id, rsg.caseId));

    await db.insert(separationCaseHistory).values({
      caseId: rsg.caseId,
      action: 'RESIGNATION_APPROVED',
      title: 'Resignation approved by Manager via MSS (Pending HR Signoff)',
      previousStatus: rsg.status,
      newStatus: 'PENDING_HR_APPROVAL',
      details: remarks?.trim() || 'Forwarded to HR for final approval',
      actionByUserId: req.dbUser?.id || null,
    });

    res.json({ success: true, data: updated });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to approve resignation' });
  }
});

mssRouter.post('/resignations/:id/reject', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const { id } = req.params;
    const { remarks } = req.body || {};

    const [rsg] = await db.select().from(resignationRequests).where(eq(resignationRequests.id, id)).limit(1);
    if (!rsg) return res.status(404).json({ error: 'Resignation request not found' });

    if (rsg.employeeId === scope.managerEmployee.id) {
      return res.status(400).json({ error: 'Managers cannot reject their own resignation request.' });
    }
    if (!scope.teamEmployeeIds.includes(rsg.employeeId) && !scope.isSuperAdminOrHr) {
      return res.status(403).json({ error: 'Unauthorized: Employee is outside your team scope.' });
    }

    const todayStr = new Date().toISOString().split('T')[0];
    const [updated] = await db
      .update(resignationRequests)
      .set({
        managerDecision: 'REJECTED',
        managerDecisionDate: todayStr,
        managerRemarks: remarks?.trim() || 'Rejected by Reporting Manager via MSS',
        status: 'REJECTED',
        updatedAt: new Date(),
      })
      .where(eq(resignationRequests.id, id))
      .returning();

    await db
      .update(separationCases)
      .set({
        status: 'REJECTED',
        rejectionReason: remarks?.trim() || 'Rejected by Reporting Manager',
        updatedAt: new Date(),
      })
      .where(eq(separationCases.id, rsg.caseId));

    await db.insert(separationCaseHistory).values({
      caseId: rsg.caseId,
      action: 'RESIGNATION_REJECTED',
      title: 'Resignation rejected by Manager via MSS',
      previousStatus: rsg.status,
      newStatus: 'REJECTED',
      details: remarks?.trim() || 'Rejected by Reporting Manager',
      actionByUserId: req.dbUser?.id || null,
    });

    res.json({ success: true, data: updated });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to reject resignation' });
  }
});

// ============================================================================
// 12. MY APPROVAL HISTORY (Section 18)
// ============================================================================
mssRouter.get('/history', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const managerUserId = req.dbUser?.id;
    const teamIds = scope.teamEmployeeIds;

    // 1. Leave Approval History
    let leaveHistQuery = db
      .select({
        id: leaveApprovalHistory.id,
        requestCategory: sql<string>`'LEAVE'`,
        referenceNumber: leaveApplications.applicationNumber,
        employeeName: employees.fullName,
        employeeCode: employees.employeeId,
        action: leaveApprovalHistory.action,
        decisionDate: leaveApprovalHistory.actionDate,
        comments: leaveApprovalHistory.comments,
        status: leaveApprovalHistory.newStatus,
      })
      .from(leaveApprovalHistory)
      .innerJoin(leaveApplications, eq(leaveApprovalHistory.applicationId, leaveApplications.id))
      .innerJoin(employees, eq(leaveApplications.employeeId, employees.id));

    if (managerUserId) {
      leaveHistQuery = leaveHistQuery.where(
        or(
          eq(leaveApprovalHistory.approverId, managerUserId),
          inArray(leaveApplications.employeeId, teamIds.length > 0 ? teamIds : ['00000000-0000-0000-0000-000000000000'])
        )
      ) as any;
    }

    const leaveHist = await leaveHistQuery.limit(30);

    // 2. Regularization Decisions
    const regDecisions = await db
      .select({
        id: attendanceRegularizations.id,
        requestCategory: sql<string>`'REGULARIZATION'`,
        referenceNumber: sql<string>`CONCAT('REG-', ${attendanceRegularizations.attendanceDate})`,
        employeeName: employees.fullName,
        employeeCode: employees.employeeId,
        action: attendanceRegularizations.status,
        decisionDate: attendanceRegularizations.approvedAt,
        comments: attendanceRegularizations.approvalRemarks,
        status: attendanceRegularizations.status,
      })
      .from(attendanceRegularizations)
      .innerJoin(employees, eq(attendanceRegularizations.employeeId, employees.id))
      .where(
        and(
          inArray(attendanceRegularizations.status, ['APPROVED', 'REJECTED']),
          inArray(attendanceRegularizations.employeeId, teamIds.length > 0 ? teamIds : ['00000000-0000-0000-0000-000000000000'])
        )
      )
      .limit(30);

    // 3. Overtime Decisions
    const otDecisions = await db
      .select({
        id: attendanceOvertimeRecords.id,
        requestCategory: sql<string>`'OVERTIME'`,
        referenceNumber: sql<string>`CONCAT('OT-', ${attendanceOvertimeRecords.overtimeDate})`,
        employeeName: employees.fullName,
        employeeCode: employees.employeeId,
        action: attendanceOvertimeRecords.status,
        decisionDate: sql<Date>`${attendanceOvertimeRecords.overtimeDate}::timestamp`,
        comments: attendanceOvertimeRecords.approvalRemarks,
        status: attendanceOvertimeRecords.status,
      })
      .from(attendanceOvertimeRecords)
      .innerJoin(employees, eq(attendanceOvertimeRecords.employeeId, employees.id))
      .where(
        and(
          inArray(attendanceOvertimeRecords.status, ['APPROVED', 'REJECTED']),
          inArray(attendanceOvertimeRecords.employeeId, teamIds.length > 0 ? teamIds : ['00000000-0000-0000-0000-000000000000'])
        )
      )
      .limit(30);

    const merged = [...leaveHist, ...regDecisions, ...otDecisions];
    merged.sort((a, b) => new Date(b.decisionDate || 0).getTime() - new Date(a.decisionDate || 0).getTime());

    res.json(merged);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch approval history' });
  }
});

// ============================================================================
// 13. DELEGATED APPROVALS (Section 19)
// ============================================================================
mssRouter.get('/delegations', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const managerId = scope.managerEmployee.id;

    // Delegations where manager is either delegator or delegate
    const list = await db
      .select({
        id: managerDelegations.id,
        approvalType: managerDelegations.approvalType,
        scopeType: managerDelegations.scopeType,
        startDate: managerDelegations.startDate,
        endDate: managerDelegations.endDate,
        reason: managerDelegations.reason,
        authorizationReference: managerDelegations.authorizationReference,
        status: managerDelegations.status,
        createdAt: managerDelegations.createdAt,
        delegatorEmployeeId: managerDelegations.delegatorEmployeeId,
        delegateEmployeeId: managerDelegations.delegateEmployeeId,
      })
      .from(managerDelegations)
      .where(
        or(
          eq(managerDelegations.delegatorEmployeeId, managerId),
          eq(managerDelegations.delegateEmployeeId, managerId)
        )
      )
      .orderBy(desc(managerDelegations.createdAt));

    // Enrich employee names
    const allEmpIds = new Set<string>();
    list.forEach((d) => {
      allEmpIds.add(d.delegatorEmployeeId);
      allEmpIds.add(d.delegateEmployeeId);
    });

    const empList = allEmpIds.size > 0
      ? await db
          .select({ id: employees.id, fullName: employees.fullName, employeeId: employees.employeeId })
          .from(employees)
          .where(inArray(employees.id, Array.from(allEmpIds)))
      : [];

    const empMap = new Map(empList.map((e) => [e.id, `${e.fullName} (${e.employeeId})`]));

    const enriched = list.map((d) => ({
      ...d,
      delegatorName: empMap.get(d.delegatorEmployeeId) || 'Unknown',
      delegateName: empMap.get(d.delegateEmployeeId) || 'Unknown',
      isOutgoing: d.delegatorEmployeeId === managerId,
    }));

    res.json(enriched);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch delegations' });
  }
});

mssRouter.post('/delegations', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const body = req.body || {};
    if (!body.delegateEmployeeId || !body.startDate || !body.endDate || !body.reason) {
      return res.status(400).json({
        error: 'Required fields: delegateEmployeeId, startDate, endDate, reason',
      });
    }

    if (body.delegateEmployeeId === scope.managerEmployee.id) {
      return res.status(400).json({ error: 'Cannot delegate approval authority to yourself.' });
    }

    if (body.endDate < body.startDate) {
      return res.status(400).json({ error: 'End Date cannot be before Start Date.' });
    }

    const [delegateEmp] = await db.select().from(employees).where(eq(employees.id, body.delegateEmployeeId));
    if (!delegateEmp) return res.status(404).json({ error: 'Selected delegate employee not found' });

    const [created] = await db
      .insert(managerDelegations)
      .values({
        companyId: scope.managerEmployee.companyId,
        delegatorEmployeeId: scope.managerEmployee.id,
        delegatorUserId: req.dbUser?.id || null,
        delegateEmployeeId: body.delegateEmployeeId,
        delegateUserId: delegateEmp.userId || null,
        approvalType: body.approvalType || 'ALL',
        scopeType: body.scopeType || 'ALL_TEAMS',
        departmentId: body.departmentId || null,
        startDate: body.startDate,
        endDate: body.endDate,
        reason: body.reason.trim(),
        authorizationReference: body.authorizationReference || null,
        status: 'ACTIVE',
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Management',
      tableName: 'manager_delegations',
      recordId: created.id,
      newState: created,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json({ message: 'Delegated approval authority created successfully', delegation: created });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create delegation' });
  }
});

mssRouter.patch('/delegations/:id/revoke', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const { id } = req.params;

    const [del] = await db
      .select()
      .from(managerDelegations)
      .where(eq(managerDelegations.id, id))
      .limit(1);

    if (!del) return res.status(404).json({ error: 'Delegation record not found' });

    if (del.delegatorEmployeeId !== scope.managerEmployee.id && !scope.isSuperAdminOrHr) {
      return res.status(403).json({ error: 'Unauthorized: Only the delegator can revoke this delegation.' });
    }

    const [updated] = await db
      .update(managerDelegations)
      .set({
        status: 'REVOKED',
        updatedAt: new Date(),
        updatedBy: req.dbUser?.id || null,
      })
      .where(eq(managerDelegations.id, id))
      .returning();

    res.json({ message: 'Delegation authority revoked', delegation: updated });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to revoke delegation' });
  }
});

// ============================================================================
// 14. TEAM REPORTS (Section 17)
// ============================================================================
mssRouter.get('/reports', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const teamIds = scope.teamEmployeeIds;
    if (teamIds.length === 0) {
      return res.json({ attendanceSummary: [], leaveSummary: [], workforceSummary: [] });
    }

    const reportType = String(req.query.type || 'ATTENDANCE').toUpperCase();
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const todayStr = new Date().toISOString().split('T')[0];
    const startDate = (req.query.startDate as string) || thirtyDaysAgo;
    const endDate = (req.query.endDate as string) || todayStr;

    if (reportType === 'LEAVE') {
      const leaves = await db
        .select({
          employeeCode: employees.employeeId,
          fullName: employees.fullName,
          departmentName: departments.departmentName,
          leaveType: leaveTypes.leaveName,
          fromDate: leaveApplications.fromDate,
          toDate: leaveApplications.toDate,
          totalCalendarDays: leaveApplications.totalCalendarDays,
          status: leaveApplications.status,
          submittedAt: leaveApplications.submittedAt,
        })
        .from(leaveApplications)
        .innerJoin(employees, eq(leaveApplications.employeeId, employees.id))
        .innerJoin(leaveTypes, eq(leaveApplications.leaveTypeId, leaveTypes.id))
        .leftJoin(departments, eq(employees.departmentId, departments.id))
        .where(
          and(
            inArray(leaveApplications.employeeId, teamIds),
            gte(leaveApplications.fromDate, startDate),
            lte(leaveApplications.fromDate, endDate)
          )
        )
        .orderBy(desc(leaveApplications.fromDate))
        .limit(200);

      return res.json({ records: leaves });
    }

    if (reportType === 'WORKFORCE') {
      const workforce = await db
        .select({
          employeeCode: employees.employeeId,
          fullName: employees.fullName,
          departmentName: departments.departmentName,
          sectionName: sections.sectionName,
          designationName: designations.designationName,
          locationName: locations.locationName,
          joiningDate: employees.joiningDate,
          employmentStatus: employees.employmentStatus,
          status: employees.status,
          shiftName: shifts.shiftName,
        })
        .from(employees)
        .leftJoin(departments, eq(employees.departmentId, departments.id))
        .leftJoin(sections, eq(employees.sectionId, sections.id))
        .leftJoin(designations, eq(employees.designationId, designations.id))
        .leftJoin(locations, eq(employees.locationId, locations.id))
        .leftJoin(shifts, eq(employees.shiftId, shifts.id))
        .where(inArray(employees.id, teamIds))
        .orderBy(employees.fullName);

      return res.json({ records: workforce });
    }

    // Default: Attendance Report
    const attRecords = await db
      .select({
        employeeCode: employees.employeeId,
        fullName: employees.fullName,
        departmentName: departments.departmentName,
        attendanceDate: dailyAttendance.attendanceDate,
        status: dailyAttendance.attendanceStatus,
        firstIn: dailyAttendance.actualIn,
        lastOut: dailyAttendance.actualOut,
        lateMinutes: dailyAttendance.lateMinutes,
        workedHours: dailyAttendance.workedHours,
        overtimeMinutes: dailyAttendance.overtimeMinutes,
      })
      .from(dailyAttendance)
      .innerJoin(employees, eq(dailyAttendance.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(
        and(
          inArray(dailyAttendance.employeeId, teamIds),
          gte(dailyAttendance.attendanceDate, startDate),
          lte(dailyAttendance.attendanceDate, endDate)
        )
      )
      .orderBy(desc(dailyAttendance.attendanceDate), employees.fullName)
      .limit(300);

    res.json({ records: attRecords });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch team reports' });
  }
});

// ============================================================================
// 15. TEAM AVAILABILITY CALENDAR & COVERAGE PLANNING
// ============================================================================

/**
 * GET /api/mss/availability
 * Retrieves the full interactive availability matrix for team members in date range
 */
mssRouter.get('/availability', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const startDate = req.query.startDate as string;
    const endDate = req.query.endDate as string;
    const departmentId = req.query.departmentId as string | undefined;
    const sectionId = req.query.sectionId as string | undefined;
    const locationId = req.query.locationId as string | undefined;
    const shiftId = req.query.shiftId as string | undefined;
    const employeeId = req.query.employeeId as string | undefined;
    const status = req.query.status as any;
    const viewMode = (req.query.viewMode as any) || 'monthly';

    const matrix = await TeamAvailabilityService.getTeamAvailability(
      scope.managerEmployee.id,
      scope.teamEmployeeIds,
      {
        startDate,
        endDate,
        departmentId,
        sectionId,
        locationId,
        shiftId,
        employeeId,
        status,
        viewMode,
      },
    );

    res.json(matrix);
  } catch (error: any) {
    console.error('Failed to get team availability matrix:', error);
    res.status(500).json({ error: error.message || 'Failed to retrieve team availability' });
  }
});

/**
 * GET /api/mss/availability/threshold
 * Retrieves minimum staffing threshold settings
 */
mssRouter.get('/availability/threshold', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const settings = await TeamAvailabilityService.getStaffingThresholdSettings(
      scope.managerEmployee.id,
      scope.managerEmployee.departmentId,
    );

    res.json(settings);
  } catch (error: any) {
    console.error('Failed to get staffing threshold:', error);
    res.status(500).json({ error: error.message || 'Failed to retrieve threshold settings' });
  }
});

/**
 * PUT /api/mss/availability/threshold
 * Updates minimum staffing threshold settings
 */
mssRouter.put('/availability/threshold', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const body = req.body || {};
    const updated = await TeamAvailabilityService.updateStaffingThresholdSettings(
      scope.managerEmployee.id,
      {
        departmentId: body.departmentId || scope.managerEmployee.departmentId,
        minimumStaffCount: body.minimumStaffCount !== undefined ? Number(body.minimumStaffCount) : undefined,
        minimumStaffPercentage:
          body.minimumStaffPercentage !== undefined ? Number(body.minimumStaffPercentage) : undefined,
        alertEnabled: body.isEnabled !== undefined ? Boolean(body.isEnabled) : undefined,
      },
    );

    // Audit log
    await logAudit(
      req,
      'UPDATE',
      'team_availability_settings',
      updated.id || scope.managerEmployee.id,
      null,
      updated,
      'Updated team availability staffing threshold settings',
      'mss',
    );

    res.json(updated);
  } catch (error: any) {
    console.error('Failed to update staffing threshold:', error);
    res.status(500).json({ error: error.message || 'Failed to update threshold settings' });
  }
});

/**
 * GET /api/mss/availability/export
 * Exports team availability matrix and coverage report to Excel (.xlsx)
 */
mssRouter.get('/availability/export', async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveManagerScope(req);
    if (!scope) return res.status(404).json({ error: 'Manager profile not found' });

    const startDate = req.query.startDate as string;
    const endDate = req.query.endDate as string;
    const departmentId = req.query.departmentId as string | undefined;
    const sectionId = req.query.sectionId as string | undefined;
    const locationId = req.query.locationId as string | undefined;
    const shiftId = req.query.shiftId as string | undefined;
    const employeeId = req.query.employeeId as string | undefined;
    const status = req.query.status as any;

    const buffer = await TeamAvailabilityService.exportTeamAvailabilityToExcel(
      scope.managerEmployee.id,
      scope.teamEmployeeIds,
      {
        startDate,
        endDate,
        departmentId,
        sectionId,
        locationId,
        shiftId,
        employeeId,
        status,
      },
    );

    const filename = `team_availability_${startDate || 'current'}_to_${endDate || 'month'}.xlsx`;
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (error: any) {
    console.error('Failed to export team availability:', error);
    res.status(500).json({ error: error.message || 'Failed to export availability to Excel' });
  }
});
