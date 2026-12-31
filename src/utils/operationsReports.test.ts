import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAllowancesRegister,
  buildDeductionRegister,
  buildLeaveCalendarMatrix,
  detectConsecutiveLeaveStreaks,
  detectShiftChanges,
} from './operationsReports.ts';

describe('operationsReports pure helpers', () => {
  it('detects chronological shift changes per employee', () => {
    const rows = detectShiftChanges([
      {
        employeeId: 'e1',
        employeeCode: 'E-01',
        employeeName: 'Ali Khan',
        departmentName: 'Production',
        shiftId: 's1',
        shiftName: 'Morning Shift',
        shiftCode: 'MS',
        shiftTiming: '08:00 - 16:00',
        effectiveDate: '2026-08-01',
        source: 'DAILY_ATTENDANCE',
      },
      {
        employeeId: 'e1',
        employeeCode: 'E-01',
        employeeName: 'Ali Khan',
        departmentName: 'Production',
        shiftId: 's1',
        shiftName: 'Morning Shift',
        shiftCode: 'MS',
        shiftTiming: '08:00 - 16:00',
        effectiveDate: '2026-08-02',
        source: 'DAILY_ATTENDANCE',
      },
      {
        employeeId: 'e1',
        employeeCode: 'E-01',
        employeeName: 'Ali Khan',
        departmentName: 'Production',
        shiftId: 's2',
        shiftName: 'Night Shift',
        shiftCode: 'NS',
        shiftTiming: '20:00 - 04:00',
        effectiveDate: '2026-08-03',
        source: 'DAILY_ATTENDANCE',
      },
    ]);

    assert.equal(rows.length, 1);
    assert.equal(rows[0].previousShift, 'Morning Shift');
    assert.equal(rows[0].newShift, 'Night Shift');
    assert.equal(rows[0].changeDate, '2026-08-03');
  });

  it('detects consecutive leave streaks including weekend bridges', () => {
    const streaks = detectConsecutiveLeaveStreaks(
      [
        {
          id: 'l1',
          applicationNumber: 'LV-1',
          employeeId: 'e1',
          employeeCode: 'E-01',
          employeeName: 'Sara Ahmed',
          departmentName: 'Finance',
          leaveTypeCode: 'CL',
          leaveTypeName: 'Casual Leave',
          fromDate: '2026-08-07',
          toDate: '2026-08-08',
          deductedDays: 2,
          calendarDays: 2,
          status: 'APPROVED',
        },
        {
          id: 'l2',
          applicationNumber: 'LV-2',
          employeeId: 'e1',
          employeeCode: 'E-01',
          employeeName: 'Sara Ahmed',
          departmentName: 'Finance',
          leaveTypeCode: 'SL',
          leaveTypeName: 'Sick Leave',
          fromDate: '2026-08-10',
          toDate: '2026-08-11',
          deductedDays: 2,
          calendarDays: 2,
          status: 'APPROVED',
        },
      ],
      { minDays: 3, bridgeWeekends: true }
    );

    assert.equal(streaks.length, 1);
    assert.equal(streaks[0].calendarSpanDays, 5);
    assert.equal(streaks[0].totalDeductedDays, 4);
    assert.equal(streaks[0].riskLevel, 'EXTENDED');
  });

  it('builds a monthly leave calendar matrix with half-days and holidays', () => {
    const matrix = buildLeaveCalendarMatrix({
      month: '2026-08',
      employees: [
        { id: 'e1', employeeCode: 'E-01', employeeName: 'Babar Ali', departmentName: 'Maintenance' },
      ],
      applications: [
        {
          employeeId: 'e1',
          leaveTypeCode: 'SL',
          leaveTypeName: 'Sick Leave',
          fromDate: '2026-08-12',
          toDate: '2026-08-12',
          isHalfDay: true,
          status: 'APPROVED',
        },
      ],
      holidays: [{ holidayDate: '2026-08-14', holidayName: 'Independence Day' }],
    });

    assert.equal(matrix.days.length, 31);
    assert.equal(matrix.rows[0].cells['2026-08-12'], 'SL/½');
    assert.equal(matrix.rows[0].cells['2026-08-14'], 'HOL');
    assert.equal(matrix.rows[0].cells['2026-08-02'], 'OFF');
    assert.equal(matrix.rows[0].totalLeaveDays, 0.5);
    assert.equal(matrix.dailyTotals['2026-08-12'], 0.5);
  });

  it('builds dynamic allowances and deduction registers without double-counting', () => {
    const input = [
      {
        resultId: 'r1',
        employeeId: 'e1',
        employeeCode: 'E-01',
        employeeName: 'Usman Tariq',
        departmentName: 'HR',
        designationName: 'Officer',
        basicSalary: 50000,
        hraAllowance: 10000,
        medicalAllowance: 5000,
        conveyanceAllowance: 0,
        utilityAllowance: 0,
        specialAllowance: 0,
        otherAllowances: 0,
        fuelAllowance: 0,
        overtimeAmount: 0,
        bonusAmount: 0,
        incentiveAmount: 0,
        commissionAmount: 0,
        arrearsAmount: 0,
        otherEarnings: 0,
        allowancesTotal: 15000,
        totalEarnings: 65000,
        grossSalary: 65000,
        attendanceDeduction: 0,
        lwpDeduction: 0,
        loanDeduction: 2000,
        taxDeduction: 1500,
        eobiDeduction: 370,
        pessiDeduction: 0,
        otherDeductions: 0,
        totalDeductions: 3870,
        netSalary: 61130,
      },
    ];

    const allow = buildAllowancesRegister(input, [
      { resultId: 'r1', componentCode: 'BASIC', componentName: 'Basic Salary', componentType: 'EARNING', amount: 50000 },
      { resultId: 'r1', componentCode: 'HRA', componentName: 'House Rent', componentType: 'EARNING', amount: 10000 },
      { resultId: 'r1', componentCode: 'MED', componentName: 'Medical', componentType: 'EARNING', amount: 5000 },
    ]);
    assert.equal(allow.columns.length, 2);
    assert.equal(allow.summary.totalAllowances, 15000);

    const ded = buildDeductionRegister(input, []);
    assert.equal(ded.columns.length, 3);
    assert.equal(ded.summary.totalDeductions, 3870);
  });
});
