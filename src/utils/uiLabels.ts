/**
 * Centralized human-readable formatting helpers for backend enum codes, statuses,
 * payment methods, component types, and role display labels.
 *
 * Ensures technical UPPER_SNAKE_CASE / enum tokens never leak raw into the UI
 * while preserving exact underlying IDs/enum values for API payloads.
 */

const ACRONYMS = new Set([
  'HR',
  'IT',
  'OT',
  'FBR',
  'EOBI',
  'PESSI',
  'CNIC',
  'NTN',
  'GPS',
  'LWP',
  'PKR',
  'ERP',
  'ESS',
  'MSS',
  'HRA',
  'API',
  'SSO',
  'ZK',
  'RBAC',
  'PF',
  'IP',
  'URL',
  'ID',
  'PDF',
  'PPE',
  'ER',
  'SOP',
  'LOA',
  'NOC',
  'IBAN',
  'KYC',
  'SQL',
  'CSV',
  'PO',
  'GRN',
  'SSL',
  'SLA',
  'LWD',
  'KPI',
  'ISO',
  'OTP',
  'MFA',
  'WHT',
  'QR',
  'SMS',
  'UUID',
  'DOB',
  'DOJ',
  'JD',
]);

const EXACT_LABEL_MAP: Record<string, string> = {
  // Draft Payroll Batch Statuses
  DRAFT_CALCULATING: 'Calculating Draft',
  DRAFT_READY: 'Draft Ready',
  DRAFT_WITH_EXCEPTIONS: 'Draft With Exceptions',
  DRAFT_DISCARDED: 'Discarded',
  POSTED: 'Posted',

  // Payroll Period & Workflow Statuses
  DRAFT: 'Draft',
  OPEN: 'Open',
  UPCOMING: 'Upcoming',
  REVIEW: 'Under Review',
  UNDER_REVIEW: 'Under Review',
  APPROVAL_PENDING: 'Pending Approval',
  PENDING_APPROVAL: 'Pending Approval',
  APPROVED: 'Approved',
  FINALIZED: 'Finalized',
  PAID: 'Paid',
  CLOSED: 'Closed',
  REOPENED: 'Reopened',
  LOCKED: 'Locked',
  UNLOCKED: 'Unlocked',

  // General / Approval / User / Entity Statuses
  ACTIVE: 'Active',
  INACTIVE: 'Inactive',
  SUSPENDED: 'Suspended',
  PENDING: 'Pending',
  REJECTED: 'Rejected',
  CANCELLED: 'Cancelled',
  CANCELED: 'Cancelled',
  COMPLETED: 'Completed',
  COMPLETE: 'Complete',
  IN_PROGRESS: 'In Progress',
  CALCULATED: 'Calculated',
  VERIFIED: 'Verified',
  FLAGGED_FOR_REVIEW: 'Flagged For Review',
  CLARIFICATION_REQUESTED: 'Clarification Requested',
  DISBURSED: 'Disbursed',
  UNPAID: 'Unpaid',
  PARTIALLY_PAID: 'Partially Paid',
  OVERDUE: 'Overdue',
  SKIPPED: 'Skipped',
  DEFERRED: 'Deferred',
  RELEASED: 'Released',
  ARCHIVED: 'Archived',
  VACANT: 'Vacant',
  FILLED: 'Filled',
  FROZEN: 'Frozen',
  ABOLISHED: 'Abolished',
  SUCCESS: 'Success',
  FAILED: 'Failed',
  WARNING: 'Warning',
  ERROR: 'Error',
  NORMAL: 'Normal',
  RESOLVED: 'Resolved',
  ESCALATED: 'Escalated',
  DISMISSED: 'Dismissed',
  RETURNED: 'Returned',
  REASSIGNED: 'Reassigned',
  SUBMITTED: 'Submitted',
  WITHDRAWN: 'Withdrawn',
  ISSUED: 'Issued',
  ACKNOWLEDGED: 'Acknowledged',
  SHORTLISTED: 'Shortlisted',
  INTERVIEWED: 'Interviewed',
  OFFERED: 'Offered',
  HIRED: 'Hired',
  PUBLISHED: 'Published',
  SCHEDULED: 'Scheduled',
  EXPIRED: 'Expired',
  NOT_STARTED: 'Not Started',
  ON_HOLD: 'On Hold',
  ALL: 'All',
  NONE: 'None',
  N_A: 'N/A',

  // Employment Statuses
  PROBATION: 'Probation',
  CONFIRMED: 'Confirmed',
  NOTICE_PERIOD: 'Notice Period',
  RESIGNED: 'Resigned',
  TERMINATED: 'Terminated',
  RETIRED: 'Retired',

  // Payment Methods
  ONLINE_TRANSFER: 'Online Transfer',
  BANK_TRANSFER: 'Bank Transfer',
  CROSS_CHEQUE: 'Cross Cheque',
  CASH: 'Cash',
  SPLIT: 'Split (Bank + Cash)',
  CHEQUE: 'Cheque',

  // Salary & Payroll Component Types
  EARNING: 'Earning',
  DEDUCTION: 'Deduction',
  EMPLOYER_CONTRIBUTION: 'Employer Contribution',
  REIMBURSEMENT: 'Reimbursement',
  BASE: 'Base',

  // Revision / Arrear / Loan / Attendance Deduction Types
  ANNUAL_INCREMENT: 'Annual Increment',
  PROMOTION: 'Promotion',
  MARKET_ADJUSTMENT: 'Market Adjustment',
  EMPLOYMENT_CONFIRMATION: 'Employment Confirmation',
  CONFIRMATION: 'Confirmation',
  CORRECTION: 'Correction',
  SALARY_REVISION: 'Salary Revision',
  ATTENDANCE_CORRECTION: 'Attendance Correction',
  LEAVE_ADJUSTMENT: 'Leave Adjustment',
  LOAN: 'Company Loan',
  SALARY_ADVANCE: 'Salary Advance',
  DEVICE_PURCHASE: 'Device Finance',
  LATE_ARRIVAL: 'Late Arrival',
  EARLY_EXIT: 'Early Exit',
  HALF_DAY: 'Half Day',
  FULL_DAY: 'Full Day',
  FIRST_HALF: 'First Half',
  SECOND_HALF: 'Second Half',
  ABSENT: 'Absent',
  PRESENT: 'Present',
  ON_LEAVE: 'On Leave',
  WEEKLY_OFF: 'Weekly Off',
  PUBLIC_HOLIDAY: 'Public Holiday',
  REST_DAY: 'Rest Day',
  MISSING_IN: 'Missing Check-In',
  MISSING_OUT: 'Missing Check-Out',
  MISSING_PUNCH: 'Missing Punch',
  CHECK_IN: 'Check-In',
  CHECK_OUT: 'Check-Out',
};

