import { computeEntitlementSummary, roundLeaveDays } from './leaveBalanceCalculations.ts';

export interface LeaveApplicationReportInput {
  id: string;
  applicationNumber: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  companyId?: string | null;
  companyName?: string | null;
  departmentId?: string | null;
  departmentName?: string | null;
  designationName?: string | null;
  locationName?: string | null;
  leaveTypeId: string;
  leaveTypeCode: string;
  leaveTypeName: string;
  paidOrUnpaid?: string | null;
  leaveYearId?: string | null;
  leaveYearCode?: string | null;
  fromDate: string;
  toDate: string;
  totalCalendarDays?: number | string | null;
  workingDaysDeducted?: number | string | null;
  isHalfDay?: boolean | null;
  halfDayType?: string | null;
  isHourly?: boolean | null;
  requestedHours?: number | string | null;
  reason?: string | null;
  status: string;
  approvedAt?: string | Date | null;
  approvalRemarks?: string | null;
  rejectionReason?: string | null;
  submittedAt?: string | Date | null;
}

export interface LeaveApplicationDayInput {
  applicationId: string;
  leaveDate: string;
  leaveUnits: number | string;
  isCounted: boolean;
}

export interface LeaveTypeMasterInput {
  id: string;
  leaveCode: string;
  leaveName: string;
  paidOrUnpaid?: string | null;
  annualQuota?: number | string | null;
  colorCode?: string | null;
}

export interface LeaveEntitlementReportInput {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  companyId?: string | null;
  companyName?: string | null;
  departmentId?: string | null;
  departmentName?: string | null;
  designationName?: string | null;
  locationName?: string | null;
  leaveYearId: string;
  leaveYearCode?: string | null;
  leaveYearName?: string | null;
  leaveTypeId: string;
  leaveTypeCode: string;
  leaveTypeName: string;
  paidOrUnpaid?: string | null;
  entitledDays?: number | string | null;
  openingBalance?: number | string | null;
  carriedForward?: number | string | null;
  accrued?: number | string | null;
  adjustment?: number | string | null;
  consumed?: number | string | null;
  pendingApproval?: number | string | null;
  encashed?: number | string | null;
  expired?: number | string | null;
  closingBalance?: number | string | null;
  status?: string | null;
}

export function normalizeDepartmentName(name?: string | null): string {
  const clean = String(name || '').trim();
  return clean || 'Unassigned';
}

export function normalizeLeaveStatusBucket(
  status?: string | null
): 'APPROVED' | 'PENDING' | 'REJECTED_CANCELLED' | 'OTHER' {
  const s = String(status || '').trim().toUpperCase();
  if (s === 'APPROVED' || s === 'PARTIALLY_APPROVED') return 'APPROVED';
  if (s === 'PENDING' || s === 'PENDING_APPROVAL' || s === 'SUBMITTED') return 'PENDING';
  if (s === 'REJECTED' || s === 'CANCELLED' || s === 'WITHDRAWN') return 'REJECTED_CANCELLED';
  return 'OTHER';
}

export function formatLeaveStatusLabel(status?: string | null): string {
  const s = String(status || '').trim().toUpperCase();
  const map: Record<string, string> = {
    APPROVED: 'Approved',
    PARTIALLY_APPROVED: 'Partially Approved',
    PENDING_APPROVAL: 'Pending Approval',
    PENDING: 'Pending',
    SUBMITTED: 'Submitted',
    DRAFT: 'Draft',
    REJECTED: 'Rejected',
    CANCELLED: 'Cancelled',
    WITHDRAWN: 'Withdrawn',
  };
  return map[s] || s || '—';
}

export function formatShortDate(val?: string | Date | null): string {
  if (!val) return '';
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  const clean = String(val).trim();
  const m = clean.match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : clean.slice(0, 10);
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function formatMonthLabel(ym: string): string {
  const m = String(ym || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return ym;
  const idx = Number(m[2]) - 1;
  return idx >= 0 && idx < 12 ? `${MONTH_NAMES[idx]} ${m[1]}` : ym;
}

export function enumerateMonthsInRange(fromDate: string, toDate: string): string[] {
  const start = formatShortDate(fromDate);
  const end = formatShortDate(toDate);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) return [];
  const [sy, sm] = start.split('-').map(Number);
  const [ey, em] = end.split('-').map(Number);
  const out: string[] = [];
  let y = sy;
  let m = sm;
  let guard = 0;
  while ((y < ey || (y === ey && m <= em)) && guard < 120) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    guard += 1;
  }
  return out;
}

