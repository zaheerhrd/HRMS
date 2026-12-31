/**
 * Report Center catalog.
 *
 * Every report listed here opens in its own browser windows:
 *   1. Filter window  (?rw=filter&report=<id>)  - choose date / company / department / employee / report options, then "Fetch Report"
 *   2. Report window  (?rw=view&report=<id>&...) - the report itself, with print / PDF / Excel
 * The main HRMS window stays untouched behind them.
 *
 * Includes both static Crystal Form Editions (`REPORTS`) and dynamically loaded saved custom reports
 * (such as "Employee Detail Report") converted via `savedReportToReportDef`.
 */

import type { SavedReportConfig } from '../../types/analytics';

export type ReportCategoryKey =
  | 'recruitment'
  | 'payroll'
  | 'attendance'
  | 'leaves'
  | 'settlements'
  | 'loans'
  | 'workforce'
  | 'hr-letters'
  | 'security';

export type ReportParamKind =
  | 'date'
  | 'month'
  | 'employee'
  | 'period'
  | 'fiscalYear'
  | 'yesno'
  | 'company'
  | 'department'
  | 'location'
  | 'shift'
  | 'grade'
  | 'role'
  | 'user'
  | 'select'
  | 'datePreset'
  | 'search'
  | 'companiesMulti'
  | 'departmentsMulti';

export interface ReportParamOption {
  value: string;
  label: string;
}

export interface ReportParam {
  key: string;
  label: string;
  kind: ReportParamKind;
  required?: boolean;
  help?: string;
  /** For yes/no options: the answer pre-selected in the filter window. */
  defaultYes?: boolean;
  /** Default value for select/datePreset fields. */
  defaultValue?: string;
  /** Which entity attribute to emit into URL query params ('id' | 'name' | 'code'). */
  valueMode?: 'id' | 'name' | 'code';
  /** Static options for 'select' or 'datePreset'. */
  options?: ReportParamOption[];
  placeholder?: string;
  /** Span full grid width in 2-column filter layout. */
  wide?: boolean;
}

export interface ReportDef {
  id: string;
  category: ReportCategoryKey;
  title: string;
  description: string;
  formCode?: string;
  badgeLabel?: string;
  /** Existing RBAC view key that controls who may open this report. */
  viewKey: string;
  params: ReportParam[];
  /** Present when backing a saved custom report from reporting_saved_reports. */
  customReportId?: string;
  customDataset?: string;
}

export interface ReportCategoryDef {
  key: ReportCategoryKey;
  label: string;
  description: string;
}

export const REPORT_CATEGORIES: ReportCategoryDef[] = [
  { key: 'recruitment', label: 'Recruitment', description: 'Vacancies, applicants, interviews and hiring' },
  { key: 'payroll', label: 'Payroll', description: 'Salary slips, tax and payroll registers' },
  { key: 'attendance', label: 'Attendance', description: 'Daily attendance and monthly muster roll' },
  { key: 'leaves', label: 'Leave Management', description: 'Employee leave history, monthly, department, type summaries and balances' },
  { key: 'settlements', label: 'Settlements', description: 'Separation and final settlement statements' },
  { key: 'loans', label: 'Loans & Advances', description: 'Loan and advance recovery ledgers' },
  { key: 'workforce', label: 'Employee Records', description: 'Employee detail registers, dossiers and service records' },
  { key: 'hr-letters', label: 'HR Letters', description: 'Official salary, experience, service, employment, appointment, confirmation, promotion, increment and transfer letters' },
  { key: 'security', label: 'Security & Audit', description: 'User access and permission audits' },
];