const ACTION_LABEL_MAP: Record<string, string> = {
  LOGIN_SUCCESS: 'Login Successful',
  LOGIN_FAILED: 'Login Failed',
  LOGIN_FAILURE: 'Login Failed',
  LOGOUT: 'Logout',
  LOGOUT_SUCCESS: 'Logged Out',
  ADMIN_SETUP: 'Admin Setup',
  PERMISSION_CHANGE: 'Permission Change',
  PERMISSIONS_UPDATED: 'Permissions Updated',
  ROLE_ASSIGNED: 'Role Assigned',
  ROLE_REVOKED: 'Role Revoked',
  ROLE_CHANGE: 'Role Changed',
  PASSWORD_RESET: 'Password Reset',
  PASSWORD_CHANGE: 'Password Changed',
  PASSWORD_CHANGED: 'Password Changed',
  ACCOUNT_LOCKED: 'Account Locked',
  ACCOUNT_UNLOCK: 'Account Unlocked',
  ACCOUNT_UNLOCKED: 'Account Unlocked',
  ACCOUNT_CREATED: 'Account Created',
  CREATE: 'Created',
  CREATED: 'Created',
  UPDATE: 'Updated',
  UPDATED: 'Updated',
  DELETE: 'Deleted',
  DELETED: 'Deleted',
  ACTIVATE: 'Activated',
  ACTIVATED: 'Activated',
  DEACTIVATE: 'Deactivated',
  DEACTIVATED: 'Deactivated',
  APPROVE: 'Approved',
  APPROVED: 'Approved',
  REJECT: 'Rejected',
  REJECTED: 'Rejected',
  RETURN: 'Returned',
  RETURNED: 'Returned',
  REASSIGN: 'Reassigned',
  REASSIGNED: 'Reassigned',
  SUBMIT: 'Submitted',
  SUBMITTED: 'Submitted',
  WITHDRAW: 'Withdrawn',
  WITHDRAWN: 'Withdrawn',
  CANCEL: 'Cancelled',
  CANCELLED: 'Cancelled',
  EXPORT: 'Exported',
  IMPORT: 'Imported',
  BULK_IMPORT: 'Bulk Import',
  BACKUP: 'Backup Created',
  RESTORE: 'Restored',
  ENABLE: 'Enabled',
  DISABLE: 'Disabled',
  RESET: 'Reset',
  REVOKE: 'Revoked',
  GRANT: 'Granted',
  CLOSE: 'Closed',
  REOPEN: 'Reopened',
  LOCK: 'Locked',
  UNLOCK: 'Unlocked',
  POST: 'Posted',
  FINALIZE: 'Finalized',
  DISBURSE: 'Disbursed',
  VERIFY: 'Verified',
};

