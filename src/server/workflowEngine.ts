import { db } from '../db/index.ts';
import {
  approvalWorkflows,
  approvalLevels,
  employees,
  users,
  roles,
  userRoles,
  jobPositions,
  departments,
  locations,
  managerDelegations,
  leaveApplications,
  leaveApprovalHistory,
  loanApplications,
  loanApprovals,
  attendanceRegularizations,
  attendanceOvertimeRecords,
  manpowerRequisitions,
  requisitionApprovals,
  employeeMovementRequests,
  employeeMovementApprovals,
  resignationRequests,
  separationCases,
  separationCaseHistory,
  designations,
  auditLogs,
} from '../db/schema.ts';
import { eq, and, or, inArray, sql, desc, gte, lte } from 'drizzle-orm';
import { sanitizeUuid, sanitizeString } from './utils/sanitize.ts';
import { NotificationService } from './services/notificationService.ts';
import { cleanupPostExitUnpunchedAttendance, syncMissingResignationRequests } from './services/separationSync.ts';

export interface WorkflowResolutionContext {

  companyId: string;
  locationId?: string | null;
  departmentId?: string | null;
  employeeCategoryId?: string | null;
  gradeId?: string | null;
  module: string;
  subRequestType?: string | null;
  amount?: number | null;
}

export interface ResolvedApprover {
  userId: string;
  employeeId?: string | null;
  name: string;
  email?: string | null;
  roleTitle?: string | null;
  levelOrder: number;
  levelName: string;
  approverType: string;
  slaHours: number;
  isDelegated?: boolean;
  delegatedByUserId?: string | null;
  delegatedByName?: string | null;
  delegationReason?: string | null;
}

export interface RoutePreviewStep {
  levelOrder: number;
  levelName: string;
  approverType: string;
  approvalMode: string;
  completionRule: string;
  slaHours: number;
  autoEscalate: boolean;
  escalateAfterHours?: number | null;
  escalateToType?: string | null;
  resolvedApprovers: ResolvedApprover[];
}

/**
 * Evaluates matrix conditions and returns the best matching active workflow.
 * Scored by specificity: Amount Range > Department > Location > Category > Grade > Global Fallback.
 */
export async function findMatchingWorkflow(context: WorkflowResolutionContext) {
  const normModule = context.module.toUpperCase();
  const subType = context.subRequestType ? context.subRequestType.trim().toLowerCase() : null;

  // Fetch all active workflows for this company (or shared standards)
  const candidateWorkflows = await db
    .select()
    .from(approvalWorkflows)
    .where(
      and(
        eq(approvalWorkflows.status, 'ACTIVE'),
        context.companyId
          ? or(eq(approvalWorkflows.companyId, context.companyId), sql`${approvalWorkflows.companyId} IS NULL`)
          : sql`TRUE`
      )
    );

  if (!candidateWorkflows.length) return null;

  // Filter candidates matching module or legacy requestType
  const moduleCandidates = candidateWorkflows.filter((wf) => {
    const wfMod = (wf.module || wf.requestType || '').toUpperCase();
    const reqType = (wf.requestType || '').toUpperCase();
    return (
      wfMod === normModule ||
      reqType === normModule ||
      reqType.includes(normModule) ||
      normModule.includes(reqType)
    );
  });

  if (!moduleCandidates.length) {
    // Fall back to general workflow if available
    const generalFallback = candidateWorkflows.find(
      (wf) => (wf.module || wf.requestType || '').toUpperCase() === 'GENERAL'
    );
    return generalFallback || null;
  }

  // Precedence scoring
  let bestWorkflow: typeof approvalWorkflows.$inferSelect | null = null;
  let highestScore = -1;

  for (const wf of moduleCandidates) {
    let score = 0;

    // Sub-request type match
    if (wf.subRequestType && subType) {
      if (wf.subRequestType.toLowerCase() === subType) {
        score += 32;
      } else if (wf.subRequestType.toLowerCase() === 'all') {
        score += 8;
      } else {
        // Different specific sub-type, skip if conflicting
        continue;
      }
    }

    // Amount thresholds
    if (context.amount !== null && context.amount !== undefined) {
      const min = wf.minAmount ? parseFloat(String(wf.minAmount)) : null;
      const max = wf.maxAmount ? parseFloat(String(wf.maxAmount)) : null;

      if (min !== null && context.amount < min) continue;
      if (max !== null && context.amount > max) continue;

      if (min !== null || max !== null) {
        score += 64; // High priority for amount tiered rules
      }
    }

    // Department match
    if (wf.departmentId) {
      if (context.departmentId && wf.departmentId === context.departmentId) {
        score += 16;
      } else {
        continue; // Doesn't match required department
      }
    }

    // Location match
    if (wf.locationId) {
      if (context.locationId && wf.locationId === context.locationId) {
        score += 8;
      } else {
        continue;
      }
    }

    // Category match
    if (wf.employeeCategoryId) {
      if (context.employeeCategoryId && wf.employeeCategoryId === context.employeeCategoryId) {
        score += 4;
      } else {
        continue;
      }
    }

    // Grade match
    if (wf.gradeId) {
      if (context.gradeId && wf.gradeId === context.gradeId) {
        score += 2;
      } else {
        continue;
      }
    }

    // Company specific match preferred over global shared standard
    if (wf.companyId === context.companyId) {
      score += 1;
    }

    if (score > highestScore) {
      highestScore = score;
      bestWorkflow = wf;
    }
  }

  return bestWorkflow || moduleCandidates[0] || null;
}

/**
 * Dynamically resolves approvers for a given workflow tier and applicant.
 * Handles hierarchy traversal, role queries, delegation overlays, and self-approval prevention.
 */
