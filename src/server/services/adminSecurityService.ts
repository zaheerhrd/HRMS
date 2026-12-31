import { eq, and, or, sql, desc, inArray, ilike } from 'drizzle-orm';
import crypto from 'crypto';
import fs from 'fs';
import { db } from '../../db/index.ts';
import {
  type BackupType,
  buildBackupFileName,
  computeFileSha256,
  ensureBackupDirectory,
  getBackupDirectory,
  isValidBackupType,
  quotePgIdentifier,
  resolveBackupFilePath,
  runPgDumpToFile,
  verifyDumpArchiveReadable,
} from '../utils/databaseBackup.ts';
import {
  users,
  roles,
  permissions,
  userRoles,
  rolePermissions,
  userLocationAccess,
  userDepartmentAccess,
  userCompanyAccess,
  userLoginHistory,
  userSessions,
  systemSecurityPolicies,
  systemBackups,
  systemRecoveryLogs,
  systemIntegrations,
  companies,
  locations,
  departments,
  employees,
  auditLogs,
} from '../../db/schema.ts';

export interface EffectiveUserAccess {
  user: {
    id: string;
    uid: string;
    email: string;
    fullName: string;
    status: string;
    isSuperAdmin: boolean;
    dataScope: string;
    employeeId?: string | null;
    companyId?: string | null;
    companyName?: string | null;
    locationId?: string | null;
    locationName?: string | null;
    departmentId?: string | null;
    departmentName?: string | null;
  };
  roles: {
    id: string;
    roleCode: string;
    roleName: string;
    isSystemRole: boolean;
  }[];
  effectivePermissions: {
    permissionCode: string;
    permissionName: string;
    module: string;
    category: 'VIEW' | 'CREATE' | 'EDIT' | 'APPROVE' | 'ADMIN' | 'SPECIAL';
    sourceRole: string;
  }[];
  dataScopes: {
    globalScope: string;
    authorizedCompanies: { id: string; code: string; name: string }[];
    authorizedLocations: { id: string; code: string; name: string }[];
    authorizedDepartments: { id: string; code: string; name: string }[];
  };
  confidentialAccess: {
    canViewSalary: boolean;
    canViewMedical: boolean;
    canViewDisciplinary: boolean;
    canManageBackups: boolean;
    canRestoreDatabase: boolean;
  };
}