const TABLE_NAME_LABEL_MAP: Record<string, string> = {
  users: 'Users',
  user_sessions: 'User Sessions',
  user_roles: 'User Roles',
  roles: 'Roles',
  permissions: 'Permissions',
  role_permissions: 'Role Permissions',
  audit_logs: 'Audit Logs',
  security_settings: 'Security Settings',
  system_settings: 'System Settings',
  system_backups: 'System Backups',
  employees: 'Employees',
  employee_documents: 'Employee Documents',
  employee_movement_requests: 'Employee Movement Requests',
  companies: 'Companies',
  branches: 'Branches',
  departments: 'Departments',
  designations: 'Designations',
  grades: 'Grades',
  divisions: 'Divisions',
  daily_attendance: 'Daily Attendance',
  attendance_logs: 'Attendance Logs',
  attendance_corrections: 'Attendance Corrections',
  shift_rosters: 'Shift Rosters',
  shifts: 'Shifts',
  overtime_requests: 'Overtime Requests',
  leave_applications: 'Leave Applications',
  leave_balances: 'Leave Balances',
  leave_types: 'Leave Types',
  payroll_periods: 'Payroll Periods',
  payroll_runs: 'Payroll Runs',
  payroll_adjustments: 'Payroll Adjustments',
  salary_slips: 'Salary Slips',
  salary_components: 'Salary Components',
  salary_structures: 'Salary Structures',
  salary_revisions: 'Salary Revisions',
  employee_salaries: 'Employee Salaries',
  employee_loans: 'Employee Loans',
  loan_applications: 'Loan Applications',
  loan_repayments: 'Loan Repayments',
  loan_types: 'Loan Types',
  approval_workflows: 'Approval Workflows',
  approval_requests: 'Approval Requests',
  approval_steps: 'Approval Steps',
  fiscal_years: 'Fiscal Years',
  fiscal_periods: 'Fiscal Periods',
  job_postings: 'Job Postings',
  job_applications: 'Job Applications',
  candidates: 'Candidates',
  interviews: 'Interviews',
  disciplinary_cases: 'Disciplinary Cases',
  separation_cases: 'Separation Cases',
  er_cases: 'Employee Relations Cases',
  announcements: 'Announcements',
  notifications: 'Notifications',
};

const MODULE_LABEL_MAP: Record<string, string> = {
  ORG: 'Organization',
  PERSONNEL: 'Personnel',
  ATTENDANCE: 'Attendance',
  LEAVE: 'Leaves',
  LEAVES: 'Leaves',
  PAYROLL: 'Payroll',
  LOAN: 'Loans & Advances',
  LOANS: 'Loans & Advances',
  LOANS_ADVANCES: 'Loans & Advances',
  BENEFIT: 'Benefits',
  BENEFITS: 'Benefits',
  RECRUITMENT: 'Recruitment',
  ONBOARDING: 'Onboarding',
  TRAINING: 'Training',
  PERFORMANCE: 'Performance',
  ER: 'Employee Relations',
  EMPLOYEE_RELATIONS: 'Employee Relations',
  DISCIPLINE: 'Disciplinary',
  DISCIPLINARY: 'Disciplinary',
  SEPARATION: 'Separation',
  COMPLIANCE: 'Compliance',
  SAFETY: 'Safety & Health',
  ASSET: 'Assets',
  ASSETS: 'Assets',
  ESS: 'Employee Self-Service',
  MSS: 'Manager Self-Service',
  REPORT: 'Reports',
  REPORTS: 'Reports',
  HR_LETTER: 'HR Letters',
  HR_LETTERS: 'HR Letters',
  ADMIN: 'Administration',
  SECURITY: 'Security',
  SECURITY_AUTH: 'Security & Authentication',
  ANALYTICS: 'Analytics',
  NOTIFICATION: 'Notifications',
  NOTIFICATIONS: 'Notifications',
  TECHNICAL: 'Technical',
  GENERAL: 'General',
  POLICY: 'Policy',
  EXPENSE: 'Expense Claims',
  CLAIMS: 'Expense Claims',
  TRAVEL: 'Travel',
  HR: 'HR',
  FINANCE: 'Finance',
  SYSTEM: 'System',
  CONFIG: 'Configuration',
  SETTINGS: 'Settings',
  FISCAL_YEAR: 'Fiscal Year',
};

function toTitleWord(token: string): string {
  const upper = token.toUpperCase();
  if (ACRONYMS.has(upper)) return upper;
  return token.charAt(0).toUpperCase() + token.slice(1).toLowerCase();
}

/**
 * Converts any backend enum / UPPER_SNAKE_CASE code into a clean human-readable label.
 * e.g. "DRAFT_WITH_EXCEPTIONS" -> "Draft With Exceptions", "REVIEW" -> "Under Review".
 */
export function formatStatusLabel(value: string | null | undefined, fallback = '—'): string {
  if (value === null || value === undefined) return fallback;
  const trimmed = String(value).trim();
  if (!trimmed) return fallback;

  const upper = trimmed.toUpperCase();
  if (EXACT_LABEL_MAP[upper]) {
    return EXACT_LABEL_MAP[upper];
  }

  // If string contains underscores or is all-uppercase letters/numbers/hyphens (enum style), humanize it
  if (trimmed.includes('_') || trimmed === upper) {
    return trimmed
      .split(/[_-]+/)
      .filter(Boolean)
      .map(toTitleWord)
      .join(' ');
  }

  return trimmed;
}

/**
 * Converts audit / workflow action codes into natural human-readable labels.
 * e.g. "LOGIN_SUCCESS" -> "Login Successful", "ADMIN_SETUP" -> "Admin Setup".
 */
export function formatActionLabel(value: string | null | undefined, fallback = '—'): string {
  if (value === null || value === undefined) return fallback;
  const trimmed = String(value).trim();
  if (!trimmed) return fallback;

  const normalized = trimmed.toUpperCase().replace(/[\s-]+/g, '_');
  if (ACTION_LABEL_MAP[normalized]) {
    return ACTION_LABEL_MAP[normalized];
  }

  return formatStatusLabel(trimmed, fallback);
}