export async function resolveApproversForLevel(
  level: typeof approvalLevels.$inferSelect,
  applicantEmployeeId: string,
  companyId: string,
  applicantUserId?: string | null
): Promise<ResolvedApprover[]> {
  const approvers: ResolvedApprover[] = [];

  // 1. Fetch applicant context if employeeId provided
  let applicantEmp: any = null;
  if (applicantEmployeeId) {
    const [emp] = await db
      .select({
        id: employees.id,
        userId: employees.userId,
        firstName: employees.firstName,
        lastName: employees.lastName,
        reportingToEmployeeId: employees.reportingToEmployeeId,
        departmentId: employees.departmentId,
        locationId: employees.locationId,
      })
      .from(employees)
      .where(eq(employees.id, applicantEmployeeId))
      .limit(1);
    applicantEmp = emp;
    if (!applicantUserId && emp?.userId) {
      applicantUserId = emp.userId;
    }
  }

  const approverType = level.approverType;

  // Case A: Direct Line Manager / Supervisor
  if (approverType === 'Direct Supervisor' || approverType === 'Direct Line Manager') {
    let supervisorEmpId = applicantEmp?.reportingToEmployeeId;

    // Fallback to department head if no supervisor assigned
    if (!supervisorEmpId && applicantEmp?.departmentId) {
      const [dept] = await db
        .select({ departmentHeadEmployeeId: departments.departmentHeadEmployeeId })
        .from(departments)
        .where(eq(departments.id, applicantEmp.departmentId))
        .limit(1);
      supervisorEmpId = dept?.departmentHeadEmployeeId;
    }

    if (supervisorEmpId) {
      const [supUser] = await db
        .select({
          id: users.id,
          firstName: users.firstName,
          lastName: users.lastName,
          email: users.email,
        })
        .from(users)
        .innerJoin(employees, eq(employees.userId, users.id))
        .where(eq(employees.id, supervisorEmpId))
        .limit(1);

      if (supUser) {
        approvers.push({
          userId: supUser.id,
          employeeId: supervisorEmpId,
          name: `${supUser.firstName} ${supUser.lastName || ''}`.trim(),
          email: supUser.email,
          roleTitle: 'Reporting Line Manager',
          levelOrder: level.levelOrder,
          levelName: level.levelName,
          approverType: level.approverType,
          slaHours: level.slaHours,
        });
      }
    }
  }

  // Case B: Department Head (HOD)
  else if (approverType === 'Department Head') {
    const deptId = applicantEmp?.departmentId;
    if (deptId) {
      const [dept] = await db
        .select({
          departmentHeadEmployeeId: departments.departmentHeadEmployeeId,
          departmentName: departments.departmentName,
        })
        .from(departments)
        .where(eq(departments.id, deptId))
        .limit(1);

      if (dept?.departmentHeadEmployeeId) {
        const [hodUser] = await db
          .select({
            id: users.id,
            firstName: users.firstName,
            lastName: users.lastName,
            email: users.email,
          })
          .from(users)
          .innerJoin(employees, eq(employees.userId, users.id))
          .where(eq(employees.id, dept.departmentHeadEmployeeId))
          .limit(1);

        if (hodUser) {
          approvers.push({
            userId: hodUser.id,
            employeeId: dept.departmentHeadEmployeeId,
            name: `${hodUser.firstName} ${hodUser.lastName || ''}`.trim(),
            email: hodUser.email,
            roleTitle: `Head of Department (${dept.departmentName})`,
            levelOrder: level.levelOrder,
            levelName: level.levelName,
            approverType: level.approverType,
            slaHours: level.slaHours,
          });
        }
      }
    }
  }

  // Case C: Location / Plant Head or Fallback
  else if (approverType === 'Location Head') {
    const deptId = applicantEmp?.departmentId;
    if (deptId) {
      const [dept] = await db
        .select({
          departmentHeadEmployeeId: departments.departmentHeadEmployeeId,
          departmentName: departments.departmentName,
        })
        .from(departments)
        .where(eq(departments.id, deptId))
        .limit(1);

      if (dept?.departmentHeadEmployeeId) {
        const [locUser] = await db
          .select({
            id: users.id,
            firstName: users.firstName,
            lastName: users.lastName,
            email: users.email,
          })
          .from(users)
          .innerJoin(employees, eq(employees.userId, users.id))
          .where(eq(employees.id, dept.departmentHeadEmployeeId))
          .limit(1);

        if (locUser) {
          approvers.push({
            userId: locUser.id,
            employeeId: dept.departmentHeadEmployeeId,
            name: `${locUser.firstName} ${locUser.lastName || ''}`.trim(),
            email: locUser.email,
            roleTitle: `Location Authority (${dept.departmentName})`,
            levelOrder: level.levelOrder,
            levelName: level.levelName,
            approverType: level.approverType,
            slaHours: level.slaHours,
          });
        }
      }
    }
  }

  // Case D: Specific Role (e.g. HR Admin, Finance Manager, CEO)
  else if (approverType === 'Specific Role' || approverType === 'HR Authority' || approverType === 'Finance Authority') {
    let targetRoleId = level.roleId;

    if (!targetRoleId) {
      const roleNameFilter =
        approverType === 'HR Authority'
          ? 'HR'
          : approverType === 'Finance Authority'
          ? 'FINANCE'
          : null;

      if (roleNameFilter) {
        const [matchedRole] = await db
          .select({ id: roles.id })
          .from(roles)
          .where(sql`UPPER(${roles.roleName}) LIKE ${`%${roleNameFilter}%`}`)
          .limit(1);

        targetRoleId = matchedRole?.id;
      }
    }

    if (targetRoleId) {
      const roleUsers = await db
        .select({
          id: users.id,
          firstName: users.firstName,
          lastName: users.lastName,
          email: users.email,
          roleName: roles.roleName,
        })
        .from(users)
        .innerJoin(userRoles, eq(userRoles.userId, users.id))
        .innerJoin(roles, eq(userRoles.roleId, roles.id))
        .where(and(eq(userRoles.roleId, targetRoleId), eq(users.status, 'ACTIVE')))
        .limit(5);

      for (const u of roleUsers) {
        approvers.push({
          userId: u.id,
          name: `${u.firstName} ${u.lastName || ''}`.trim(),
          email: u.email,
          roleTitle: u.roleName || approverType,
          levelOrder: level.levelOrder,
          levelName: level.levelName,
          approverType: level.approverType,
          slaHours: level.slaHours,
        });
      }
    }
  }

  // Case E: Specific Job Position
  else if (approverType === 'Specific Position' && level.positionId) {
    const posEmployees = await db
      .select({
        id: employees.id,
        userId: employees.userId,
        firstName: employees.firstName,
        lastName: employees.lastName,
        positionTitle: jobPositions.positionTitle,
      })
      .from(employees)
      .innerJoin(jobPositions, eq(employees.positionId, jobPositions.id))
      .where(and(eq(employees.positionId, level.positionId), eq(employees.status, 'ACTIVE')))
      .limit(3);

    for (const e of posEmployees) {
      if (e.userId) {
        approvers.push({
          userId: e.userId,
          employeeId: e.id,
          name: `${e.firstName} ${e.lastName || ''}`.trim(),
          roleTitle: e.positionTitle || 'Position Assignee',
          levelOrder: level.levelOrder,
          levelName: level.levelName,
          approverType: level.approverType,
          slaHours: level.slaHours,
        });
      }
    }
  }

  // Case F: Specific User
  else if (approverType === 'Specific User' && level.userId) {
    const [u] = await db
      .select({
        id: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        email: users.email,
      })
      .from(users)
      .where(eq(users.id, level.userId))
      .limit(1);

    if (u) {
      approvers.push({
        userId: u.id,
        name: `${u.firstName} ${u.lastName || ''}`.trim(),
        email: u.email,
        roleTitle: 'Designated Individual Approver',
        levelOrder: level.levelOrder,
        levelName: level.levelName,
        approverType: level.approverType,
        slaHours: level.slaHours,
      });
    }
  }

  // 2. Check Delegation Overlays:
  const finalApprovers: ResolvedApprover[] = [];
  const today = new Date().toISOString().split('T')[0];

  for (const appr of approvers) {
    finalApprovers.push(appr);

    const delegations = await db
      .select({
        id: managerDelegations.id,
        delegateUserId: managerDelegations.delegateUserId,
        delegateEmpId: managerDelegations.delegateEmployeeId,
        reason: managerDelegations.reason,
        status: managerDelegations.status,
      })
      .from(managerDelegations)
      .where(
        and(
          eq(managerDelegations.delegatorUserId, appr.userId),
          eq(managerDelegations.status, 'ACTIVE'),
          sql`${managerDelegations.startDate} <= ${today}`,
          sql`${managerDelegations.endDate} >= ${today}`
        )
      );

    for (const del of delegations) {
      if (del.delegateUserId && del.delegateUserId !== appr.userId) {
        const [delUser] = await db
          .select({
            id: users.id,
            firstName: users.firstName,
            lastName: users.lastName,
            email: users.email,
          })
          .from(users)
          .where(eq(users.id, del.delegateUserId))
          .limit(1);

        if (delUser) {
          finalApprovers.push({
            userId: delUser.id,
            employeeId: del.delegateEmpId,
            name: `${delUser.firstName} ${delUser.lastName || ''}`.trim(),
            email: delUser.email,
            roleTitle: `Delegated Approver for ${appr.name}`,
            levelOrder: level.levelOrder,
            levelName: level.levelName,
            approverType: 'Delegated Authority',
            slaHours: level.slaHours,
            isDelegated: true,
            delegatedByUserId: appr.userId,
            delegatedByName: appr.name,
            delegationReason: del.reason,
          });
        }
      }
    }
  }

  // 3. Prevent Self-Approval:
  if (level.preventSelfApproval && applicantUserId) {
    const filtered = finalApprovers.filter((a) => a.userId !== applicantUserId);
    if (filtered.length > 0) return filtered;

    const [adminUser] = await db
      .select({
        id: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        email: users.email,
      })
      .from(users)
      .where(and(eq(users.isSuperAdmin, true), eq(users.status, 'ACTIVE')))
      .limit(1);

    if (adminUser && adminUser.id !== applicantUserId) {
      return [
        {
          userId: adminUser.id,
          name: `${adminUser.firstName} ${adminUser.lastName || ''}`.trim(),
          email: adminUser.email,
          roleTitle: 'Self-Approval Escalation Authority',
          levelOrder: level.levelOrder,
          levelName: `${level.levelName} (Escalated: Self-Approval Blocked)`,
          approverType: 'Escalation Safeguard',
          slaHours: level.slaHours,
        },
      ];
    }
  }

  return finalApprovers;
}

