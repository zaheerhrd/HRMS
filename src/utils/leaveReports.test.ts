import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDepartmentLeaveSummaryReport,
  buildEmployeeLeaveHistoryReport,
  buildLeaveBalanceReport,
  buildLeaveTypeSummaryReport,
  buildMonthlyLeaveSummaryReport,
  resolveLeaveReportEmployee,
  type LeaveApplicationReportInput,
} from './leaveReports.ts';

const sampleApps: LeaveApplicationReportInput[] = [
  {
    id: 'app-1',
    applicationNumber: 'LV-2026-001',
    employeeId: 'e1',
    employeeCode: 'C-10001',
    employeeName: 'Ali Khan',
    departmentName: 'Production',
    leaveTypeId: 'lt-al',
    leaveTypeCode: 'AL',
    leaveTypeName: 'Annual Leave',
    paidOrUnpaid: 'PAID',
    fromDate: '2026-01-30',
    toDate: '2026-02-02',
    totalCalendarDays: 4,
    workingDaysDeducted: 4,
    status: 'APPROVED',
    reason: 'Family event',
  },
  {
    id: 'app-2',
    applicationNumber: 'LV-2026-002',
    employeeId: 'e2',
    employeeCode: 'C-10002',
    employeeName: 'Sara Ahmed',
    departmentName: '',
    leaveTypeId: 'lt-lwp',
    leaveTypeCode: 'LWP',
    leaveTypeName: 'Leave Without Pay',
    paidOrUnpaid: 'UNPAID',
    fromDate: '2026-02-10',
    toDate: '2026-02-11',
    totalCalendarDays: 2,
    workingDaysDeducted: 2,
    status: 'APPROVED',
    reason: 'Personal work',
  },
  {
    id: 'app-3',
    applicationNumber: 'LV-2026-003',
    employeeId: 'e1',
    employeeCode: 'C-10001',
    employeeName: 'Ali Khan',
    departmentName: 'Production',
    leaveTypeId: 'lt-cl',
    leaveTypeCode: 'CL',
    leaveTypeName: 'Casual Leave',
    paidOrUnpaid: 'PAID',
    fromDate: '2026-02-15',
    toDate: '2026-02-15',
    totalCalendarDays: 1,
    workingDaysDeducted: 0.5,
    isHalfDay: true,
    halfDayType: 'FIRST_HALF',
    status: 'PENDING_APPROVAL',
    reason: 'Clinic visit',
  },
  {
    id: 'app-4',
    applicationNumber: 'LV-2026-004',
    employeeId: 'e2',
    employeeCode: 'C-10002',
    employeeName: 'Sara Ahmed',
    departmentName: '',
    leaveTypeId: 'lt-sl',
    leaveTypeCode: 'SL',
    leaveTypeName: 'Sick Leave',
    paidOrUnpaid: 'PAID',
    fromDate: '2026-03-01',
    toDate: '2026-03-02',
    totalCalendarDays: 2,
    workingDaysDeducted: 2,
    status: 'REJECTED',
    reason: 'Unverified',
  },
];

test('buildEmployeeLeaveHistoryReport computes employee summaries and KPI totals', () => {
  const { rows, employeeSummaries, summary } = buildEmployeeLeaveHistoryReport(sampleApps);
  assert.equal(rows.length, 4);
  assert.equal(summary.totalEmployees, 2);
  assert.equal(summary.approvedDays, 6);
  assert.equal(summary.paidDays, 4);
  assert.equal(summary.unpaidDays, 2);
  assert.equal(summary.pendingDays, 0.5);
  assert.equal(summary.rejectedCancelledDays, 2);
  assert.equal(employeeSummaries[1].departmentName, 'Unassigned');
  assert.equal(rows.find((r) => r.applicationNumber === 'LV-2026-003')?.durationType, 'Half Day (1st)');
});