/**
 * Converts lowercase snake_case database table names into friendly entity labels.
 * e.g. "user_sessions" -> "User Sessions", "users" -> "Users".
 */
export function formatTableNameLabel(value: string | null | undefined, fallback = '—'): string {
  if (value === null || value === undefined) return fallback;
  const trimmed = String(value).trim();
  if (!trimmed) return fallback;

  const lower = trimmed.toLowerCase();
  if (TABLE_NAME_LABEL_MAP[lower]) {
    return TABLE_NAME_LABEL_MAP[lower];
  }

  return trimmed
    .split(/[_-]+/)
    .filter(Boolean)
    .map(toTitleWord)
    .join(' ');
}

/**
 * Formats module / category keys while preserving already-readable titles.
 * e.g. "payroll" -> "Payroll", "EMPLOYEE_RELATIONS" -> "Employee Relations",
 * "Security & Authentication" -> "Security & Authentication".
 */
export function formatModuleLabel(value: string | null | undefined, fallback = '—'): string {
  if (value === null || value === undefined) return fallback;
  const trimmed = String(value).trim();
  if (!trimmed) return fallback;

  const normalized = trimmed.toUpperCase().replace(/[\s-]+/g, '_');
  if (MODULE_LABEL_MAP[normalized]) {
    return MODULE_LABEL_MAP[normalized];
  }

  // If already mixed-case readable text without underscores, leave it intact
  if (!trimmed.includes('_') && trimmed !== trimmed.toUpperCase() && trimmed !== trimmed.toLowerCase()) {
    return trimmed;
  }

  return trimmed
    .split(/[_-]+/)
    .filter(Boolean)
    .map(toTitleWord)
    .join(' ');
}

export function formatPaymentMethodLabel(method: string | null | undefined, fallback = '—'): string {
  return formatStatusLabel(method, fallback);
}

export function formatComponentTypeLabel(type: string | null | undefined, fallback = '—'): string {
  return formatStatusLabel(type, fallback);
}

/**
 * Formats a security role for UI display without appending raw internal "(ROLE_CODE)".
 */
export function formatRoleLabel(roleName?: string | null, roleCode?: string | null, fallback = 'Role'): string {
  const name = typeof roleName === 'string' ? roleName.trim() : '';
  if (name) return name;
  const code = typeof roleCode === 'string' ? roleCode.trim() : '';
  if (code) return formatStatusLabel(code, fallback);
  return fallback;
}

/**
 * Cleans deduction labels displayed on official salary slips and downloaded PDFs.
 * - "Loan Installment #1 (LON-HIST-2026-0006)" -> "Loan Installment"
 * - "Income Tax (FBR Withholding)" -> "Income Tax"
 * - "Income Tax (FBR / WHT)" -> "Income Tax"
 */
export function formatSalarySlipDeductionLabel(
  name: string | null | undefined,
  fallback = 'Deduction'
): string {
  if (name === null || name === undefined) return fallback;
  const trimmed = String(name).trim();
  if (!trimmed) return fallback;

  if (/^loan\s+installment\b/i.test(trimmed)) {
    return 'Loan Installment';
  }

  if (/^income\s+tax\s*\(\s*fbr[^)]*\)$/i.test(trimmed)) {
    return 'Income Tax';
  }

  return trimmed;
}

// ============================================================================
// SEPARATION WORKFLOW HELPERS (shared by backend routes & dossier modal)
// ============================================================================

export const SEPARATION_STAGE_ORDER = [
  'INITIATION',
  'APPROVAL',
  'NOTICE_PERIOD',
  'EXIT_INTERVIEW',
  'CLEARANCE',
  'FINAL_SETTLEMENT',
  'SETTLEMENT_PAID',
  'CERTIFICATE_ISSUED',
  'CLOSED',
] as const;

export type SeparationStageKey = (typeof SEPARATION_STAGE_ORDER)[number];

const PAID_SETTLEMENT_STATUSES = new Set(['PAID', 'PAYMENT_PROCESSED', 'SETTLED', 'COMPLETED']);
const TERMINAL_CASE_STATUSES = new Set(['COMPLETED', 'CLOSED', 'CANCELLED', 'WITHDRAWN']);

export function getStageIndex(stage?: string | null): number {
  const normalized = String(stage || '').toUpperCase().trim();
  if (normalized === 'INITIATED') return 0;
  if (normalized === 'RESIGNATION_SUBMITTED') return 1;
  const idx = (SEPARATION_STAGE_ORDER as readonly string[]).indexOf(normalized);
  return idx >= 0 ? idx : 0;
}

export function isTerminalCaseStatus(status?: string | null, currentStage?: string | null): boolean {
  const st = String(status || '').toUpperCase().trim();
  const stage = String(currentStage || '').toUpperCase().trim();
  return TERMINAL_CASE_STATUSES.has(st) || stage === 'CLOSED';
}

