import { db } from '../../db/index.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import {
  leaveApplications,
  leaveTypes,
  leaveApprovalHistory,
  loanApplications,
  loanTypes,
  loanApprovals,
  attendanceRegularizations,
  attendanceOvertimeRecords,
  benefitClaims,
  employeeProfileChangeRequests,
  employeeHrServiceRequests,
  trainingRequests,
  erCases,
  suggestions,
  providentFundWithdrawalRequests,
  resignationRequests,
  users,
} from '../../db/schema.ts';
import { eq, and, desc, inArray, sql } from 'drizzle-orm';
import { releasePendingLeaveHold } from './leaveBalanceService.ts';
import {
  type RequestModule,
  type DisplayStatus,
  type RequestSummaryCounts,
  type TrackedRequest,
  type RequestDetailResponse,
  type RequestTrackerFilterParams,
  type TimelineEvent,
} from '../../types/requestTracker.ts';
import * as XLSX from '../../utils/excelAdapter.ts';
import { logAudit } from '../../middleware/audit.ts';
import { NotificationService } from './notificationService.ts';

function toIsoDate(d: any): string {
  if (!d) return new Date().toISOString();
  if (d instanceof Date) return d.toISOString();
  try {
    const parsed = new Date(d);
    return isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
  } catch {
    return new Date().toISOString();
  }
}

/**
 * Maps disparate internal module statuses to standardized display statuses.
 */
export function mapToDisplayStatus(module: RequestModule, internalStatus: string | null | undefined): DisplayStatus {
  if (!internalStatus) return 'SUBMITTED';
  const s = internalStatus.toUpperCase().trim();

  // 1. DRAFT
  if (s === 'DRAFT') return 'DRAFT';

  // 2. SUBMITTED
  if (s === 'SUBMITTED' || s === 'ACKNOWLEDGED' || s === 'NOMINATED') return 'SUBMITTED';

  // 3. PENDING APPROVAL
  if (
    s === 'PENDING' ||
    s === 'PENDING_APPROVAL' ||
    s === 'PENDING_HOD' ||
    s === 'PENDING_HR' ||
    s === 'APPROVAL_PENDING' ||
    s === 'REQUESTED' ||
    s === 'PENDING_MANAGER_APPROVAL' ||
    s === 'PENDING_HR_APPROVAL'
  ) {
    return 'PENDING_APPROVAL';
  }

  // 4. IN PROCESS
  if (
    s === 'UNDER_REVIEW' ||
    s === 'IN_REVIEW' ||
    s === 'IN_PROGRESS' ||
    s === 'INVESTIGATION' ||
    s === 'HEARING' ||
    s === 'DECISION_PENDING' ||
    s === 'RESOLUTION_PROPOSED' ||
    s === 'DISBURSEMENT_PENDING' ||
    s === 'VERIFIED' ||
    s === 'PAYROLL_POSTED' ||
    s === 'EVALUATION' ||
    s === 'ON_HOLD' ||
    s === 'ESCALATED' ||
    s === 'CALCULATED'
  ) {
    return 'IN_PROCESS';
  }

  // 5. APPROVED
  if (s === 'APPROVED' || s === 'PARTIALLY_APPROVED') return 'APPROVED';

  // 6. REJECTED
  if (s === 'REJECTED') return 'REJECTED';

  // 7. RETURNED FOR CORRECTION
  if (s === 'RETURNED' || s === 'RETURNED_FOR_CORRECTION') return 'RETURNED_FOR_CORRECTION';

  // 8. CANCELLED / WITHDRAWN
  if (
    s === 'CANCELLED' ||
    s === 'CANCELLATION_REQUESTED' ||
    s === 'WITHDRAWN' ||
    s === 'WITHDRAWAL_REQUESTED'
  ) {
    return 'CANCELLED';
  }

  // 9. COMPLETED
  if (
    s === 'COMPLETED' ||
    s === 'DISBURSED' ||
    s === 'RESOLVED' ||
    s === 'CLOSED' ||
    s === 'IMPLEMENTED' ||
    s === 'PAID'
  ) {
    return 'COMPLETED';
  }

  return 'SUBMITTED';
}

/**
 * Service to aggregate, summarize, inspect, and export all employee requests.
 */