function getDateOverlapDays(
  appFrom: string,
  appTo: string,
  rangeFrom: string,
  rangeTo: string
): number {
  const s = appFrom > rangeFrom ? appFrom : rangeFrom;
  const e = appTo < rangeTo ? appTo : rangeTo;
  if (e < s) return 0;
  const [sy, sm, sd] = s.split('-').map(Number);
  const [ey, em, ed] = e.split('-').map(Number);
  const ms = Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd);
  return Math.floor(ms / 86400000) + 1;
}

/**
 * Splits a leave application's deducted days across calendar months within [fromDate, toDate].
 * Uses itemized leave_application_days rows when present for exact day-level accuracy;
 * otherwise allocates workingDaysDeducted proportionally by calendar overlap days.
 */
export function allocateApplicationDaysByMonth(
  app: LeaveApplicationReportInput,
  itemizedDays: LeaveApplicationDayInput[] | undefined,
  fromDate: string,
  toDate: string
): Map<string, number> {
  const map = new Map<string, number>();
  const rFrom = formatShortDate(fromDate);
  const rTo = formatShortDate(toDate);

  if (itemizedDays && itemizedDays.length > 0) {
    for (const d of itemizedDays) {
      if (!d.isCounted) continue;
      const dateStr = formatShortDate(d.leaveDate);
      if (dateStr < rFrom || dateStr > rTo) continue;
      const ym = dateStr.slice(0, 7);
      const units = roundLeaveDays(d.leaveUnits);
      if (units <= 0) continue;
      map.set(ym, roundLeaveDays((map.get(ym) || 0) + units));
    }
    return map;
  }

  const aFrom = formatShortDate(app.fromDate);
  const aTo = formatShortDate(app.toDate);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(aFrom) || !/^\d{4}-\d{2}-\d{2}$/.test(aTo)) return map;

  const totalUnits = Math.max(0, roundLeaveDays(app.workingDaysDeducted ?? app.totalCalendarDays ?? 0));
  if (totalUnits === 0) return map;

  const totalSpan = Math.max(1, getDateOverlapDays(aFrom, aTo, aFrom, aTo));
  const months = enumerateMonthsInRange(aFrom > rFrom ? aFrom : rFrom, aTo < rTo ? aTo : rTo);

  for (const ym of months) {
    const [y, m] = ym.split('-').map(Number);
    const monthStart = `${ym}-01`;
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const monthEnd = `${ym}-${String(lastDay).padStart(2, '0')}`;
    const overlap = getDateOverlapDays(aFrom, aTo, monthStart, monthEnd);
    if (overlap > 0) {
      const share = roundLeaveDays((totalUnits * overlap) / totalSpan);
      if (share > 0) {
        map.set(ym, roundLeaveDays((map.get(ym) || 0) + share));
      }
    }
  }

  return map;
}

/**
 * Resolves a single employee by UUID or human-readable employee code without
 * ever falling back to a different employee when an explicit selector was supplied.
 */
export function resolveLeaveReportEmployee<T extends { id: string; employeeId: string }>(
  employeeList: T[],
  requestedSelector?: string | null
): { employee: T | null; notFound: boolean } {
  const clean = String(requestedSelector ?? '').trim().toLowerCase();
  if (!clean) {
    return { employee: null, notFound: false };
  }
  const byUuid = employeeList.find((e) => String(e.id || '').trim().toLowerCase() === clean);
  if (byUuid) return { employee: byUuid, notFound: false };
  const byCode = employeeList.find((e) => String(e.employeeId || '').trim().toLowerCase() === clean);
  if (byCode) return { employee: byCode, notFound: false };
  return { employee: null, notFound: true };
}

// ==========================================
// 1. EMPLOYEE-WISE LEAVE HISTORY (HR-LVH-01)
// ==========================================
export interface EmployeeLeaveHistoryRow {
  srNo: number;
  applicationNumber: string;
  employeeCode: string;
  employeeName: string;
  departmentName: string;
  designationName: string;
  leaveTypeCode: string;
  leaveTypeName: string;
  paidOrUnpaid: string;
  fromDate: string;
  toDate: string;
  calendarDays: number;
  deductedDays: number;
  durationType: string;
  status: string;
  statusLabel: string;
  approvedDate: string;
  reason: string;
}

export interface EmployeeLeaveHistoryEmployeeSummary {
  employeeCode: string;
  employeeName: string;
  departmentName: string;
  totalApplications: number;
  approvedDays: number;
  pendingDays: number;
  rejectedCancelledDays: number;
  paidDays: number;
  unpaidDays: number;
}