/**
 * Previews the end-to-end approval hierarchy for a candidate employee request.
 */
export async function previewApprovalHierarchy(params: {
  companyId: string;
  employeeId?: string;
  requestType: string;
  amount?: number;
}): Promise<{ workflow: any; steps: RoutePreviewStep[] }> {
  let empContext: any = {};
  if (params.employeeId) {
    const [emp] = await db
      .select({
        id: employees.id,
        companyId: employees.companyId,
        locationId: employees.locationId,
        departmentId: employees.departmentId,
        employeeCategoryId: employees.employeeCategoryId,
        gradeId: employees.gradeId,
        userId: employees.userId,
      })
      .from(employees)
      .where(eq(employees.id, params.employeeId))
      .limit(1);
    if (emp) {
      empContext = emp;
    }
  }

  const effectiveCompanyId = empContext.companyId || params.companyId;

  const workflow = await findMatchingWorkflow({
    companyId: effectiveCompanyId,
    locationId: empContext.locationId,
    departmentId: empContext.departmentId,
    employeeCategoryId: empContext.employeeCategoryId,
    gradeId: empContext.gradeId,
    module: params.requestType,
    subRequestType: params.requestType,
    amount: params.amount,
  });

  if (!workflow) {
    return {
      workflow: null,
      steps: [
        {
          levelOrder: 1,
          levelName: 'Direct Line Manager Review (Default)',
          approverType: 'Direct Supervisor',
          approvalMode: 'SEQUENTIAL',
          completionRule: 'ALL',
          slaHours: 48,
          autoEscalate: false,
          resolvedApprovers: [],
        },
      ],
    };
  }

  const levels = await db
    .select()
    .from(approvalLevels)
    .where(eq(approvalLevels.workflowId, workflow.id))
    .orderBy(approvalLevels.levelOrder);

  const steps: RoutePreviewStep[] = [];
  for (const lvl of levels) {
    const resolvedApprovers = await resolveApproversForLevel(
      lvl,
      params.employeeId || '',
      effectiveCompanyId,
      empContext.userId
    );

    steps.push({
      levelOrder: lvl.levelOrder,
      levelName: lvl.levelName,
      approverType: lvl.approverType,
      approvalMode: lvl.approvalMode || 'SEQUENTIAL',
      completionRule: lvl.completionRule || 'ALL',
      slaHours: lvl.slaHours,
      autoEscalate: lvl.autoEscalate,
      escalateAfterHours: lvl.escalateAfterHours,
      escalateToType: lvl.escalateToType,
      resolvedApprovers,
    });
  }

  return { workflow, steps };
}

export interface CentralPendingItem {
  id: string;
  rawId: string;
  module: 'Leave' | 'Loans' | 'Attendance' | 'Overtime' | 'Recruitment' | 'Movement' | 'Separation' | 'General';
  requestType: string;
  referenceNumber: string;
  employeeId: string;
  employeeName: string;
  employeeCode?: string;
  departmentName?: string;
  submissionDate: string;
  currentLevelOrder: number;
  currentLevelName: string;
  slaHours: number;
  slaBreached: boolean;
  hoursElapsed: number;
  amount?: number | null;
  summary: string;
  status: string;
  canReturn?: boolean;
  canReassign?: boolean;
  isDelegated?: boolean;
  delegatedBy?: string;
}

/**
 * Aggregates all pending approvals across the HRMS modules for the authenticated user.
 */