export class RequestTrackerService {
  /**
   * Fetches all requests across 12 modules for an authenticated employee.
   */
  static async getAggregatedRequests(params: RequestTrackerFilterParams): Promise<{
    requests: TrackedRequest[];
    pagination: {
      total: number;
      page: number;
      pageSize: number;
      totalPages: number;
    };
    partialErrors?: string[];
  }> {
    const {
      employeeId,
      module = 'ALL',
      displayStatus = 'ALL',
      searchQuery = '',
      dateFrom,
      dateTo,
      sortBy = 'newest',
      page = 1,
      pageSize = 20,
    } = params;

    const allRequests: TrackedRequest[] = [];
    const partialErrors: string[] = [];

    // 1. LEAVE APPLICATIONS
    if (module === 'ALL' || module === 'LEAVE') {
      try {
        const leaves = await db
          .select({
            id: leaveApplications.id,
            applicationNumber: leaveApplications.applicationNumber,
            fromDate: leaveApplications.fromDate,
            toDate: leaveApplications.toDate,
            workingDaysDeducted: leaveApplications.workingDaysDeducted,
            reason: leaveApplications.reason,
            status: leaveApplications.status,
            supportingDocumentUrl: leaveApplications.supportingDocumentUrl,
            createdAt: leaveApplications.createdAt,
            updatedAt: leaveApplications.updatedAt,
            typeName: leaveTypes.leaveName,
            approverFirst: users.firstName,
            approverLast: users.lastName,
          })
          .from(leaveApplications)
          .leftJoin(leaveTypes, eq(leaveApplications.leaveTypeId, leaveTypes.id))
          .leftJoin(users, eq(leaveApplications.approvedBy, users.id))
          .where(eq(leaveApplications.employeeId, employeeId));

        leaves.forEach((l) => {
          const approverName = l.approverFirst ? `${l.approverFirst} ${l.approverLast}`.trim() : null;
          allRequests.push({
            id: l.id,
            rawId: l.id,
            reference: l.applicationNumber || `LA-${l.id.slice(0, 6)}`,
            module: 'LEAVE',
            moduleLabel: 'Leave Application',
            requestType: l.typeName || 'Leave',
            description: `${l.workingDaysDeducted} day(s) from ${l.fromDate} to ${l.toDate}`,
            remarks: l.reason,
            submissionDate: toIsoDate(l.createdAt),
            lastUpdatedDate: toIsoDate(l.updatedAt || l.createdAt),
            internalStatus: l.status,
            displayStatus: mapToDisplayStatus('LEAVE', l.status),
            pendingApprover: approverName || 'Reporting Manager / HR',
            amount: null,
            supportingDocUrl: l.supportingDocumentUrl,
            canCancel: ['SUBMITTED', 'PENDING_APPROVAL', 'PENDING_HOD', 'PENDING_HR', 'DRAFT'].includes(l.status),
            targetSubView: 'leave',
          });
        });
      } catch (err: any) {
        partialErrors.push(`Leave: ${err.message}`);
      }
    }

    // 2. LOANS & ADVANCES
    if (module === 'ALL' || module === 'LOAN') {
      try {
        const loans = await db
          .select({
            id: loanApplications.id,
            applicationNumber: loanApplications.applicationNumber,
            requestedAmount: loanApplications.requestedAmount,
            requestedTenureMonths: loanApplications.requestedTenureMonths,
            purpose: loanApplications.purpose,
            status: loanApplications.status,
            submittedAt: loanApplications.submittedAt,
            createdAt: loanApplications.createdAt,
            updatedAt: loanApplications.updatedAt,
            typeName: loanTypes.typeName,
          })
          .from(loanApplications)
          .leftJoin(loanTypes, eq(loanApplications.loanTypeId, loanTypes.id))
          .where(eq(loanApplications.employeeId, employeeId));

        loans.forEach((la) => {
          allRequests.push({
            id: la.id,
            rawId: la.id,
            reference: la.applicationNumber || `LOAN-${la.id.slice(0, 6)}`,
            module: 'LOAN',
            moduleLabel: 'Loan / Advance Application',
            requestType: la.typeName || 'Loan / Advance',
            description: `Rs. ${Number(la.requestedAmount || 0).toLocaleString()} (${la.requestedTenureMonths || 12} installments)`,
            remarks: la.purpose,
            submissionDate: toIsoDate(la.submittedAt || la.createdAt),
            lastUpdatedDate: toIsoDate(la.updatedAt || la.createdAt),
            internalStatus: la.status || 'SUBMITTED',
            displayStatus: mapToDisplayStatus('LOAN', la.status),
            pendingApprover: 'Finance / HR Approver',
            amount: Number(la.requestedAmount || 0),
            supportingDocUrl: null,
            canCancel: ['SUBMITTED', 'DRAFT'].includes(la.status || ''),
            targetSubView: 'loans',
          });
        });
      } catch (err: any) {
        partialErrors.push(`Loans: ${err.message}`);
      }
    }

    // 3. ATTENDANCE REGULARIZATIONS
    if (module === 'ALL' || module === 'ATTENDANCE_REGULARIZATION') {
      try {
        const regs = await db
          .select({
            id: attendanceRegularizations.id,
            attendanceDate: attendanceRegularizations.attendanceDate,
            regularizationType: attendanceRegularizations.regularizationType,
            requestedIn: attendanceRegularizations.requestedIn,
            requestedOut: attendanceRegularizations.requestedOut,
            reason: attendanceRegularizations.reason,
            supportingDocumentUrl: attendanceRegularizations.supportingDocumentUrl,
            status: attendanceRegularizations.status,
            requestedAt: attendanceRegularizations.requestedAt,
            createdAt: attendanceRegularizations.createdAt,
            updatedAt: attendanceRegularizations.updatedAt,
            approverFirst: users.firstName,
            approverLast: users.lastName,
          })
          .from(attendanceRegularizations)
          .leftJoin(users, eq(attendanceRegularizations.approvedBy, users.id))
          .where(eq(attendanceRegularizations.employeeId, employeeId));

        regs.forEach((r) => {
          const approverName = r.approverFirst ? `${r.approverFirst} ${r.approverLast}`.trim() : null;
          allRequests.push({
            id: r.id,
            rawId: r.id,
            reference: `REG-${r.id.slice(0, 8).toUpperCase()}`,
            module: 'ATTENDANCE_REGULARIZATION',
            moduleLabel: 'Attendance Regularization',
            requestType: r.regularizationType?.replace(/_/g, ' ') || 'Regularization',
            description: `${r.regularizationType?.replace(/_/g, ' ')} on ${r.attendanceDate} (In: ${r.requestedIn || '-'}, Out: ${r.requestedOut || '-'})`,
            remarks: r.reason,
            submissionDate: toIsoDate(r.requestedAt || r.createdAt),
            lastUpdatedDate: toIsoDate(r.updatedAt || r.createdAt),
            internalStatus: r.status,
            displayStatus: mapToDisplayStatus('ATTENDANCE_REGULARIZATION', r.status),
            pendingApprover: approverName || 'Supervisor / HOD',
            amount: null,
            supportingDocUrl: r.supportingDocumentUrl,
            canCancel: ['SUBMITTED', 'DRAFT'].includes(r.status),
            targetSubView: 'regularization',
          });
        });
      } catch (err: any) {
        partialErrors.push(`Attendance Regularization: ${err.message}`);
      }
    }

    // 4. OVERTIME REQUESTS
    if (module === 'ALL' || module === 'OVERTIME') {
      try {
        const ots = await db
          .select({
            id: attendanceOvertimeRecords.id,
            overtimeDate: attendanceOvertimeRecords.overtimeDate,
            overtimeType: attendanceOvertimeRecords.overtimeType,
            requestedHours: attendanceOvertimeRecords.requestedHours,
            approvedHours: attendanceOvertimeRecords.approvedHours,
            status: attendanceOvertimeRecords.status,
            approvalRemarks: attendanceOvertimeRecords.approvalRemarks,
            createdAt: attendanceOvertimeRecords.createdAt,
            updatedAt: attendanceOvertimeRecords.updatedAt,
            approverFirst: users.firstName,
            approverLast: users.lastName,
          })
          .from(attendanceOvertimeRecords)
          .leftJoin(users, eq(attendanceOvertimeRecords.approvedBy, users.id))
          .where(eq(attendanceOvertimeRecords.employeeId, employeeId));

        ots.forEach((ot) => {
          const approverName = ot.approverFirst ? `${ot.approverFirst} ${ot.approverLast}`.trim() : null;
          allRequests.push({
            id: ot.id,
            rawId: ot.id,
            reference: `OT-${ot.id.slice(0, 8).toUpperCase()}`,
            module: 'OVERTIME',
            moduleLabel: 'Overtime Request',
            requestType: ot.overtimeType?.replace(/_/g, ' ') || 'Overtime',
            description: `${ot.overtimeType?.replace(/_/g, ' ')} on ${ot.overtimeDate} - ${ot.requestedHours || '0.00'} hrs requested`,
            remarks: ot.approvalRemarks,
            submissionDate: toIsoDate(ot.createdAt),
            lastUpdatedDate: toIsoDate(ot.updatedAt || ot.createdAt),
            internalStatus: ot.status,
            displayStatus: mapToDisplayStatus('OVERTIME', ot.status),
            pendingApprover: approverName || 'Supervisor / HOD',
            amount: null,
            supportingDocUrl: null,
            canCancel: ['REQUESTED'].includes(ot.status),
            targetSubView: 'overtime',
          });
        });
      } catch (err: any) {
        partialErrors.push(`Overtime: ${err.message}`);
      }
    }

    // 5. BENEFIT & EXPENSE CLAIMS
    if (module === 'ALL' || module === 'CLAIM') {
      try {
        const claims = await db
          .select({
            id: benefitClaims.id,
            claimReference: benefitClaims.claimReference,
            categoryCode: benefitClaims.categoryCode,
            claimDate: benefitClaims.claimDate,
            claimedAmount: benefitClaims.claimedAmount,
            approvedAmount: benefitClaims.approvedAmount,
            expenseDescription: benefitClaims.expenseDescription,
            receiptDocsUrl: benefitClaims.receiptDocsUrl,
            status: benefitClaims.status,
            remarks: benefitClaims.remarks,
            createdAt: benefitClaims.createdAt,
            updatedAt: benefitClaims.updatedAt,
            approverFirst: users.firstName,
            approverLast: users.lastName,
          })
          .from(benefitClaims)
          .leftJoin(users, eq(benefitClaims.approvedBy, users.id))
          .where(eq(benefitClaims.employeeId, employeeId));

        claims.forEach((c) => {
          const approverName = c.approverFirst ? `${c.approverFirst} ${c.approverLast}`.trim() : null;
          allRequests.push({
            id: c.id,
            rawId: c.id,
            reference: c.claimReference || `CLM-${c.id.slice(0, 6)}`,
            module: 'CLAIM',
            moduleLabel: 'Claims & Expenses',
            requestType: c.categoryCode?.replace(/_/g, ' ') || 'Expense Claim',
            description: `Rs. ${Number(c.claimedAmount || 0).toLocaleString()} for ${c.expenseDescription?.slice(0, 40) || 'Expense'}`,
            remarks: c.remarks || c.expenseDescription,
            submissionDate: toIsoDate(c.claimDate || c.createdAt),
            lastUpdatedDate: toIsoDate(c.updatedAt || c.createdAt),
            internalStatus: c.status,
            displayStatus: mapToDisplayStatus('CLAIM', c.status),
            pendingApprover: approverName || 'Accounts / Supervisor',
            amount: Number(c.claimedAmount || 0),
            supportingDocUrl: c.receiptDocsUrl,
            canCancel: ['SUBMITTED'].includes(c.status),
            targetSubView: 'claims',
          });
        });
      } catch (err: any) {
        partialErrors.push(`Claims: ${err.message}`);
      }
    }

    // 6. PROFILE CHANGE REQUESTS
    if (module === 'ALL' || module === 'PROFILE_CHANGE') {
      try {
        const pcrs = await db
          .select({
            id: employeeProfileChangeRequests.id,
            fieldName: employeeProfileChangeRequests.fieldName,
            fieldLabel: employeeProfileChangeRequests.fieldLabel,
            currentValue: employeeProfileChangeRequests.currentValue,
            requestedValue: employeeProfileChangeRequests.requestedValue,
            reason: employeeProfileChangeRequests.reason,
            supportingDocUrl: employeeProfileChangeRequests.supportingDocUrl,
            status: employeeProfileChangeRequests.status,
            requestedAt: employeeProfileChangeRequests.requestedAt,
            createdAt: employeeProfileChangeRequests.createdAt,
            updatedAt: employeeProfileChangeRequests.updatedAt,
            approverFirst: users.firstName,
            approverLast: users.lastName,
          })
          .from(employeeProfileChangeRequests)
          .leftJoin(users, eq(employeeProfileChangeRequests.approvedBy, users.id))
          .where(eq(employeeProfileChangeRequests.employeeId, employeeId));

        pcrs.forEach((p) => {
          const approverName = p.approverFirst ? `${p.approverFirst} ${p.approverLast}`.trim() : null;
          allRequests.push({
            id: p.id,
            rawId: p.id,
            reference: `PCR-${p.id.slice(0, 8).toUpperCase()}`,
            module: 'PROFILE_CHANGE',
            moduleLabel: 'Profile Update',
            requestType: p.fieldLabel || p.fieldName,
            description: `Update ${p.fieldLabel} to "${p.requestedValue}"`,
            remarks: p.reason,
            submissionDate: toIsoDate(p.requestedAt || p.createdAt),
            lastUpdatedDate: toIsoDate(p.updatedAt || p.createdAt),
            internalStatus: p.status,
            displayStatus: mapToDisplayStatus('PROFILE_CHANGE', p.status),
            pendingApprover: approverName || 'HR Records Administrator',
            amount: null,
            supportingDocUrl: p.supportingDocUrl,
            canCancel: ['PENDING'].includes(p.status),
            targetSubView: 'profile-change',
          });
        });
      } catch (err: any) {
        partialErrors.push(`Profile Change: ${err.message}`);
      }
    }

    // 7. HR SERVICE REQUESTS / LETTERS
    if (module === 'ALL' || module === 'HR_SERVICE') {
      try {
        const hrs = await db
          .select({
            id: employeeHrServiceRequests.id,
            requestNumber: employeeHrServiceRequests.requestNumber,
            requestType: employeeHrServiceRequests.requestType,
            subject: employeeHrServiceRequests.subject,
            description: employeeHrServiceRequests.description,
            supportingDocUrl: employeeHrServiceRequests.supportingDocUrl,
            issuedDocUrl: employeeHrServiceRequests.issuedDocUrl,
            status: employeeHrServiceRequests.status,
            createdAt: employeeHrServiceRequests.createdAt,
            updatedAt: employeeHrServiceRequests.updatedAt,
            assigneeFirst: users.firstName,
            assigneeLast: users.lastName,
          })
          .from(employeeHrServiceRequests)
          .leftJoin(users, eq(employeeHrServiceRequests.assignedTo, users.id))
          .where(eq(employeeHrServiceRequests.employeeId, employeeId));

        hrs.forEach((h) => {
          const assigneeName = h.assigneeFirst ? `${h.assigneeFirst} ${h.assigneeLast}`.trim() : null;
          allRequests.push({
            id: h.id,
            rawId: h.id,
            reference: h.requestNumber,
            module: 'HR_SERVICE',
            moduleLabel: 'HR Service Request',
            requestType: h.requestType?.replace(/_/g, ' ') || 'HR Service',
            description: h.subject,
            remarks: h.description,
            submissionDate: toIsoDate(h.createdAt),
            lastUpdatedDate: toIsoDate(h.updatedAt || h.createdAt),
            internalStatus: h.status,
            displayStatus: mapToDisplayStatus('HR_SERVICE', h.status),
            pendingApprover: assigneeName || 'HR Operations Desk',
            amount: null,
            supportingDocUrl: h.issuedDocUrl || h.supportingDocUrl,
            canCancel: ['SUBMITTED'].includes(h.status),
            targetSubView: 'hr-requests',
          });
        });
      } catch (err: any) {
        partialErrors.push(`HR Service: ${err.message}`);
      }
    }

    // 8. TRAINING REQUESTS
    if (module === 'ALL' || module === 'TRAINING') {
      try {
        const trainings = await db
          .select({
            id: trainingRequests.id,
            requestCode: trainingRequests.requestCode,
            trainingType: trainingRequests.trainingType,
            justification: trainingRequests.justification,
            estimatedCost: trainingRequests.estimatedCost,
            approvalStatus: trainingRequests.approvalStatus,
            createdAt: trainingRequests.createdAt,
            updatedAt: trainingRequests.updatedAt,
            approverFirst: users.firstName,
            approverLast: users.lastName,
          })
          .from(trainingRequests)
          .leftJoin(users, eq(trainingRequests.approvedBy, users.id))
          .where(eq(trainingRequests.employeeId, employeeId));

        trainings.forEach((tr) => {
          const approverName = tr.approverFirst ? `${tr.approverFirst} ${tr.approverLast}`.trim() : null;
          allRequests.push({
            id: tr.id,
            rawId: tr.id,
            reference: tr.requestCode || `TR-${tr.id.slice(0, 6)}`,
            module: 'TRAINING',
            moduleLabel: 'Training Request',
            requestType: `${tr.trainingType || 'Internal'} Training`,
            description: tr.justification?.slice(0, 60) || 'Skill enhancement nomination',
            remarks: tr.justification,
            submissionDate: toIsoDate(tr.createdAt),
            lastUpdatedDate: toIsoDate(tr.updatedAt || tr.createdAt),
            internalStatus: tr.approvalStatus,
            displayStatus: mapToDisplayStatus('TRAINING', tr.approvalStatus),
            pendingApprover: approverName || 'Training / L&D Head',
            amount: Number(tr.estimatedCost || 0),
            supportingDocUrl: null,
            canCancel: ['SUBMITTED', 'DRAFT'].includes(tr.approvalStatus),
            targetSubView: 'training',
          });
        });
      } catch (err: any) {
        partialErrors.push(`Training: ${err.message}`);
      }
    }

    // 9. GRIEVANCES & ER CASES
    if (module === 'ALL' || module === 'GRIEVANCE') {
      try {
        const grvs = await db
          .select({
            id: erCases.id,
            caseNumber: erCases.caseNumber,
            caseType: erCases.caseType,
            subject: erCases.subject,
            description: erCases.description,
            status: erCases.status,
            createdAt: erCases.createdAt,
            updatedAt: erCases.updatedAt,
          })
          .from(erCases)
          .where(and(eq(erCases.employeeId, employeeId), eq(erCases.isAnonymous, false)));

        grvs.forEach((g) => {
          allRequests.push({
            id: g.id,
            rawId: g.id,
            reference: g.caseNumber,
            module: 'GRIEVANCE',
            moduleLabel: 'Grievance / ER Case',
            requestType: g.caseType || 'Grievance',
            description: g.subject,
            remarks: 'Confidential Employee Relations Review',
            submissionDate: toIsoDate(g.createdAt),
            lastUpdatedDate: toIsoDate(g.updatedAt || g.createdAt),
            internalStatus: g.status,
            displayStatus: mapToDisplayStatus('GRIEVANCE', g.status),
            pendingApprover: 'ER Officer / Panel',
            amount: null,
            supportingDocUrl: null,
            canCancel: ['SUBMITTED', 'DRAFT'].includes(g.status),
            targetSubView: 'grievances',
          });
        });
      } catch (err: any) {
        partialErrors.push(`Grievances: ${err.message}`);
      }
    }

    // 10. SUGGESTION BOX
    if (module === 'ALL' || module === 'SUGGESTION') {
      try {
        const suggs = await db
          .select({
            id: suggestions.id,
            refNumber: suggestions.refNumber,
            category: suggestions.category,
            title: suggestions.title,
            description: suggestions.description,
            status: suggestions.status,
            createdAt: suggestions.createdAt,
            updatedAt: suggestions.updatedAt,
          })
          .from(suggestions)
          .where(and(eq(suggestions.employeeId, employeeId), eq(suggestions.isAnonymous, false)));

        suggs.forEach((s) => {
          allRequests.push({
            id: s.id,
            rawId: s.id,
            reference: s.refNumber,
            module: 'SUGGESTION',
            moduleLabel: 'Suggestion Box',
            requestType: s.category?.replace(/_/g, ' ') || 'Suggestion',
            description: s.title,
            remarks: s.description,
            submissionDate: toIsoDate(s.createdAt),
            lastUpdatedDate: toIsoDate(s.updatedAt || s.createdAt),
            internalStatus: s.status,
            displayStatus: mapToDisplayStatus('SUGGESTION', s.status),
            pendingApprover: 'Innovation / CI Committee',
            amount: null,
            supportingDocUrl: null,
            canCancel: ['SUBMITTED'].includes(s.status),
            targetSubView: 'dashboard',
          });
        });
      } catch (err: any) {
        partialErrors.push(`Suggestions: ${err.message}`);
      }
    }

    // 11. PROVIDENT FUND WITHDRAWALS
    if (module === 'ALL' || module === 'PF_WITHDRAWAL') {
      try {
        const pfws = await db
          .select({
            id: providentFundWithdrawalRequests.id,
            requestType: providentFundWithdrawalRequests.requestType,
            requestedAmount: providentFundWithdrawalRequests.requestedAmount,
            reason: providentFundWithdrawalRequests.reason,
            status: providentFundWithdrawalRequests.status,
            createdAt: providentFundWithdrawalRequests.createdAt,
            updatedAt: providentFundWithdrawalRequests.updatedAt,
            approverFirst: users.firstName,
            approverLast: users.lastName,
          })
          .from(providentFundWithdrawalRequests)
          .leftJoin(users, eq(providentFundWithdrawalRequests.approvedBy, users.id))
          .where(eq(providentFundWithdrawalRequests.employeeId, employeeId));

        pfws.forEach((pf) => {
          const approverName = pf.approverFirst ? `${pf.approverFirst} ${pf.approverLast}`.trim() : null;
          allRequests.push({
            id: pf.id,
            rawId: pf.id,
            reference: `PFW-${pf.id.slice(0, 8).toUpperCase()}`,
            module: 'PF_WITHDRAWAL',
            moduleLabel: 'Provident Fund',
            requestType: pf.requestType?.replace(/_/g, ' ') || 'PF Withdrawal',
            description: `Rs. ${Number(pf.requestedAmount || 0).toLocaleString()} (${pf.requestType?.replace(/_/g, ' ')})`,
            remarks: pf.reason,
            submissionDate: toIsoDate(pf.createdAt),
            lastUpdatedDate: toIsoDate(pf.updatedAt || pf.createdAt),
            internalStatus: pf.status,
            displayStatus: mapToDisplayStatus('PF_WITHDRAWAL', pf.status),
            pendingApprover: approverName || 'PF Board / Trustees',
            amount: Number(pf.requestedAmount || 0),
            supportingDocUrl: null,
            canCancel: ['SUBMITTED'].includes(pf.status),
            targetSubView: 'loans',
          });
        });
      } catch (err: any) {
        partialErrors.push(`PF Withdrawals: ${err.message}`);
      }
    }

    // 12. RESIGNATION / SEPARATION
    if (module === 'ALL' || module === 'RESIGNATION') {
      try {
        const rsgs = await db
          .select({
            id: resignationRequests.id,
            resignationNumber: resignationRequests.resignationNumber,
            reasonCategory: resignationRequests.reasonCategory,
            reasonDetails: resignationRequests.reasonDetails,
            proposedLastWorkingDate: resignationRequests.proposedLastWorkingDate,
            noticePeriodDays: resignationRequests.noticePeriodDays,
            supportingDocUrl: resignationRequests.supportingDocUrl,
            status: resignationRequests.status,
            submissionDate: resignationRequests.submissionDate,
            createdAt: resignationRequests.createdAt,
          })
          .from(resignationRequests)
          .where(eq(resignationRequests.employeeId, employeeId));

        rsgs.forEach((r) => {
          allRequests.push({
            id: r.id,
            rawId: r.id,
            reference: r.resignationNumber,
            module: 'RESIGNATION',
            moduleLabel: 'Resignation / Separation',
            requestType: r.reasonCategory?.replace(/_/g, ' ') || 'Resignation',
            description: `Proposed LWD: ${r.proposedLastWorkingDate} (Notice: ${r.noticePeriodDays} days)`,
            remarks: r.reasonDetails,
            submissionDate: toIsoDate(r.submissionDate || r.createdAt),
            lastUpdatedDate: toIsoDate(r.createdAt),
            internalStatus: r.status,
            displayStatus: mapToDisplayStatus('RESIGNATION', r.status),
            pendingApprover: 'Manager / HR Separation Desk',
            amount: null,
            supportingDocUrl: r.supportingDocUrl,
            canCancel: ['SUBMITTED', 'PENDING_MANAGER_APPROVAL', 'PENDING_HR_APPROVAL'].includes(r.status),
            targetSubView: 'profile',
          });
        });
      } catch (err: any) {
        partialErrors.push(`Resignation: ${err.message}`);
      }
    }

    // Apply Filters in Memory
    let filtered = allRequests.filter((r) => {
      // Status filter
      if (displayStatus !== 'ALL') {
        if (displayStatus === 'ACTIVE') {
          if (['COMPLETED', 'CANCELLED', 'REJECTED'].includes(r.displayStatus)) return false;
        } else if (displayStatus === 'PENDING') {
          if (!['SUBMITTED', 'PENDING_APPROVAL', 'IN_PROCESS'].includes(r.displayStatus)) return false;
        } else if (displayStatus === 'COMPLETED') {
          if (r.displayStatus !== 'COMPLETED') return false;
        } else if (displayStatus === 'CANCELLED') {
          if (r.displayStatus !== 'CANCELLED') return false;
        } else {
          if (r.displayStatus !== displayStatus) return false;
        }
      }

      // Date Range filter
      if (dateFrom) {
        const fromTime = new Date(dateFrom).getTime();
        const subTime = new Date(r.submissionDate).getTime();
        if (subTime < fromTime) return false;
      }
      if (dateTo) {
        const toTime = new Date(`${dateTo}T23:59:59.999Z`).getTime();
        const subTime = new Date(r.submissionDate).getTime();
        if (subTime > toTime) return false;
      }

      // Search Query filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchRef = r.reference.toLowerCase().includes(q);
        const matchMod = r.moduleLabel.toLowerCase().includes(q);
        const matchType = r.requestType.toLowerCase().includes(q);
        const matchDesc = r.description.toLowerCase().includes(q);
        const matchRemarks = r.remarks?.toLowerCase().includes(q);
        const matchAppr = r.pendingApprover?.toLowerCase().includes(q);
        if (!matchRef && !matchMod && !matchType && !matchDesc && !matchRemarks && !matchAppr) {
          return false;
        }
      }

      return true;
    });