export interface EmployeeLeaveHistorySummary {
  totalEmployees: number;
  totalApplications: number;
  approvedApplications: number;
  pendingApplications: number;
  rejectedCancelledApplications: number;
  approvedDays: number;
  pendingDays: number;
  rejectedCancelledDays: number;
  paidDays: number;
  unpaidDays: number;
}

export function buildEmployeeLeaveHistoryReport(applications: LeaveApplicationReportInput[]): {
  rows: EmployeeLeaveHistoryRow[];
  employeeSummaries: EmployeeLeaveHistoryEmployeeSummary[];
  summary: EmployeeLeaveHistorySummary;
} {
  const sorted = [...applications].sort((a, b) => {
    const empCmp = String(a.employeeCode || '').localeCompare(String(b.employeeCode || ''));
    if (empCmp !== 0) return empCmp;
    return formatShortDate(b.fromDate).localeCompare(formatShortDate(a.fromDate));
  });

  const empMap = new Map<string, EmployeeLeaveHistoryEmployeeSummary>();
  const summary: EmployeeLeaveHistorySummary = {
    totalEmployees: 0,
    totalApplications: sorted.length,
    approvedApplications: 0,
    pendingApplications: 0,
    rejectedCancelledApplications: 0,
    approvedDays: 0,
    pendingDays: 0,
    rejectedCancelledDays: 0,
    paidDays: 0,
    unpaidDays: 0,
  };

  const rows: EmployeeLeaveHistoryRow[] = sorted.map((app, idx) => {
    const deductedDays = Math.max(0, roundLeaveDays(app.workingDaysDeducted ?? app.totalCalendarDays ?? 0));
    const calendarDays = Math.max(0, Math.round(Number(app.totalCalendarDays ?? deductedDays ?? 0)));
    const paidOrUnpaid = String(app.paidOrUnpaid || 'PAID').toUpperCase() === 'UNPAID' ? 'UNPAID' : 'PAID';
    const bucket = normalizeLeaveStatusBucket(app.status);
    const deptName = normalizeDepartmentName(app.departmentName);

    let empSum = empMap.get(app.employeeCode);
    if (!empSum) {
      empSum = {
        employeeCode: app.employeeCode,
        employeeName: app.employeeName,
        departmentName: deptName,
        totalApplications: 0,
        approvedDays: 0,
        pendingDays: 0,
        rejectedCancelledDays: 0,
        paidDays: 0,
        unpaidDays: 0,
      };
      empMap.set(app.employeeCode, empSum);
    }
    empSum.totalApplications += 1;

    if (bucket === 'APPROVED') {
      summary.approvedApplications += 1;
      summary.approvedDays = roundLeaveDays(summary.approvedDays + deductedDays);
      empSum.approvedDays = roundLeaveDays(empSum.approvedDays + deductedDays);
      if (paidOrUnpaid === 'PAID') {
        summary.paidDays = roundLeaveDays(summary.paidDays + deductedDays);
        empSum.paidDays = roundLeaveDays(empSum.paidDays + deductedDays);
      } else {
        summary.unpaidDays = roundLeaveDays(summary.unpaidDays + deductedDays);
        empSum.unpaidDays = roundLeaveDays(empSum.unpaidDays + deductedDays);
      }
    } else if (bucket === 'PENDING') {
      summary.pendingApplications += 1;
      summary.pendingDays = roundLeaveDays(summary.pendingDays + deductedDays);
      empSum.pendingDays = roundLeaveDays(empSum.pendingDays + deductedDays);
    } else if (bucket === 'REJECTED_CANCELLED') {
      summary.rejectedCancelledApplications += 1;
      summary.rejectedCancelledDays = roundLeaveDays(summary.rejectedCancelledDays + deductedDays);
      empSum.rejectedCancelledDays = roundLeaveDays(empSum.rejectedCancelledDays + deductedDays);
    }

    const durationType = app.isHourly
      ? `Hourly (${roundLeaveDays(app.requestedHours)}h)`
      : app.isHalfDay
      ? app.halfDayType === 'FIRST_HALF'
        ? 'Half Day (1st)'
        : app.halfDayType === 'SECOND_HALF'
        ? 'Half Day (2nd)'
        : 'Half Day'
      : 'Full Day';

    return {
      srNo: idx + 1,
      applicationNumber: app.applicationNumber,
      employeeCode: app.employeeCode,
      employeeName: app.employeeName,
      departmentName: deptName,
      designationName: String(app.designationName || '—'),
      leaveTypeCode: app.leaveTypeCode,
      leaveTypeName: app.leaveTypeName,
      paidOrUnpaid,
      fromDate: formatShortDate(app.fromDate),
      toDate: formatShortDate(app.toDate),
      calendarDays,
      deductedDays,
      durationType,
      status: String(app.status || '').toUpperCase(),
      statusLabel: formatLeaveStatusLabel(app.status),
      approvedDate: formatShortDate(app.approvedAt),
      reason: String(app.reason || '').trim(),
    };
  });

  const employeeSummaries = Array.from(empMap.values()).sort((a, b) =>
    a.employeeCode.localeCompare(b.employeeCode)
  );
  summary.totalEmployees = employeeSummaries.length;

  return { rows, employeeSummaries, summary };
}