export function isSettlementPaid(status?: string | null): boolean {
  return PAID_SETTLEMENT_STATUSES.has(String(status || '').toUpperCase().trim());
}

export function isSettlementEditable(status?: string | null): boolean {
  if (!status) return true;
  return !isSettlementPaid(status);
}

export interface CloseCaseCheckInput {
  currentStage?: string | null;
  caseStatus?: string | null;
  clearanceCount: number;
  clearedCount: number;
  settlementStatus?: string | null;
}

export function getCloseCaseBlocker(input: CloseCaseCheckInput): string | null {
  if (isTerminalCaseStatus(input.caseStatus, input.currentStage)) {
    return 'Case is already closed';
  }
  if (input.clearanceCount === 0) {
    return 'Generate and clear all departments before closing';
  }
  if (input.clearedCount < input.clearanceCount) {
    return `Clear all departments first (${input.clearedCount}/${input.clearanceCount})`;
  }
  if (!isSettlementPaid(input.settlementStatus)) {
    return 'Process final settlement payment before closing';
  }
  return null;
}

export function validateCaseClosure(
  input: CloseCaseCheckInput
): { allowed: boolean; error?: string } {
  const blocker = getCloseCaseBlocker(input);
  if (blocker) return { allowed: false, error: blocker };
  return { allowed: true };
}

export interface StageTransitionInput {
  currentStage?: string | null;
  caseStatus?: string | null;
  nextStage: string;
  hasResignation?: boolean;
  resignationStatus?: string | null;
  exitInterviewCount?: number;
  clearanceCount?: number;
  clearedCount?: number;
  settlementStatus?: string | null;
  certificateCount?: number;
}

export function formatHistoryText(raw?: string | null): string {
  if (!raw) return '';
  let text = String(raw).replace(/\s+/g, ' ').trim();
  text = text.replace(/\b([A-Z]{2,}(?:_[A-Z0-9]+)+)\b/g, (match) => {
    return match
      .toLowerCase()
      .split('_')
      .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
      .join(' ');
  });
  text = text.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, '$3-$2-$1');
  return text;
}

export function validateStageTransition(
  input: StageTransitionInput
): { allowed: boolean; error?: string } {
  if (isTerminalCaseStatus(input.caseStatus, input.currentStage)) {
    return { allowed: false, error: 'This separation case is already closed and cannot be modified.' };
  }

  const currentIdx = getStageIndex(input.currentStage);
  const nextStage = String(input.nextStage || '').toUpperCase().trim();
  const nextIdx = (SEPARATION_STAGE_ORDER as readonly string[]).indexOf(nextStage);

  if (nextIdx < 0) {
    return { allowed: false, error: `Invalid target stage: ${formatHistoryText(nextStage)}` };
  }
  if (nextIdx === currentIdx) {
    return {
      allowed: false,
      error: `This case is already in stage "${formatHistoryText(nextStage)}".`,
    };
  }
  if (nextIdx < currentIdx) {
    return {
      allowed: false,
      error: `Cannot move backward from "${formatHistoryText(input.currentStage || '')}" to "${formatHistoryText(nextStage)}".`,
    };
  }
  if (nextIdx > currentIdx + 1) {
    const requiredNext = SEPARATION_STAGE_ORDER[currentIdx + 1];
    return {
      allowed: false,
      error: `Steps must be completed in sequence. Complete "${formatHistoryText(requiredNext)}" first.`,
    };
  }

  if (nextStage === 'NOTICE_PERIOD' && input.hasResignation && input.resignationStatus !== 'APPROVED') {
    return { allowed: false, error: 'Approve the resignation request before starting the notice period.' };
  }

  if (nextStage === 'FINAL_SETTLEMENT') {
    const total = input.clearanceCount ?? 0;
    const cleared = input.clearedCount ?? 0;
    if (total === 0) {
      return { allowed: false, error: 'Generate and clear all department checklists before final settlement.' };
    }
    if (cleared < total) {
      return {
        allowed: false,
        error: `Clear all department tasks before final settlement (${cleared}/${total} cleared).`,
      };
    }
  }

  if (nextStage === 'SETTLEMENT_PAID' && !isSettlementPaid(input.settlementStatus)) {
    return { allowed: false, error: 'Record final settlement payment before advancing to Settlement Paid.' };
  }

  if (nextStage === 'CLOSED') {
    return validateCaseClosure({
      currentStage: input.currentStage,
      caseStatus: input.caseStatus,
      clearanceCount: input.clearanceCount ?? 0,
      clearedCount: input.clearedCount ?? 0,
      settlementStatus: input.settlementStatus,
    });
  }

  return { allowed: true };
}