export async function getCentralPendingApprovals(params: {
  userId: string;
  companyId?: string;
  roleName?: string;
  isSuperAdmin?: boolean;
  scopeType?: 'my' | 'all' | 'delegated' | 'escalated';
}): Promise<CentralPendingItem[]> {
  const items: CentralPendingItem[] = [];
  const now = new Date();

  const [currentEmp] = await db
    .select({
      id: employees.id,
      companyId: employees.companyId,
      departmentId: employees.departmentId,
      reportingToEmployeeId: employees.reportingToEmployeeId,
    })
    .from(employees)
    .where(eq(employees.userId, params.userId))
    .limit(1);

  const isHrOrAdmin =
    Boolean(params.isSuperAdmin) ||
    (params.roleName || '').toUpperCase().includes('ADMIN') ||
    (params.roleName || '').toUpperCase().includes('HR') ||
    (params.roleName || '').toUpperCase().includes('DIRECTOR') ||
    (params.roleName || '').toUpperCase().includes('SUPER');

  const isFinance = (params.roleName || '').toUpperCase().includes('FINANCE');

  const today = now.toISOString().split('T')[0];
  const activeDelegations = await db
    .select({
      delegatorUserId: managerDelegations.delegatorUserId,
      delegatorEmployeeId: managerDelegations.delegatorEmployeeId,
      approvalType: managerDelegations.approvalType,
      reason: managerDelegations.reason,
    })
    .from(managerDelegations)
    .where(
      and(
        eq(managerDelegations.delegateUserId, params.userId),
        eq(managerDelegations.status, 'ACTIVE'),
        sql`${managerDelegations.startDate} <= ${today}`,
        sql`${managerDelegations.endDate} >= ${today}`
      )
    );

  const delegatorEmployeeIds = activeDelegations
    .map((d) => d.delegatorEmployeeId)
    .filter(Boolean) as string[];

  const supervisorEmpIds = [currentEmp?.id, ...delegatorEmployeeIds].filter(Boolean) as string[];

  // 1. LEAVE APPLICATIONS (Pending Approval)
  try {
    const pendingLeaves = await db
      .select({
        id: leaveApplications.id,
        applicationNumber: leaveApplications.applicationNumber,
        employeeId: leaveApplications.employeeId,
        firstName: employees.firstName,
        lastName: employees.lastName,
        employeeCode: employees.employeeId,
        departmentName: departments.departmentName,
        reportingToEmployeeId: employees.reportingToEmployeeId,
        fromDate: leaveApplications.fromDate,
        toDate: leaveApplications.toDate,
        workingDaysDeducted: leaveApplications.workingDaysDeducted,
        reason: leaveApplications.reason,
        createdAt: leaveApplications.createdAt,
        status: leaveApplications.status,
      })
      .from(leaveApplications)
      .innerJoin(employees, eq(leaveApplications.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(
        and(
          eq(leaveApplications.status, 'PENDING_APPROVAL'),
          params.companyId ? eq(employees.companyId, params.companyId) : sql`TRUE`
        )
      )
      .orderBy(desc(leaveApplications.createdAt))
      .limit(50);

    for (const l of pendingLeaves) {
      const isSubordinate = supervisorEmpIds.includes(l.reportingToEmployeeId || '');
      const isHOD = currentEmp?.departmentId && l.employeeId !== currentEmp.id;
      const isSelf = currentEmp?.id === l.employeeId;

      if (!isSelf && (isHrOrAdmin || isSubordinate || isHOD)) {
        const created = l.createdAt ? new Date(l.createdAt) : now;
        const hoursElapsed = Math.floor((now.getTime() - created.getTime()) / (1000 * 60 * 60));
        const slaHours = 48;

        const isDelegated = delegatorEmployeeIds.includes(l.reportingToEmployeeId || '');

        items.push({
          id: `leave_${l.id}`,
          rawId: l.id,
          module: 'Leave',
          requestType: 'Leave Application',
          referenceNumber: l.applicationNumber || `LEV-${l.id.slice(0, 8)}`,
          employeeId: l.employeeId,
          employeeName: `${l.firstName} ${l.lastName || ''}`.trim(),
          employeeCode: l.employeeCode,
          departmentName: l.departmentName || 'General',
          submissionDate: created.toISOString(),
          currentLevelOrder: 1,
          currentLevelName: 'Line Manager Review',
          slaHours,
          slaBreached: hoursElapsed > slaHours,
          hoursElapsed,
          summary: `${l.workingDaysDeducted} day(s) from ${l.fromDate} to ${l.toDate}: ${l.reason || 'Leave requested'}`,
          status: 'PENDING_APPROVAL',
          canReturn: true,
          canReassign: true,
          isDelegated,
          delegatedBy: isDelegated ? 'Supervisor Authority' : undefined,
        });
      }
    }
  } catch (err) {
    console.error('Error fetching pending leaves in workflow hub:', err);
  }

  // 2. LOAN APPLICATIONS (Pending Approval)
  try {
    const pendingLoans = await db
      .select({
        id: loanApplications.id,
        applicationNumber: loanApplications.applicationNumber,
        employeeId: loanApplications.employeeId,
        firstName: employees.firstName,
        lastName: employees.lastName,
        employeeCode: employees.employeeId,
        departmentName: departments.departmentName,
        reportingToEmployeeId: employees.reportingToEmployeeId,
        requestedAmount: loanApplications.requestedAmount,
        requestedTenureMonths: loanApplications.requestedTenureMonths,
        purpose: loanApplications.purpose,
        currentApproverLevel: loanApplications.currentApproverLevel,
        createdAt: loanApplications.createdAt,
        status: loanApplications.status,
      })
      .from(loanApplications)
      .innerJoin(employees, eq(loanApplications.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(
        and(
          eq(loanApplications.status, 'PENDING_APPROVAL'),
          params.companyId ? eq(employees.companyId, params.companyId) : sql`TRUE`
        )
      )
      .orderBy(desc(loanApplications.createdAt))
      .limit(50);

    for (const lon of pendingLoans) {
      const isSelf = currentEmp?.id === lon.employeeId;
      if (isSelf) continue;

      const currentLvl = lon.currentApproverLevel || 1;
      let authorized = false;

      if (isHrOrAdmin) authorized = true;
      if (currentLvl === 1 && supervisorEmpIds.includes(lon.reportingToEmployeeId || '')) authorized = true;
      if (currentLvl === 2 && isHrOrAdmin) authorized = true;
      if (currentLvl === 3 && (isFinance || isHrOrAdmin)) authorized = true;

      if (authorized) {
        const created = lon.createdAt ? new Date(lon.createdAt) : now;
        const hoursElapsed = Math.floor((now.getTime() - created.getTime()) / (1000 * 60 * 60));
        const slaHours = currentLvl === 1 ? 24 : 48;

        const levelNames: Record<number, string> = {
          1: 'Line Manager Review',
          2: 'HR Compliance Verification',
          3: 'Finance Disbursement Sanction',
        };

        items.push({
          id: `loan_${lon.id}`,
          rawId: lon.id,
          module: 'Loans',
          requestType: 'Loan / Advance Application',
          referenceNumber: lon.applicationNumber || `LON-${lon.id.slice(0, 8)}`,
          employeeId: lon.employeeId,
          employeeName: `${lon.firstName} ${lon.lastName || ''}`.trim(),
          employeeCode: lon.employeeCode,
          departmentName: lon.departmentName || 'General',
          submissionDate: created.toISOString(),
          currentLevelOrder: currentLvl,
          currentLevelName: levelNames[currentLvl] || `Level ${currentLvl} Approval`,
          slaHours,
          slaBreached: hoursElapsed > slaHours,
          hoursElapsed,
          amount: parseFloat(String(lon.requestedAmount || 0)),
          summary: `PKR ${Number(lon.requestedAmount).toLocaleString()} for ${lon.requestedTenureMonths || 12} mo: ${lon.purpose || 'Loan request'}`,
          status: 'PENDING_APPROVAL',
          canReturn: true,
          canReassign: true,
        });
      }
    }
  } catch (err) {
    console.error('Error fetching pending loans in workflow hub:', err);
  }

  // 3. ATTENDANCE REGULARIZATIONS (Pending)
  try {
    const pendingRegs = await db
      .select({
        id: attendanceRegularizations.id,
        employeeId: attendanceRegularizations.employeeId,
        firstName: employees.firstName,
        lastName: employees.lastName,
        employeeCode: employees.employeeId,
        departmentName: departments.departmentName,
        reportingToEmployeeId: employees.reportingToEmployeeId,
        attendanceDate: attendanceRegularizations.attendanceDate,
        reason: attendanceRegularizations.reason,
        regularizationType: attendanceRegularizations.regularizationType,
        createdAt: attendanceRegularizations.createdAt,
      })
      .from(attendanceRegularizations)
      .innerJoin(employees, eq(attendanceRegularizations.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(eq(attendanceRegularizations.status, 'PENDING'))
      .orderBy(desc(attendanceRegularizations.createdAt))
      .limit(30);

    for (const r of pendingRegs) {
      const isSubordinate = supervisorEmpIds.includes(r.reportingToEmployeeId || '');
      const isSelf = currentEmp?.id === r.employeeId;

      if (!isSelf && (isHrOrAdmin || isSubordinate)) {
        const created = r.createdAt ? new Date(r.createdAt) : now;
        const hoursElapsed = Math.floor((now.getTime() - created.getTime()) / (1000 * 60 * 60));

        items.push({
          id: `attendance_${r.id}`,
          rawId: r.id,
          module: 'Attendance',
          requestType: 'Attendance Regularization',
          referenceNumber: `REG-${r.id.slice(0, 8).toUpperCase()}`,
          employeeId: r.employeeId,
          employeeName: `${r.firstName} ${r.lastName || ''}`.trim(),
          employeeCode: r.employeeCode,
          departmentName: r.departmentName || 'General',
          submissionDate: created.toISOString(),
          currentLevelOrder: 1,
          currentLevelName: 'Supervisor Signoff',
          slaHours: 24,
          slaBreached: hoursElapsed > 24,
          hoursElapsed,
          summary: `${r.regularizationType || 'Missing punch'} on ${r.attendanceDate}: ${r.reason || 'Regularization needed'}`,
          status: 'PENDING',
          canReturn: true,
          canReassign: false,
        });
      }
    }
  } catch (err) {
    console.error('Error fetching pending regularizations:', err);
  }

  // 4. MANPOWER REQUISITIONS (Pending Approval)
  try {
    const pendingReqs = await db
      .select({
        id: manpowerRequisitions.id,
        requisitionNumber: manpowerRequisitions.requisitionNumber,
        jobTitle: designations.designationName,
        departmentId: manpowerRequisitions.departmentId,
        departmentName: departments.departmentName,
        requiredHeadcount: manpowerRequisitions.requiredHeadcount,
        requestedByUserId: manpowerRequisitions.requestedByUserId,
        status: manpowerRequisitions.status,
        createdAt: manpowerRequisitions.createdAt,
      })
      .from(manpowerRequisitions)
      .leftJoin(designations, eq(manpowerRequisitions.designationId, designations.id))
      .leftJoin(departments, eq(manpowerRequisitions.departmentId, departments.id))
      .where(
        inArray(manpowerRequisitions.status, ['SUBMITTED', 'APPROVAL_PENDING', 'PENDING_APPROVAL'])
      )
      .orderBy(desc(manpowerRequisitions.createdAt))
      .limit(20);

    for (const rq of pendingReqs) {
      if (isHrOrAdmin) {
        const created = rq.createdAt ? new Date(rq.createdAt) : now;
        const hoursElapsed = Math.floor((now.getTime() - created.getTime()) / (1000 * 60 * 60));

        items.push({
          id: `recruitment_${rq.id}`,
          rawId: rq.id,
          module: 'Recruitment',
          requestType: 'Manpower Requisition',
          referenceNumber: rq.requisitionNumber || `MR-${rq.id.slice(0, 8)}`,
          employeeId: rq.requestedByUserId,
          employeeName: 'HOD / Department Requester',
          departmentName: rq.departmentName || 'Corporate',
          submissionDate: created.toISOString(),
          currentLevelOrder: 1,
          currentLevelName: 'Management / HR Sanction',
          slaHours: 72,
          slaBreached: hoursElapsed > 72,
          hoursElapsed,
          summary: `${rq.jobTitle || 'New Position'} (${rq.requiredHeadcount || 1} open slot/s) for ${rq.departmentName || 'department'}`,
          status: rq.status,
          canReturn: true,
          canReassign: true,
        });
      }
    }
  } catch (err) {
    console.error('Error fetching pending requisitions in workflow hub:', err);
  }

  // 5. EMPLOYEE MOVEMENT (Transfers / Promotions)
  try {
    const pendingMovements = await db
      .select({
        id: employeeMovementRequests.id,
        requestNumber: employeeMovementRequests.requestNumber,
        employeeId: employeeMovementRequests.employeeId,
        movementType: employeeMovementRequests.movementType,
        firstName: employees.firstName,
        lastName: employees.lastName,
        employeeCode: employees.employeeId,
        departmentName: departments.departmentName,
        effectiveDate: employeeMovementRequests.effectiveDate,
        status: employeeMovementRequests.status,
        createdAt: employeeMovementRequests.createdAt,
      })
      .from(employeeMovementRequests)
      .innerJoin(employees, eq(employeeMovementRequests.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(inArray(employeeMovementRequests.status, ['APPROVAL_PENDING', 'SUBMITTED']))
      .orderBy(desc(employeeMovementRequests.createdAt))
      .limit(20);

    for (const mv of pendingMovements) {
      if (isHrOrAdmin) {
        const created = mv.createdAt ? new Date(mv.createdAt) : now;
        const hoursElapsed = Math.floor((now.getTime() - created.getTime()) / (1000 * 60 * 60));

        items.push({
          id: `movement_${mv.id}`,
          rawId: mv.id,
          module: 'Movement',
          requestType: mv.movementType || 'Employee Movement',
          referenceNumber: mv.requestNumber || `MOV-${mv.id.slice(0, 8)}`,
          employeeId: mv.employeeId,
          employeeName: `${mv.firstName} ${mv.lastName || ''}`.trim(),
          employeeCode: mv.employeeCode,
          departmentName: mv.departmentName || 'General',
          submissionDate: created.toISOString(),
          currentLevelOrder: 1,
          currentLevelName: 'HR / Executive Sanction',
          slaHours: 48,
          slaBreached: hoursElapsed > 48,
          hoursElapsed,
          summary: `${mv.movementType || 'Transfer'} effective ${mv.effectiveDate}`,
          status: mv.status,
          canReturn: true,
          canReassign: true,
        });
      }
    }
  } catch (err) {
    console.error('Error fetching pending movements in workflow hub:', err);
  }

  // 6. SEPARATION / RESIGNATION REQUESTS (Pending Approval)
  try {
    // Sync any RESIGNATION separation_cases created without a resignation_requests row (serialized & deduplicated)
    await syncMissingResignationRequests(params.companyId);

    const pendingResignations = await db
      .select({
        id: resignationRequests.id,
        resignationNumber: resignationRequests.resignationNumber,
        caseId: resignationRequests.caseId,
        employeeId: resignationRequests.employeeId,
        firstName: employees.firstName,
        lastName: employees.lastName,
        employeeCode: employees.employeeId,
        departmentName: departments.departmentName,
        reportingToEmployeeId: employees.reportingToEmployeeId,
        proposedLastWorkingDate: resignationRequests.proposedLastWorkingDate,
        noticePeriodDays: resignationRequests.noticePeriodDays,
        reasonCategory: resignationRequests.reasonCategory,
        reasonDetails: resignationRequests.reasonDetails,
        status: resignationRequests.status,
        submissionDate: resignationRequests.submissionDate,
        createdAt: resignationRequests.createdAt,
      })
      .from(resignationRequests)
      .innerJoin(employees, eq(resignationRequests.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(
        and(
          inArray(resignationRequests.status, ['SUBMITTED', 'PENDING_MANAGER_APPROVAL', 'PENDING_HR_APPROVAL']),
          params.companyId ? eq(resignationRequests.companyId, params.companyId) : sql`TRUE`
        )
      )
      .orderBy(desc(resignationRequests.createdAt))
      .limit(50);

    for (const rsg of pendingResignations) {
      const isSelf = currentEmp?.id === rsg.employeeId;
      if (isSelf) continue;

      const isSubordinate = supervisorEmpIds.includes(rsg.reportingToEmployeeId || '');
      const isManagerStage = rsg.status === 'SUBMITTED' || rsg.status === 'PENDING_MANAGER_APPROVAL';
      const authorized = isHrOrAdmin || (isManagerStage && isSubordinate);

      if (authorized) {
        const created = rsg.createdAt ? new Date(rsg.createdAt) : now;
        const hoursElapsed = Math.floor((now.getTime() - created.getTime()) / (1000 * 60 * 60));
        const slaHours = 48;
        const isDelegated = delegatorEmployeeIds.includes(rsg.reportingToEmployeeId || '');

        items.push({
          id: `separation_${rsg.id}`,
          rawId: rsg.id,
          module: 'Separation',
          requestType: 'Resignation Request',
          referenceNumber: rsg.resignationNumber || `RSG-${rsg.id.slice(0, 8)}`,
          employeeId: rsg.employeeId,
          employeeName: `${rsg.firstName} ${rsg.lastName || ''}`.trim(),
          employeeCode: rsg.employeeCode,
          departmentName: rsg.departmentName || 'General',
          submissionDate: created.toISOString(),
          currentLevelOrder: rsg.status === 'PENDING_HR_APPROVAL' ? 2 : 1,
          currentLevelName: rsg.status === 'PENDING_HR_APPROVAL' ? 'HR Final Signoff' : 'Manager / HR Review',
          slaHours,
          slaBreached: hoursElapsed > slaHours,
          hoursElapsed,
          summary: `Proposed LWD: ${rsg.proposedLastWorkingDate} (${rsg.noticePeriodDays}d notice) • ${(rsg.reasonCategory || 'RESIGNATION').replace(/_/g, ' ')}: ${rsg.reasonDetails || 'Resignation submitted'}`,
          status: rsg.status,
          canReturn: false,
          canReassign: false,
          isDelegated,
          delegatedBy: isDelegated ? 'Supervisor Authority' : undefined,
        });
      }
    }
  } catch (err) {
    console.error('Error fetching pending resignations in workflow hub:', err);
  }

  // Filter based on scopeType if requested
  if (params.scopeType === 'delegated') {
    return items.filter((i) => i.isDelegated);
  }
  if (params.scopeType === 'escalated') {
    return items.filter((i) => i.slaBreached);
  }

  return items;
}

/**
 * Universal action handler for approval items across all HRMS modules.
 */
export async function executeUniversalApprovalAction(params: {
  module: string;
  requestId: string;
  action: 'APPROVE' | 'REJECT' | 'RETURN' | 'REASSIGN';
  remarks?: string;
  reassignToUserId?: string;
  actorUserId: string;
  actorEmployeeId?: string;
  roleName?: string;
  isSuperAdmin?: boolean;
  ipAddress?: string;
  userAgent?: string;
}): Promise<{ success: boolean; message: string }> {
  const normModule = params.module.toUpperCase();
  const remarks = (params.remarks || '').trim();

  if (params.action === 'REJECT' && !remarks) {
    throw new Error('Mandatory governance requirement: Rejection remarks must be provided.');
  }

  if (params.action === 'REASSIGN' && !params.reassignToUserId) {
    throw new Error('Reassignment target user must be specified.');
  }

  const now = new Date();

  // 1. LEAVE ACTION
  if (normModule === 'LEAVE') {
    const [app] = await db.select().from(leaveApplications).where(eq(leaveApplications.id, params.requestId));
    if (!app) throw new Error('Leave application not found');

    if (params.action === 'APPROVE') {
      await db
        .update(leaveApplications)
        .set({
          status: 'APPROVED',
          approvalStatus: 'APPROVED',
          approvedBy: params.actorUserId,
          approvedAt: now,
          approvalRemarks: remarks || 'Approved via Centralized Workflow Engine',
          updatedAt: now,
        })
        .where(eq(leaveApplications.id, params.requestId));

      await db.insert(leaveApprovalHistory).values({
        applicationId: app.id,
        approverId: params.actorUserId,
        action: 'APPROVED',
        comments: remarks || 'Approved via Central Workflow Hub',
        actionDate: now,
      });

      // Emit central notification event to applicant
      NotificationService.emitEvent({
        eventType: 'LEAVE_APPROVED',
        sourceModule: 'LEAVE',
        sourceTransactionRef: app.id,
        employeeId: app.employeeId,
        recipientType: 'EMPLOYEE',
        category: 'LEAVE',
        priority: 'MEDIUM',
        templateCode: 'LEAVE_APPROVED',
        payload: {
          leave_type: 'Approved Leave',
          request_reference: app.applicationNumber || app.id.slice(0, 8),
          start_date: app.fromDate,
          end_date: app.toDate,
          approver_name: 'Authorized Approver',
        },
        actionUrl: '/leave/applications',
        requiredChannels: ['IN_APP', 'EMAIL'],
      }).catch((e) => console.warn('Could not emit leave approval notification:', e));

      return { success: true, message: 'Leave application approved successfully.' };
    } else if (params.action === 'REJECT') {
      await db
        .update(leaveApplications)
        .set({
          status: 'REJECTED',
          approvalStatus: 'REJECTED',
          approvalRemarks: remarks,
          updatedAt: now,
        })
        .where(eq(leaveApplications.id, params.requestId));

      await db.insert(leaveApprovalHistory).values({
        applicationId: app.id,
        approverId: params.actorUserId,
        action: 'REJECTED',
        comments: remarks,
        actionDate: now,
      });

      // Emit central notification event to applicant
      NotificationService.emitEvent({
        eventType: 'LEAVE_REJECTED',
        sourceModule: 'LEAVE',
        sourceTransactionRef: app.id,
        employeeId: app.employeeId,
        recipientType: 'EMPLOYEE',
        category: 'LEAVE',
        priority: 'HIGH',
        templateCode: 'LEAVE_REJECTED',
        payload: {
          request_reference: app.applicationNumber || app.id.slice(0, 8),
          start_date: app.fromDate,
          end_date: app.toDate,
          rejection_reason: remarks || 'Declined by approver',
        },
        actionUrl: '/leave/applications',
        requiredChannels: ['IN_APP', 'EMAIL'],
      }).catch((e) => console.warn('Could not emit leave rejection notification:', e));


      return { success: true, message: 'Leave application rejected.' };
    } else if (params.action === 'RETURN') {
      await db
        .update(leaveApplications)
        .set({
          status: 'PENDING_APPROVAL',
          approvalRemarks: `Returned for correction: ${remarks}`,
          updatedAt: now,
        })
        .where(eq(leaveApplications.id, params.requestId));

      await db.insert(leaveApprovalHistory).values({
        applicationId: app.id,
        approverId: params.actorUserId,
        action: 'RETURNED',
        comments: `Returned for clarification/correction: ${remarks}`,
        actionDate: now,
      });

      return { success: true, message: 'Leave application returned for correction.' };
    }
  }

  // 2. LOAN ACTION
  if (normModule === 'LOANS') {
    const [loan] = await db.select().from(loanApplications).where(eq(loanApplications.id, params.requestId));
    if (!loan) throw new Error('Loan application not found');

    const currentLvl = loan.currentApproverLevel || 1;

    if (params.action === 'APPROVE') {
      await db
        .update(loanApprovals)
        .set({
          action: 'APPROVED',
          approverUserId: params.actorUserId,
          comments: remarks || 'Approved via Workflow Engine',
          actionDate: now,
        })
        .where(
          and(
            eq(loanApprovals.applicationId, loan.id),
            eq(loanApprovals.levelOrder, currentLvl)
          )
        );

      const [nextStep] = await db
        .select()
        .from(loanApprovals)
        .where(
          and(
            eq(loanApprovals.applicationId, loan.id),
            eq(loanApprovals.levelOrder, currentLvl + 1)
          )
        );

      if (nextStep) {
        await db
          .update(loanApplications)
          .set({
            currentApproverLevel: currentLvl + 1,
            updatedAt: now,
          })
          .where(eq(loanApplications.id, loan.id));

        return {
          success: true,
          message: `Level ${currentLvl} approved. Advanced to Level ${currentLvl + 1} (${nextStep.levelName}).`,
        };
      } else {
        await db
          .update(loanApplications)
          .set({
            status: 'APPROVED',
            updatedAt: now,
          })
          .where(eq(loanApplications.id, loan.id));

        return { success: true, message: 'Final approval completed. Loan application approved.' };
      }
    } else if (params.action === 'REJECT') {
      await db
        .update(loanApprovals)
        .set({
          action: 'REJECTED',
          approverUserId: params.actorUserId,
          comments: remarks,
          actionDate: now,
        })
        .where(
          and(
            eq(loanApprovals.applicationId, loan.id),
            eq(loanApprovals.levelOrder, currentLvl)
          )
        );

      await db
        .update(loanApplications)
        .set({
          status: 'REJECTED',
          updatedAt: now,
        })
        .where(eq(loanApplications.id, loan.id));

      return { success: true, message: 'Loan application rejected.' };
    }
  }

  // 3. ATTENDANCE REGULARIZATION
  if (normModule === 'ATTENDANCE') {
    if (params.action === 'APPROVE') {
      await db
        .update(attendanceRegularizations)
        .set({
          status: 'APPROVED',
          approvedBy: params.actorUserId,
          approvalRemarks: remarks || 'Approved via Centralized Workflow Engine',
          approvedAt: now,
          updatedAt: now,
        })
        .where(eq(attendanceRegularizations.id, params.requestId));

      return { success: true, message: 'Attendance regularization approved.' };
    } else if (params.action === 'REJECT') {
      await db
        .update(attendanceRegularizations)
        .set({
          status: 'REJECTED',
          approvalRemarks: remarks,
          updatedAt: now,
        })
        .where(eq(attendanceRegularizations.id, params.requestId));

      return { success: true, message: 'Attendance regularization rejected.' };
    }
  }

  // 4. RECRUITMENT REQUISITION
  if (normModule === 'RECRUITMENT') {
    if (params.action === 'APPROVE') {
      await db
        .update(manpowerRequisitions)
        .set({
          status: 'APPROVED',
          updatedAt: now,
        })
        .where(eq(manpowerRequisitions.id, params.requestId));

      return { success: true, message: 'Manpower requisition approved.' };
    } else if (params.action === 'REJECT') {
      await db
        .update(manpowerRequisitions)
        .set({
          status: 'REJECTED',
          updatedAt: now,
        })
        .where(eq(manpowerRequisitions.id, params.requestId));

      return { success: true, message: 'Manpower requisition rejected.' };
    }
  }

  // 5. EMPLOYEE MOVEMENT
  if (normModule === 'MOVEMENT') {
    if (params.action === 'APPROVE') {
      await db
        .update(employeeMovementRequests)
        .set({
          status: 'APPROVED',
          approvedBy: params.actorUserId,
          approvedAt: now,
          approvalComments: remarks || 'Approved via Workflow Engine',
          updatedAt: now,
        })
        .where(eq(employeeMovementRequests.id, params.requestId));

      return { success: true, message: 'Employee movement approved.' };
    } else if (params.action === 'REJECT') {
      await db
        .update(employeeMovementRequests)
        .set({
          status: 'REJECTED',
          approvalComments: remarks,
          updatedAt: now,
        })
        .where(eq(employeeMovementRequests.id, params.requestId));

      return { success: true, message: 'Employee movement rejected.' };
    }
  }

  // 6. SEPARATION / RESIGNATION
  if (normModule === 'SEPARATION') {
    const [rsg] = await db
      .select()
      .from(resignationRequests)
      .where(eq(resignationRequests.id, params.requestId))
      .limit(1);

    if (!rsg) throw new Error('Resignation request not found');

    const todayStr = now.toISOString().split('T')[0];
    const upperRoles = (params.roleName || '').toUpperCase();
    const actorIsHrOrAdmin =
      Boolean(params.isSuperAdmin) ||
      upperRoles.includes('ADMIN') ||
      upperRoles.includes('HR') ||
      upperRoles.includes('DIRECTOR') ||
      upperRoles.includes('SUPER');

    if (params.action === 'APPROVE') {
      const isFinalHrApproval = actorIsHrOrAdmin || rsg.status === 'PENDING_HR_APPROVAL';
      const finalLwd = rsg.managerProposedLwd || rsg.proposedLastWorkingDate;

      if (!isFinalHrApproval) {
        await db
          .update(resignationRequests)
          .set({
            managerDecision: 'APPROVED',
            managerDecisionDate: todayStr,
            managerRemarks: remarks || 'Approved by Reporting Manager via Workflow Hub',
            status: 'PENDING_HR_APPROVAL',
            updatedAt: now,
          })
          .where(eq(resignationRequests.id, rsg.id));

        await db
          .update(separationCases)
          .set({
            status: 'APPROVAL_PENDING',
            currentStage: 'APPROVAL',
            updatedAt: now,
          })
          .where(eq(separationCases.id, rsg.caseId));

        await db.insert(separationCaseHistory).values({
          caseId: rsg.caseId,
          action: 'RESIGNATION_APPROVED',
          title: 'Resignation approved by Manager (Pending HR Signoff)',
          previousStatus: rsg.status,
          newStatus: 'PENDING_HR_APPROVAL',
          details: remarks || 'Approved via Centralized Workflow Engine',
          actionByUserId: params.actorUserId,
        });

        return { success: true, message: 'Manager approval recorded. Forwarded to HR for final signoff.' };
      }

      await db
        .update(resignationRequests)
        .set({
          hrDecision: 'APPROVED',
          hrDecisionDate: todayStr,
          hrRemarks: remarks || 'Approved via Centralized Workflow Engine',
          status: 'APPROVED',
          updatedAt: now,
        })
        .where(eq(resignationRequests.id, rsg.id));

      await db
        .update(separationCases)
        .set({
          status: 'NOTICE_PERIOD',
          currentStage: 'NOTICE_PERIOD',
          approvedLastWorkingDate: finalLwd,
          approvedByUserId: params.actorUserId,
          approvalDate: todayStr,
          approvalRemarks: remarks || 'Resignation approved and notice period active.',
          updatedAt: now,
        })
        .where(eq(separationCases.id, rsg.caseId));

      await db
        .update(employees)
        .set({
          employmentStatus: 'NOTICE_PERIOD',
          lastWorkingDate: finalLwd,
          updatedAt: now,
        })
        .where(eq(employees.id, rsg.employeeId));

      await cleanupPostExitUnpunchedAttendance(rsg.employeeId, finalLwd);

      await db.insert(separationCaseHistory).values({
        caseId: rsg.caseId,
        action: 'RESIGNATION_APPROVED',
        title: 'Resignation approved via Workflow Hub',
        previousStatus: rsg.status,
        newStatus: 'APPROVED',
        details: `Approved LWD: ${finalLwd}. Remarks: ${remarks || 'None'}`,
        actionByUserId: params.actorUserId,
      });

      return { success: true, message: 'Resignation approved. Employee moved to Notice Period.' };
    } else if (params.action === 'REJECT') {
      await db
        .update(resignationRequests)
        .set({
          status: 'REJECTED',
          ...(actorIsHrOrAdmin
            ? { hrDecision: 'REJECTED', hrDecisionDate: todayStr, hrRemarks: remarks }
            : { managerDecision: 'REJECTED', managerDecisionDate: todayStr, managerRemarks: remarks }),
          updatedAt: now,
        })
        .where(eq(resignationRequests.id, rsg.id));

      await db
        .update(separationCases)
        .set({
          status: 'REJECTED',
          rejectionReason: remarks,
          updatedAt: now,
        })
        .where(eq(separationCases.id, rsg.caseId));

      await db.insert(separationCaseHistory).values({
        caseId: rsg.caseId,
        action: 'RESIGNATION_REJECTED',
        title: 'Resignation rejected via Workflow Hub',
        previousStatus: rsg.status,
        newStatus: 'REJECTED',
        details: remarks,
        actionByUserId: params.actorUserId,
      });

      return { success: true, message: 'Resignation request rejected.' };
    }
  }

  return { success: true, message: `Action ${params.action} recorded.` };
}