// ==========================================
// 2. MONTHLY LEAVE SUMMARY (HR-MLV-01)
// ==========================================
export interface MonthlyLeaveSummaryRow {
  srNo: number;
  monthKey: string;
  monthLabel: string;
  applicationsCount: number;
  uniqueEmployees: number;
  approvedDays: number;
  pendingDays: number;
  rejectedCancelledDays: number;
  paidDays: number;
  unpaidDays: number;
  byType: Record<string, number>;
}

export interface MonthlyLeaveSummaryTotals {
  totalMonths: number;
  totalApplications: number;
  totalApprovedDays: number;
  totalPendingDays: number;
  totalRejectedCancelledDays: number;
  totalPaidDays: number;
  totalUnpaidDays: number;
  byType: Record<string, number>;
}

export function buildMonthlyLeaveSummaryReport(
  applications: LeaveApplicationReportInput[],
  daysByAppId: Map<string, LeaveApplicationDayInput[]>,
  fromDate: string,
  toDate: string
): {
  typeCodes: string[];
  rows: MonthlyLeaveSummaryRow[];
  totals: MonthlyLeaveSummaryTotals;
} {
  const monthKeys = enumerateMonthsInRange(fromDate, toDate);
  const typeCodeSet = new Set<string>();

  type Acc = {
    appIds: Set<string>;
    empIds: Set<string>;
    approvedDays: number;
    pendingDays: number;
    rejectedCancelledDays: number;
    paidDays: number;
    unpaidDays: number;
    byType: Record<string, number>;
  };

  const monthMap = new Map<string, Acc>();
  for (const mk of monthKeys) {
    monthMap.set(mk, {
      appIds: new Set(),
      empIds: new Set(),
      approvedDays: 0,
      pendingDays: 0,
      rejectedCancelledDays: 0,
      paidDays: 0,
      unpaidDays: 0,
      byType: {},
    });
  }

  for (const app of applications) {
    const shares = allocateApplicationDaysByMonth(app, daysByAppId.get(app.id), fromDate, toDate);
    if (shares.size === 0) continue;

    const bucket = normalizeLeaveStatusBucket(app.status);
    const paidOrUnpaid = String(app.paidOrUnpaid || 'PAID').toUpperCase() === 'UNPAID' ? 'UNPAID' : 'PAID';
    const typeCode = String(app.leaveTypeCode || 'OTHER').toUpperCase();
    if (bucket === 'APPROVED') typeCodeSet.add(typeCode);

    for (const [ym, days] of shares.entries()) {
      let acc = monthMap.get(ym);
      if (!acc) {
        acc = {
          appIds: new Set(),
          empIds: new Set(),
          approvedDays: 0,
          pendingDays: 0,
          rejectedCancelledDays: 0,
          paidDays: 0,
          unpaidDays: 0,
          byType: {},
        };
        monthMap.set(ym, acc);
      }
      acc.appIds.add(app.id);
      acc.empIds.add(app.employeeId);

      if (bucket === 'APPROVED') {
        acc.approvedDays = roundLeaveDays(acc.approvedDays + days);
        acc.byType[typeCode] = roundLeaveDays((acc.byType[typeCode] || 0) + days);
        if (paidOrUnpaid === 'PAID') {
          acc.paidDays = roundLeaveDays(acc.paidDays + days);
        } else {
          acc.unpaidDays = roundLeaveDays(acc.unpaidDays + days);
        }
      } else if (bucket === 'PENDING') {
        acc.pendingDays = roundLeaveDays(acc.pendingDays + days);
      } else if (bucket === 'REJECTED_CANCELLED') {
        acc.rejectedCancelledDays = roundLeaveDays(acc.rejectedCancelledDays + days);
      }
    }
  }

  const typeCodes = Array.from(typeCodeSet).sort();
  const orderedKeys = Array.from(monthMap.keys()).sort();

  const totals: MonthlyLeaveSummaryTotals = {
    totalMonths: orderedKeys.length,
    totalApplications: 0,
    totalApprovedDays: 0,
    totalPendingDays: 0,
    totalRejectedCancelledDays: 0,
    totalPaidDays: 0,
    totalUnpaidDays: 0,
    byType: {},
  };

  const rows: MonthlyLeaveSummaryRow[] = orderedKeys.map((mk, idx) => {
    const acc = monthMap.get(mk)!;
    totals.totalApplications += acc.appIds.size;
    totals.totalApprovedDays = roundLeaveDays(totals.totalApprovedDays + acc.approvedDays);
    totals.totalPendingDays = roundLeaveDays(totals.totalPendingDays + acc.pendingDays);
    totals.totalRejectedCancelledDays = roundLeaveDays(
      totals.totalRejectedCancelledDays + acc.rejectedCancelledDays
    );
    totals.totalPaidDays = roundLeaveDays(totals.totalPaidDays + acc.paidDays);
    totals.totalUnpaidDays = roundLeaveDays(totals.totalUnpaidDays + acc.unpaidDays);

    for (const tc of typeCodes) {
      const val = acc.byType[tc] || 0;
      totals.byType[tc] = roundLeaveDays((totals.byType[tc] || 0) + val);
    }

    return {
      srNo: idx + 1,
      monthKey: mk,
      monthLabel: formatMonthLabel(mk),
      applicationsCount: acc.appIds.size,
      uniqueEmployees: acc.empIds.size,
      approvedDays: acc.approvedDays,
      pendingDays: acc.pendingDays,
      rejectedCancelledDays: acc.rejectedCancelledDays,
      paidDays: acc.paidDays,
      unpaidDays: acc.unpaidDays,
      byType: acc.byType,
    };
  });

  return { typeCodes, rows, totals };
}