export function formatSafeTimestamp(dateVal?: string | Date | null): string {
  if (!dateVal) return 'Just recorded';
  const d = new Date(dateVal);
  if (isNaN(d.getTime()) || d.getFullYear() <= 1970) return 'Date unavailable';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${day}-${month}-${year}, ${hours}:${minutes}`;
}

export function sortHistoryTrailNewestFirst<T extends { createdAt?: string | Date | null; id?: string | number }>(
  items: T[]
): T[] {
  return [...(items || [])].sort((a, b) => {
    const da = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const db = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    const ta = !isNaN(da) && new Date(da).getFullYear() > 1970 ? da : 0;
    const tb = !isNaN(db) && new Date(db).getFullYear() > 1970 ? db : 0;
    if (tb !== ta) return tb - ta;
    return String(b.id || '').localeCompare(String(a.id || ''));
  });
}

// ============================================================================
// REQUEST ACTIVITY TRACKING, BACKUP PROGRESS & DUPLICATE-CLICK PROTECTION
// ============================================================================

export interface RequestActivitySnapshot {
  activeCount: number;
  activeLabel: string;
  startedAt: number | null;
  lastSavedAt: number | null;
  lastSavedLabel: string | null;
}

export interface BackupProgressStage {
  step: 1 | 2 | 3 | 4;
  percent: number;
  label: string;
  detail: string;
}

type ActivityListener = (snapshot: RequestActivitySnapshot) => void;

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const AUTH_SKIP_REGEX = /\/api\/auth\/(login|logout|me|refresh)(\b|$|\?)/i;
const READ_ONLY_POST_REGEX =
  /\/(search|preview|filter|export|calculate-days|validate|parse)(\b|$|\?)/i;
const DUPLICATE_COOLDOWN_MS = 900;
const MAX_CACHED_BODY_BYTES = 512 * 1024;

let actOpSeq = 0;
const activeOps = new Map<number, { id: number; label: string; startedAt: number }>();
const actListeners = new Set<ActivityListener>();
const inflightMutations = new Map<string, Promise<Response>>();
const recentPostCache = new Map<string, { expiresAt: number; response: Response }>();
let actLastSavedAt: number | null = null;
let actLastSavedLabel: string | null = null;
let actInstalled = false;
let actLastClickedControl: { el: HTMLElement; at: number } | null = null;

function getActivitySnapshot(): RequestActivitySnapshot {
  if (activeOps.size === 0) {
    return {
      activeCount: 0,
      activeLabel: '',
      startedAt: null,
      lastSavedAt: actLastSavedAt,
      lastSavedLabel: actLastSavedLabel,
    };
  }
  let earliest = Infinity;
  let latestLabel = 'Saving record...';
  for (const op of activeOps.values()) {
    if (op.startedAt < earliest) earliest = op.startedAt;
    latestLabel = op.label;
  }
  return {
    activeCount: activeOps.size,
    activeLabel: latestLabel,
    startedAt: earliest === Infinity ? null : earliest,
    lastSavedAt: actLastSavedAt,
    lastSavedLabel: actLastSavedLabel,
  };
}

function notifyActivityListeners(): void {
  const snap = getActivitySnapshot();
  for (const listener of actListeners) {
    try {
      listener(snap);
    } catch {
      // Ignore subscriber errors
    }
  }
}

export function subscribeRequestActivity(listener: ActivityListener): () => void {
  actListeners.add(listener);
  listener(getActivitySnapshot());
  return () => {
    actListeners.delete(listener);
  };
}

export function isMutatingMethod(method?: string | null): boolean {
  return MUTATING_METHODS.has(String(method || 'GET').toUpperCase());
}

export function normalizeApiUrl(rawUrl: string): string {
  try {
    const base = typeof window !== 'undefined' ? window.location.origin : 'http://localhost';
    const u = new URL(rawUrl, base);
    return `${u.pathname}${u.search}`;
  } catch {
    return rawUrl;
  }
}

export function isSameOriginApiUrl(rawUrl: string): boolean {
  if (!rawUrl) return false;
  if (rawUrl.startsWith('/api/')) return true;
  if (typeof window === 'undefined') return false;
  try {
    const u = new URL(rawUrl, window.location.origin);
    return u.origin === window.location.origin && u.pathname.startsWith('/api/');
  } catch {
    return false;
  }
}

export function shouldUsePostSuccessCooldown(url: string, method: string): boolean {
  const m = String(method || 'GET').toUpperCase();
  if (m !== 'POST') return false;
  const path = normalizeApiUrl(url);
  if (AUTH_SKIP_REGEX.test(path)) return false;
  if (READ_ONLY_POST_REGEX.test(path)) return false;
  return true;
}

export function getMutationActivityLabel(url: string, method: string): string {
  const m = String(method || 'POST').toUpperCase();
  const path = normalizeApiUrl(url).toLowerCase();

  if (path.includes('/admin/backups/create')) return 'Creating PostgreSQL backup...';
  if (path.includes('/admin/backups/') && path.includes('/verify')) return 'Verifying backup checksum...';
  if (path.includes('/admin/recovery/simulate')) return 'Verifying backup archive...';
  if (path.includes('/bulk-import/')) {
    if (path.includes('/validate')) return 'Validating import file...';
    if (path.includes('/execute') || path.includes('/commit') || path.includes('/process')) {
      return 'Importing records...';
    }
    return 'Uploading import file...';
  }
  if (path.includes('generate-clearance')) return 'Generating clearance checklist...';
  if (path.includes('/separation/cases') && path.includes('/close')) return 'Closing separation case...';
  if (path.includes('/separation/')) return 'Saving separation record...';
  if (path.includes('/payroll/') && (path.includes('run') || path.includes('process') || path.includes('generate'))) {
    return 'Processing payroll...';
  }
  if (path.includes('/payroll/')) return 'Saving payroll record...';
  if (path.includes('/attendance/')) return 'Saving attendance record...';
  if (path.includes('/leave/')) return m === 'DELETE' ? 'Removing leave record...' : 'Saving leave record...';
  if (path.includes('/training/')) return 'Saving training record...';
  if (path.includes('/employees/')) return m === 'DELETE' ? 'Removing employee record...' : 'Saving employee record...';
  if (path.includes('/loans/')) return 'Saving loan record...';
  if (path.includes('/assets/')) return 'Saving asset record...';
  if (path.includes('/documents/')) return 'Saving document...';
  if (path.includes('/admin/')) return m === 'DELETE' ? 'Removing record...' : 'Saving security settings...';
  if (path.includes('/approve')) return 'Recording approval...';
  if (path.includes('/reject')) return 'Recording rejection...';

  if (m === 'DELETE') return 'Deleting record...';
  if (m === 'PUT' || m === 'PATCH') return 'Updating record...';
  return 'Saving record...';
}

export function getBackupProgressStage(elapsedSeconds: number): BackupProgressStage {
  const sec = Math.max(0, elapsedSeconds);
  if (sec < 3) {
    return {
      step: 1,
      percent: Math.min(18, 6 + sec * 4),
      label: 'Preparing PostgreSQL backup...',
      detail: 'Inspecting tables and initializing compressed archive stream.',
    };
  }
  if (sec < 12) {
    return {
      step: 2,
      percent: Math.min(54, 18 + (sec - 3) * 4),
      label: 'Exporting schema and table records...',
      detail: 'Running pg_dump in custom compressed format (.dump).',
    };
  }
  if (sec < 26) {
    return {
      step: 3,
      percent: Math.min(82, 54 + (sec - 12) * 2),
      label: 'Compressing archive and counting records...',
      detail: 'Writing compressed backup file safely to the server backups folder.',
    };
  }
  const tail = Math.min(14, Math.floor((sec - 26) * 0.45));
  return {
    step: 4,
    percent: Math.min(96, 82 + tail),
    label: 'Generating SHA-256 checksum & verifying...',
    detail: 'Finalizing integrity hash and saving backup metadata.',
  };
}

export function formatElapsedTime(elapsedSeconds: number): string {
  const total = Math.max(0, Math.floor(elapsedSeconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return mins > 0 ? `${mins}m ${String(secs).padStart(2, '0')}s` : `${secs}s`;
}

export function buildMutationKey(
  url: string,
  method: string,
  body?: BodyInit | null
): string | null {
  const m = String(method || 'GET').toUpperCase();
  if (!isMutatingMethod(m)) return null;

  const normalizedUrl = normalizeApiUrl(url);
  if (AUTH_SKIP_REGEX.test(normalizedUrl)) return null;

  if (body === undefined || body === null) {
    return `${m}::${normalizedUrl}::`;
  }
  if (typeof body === 'string') {
    return `${m}::${normalizedUrl}::${body}`;
  }
  return null;
}

function getSavedToastLabel(activeLabel: string, method: string): string {
  const lower = activeLabel.toLowerCase();
  if (lower.includes('backup')) return 'Backup completed';
  if (lower.includes('verif')) return 'Verification completed';
  if (lower.includes('validat')) return 'Validation completed';
  if (lower.includes('import')) return 'Import completed';
  if (method === 'DELETE') return 'Record removed';
  if (method === 'PUT' || method === 'PATCH') return 'Changes saved';
  return 'Saved successfully';
}

function markControlBusy(el: HTMLElement | null): () => void {
  if (!el || !el.isConnected) return () => {};
  const count = Number(el.getAttribute('data-hrms-busy-count') || '0') + 1;
  el.setAttribute('data-hrms-busy-count', String(count));
  el.setAttribute('data-hrms-busy', 'true');
  el.setAttribute('aria-busy', 'true');

  return () => {
    const next = Math.max(0, Number(el.getAttribute('data-hrms-busy-count') || '1') - 1);
    if (next === 0) {
      el.removeAttribute('data-hrms-busy-count');
      el.removeAttribute('data-hrms-busy');
      el.removeAttribute('aria-busy');
    } else {
      el.setAttribute('data-hrms-busy-count', String(next));
    }
  };
}

function pruneRecentPostCache(): void {
  const now = Date.now();
  for (const [k, entry] of recentPostCache.entries()) {
    if (entry.expiresAt <= now) recentPostCache.delete(k);
  }
}

export async function runWithMutationGuard(
  url: string,
  method: string,
  body: BodyInit | null | undefined,
  execute: () => Promise<Response>,
  options?: { skipDedup?: boolean; controlEl?: HTMLElement | null }
): Promise<Response> {
  const m = String(method || 'GET').toUpperCase();
  if (!isMutatingMethod(m)) {
    return execute();
  }

  const key = options?.skipDedup ? null : buildMutationKey(url, m, body);
  pruneRecentPostCache();

  if (key) {
    const existingInflight = inflightMutations.get(key);
    if (existingInflight) {
      const res = await existingInflight;
      return res.clone();
    }
    if (shouldUsePostSuccessCooldown(url, m)) {
      const cached = recentPostCache.get(key);
      if (cached && cached.expiresAt > Date.now()) {
        return cached.response.clone();
      }
    }
  }

  const opId = ++actOpSeq;
  const label = getMutationActivityLabel(url, m);
  activeOps.set(opId, { id: opId, label, startedAt: Date.now() });
  notifyActivityListeners();

  const releaseControl = markControlBusy(options?.controlEl || null);

  const task = (async () => {
    try {
      const response = await execute();
      if (response.ok) {
        if (key && shouldUsePostSuccessCooldown(url, m)) {
          const lenHeader = Number(response.headers.get('content-length') || '0');
          if (!lenHeader || lenHeader <= MAX_CACHED_BODY_BYTES) {
            try {
              const cloned = response.clone();
              recentPostCache.set(key, {
                expiresAt: Date.now() + DUPLICATE_COOLDOWN_MS,
                response: cloned,
              });
            } catch {
              // Ignore unclonable streams
            }
          }
        }
        actLastSavedAt = Date.now();
        actLastSavedLabel = getSavedToastLabel(label, m);
      }
      return response;
    } finally {
      activeOps.delete(opId);
      releaseControl();
      if (key) inflightMutations.delete(key);
      notifyActivityListeners();
    }
  })();

  if (key) {
    inflightMutations.set(key, task);
  }

  const finalRes = await task;
  return key ? finalRes.clone() : finalRes;
}

function findActionControl(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof HTMLElement)) return null;
  const el = target.closest('button, [role="button"], input[type="submit"]');
  if (!(el instanceof HTMLElement)) return null;
  if (el.closest('nav') || el.getAttribute('role') === 'tab') return null;
  return el;
}

let actFetchPatched = false;
let actNativeFetch: ((input: RequestInfo | URL, init?: RequestInit) => Promise<Response>) | null = null;

function executeWithActivityGuard(
  baseFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>,
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  const rawUrl =
    typeof input === 'string'
      ? input
      : input instanceof URL
      ? input.toString()
      : input.url;

  const method = (
    init?.method ||
    (input instanceof Request ? input.method : 'GET')
  ).toUpperCase();

  if (!isMutatingMethod(method) || !isSameOriginApiUrl(rawUrl)) {
    return baseFetch(input, init);
  }

  const headers = new Headers(
    init?.headers || (input instanceof Request ? input.headers : undefined)
  );
  const skipDedup = headers.get('x-skip-dedup') === '1';

  let controlEl: HTMLElement | null = null;
  if (actLastClickedControl && Date.now() - actLastClickedControl.at < 450) {
    controlEl = actLastClickedControl.el;
  }

  return runWithMutationGuard(
    rawUrl,
    method,
    init?.body ?? null,
    () => baseFetch(input, init),
    { skipDedup, controlEl }
  );
}

/**
 * Safe fetch wrapper for authFetch: tracks progress & blocks duplicates even in
 * sandboxed browsers where window.fetch is getter-only and cannot be monkey-patched.
 */
export function trackedFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const baseFetch = (actNativeFetch || fetch.bind(globalThis)) as (
    input: RequestInfo | URL,
    init?: RequestInit
  ) => Promise<Response>;
  if (actFetchPatched) {
    return window.fetch(input, init);
  }
  return executeWithActivityGuard(baseFetch, input, init);
}

export function installGlobalActivityTracking(): void {
  if (actInstalled || typeof window === 'undefined') return;
  actInstalled = true;

  window.addEventListener(
    'click',
    (ev) => {
      const el = findActionControl(ev.target);
      if (!el) return;
      if (el.getAttribute('data-hrms-busy') === 'true') {
        ev.preventDefault();
        ev.stopPropagation();
        return;
      }
      actLastClickedControl = { el, at: Date.now() };
    },
    true
  );

  window.addEventListener(
    'submit',
    (ev) => {
      const form = ev.target instanceof HTMLFormElement ? ev.target : null;
      if (!form) return;
      const busyBtn = form.querySelector('[data-hrms-busy="true"]');
      if (busyBtn) {
        ev.preventDefault();
        ev.stopPropagation();
      }
    },
    true
  );

  try {
    const desc = Object.getOwnPropertyDescriptor(window, 'fetch');
    if (desc && desc.configurable === false) {
      return;
    }
    if (desc && !desc.set && desc.writable === false) {
      return;
    }
    if (desc && typeof desc.get === 'function' && typeof desc.set !== 'function') {
      // Getter-only property on Window (e.g. strict iframe proxy) — use trackedFetch via authFetch instead
      return;
    }

    const originalFetch = window.fetch.bind(window);
    actNativeFetch = originalFetch;
    const wrappedFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> =>
      executeWithActivityGuard(originalFetch, input, init);

    Object.defineProperty(window, 'fetch', {
      value: wrappedFetch,
      configurable: true,
      writable: true,
    });
    actFetchPatched = true;
  } catch {
    // Graceful fallback: authFetch still uses trackedFetch() directly
    actFetchPatched = false;
  }
}