export const REPORTS: ReportDef[] = [
  // ---- Attendance ----
  {
    id: 'daily-attendance',
    category: 'attendance',
    title: 'Daily Attendance Report',
    description: 'Attendance register for one day, with company, department, shift, status, punches and overtime.',
    formCode: 'HR-ATT-01',
    viewKey: 'reports-crystal-daily',
    params: [
      { key: 'date', label: 'Attendance Date', kind: 'date', required: true },
      {
        key: 'status',
        label: 'Attendance Status',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Statuses' },
          { value: 'PRESENT', label: 'Present Only' },
          { value: 'LATE', label: 'Late Arrivals' },
          { value: 'ABSENT', label: 'Absent Only' },
          { value: 'LEAVE', label: 'Approved Leaves' },
          { value: 'OVERTIME', label: 'Overtime Logged' },
        ],
      },
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'name' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'name' },
      { key: 'shift', label: 'Work Shift', kind: 'shift', valueMode: 'name' },
      {
        key: 'employee',
        label: 'Employee / Search (optional)',
        kind: 'employee',
        wide: true,
        help: 'Leave empty for all employees matching filters above',
      },
      { key: 'showSummary', label: 'Show KPI summary cards?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include institutional sign-off block?', kind: 'yesno', defaultYes: true },
      { key: 'compactRows', label: 'Use compact row density?', kind: 'yesno', defaultYes: false },
    ],
  },
  {
    id: 'monthly-muster-roll',
    category: 'attendance',
    title: 'Monthly Muster Roll',
    description: 'Statutory Form B monthly attendance muster roll with payable days.',
    formCode: 'HR-ATT-02',
    viewKey: 'reports-crystal-monthly',
    params: [
      { key: 'month', label: 'Month', kind: 'month', required: true },
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'name' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'name' },
      { key: 'shift', label: 'Work Shift', kind: 'shift', valueMode: 'name' },
      {
        key: 'employee',
        label: 'Employee / Search (optional)',
        kind: 'employee',
        wide: true,
        help: 'Leave empty for all employees matching filters above',
      },
      { key: 'showSummary', label: 'Show KPI summary cards?', kind: 'yesno', defaultYes: true },
      { key: 'showLegend', label: 'Show attendance status legend?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include institutional sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'employee-attendance-statement',
    category: 'attendance',
    title: 'Employee-wise Attendance Statement',
    description: 'Day-by-day attendance statement for a single employee with check-in/out times, worked hours, late/early minutes, and OT summary.',
    formCode: 'HR-EAS-01',
    viewKey: 'reports-crystal-employee-attendance-statement',
    params: [
      { key: 'fromDate', label: 'From Date', kind: 'date', defaultValue: 'MONTH_START', required: true },
      { key: 'toDate', label: 'To Date', kind: 'date', required: true },
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      {
        key: 'employee',
        label: 'Employee',
        kind: 'employee',
        wide: true,
        help: 'Select an employee or leave empty to open the first active employee.',
      },
      { key: 'showKpi', label: 'Show KPI summary cards?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include institutional sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'late-coming',
    category: 'attendance',
    title: 'Late Coming Report',
    description: 'Detailed and employee-summary register of late arrivals with scheduled vs actual check-in times and total late minutes.',
    formCode: 'HR-LAT-01',
    viewKey: 'reports-crystal-late-coming',
    params: [
      { key: 'fromDate', label: 'From Date', kind: 'date', defaultValue: 'MONTH_START', required: true },
      { key: 'toDate', label: 'To Date', kind: 'date', required: true },
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'shift', label: 'Work Shift', kind: 'shift', valueMode: 'id' },
      {
        key: 'minMinutes',
        label: 'Minimum Late Minutes',
        kind: 'select',
        defaultValue: '0',
        options: [
          { value: '0', label: 'All Late Arrivals' },
          { value: '10', label: '10+ Minutes' },
          { value: '15', label: '15+ Minutes' },
          { value: '30', label: '30+ Minutes' },
          { value: '60', label: '60+ Minutes' },
        ],
      },
      {
        key: 'search',
        label: 'Search (optional)',
        kind: 'search',
        wide: true,
        placeholder: 'Emp ID, Name, Department, Shift...',
      },
      { key: 'showKpi', label: 'Show KPI summary cards?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include institutional sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'early-leaving',
    category: 'attendance',
    title: 'Early Leaving Report',
    description: 'Detailed and employee-summary register of early departures before scheduled shift end with total early-out minutes.',
    formCode: 'HR-ERL-01',
    viewKey: 'reports-crystal-early-leaving',
    params: [
      { key: 'fromDate', label: 'From Date', kind: 'date', defaultValue: 'MONTH_START', required: true },
      { key: 'toDate', label: 'To Date', kind: 'date', required: true },
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'shift', label: 'Work Shift', kind: 'shift', valueMode: 'id' },
      {
        key: 'minMinutes',
        label: 'Minimum Early Minutes',
        kind: 'select',
        defaultValue: '0',
        options: [
          { value: '0', label: 'All Early Departures' },
          { value: '10', label: '10+ Minutes' },
          { value: '15', label: '15+ Minutes' },
          { value: '30', label: '30+ Minutes' },
          { value: '60', label: '60+ Minutes' },
        ],
      },
      {
        key: 'search',
        label: 'Search (optional)',
        kind: 'search',
        wide: true,
        placeholder: 'Emp ID, Name, Department, Shift...',
      },
      { key: 'showKpi', label: 'Show KPI summary cards?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include institutional sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'missing-punch',
    category: 'attendance',
    title: 'Missing Punch Report',
    description: 'Exception register of incomplete biometric logs identifying missing check-in, missing check-out, or both punches missing.',
    formCode: 'HR-MSP-01',
    viewKey: 'reports-crystal-missing-punch',
    params: [
      { key: 'fromDate', label: 'From Date', kind: 'date', defaultValue: 'MONTH_START', required: true },
      { key: 'toDate', label: 'To Date', kind: 'date', required: true },
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'shift', label: 'Work Shift', kind: 'shift', valueMode: 'id' },
      {
        key: 'missingType',
        label: 'Punch Exception Type',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Missing Punches' },
          { value: 'MISSING_IN', label: 'Missing Check-In' },
          { value: 'MISSING_OUT', label: 'Missing Check-Out' },
          { value: 'BOTH_MISSING', label: 'Both Punches Missing' },
        ],
      },
      {
        key: 'search',
        label: 'Search (optional)',
        kind: 'search',
        wide: true,
        placeholder: 'Emp ID, Name, Department, Shift...',
      },
      { key: 'showKpi', label: 'Show KPI summary cards?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include institutional sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'attendance-machine-sync',
    category: 'attendance',
    title: 'Attendance Machine Synchronization Report',
    description: 'Biometric device synchronization execution audit log with fetched, inserted, duplicate, and unmatched punch counts.',
    formCode: 'HR-MSY-01',
    viewKey: 'reports-crystal-attendance-machine-sync',
    params: [
      { key: 'fromDate', label: 'From Date', kind: 'date', defaultValue: 'MONTH_START', required: true },
      { key: 'toDate', label: 'To Date', kind: 'date', required: true },
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      {
        key: 'status',
        label: 'Sync Status',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Statuses' },
          { value: 'SUCCESS', label: 'Success' },
          { value: 'PARTIAL', label: 'Partial' },
          { value: 'FAILED', label: 'Failed' },
        ],
      },
      { key: 'search', label: 'Search (optional)', kind: 'search', wide: true, placeholder: 'Device name, code, IP, error...' },
      { key: 'showKpi', label: 'Show KPI summary cards?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include institutional sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'shift-change-history',
    category: 'attendance',
    title: 'Shift Change History',
    description: 'Chronological audit of employee shift transitions and roster reassignments across departments.',
    formCode: 'HR-SCH-01',
    viewKey: 'reports-crystal-shift-change-history',
    params: [
      { key: 'fromDate', label: 'From Date', kind: 'date', defaultValue: 'MONTH_START', required: true },
      { key: 'toDate', label: 'To Date', kind: 'date', required: true },
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'search', label: 'Search (optional)', kind: 'search', wide: true, placeholder: 'Emp ID, Name, Shift, Department...' },
      { key: 'showKpi', label: 'Show KPI summary cards?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include institutional sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'shift-assignment-register',
    category: 'attendance',
    title: 'Shift Assignment Register',
    description: 'Master employee work-shift, timing, grace period, weekly-off, and biometric enrollment register.',
    formCode: 'HR-SAR-01',
    viewKey: 'reports-crystal-shift-assignment-register',
    params: [
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'shift', label: 'Work Shift', kind: 'shift', valueMode: 'id' },
      {
        key: 'employmentStatus',
        label: 'Employee Scope',
        kind: 'select',
        defaultValue: 'ACTIVE_ONLY',
        options: [
          { value: 'ACTIVE_ONLY', label: 'Active Employees' },
          { value: 'ALL', label: 'All Employees' },
        ],
      },
      { key: 'search', label: 'Search (optional)', kind: 'search', wide: true, placeholder: 'Emp ID, Name, Shift, Biometric ID...' },
      { key: 'showKpi', label: 'Show KPI summary cards?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include institutional sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },

  // ---- Leave Management ----
  {
    id: 'employee-leave-history',
    category: 'leaves',
    title: 'Employee-wise Leave History',
    description: 'Chronological employee leave application register with approval status, paid/unpaid split, and downloadable multi-page PDF & Excel.',
    formCode: 'HR-LVH-01',
    viewKey: 'reports-crystal-employee-leave-history',
    params: [
      { key: 'fromDate', label: 'From Date', kind: 'date', defaultValue: 'FISCAL_START', required: true },
      { key: 'toDate', label: 'To Date', kind: 'date', required: true },
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      {
        key: 'status',
        label: 'Approval Status',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Statuses' },
          { value: 'APPROVED', label: 'Approved Only' },
          { value: 'PENDING_APPROVAL', label: 'Pending Approval' },
          { value: 'REJECTED', label: 'Rejected' },
          { value: 'CANCELLED', label: 'Cancelled' },
        ],
      },
      {
        key: 'employee',
        label: 'Employee (optional)',
        kind: 'employee',
        wide: true,
        help: 'Select a specific employee or leave blank for all employees',
      },
      { key: 'showKpi', label: 'Show KPI summary cards?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include institutional sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'monthly-leave-summary',
    category: 'leaves',
    title: 'Monthly Leave Summary',
    description: 'Month-by-month summary of approved, pending, rejected, paid, and unpaid leave days broken down by leave type.',
    formCode: 'HR-MLV-01',
    viewKey: 'reports-crystal-monthly-leave-summary',
    params: [
      { key: 'fromDate', label: 'From Date', kind: 'date', defaultValue: 'FISCAL_START', required: true },
      { key: 'toDate', label: 'To Date', kind: 'date', required: true },
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'showKpi', label: 'Show KPI summary cards?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include institutional sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'department-leave-summary',
    category: 'leaves',
    title: 'Department-wise Leave Summary',
    description: 'Department comparison of leave utilization, headcount, average days per employee, and share of total leave days.',
    formCode: 'HR-DLV-01',
    viewKey: 'reports-crystal-department-leave-summary',
    params: [
      { key: 'fromDate', label: 'From Date', kind: 'date', defaultValue: 'FISCAL_START', required: true },
      { key: 'toDate', label: 'To Date', kind: 'date', required: true },
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'showKpi', label: 'Show KPI summary cards?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include institutional sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'leave-type-summary',
    category: 'leaves',
    title: 'Leave Type-wise Summary',
    description: 'Leave category breakdown comparing annual quota, unique employees, approved/pending days, and utilization share.',
    formCode: 'HR-TLV-01',
    viewKey: 'reports-crystal-leave-type-summary',
    params: [
      { key: 'fromDate', label: 'From Date', kind: 'date', defaultValue: 'FISCAL_START', required: true },
      { key: 'toDate', label: 'To Date', kind: 'date', required: true },
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      {
        key: 'paidOrUnpaid',
        label: 'Leave Pay Mode',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'Paid & Unpaid' },
          { value: 'PAID', label: 'Paid Only' },
          { value: 'UNPAID', label: 'Unpaid (LWP) Only' },
        ],
      },
      { key: 'showKpi', label: 'Show KPI summary cards?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include institutional sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'leave-balance',
    category: 'leaves',
    title: 'Leave Balance Report',
    description: 'Reconciled employee leave entitlement ledger showing opening, carried forward, accrued, consumed, pending, encashed, and closing balances.',
    formCode: 'HR-LBR-01',
    viewKey: 'reports-crystal-leave-balance',
    params: [
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      {
        key: 'employmentStatus',
        label: 'Employee Scope',
        kind: 'select',
        defaultValue: 'ACTIVE_ONLY',
        options: [
          { value: 'ACTIVE_ONLY', label: 'Active Employees' },
          { value: 'ALL', label: 'All Employees' },
        ],
      },
      {
        key: 'search',
        label: 'Search (optional)',
        kind: 'search',
        wide: true,
        placeholder: 'Emp ID, Name, Department, Leave Type...',
      },
      { key: 'onlyWithActivity', label: 'Hide zero-balance rows?', kind: 'yesno', defaultYes: false },
      { key: 'showKpi', label: 'Show KPI summary cards?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include institutional sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'half-day-leave',
    category: 'leaves',
    title: 'Half-Day Leave Report',
    description: 'Audit register of first-half and second-half leave applications with paid/unpaid split and approval status.',
    formCode: 'HR-HDL-01',
    viewKey: 'reports-crystal-half-day-leave',
    params: [
      { key: 'fromDate', label: 'From Date', kind: 'date', defaultValue: 'FISCAL_START', required: true },
      { key: 'toDate', label: 'To Date', kind: 'date', required: true },
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      {
        key: 'halfDayType',
        label: 'Half Session',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'Both Halves' },
          { value: 'FIRST_HALF', label: 'First Half' },
          { value: 'SECOND_HALF', label: 'Second Half' },
        ],
      },
      {
        key: 'status',
        label: 'Status',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Statuses' },
          { value: 'APPROVED', label: 'Approved' },
          { value: 'PENDING_APPROVAL', label: 'Pending' },
          { value: 'REJECTED', label: 'Rejected' },
        ],
      },
      { key: 'search', label: 'Search (optional)', kind: 'search', wide: true, placeholder: 'App #, Emp ID, Name, Leave Type...' },
      { key: 'showKpi', label: 'Show KPI summary cards?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include institutional sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'consecutive-leave',
    category: 'leaves',
    title: 'Consecutive Leave Report',
    description: 'Detection register of continuous and weekend-bridged extended leave streaks flagged by duration risk.',
    formCode: 'HR-CLR-01',
    viewKey: 'reports-crystal-consecutive-leave',
    params: [
      { key: 'fromDate', label: 'From Date', kind: 'date', defaultValue: 'FISCAL_START', required: true },
      { key: 'toDate', label: 'To Date', kind: 'date', required: true },
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      {
        key: 'minDays',
        label: 'Minimum Streak Days',
        kind: 'select',
        defaultValue: '3',
        options: [
          { value: '2', label: '2+ Days' },
          { value: '3', label: '3+ Days' },
          { value: '5', label: '5+ Days' },
          { value: '7', label: '7+ Days' },
          { value: '10', label: '10+ Days' },
        ],
      },
      { key: 'bridgeWeekends', label: 'Bridge Sunday gaps?', kind: 'yesno', defaultYes: true },
      {
        key: 'status',
        label: 'Status Scope',
        kind: 'select',
        defaultValue: 'APPROVED',
        options: [
          { value: 'APPROVED', label: 'Approved Only' },
          { value: 'ALL', label: 'Include Pending' },
        ],
      },
      { key: 'search', label: 'Search (optional)', kind: 'search', wide: true, placeholder: 'Emp ID, Name, Application Ref...' },
      { key: 'showKpi', label: 'Show KPI summary cards?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include institutional sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'leave-calendar',
    category: 'leaves',
    title: 'Leave Calendar',
    description: 'Monthly employee-wise leave, holiday, and weekly-off calendar matrix exportable to Excel and A3 landscape PDF.',
    formCode: 'HR-LCR-01',
    viewKey: 'reports-crystal-leave-calendar',
    params: [
      { key: 'month', label: 'Calendar Month', kind: 'month', required: true },
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'onlyOnLeave', label: 'Only employees with leave?', kind: 'yesno', defaultYes: false },
      { key: 'search', label: 'Search (optional)', kind: 'search', wide: true, placeholder: 'Emp ID, Name, Department...' },
      { key: 'showKpi', label: 'Show KPI summary cards?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include institutional sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },

  // ---- Payroll ----
  {
    id: 'salary-slips',
    category: 'payroll',
    title: 'Monthly Salary Slips',
    description: 'Salary slips with earnings, deductions, payment method, and bank disbursement details.',
    formCode: 'HR-PAY-01',
    viewKey: 'reports-crystal-salary-slips',
    params: [
      { key: 'period', label: 'Payroll Period', kind: 'period', required: true },
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      {
        key: 'paymentMethod',
        label: 'Payment Method',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Payment Methods' },
          { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
          { value: 'CASH', label: 'Cash in Hand' },
          { value: 'CROSS_CHEQUE', label: 'Cross Cheque' },
        ],
      },
      {
        key: 'viewMode',
        label: 'Slip Display Mode',
        kind: 'select',
        defaultValue: 'single',
        options: [
          { value: 'single', label: 'Single Voucher Carousel' },
          { value: 'batch', label: 'Batch All Payslips (Print Ready)' },
        ],
      },
      {
        key: 'employee',
        label: 'Employee (optional)',
        kind: 'employee',
        wide: true,
        help: 'Leave empty to include all employees for the period',
      },
      { key: 'showBank', label: 'Include bank account details?', kind: 'yesno', defaultYes: true },
      { key: 'showEmployer', label: 'Show employer EOBI/PESSI contributions?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include authorized signatures?', kind: 'yesno', defaultYes: true },
      { key: 'showWatermark', label: 'Show confidential watermark?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'yearly-tax',
    category: 'payroll',
    title: 'Employee Yearly Tax Report',
    description: 'Income tax deducted per employee, month by month, for the fiscal year (July - June).',
    formCode: 'HR-TAX-01',
    viewKey: 'reports-crystal-yearly-tax',
    params: [
      { key: 'fiscalYear', label: 'Fiscal Year', kind: 'fiscalYear', required: true },
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'station', label: 'Station / Plant', kind: 'location', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'group', label: 'Employee Group / Grade', kind: 'grade', valueMode: 'id' },
      {
        key: 'employee',
        label: 'Employee (optional)',
        kind: 'employee',
        wide: true,
        help: 'Leave empty for all employees',
      },
      { key: 'includeDraft', label: 'Include unposted draft payroll?', kind: 'yesno', defaultYes: false },
      { key: 'onlyTaxable', label: 'Hide zero-tax staff?', kind: 'yesno', defaultYes: false },
      { key: 'showKpi', label: 'Show KPI summary band?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include authorized signatures?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'employee-annual-salary',
    category: 'payroll',
    title: 'Employee Annual Salary',
    description: 'Fiscal year month-by-month employee salary schedule with selectable Gross Salary or Net Salary basis and totals.',
    formCode: 'HR-ANS-01',
    viewKey: 'reports-crystal-employee-annual-salary',
    params: [
      { key: 'fiscalYear', label: 'Fiscal Year', kind: 'fiscalYear', required: true },
      {
        key: 'salaryBasis',
        label: 'Salary Basis',
        kind: 'select',
        defaultValue: 'NET',
        options: [
          { value: 'GROSS', label: 'Gross Salary' },
          { value: 'NET', label: 'Net Salary' },
        ],
      },
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      {
        key: 'employee',
        label: 'Employee / Search (optional)',
        kind: 'employee',
        wide: true,
        help: 'Leave empty to include all employees for the selected fiscal year',
      },
      {
        key: 'monthsDisplay',
        label: 'Months Display',
        kind: 'select',
        defaultValue: 'DATA_ONLY',
        options: [
          { value: 'DATA_ONLY', label: 'Only Months with Data' },
          { value: 'ALL', label: 'All 12 Fiscal Year Months' },
        ],
      },
      { key: 'includeDraft', label: 'Include unposted draft payroll?', kind: 'yesno', defaultYes: false },
    ],
  },
  {
    id: 'monthly-eobi',
    category: 'payroll',
    title: 'Monthly EOBI Report',
    description: 'Portal-ready monthly EOBI contribution return with exact 14 upload columns fetched from monthly payroll.',
    formCode: 'HR-EOB-01',
    viewKey: 'reports-crystal-monthly-eobi',
    params: [
      { key: 'period', label: 'Payroll Period / Month', kind: 'period', required: true },
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      {
        key: 'employee',
        label: 'Employee / Search (optional)',
        kind: 'employee',
        wide: true,
        help: 'Leave empty to include all employees for the selected month',
      },
      { key: 'onlyWithEobi', label: 'Only EOBI contributors?', kind: 'yesno', defaultYes: true },
      { key: 'includeDraft', label: 'Include unposted draft payroll?', kind: 'yesno', defaultYes: false },
    ],
  },
  {
    id: 'monthly-pessi',
    category: 'payroll',
    title: 'Monthly PESSI Report',
    description: 'Portal-ready monthly PESSI contribution upload sheet with exact 14 upload columns fetched from monthly payroll.',
    formCode: 'HR-PES-01',
    viewKey: 'reports-crystal-monthly-pessi',
    params: [
      { key: 'period', label: 'Payroll Period / Month', kind: 'period', required: true },
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      {
        key: 'employee',
        label: 'Employee / Search (optional)',
        kind: 'employee',
        wide: true,
        help: 'Leave empty to include all employees for the selected month',
      },
      { key: 'onlyWithPessi', label: 'Only PESSI contributors?', kind: 'yesno', defaultYes: true },
      { key: 'includeDraft', label: 'Include unposted draft payroll?', kind: 'yesno', defaultYes: false },
    ],
  },
  {
    id: 'eobi-pessi-history',
    category: 'payroll',
    title: 'EOBI & PESSI Contribution History',
    description: 'Employee-wise EOBI & PESSI contribution history ledger and summary across a selectable From–To date range.',
    formCode: 'HR-EPH-01',
    viewKey: 'reports-crystal-eobi-pessi-history',
    params: [
      { key: 'fromDate', label: 'From Date', kind: 'date', defaultValue: 'FISCAL_START', required: true },
      { key: 'toDate', label: 'To Date', kind: 'date', required: true },
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      {
        key: 'contributionType',
        label: 'Contribution Type',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'EOBI & PESSI (Both)' },
          { value: 'EOBI', label: 'EOBI Only' },
          { value: 'PESSI', label: 'PESSI Only' },
        ],
      },
      {
        key: 'employee',
        label: 'Employee / Search (optional)',
        kind: 'employee',
        wide: true,
        help: 'Leave empty to include all employees in the selected date range',
      },
      { key: 'onlyWithContributions', label: 'Only employees with contributions?', kind: 'yesno', defaultYes: true },
      { key: 'includeDraft', label: 'Include unposted draft payroll?', kind: 'yesno', defaultYes: false },
    ],
  },
  {
    id: 'monthly-salary-summary',
    category: 'payroll',
    title: 'Monthly Salary Summary',
    description: 'Department-wise monthly payroll summary with earnings, deductions, net payable, disbursement split, and employer cost.',
    formCode: 'HR-MSS-01',
    viewKey: 'reports-crystal-monthly-salary-summary',
    params: [
      { key: 'period', label: 'Payroll Period / Month', kind: 'period', required: true },
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      {
        key: 'paymentMethod',
        label: 'Payment Mode',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Modes' },
          { value: 'ONLINE_TRANSFER', label: 'Bank Transfer' },
          { value: 'CASH', label: 'Cash' },
          { value: 'SPLIT', label: 'Split (Bank + Cash)' },
          { value: 'CROSS_CHEQUE', label: 'Cross Cheque' },
        ],
      },
      { key: 'search', label: 'Search (optional)', kind: 'search', wide: true, placeholder: 'Employee code, name, dept, designation...' },
      { key: 'includeDraft', label: 'Include unposted draft payroll?', kind: 'yesno', defaultYes: false },
      { key: 'showEmployerCost', label: 'Show employer EOBI/PESSI cost?', kind: 'yesno', defaultYes: true },
      { key: 'showKpi', label: 'Show KPI summary strip?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Show authorization sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'monthly-salary-report',
    category: 'payroll',
    title: 'Monthly Salary Report',
    description: 'Complete employee-wise monthly salary register with attendance days, earnings, deductions, net pay, and department totals.',
    formCode: 'HR-MSR-01',
    viewKey: 'reports-crystal-monthly-salary-report',
    params: [
      { key: 'period', label: 'Payroll Period / Month', kind: 'period', required: true },
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      {
        key: 'paymentMethod',
        label: 'Payment Mode',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Modes' },
          { value: 'ONLINE_TRANSFER', label: 'Bank Transfer' },
          { value: 'CASH', label: 'Cash' },
          { value: 'SPLIT', label: 'Split (Bank + Cash)' },
          { value: 'CROSS_CHEQUE', label: 'Cross Cheque' },
        ],
      },
      { key: 'search', label: 'Search (optional)', kind: 'search', wide: true, placeholder: 'Employee code, name, dept, designation...' },
      { key: 'includeDraft', label: 'Include unposted draft payroll?', kind: 'yesno', defaultYes: false },
      { key: 'showEmployerCost', label: 'Show employer EOBI/PESSI cost?', kind: 'yesno', defaultYes: true },
      { key: 'showKpi', label: 'Show KPI summary strip?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Show authorization sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'salary-structure',
    category: 'payroll',
    title: 'Salary Structure Report',
    description: 'Active employee compensation breakdown covering basic salary, allowances, gross package, pay mode split, and bank details.',
    formCode: 'HR-SSR-01',
    viewKey: 'reports-crystal-salary-structure',
    params: [
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'grade', label: 'Grade / Group', kind: 'grade', valueMode: 'id' },
      {
        key: 'paymentMethod',
        label: 'Payment Mode',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Modes' },
          { value: 'ONLINE_TRANSFER', label: 'Bank Transfer' },
          { value: 'CASH', label: 'Cash' },
          { value: 'SPLIT', label: 'Split (Bank + Cash)' },
          { value: 'CROSS_CHEQUE', label: 'Cross Cheque' },
        ],
      },
      {
        key: 'employmentStatus',
        label: 'Employment Status',
        kind: 'select',
        defaultValue: 'ACTIVE_ONLY',
        options: [
          { value: 'ACTIVE_ONLY', label: 'Active Employees Only' },
          { value: 'ALL', label: 'All Statuses' },
          { value: 'CONFIRMED', label: 'Confirmed' },
          { value: 'PROBATION', label: 'Probation' },
          { value: 'ACTIVE', label: 'Active' },
        ],
      },
      { key: 'search', label: 'Search (optional)', kind: 'search', wide: true, placeholder: 'Employee code, name, dept, structure...' },
      { key: 'onlyConfigured', label: 'Configured packages only?', kind: 'yesno', defaultYes: true },
      { key: 'showBank', label: 'Show bank account details?', kind: 'yesno', defaultYes: false },
      { key: 'showKpi', label: 'Show KPI summary strip?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Show authorization sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'monthly-fuel-allowance',
    category: 'payroll',
    title: 'Monthly Fuel Allowance Report',
    description: 'Monthly fuel entitlement, litres, rate per litre, attendance proration, adjustments, and net fuel allowance payable.',
    formCode: 'HR-FAR-01',
    viewKey: 'reports-crystal-monthly-fuel-allowance',
    params: [
      { key: 'period', label: 'Payroll Period / Month', kind: 'period', required: true },
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      {
        key: 'fuelType',
        label: 'Fuel Type',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Fuel Types' },
          { value: 'PETROL', label: 'Petrol' },
          { value: 'DIESEL', label: 'Diesel' },
          { value: 'HIGH_OCTANE', label: 'High Octane' },
          { value: 'CNG', label: 'CNG' },
        ],
      },
      { key: 'search', label: 'Search (optional)', kind: 'search', wide: true, placeholder: 'Employee code, name, department...' },
      { key: 'onlyWithAmount', label: 'Only employees with fuel entitlement?', kind: 'yesno', defaultYes: true },
      { key: 'includeDraft', label: 'Include unposted draft payroll?', kind: 'yesno', defaultYes: false },
      { key: 'showKpi', label: 'Show KPI summary strip?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Show authorization sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'fuel-allocation-report',
    category: 'payroll',
    title: 'Fuel Allocation Report',
    description: 'Complete employee fuel allocation history showing deactivated/superseded entries, new entries, and litre revision changes (previous vs new litres).',
    formCode: 'HR-FAR-02',
    viewKey: 'reports-crystal-fuel-allocation',
    params: [
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      {
        key: 'fuelType',
        label: 'Fuel Type',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Fuel Types' },
          { value: 'PETROL', label: 'Petrol' },
          { value: 'DIESEL', label: 'Diesel' },
          { value: 'HIGH_OCTANE', label: 'High Octane' },
          { value: 'CNG', label: 'CNG' },
        ],
      },
      {
        key: 'statusFilter',
        label: 'Record Scope',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Records (Active + Deactivated/Old)' },
          { value: 'REVISED_ONLY', label: 'Revised Employees Only' },
          { value: 'ACTIVE', label: 'Active Current Only' },
          { value: 'INACTIVE_OR_SUPERSEDED', label: 'Deactivated / Old Only' },
        ],
      },
      {
        key: 'changeType',
        label: 'Change Type',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Changes' },
          { value: 'INCREASED', label: 'Increased Litres' },
          { value: 'DECREASED', label: 'Decreased Litres' },
          { value: 'FUEL_TYPE_CHANGED', label: 'Fuel Type Changed' },
          { value: 'INITIAL', label: 'Initial Allocation' },
        ],
      },
      { key: 'fromDate', label: 'Effective From (Optional)', kind: 'date' },
      { key: 'toDate', label: 'Effective To (Optional)', kind: 'date' },
      { key: 'search', label: 'Search (optional)', kind: 'search', wide: true, placeholder: 'Employee code, name, department, remarks...' },
      { key: 'showKpi', label: 'Show KPI summary strip?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Show authorization sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'annual-salary-certificate',
    category: 'payroll',
    title: 'Annual Salary Certificate',
    description: 'Official A4 portrait fiscal-year salary and tax deduction certificate ready for verification, banking, and embassy use.',
    formCode: 'HR-ASC-01',
    viewKey: 'reports-crystal-annual-salary-certificate',
    params: [
      { key: 'fiscalYear', label: 'Fiscal Year (Jul – Jun)', kind: 'fiscalYear', required: true },
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'employee', label: 'Employee', kind: 'employee', required: true, wide: true },
      { key: 'purpose', label: 'Certificate Purpose (optional)', kind: 'search', wide: true, placeholder: 'e.g. Bank Loan, Visa Application, Tax Filing...' },
      { key: 'includeDraft', label: 'Include unposted draft months?', kind: 'yesno', defaultYes: false },
      { key: 'showComponents', label: 'Show annual component summary?', kind: 'yesno', defaultYes: true },
      { key: 'showMonthly', label: 'Show month-by-month breakdown?', kind: 'yesno', defaultYes: true },
      { key: 'showIds', label: 'Show CNIC / NTN details?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Show authorized sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'salary-certificate',
    category: 'hr-letters',
    title: 'Salary Certificate',
    description: 'Official monthly salary certificate with itemized earnings, deductions, net payable in figures and words, and download in PDF/Word.',
    formCode: 'HR-LTR-01',
    viewKey: 'reports-crystal-salary-certificate',
    params: [
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'employee', label: 'Employee (optional for Batch Pack)', kind: 'employee', wide: true },
      { key: 'purpose', label: 'Purpose (optional)', kind: 'search', wide: true, placeholder: 'e.g. Banking, Personal Record, Loan...' },
      { key: 'batchMode', label: 'Generate Batch Pack for department?', kind: 'yesno', defaultYes: false },
      { key: 'showSalary', label: 'Show salary breakdown table?', kind: 'yesno', defaultYes: true },
      { key: 'showBank', label: 'Show bank details?', kind: 'yesno', defaultYes: false },
      { key: 'showIds', label: 'Show CNIC / NTN?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Show signature block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'salary-verification-letter',
    category: 'hr-letters',
    title: 'Salary Verification Letter',
    description: 'Formal salary verification letter for banks, embassies, or institutions with bank details and recent disbursement history.',
    formCode: 'HR-LTR-02',
    viewKey: 'reports-crystal-salary-verification-letter',
    params: [
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'employee', label: 'Employee (optional for Batch Pack)', kind: 'employee', wide: true },
      { key: 'addressee', label: 'Addressed To (optional)', kind: 'search', wide: true, placeholder: 'e.g. The Manager, HBL / Visa Officer...' },
      { key: 'purpose', label: 'Verification Purpose', kind: 'search', wide: true, placeholder: 'e.g. Bank Loan, Visa Processing...' },
      { key: 'batchMode', label: 'Generate Batch Pack for department?', kind: 'yesno', defaultYes: false },
      { key: 'showBank', label: 'Show bank details?', kind: 'yesno', defaultYes: true },
      { key: 'showIds', label: 'Show CNIC / NTN?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Show signature block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'experience-certificate',
    category: 'hr-letters',
    title: 'Experience Certificate',
    description: 'Official certificate confirming tenure, roles held, department, conduct, and downloadable PDF/Word output.',
    formCode: 'HR-LTR-03',
    viewKey: 'reports-crystal-experience-certificate',
    params: [
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'employee', label: 'Employee (optional for Batch Pack)', kind: 'employee', wide: true },
      { key: 'purpose', label: 'Purpose (optional)', kind: 'search', wide: true, placeholder: 'e.g. Employment Experience Verification...' },
      { key: 'batchMode', label: 'Generate Batch Pack for department?', kind: 'yesno', defaultYes: false },
      { key: 'showIds', label: 'Show CNIC / NTN?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Show signature block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'service-certificate',
    category: 'hr-letters',
    title: 'Service Certificate',
    description: 'Comprehensive service certificate featuring full chronological assignment timeline and total tenure duration.',
    formCode: 'HR-LTR-04',
    viewKey: 'reports-crystal-service-certificate',
    params: [
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'employee', label: 'Employee (optional for Batch Pack)', kind: 'employee', wide: true },
      { key: 'purpose', label: 'Purpose (optional)', kind: 'search', wide: true, placeholder: 'e.g. Official Record of Service...' },
      { key: 'batchMode', label: 'Generate Batch Pack for department?', kind: 'yesno', defaultYes: false },
      { key: 'showSalary', label: 'Include last drawn salary?', kind: 'yesno', defaultYes: false },
      { key: 'showIds', label: 'Show CNIC / NTN?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Show signature block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'employment-certificate',
    category: 'hr-letters',
    title: 'Employment Certificate',
    description: 'Active employment verification letter confirming status, joining date, department, location, and reporting manager.',
    formCode: 'HR-LTR-05',
    viewKey: 'reports-crystal-employment-certificate',
    params: [
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'employee', label: 'Employee (optional for Batch Pack)', kind: 'employee', wide: true },
      { key: 'purpose', label: 'Purpose (optional)', kind: 'search', wide: true, placeholder: 'e.g. Visa NOC / Active Employment Verification...' },
      { key: 'batchMode', label: 'Generate Batch Pack for department?', kind: 'yesno', defaultYes: false },
      { key: 'showSalary', label: 'Include salary breakdown?', kind: 'yesno', defaultYes: false },
      { key: 'showIds', label: 'Show CNIC / NTN?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Show signature block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'appointment-letter',
    category: 'hr-letters',
    title: 'Appointment Letter',
    description: 'Multi-page formal Appointment Letter with remuneration Schedule A, Terms & Conditions Schedule B, and acceptance signatures.',
    formCode: 'HR-LTR-06',
    viewKey: 'reports-crystal-appointment-letter',
    params: [
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'employee', label: 'Employee (optional for Batch Pack)', kind: 'employee', wide: true },
      { key: 'effectiveDate', label: 'Joining / Effective Date (optional)', kind: 'date' },
      { key: 'batchMode', label: 'Generate Batch Pack for department?', kind: 'yesno', defaultYes: false },
      { key: 'showSalary', label: 'Include Schedule A remuneration?', kind: 'yesno', defaultYes: true },
      { key: 'showTerms', label: 'Include Schedule B terms annexure?', kind: 'yesno', defaultYes: true },
      { key: 'showIds', label: 'Show CNIC / NTN?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Show signature & acceptance block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'confirmation-letter',
    category: 'hr-letters',
    title: 'Confirmation Letter',
    description: 'Formal probation completion and permanent employment confirmation letter with optional salary revision/increase, terms, and acknowledgement block.',
    formCode: 'HR-LTR-07',
    viewKey: 'reports-crystal-confirmation-letter',
    params: [
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'employee', label: 'Employee (optional for Batch Pack)', kind: 'employee', wide: true },
      { key: 'effectiveDate', label: 'Confirmation Effective Date (optional)', kind: 'date' },
      { key: 'batchMode', label: 'Generate Batch Pack for department?', kind: 'yesno', defaultYes: false },
      { key: 'showSalary', label: 'Include salary revision / increase?', kind: 'yesno', defaultYes: false },
      { key: 'showTerms', label: 'Include confirmation terms?', kind: 'yesno', defaultYes: true },
      { key: 'showIds', label: 'Show CNIC / NTN?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Show signature & acceptance block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'promotion-letter',
    category: 'hr-letters',
    title: 'Promotion Letter',
    description: 'Official promotion letter populated from Employee Movements comparing previous and revised designation, grade, and salary.',
    formCode: 'HR-LTR-08',
    viewKey: 'reports-crystal-promotion-letter',
    params: [
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'employee', label: 'Employee (optional for Batch Pack)', kind: 'employee', wide: true },
      { key: 'effectiveDate', label: 'Effective Date (optional)', kind: 'date' },
      { key: 'batchMode', label: 'Generate Batch Pack for department?', kind: 'yesno', defaultYes: false },
      { key: 'showSalary', label: 'Include revised gross salary?', kind: 'yesno', defaultYes: true },
      { key: 'showIds', label: 'Show CNIC / NTN?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Show signature & acceptance block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'increment-letter',
    category: 'hr-letters',
    title: 'Increment Letter',
    description: 'Official salary increment / revision letter populated from Increments and Salary Revisions with PKR words.',
    formCode: 'HR-LTR-09',
    viewKey: 'reports-crystal-increment-letter',
    params: [
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'employee', label: 'Employee (optional for Batch Pack)', kind: 'employee', wide: true },
      { key: 'effectiveDate', label: 'Effective Date (optional)', kind: 'date' },
      { key: 'batchMode', label: 'Generate Batch Pack for department?', kind: 'yesno', defaultYes: false },
      { key: 'showIds', label: 'Show CNIC / NTN?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Show signature & acceptance block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'transfer-letter',
    category: 'hr-letters',
    title: 'Transfer Letter',
    description: 'Official transfer order populated from Employee Movements detailing present vs. new location, department, and reporting manager.',
    formCode: 'HR-LTR-10',
    viewKey: 'reports-crystal-transfer-letter',
    params: [
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'employee', label: 'Employee (optional for Batch Pack)', kind: 'employee', wide: true },
      { key: 'effectiveDate', label: 'Effective Date (optional)', kind: 'date' },
      { key: 'batchMode', label: 'Generate Batch Pack for department?', kind: 'yesno', defaultYes: false },
      { key: 'showTerms', label: 'Include handover instructions?', kind: 'yesno', defaultYes: true },
      { key: 'showIds', label: 'Show CNIC / NTN?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Show signature & acceptance block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'allowances-register',
    category: 'payroll',
    title: 'Allowances Register',
    description: 'Component-wise employee earnings and allowances breakdown register with dynamic columns and grand totals.',
    formCode: 'HR-ALR-01',
    viewKey: 'reports-crystal-allowances-register',
    params: [
      { key: 'period', label: 'Payroll Period', kind: 'period', required: true },
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'includeDraft', label: 'Include unposted draft payroll?', kind: 'yesno', defaultYes: true },
      { key: 'search', label: 'Search (optional)', kind: 'search', wide: true, placeholder: 'Emp ID, Name, Department...' },
      { key: 'showKpi', label: 'Show KPI summary strip?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Show authorized sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'deduction-register',
    category: 'payroll',
    title: 'Deduction Register',
    description: 'Component-wise statutory, income tax, loan, attendance, and other deductions register with net salary reconciliation.',
    formCode: 'HR-DDR-01',
    viewKey: 'reports-crystal-deduction-register',
    params: [
      { key: 'period', label: 'Payroll Period', kind: 'period', required: true },
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'includeDraft', label: 'Include unposted draft payroll?', kind: 'yesno', defaultYes: true },
      { key: 'search', label: 'Search (optional)', kind: 'search', wide: true, placeholder: 'Emp ID, Name, Department...' },
      { key: 'showKpi', label: 'Show KPI summary strip?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Show authorized sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },

  // ---- Loans ----
  {
    id: 'loan-recovery-ledger',
    category: 'loans',
    title: 'Staff Loan & Advance Recovery Ledger',
    description: 'Loan and salary advance amortization and recovery ledger.',
    formCode: 'HR-LON-02',
    viewKey: 'reports-crystal-loans',
    params: [
      { key: 'period', label: 'Recovery Month', kind: 'month' },
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      {
        key: 'type',
        label: 'Instrument Type',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Instruments' },
          { value: 'LOAN', label: 'Staff Loans' },
          { value: 'ADVANCE', label: 'Salary Advances' },
        ],
      },
      {
        key: 'status',
        label: 'Recovery Status',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Statuses' },
          { value: 'ACTIVE', label: 'Active / Running' },
          { value: 'SETTLED', label: 'Settled / Recovered' },
          { value: 'OVERDUE', label: 'Overdue / Defaulted' },
        ],
      },
      {
        key: 'employee',
        label: 'Employee / Loan # (optional)',
        kind: 'employee',
        wide: true,
        help: 'Leave empty for all loans and advances',
      },
      { key: 'showKpi', label: 'Show KPI summary cards?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include institutional sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'employee-loan-ledger',
    category: 'loans',
    title: 'Employee Loan Ledger',
    description: 'Monthly loan and salary advance deduction per employee across the fiscal year (July - June).',
    formCode: 'HR-LON-03',
    viewKey: 'reports-crystal-employee-loan-ledger',
    params: [
      { key: 'fiscalYear', label: 'Fiscal Year', kind: 'fiscalYear', required: true },
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      {
        key: 'type',
        label: 'Instrument Type',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'Loans & Advances' },
          { value: 'LOAN', label: 'Staff Loans Only' },
          { value: 'ADVANCE', label: 'Salary Advances Only' },
        ],
      },
      {
        key: 'status',
        label: 'Loan Status',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Statuses' },
          { value: 'ACTIVE', label: 'Active / Running' },
          { value: 'SETTLED', label: 'Settled / Closed' },
          { value: 'OVERDUE', label: 'Overdue / Defaulted' },
        ],
      },
      {
        key: 'deductionMode',
        label: 'Deduction Display Mode',
        kind: 'select',
        defaultValue: 'ACTUAL_AND_SCHEDULED',
        options: [
          { value: 'ACTUAL_AND_SCHEDULED', label: 'Actual + Scheduled Installments' },
          { value: 'ACTUAL_ONLY', label: 'Actual Deducted Only' },
        ],
      },
      {
        key: 'employee',
        label: 'Employee (optional)',
        kind: 'employee',
        wide: true,
        help: 'Pick any employee to inspect monthly loan deductions, or leave empty for all employees',
      },
      { key: 'includeDraft', label: 'Include unposted draft payroll?', kind: 'yesno', defaultYes: false },
      { key: 'showKpi', label: 'Show KPI summary cards?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include institutional sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'salary-advance-register',
    category: 'loans',
    title: 'Salary Advance Register',
    description: 'Complete register of employee salary advance requests, approvals, disbursements, and running balances.',
    formCode: 'HR-LON-04',
    viewKey: 'reports-crystal-salary-advance-register',
    params: [
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'fromDate', label: 'Applied From', kind: 'date' },
      { key: 'toDate', label: 'Applied To', kind: 'date' },
      {
        key: 'status',
        label: 'Advance Status',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Statuses' },
          { value: 'PENDING', label: 'Pending' },
          { value: 'APPROVED', label: 'Approved' },
          { value: 'DISBURSED', label: 'Disbursed' },
          { value: 'PARTIALLY_RECOVERED', label: 'Partially Recovered' },
          { value: 'RECOVERED', label: 'Recovered' },
          { value: 'REJECTED', label: 'Rejected' },
          { value: 'CANCELLED', label: 'Cancelled' },
        ],
      },
      {
        key: 'recoveryMethod',
        label: 'Recovery Method',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Methods' },
          { value: 'NEXT_PAYROLL_FULL', label: 'Next Payroll Full' },
          { value: 'INSTALLMENTS', label: 'Instalments' },
          { value: 'MANUAL', label: 'Manual' },
        ],
      },
      {
        key: 'employee',
        label: 'Employee / Advance # (optional)',
        kind: 'employee',
        wide: true,
        help: 'Leave empty to include all salary advances',
      },
      { key: 'showKpi', label: 'Show KPI summary cards?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include institutional sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'salary-advance-recovery',
    category: 'loans',
    title: 'Salary Advance Recovery Report',
    description: 'Payroll deductions and direct recoveries posted against employee salary advances with remaining balances.',
    formCode: 'HR-LON-05',
    viewKey: 'reports-crystal-salary-advance-recovery',
    params: [
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'fromDate', label: 'Recovered From', kind: 'date' },
      { key: 'toDate', label: 'Recovered To', kind: 'date' },
      {
        key: 'recoveryType',
        label: 'Recovery Channel',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Channels' },
          { value: 'PAYROLL_DEDUCTION', label: 'Payroll Deduction' },
          { value: 'DIRECT_BANK', label: 'Direct Bank' },
          { value: 'CASH', label: 'Cash' },
          { value: 'CHEQUE', label: 'Cheque' },
          { value: 'FINAL_SETTLEMENT', label: 'Final Settlement' },
          { value: 'WAIVER', label: 'Waiver' },
        ],
      },
      {
        key: 'status',
        label: 'Posting Status',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Statuses' },
          { value: 'POSTED', label: 'Posted' },
          { value: 'PENDING', label: 'Pending' },
          { value: 'REVERSED', label: 'Reversed' },
        ],
      },
      {
        key: 'employee',
        label: 'Employee / Advance # (optional)',
        kind: 'employee',
        wide: true,
        help: 'Leave empty to include all advance recoveries',
      },
      { key: 'showKpi', label: 'Show KPI summary cards?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include institutional sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'loan-settlement-report',
    category: 'loans',
    title: 'Loan Settlement Report',
    description: 'Early loan payoffs, separation settlements, write-offs, waivers, and payment references.',
    formCode: 'HR-LON-06',
    viewKey: 'reports-crystal-loan-settlement',
    params: [
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'fromDate', label: 'Settled From', kind: 'date' },
      { key: 'toDate', label: 'Settled To', kind: 'date' },
      {
        key: 'settlementType',
        label: 'Settlement Type',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Types' },
          { value: 'EARLY_SETTLEMENT', label: 'Early Settlement' },
          { value: 'SEPARATION_SETTLEMENT', label: 'Separation Settlement' },
          { value: 'WRITE_OFF', label: 'Write Off' },
        ],
      },
      {
        key: 'status',
        label: 'Settlement Status',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Statuses' },
          { value: 'SETTLED', label: 'Settled' },
          { value: 'APPROVED', label: 'Approved' },
          { value: 'APPROVAL_PENDING', label: 'Approval Pending' },
          { value: 'REQUESTED', label: 'Requested' },
          { value: 'CANCELLED', label: 'Cancelled' },
        ],
      },
      {
        key: 'employee',
        label: 'Employee / Loan # (optional)',
        kind: 'employee',
        wide: true,
        help: 'Leave empty to include all loan settlements',
      },
      { key: 'showKpi', label: 'Show KPI summary cards?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include institutional sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'loan-adjustment-report',
    category: 'loans',
    title: 'Loan Adjustment Report',
    description: 'Unified ledger of waivers, corrections, reschedules, suspensions, and adjustment requests.',
    formCode: 'HR-LON-07',
    viewKey: 'reports-crystal-loan-adjustment',
    params: [
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'fromDate', label: 'Effective From', kind: 'date' },
      { key: 'toDate', label: 'Effective To', kind: 'date' },
      {
        key: 'adjustmentSource',
        label: 'Record Source',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Sources' },
          { value: 'ADJUSTMENT', label: 'Ledger Adjustments' },
          { value: 'REQUEST', label: 'Adjustment Requests' },
        ],
      },
      {
        key: 'adjustmentType',
        label: 'Adjustment Type',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Types' },
          { value: 'PRINCIPAL_WAIVER', label: 'Principal Waiver' },
          { value: 'INTEREST_WAIVER', label: 'Interest Waiver' },
          { value: 'CORRECTION', label: 'Correction' },
          { value: 'REVERSAL', label: 'Reversal' },
          { value: 'RESCHEDULE', label: 'Reschedule' },
          { value: 'INSTALLMENT_REVISION', label: 'Instalment Revision' },
          { value: 'TEMPORARY_SUSPENSION', label: 'Temporary Suspension' },
          { value: 'ADDITIONAL_PAYMENT', label: 'Additional Payment' },
          { value: 'FULL_SETTLEMENT', label: 'Full Settlement' },
        ],
      },
      {
        key: 'status',
        label: 'Status',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Statuses' },
          { value: 'APPLIED', label: 'Applied' },
          { value: 'APPROVED', label: 'Approved' },
          { value: 'PENDING', label: 'Pending' },
          { value: 'REJECTED', label: 'Rejected' },
          { value: 'CLARIFICATION_REQUESTED', label: 'Clarification Requested' },
        ],
      },
      {
        key: 'employee',
        label: 'Employee / Loan # (optional)',
        kind: 'employee',
        wide: true,
        help: 'Leave empty to include all loan adjustments',
      },
      { key: 'showKpi', label: 'Show KPI summary cards?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include institutional sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'skipped-instalment-report',
    category: 'loans',
    title: 'Skipped Instalment Report',
    description: 'Overdue, temporarily suspended, partially paid, waived, reversed, and cancelled loan instalments.',
    formCode: 'HR-LON-08',
    viewKey: 'reports-crystal-skipped-instalment',
    params: [
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'asOfDate', label: 'As Of Date', kind: 'date' },
      { key: 'fromDate', label: 'Due From', kind: 'date' },
      { key: 'toDate', label: 'Due To', kind: 'date' },
      {
        key: 'category',
        label: 'Exception Category',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Categories' },
          { value: 'OVERDUE', label: 'Overdue' },
          { value: 'SUSPENDED', label: 'Suspended' },
          { value: 'PARTIALLY_PAID', label: 'Partially Paid' },
          { value: 'WAIVED', label: 'Waived' },
          { value: 'REVERSED', label: 'Reversed' },
          { value: 'CANCELLED', label: 'Cancelled' },
        ],
      },
      {
        key: 'employee',
        label: 'Employee / Loan # (optional)',
        kind: 'employee',
        wide: true,
        help: 'Leave empty to include all skipped instalments',
      },
      { key: 'showKpi', label: 'Show KPI summary cards?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include institutional sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'loan-closure-register',
    category: 'loans',
    title: 'Loan Closure Register',
    description: 'Audit register of completed, early-settled, separation-settled, and written-off staff loans.',
    formCode: 'HR-LON-09',
    viewKey: 'reports-crystal-loan-closure-register',
    params: [
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'fromDate', label: 'Closed From', kind: 'date' },
      { key: 'toDate', label: 'Closed To', kind: 'date' },
      {
        key: 'closureMode',
        label: 'Closure Mode',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Closure Modes' },
          { value: 'REGULAR_COMPLETION', label: 'Regular Completion' },
          { value: 'EARLY_SETTLEMENT', label: 'Early Settlement' },
          { value: 'SEPARATION_SETTLEMENT', label: 'Separation Settlement' },
          { value: 'WRITE_OFF', label: 'Write Off' },
        ],
      },
      {
        key: 'employee',
        label: 'Employee / Loan # (optional)',
        kind: 'employee',
        wide: true,
        help: 'Leave empty to include all closed loans',
      },
      { key: 'showKpi', label: 'Show KPI summary cards?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include institutional sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },

  // ---- Employee records ----
  {
    id: 'employee-dossier',
    category: 'workforce',
    title: 'Employee Dossier',
    description: 'Complete printable service record for one employee.',
    formCode: 'HR-DOS-01',
    viewKey: 'reports-crystal-dossier',
    params: [
      {
        key: 'company',
        label: 'Filter Employee List by Company',
        kind: 'company',
        valueMode: 'id',
      },
      {
        key: 'department',
        label: 'Filter Employee List by Department',
        kind: 'department',
        valueMode: 'id',
      },
      {
        key: 'employee',
        label: 'Employee',
        kind: 'employee',
        required: true,
        wide: true,
      },
      {
        key: 'scale',
        label: 'Print / A4 Fit Scale',
        kind: 'select',
        defaultValue: '100',
        options: [
          { value: '100', label: '100% Standard A4' },
          { value: '90', label: '90% Compact Fit' },
          { value: '80', label: '80% Dense Fit' },
        ],
      },
      { key: 'showBank', label: 'Include bank & salary account details?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include institutional sign-off block?', kind: 'yesno', defaultYes: true },
      { key: 'showWatermark', label: 'Show confidential watermark?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'new-joiners',
    category: 'workforce',
    title: 'New Joiners Report',
    description: 'Register of employees who joined during the selected date range with department, location, status, and summary breakdowns.',
    formCode: 'HR-NJR-01',
    viewKey: 'reports-crystal-new-joiners',
    params: [
      { key: 'fromDate', label: 'Joining Date From', kind: 'date', defaultValue: 'FISCAL_START', required: true },
      { key: 'toDate', label: 'Joining Date To', kind: 'date', required: true },
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'location', label: 'Station / Location', kind: 'location', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'grade', label: 'Grade / Group', kind: 'grade', valueMode: 'id' },
      {
        key: 'employmentStatus',
        label: 'Employment Status',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Statuses' },
          { value: 'PROBATION', label: 'Probation' },
          { value: 'CONFIRMED', label: 'Confirmed' },
          { value: 'ACTIVE', label: 'Active' },
          { value: 'NOTICE_PERIOD', label: 'Notice Period' },
          { value: 'RESIGNED', label: 'Resigned' },
          { value: 'TERMINATED', label: 'Terminated' },
        ],
      },
      {
        key: 'gender',
        label: 'Gender',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Genders' },
          { value: 'Male', label: 'Male' },
          { value: 'Female', label: 'Female' },
          { value: 'Other', label: 'Other' },
        ],
      },
      {
        key: 'search',
        label: 'Search (optional)',
        kind: 'search',
        wide: true,
        placeholder: 'Emp ID, Name, CNIC, Mobile, Email...',
      },
      { key: 'showSalary', label: 'Include basic & gross salary columns?', kind: 'yesno', defaultYes: false },
      { key: 'showKpi', label: 'Show KPI summary cards?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include institutional sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'cnic-expiry',
    category: 'workforce',
    title: 'CNIC Expiry Report',
    description: 'Compliance register tracking expired, soon-expiring (30/60/90 days), valid, and missing employee CNIC records.',
    formCode: 'HR-CNI-01',
    viewKey: 'reports-crystal-cnic-expiry',
    params: [
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'location', label: 'Station / Location', kind: 'location', valueMode: 'id' },
      {
        key: 'expiryStatus',
        label: 'Expiry Status',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Statuses' },
          { value: 'ACTION_REQUIRED', label: 'Action Required' },
          { value: 'EXPIRED', label: 'Expired Only' },
          { value: 'EXPIRING_30', label: 'Expiring ≤ 30 Days' },
          { value: 'EXPIRING_60', label: 'Expiring ≤ 60 Days' },
          { value: 'EXPIRING_90', label: 'Expiring ≤ Horizon' },
          { value: 'MISSING', label: 'Missing CNIC / Expiry' },
          { value: 'VALID', label: 'Valid (> 90 Days)' },
        ],
      },
      {
        key: 'daysHorizon',
        label: 'Expiry Horizon',
        kind: 'select',
        defaultValue: '90',
        options: [
          { value: '30', label: '30 Days' },
          { value: '60', label: '60 Days' },
          { value: '90', label: '90 Days' },
          { value: '180', label: '180 Days' },
        ],
      },
      {
        key: 'employmentStatus',
        label: 'Employee Scope',
        kind: 'select',
        defaultValue: 'ACTIVE_ONLY',
        options: [
          { value: 'ACTIVE_ONLY', label: 'Active Employees' },
          { value: 'ALL', label: 'All Employees' },
        ],
      },
      {
        key: 'search',
        label: 'Search (optional)',
        kind: 'search',
        wide: true,
        placeholder: 'Emp ID, Name, CNIC, Mobile...',
      },
      { key: 'showKpi', label: 'Show KPI summary cards?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include institutional sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'blood-group',
    category: 'workforce',
    title: 'Blood Group Report',
    description: 'Employee blood group directory with personal mobile numbers, alternate numbers, and primary emergency contacts.',
    formCode: 'HR-BLD-01',
    viewKey: 'reports-crystal-blood-group',
    params: [
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'location', label: 'Station / Location', kind: 'location', valueMode: 'id' },
      {
        key: 'bloodGroup',
        label: 'Blood Group',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Blood Groups' },
          { value: 'A+', label: 'A+' },
          { value: 'A-', label: 'A-' },
          { value: 'B+', label: 'B+' },
          { value: 'B-', label: 'B-' },
          { value: 'AB+', label: 'AB+' },
          { value: 'AB-', label: 'AB-' },
          { value: 'O+', label: 'O+' },
          { value: 'O-', label: 'O-' },
          { value: 'NOT_RECORDED', label: 'Not Recorded' },
        ],
      },
      {
        key: 'employmentStatus',
        label: 'Employee Scope',
        kind: 'select',
        defaultValue: 'ACTIVE_ONLY',
        options: [
          { value: 'ACTIVE_ONLY', label: 'Active Employees' },
          { value: 'ALL', label: 'All Employees' },
        ],
      },
      {
        key: 'search',
        label: 'Search (optional)',
        kind: 'search',
        wide: true,
        placeholder: 'Emp ID, Name, Phone, Blood Group...',
      },
      { key: 'showKpi', label: 'Show KPI & blood group breakdown?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include institutional sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'department-employee-list',
    category: 'workforce',
    title: 'Department-wise Employee List',
    description: 'Complete employee directory grouped by department with subtotals, summary view, Excel, and non-splitting multi-page PDF export.',
    formCode: 'HR-DEL-01',
    viewKey: 'reports-crystal-department-employee-list',
    params: [
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'location', label: 'Station / Location', kind: 'location', valueMode: 'id' },
      {
        key: 'employmentStatus',
        label: 'Employee Scope',
        kind: 'select',
        defaultValue: 'ACTIVE_ONLY',
        options: [
          { value: 'ACTIVE_ONLY', label: 'Active Employees' },
          { value: 'ALL', label: 'All Employees' },
          { value: 'CONFIRMED', label: 'Confirmed' },
          { value: 'PROBATION', label: 'Probation' },
          { value: 'NOTICE_PERIOD', label: 'Notice Period' },
          { value: 'RESIGNED', label: 'Resigned' },
          { value: 'TERMINATED', label: 'Terminated' },
        ],
      },
      {
        key: 'gender',
        label: 'Gender',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Genders' },
          { value: 'Male', label: 'Male' },
          { value: 'Female', label: 'Female' },
          { value: 'Other', label: 'Other' },
        ],
      },
      {
        key: 'viewMode',
        label: 'Report Layout',
        kind: 'select',
        defaultValue: 'detailed',
        options: [
          { value: 'detailed', label: 'Detailed Grouped List' },
          { value: 'summary', label: 'Department Summary Only' },
        ],
      },
      {
        key: 'search',
        label: 'Search (optional)',
        kind: 'search',
        wide: true,
        placeholder: 'Emp ID, Name, CNIC, Mobile...',
      },
      { key: 'showKpi', label: 'Show KPI summary cards?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include institutional sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'designation-employee-list',
    category: 'workforce',
    title: 'Designation-wise Employee List',
    description: 'Complete employee directory grouped by designation with subtotals, summary view, Excel, and non-splitting multi-page PDF export.',
    formCode: 'HR-DGL-01',
    viewKey: 'reports-crystal-designation-employee-list',
    params: [
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'location', label: 'Station / Location', kind: 'location', valueMode: 'id' },
      {
        key: 'employmentStatus',
        label: 'Employee Scope',
        kind: 'select',
        defaultValue: 'ACTIVE_ONLY',
        options: [
          { value: 'ACTIVE_ONLY', label: 'Active Employees' },
          { value: 'ALL', label: 'All Employees' },
          { value: 'CONFIRMED', label: 'Confirmed' },
          { value: 'PROBATION', label: 'Probation' },
          { value: 'NOTICE_PERIOD', label: 'Notice Period' },
          { value: 'RESIGNED', label: 'Resigned' },
          { value: 'TERMINATED', label: 'Terminated' },
        ],
      },
      {
        key: 'gender',
        label: 'Gender',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Genders' },
          { value: 'Male', label: 'Male' },
          { value: 'Female', label: 'Female' },
          { value: 'Other', label: 'Other' },
        ],
      },
      {
        key: 'viewMode',
        label: 'Report Layout',
        kind: 'select',
        defaultValue: 'detailed',
        options: [
          { value: 'detailed', label: 'Detailed Grouped List' },
          { value: 'summary', label: 'Designation Summary Only' },
        ],
      },
      {
        key: 'search',
        label: 'Search (optional)',
        kind: 'search',
        wide: true,
        placeholder: 'Emp ID, Name, CNIC, Mobile...',
      },
      { key: 'showKpi', label: 'Show KPI summary cards?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include institutional sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'location-employee-list',
    category: 'workforce',
    title: 'Location-wise Employee List',
    description: 'Complete employee directory grouped by station/location with subtotals, summary view, Excel, and non-splitting multi-page PDF export.',
    formCode: 'HR-LEL-01',
    viewKey: 'reports-crystal-location-employee-list',
    params: [
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'location', label: 'Station / Location', kind: 'location', valueMode: 'id' },
      {
        key: 'employmentStatus',
        label: 'Employee Scope',
        kind: 'select',
        defaultValue: 'ACTIVE_ONLY',
        options: [
          { value: 'ACTIVE_ONLY', label: 'Active Employees' },
          { value: 'ALL', label: 'All Employees' },
          { value: 'CONFIRMED', label: 'Confirmed' },
          { value: 'PROBATION', label: 'Probation' },
          { value: 'NOTICE_PERIOD', label: 'Notice Period' },
          { value: 'RESIGNED', label: 'Resigned' },
          { value: 'TERMINATED', label: 'Terminated' },
        ],
      },
      {
        key: 'gender',
        label: 'Gender',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Genders' },
          { value: 'Male', label: 'Male' },
          { value: 'Female', label: 'Female' },
          { value: 'Other', label: 'Other' },
        ],
      },
      {
        key: 'viewMode',
        label: 'Report Layout',
        kind: 'select',
        defaultValue: 'detailed',
        options: [
          { value: 'detailed', label: 'Detailed Grouped List' },
          { value: 'summary', label: 'Location Summary Only' },
        ],
      },
      {
        key: 'search',
        label: 'Search (optional)',
        kind: 'search',
        wide: true,
        placeholder: 'Emp ID, Name, CNIC, Mobile...',
      },
      { key: 'showKpi', label: 'Show KPI summary cards?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include institutional sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'company-employee-list',
    category: 'workforce',
    title: 'Company-wise Employee List',
    description: 'Complete employee directory grouped by company/legal entity with subtotals, summary view, Excel, and non-splitting multi-page PDF export.',
    formCode: 'HR-CEL-01',
    viewKey: 'reports-crystal-company-employee-list',
    params: [
      { key: 'company', label: 'Company / Entity', kind: 'company', valueMode: 'id' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'id' },
      { key: 'location', label: 'Station / Location', kind: 'location', valueMode: 'id' },
      {
        key: 'employmentStatus',
        label: 'Employee Scope',
        kind: 'select',
        defaultValue: 'ACTIVE_ONLY',
        options: [
          { value: 'ACTIVE_ONLY', label: 'Active Employees' },
          { value: 'ALL', label: 'All Employees' },
          { value: 'CONFIRMED', label: 'Confirmed' },
          { value: 'PROBATION', label: 'Probation' },
          { value: 'NOTICE_PERIOD', label: 'Notice Period' },
          { value: 'RESIGNED', label: 'Resigned' },
          { value: 'TERMINATED', label: 'Terminated' },
        ],
      },
      {
        key: 'gender',
        label: 'Gender',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Genders' },
          { value: 'Male', label: 'Male' },
          { value: 'Female', label: 'Female' },
          { value: 'Other', label: 'Other' },
        ],
      },
      {
        key: 'viewMode',
        label: 'Report Layout',
        kind: 'select',
        defaultValue: 'detailed',
        options: [
          { value: 'detailed', label: 'Detailed Grouped List' },
          { value: 'summary', label: 'Company Summary Only' },
        ],
      },
      {
        key: 'search',
        label: 'Search (optional)',
        kind: 'search',
        wide: true,
        placeholder: 'Emp ID, Name, CNIC, Mobile...',
      },
      { key: 'showKpi', label: 'Show KPI summary cards?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include institutional sign-off block?', kind: 'yesno', defaultYes: true },
    ],
  },

  // ---- Security & audit ----
  {
    id: 'roles-permissions-audit',
    category: 'security',
    title: 'Roles & Permissions Audit Matrix',
    description: 'Who can do what in the system across modules and roles.',
    formCode: 'SEC-AUD-01',
    viewKey: 'reports-crystal-roles',
    params: [
      { key: 'role', label: 'Security Role', kind: 'role', valueMode: 'code' },
      { key: 'department', label: 'Department', kind: 'department', valueMode: 'name' },
      {
        key: 'search',
        label: 'Search User / Email / Code',
        kind: 'search',
        wide: true,
        placeholder: 'e.g. C-10007, email, role name...',
        help: 'Optional text filter across user accounts',
      },
      { key: 'showKpi', label: 'Show KPI summary cards?', kind: 'yesno', defaultYes: true },
      { key: 'showLegend', label: 'Show CRUD permission badge legend?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include audit sign-off block?', kind: 'yesno', defaultYes: true },
      { key: 'showWatermark', label: 'Show confidential watermark?', kind: 'yesno', defaultYes: true },
    ],
  },
  {
    id: 'user-login-audit',
    category: 'security',
    title: 'User Login Audit Register',
    description: 'User logins with IP address, authentication status and device details.',
    formCode: 'SEC-LOG-01',
    viewKey: 'reports-crystal-logins',
    params: [
      {
        key: 'datePreset',
        label: 'Date Range',
        kind: 'datePreset',
        defaultValue: '30D',
        wide: true,
        options: [
          { value: 'TODAY', label: 'Today' },
          { value: '7D', label: 'Last 7 Days' },
          { value: '30D', label: 'Last 30 Days' },
          { value: 'ALL', label: 'All Records' },
          { value: 'CUSTOM', label: 'Custom' },
        ],
      },
      {
        key: 'status',
        label: 'Login Status',
        kind: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'All Statuses (Success & Failed)' },
          { value: 'SUCCESS', label: 'Success Logins Only' },
          { value: 'FAILED', label: 'Failed Attempts Only' },
          { value: 'LOCKED', label: 'Account Lockouts Only' },
          { value: 'PASSWORD_RESET', label: 'Password Resets Only' },
        ],
      },
      { key: 'userId', label: 'System Account', kind: 'user' },
      {
        key: 'search',
        label: 'Search User / IP / Device',
        kind: 'search',
        wide: true,
        placeholder: 'e.g. email, IP address, Chrome...',
        help: 'Optional text filter across audit logs',
      },
      { key: 'showKpi', label: 'Show KPI summary cards?', kind: 'yesno', defaultYes: true },
      { key: 'showSignatures', label: 'Include audit sign-off block?', kind: 'yesno', defaultYes: true },
      { key: 'showWatermark', label: 'Show confidential watermark?', kind: 'yesno', defaultYes: true },
    ],
  },
];

export function mapDatasetToReportCategory(dataset?: string | null): ReportCategoryKey {
  switch ((dataset || '').toLowerCase()) {
    case 'payroll':
      return 'payroll';
    case 'attendance':
      return 'attendance';
    case 'leaves':
      return 'leaves';
    case 'loans':
      return 'loans';
    case 'employees':
    case 'training':
    case 'org':
    default:
      return 'workforce';
  }
}

export function mapDatasetToViewKey(dataset?: string | null): string {
  switch ((dataset || '').toLowerCase()) {
    case 'payroll':
      return 'reports-payroll';
    case 'attendance':
      return 'reports-attendance';
    case 'leaves':
      return 'reports-leaves';
    case 'loans':
      return 'reports-loans';
    case 'training':
      return 'reports-training';
    case 'employees':
    default:
      return 'reports-workforce';
  }
}

export function savedReportToReportDef(report: SavedReportConfig): ReportDef {
  return {
    id: `custom:${report.id}`,
    customReportId: report.id,
    customDataset: report.dataset,
    category: mapDatasetToReportCategory(report.dataset),
    title: report.reportName,
    description:
      report.description ||
      `Tabular ${report.dataset} register (${report.selectedColumns?.length || 0} columns) with Excel, PDF & print export.`,
    badgeLabel: `${String(report.dataset || 'custom').toUpperCase()} • ${report.selectedColumns?.length || 0} Cols`,
    viewKey: mapDatasetToViewKey(report.dataset),
    params: [
      {
        key: 'datePreset',
        label: '1. Date Period',
        kind: 'datePreset',
        defaultValue: report.dateRangeConfig?.preset || 'ALL',
        wide: true,
        options: [
          { value: 'ALL', label: 'All Records' },
          { value: 'TODAY', label: 'Today' },
          { value: 'YESTERDAY', label: 'Yesterday' },
          { value: 'THIS_MONTH', label: 'This Month' },
          { value: 'LAST_MONTH', label: 'Last Month' },
          { value: 'CUSTOM', label: 'Custom' },
        ],
      },
      {
        key: 'companies',
        label: '2. Company Scope',
        kind: 'companiesMulti',
        wide: true,
        help: 'Leave unselected to include all operating entities.',
      },
      {
        key: 'departments',
        label: '3. Department Scope',
        kind: 'departmentsMulti',
        wide: true,
        help: 'Leave empty to include all departments.',
      },
      {
        key: 'employee',
        label: '4. Specific Employee (optional)',
        kind: 'employee',
        wide: true,
        help: 'Leave blank to include all matching records.',
      },
    ],
  };
}

export function getReport(id: string | null | undefined): ReportDef | undefined {
  return REPORTS.find((r) => r.id === id);
}

export const FILTER_WINDOW_NAME = 'hrms-report-filter';
export const VIEWER_WINDOW_NAME = 'hrms-report-viewer';

export function getReportWindowName(kind: 'filter' | 'viewer', reportId: string): string {
  const base = kind === 'filter' ? FILTER_WINDOW_NAME : VIEWER_WINDOW_NAME;
  const safeId = String(reportId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return safeId ? `${base}-${safeId}` : base;
}

function getWindowCascadeOffset(reportId: string): number {
  let hash = 0;
  const key = String(reportId || '');
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return (hash % 5) * 28;
}

export function buildFilterWindowUrl(origin: string, reportId: string): string {
  return `${origin}/?rw=filter&report=${encodeURIComponent(reportId)}`;
}

export function buildViewerWindowUrl(
  origin: string,
  reportId: string,
  values: Record<string, string>
): string {
  const q = new URLSearchParams({ rw: 'view', report: reportId });
  Object.entries(values).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v) !== '') q.set(k, String(v));
  });
  return `${origin}/?${q.toString()}`;
}

export function estimateFilterWindowHeight(report: ReportDef | undefined): number {
  if (!report) return 380;
  let height = 240;
  let halfCols = 0;

  for (const p of report.params) {
    if (p.kind === 'yesno') {
      height += 34;
    } else if (
      p.wide ||
      p.kind === 'employee' ||
      p.kind === 'datePreset' ||
      p.kind === 'companiesMulti' ||
      p.kind === 'departmentsMulti' ||
      p.kind === 'search'
    ) {
      if (halfCols > 0) {
        height += 58;
        halfCols = 0;
      }
      if (p.kind === 'datePreset') height += 84;
      else if (p.kind === 'companiesMulti' || p.kind === 'departmentsMulti') height += 84;
      else height += p.help ? 72 : 58;
    } else {
      halfCols += 1;
      if (halfCols === 2) {
        height += 60;
        halfCols = 0;
      }
    }
  }
  if (halfCols > 0) height += 60;
  return Math.max(300, Math.min(height, 780));
}

/** Opens the filter window on the left of the screen. Returns false if the browser blocked the pop-up. */
export function openFilterWindow(reportId: string, reportDef?: ReportDef): boolean {
  const report = reportDef || getReport(reportId);
  const width = 540;
  const estimated = estimateFilterWindowHeight(report);
  const height = Math.max(300, Math.min(estimated, window.screen.availHeight - 60));
  const offset = getWindowCascadeOffset(reportId);
  const left = 20 + offset;
  const top = Math.min(40 + offset, Math.max(40, window.screen.availHeight - height - 20));
  const url = buildFilterWindowUrl(window.location.origin, reportId);
  const win = window.open(
    url,
    getReportWindowName('filter', reportId),
    `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`
  );
  if (!win) return false;
  win.focus();
  return true;
}

/** Opens (or refreshes) this report's own viewer window without replacing other open reports. */
export function openViewerWindow(reportId: string, values: Record<string, string>): boolean {
  const offset = getWindowCascadeOffset(reportId);
  const left = Math.min(580 + offset, Math.max(120, window.screen.availWidth - 720));
  const top = 40 + offset;
  const width = Math.max(700, window.screen.availWidth - left - 20);
  const height = Math.max(520, window.screen.availHeight - top - 40);
  const url = buildViewerWindowUrl(window.location.origin, reportId, values);
  const win = window.open(
    url,
    getReportWindowName('viewer', reportId),
    `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`
  );
  if (!win) return false;
  win.focus();
  return true;
}