// ==========================================
// 3. DEPARTMENT-WISE LEAVE SUMMARY (HR-DLV-01)
// ==========================================
export interface DepartmentLeaveSummaryRow {
  srNo: number;
  departmentName: string;
  headcount: number;
  employeesOnLeave: number;
  applicationsCount: number;
  approvedDays: number;
  pendingDays: number;
  rejectedCancelledDays: number;
  paidDays: number;
  unpaidDays: number;
  avgDaysPerEmployee: number;
  sharePercent: number;
}

export interface DepartmentLeaveSummaryTotals {
  totalDepartments: number;
  totalHeadcount: number;
  totalEmployeesOnLeave: number;
  totalApplications: number;
  totalApprovedDays: number;
  totalPendingDays: number;
  totalRejectedCancelledDays: number;
  totalPaidDays: number;
  totalUnpaidDays: number;
  avgDaysPerEmployee: number;
}

export function buildDepartmentLeaveSummaryReport(
  applications: LeaveApplicationReportInput[],
  headcountByDepartment: Map<string, number>
): { rows: DepartmentLeaveSummaryRow[]; totals: DepartmentLeaveSummaryTotals } {
  type Acc = {
    departmentName: string;
    empIds: Set<string>;
    applicationsCount: number;
    approvedDays: number;
    pendingDays: number;
    rejectedCancelledDays: number;
    paidDays: number;
    unpaidDays: number;
  };

  const deptMap = new Map<string, Acc>();
  const ensure = (name: string): Acc => {
    const clean = normalizeDepartmentName(name);
    let acc = deptMap.get(clean);
    if (!acc) {
      acc = {
        departmentName: clean,
        empIds: new Set(),
        applicationsCount: 0,
        approvedDays: 0,
        pendingDays: 0,
        rejectedCancelledDays: 0,
        paidDays: 0,
        unpaidDays: 0,
      };
      deptMap.set(clean, acc);
    }
    return acc;
  };

  for (const [deptName] of headcountByDepartment.entries()) {
    ensure(deptName);
  }

  let totalApprovedAll = 0;

  for (const app of applications) {
    const acc = ensure(normalizeDepartmentName(app.departmentName));
    const days = Math.max(0, roundLeaveDays(app.workingDaysDeducted ?? app.totalCalendarDays ?? 0));
    const bucket = normalizeLeaveStatusBucket(app.status);
    const paidOrUnpaid = String(app.paidOrUnpaid || 'PAID').toUpperCase() === 'UNPAID' ? 'UNPAID' : 'PAID';

    acc.applicationsCount += 1;
    acc.empIds.add(app.employeeId);

    if (bucket === 'APPROVED') {
      acc.approvedDays = roundLeaveDays(acc.approvedDays + days);
      totalApprovedAll = roundLeaveDays(totalApprovedAll + days);
      if (paidOrUnpaid === 'PAID') acc.paidDays = roundLeaveDays(acc.paidDays + days);
      else acc.unpaidDays = roundLeaveDays(acc.unpaidDays + days);
    } else if (bucket === 'PENDING') {
      acc.pendingDays = roundLeaveDays(acc.pendingDays + days);
    } else if (bucket === 'REJECTED_CANCELLED') {
      acc.rejectedCancelledDays = roundLeaveDays(acc.rejectedCancelledDays + days);
    }
  }

  const ordered = Array.from(deptMap.values()).sort((a, b) => {
    if (b.approvedDays !== a.approvedDays) return b.approvedDays - a.approvedDays;
    return a.departmentName.localeCompare(b.departmentName);
  });

  const totals: DepartmentLeaveSummaryTotals = {
    totalDepartments: ordered.length,
    totalHeadcount: 0,
    totalEmployeesOnLeave: 0,
    totalApplications: 0,
    totalApprovedDays: 0,
    totalPendingDays: 0,
    totalRejectedCancelledDays: 0,
    totalPaidDays: 0,
    totalUnpaidDays: 0,
    avgDaysPerEmployee: 0,
  };

  const rows: DepartmentLeaveSummaryRow[] = ordered.map((acc, idx) => {
    const headcount = Math.max(0, headcountByDepartment.get(acc.departmentName) || 0);
    const avgDaysPerEmployee =
      headcount > 0 ? Math.round((acc.approvedDays / headcount) * 100) / 100 : 0;
    const sharePercent =
      totalApprovedAll > 0 ? Math.round((acc.approvedDays / totalApprovedAll) * 1000) / 10 : 0;

    totals.totalHeadcount += headcount;
    totals.totalEmployeesOnLeave += acc.empIds.size;
    totals.totalApplications += acc.applicationsCount;
    totals.totalApprovedDays = roundLeaveDays(totals.totalApprovedDays + acc.approvedDays);
    totals.totalPendingDays = roundLeaveDays(totals.totalPendingDays + acc.pendingDays);
    totals.totalRejectedCancelledDays = roundLeaveDays(
      totals.totalRejectedCancelledDays + acc.rejectedCancelledDays
    );
    totals.totalPaidDays = roundLeaveDays(totals.totalPaidDays + acc.paidDays);
    totals.totalUnpaidDays = roundLeaveDays(totals.totalUnpaidDays + acc.unpaidDays);

    return {
      srNo: idx + 1,
      departmentName: acc.departmentName,
      headcount,
      employeesOnLeave: acc.empIds.size,
      applicationsCount: acc.applicationsCount,
      approvedDays: acc.approvedDays,
      pendingDays: acc.pendingDays,
      rejectedCancelledDays: acc.rejectedCancelledDays,
      paidDays: acc.paidDays,
      unpaidDays: acc.unpaidDays,
      avgDaysPerEmployee,
      sharePercent,
    };
  });

  totals.avgDaysPerEmployee =
    totals.totalHeadcount > 0
      ? Math.round((totals.totalApprovedDays / totals.totalHeadcount) * 100) / 100
      : 0;

  return { rows, totals };
}