test('buildMonthlyLeaveSummaryReport splits cross-month applications accurately', () => {
  const { rows, totals, typeCodes } = buildMonthlyLeaveSummaryReport(
    sampleApps,
    new Map(),
    '2026-01-01',
    '2026-03-31'
  );
  assert.deepEqual(typeCodes, ['AL', 'LWP']);
  assert.equal(rows.length, 3);
  const jan = rows.find((r) => r.monthKey === '2026-01')!;
  const feb = rows.find((r) => r.monthKey === '2026-02')!;
  const mar = rows.find((r) => r.monthKey === '2026-03')!;
  assert.equal(jan.approvedDays, 2);
  assert.equal(feb.approvedDays, 4);
  assert.equal(feb.paidDays, 2);
  assert.equal(feb.unpaidDays, 2);
  assert.equal(feb.pendingDays, 0.5);
  assert.equal(mar.rejectedCancelledDays, 2);
  assert.equal(totals.totalApprovedDays, 6);
});

test('buildDepartmentLeaveSummaryReport includes Unassigned and computes averages', () => {
  const headcount = new Map([
    ['Production', 4],
    ['Human Resource', 2],
    ['Unassigned', 1],
  ]);
  const { rows, totals } = buildDepartmentLeaveSummaryReport(sampleApps, headcount);
  assert.equal(rows.length, 3);
  const prod = rows.find((r) => r.departmentName === 'Production')!;
  assert.equal(prod.approvedDays, 4);
  assert.equal(prod.avgDaysPerEmployee, 1);
  assert.equal(prod.sharePercent, 66.7);
  const unassigned = rows.find((r) => r.departmentName === 'Unassigned')!;
  assert.equal(unassigned.approvedDays, 2);
  assert.equal(totals.totalHeadcount, 7);
  assert.equal(totals.totalApprovedDays, 6);
});

test('buildLeaveTypeSummaryReport includes master types with zero usage', () => {
  const { rows, totals } = buildLeaveTypeSummaryReport(sampleApps, [
    { id: 'lt-al', leaveCode: 'AL', leaveName: 'Annual Leave', paidOrUnpaid: 'PAID', annualQuota: 14 },
    { id: 'lt-ml', leaveCode: 'ML', leaveName: 'Maternity Leave', paidOrUnpaid: 'PAID', annualQuota: 90 },
  ]);
  const ml = rows.find((r) => r.leaveTypeCode === 'ML')!;
  assert.equal(ml.applicationsCount, 0);
  assert.equal(ml.approvedDays, 0);
  assert.equal(totals.totalApprovedDays, 6);
  assert.equal(totals.totalPaidDays, 4);
  assert.equal(totals.totalUnpaidDays, 2);
});

test('buildLeaveBalanceReport uses reconciled entitlement math without double-counting', () => {
  const { rows, totals } = buildLeaveBalanceReport([
    {
      id: 'ent-1',
      employeeId: 'e1',
      employeeCode: 'C-10001',
      employeeName: 'Ali Khan',
      departmentName: 'Production',
      leaveYearId: 'y1',
      leaveYearCode: 'LY-2026',
      leaveTypeId: 'lt-al',
      leaveTypeCode: 'AL',
      leaveTypeName: 'Annual Leave',
      entitledDays: 14,
      openingBalance: 4,
      carriedForward: 2,
      accrued: 8,
      adjustment: 0,
      consumed: 5,
      pendingApproval: 1,
      encashed: 2,
      expired: 0,
      closingBalance: 7,
    },
  ]);
  assert.equal(rows[0].totalQuota, 14);
  assert.equal(rows[0].closingBalance, 7);
  assert.equal(rows[0].availableAfterPending, 6);
  assert.equal(totals.utilizationPercent, 35.7);
});

test('resolveLeaveReportEmployee matches UUID or code and rejects missing selectors', () => {
  const list = [
    { id: 'aaaa-1111', employeeId: 'C-10001' },
    { id: 'bbbb-2222', employeeId: 'C-10163' },
  ];
  assert.equal(resolveLeaveReportEmployee(list, 'c-10163').employee?.id, 'bbbb-2222');
  assert.equal(resolveLeaveReportEmployee(list, 'AAAA-1111').employee?.employeeId, 'C-10001');
  assert.equal(resolveLeaveReportEmployee(list, 'C-99999').notFound, true);
  assert.equal(resolveLeaveReportEmployee(list, '').employee, null);
});