export class AdminSecurityService {
  /**
   * Seed all standard roles, granular permissions, integrations, and default security policies.
   */
  static async seedSecurityFoundation(): Promise<void> {
    try {
      // 1. Granular Permissions across all categories & modules
      const standardPermissions: { module: string; permissionCode: string; permissionName: string; description: string }[] = [
        // A. View Permissions
        { module: 'dashboard', permissionCode: 'dashboard:view', permissionName: 'View Dashboard', description: 'View administrative and KPI statistics' },
        { module: 'personnel', permissionCode: 'employee:view', permissionName: 'View Employee Records', description: 'Access employee directory and profiles' },
        { module: 'payroll', permissionCode: 'payroll:salary:view', permissionName: 'View Salary Information', description: 'Access confidential salary and compensation data' },
        { module: 'attendance', permissionCode: 'attendance:view', permissionName: 'View Attendance Records', description: 'Access shift logs and daily punches' },
        { module: 'leave', permissionCode: 'leave:view', permissionName: 'View Leave Records', description: 'View employee leave balances and applications' },
        { module: 'documents', permissionCode: 'documents:view', permissionName: 'View Digital Documents', description: 'View and download employee uploaded documents' },
        { module: 'reporting', permissionCode: 'reports:view', permissionName: 'View Analytics & Reports', description: 'Access operational and compliance reports' },

        // B. Create Permissions
        { module: 'personnel', permissionCode: 'employee:create', permissionName: 'Create Employee', description: 'Onboard new employee into master records' },
        { module: 'leave', permissionCode: 'leave:create', permissionName: 'Create Leave Request', description: 'Submit employee leave requests' },
        { module: 'payroll', permissionCode: 'payroll:draft:create', permissionName: 'Create Payroll Draft', description: 'Initiate monthly payroll processing batch' },
        { module: 'loans', permissionCode: 'loans:create', permissionName: 'Create Loan Request', description: 'Submit loan or advance applications' },
        { module: 'recruitment', permissionCode: 'recruitment:requisition:create', permissionName: 'Create Recruitment Requisition', description: 'Raise manpower requisition' },
        { module: 'assets', permissionCode: 'assets:assign:create', permissionName: 'Create Asset Assignment', description: 'Issue company equipment to employee' },

        // C. Edit Permissions
        { module: 'personnel', permissionCode: 'employee:edit', permissionName: 'Edit Employee Information', description: 'Update statutory and personal employee details' },
        { module: 'org', permissionCode: 'org:shift:edit', permissionName: 'Edit Shift Rules', description: 'Modify shift rosters and grace periods' },
        { module: 'attendance', permissionCode: 'attendance:adjust:edit', permissionName: 'Edit Attendance Adjustment', description: 'Regularize missed punches and overtime hours' },
        { module: 'payroll', permissionCode: 'payroll:structure:edit', permissionName: 'Edit Salary Structure', description: 'Adjust salary heads and tax configurations' },
        { module: 'benefits', permissionCode: 'benefits:config:edit', permissionName: 'Edit Benefit Configuration', description: 'Update EOBI, PESSI, and health schemes' },

        // D. Approval Permissions
        { module: 'leave', permissionCode: 'leave:approve', permissionName: 'Approve Leave', description: 'Authorize departmental leave requests' },
        { module: 'loans', permissionCode: 'loans:approve', permissionName: 'Approve Loans', description: 'Sanction loan and advance applications' },
        { module: 'payroll', permissionCode: 'payroll:approve', permissionName: 'Approve Payroll', description: 'Sign off monthly draft payroll for posting' },
        { module: 'attendance', permissionCode: 'attendance:overtime:approve', permissionName: 'Approve Overtime', description: 'Authorize overtime and exception payouts' },
        { module: 'movement', permissionCode: 'movement:approve', permissionName: 'Approve Employee Movement', description: 'Approve transfer or promotion requests' },
        { module: 'recruitment', permissionCode: 'recruitment:approve', permissionName: 'Approve Recruitment', description: 'Authorize job offers and hiring' },
        { module: 'separation', permissionCode: 'separation:approve', permissionName: 'Approve Final Settlement', description: 'Sign off clearance and gratuity settlements' },

        // E. Administrative Permissions
        { module: 'admin', permissionCode: 'admin:users:manage', permissionName: 'Manage Users', description: 'Create, lock, reset, and assign user accounts' },
        { module: 'admin', permissionCode: 'USER_PASSWORD_RESET', permissionName: 'Reset User Password', description: 'Administrative password reset and temporary password issuance' },
        { module: 'admin', permissionCode: 'admin:users:password_reset', permissionName: 'Reset User Password (Legacy)', description: 'Administrative password reset' },
        { module: 'admin', permissionCode: 'USER_ACCOUNT_UNLOCK', permissionName: 'Unlock User Account', description: 'Clear account locks and reset failed login attempts' },
        { module: 'admin', permissionCode: 'admin:users:unlock', permissionName: 'Unlock User Account (Legacy)', description: 'Clear account locks and reset failed login attempts' },
        { module: 'admin', permissionCode: 'USER_ACCOUNT_VIEW', permissionName: 'View User Accounts', description: 'Access user account directory and lockout status' },
        { module: 'admin', permissionCode: 'admin:users:view', permissionName: 'View User Accounts (Legacy)', description: 'Access user account directory and lockout status' },
        { module: 'admin', permissionCode: 'admin:roles:manage', permissionName: 'Manage Roles', description: 'Configure custom roles and permission matrices' },
        { module: 'admin', permissionCode: 'admin:permissions:manage', permissionName: 'Manage Permissions', description: 'Audit and assign granular permission controls' },
        { module: 'admin', permissionCode: 'admin:masters:manage', permissionName: 'Manage Master Data', description: 'Create and update organizational master tables' },
        { module: 'admin', permissionCode: 'admin:settings:manage', permissionName: 'Manage System Settings', description: 'Update global parameters and regional formats' },
        { module: 'admin', permissionCode: 'admin:integrations:manage', permissionName: 'Manage API Configurations', description: 'Configure ZKTeco, SMTP, and external gateways' },
        { module: 'admin', permissionCode: 'admin:backups:manage', permissionName: 'Manage Backups', description: 'Trigger database snapshots and storage backups' },
        { module: 'admin', permissionCode: 'admin:restore:execute', permissionName: 'Restore Database', description: 'Execute verified database recovery procedures' },

        // F. Special & High-Privilege Permissions
        { module: 'special', permissionCode: 'special:data:export', permissionName: 'Export Data', description: 'Export records to CSV and Excel' },
        { module: 'special', permissionCode: 'special:docs:download', permissionName: 'Download Documents', description: 'Download statutory employee attachments' },
        { module: 'special', permissionCode: 'special:confidential:view', permissionName: 'View Confidential Information', description: 'Access disciplinary, medical, and legal records' },
        { module: 'special', permissionCode: 'special:payroll:reopen', permissionName: 'Reopen Closed Payroll Period', description: 'Unlock finalized payroll months for adjustment' },
        { module: 'special', permissionCode: 'special:fiscal:reopen', permissionName: 'Reopen Fiscal Year', description: 'Reopen closed fiscal years' },
        { module: 'special', permissionCode: 'special:history:modify', permissionName: 'Modify Historical Records', description: 'Override audited historical attendance/leave records' },
        { module: 'special', permissionCode: 'special:recovery:authorize', permissionName: 'Perform Authorized Data Recovery', description: 'High-level signoff for disaster recovery' },

        // G. Notifications & Communication Permissions
        { module: 'notifications', permissionCode: 'notifications:announcements:view', permissionName: 'View Announcements & Notices', description: 'Access published company notices, circulars, and read ledgers' },
        { module: 'notifications', permissionCode: 'notifications:announcements:create', permissionName: 'Create Announcements & Notices', description: 'Draft, schedule, and publish official corporate announcements' },
        { module: 'notifications', permissionCode: 'notifications:announcements:edit', permissionName: 'Edit Announcements & Notices', description: 'Update announcement content, audience scope, and log material revisions' },
        { module: 'notifications', permissionCode: 'notifications:announcements:delete', permissionName: 'Delete/Archive Announcements', description: 'Safely withdraw, archive, or cancel published announcements' },
        { module: 'notifications', permissionCode: 'notifications:announcements:export', permissionName: 'Export Announcement Ledgers', description: 'Export employee read receipts and acknowledgement ledgers to Excel/CSV' },

        { module: 'notifications', permissionCode: 'notifications:polls:view', permissionName: 'View Polls & Ballots', description: 'View workplace polls, employee surveys, and turnout statistics' },
        { module: 'notifications', permissionCode: 'notifications:polls:create', permissionName: 'Create Polls & Ballots', description: 'Draft, configure recipient audience, and publish workplace polls' },
        { module: 'notifications', permissionCode: 'notifications:polls:edit', permissionName: 'Edit Polls & Ballots', description: 'Update draft or active polls, options, and schedules' },
        { module: 'notifications', permissionCode: 'notifications:polls:delete', permissionName: 'Delete/Cancel Polls', description: 'Cancel, close, or archive workplace polls and voting records' },

        { module: 'notifications', permissionCode: 'notifications:surveys:view', permissionName: 'View Employee Surveys', description: 'Access published employee feedback surveys and response dashboards' },
        { module: 'notifications', permissionCode: 'notifications:surveys:create', permissionName: 'Create Employee Surveys', description: 'Draft, configure question builder, and publish workplace surveys' },
        { module: 'notifications', permissionCode: 'notifications:surveys:edit', permissionName: 'Edit Employee Surveys', description: 'Update survey details, questions, options, and audience criteria' },
        { module: 'notifications', permissionCode: 'notifications:surveys:delete', permissionName: 'Delete/Archive Surveys', description: 'Cancel, close, or archive workplace surveys and responses' },
        { module: 'notifications', permissionCode: 'notifications:surveys:results', permissionName: 'View Survey Results & Analytics', description: 'View question analytics, rating averages, and participation charts' },
        { module: 'notifications', permissionCode: 'notifications:surveys:view_identified', permissionName: 'View Identified Survey Responses', description: 'Access individual employee identities for identified surveys' },
        { module: 'notifications', permissionCode: 'notifications:surveys:export', permissionName: 'Export Survey Reports', description: 'Export survey analytical summaries and question breakdowns to Excel and PDF' },
        { module: 'notifications', permissionCode: 'notifications:surveys:manage', permissionName: 'Manage Survey Reminders', description: 'Dispatch reminders and manage survey closing lifecycle' },

        { module: 'notifications', permissionCode: 'notifications:suggestions:view', permissionName: 'View Suggestion Box', description: 'Access suggestion catalog, register, and status dashboards' },
        { module: 'notifications', permissionCode: 'notifications:suggestions:submit', permissionName: 'Submit Suggestions', description: 'Submit identified or anonymous ideas and Kaizen proposals' },
        { module: 'notifications', permissionCode: 'notifications:suggestions:review', permissionName: 'Review & Assign Suggestions', description: 'Perform initial review, prioritize, and assign to departments' },
        { module: 'notifications', permissionCode: 'notifications:suggestions:evaluate', permissionName: 'Evaluate Feasibility & Benefits', description: 'Complete feasibility assessments, cost-benefit estimates, and recommendations' },
        { module: 'notifications', permissionCode: 'notifications:suggestions:approve', permissionName: 'Approve or Reject Suggestions', description: 'Make official approval, rejection, or hold decisions' },
        { module: 'notifications', permissionCode: 'notifications:suggestions:manage_implementation', permissionName: 'Manage Implementation', description: 'Track milestones, actual dates, and mark suggestions as implemented' },
        { module: 'notifications', permissionCode: 'notifications:suggestions:view_internal', permissionName: 'View Internal Notes', description: 'Access internal evaluator comments and private staff discussion' },
        { module: 'notifications', permissionCode: 'notifications:suggestions:export', permissionName: 'Export Suggestion Reports', description: 'Export suggestion registers, analytics, and savings reports to Excel and PDF' },

        { module: 'notifications', permissionCode: 'notifications:events:view', permissionName: 'View Events & Invitations', description: 'Access company events calendar, invitations, and registration registers' },
        { module: 'notifications', permissionCode: 'notifications:events:create', permissionName: 'Create Events', description: 'Create and draft physical, online, and hybrid company events' },
        { module: 'notifications', permissionCode: 'notifications:events:edit', permissionName: 'Edit & Reschedule Events', description: 'Update event details, timing, venue, meeting links, and objectives' },
        { module: 'notifications', permissionCode: 'notifications:events:publish', permissionName: 'Publish & Invite Events', description: 'Publish events and dispatch invitation notifications to target audiences' },
        { module: 'notifications', permissionCode: 'notifications:events:cancel', permissionName: 'Cancel Events', description: 'Cancel scheduled or active events and notify invitees with reason' },
        { module: 'notifications', permissionCode: 'notifications:events:manage_invitations', permissionName: 'Manage Event Invitations', description: 'View and track employee RSVP responses (Accept, Decline, Maybe)' },
        { module: 'notifications', permissionCode: 'notifications:events:manage_registrations', permissionName: 'Manage Event Registrations', description: 'Manage participant registrations, ticket codes, capacity, and waiting lists' },
        { module: 'notifications', permissionCode: 'notifications:events:record_attendance', permissionName: 'Record Event Attendance', description: 'Record manual, bulk, or QR check-in event participation attendance' },
        { module: 'notifications', permissionCode: 'notifications:events:feedback', permissionName: 'Manage Event Feedback', description: 'Review post-event ratings, organization feedback, and improvement suggestions' },
        { module: 'notifications', permissionCode: 'notifications:events:export', permissionName: 'Export Event Reports', description: 'Export event attendee lists, RSVP registers, and attendance sheets to Excel and PDF' },

        // Report Center (categorised report menu)
        { module: 'reports', permissionCode: 'reports:reports-center:view', permissionName: 'View Report Center', description: 'Open the categorised Report Center menu' },
        { module: 'reports', permissionCode: 'reports:reports-center:create', permissionName: 'Create Report Center Export', description: 'Generate and export reports from the Report Center' },
        { module: 'reports', permissionCode: 'reports:reports-center:edit', permissionName: 'Edit Report Center Configuration', description: 'Modify Report Center report definitions and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-center:delete', permissionName: 'Delete Report Center Templates', description: 'Remove saved Report Center configurations' },

        // Crystal Reports
        { module: 'reports', permissionCode: 'reports:reports-crystal-loans:view', permissionName: 'View Staff Loan Recovery Ledger', description: 'Access A4 printable staff loan & advance recovery ledger (HR-LON-02)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-loans:create', permissionName: 'Create Staff Loan Report Export', description: 'Generate and export staff loan recovery reports' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-loans:edit', permissionName: 'Edit Staff Loan Report Configuration', description: 'Modify staff loan report templates and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-loans:delete', permissionName: 'Delete Staff Loan Report Templates', description: 'Remove saved staff loan report configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-employee-loan-ledger:view', permissionName: 'View Employee Loan Ledger', description: 'Access fiscal year per-employee monthly loan and advance deduction ledger (HR-LON-03)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-employee-loan-ledger:create', permissionName: 'Create Employee Loan Ledger Export', description: 'Generate and export Employee Loan Ledger reports to PDF and Excel' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-employee-loan-ledger:edit', permissionName: 'Edit Employee Loan Ledger Configuration', description: 'Modify Employee Loan Ledger filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-employee-loan-ledger:delete', permissionName: 'Delete Employee Loan Ledger Templates', description: 'Remove saved Employee Loan Ledger templates' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-salary-advance-register:view', permissionName: 'View Salary Advance Register', description: 'Access Salary Advance Register (HR-LON-04)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-salary-advance-register:create', permissionName: 'Create Salary Advance Register Export', description: 'Generate and export Salary Advance Register to PDF and Excel' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-salary-advance-register:edit', permissionName: 'Edit Salary Advance Register Configuration', description: 'Modify Salary Advance Register filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-salary-advance-register:delete', permissionName: 'Delete Salary Advance Register Templates', description: 'Remove saved Salary Advance Register templates' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-salary-advance-recovery:view', permissionName: 'View Salary Advance Recovery Report', description: 'Access Salary Advance Recovery Report (HR-LON-05)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-salary-advance-recovery:create', permissionName: 'Create Salary Advance Recovery Export', description: 'Generate and export Salary Advance Recovery Report to PDF and Excel' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-salary-advance-recovery:edit', permissionName: 'Edit Salary Advance Recovery Configuration', description: 'Modify Salary Advance Recovery Report filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-salary-advance-recovery:delete', permissionName: 'Delete Salary Advance Recovery Templates', description: 'Remove saved Salary Advance Recovery templates' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-loan-settlement:view', permissionName: 'View Loan Settlement Report', description: 'Access Loan Settlement Report (HR-LON-06)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-loan-settlement:create', permissionName: 'Create Loan Settlement Report Export', description: 'Generate and export Loan Settlement Report to PDF and Excel' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-loan-settlement:edit', permissionName: 'Edit Loan Settlement Report Configuration', description: 'Modify Loan Settlement Report filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-loan-settlement:delete', permissionName: 'Delete Loan Settlement Report Templates', description: 'Remove saved Loan Settlement Report templates' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-loan-adjustment:view', permissionName: 'View Loan Adjustment Report', description: 'Access Loan Adjustment Report (HR-LON-07)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-loan-adjustment:create', permissionName: 'Create Loan Adjustment Report Export', description: 'Generate and export Loan Adjustment Report to PDF and Excel' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-loan-adjustment:edit', permissionName: 'Edit Loan Adjustment Report Configuration', description: 'Modify Loan Adjustment Report filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-loan-adjustment:delete', permissionName: 'Delete Loan Adjustment Report Templates', description: 'Remove saved Loan Adjustment Report templates' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-skipped-instalment:view', permissionName: 'View Skipped Instalment Report', description: 'Access Skipped Instalment Report (HR-LON-08)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-skipped-instalment:create', permissionName: 'Create Skipped Instalment Report Export', description: 'Generate and export Skipped Instalment Report to PDF and Excel' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-skipped-instalment:edit', permissionName: 'Edit Skipped Instalment Report Configuration', description: 'Modify Skipped Instalment Report filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-skipped-instalment:delete', permissionName: 'Delete Skipped Instalment Report Templates', description: 'Remove saved Skipped Instalment Report templates' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-loan-closure-register:view', permissionName: 'View Loan Closure Register', description: 'Access Loan Closure Register (HR-LON-09)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-loan-closure-register:create', permissionName: 'Create Loan Closure Register Export', description: 'Generate and export Loan Closure Register to PDF and Excel' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-loan-closure-register:edit', permissionName: 'Edit Loan Closure Register Configuration', description: 'Modify Loan Closure Register filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-loan-closure-register:delete', permissionName: 'Delete Loan Closure Register Templates', description: 'Remove saved Loan Closure Register templates' },
        { module: 'loans', permissionCode: 'loans:loans-crystal-recovery:view', permissionName: 'View Loan Recovery Ledger', description: 'View staff loan recovery amortization ledger' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-salary-slips:view', permissionName: 'View Crystal Salary Slips', description: 'Access A4 printable monthly employee salary slips register (HR-PAY-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-salary-slips:create', permissionName: 'Create Salary Slips Export', description: 'Generate and export crystal salary slips reports' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-salary-slips:edit', permissionName: 'Edit Salary Slips Configuration', description: 'Modify salary slips report templates and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-salary-slips:delete', permissionName: 'Delete Salary Slips Templates', description: 'Remove saved salary slips report configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-yearly-tax:view', permissionName: 'View Employee Yearly Tax Report', description: 'Access A4 landscape fiscal year employee yearly tax report (HR-TAX-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-yearly-tax:create', permissionName: 'Create Yearly Tax Report Export', description: 'Generate and export employee yearly tax reports to PDF and Excel' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-yearly-tax:edit', permissionName: 'Edit Yearly Tax Report Configuration', description: 'Modify yearly tax report filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-yearly-tax:delete', permissionName: 'Delete Yearly Tax Report Templates', description: 'Remove saved yearly tax report configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-monthly-eobi:view', permissionName: 'View Monthly EOBI Report', description: 'Access portal-ready monthly EOBI contribution return (HR-EOB-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-monthly-eobi:create', permissionName: 'Create Monthly EOBI Report Export', description: 'Generate and export monthly EOBI contribution return to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-monthly-eobi:edit', permissionName: 'Edit Monthly EOBI Report Configuration', description: 'Modify monthly EOBI report filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-monthly-eobi:delete', permissionName: 'Delete Monthly EOBI Report Templates', description: 'Remove saved monthly EOBI report configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-monthly-pessi:view', permissionName: 'View Monthly PESSI Report', description: 'Access portal-ready monthly PESSI contribution upload sheet (HR-PES-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-monthly-pessi:create', permissionName: 'Create Monthly PESSI Report Export', description: 'Generate and export monthly PESSI contribution return to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-monthly-pessi:edit', permissionName: 'Edit Monthly PESSI Report Configuration', description: 'Modify monthly PESSI report filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-monthly-pessi:delete', permissionName: 'Delete Monthly PESSI Report Templates', description: 'Remove saved monthly PESSI report configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-eobi-pessi-history:view', permissionName: 'View EOBI & PESSI Contribution History', description: 'Access EOBI & PESSI contribution history ledger and summary report (HR-EPH-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-eobi-pessi-history:create', permissionName: 'Create EOBI & PESSI History Export', description: 'Generate and export EOBI & PESSI contribution history to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-eobi-pessi-history:edit', permissionName: 'Edit EOBI & PESSI History Configuration', description: 'Modify EOBI & PESSI contribution history report filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-eobi-pessi-history:delete', permissionName: 'Delete EOBI & PESSI History Templates', description: 'Remove saved EOBI & PESSI contribution history report configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-monthly-salary-summary:view', permissionName: 'View Monthly Salary Summary', description: 'Access department-wise monthly salary summary report (HR-MSS-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-monthly-salary-summary:create', permissionName: 'Create Monthly Salary Summary Export', description: 'Generate and export monthly salary summary to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-monthly-salary-summary:edit', permissionName: 'Edit Monthly Salary Summary Configuration', description: 'Modify monthly salary summary filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-monthly-salary-summary:delete', permissionName: 'Delete Monthly Salary Summary Templates', description: 'Remove saved monthly salary summary configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-monthly-salary-report:view', permissionName: 'View Monthly Salary Report', description: 'Access employee-wise monthly salary register report (HR-MSR-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-monthly-salary-report:create', permissionName: 'Create Monthly Salary Report Export', description: 'Generate and export monthly salary register to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-monthly-salary-report:edit', permissionName: 'Edit Monthly Salary Report Configuration', description: 'Modify monthly salary register filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-monthly-salary-report:delete', permissionName: 'Delete Monthly Salary Report Templates', description: 'Remove saved monthly salary register configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-salary-structure:view', permissionName: 'View Salary Structure Report', description: 'Access employee salary structure and compensation breakdown report (HR-SSR-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-salary-structure:create', permissionName: 'Create Salary Structure Report Export', description: 'Generate and export salary structure report to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-salary-structure:edit', permissionName: 'Edit Salary Structure Report Configuration', description: 'Modify salary structure report filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-salary-structure:delete', permissionName: 'Delete Salary Structure Report Templates', description: 'Remove saved salary structure report configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-monthly-fuel-allowance:view', permissionName: 'View Monthly Fuel Allowance Report', description: 'Access monthly fuel allowance register and summary report (HR-FAR-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-monthly-fuel-allowance:create', permissionName: 'Create Fuel Allowance Report Export', description: 'Generate and export monthly fuel allowance report to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-monthly-fuel-allowance:edit', permissionName: 'Edit Fuel Allowance Report Configuration', description: 'Modify monthly fuel allowance report filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-monthly-fuel-allowance:delete', permissionName: 'Delete Fuel Allowance Report Templates', description: 'Remove saved monthly fuel allowance report configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-fuel-allocation:view', permissionName: 'View Fuel Allocation Report', description: 'Access fuel allocation and revision history report (HR-FAR-02)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-fuel-allocation:create', permissionName: 'Create Fuel Allocation Report Export', description: 'Generate and export fuel allocation report to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-fuel-allocation:edit', permissionName: 'Edit Fuel Allocation Report Configuration', description: 'Modify fuel allocation report filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-fuel-allocation:delete', permissionName: 'Delete Fuel Allocation Report Templates', description: 'Remove saved fuel allocation report configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-annual-salary-certificate:view', permissionName: 'View Annual Salary Certificate', description: 'Access official A4 portrait annual salary certificate (HR-ASC-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-employee-annual-salary:view', permissionName: 'View Employee Annual Salary Report', description: 'Access fiscal year employee annual Gross/Net salary report (HR-ANS-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-employee-annual-salary:create', permissionName: 'Create Employee Annual Salary Export', description: 'Generate and export employee annual salary report to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-employee-annual-salary:edit', permissionName: 'Edit Employee Annual Salary Configuration', description: 'Modify employee annual salary report filters and Gross/Net selection' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-employee-annual-salary:delete', permissionName: 'Delete Employee Annual Salary Templates', description: 'Remove saved employee annual salary report configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-salary-certificate:view', permissionName: 'View Salary Certificate', description: 'Access official Salary Certificate (HR-LTR-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-salary-certificate:create', permissionName: 'Create Salary Certificate Export', description: 'Generate and download Salary Certificate PDF/Word' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-salary-certificate:edit', permissionName: 'Edit Salary Certificate Configuration', description: 'Modify Salary Certificate details and options' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-salary-certificate:delete', permissionName: 'Delete Salary Certificate Templates', description: 'Remove saved Salary Certificate templates' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-salary-verification-letter:view', permissionName: 'View Salary Verification Letter', description: 'Access official Salary Verification Letter (HR-LTR-02)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-salary-verification-letter:create', permissionName: 'Create Salary Verification Letter Export', description: 'Generate and download Salary Verification Letter PDF/Word' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-salary-verification-letter:edit', permissionName: 'Edit Salary Verification Letter Configuration', description: 'Modify Salary Verification Letter details and options' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-salary-verification-letter:delete', permissionName: 'Delete Salary Verification Letter Templates', description: 'Remove saved Salary Verification Letter templates' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-experience-certificate:view', permissionName: 'View Experience Certificate', description: 'Access official Experience Certificate (HR-LTR-03)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-experience-certificate:create', permissionName: 'Create Experience Certificate Export', description: 'Generate and download Experience Certificate PDF/Word' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-experience-certificate:edit', permissionName: 'Edit Experience Certificate Configuration', description: 'Modify Experience Certificate details and options' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-experience-certificate:delete', permissionName: 'Delete Experience Certificate Templates', description: 'Remove saved Experience Certificate templates' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-service-certificate:view', permissionName: 'View Service Certificate', description: 'Access official Service Certificate (HR-LTR-04)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-service-certificate:create', permissionName: 'Create Service Certificate Export', description: 'Generate and download Service Certificate PDF/Word' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-service-certificate:edit', permissionName: 'Edit Service Certificate Configuration', description: 'Modify Service Certificate details and options' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-service-certificate:delete', permissionName: 'Delete Service Certificate Templates', description: 'Remove saved Service Certificate templates' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-employment-certificate:view', permissionName: 'View Employment Certificate', description: 'Access official Employment Certificate (HR-LTR-05)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-employment-certificate:create', permissionName: 'Create Employment Certificate Export', description: 'Generate and download Employment Certificate PDF/Word' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-employment-certificate:edit', permissionName: 'Edit Employment Certificate Configuration', description: 'Modify Employment Certificate details and options' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-employment-certificate:delete', permissionName: 'Delete Employment Certificate Templates', description: 'Remove saved Employment Certificate templates' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-appointment-letter:view', permissionName: 'View Appointment Letter', description: 'Access official Appointment Letter (HR-LTR-06)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-appointment-letter:create', permissionName: 'Create Appointment Letter Export', description: 'Generate and download Appointment Letter PDF/Word' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-appointment-letter:edit', permissionName: 'Edit Appointment Letter Configuration', description: 'Modify Appointment Letter terms and options' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-appointment-letter:delete', permissionName: 'Delete Appointment Letter Templates', description: 'Remove saved Appointment Letter templates' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-confirmation-letter:view', permissionName: 'View Confirmation Letter', description: 'Access official Confirmation Letter (HR-LTR-07)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-confirmation-letter:create', permissionName: 'Create Confirmation Letter Export', description: 'Generate and download Confirmation Letter PDF/Word' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-confirmation-letter:edit', permissionName: 'Edit Confirmation Letter Configuration', description: 'Modify Confirmation Letter details and options' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-confirmation-letter:delete', permissionName: 'Delete Confirmation Letter Templates', description: 'Remove saved Confirmation Letter templates' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-promotion-letter:view', permissionName: 'View Promotion Letter', description: 'Access official Promotion Letter (HR-LTR-08)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-promotion-letter:create', permissionName: 'Create Promotion Letter Export', description: 'Generate and download Promotion Letter PDF/Word' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-promotion-letter:edit', permissionName: 'Edit Promotion Letter Configuration', description: 'Modify Promotion Letter details and options' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-promotion-letter:delete', permissionName: 'Delete Promotion Letter Templates', description: 'Remove saved Promotion Letter templates' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-increment-letter:view', permissionName: 'View Increment Letter', description: 'Access official Increment Letter (HR-LTR-09)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-increment-letter:create', permissionName: 'Create Increment Letter Export', description: 'Generate and download Increment Letter PDF/Word' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-increment-letter:edit', permissionName: 'Edit Increment Letter Configuration', description: 'Modify Increment Letter details and options' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-increment-letter:delete', permissionName: 'Delete Increment Letter Templates', description: 'Remove saved Increment Letter templates' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-transfer-letter:view', permissionName: 'View Transfer Letter', description: 'Access official Transfer Letter (HR-LTR-10)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-transfer-letter:create', permissionName: 'Create Transfer Letter Export', description: 'Generate and download Transfer Letter PDF/Word' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-transfer-letter:edit', permissionName: 'Edit Transfer Letter Configuration', description: 'Modify Transfer Letter details and options' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-transfer-letter:delete', permissionName: 'Delete Transfer Letter Templates', description: 'Remove saved Transfer Letter templates' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-annual-salary-certificate:create', permissionName: 'Create Annual Salary Certificate Export', description: 'Generate and export annual salary certificate to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-annual-salary-certificate:edit', permissionName: 'Edit Annual Salary Certificate Configuration', description: 'Modify annual salary certificate filters and options' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-annual-salary-certificate:delete', permissionName: 'Delete Annual Salary Certificate Templates', description: 'Remove saved annual salary certificate configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-new-joiners:view', permissionName: 'View New Joiners Report', description: 'Access New Joiners Report register and summary breakdowns (HR-NJR-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-new-joiners:create', permissionName: 'Create New Joiners Report Export', description: 'Generate and export New Joiners Report to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-new-joiners:edit', permissionName: 'Edit New Joiners Report Configuration', description: 'Modify New Joiners Report filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-new-joiners:delete', permissionName: 'Delete New Joiners Report Templates', description: 'Remove saved New Joiners Report configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-cnic-expiry:view', permissionName: 'View CNIC Expiry Report', description: 'Access CNIC Expiry & Compliance Register (HR-CNI-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-cnic-expiry:create', permissionName: 'Create CNIC Expiry Report Export', description: 'Generate and export CNIC Expiry Report to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-cnic-expiry:edit', permissionName: 'Edit CNIC Expiry Report Configuration', description: 'Modify CNIC Expiry Report filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-cnic-expiry:delete', permissionName: 'Delete CNIC Expiry Report Templates', description: 'Remove saved CNIC Expiry Report configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-blood-group:view', permissionName: 'View Blood Group Report', description: 'Access Blood Group & Emergency Contact Directory (HR-BLD-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-blood-group:create', permissionName: 'Create Blood Group Report Export', description: 'Generate and export Blood Group Report to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-blood-group:edit', permissionName: 'Edit Blood Group Report Configuration', description: 'Modify Blood Group Report filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-blood-group:delete', permissionName: 'Delete Blood Group Report Templates', description: 'Remove saved Blood Group Report configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-employee-attendance-statement:view', permissionName: 'View Employee Attendance Statement', description: 'Access Employee-wise Attendance Statement (HR-EAS-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-employee-attendance-statement:create', permissionName: 'Create Attendance Statement Export', description: 'Generate and export Employee-wise Attendance Statement to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-employee-attendance-statement:edit', permissionName: 'Edit Attendance Statement Configuration', description: 'Modify Employee-wise Attendance Statement filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-employee-attendance-statement:delete', permissionName: 'Delete Attendance Statement Templates', description: 'Remove saved Employee-wise Attendance Statement configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-late-coming:view', permissionName: 'View Late Coming Report', description: 'Access Late Coming Report register and employee summary (HR-LAT-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-late-coming:create', permissionName: 'Create Late Coming Report Export', description: 'Generate and export Late Coming Report to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-late-coming:edit', permissionName: 'Edit Late Coming Report Configuration', description: 'Modify Late Coming Report filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-late-coming:delete', permissionName: 'Delete Late Coming Report Templates', description: 'Remove saved Late Coming Report configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-early-leaving:view', permissionName: 'View Early Leaving Report', description: 'Access Early Leaving Report register and employee summary (HR-ERL-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-early-leaving:create', permissionName: 'Create Early Leaving Report Export', description: 'Generate and export Early Leaving Report to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-early-leaving:edit', permissionName: 'Edit Early Leaving Report Configuration', description: 'Modify Early Leaving Report filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-early-leaving:delete', permissionName: 'Delete Early Leaving Report Templates', description: 'Remove saved Early Leaving Report configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-missing-punch:view', permissionName: 'View Missing Punch Report', description: 'Access Missing Punch Report exception register (HR-MSP-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-missing-punch:create', permissionName: 'Create Missing Punch Report Export', description: 'Generate and export Missing Punch Report to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-missing-punch:edit', permissionName: 'Edit Missing Punch Report Configuration', description: 'Modify Missing Punch Report filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-missing-punch:delete', permissionName: 'Delete Missing Punch Report Templates', description: 'Remove saved Missing Punch Report configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-employee-leave-history:view', permissionName: 'View Employee-wise Leave History', description: 'Access Employee-wise Leave History report (HR-LVH-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-employee-leave-history:create', permissionName: 'Create Employee Leave History Export', description: 'Generate and export Employee-wise Leave History to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-employee-leave-history:edit', permissionName: 'Edit Employee Leave History Configuration', description: 'Modify Employee-wise Leave History filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-employee-leave-history:delete', permissionName: 'Delete Employee Leave History Templates', description: 'Remove saved Employee-wise Leave History configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-monthly-leave-summary:view', permissionName: 'View Monthly Leave Summary', description: 'Access Monthly Leave Summary report (HR-MLV-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-monthly-leave-summary:create', permissionName: 'Create Monthly Leave Summary Export', description: 'Generate and export Monthly Leave Summary to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-monthly-leave-summary:edit', permissionName: 'Edit Monthly Leave Summary Configuration', description: 'Modify Monthly Leave Summary filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-monthly-leave-summary:delete', permissionName: 'Delete Monthly Leave Summary Templates', description: 'Remove saved Monthly Leave Summary configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-department-leave-summary:view', permissionName: 'View Department-wise Leave Summary', description: 'Access Department-wise Leave Summary report (HR-DLV-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-department-leave-summary:create', permissionName: 'Create Department Leave Summary Export', description: 'Generate and export Department-wise Leave Summary to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-department-leave-summary:edit', permissionName: 'Edit Department Leave Summary Configuration', description: 'Modify Department-wise Leave Summary filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-department-leave-summary:delete', permissionName: 'Delete Department Leave Summary Templates', description: 'Remove saved Department-wise Leave Summary configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-leave-type-summary:view', permissionName: 'View Leave Type-wise Summary', description: 'Access Leave Type-wise Summary report (HR-TLV-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-leave-type-summary:create', permissionName: 'Create Leave Type Summary Export', description: 'Generate and export Leave Type-wise Summary to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-leave-type-summary:edit', permissionName: 'Edit Leave Type Summary Configuration', description: 'Modify Leave Type-wise Summary filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-leave-type-summary:delete', permissionName: 'Delete Leave Type Summary Templates', description: 'Remove saved Leave Type-wise Summary configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-leave-balance:view', permissionName: 'View Leave Balance Report', description: 'Access Leave Balance Report entitlement ledger (HR-LBR-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-leave-balance:create', permissionName: 'Create Leave Balance Report Export', description: 'Generate and export Leave Balance Report to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-leave-balance:edit', permissionName: 'Edit Leave Balance Report Configuration', description: 'Modify Leave Balance Report filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-leave-balance:delete', permissionName: 'Delete Leave Balance Report Templates', description: 'Remove saved Leave Balance Report configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-attendance-machine-sync:view', permissionName: 'View Attendance Machine Sync Report', description: 'Access Attendance Machine Synchronization Report (HR-MSY-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-attendance-machine-sync:create', permissionName: 'Create Attendance Machine Sync Export', description: 'Generate and export Attendance Machine Sync Report to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-attendance-machine-sync:edit', permissionName: 'Edit Attendance Machine Sync Configuration', description: 'Modify Attendance Machine Sync Report filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-attendance-machine-sync:delete', permissionName: 'Delete Attendance Machine Sync Templates', description: 'Remove saved Attendance Machine Sync Report configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-shift-change-history:view', permissionName: 'View Shift Change History', description: 'Access Shift Change History report (HR-SCH-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-shift-change-history:create', permissionName: 'Create Shift Change History Export', description: 'Generate and export Shift Change History to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-shift-change-history:edit', permissionName: 'Edit Shift Change History Configuration', description: 'Modify Shift Change History filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-shift-change-history:delete', permissionName: 'Delete Shift Change History Templates', description: 'Remove saved Shift Change History configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-shift-assignment-register:view', permissionName: 'View Shift Assignment Register', description: 'Access Shift Assignment Register report (HR-SAR-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-shift-assignment-register:create', permissionName: 'Create Shift Assignment Register Export', description: 'Generate and export Shift Assignment Register to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-shift-assignment-register:edit', permissionName: 'Edit Shift Assignment Register Configuration', description: 'Modify Shift Assignment Register filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-shift-assignment-register:delete', permissionName: 'Delete Shift Assignment Register Templates', description: 'Remove saved Shift Assignment Register configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-half-day-leave:view', permissionName: 'View Half-Day Leave Report', description: 'Access Half-Day Leave Report (HR-HDL-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-half-day-leave:create', permissionName: 'Create Half-Day Leave Report Export', description: 'Generate and export Half-Day Leave Report to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-half-day-leave:edit', permissionName: 'Edit Half-Day Leave Report Configuration', description: 'Modify Half-Day Leave Report filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-half-day-leave:delete', permissionName: 'Delete Half-Day Leave Report Templates', description: 'Remove saved Half-Day Leave Report configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-consecutive-leave:view', permissionName: 'View Consecutive Leave Report', description: 'Access Consecutive Leave Report (HR-CLR-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-consecutive-leave:create', permissionName: 'Create Consecutive Leave Report Export', description: 'Generate and export Consecutive Leave Report to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-consecutive-leave:edit', permissionName: 'Edit Consecutive Leave Report Configuration', description: 'Modify Consecutive Leave Report filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-consecutive-leave:delete', permissionName: 'Delete Consecutive Leave Report Templates', description: 'Remove saved Consecutive Leave Report configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-leave-calendar:view', permissionName: 'View Leave Calendar', description: 'Access Monthly Leave Calendar report (HR-LCR-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-leave-calendar:create', permissionName: 'Create Leave Calendar Export', description: 'Generate and export Leave Calendar to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-leave-calendar:edit', permissionName: 'Edit Leave Calendar Configuration', description: 'Modify Leave Calendar filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-leave-calendar:delete', permissionName: 'Delete Leave Calendar Templates', description: 'Remove saved Leave Calendar configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-allowances-register:view', permissionName: 'View Allowances Register', description: 'Access Payroll Allowances Register report (HR-ALR-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-allowances-register:create', permissionName: 'Create Allowances Register Export', description: 'Generate and export Allowances Register to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-allowances-register:edit', permissionName: 'Edit Allowances Register Configuration', description: 'Modify Allowances Register filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-allowances-register:delete', permissionName: 'Delete Allowances Register Templates', description: 'Remove saved Allowances Register configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-deduction-register:view', permissionName: 'View Deduction Register', description: 'Access Payroll Deduction Register report (HR-DDR-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-deduction-register:create', permissionName: 'Create Deduction Register Export', description: 'Generate and export Deduction Register to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-deduction-register:edit', permissionName: 'Edit Deduction Register Configuration', description: 'Modify Deduction Register filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-deduction-register:delete', permissionName: 'Delete Deduction Register Templates', description: 'Remove saved Deduction Register configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-department-employee-list:view', permissionName: 'View Department-wise Employee List', description: 'Access Department-wise Employee List directory report (HR-DEL-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-department-employee-list:create', permissionName: 'Create Department Employee List Export', description: 'Generate and export Department-wise Employee List to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-department-employee-list:edit', permissionName: 'Edit Department Employee List Configuration', description: 'Modify Department-wise Employee List filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-department-employee-list:delete', permissionName: 'Delete Department Employee List Templates', description: 'Remove saved Department-wise Employee List configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-designation-employee-list:view', permissionName: 'View Designation-wise Employee List', description: 'Access Designation-wise Employee List directory report (HR-DGL-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-designation-employee-list:create', permissionName: 'Create Designation Employee List Export', description: 'Generate and export Designation-wise Employee List to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-designation-employee-list:edit', permissionName: 'Edit Designation Employee List Configuration', description: 'Modify Designation-wise Employee List filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-designation-employee-list:delete', permissionName: 'Delete Designation Employee List Templates', description: 'Remove saved Designation-wise Employee List configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-location-employee-list:view', permissionName: 'View Location-wise Employee List', description: 'Access Location-wise Employee List directory report (HR-LEL-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-location-employee-list:create', permissionName: 'Create Location Employee List Export', description: 'Generate and export Location-wise Employee List to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-location-employee-list:edit', permissionName: 'Edit Location Employee List Configuration', description: 'Modify Location-wise Employee List filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-location-employee-list:delete', permissionName: 'Delete Location Employee List Templates', description: 'Remove saved Location-wise Employee List configurations' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-company-employee-list:view', permissionName: 'View Company-wise Employee List', description: 'Access Company-wise Employee List directory report (HR-CEL-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-company-employee-list:create', permissionName: 'Create Company Employee List Export', description: 'Generate and export Company-wise Employee List to Excel and PDF' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-company-employee-list:edit', permissionName: 'Edit Company Employee List Configuration', description: 'Modify Company-wise Employee List filters and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-company-employee-list:delete', permissionName: 'Delete Company Employee List Templates', description: 'Remove saved Company-wise Employee List configurations' },
        { module: 'payroll', permissionCode: 'payroll:salary-slips-report:view', permissionName: 'View Salary Slips Report', description: 'Access institutional salary slips and payslip register' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-logins:view', permissionName: 'View User Login Audit Register', description: 'Access A4 printable cyber security and user login access audit register (SEC-LOG-01)' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-logins:create', permissionName: 'Create Login Audit Export', description: 'Generate and export login audit reports to PDF and Excel' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-logins:edit', permissionName: 'Edit Login Audit Configuration', description: 'Modify login audit register report templates and parameters' },
        { module: 'reports', permissionCode: 'reports:reports-crystal-logins:delete', permissionName: 'Delete Login Audit Templates', description: 'Remove saved login audit configurations' },
        { module: 'admin', permissionCode: 'admin:login-audit:view', permissionName: 'View Security Login Audit Logs', description: 'Access administrative user login and access audit logs' },
      ];

      for (const p of standardPermissions) {
        const [existing] = await db.select().from(permissions).where(eq(permissions.permissionCode, p.permissionCode));
        if (existing) {
          await db.update(permissions).set({ permissionName: p.permissionName, description: p.description, module: p.module }).where(eq(permissions.id, existing.id));
        } else {
          await db.insert(permissions).values(p);
        }
      }

      // 2. Standard Roles
      const standardRoles = [
        { roleCode: 'SUPER_ADMIN', roleName: 'Super Administrator', description: 'Full system and organizational access with disaster recovery privileges', isSystemRole: true },
        { roleCode: 'SYS_ADMIN', roleName: 'System Administrator', description: 'IT, database, backup, and API integration management', isSystemRole: true },
        { roleCode: 'HR_ADMIN', roleName: 'HR Administrator', description: 'Full access to organization masters, personnel records, and HR operations', isSystemRole: true },
        { roleCode: 'HR_MANAGER', roleName: 'HR Manager', description: 'Operational oversight of recruitment, movements, policies, and attendance', isSystemRole: false },
        { roleCode: 'HR_OFFICER', roleName: 'HR Officer', description: 'Daily personnel records, leave submission, and attendance regularizations', isSystemRole: false },
        { roleCode: 'PAYROLL_ADMIN', roleName: 'Payroll Administrator', description: 'End-to-end payroll processing, tax configuration, and final settlements', isSystemRole: false },
        { roleCode: 'PAYROLL_OFFICER', roleName: 'Payroll Officer', description: 'Salary calculations, deductions, draft reviews, and slip distribution', isSystemRole: false },
        { roleCode: 'FINANCE_MANAGER', roleName: 'Finance Manager', description: 'Financial ledger verification, loan disbursement, and payment posting', isSystemRole: false },
        { roleCode: 'FINANCE_OFFICER', roleName: 'Finance Officer', description: 'Bank transfer schedules, loan deductions, and expense reconciliations', isSystemRole: false },
        { roleCode: 'HOD', roleName: 'Head of Department', description: 'Departmental staff oversight, hiring requisition, and tier-2 approvals', isSystemRole: false },
        { roleCode: 'PLANT_HEAD', roleName: 'Plant Head / Factory Manager', description: 'Location-specific workforce, plant shifts, and local operations authority', isSystemRole: false },
        { roleCode: 'LINE_MANAGER', roleName: 'Reporting Manager', description: 'Direct reports supervision, shift scheduling, and leave approvals', isSystemRole: false },
        { roleCode: 'RECRUITMENT_OFFICER', roleName: 'Recruitment Officer', description: 'Job openings, applicant screening, interview schedules, and offers', isSystemRole: false },
        { roleCode: 'TRAINING_ADMIN', roleName: 'Training Administrator', description: 'Training calendar, competency assessments, and skill evaluations', isSystemRole: false },
        { roleCode: 'SAFETY_OFFICER', roleName: 'Safety Officer', description: 'HSE compliance, workplace incident reporting, and hazard inspections', isSystemRole: false },
        { roleCode: 'COMPLIANCE_OFFICER', roleName: 'Compliance Officer', description: 'PESSI, EOBI, WPPF, labor law statutory registers, and audits', isSystemRole: false },
        { roleCode: 'AUDITOR', roleName: 'Auditor (Read-Only)', description: 'Read-only access to audit trail, historical ledgers, and compliance files', isSystemRole: false },
        { roleCode: 'EMPLOYEE', roleName: 'Standard Employee / ESS User', description: 'Employee self-service, leave requests, attendance history, and payslips', isSystemRole: false },
      ];

      const newlyCreatedRoleCodes = new Set<string>();
      for (const r of standardRoles) {
        const [existing] = await db.select().from(roles).where(eq(roles.roleCode, r.roleCode));
        if (existing) {
          await db.update(roles).set({ roleName: r.roleName, description: r.description }).where(eq(roles.id, existing.id));
        } else {
          await db.insert(roles).values(r);
          newlyCreatedRoleCodes.add(r.roleCode);
        }
      }

      // 3. Grant All Permissions to SUPER_ADMIN and SYS_ADMIN roles
      const adminRolesToGrant = await db
        .select()
        .from(roles)
        .where(inArray(roles.roleCode, ['SUPER_ADMIN', 'SYS_ADMIN']));
      const allPerms = await db.select().from(permissions);
      for (const adminRole of adminRolesToGrant) {
        const existingRolePerms = await db
          .select({ permissionId: rolePermissions.permissionId })
          .from(rolePermissions)
          .where(eq(rolePermissions.roleId, adminRole.id));
        const existingSet = new Set(existingRolePerms.map((rp) => rp.permissionId));
        for (const perm of allPerms) {
          if (!existingSet.has(perm.id)) {
            await db.insert(rolePermissions).values({ roleId: adminRole.id, permissionId: perm.id }).onConflictDoNothing();
          }
        }
      }

      // 3b. Seed baseline default permissions for HR_OFFICER and HR_ADMIN ONLY if they currently have 0 permissions assigned
      const permByCode = new Map(allPerms.map((p) => [p.permissionCode, p.id]));
      const baselineRoleMatrix: Record<string, string[]> = {
        HR_OFFICER: [
          'dashboard:view',
          'employee:view',
          'employee:create',
          'employee:edit',
          'leave:view',
          'leave:create',
          'attendance:view',
          'attendance:adjust:edit',
          'documents:view',
        ],
        HR_ADMIN: [
          'dashboard:view',
          'employee:view',
          'employee:create',
          'employee:edit',
          'attendance:view',
          'attendance:adjust:edit',
          'attendance:overtime:approve',
          'leave:view',
          'leave:create',
          'leave:approve',
          'documents:view',
          'reports:view',
          'org:shift:edit',
          'recruitment:requisition:create',
          'recruitment:approve',
          'movement:approve',
          'separation:approve',
          'assets:assign:create',
          'benefits:config:edit',
          'special:data:export',
          'special:docs:download',
          'special:confidential:view',
          'admin:masters:manage',
        ],
      };

      for (const [roleCode, defaultCodes] of Object.entries(baselineRoleMatrix)) {
        // Never overwrite an existing role that an administrator intentionally revoked to 0 permissions
        if (!newlyCreatedRoleCodes.has(roleCode)) continue;
        const [targetRole] = await db.select().from(roles).where(eq(roles.roleCode, roleCode));
        if (!targetRole) continue;
        const existingAssigned = await db
          .select({ id: rolePermissions.id })
          .from(rolePermissions)
          .where(eq(rolePermissions.roleId, targetRole.id))
          .limit(1);
        if (existingAssigned.length === 0) {
          for (const code of defaultCodes) {
            const permId = permByCode.get(code);
            if (permId) {
              await db.insert(rolePermissions).values({ roleId: targetRole.id, permissionId: permId });
            }
          }
        }
      }

      // 4. Seed Standard Integrations Catalog
      const standardIntegrations = [
        {
          integrationCode: 'ZKTECO_BIOMETRIC',
          integrationName: 'ZKTeco Biometric Devices & Site Connectors',
          category: 'ATTENDANCE',
          environment: 'PRODUCTION',
          status: 'ACTIVE',
          connectionStatus: 'CONNECTED',
          configJson: {
            connectorProtocol: 'TCP/IP Standalone & Push ADMS',
            syncIntervalMinutes: 30,
            autoMatchPrefixes: ['N-', 'C-', 'G-', 'GPI-'],
            activeDevicesCount: 3,
            notes: 'Physical biometric attendance ingestion across all plants and corporate locations',
          },
        },
        {
          integrationCode: 'EMAIL_SMTP',
          integrationName: 'Enterprise SMTP Notification Dispatcher',
          category: 'COMMUNICATION',
          environment: 'PRODUCTION',
          status: 'ACTIVE',
          connectionStatus: 'CONNECTED',
          configJson: {
            host: 'smtp.gmail.com',
            port: 587,
            secure: false,
            senderName: 'Enterprise HRMS Communications',
            bilingualTemplatesCount: 20,
            notes: 'HTML notifications with English and Urdu language support',
          },
        },
        {
          integrationCode: 'SMS_PAKISTAN',
          integrationName: 'Pakistan Local SMS Gateway (+92)',
          category: 'COMMUNICATION',
          environment: 'PRODUCTION',
          status: 'PLANNED',
          connectionStatus: 'PLANNED_PHASE',
          configJson: {
            phase: 'Phase 2',
            allowedPrefixes: ['+923', '03'],
            providerTarget: 'Telco API (Jazz / Telenor / Zong)',
            characterEncoding: 'GSM 7-bit & Unicode Urdu',
            notes: 'Extensible adapter contract ready; activated in Phase 2',
          },
        },
        {
          integrationCode: 'WHATSAPP_BUSINESS',
          integrationName: 'WhatsApp Business Platform (Cloud API)',
          category: 'COMMUNICATION',
          environment: 'PRODUCTION',
          status: 'PLANNED',
          connectionStatus: 'PLANNED_PHASE',
          configJson: {
            phase: 'Phase 3',
            providerTarget: 'Meta Cloud WhatsApp API',
            interactiveTemplates: true,
            notes: 'Extensible adapter contract ready; activated in Phase 3',
          },
        },
        {
          integrationCode: 'MOBILE_PUSH_ANDROID',
          integrationName: 'Android Mobile App Push Service (FCM)',
          category: 'COMMUNICATION',
          environment: 'PRODUCTION',
          status: 'PLANNED',
          connectionStatus: 'PLANNED_PHASE',
          configJson: {
            phase: 'Phase 4',
            fcmTopic: 'hrms_corporate_alerts',
            platform: 'Android Native',
            notes: 'Extensible adapter contract ready; activated in Phase 4',
          },
        },
        {
          integrationCode: 'WEBHOOK_OUTBOUND',
          integrationName: 'Statutory & Financial ERP Outbound Webhooks',
          category: 'INTEGRATION',
          environment: 'PRODUCTION',
          status: 'ACTIVE',
          connectionStatus: 'CONNECTED',
          configJson: {
            retryLimit: 3,
            timeoutSeconds: 15,
            hmacSignature: 'ENABLED',
            notes: 'Dispatches signed JSON payloads for payroll journal entries and statutory filings',
          },
        },
      ];

      for (const item of standardIntegrations) {
        const [existing] = await db.select().from(systemIntegrations).where(eq(systemIntegrations.integrationCode, item.integrationCode));
        if (existing) {
          await db.update(systemIntegrations).set({
            integrationName: item.integrationName,
            category: item.category,
            configJson: item.configJson,
            updatedAt: new Date(),
          }).where(eq(systemIntegrations.id, existing.id));
        } else {
          await db.insert(systemIntegrations).values(item as any);
        }
      }

      // 5. Default Security Policy
      const existingPolicy = await db.select().from(systemSecurityPolicies).limit(1);
      if (existingPolicy.length === 0) {
        await db.insert(systemSecurityPolicies).values({
          minPasswordLength: 8,
          requireUppercase: true,
          requireLowercase: true,
          requireNumbers: true,
          requireSpecialChars: true,
          maxFailedLoginAttempts: 5,
          lockoutDurationMinutes: 15,
          sessionTimeoutMinutes: 60,
          mfaEnforcedForPrivileged: false,
          passwordExpiryDays: 90,
          preventPasswordReuseCount: 3,
        });
      }

      console.log('[AdminSecurityService] Initialized security foundation, roles, permissions, and integration catalog.');
    } catch (err) {
      console.error('[AdminSecurityService] Error seeding security foundation:', err);
    }
  }

  /**
   * Resolve complete effective access and permissions for any user.
   */
  static async getEffectiveUserAccess(userId: string): Promise<EffectiveUserAccess | null> {
    const [user] = await db
      .select({
        id: users.id,
        uid: users.uid,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        status: users.status,
        isSuperAdmin: users.isSuperAdmin,
        dataScope: users.dataScope,
        employeeId: users.employeeId,
        companyId: users.companyId,
        companyName: companies.companyName,
        locationId: users.locationId,
        locationName: locations.locationName,
        departmentId: users.departmentId,
        departmentName: departments.departmentName,
      })
      .from(users)
      .leftJoin(companies, eq(users.companyId, companies.id))
      .leftJoin(locations, eq(users.locationId, locations.id))
      .leftJoin(departments, eq(users.departmentId, departments.id))
      .where(eq(users.id, userId));

    if (!user) return null;

    // If companyId is not explicitly set on user, fallback to linked employee record
    if (!user.companyId) {
      const [empLink] = await db
        .select({
          companyId: employees.companyId,
          companyName: companies.companyName,
          locationId: employees.locationId,
          locationName: locations.locationName,
          departmentId: employees.departmentId,
          departmentName: departments.departmentName,
        })
        .from(employees)
        .leftJoin(companies, eq(employees.companyId, companies.id))
        .leftJoin(locations, eq(employees.locationId, locations.id))
        .leftJoin(departments, eq(employees.departmentId, departments.id))
        .where(
          or(
            user.employeeId ? eq(employees.id, user.employeeId) : undefined,
            eq(employees.userId, userId),
            ilike(employees.officialEmail, user.email),
            ilike(employees.personalEmail, user.email)
          )
        )
        .limit(1);

      if (empLink && empLink.companyId) {
        user.companyId = empLink.companyId;
        user.companyName = empLink.companyName;
        if (!user.locationId) {
          user.locationId = empLink.locationId;
          user.locationName = empLink.locationName;
        }
        if (!user.departmentId) {
          user.departmentId = empLink.departmentId;
          user.departmentName = empLink.departmentName;
        }
      }
    }

    // Fetch assigned roles
    const assignedRoles = await db
      .select({
        id: roles.id,
        roleCode: roles.roleCode,
        roleName: roles.roleName,
        isSystemRole: roles.isSystemRole,
      })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(eq(userRoles.userId, userId));

    // Fetch permissions from assigned roles
    let effectivePermissions: {
      permissionCode: string;
      permissionName: string;
      module: string;
      category: 'VIEW' | 'CREATE' | 'EDIT' | 'APPROVE' | 'ADMIN' | 'SPECIAL';
      sourceRole: string;
    }[] = [];

    if (user.isSuperAdmin || assignedRoles.some((r) => r.roleCode === 'SUPER_ADMIN')) {
      const allPerms = await db.select().from(permissions);
      effectivePermissions = allPerms.map((p) => ({
        permissionCode: p.permissionCode,
        permissionName: p.permissionName,
        module: p.module,
        category: getPermissionCategory(p.permissionCode),
        sourceRole: 'SUPER_ADMIN',
      }));
    } else if (assignedRoles.length > 0) {
      const roleIds = assignedRoles.map((r) => r.id);
      const perms = await db
        .select({
          permissionCode: permissions.permissionCode,
          permissionName: permissions.permissionName,
          module: permissions.module,
          roleCode: roles.roleCode,
        })
        .from(rolePermissions)
        .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
        .innerJoin(roles, eq(rolePermissions.roleId, roles.id))
        .where(inArray(rolePermissions.roleId, roleIds));

      const permMap = new Map<string, typeof effectivePermissions[0]>();
      for (const p of perms) {
        if (!permMap.has(p.permissionCode)) {
          permMap.set(p.permissionCode, {
            permissionCode: p.permissionCode,
            permissionName: p.permissionName,
            module: p.module,
            category: getPermissionCategory(p.permissionCode),
            sourceRole: p.roleCode,
          });
        }
      }
      effectivePermissions = Array.from(permMap.values());
    }

    // Authorized Companies
    let authCompanies: { id: string; code: string; name: string }[] = [];
    if (user.isSuperAdmin || user.dataScope === 'ALL') {
      const allC = await db.select().from(companies);
      authCompanies = allC.map((c) => ({ id: c.id, code: c.companyCode, name: c.companyName }));
    } else {
      const explicit = await db
        .select({ id: companies.id, code: companies.companyCode, name: companies.companyName })
        .from(userCompanyAccess)
        .innerJoin(companies, eq(userCompanyAccess.companyId, companies.id))
        .where(eq(userCompanyAccess.userId, userId));

      if (user.companyId && !explicit.some((c) => c.id === user.companyId)) {
        const [directC] = await db.select().from(companies).where(eq(companies.id, user.companyId));
        if (directC) {
          explicit.push({ id: directC.id, code: directC.companyCode, name: directC.companyName });
        }
      }
      authCompanies = explicit;
    }

    // Authorized Locations
    let authLocations: { id: string; code: string; name: string }[] = [];
    if (user.isSuperAdmin || user.dataScope === 'ALL' || user.dataScope === 'COMPANY') {
      const allLocs = await db.select().from(locations);
      authLocations = allLocs.map((l) => ({ id: l.id, code: l.locationCode, name: l.locationName }));
    } else {
      const explicitLocs = await db
        .select({ id: locations.id, code: locations.locationCode, name: locations.locationName })
        .from(userLocationAccess)
        .innerJoin(locations, eq(userLocationAccess.locationId, locations.id))
        .where(eq(userLocationAccess.userId, userId));

      if (user.locationId && !explicitLocs.some((l) => l.id === user.locationId)) {
        const [directL] = await db.select().from(locations).where(eq(locations.id, user.locationId));
        if (directL) {
          explicitLocs.push({ id: directL.id, code: directL.locationCode, name: directL.locationName });
        }
      }
      authLocations = explicitLocs;
    }

    // Authorized Departments
    let authDepartments: { id: string; code: string; name: string }[] = [];
    if (user.isSuperAdmin || user.dataScope === 'ALL' || user.dataScope === 'COMPANY' || user.dataScope === 'LOCATION') {
      const allDepts = await db.select().from(departments);
      authDepartments = allDepts.map((d) => ({ id: d.id, code: d.departmentCode, name: d.departmentName }));
    } else {
      const explicitDepts = await db
        .select({ id: departments.id, code: departments.departmentCode, name: departments.departmentName })
        .from(userDepartmentAccess)
        .innerJoin(departments, eq(userDepartmentAccess.departmentId, departments.id))
        .where(eq(userDepartmentAccess.userId, userId));

      if (user.departmentId && !explicitDepts.some((d) => d.id === user.departmentId)) {
        const [directD] = await db.select().from(departments).where(eq(departments.id, user.departmentId));
        if (directD) {
          explicitDepts.push({ id: directD.id, code: directD.departmentCode, name: directD.departmentName });
        }
      }
      authDepartments = explicitDepts;
    }

    const hasPerm = (code: string) => user.isSuperAdmin || effectivePermissions.some((p) => p.permissionCode === code);

    return {
      user: {
        id: user.id,
        uid: user.uid,
        email: user.email,
        fullName: `${user.firstName} ${user.lastName}`.trim(),
        status: user.status,
        isSuperAdmin: user.isSuperAdmin,
        dataScope: user.dataScope,
        employeeId: user.employeeId,
        companyId: user.companyId,
        companyName: user.companyName,
        locationId: user.locationId,
        locationName: user.locationName,
        departmentId: user.departmentId,
        departmentName: user.departmentName,
      },
      roles: assignedRoles,
      effectivePermissions,
      dataScopes: {
        globalScope: user.dataScope,
        authorizedCompanies: authCompanies,
        authorizedLocations: authLocations,
        authorizedDepartments: authDepartments,
      },
      confidentialAccess: {
        canViewSalary: hasPerm('payroll:salary:view'),
        canViewMedical: hasPerm('special:confidential:view'),
        canViewDisciplinary: hasPerm('special:confidential:view'),
        canManageBackups: hasPerm('admin:backups:manage'),
        canRestoreDatabase: hasPerm('admin:restore:execute'),
      },
    };
  }

  static isBackupInProgress = false;

  /**
   * Execute a genuine PostgreSQL backup via pg_dump, store it inside the server backup directory,
   * write a sibling .sha256 checksum file, and record verified metadata in system_backups.
   */
  static async createDatabaseBackup(
    backupType: BackupType,
    requestedByUserId?: string
  ): Promise<any> {
    if (!isValidBackupType(backupType)) {
      throw new Error('Invalid backup type requested.');
    }

    if (AdminSecurityService.isBackupInProgress) {
      const err: any = new Error('A database backup is already in progress. Please wait for it to finish.');
      err.statusCode = 409;
      throw err;
    }

    AdminSecurityService.isBackupInProgress = true;
    try {
    const backupDir = ensureBackupDirectory();
    const backupName = buildBackupFileName(backupType);
    const outputPath = resolveBackupFilePath(backupName, backupDir);

    // Inspect ALL public tables and exact row counts (no artificial 30-table cap)
    const tableRes = await db.execute(sql`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
      ORDER BY table_name;
    `);
    const allTableNames: string[] = tableRes.rows
      .map((r: any) => String(r.table_name || ''))
      .filter(Boolean);

    const targetTables =
      backupType === 'DOCUMENTS_METADATA'
        ? allTableNames.filter((t) => t.toLowerCase().includes('document'))
        : allTableNames;

    // Run real pg_dump first so failed dumps never insert bogus backup records
    const dumpResult = await runPgDumpToFile({
      backupType,
      outputPath,
      documentTables: targetTables,
    });

    let totalRecords = 0;
    const tableStats: Record<string, number> = {};
    if (backupType !== 'SCHEMA_ONLY') {
      for (const tbl of targetTables) {
        try {
          const countRes = await db.execute(
            sql.raw(`SELECT count(*)::bigint as c FROM "public".${quotePgIdentifier(tbl)}`)
          );
          const c = Number((countRes.rows[0] as any)?.c || 0);
          tableStats[tbl] = c;
          totalRecords += c;
        } catch {
          tableStats[tbl] = 0;
        }
      }
    }

    const checksumFilePath = `${outputPath}.sha256`;
    const backupPayload = {
      timestamp: new Date().toISOString(),
      backupType,
      storage: 'LOCAL_DISK',
      format: 'PG_CUSTOM_COMPRESSED',
      backupDirectory: backupDir,
      filePath: outputPath,
      checksumFilePath,
      pgDumpVersion: dumpResult.pgDumpVersion,
      tablesCount: targetTables.length,
      totalRecords,
      tableStats,
    };

    const [newBackup] = await db
      .insert(systemBackups)
      .values({
        backupName,
        backupType,
        destination: outputPath.slice(0, 255),
        fileSizeBytes: dumpResult.sizeBytes,
        tableCount: targetTables.length,
        recordCount: totalRecords,
        status: 'COMPLETED',
        checksum: dumpResult.checksum,
        verificationStatus: 'VERIFIED',
        verifiedAt: new Date(),
        metadataJson: backupPayload,
        createdAt: new Date(),
        createdBy: requestedByUserId || null,
      })
      .returning();

    await logAdminAudit({
      userId: requestedByUserId,
      action: 'BACKUP_CREATED',
      module: 'Security & Backup',
      tableName: 'system_backups',
      recordId: newBackup.id,
      newState: {
        id: newBackup.id,
        backupName: newBackup.backupName,
        backupType: newBackup.backupType,
        destination: newBackup.destination,
        fileSizeBytes: newBackup.fileSizeBytes,
        tableCount: newBackup.tableCount,
        recordCount: newBackup.recordCount,
        checksum: newBackup.checksum,
      },
    });

    return {
      ...newBackup,
      fileExists: true,
    };
    } finally {
      AdminSecurityService.isBackupInProgress = false;
    }
  }

  /**
   * Verify a stored backup file on disk against its recorded SHA-256 checksum.
   */
  static async verifyDatabaseBackup(backupId: string): Promise<{
    found: boolean;
    fileMissing?: boolean;
    matched?: boolean;
    backup?: any;
    expectedChecksum?: string | null;
    actualChecksum?: string;
    message?: string;
  }> {
    const [backup] = await db.select().from(systemBackups).where(eq(systemBackups.id, backupId));
    if (!backup) return { found: false };

    let filePath: string;
    try {
      filePath = resolveBackupFilePath(backup.backupName, getBackupDirectory());
    } catch {
      const [updated] = await db
        .update(systemBackups)
        .set({ verificationStatus: 'FAILED', verifiedAt: new Date() })
        .where(eq(systemBackups.id, backupId))
        .returning();
      return {
        found: true,
        fileMissing: true,
        matched: false,
        backup: { ...updated, fileExists: false },
        message: 'Backup file is not present on server disk (legacy metadata-only record).',
      };
    }

    if (!fs.existsSync(filePath)) {
      const [updated] = await db
        .update(systemBackups)
        .set({ verificationStatus: 'FAILED', verifiedAt: new Date() })
        .where(eq(systemBackups.id, backupId))
        .returning();
      return {
        found: true,
        fileMissing: true,
        matched: false,
        backup: { ...updated, fileExists: false },
        message: `Backup file not found at ${filePath}.`,
      };
    }

    const actualChecksum = await computeFileSha256(filePath);
    const expectedChecksum = backup.checksum || '';
    const matched =
      expectedChecksum.length === actualChecksum.length &&
      expectedChecksum.length > 0 &&
      crypto.timingSafeEqual(
        Buffer.from(expectedChecksum, 'utf8'),
        Buffer.from(actualChecksum, 'utf8')
      );

    const [updated] = await db
      .update(systemBackups)
      .set({
        verificationStatus: matched ? 'VERIFIED' : 'FAILED',
        verifiedAt: new Date(),
      })
      .where(eq(systemBackups.id, backupId))
      .returning();

    return {
      found: true,
      fileMissing: false,
      matched,
      backup: { ...updated, fileExists: true },
      expectedChecksum,
      actualChecksum,
      message: matched
        ? 'Backup file SHA-256 checksum matches the recorded hash.'
        : 'SHA-256 checksum mismatch! Backup file may have been modified or corrupted.',
    };
  }

  /**
   * Execute non-destructive recovery verification against the actual backup archive on disk.
   * Re-checks SHA-256 hash and runs read-only `pg_restore --list` without touching production data.
   */
  static async simulateBackupRecovery(
    backupId: string,
    performedByUserId?: string,
    targetEnvironment: string = 'ISOLATED_SANDBOX'
  ): Promise<any> {
    const [backup] = await db.select().from(systemBackups).where(eq(systemBackups.id, backupId));
    if (!backup) throw new Error('Backup snapshot not found');

    let filePath: string | null = null;
    try {
      const candidate = resolveBackupFilePath(backup.backupName, getBackupDirectory());
      if (fs.existsSync(candidate)) {
        filePath = candidate;
      }
    } catch {
      filePath = null;
    }

    if (!filePath) {
      const verificationChecks = [
        { check: 'Backup file present on server disk', passed: false, details: `No backup archive found for "${backup.backupName}". This appears to be a legacy metadata-only record.` },
        { check: 'SHA-256 Checksum validation', passed: false, details: 'Skipped because backup file is missing from disk.' },
        { check: 'pg_restore archive readability test', passed: false, details: 'Skipped because backup file is missing from disk.' },
      ];

      const [recoveryLog] = await db
        .insert(systemRecoveryLogs)
        .values({
          backupId: backup.id,
          recoveryType: 'VERIFICATION_TEST',
          targetEnvironment,
          status: 'FAILED',
          tablesRestored: 0,
          recordsVerified: 0,
          verificationResultsJson: {
            testTimestamp: new Date().toISOString(),
            checks: verificationChecks,
            overallStatus: 'FAILED',
            sandboxIsolated: true,
            productionOverwritten: false,
          },
          notes: `Recovery verification could not run for "${backup.backupName}" because no backup file exists on server disk. Create a new full backup to generate a restorable archive.`,
          performedBy: performedByUserId || null,
        })
        .returning();

      return recoveryLog;
    }

    const stats = fs.statSync(filePath);
    const actualChecksum = await computeFileSha256(filePath);
    const expectedChecksum = backup.checksum || '';
    const checksumPassed =
      expectedChecksum.length === actualChecksum.length &&
      expectedChecksum.length > 0 &&
      crypto.timingSafeEqual(
        Buffer.from(expectedChecksum, 'utf8'),
        Buffer.from(actualChecksum, 'utf8')
      );

    let archiveCheckPassed = false;
    let archiveDetails = '';
    let tableDataCount = 0;
    try {
      const toc = await verifyDumpArchiveReadable(filePath);
      archiveCheckPassed = true;
      archiveDetails = toc.details;
      tableDataCount = toc.tableDataCount ?? backup.tableCount;
    } catch (err: any) {
      archiveCheckPassed = false;
      archiveDetails = `pg_restore could not read archive: ${err?.message || 'Unknown error'}`;
    }

    const overallPassed = checksumPassed && archiveCheckPassed && stats.size > 0;
    const verificationChecks = [
      { check: 'Backup file present on server disk', passed: stats.size > 0, details: `${filePath} (${(stats.size / 1024).toFixed(1)} KB)` },
      { check: 'SHA-256 Checksum validation', passed: checksumPassed, details: checksumPassed ? `Matched hash: ${actualChecksum.slice(0, 16)}...` : 'Hash mismatch against recorded checksum' },
      { check: 'pg_restore archive readability test', passed: archiveCheckPassed, details: archiveDetails },
    ];

    const [recoveryLog] = await db
      .insert(systemRecoveryLogs)
      .values({
        backupId: backup.id,
        recoveryType: 'VERIFICATION_TEST',
        targetEnvironment,
        status: overallPassed ? 'COMPLETED' : 'FAILED',
        tablesRestored: tableDataCount,
        recordsVerified: backup.recordCount,
        verificationResultsJson: {
          testTimestamp: new Date().toISOString(),
          checks: verificationChecks,
          overallStatus: overallPassed ? 'PASSED' : 'FAILED',
          sandboxIsolated: true,
          productionOverwritten: false,
        },
        notes: overallPassed
          ? `Verified real archive "${backup.backupName}" (${(stats.size / (1024 * 1024)).toFixed(2)} MB). ${archiveDetails} Production data untouched.`
          : `Verification failed for "${backup.backupName}". Check checksum and archive integrity details.`,
        performedBy: performedByUserId || null,
      })
      .returning();

    await logAdminAudit({
      userId: performedByUserId,
      action: overallPassed ? 'RECOVERY_VERIFIED' : 'RECOVERY_VERIFY_FAILED',
      module: 'Security & Backup',
      tableName: 'system_recovery_logs',
      recordId: recoveryLog.id,
      newState: recoveryLog,
    });

    return recoveryLog;
  }

  /**
   * Generates a cryptographically secure, high-entropy temporary password.
   * Format: 14 characters including uppercase, lowercase, numbers, and symbols.
   */
  static generateSecurePassword(): string {
    const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const lower = 'abcdefghijkmnopqrstuvwxyz';
    const numbers = '23456789';
    const symbols = '!@#$%^&*_-+=';
    const all = upper + lower + numbers + symbols;

    const pick = (chars: string, count: number) => {
      let res = '';
      const bytes = crypto.randomBytes(count);
      for (let i = 0; i < count; i++) {
        res += chars[bytes[i] % chars.length];
      }
      return res;
    };

    const parts = [
      pick(upper, 3),
      pick(lower, 4),
      pick(numbers, 3),
      pick(symbols, 2),
      pick(all, 2),
    ].join('');

    return parts
      .split('')
      .sort(() => crypto.randomBytes(1)[0] - 128)
      .join('');
  }

  /**
   * Validates a password against centralized enterprise password policy:
   * - Minimum 12 characters.
   * - Not empty.
   * - Must not equal user's email or employee ID.
   */
  static validatePasswordPolicy(
    password: string,
    userContext?: { email?: string | null; employeeCode?: string | null }
  ): { valid: boolean; error?: string } {
    if (!password || typeof password !== 'string') {
      return { valid: false, error: 'Password is required and cannot be empty.' };
    }

    const trimmed = password.trim();
    if (trimmed.length < 12) {
      return { valid: false, error: 'Password must be at least 12 characters long.' };
    }

    if (userContext?.email) {
      const emailLower = userContext.email.toLowerCase().trim();
      const localPart = emailLower.split('@')[0];
      const pwdLower = trimmed.toLowerCase();
      if (pwdLower === emailLower || (localPart && localPart.length > 2 && pwdLower === localPart)) {
        return { valid: false, error: 'Password cannot be your email address or username.' };
      }
    }

    if (userContext?.employeeCode) {
      const codeLower = userContext.employeeCode.toLowerCase().trim();
      if (codeLower && trimmed.toLowerCase() === codeLower) {
        return { valid: false, error: 'Password cannot be your Employee ID.' };
      }
    }

    return { valid: true };
  }
}

function getPermissionCategory(code: string): 'VIEW' | 'CREATE' | 'EDIT' | 'APPROVE' | 'ADMIN' | 'SPECIAL' {
  if (code.includes(':view') || code.startsWith('view:')) return 'VIEW';
  if (code.includes(':create')) return 'CREATE';
  if (code.includes(':edit') || code.includes(':adjust')) return 'EDIT';
  if (code.includes(':approve')) return 'APPROVE';
  if (code.startsWith('admin:') || code.includes(':manage')) return 'ADMIN';
  return 'SPECIAL';
}

async function logAdminAudit(params: {
  userId?: string | null;
  action: string;
  module: string;
  tableName: string;
  recordId: string;
  previousState?: any;
  newState?: any;
}) {
  try {
    await db.insert(auditLogs).values({
      userId: params.userId || null,
      action: params.action,
      module: params.module,
      tableName: params.tableName,
      recordId: params.recordId,
      previousState: params.previousState || null,
      newState: params.newState || null,
      ipAddress: '127.0.0.1',
      userAgent: 'HRMS-Security-Engine/1.0',
    });
  } catch (e) {
    console.error('Failed to log admin audit:', e);
  }
}