// ==========================================
// 4. LEAVE TYPE-WISE SUMMARY (HR-TLV-01)
// ==========================================
export interface LeaveTypeSummaryRow {
  srNo: number;
  leaveTypeCode: string;
  leaveTypeName: string;
  paidOrUnpaid: string;
  annualQuota: number;
  uniqueEmployees: number;
  applicationsCount: number;
  approvedDays: number;
  pendingDays: number;
  rejectedCancelledDays: number;
  avgDaysPerApplication: number;
  sharePercent: number;
}

export interface LeaveTypeSummaryTotals {
  totalLeaveTypes: number;
  totalApplications: number;
  totalApprovedDays: number;
  totalPendingDays: number;
  totalRejectedCancelledDays: number;
  totalPaidDays: number;
  totalUnpaidDays: number;
}

export function buildLeaveTypeSummaryReport(
  applications: LeaveApplicationReportInput[],
  leaveTypesMaster: LeaveTypeMasterInput[]
): { rows: LeaveTypeSummaryRow[]; totals: LeaveTypeSummaryTotals } {
  type Acc = {
    leaveTypeCode: string;
    leaveTypeName: string;
    paidOrUnpaid: string;
    annualQuota: number;
    empIds: Set<string>;
    applicationsCount: number;
    approvedCount: number;
    approvedDays: number;
    pendingDays: number;
    rejectedCancelledDays: number;
  };

  const map = new Map<string, Acc>();
  const ensure = (
    code: string,
    name: string,
    paidOrUnpaid?: string | null,
    annualQuota?: number | string | null
  ): Acc => {
    const key = String(code || 'OTHER').trim().toUpperCase();
    let acc = map.get(key);
    if (!acc) {
      acc = {
        leaveTypeCode: key,
        leaveTypeName: String(name || key),
        paidOrUnpaid: String(paidOrUnpaid || 'PAID').toUpperCase() === 'UNPAID' ? 'UNPAID' : 'PAID',
        annualQuota: roundLeaveDays(annualQuota ?? 0),
        empIds: new Set(),
        applicationsCount: 0,
        approvedCount: 0,
        approvedDays: 0,
        pendingDays: 0,
        rejectedCancelledDays: 0,
      };
      map.set(key, acc);
    }
    return acc;
  };

  for (const lt of leaveTypesMaster) {
    ensure(lt.leaveCode, lt.leaveName, lt.paidOrUnpaid, lt.annualQuota);
  }

  let totalApprovedAll = 0;

  for (const app of applications) {
    const acc = ensure(app.leaveTypeCode, app.leaveTypeName, app.paidOrUnpaid, 0);
    const days = Math.max(0, roundLeaveDays(app.workingDaysDeducted ?? app.totalCalendarDays ?? 0));
    const bucket = normalizeLeaveStatusBucket(app.status);

    acc.applicationsCount += 1;
    acc.empIds.add(app.employeeId);

    if (bucket === 'APPROVED') {
      acc.approvedCount += 1;
      acc.approvedDays = roundLeaveDays(acc.approvedDays + days);
      totalApprovedAll = roundLeaveDays(totalApprovedAll + days);
    } else if (bucket === 'PENDING') {
      acc.pendingDays = roundLeaveDays(acc.pendingDays + days);
    } else if (bucket === 'REJECTED_CANCELLED') {
      acc.rejectedCancelledDays = roundLeaveDays(acc.rejectedCancelledDays + days);
    }
  }

  const ordered = Array.from(map.values()).sort((a, b) => {
    if (b.approvedDays !== a.approvedDays) return b.approvedDays - a.approvedDays;
    return a.leaveTypeCode.localeCompare(b.leaveTypeCode);
  });

  const totals: LeaveTypeSummaryTotals = {
    totalLeaveTypes: ordered.length,
    totalApplications: 0,
    totalApprovedDays: 0,
    totalPendingDays: 0,
    totalRejectedCancelledDays: 0,
    totalPaidDays: 0,
    totalUnpaidDays: 0,
  };

  const rows: LeaveTypeSummaryRow[] = ordered.map((acc, idx) => {
    totals.totalApplications += acc.applicationsCount;
    totals.totalApprovedDays = roundLeaveDays(totals.totalApprovedDays + acc.approvedDays);
    totals.totalPendingDays = roundLeaveDays(totals.totalPendingDays + acc.pendingDays);
    totals.totalRejectedCancelledDays = roundLeaveDays(
      totals.totalRejectedCancelledDays + acc.rejectedCancelledDays
    );
    if (acc.paidOrUnpaid === 'PAID') {
      totals.totalPaidDays = roundLeaveDays(totals.totalPaidDays + acc.approvedDays);
    } else {
      totals.totalUnpaidDays = roundLeaveDays(totals.totalUnpaidDays + acc.approvedDays);
    }

    const avgDaysPerApplication =
      acc.approvedCount > 0 ? Math.round((acc.approvedDays / acc.approvedCount) * 100) / 100 : 0;
    const sharePercent =
      totalApprovedAll > 0 ? Math.round((acc.approvedDays / totalApprovedAll) * 1000) / 10 : 0;

    return {
      srNo: idx + 1,
      leaveTypeCode: acc.leaveTypeCode,
      leaveTypeName: acc.leaveTypeName,
      paidOrUnpaid: acc.paidOrUnpaid,
      annualQuota: acc.annualQuota,
      uniqueEmployees: acc.empIds.size,
      applicationsCount: acc.applicationsCount,
      approvedDays: acc.approvedDays,
      pendingDays: acc.pendingDays,
      rejectedCancelledDays: acc.rejectedCancelledDays,
      avgDaysPerApplication,
      sharePercent,
    };
  });

  return { rows, totals };
}