    // Sorting
    filtered.sort((a, b) => {
      if (sortBy === 'oldest') {
        return new Date(a.submissionDate).getTime() - new Date(b.submissionDate).getTime();
      }
      if (sortBy === 'lastUpdated') {
        return new Date(b.lastUpdatedDate).getTime() - new Date(a.lastUpdatedDate).getTime();
      }
      // default: newest
      return new Date(b.submissionDate).getTime() - new Date(a.submissionDate).getTime();
    });

    // Pagination
    const total = filtered.length;
    const pageNum = Math.max(1, page);
    const pageSizeNum = Math.max(1, pageSize);
    const totalPages = Math.ceil(total / pageSizeNum) || 1;
    const offset = (pageNum - 1) * pageSizeNum;
    const paginated = filtered.slice(offset, offset + pageSizeNum);

    return {
      requests: paginated,
      pagination: {
        total,
        page: pageNum,
        pageSize: pageSizeNum,
        totalPages,
      },
      partialErrors: partialErrors.length ? partialErrors : undefined,
    };
  }

  /**
   * Calculates dashboard summary counts from live records.
   */
  static async getRequestSummaryCounts(employeeId: string): Promise<RequestSummaryCounts> {
    const result = await this.getAggregatedRequests({
      employeeId,
      module: 'ALL',
      displayStatus: 'ALL',
      pageSize: 5000,
    });

    const counts: RequestSummaryCounts = {
      total: result.requests.length,
      draft: 0,
      submitted: 0,
      pendingApproval: 0,
      inProcess: 0,
      approved: 0,
      rejected: 0,
      returnedForCorrection: 0,
      cancelled: 0,
      completed: 0,
    };

    result.requests.forEach((r) => {
      switch (r.displayStatus) {
        case 'DRAFT':
          counts.draft++;
          break;
        case 'SUBMITTED':
          counts.submitted++;
          break;
        case 'PENDING_APPROVAL':
          counts.pendingApproval++;
          break;
        case 'IN_PROCESS':
          counts.inProcess++;
          break;
        case 'APPROVED':
          counts.approved++;
          break;
        case 'REJECTED':
          counts.rejected++;
          break;
        case 'RETURNED_FOR_CORRECTION':
          counts.returnedForCorrection++;
          break;
        case 'CANCELLED':
          counts.cancelled++;
          break;
        case 'COMPLETED':
          counts.completed++;
          break;
      }
    });

    return counts;
  }

  /**
   * Retrieves request details and historical approval timeline.
   */
  static async getRequestDetailsWithTimeline(
    module: RequestModule,
    id: string,
    employeeId: string
  ): Promise<RequestDetailResponse> {
    const agg = await this.getAggregatedRequests({
      employeeId,
      module,
      displayStatus: 'ALL',
      pageSize: 5000,
    });

    const request = agg.requests.find((r) => r.id === id || r.rawId === id);
    if (!request) {
      throw new Error(`Request not found or you do not have permission to access it.`);
    }

    let originalFields: Record<string, any> = {};
    const timeline: TimelineEvent[] = [];

    // Timeline Event 1: Initial Submission
    timeline.push({
      title: 'Request Submitted',
      date: request.submissionDate,
      action: 'SUBMITTED',
      comments: request.remarks || `Submitted for ${request.moduleLabel}`,
      statusBadge: 'SUBMITTED',
    });

    if (module === 'LEAVE') {
      const [l] = await db.select().from(leaveApplications).where(eq(leaveApplications.id, id));
      originalFields = l || {};

      // Multi-level approval history
      const history = await db
        .select({
          id: leaveApprovalHistory.id,
          levelOrder: leaveApprovalHistory.levelOrder,
          levelName: leaveApprovalHistory.levelName,
          action: leaveApprovalHistory.action,
          comments: leaveApprovalHistory.comments,
          actionDate: leaveApprovalHistory.actionDate,
          userFirst: users.firstName,
          userLast: users.lastName,
        })
        .from(leaveApprovalHistory)
        .leftJoin(users, eq(leaveApprovalHistory.approverId, users.id))
        .where(eq(leaveApprovalHistory.applicationId, id))
        .orderBy(leaveApprovalHistory.actionDate);

      history.forEach((h) => {
        const actorName = h.userFirst ? `${h.userFirst} ${h.userLast}`.trim() : undefined;
        timeline.push({
          title: `${h.levelName || 'Approval Step'} - ${h.action}`,
          date: toIsoDate(h.actionDate),
          actorName,
          actorRole: h.levelName || 'Approver',
          action: h.action,
          comments: h.comments || undefined,
          statusBadge: mapToDisplayStatus('LEAVE', h.action),
        });
      });
    } else if (module === 'LOAN') {
      const [la] = await db.select().from(loanApplications).where(eq(loanApplications.id, id));
      originalFields = la || {};

      const history = await db
        .select({
          id: loanApprovals.id,
          levelOrder: loanApprovals.levelOrder,
          levelName: loanApprovals.levelName,
          approverRole: loanApprovals.approverRole,
          action: loanApprovals.action,
          comments: loanApprovals.comments,
          actionDate: loanApprovals.actionDate,
          userFirst: users.firstName,
          userLast: users.lastName,
        })
        .from(loanApprovals)
        .leftJoin(users, eq(loanApprovals.approverUserId, users.id))
        .where(eq(loanApprovals.applicationId, id))
        .orderBy(loanApprovals.levelOrder);

      history.forEach((h) => {
        const actorName = h.userFirst ? `${h.userFirst} ${h.userLast}`.trim() : undefined;
        timeline.push({
          title: `${h.levelName || 'Review Step'} - ${h.action}`,
          date: toIsoDate(h.actionDate || la?.updatedAt),
          actorName,
          actorRole: h.approverRole || 'Approver',
          action: h.action || 'REVIEW',
          comments: h.comments || undefined,
          statusBadge: mapToDisplayStatus('LOAN', h.action),
        });
      });
    } else {
      // General single/dual-stage requests
      if (['APPROVED', 'COMPLETED', 'REJECTED'].includes(request.displayStatus)) {
        timeline.push({
          title: `Request ${request.displayStatus === 'APPROVED' ? 'Approved' : request.displayStatus === 'REJECTED' ? 'Rejected' : 'Completed'}`,
          date: request.lastUpdatedDate,
          actorName: request.pendingApprover || undefined,
          action: request.internalStatus,
          comments: request.remarks || `Decision rendered on ${request.moduleLabel}`,
          statusBadge: request.displayStatus,
        });
      } else if (request.displayStatus === 'CANCELLED') {
        timeline.push({
          title: 'Request Cancelled / Withdrawn',
          date: request.lastUpdatedDate,
          action: 'CANCELLED',
          comments: 'Withdrawn by employee',
          statusBadge: 'CANCELLED',
        });
      }
    }

    return {
      request,
      originalFields,
      timeline,
    };
  }

  /**
   * Safely cancels/withdraws a pending request invoking the original module's business rules.
   */
  static async cancelRequest(
    module: RequestModule,
    id: string,
    employeeId: string,
    reason?: string
  ): Promise<{ success: boolean; message: string }> {
    if (module === 'LEAVE') {
      const pendingStatuses = ['SUBMITTED', 'PENDING_APPROVAL', 'PENDING_HOD', 'PENDING_HR', 'DRAFT'];
      const [l] = await db
        .select()
        .from(leaveApplications)
        .where(and(eq(leaveApplications.id, id), eq(leaveApplications.employeeId, employeeId)));

      if (!l) throw new Error('Leave application not found or unauthorized.');
      if (!pendingStatuses.includes(l.status)) {
        throw new Error('Only pending or draft leave applications can be cancelled.');
      }

      const cancelledApp = await db.transaction(async (tx) => {
        const [updated] = await tx
          .update(leaveApplications)
          .set({
            status: 'CANCELLED',
            cancellationStatus: 'APPROVED',
            cancellationDate: new Date(),
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(leaveApplications.id, id),
              eq(leaveApplications.employeeId, employeeId),
              inArray(leaveApplications.status, pendingStatuses)
            )
          )
          .returning();

        if (!updated) return null;

        if (l.status !== 'DRAFT') {
          await releasePendingLeaveHold(tx, {
            employeeId: updated.employeeId,
            leaveTypeId: updated.leaveTypeId,
            leaveYearId: updated.leaveYearId,
            workingDays: Number(updated.workingDaysDeducted || 0),
          });
        }

        return updated;
      });

      if (!cancelledApp) {
        throw new Error('Leave application could not be cancelled because its status changed.');
      }

      await logAudit({
        action: 'LEAVE_CANCELLED',
        module: 'LEAVE',
        tableName: 'leave_applications',
        recordId: id,
        userId: l.employeeId,
        newState: { reason: reason || 'Cancelled from My Requests Tracker' },
      });

      return { success: true, message: 'Leave application cancelled successfully.' };
    }

    if (module === 'ATTENDANCE_REGULARIZATION') {
      const [r] = await db
        .select()
        .from(attendanceRegularizations)
        .where(and(eq(attendanceRegularizations.id, id), eq(attendanceRegularizations.employeeId, employeeId)));

      if (!r) throw new Error('Attendance regularization request not found or unauthorized.');
      if (!['SUBMITTED', 'DRAFT'].includes(r.status)) {
        throw new Error('Only submitted attendance regularizations can be cancelled.');
      }

      await db
        .update(attendanceRegularizations)
        .set({ status: 'CANCELLED', updatedAt: new Date() })
        .where(eq(attendanceRegularizations.id, id));

      return { success: true, message: 'Attendance regularization cancelled successfully.' };
    }

    if (module === 'PROFILE_CHANGE') {
      const [p] = await db
        .select()
        .from(employeeProfileChangeRequests)
        .where(and(eq(employeeProfileChangeRequests.id, id), eq(employeeProfileChangeRequests.employeeId, employeeId)));

      if (!p) throw new Error('Profile change request not found or unauthorized.');
      if (p.status !== 'PENDING') {
        throw new Error('Only pending profile change requests can be cancelled.');
      }

      await db
        .update(employeeProfileChangeRequests)
        .set({ status: 'CANCELLED', updatedAt: new Date() })
        .where(eq(employeeProfileChangeRequests.id, id));

      return { success: true, message: 'Profile change request cancelled successfully.' };
    }

    if (module === 'HR_SERVICE') {
      const [h] = await db
        .select()
        .from(employeeHrServiceRequests)
        .where(and(eq(employeeHrServiceRequests.id, id), eq(employeeHrServiceRequests.employeeId, employeeId)));

      if (!h) throw new Error('HR service request not found or unauthorized.');
      if (h.status !== 'SUBMITTED') {
        throw new Error('Only unassigned submitted HR service requests can be cancelled.');
      }

      await db
        .update(employeeHrServiceRequests)
        .set({ status: 'CANCELLED', updatedAt: new Date() })
        .where(eq(employeeHrServiceRequests.id, id));

      return { success: true, message: 'HR service request cancelled successfully.' };
    }

    if (module === 'OVERTIME') {
      const [ot] = await db
        .select()
        .from(attendanceOvertimeRecords)
        .where(and(eq(attendanceOvertimeRecords.id, id), eq(attendanceOvertimeRecords.employeeId, employeeId)));

      if (!ot) throw new Error('Overtime request not found or unauthorized.');
      if (ot.status !== 'REQUESTED') {
        throw new Error('Only requested overtime can be cancelled.');
      }

      await db
        .update(attendanceOvertimeRecords)
        .set({ status: 'CANCELLED', updatedAt: new Date() })
        .where(eq(attendanceOvertimeRecords.id, id));

      return { success: true, message: 'Overtime request cancelled successfully.' };
    }

    if (module === 'CLAIM') {
      const [c] = await db
        .select()
        .from(benefitClaims)
        .where(and(eq(benefitClaims.id, id), eq(benefitClaims.employeeId, employeeId)));

      if (!c) throw new Error('Claim not found or unauthorized.');
      if (c.status !== 'SUBMITTED') {
        throw new Error('Only unverified submitted claims can be cancelled.');
      }

      await db
        .update(benefitClaims)
        .set({ status: 'CANCELLED', updatedAt: new Date() })
        .where(eq(benefitClaims.id, id));

      return { success: true, message: 'Claim request cancelled successfully.' };
    }

    if (module === 'LOAN') {
      const [la] = await db
        .select()
        .from(loanApplications)
        .where(and(eq(loanApplications.id, id), eq(loanApplications.employeeId, employeeId)));

      if (!la) throw new Error('Loan application not found or unauthorized.');
      if (!['SUBMITTED', 'DRAFT'].includes(la.status || '')) {
        throw new Error('Only pending submitted loan applications can be cancelled.');
      }

      await db
        .update(loanApplications)
        .set({ status: 'CANCELLED', updatedAt: new Date() })
        .where(eq(loanApplications.id, id));

      return { success: true, message: 'Loan application cancelled successfully.' };
    }

    if (module === 'RESIGNATION') {
      const [r] = await db
        .select()
        .from(resignationRequests)
        .where(and(eq(resignationRequests.id, id), eq(resignationRequests.employeeId, employeeId)));

      if (!r) throw new Error('Resignation request not found or unauthorized.');
      await db
        .update(resignationRequests)
        .set({
          status: 'WITHDRAWN',
          isWithdrawalRequested: true,
          withdrawalReason: reason || 'Withdrawn by employee',
          withdrawnAt: new Date(),
        })
        .where(eq(resignationRequests.id, id));

      return { success: true, message: 'Resignation request withdrawn successfully.' };
    }

    throw new Error(`Cancellation is not supported for ${module} requests or must be handled directly in the module.`);
  }

  /**
   * Generates clean Excel export buffer without confidential internal HR comments.
   */
  static async exportRequestsToExcel(
    employeeId: string,
    filters: Partial<RequestTrackerFilterParams>
  ): Promise<Buffer> {
    const result = await this.getAggregatedRequests({
      ...filters,
      employeeId,
      pageSize: 10000,
    });

    const counts = await this.getRequestSummaryCounts(employeeId);

    const wb = XLSX.utils.book_new();

    // Summary Sheet
    const summaryData = [
      ['MY REQUESTS TRACKER - SUMMARY REPORT'],
      ['Generated On', new Date().toLocaleString()],
      ['Total Requests', counts.total],
      ['Pending Approval', counts.pendingApproval],
      ['Submitted', counts.submitted],
      ['In Process', counts.inProcess],
      ['Approved', counts.approved],
      ['Completed', counts.completed],
      ['Rejected', counts.rejected],
      ['Cancelled / Withdrawn', counts.cancelled],
      ['Drafts', counts.draft],
    ];
    const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

    // Requests List Sheet
    const reqRows = result.requests.map((r, i) => ({
      'Sr #': i + 1,
      'Reference #': r.reference,
      'Module': r.moduleLabel,
      'Request Type': r.requestType,
      'Details / Scope': r.description,
      'Remarks / Purpose': r.remarks || '-',
      'Submission Date': formatDate(r.submissionDate),
      'Status': r.displayStatus.replace(/_/g, ' '),
      'Pending Approver / Assignee': r.pendingApprover || '-',
      'Last Updated': formatDate(r.lastUpdatedDate),
    }));

    const wsRequests = XLSX.utils.json_to_sheet(reqRows);
    XLSX.utils.book_append_sheet(wb, wsRequests, 'My Requests');

    return await XLSX.writeBuffer(wb);
  }
}