// ==========================================
// 5. LEAVE BALANCE REPORT (HR-LBR-01)
// ==========================================
export interface LeaveBalanceRow {
  srNo: number;
  employeeCode: string;
  employeeName: string;
  departmentName: string;
  designationName: string;
  locationName: string;
  leaveYearCode: string;
  leaveTypeCode: string;
  leaveTypeName: string;
  paidOrUnpaid: string;
  openingBalance: number;
  carriedForward: number;
  accrued: number;
  adjustment: number;
  totalQuota: number;
  consumed: number;
  pendingApproval: number;
  encashed: number;
  expired: number;
  closingBalance: number;
  availableAfterPending: number;
  percentageUsed: number;
}

export interface LeaveBalanceTotals {
  totalRecords: number;
  totalEmployees: number;
  openingBalance: number;
  carriedForward: number;
  accrued: number;
  adjustment: number;
  totalQuota: number;
  consumed: number;
  pendingApproval: number;
  encashed: number;
  expired: number;
  closingBalance: number;
  availableAfterPending: number;
  utilizationPercent: number;
}

export function buildLeaveBalanceReport(
  entitlements: LeaveEntitlementReportInput[],
  options?: { onlyWithActivity?: boolean }
): { rows: LeaveBalanceRow[]; totals: LeaveBalanceTotals } {
  const onlyWithActivity = Boolean(options?.onlyWithActivity);

  const sorted = [...entitlements].sort((a, b) => {
    const ec = String(a.employeeCode || '').localeCompare(String(b.employeeCode || ''));
    if (ec !== 0) return ec;
    return String(a.leaveTypeCode || '').localeCompare(String(b.leaveTypeCode || ''));
  });

  const empSet = new Set<string>();
  const totals: LeaveBalanceTotals = {
    totalRecords: 0,
    totalEmployees: 0,
    openingBalance: 0,
    carriedForward: 0,
    accrued: 0,
    adjustment: 0,
    totalQuota: 0,
    consumed: 0,
    pendingApproval: 0,
    encashed: 0,
    expired: 0,
    closingBalance: 0,
    availableAfterPending: 0,
    utilizationPercent: 0,
  };

  const rows: LeaveBalanceRow[] = [];

  for (const item of sorted) {
    const calc = computeEntitlementSummary({
      entitledDays: item.entitledDays,
      openingBalance: item.openingBalance,
      carriedForward: item.carriedForward,
      accrued: item.accrued,
      adjustment: item.adjustment,
      consumed: item.consumed,
      pendingApproval: item.pendingApproval,
      encashed: item.encashed,
      expired: item.expired,
      closingBalance: item.closingBalance,
    });

    if (
      onlyWithActivity &&
      calc.totalQuota === 0 &&
      calc.consumed === 0 &&
      calc.pendingApproval === 0 &&
      calc.closingBalance === 0
    ) {
      continue;
    }

    empSet.add(item.employeeCode);
    totals.openingBalance = roundLeaveDays(totals.openingBalance + calc.openingBalance);
    totals.carriedForward = roundLeaveDays(totals.carriedForward + calc.carriedForward);
    totals.accrued = roundLeaveDays(totals.accrued + calc.accrued);
    totals.adjustment = roundLeaveDays(totals.adjustment + calc.adjustment);
    totals.totalQuota = roundLeaveDays(totals.totalQuota + calc.totalQuota);
    totals.consumed = roundLeaveDays(totals.consumed + calc.consumed);
    totals.pendingApproval = roundLeaveDays(totals.pendingApproval + calc.pendingApproval);
    totals.encashed = roundLeaveDays(totals.encashed + calc.encashed);
    totals.expired = roundLeaveDays(totals.expired + calc.expired);
    totals.closingBalance = roundLeaveDays(totals.closingBalance + calc.closingBalance);
    totals.availableAfterPending = roundLeaveDays(
      totals.availableAfterPending + calc.availableAfterPending
    );

    rows.push({
      srNo: rows.length + 1,
      employeeCode: item.employeeCode,
      employeeName: item.employeeName,
      departmentName: normalizeDepartmentName(item.departmentName),
      designationName: String(item.designationName || '—'),
      locationName: String(item.locationName || '—'),
      leaveYearCode: String(item.leaveYearCode || '—'),
      leaveTypeCode: item.leaveTypeCode,
      leaveTypeName: item.leaveTypeName,
      paidOrUnpaid: String(item.paidOrUnpaid || 'PAID').toUpperCase() === 'UNPAID' ? 'UNPAID' : 'PAID',
      openingBalance: calc.openingBalance,
      carriedForward: calc.carriedForward,
      accrued: calc.accrued,
      adjustment: calc.adjustment,
      totalQuota: calc.totalQuota,
      consumed: calc.consumed,
      pendingApproval: calc.pendingApproval,
      encashed: calc.encashed,
      expired: calc.expired,
      closingBalance: calc.closingBalance,
      availableAfterPending: calc.availableAfterPending,
      percentageUsed: calc.percentageUsed,
    });
  }

  totals.totalRecords = rows.length;
  totals.totalEmployees = empSet.size;
  totals.utilizationPercent =
    totals.totalQuota > 0
      ? Math.round((totals.consumed / totals.totalQuota) * 1000) / 10
      : 0;

  return { rows, totals };
}
