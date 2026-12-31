/**
 * Pure transformation helpers for operational HRMS reports:
 *  - Attendance Machine Synchronization Report (HR-MSY-01)
 *  - Shift Change History (HR-SCH-01)
 *  - Shift Assignment Register (HR-SAR-01)
 *  - Half-Day Leave Report (HR-HDL-01)
 *  - Consecutive Leave Report (HR-CLR-01)
 *  - Leave Calendar Matrix (HR-LCR-01)
 *  - Allowances Register (HR-ALR-01)
 *  - Deduction Register (HR-DDR-01)
 */

// ---------------------------------------------------------------------------
// Date utilities (UTC-safe ISO YYYY-MM-DD arithmetic)
// ---------------------------------------------------------------------------

export function parseIsoDateUtc(dateStr: string): Date | null {
  const m = String(dateStr || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (Number.isNaN(d.getTime())) return null;
  return d;
}

export function formatIsoDateUtc(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDaysIso(dateStr: string, days: number): string {
  const d = parseIsoDateUtc(dateStr);
  if (!d) return dateStr;
  d.setUTCDate(d.getUTCDate() + days);
  return formatIsoDateUtc(d);
}

export function diffDaysIso(fromStr: string, toStr: string): number {
  const a = parseIsoDateUtc(fromStr);
  const b = parseIsoDateUtc(toStr);
  if (!a || !b) return 0;
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

export function getMonthDays(monthStr: string): Array<{
  day: number;
  isoDate: string;
  weekdayShort: string;
  isWeekend: boolean;
}> {
  const m = String(monthStr || '').trim().match(/^(\d{4})-(\d{2})/);
  const year = m ? Number(m[1]) : new Date().getUTCFullYear();
  const monthIdx = m ? Number(m[2]) - 1 : new Date().getUTCMonth();
  const daysInMonth = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();
  const weekdayNames = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  const out: Array<{ day: number; isoDate: string; weekdayShort: string; isWeekend: boolean }> = [];
  for (let day = 1; day <= daysInMonth; day++) {
    const dt = new Date(Date.UTC(year, monthIdx, day));
    const dow = dt.getUTCDay();
    out.push({
      day,
      isoDate: formatIsoDateUtc(dt),
      weekdayShort: weekdayNames[dow],
      isWeekend: dow === 0,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// 1. Shift Change History (HR-SCH-01)
// ---------------------------------------------------------------------------

export interface ShiftObservation {
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  departmentName: string;
  designationName?: string;
  shiftId: string | null;
  shiftName: string;
  shiftCode: string;
  shiftTiming: string;
  effectiveDate: string;
  endDate?: string | null;
  source: 'ROSTER' | 'DAILY_ATTENDANCE';
  status?: string;
  remarks?: string;
  changedBy?: string;
}

export interface ShiftChangeHistoryRow {
  srNo: number;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  departmentName: string;
  changeDate: string;
  endDate: string;
  previousShift: string;
  newShift: string;
  newShiftTiming: string;
  source: string;
  status: string;
  remarks: string;
}

export function detectShiftChanges(observations: ShiftObservation[]): ShiftChangeHistoryRow[] {
  const byEmployee = new Map<string, ShiftObservation[]>();
  for (const obs of observations) {
    if (!obs.employeeId || !obs.effectiveDate) continue;
    const list = byEmployee.get(obs.employeeId) || [];
    list.push(obs);
    byEmployee.set(obs.employeeId, list);
  }

  const changes: ShiftChangeHistoryRow[] = [];
  for (const [, list] of byEmployee.entries()) {
    list.sort((a, b) => {
      const cmp = a.effectiveDate.localeCompare(b.effectiveDate);
      if (cmp !== 0) return cmp;
      if (a.source !== b.source) return a.source === 'ROSTER' ? -1 : 1;
      return 0;
    });

    let prev: ShiftObservation | null = null;
    for (const curr of list) {
      const currKey = curr.shiftId || curr.shiftName;
      if (!currKey) continue;
      if (!prev) {
        if (curr.source === 'ROSTER') {
          changes.push({
            srNo: 0,
            employeeId: curr.employeeId,
            employeeCode: curr.employeeCode,
            employeeName: curr.employeeName,
            departmentName: curr.departmentName,
            changeDate: curr.effectiveDate,
            endDate: curr.endDate || curr.effectiveDate,
            previousShift: 'Default / Initial',
            newShift: curr.shiftName || curr.shiftCode || 'Assigned Shift',
            newShiftTiming: curr.shiftTiming || '—',
            source: 'Roster Assignment',
            status: curr.status || 'APPROVED',
            remarks: curr.remarks || '—',
          });
        }
        prev = curr;
        continue;
      }

      const prevKey = prev.shiftId || prev.shiftName;
      if (currKey !== prevKey) {
        changes.push({
          srNo: 0,
          employeeId: curr.employeeId,
          employeeCode: curr.employeeCode,
          employeeName: curr.employeeName,
          departmentName: curr.departmentName,
          changeDate: curr.effectiveDate,
          endDate: curr.endDate || curr.effectiveDate,
          previousShift: prev.shiftName || prev.shiftCode || '—',
          newShift: curr.shiftName || curr.shiftCode || '—',
          newShiftTiming: curr.shiftTiming || '—',
          source: curr.source === 'ROSTER' ? 'Shift Roster' : 'Attendance Log',
          status: curr.status || 'APPLIED',
          remarks: curr.remarks || '—',
        });
      }
      prev = curr;
    }
  }

  changes.sort((a, b) => {
    const dCmp = b.changeDate.localeCompare(a.changeDate);
    if (dCmp !== 0) return dCmp;
    return a.employeeName.localeCompare(b.employeeName);
  });

  return changes.map((c, idx) => ({ ...c, srNo: idx + 1 }));
}

// ---------------------------------------------------------------------------
// 2. Consecutive Leave Detection (HR-CLR-01)
// ---------------------------------------------------------------------------

export interface LeaveSpanInput {
  id: string;
  applicationNumber: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  departmentName: string;
  leaveTypeCode: string;
  leaveTypeName: string;
  fromDate: string;
  toDate: string;
  deductedDays: number;
  calendarDays: number;
  status: string;
  reason?: string;
}

export interface ConsecutiveLeaveStreakRow {
  srNo: number;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  departmentName: string;
  streakStart: string;
  streakEnd: string;
  calendarSpanDays: number;
  totalDeductedDays: number;
  applicationCount: number;
  leaveTypesLabel: string;
  applicationNumbers: string;
  statuses: string;
  riskLevel: 'NORMAL' | 'EXTENDED' | 'CRITICAL';
}

export function detectConsecutiveLeaveStreaks(
  apps: LeaveSpanInput[],
  options: { minDays?: number; bridgeWeekends?: boolean } = {}
): ConsecutiveLeaveStreakRow[] {
  const minDays = Math.max(2, Number(options.minDays || 3));
  const bridgeWeekends = options.bridgeWeekends ?? true;

  const byEmp = new Map<string, LeaveSpanInput[]>();
  for (const app of apps) {
    if (!app.fromDate || !app.toDate) continue;
    const list = byEmp.get(app.employeeId) || [];
    list.push(app);
    byEmp.set(app.employeeId, list);
  }

  const streaks: ConsecutiveLeaveStreakRow[] = [];

  for (const [, list] of byEmp.entries()) {
    list.sort((a, b) => a.fromDate.localeCompare(b.fromDate));

    let currentGroup: LeaveSpanInput[] = [];
    let currentEnd = '';

    const flush = () => {
      if (currentGroup.length === 0) return;
      const start = currentGroup[0].fromDate;
      const end = currentEnd;
      const spanDays = Math.max(1, diffDaysIso(start, end) + 1);
      const totalDeducted = Number(
        currentGroup.reduce((s, a) => s + Number(a.deductedDays || a.calendarDays || 0), 0).toFixed(2)
      );
      if (spanDays >= minDays || totalDeducted >= minDays) {
        const leaveTypes = Array.from(new Set(currentGroup.map((a) => a.leaveTypeCode || a.leaveTypeName).filter(Boolean)));
        const statuses = Array.from(new Set(currentGroup.map((a) => a.status).filter(Boolean)));
        const appNos = currentGroup.map((a) => a.applicationNumber).filter(Boolean);
        const riskLevel: 'NORMAL' | 'EXTENDED' | 'CRITICAL' =
          spanDays >= 10 || totalDeducted >= 10
            ? 'CRITICAL'
            : spanDays >= 5 || totalDeducted >= 5
            ? 'EXTENDED'
            : 'NORMAL';

        streaks.push({
          srNo: 0,
          employeeId: currentGroup[0].employeeId,
          employeeCode: currentGroup[0].employeeCode,
          employeeName: currentGroup[0].employeeName,
          departmentName: currentGroup[0].departmentName,
          streakStart: start,
          streakEnd: end,
          calendarSpanDays: spanDays,
          totalDeductedDays: totalDeducted,
          applicationCount: currentGroup.length,
          leaveTypesLabel: leaveTypes.join(', '),
          applicationNumbers: appNos.join(', '),
          statuses: statuses.join(', '),
          riskLevel,
        });
      }
      currentGroup = [];
      currentEnd = '';
    };

    for (const app of list) {
      if (currentGroup.length === 0) {
        currentGroup = [app];
        currentEnd = app.toDate;
        continue;
      }

      const gap = diffDaysIso(currentEnd, app.fromDate);
      let isAdjacent = gap <= 1;

      if (!isAdjacent && bridgeWeekends && gap === 2) {
        const middleDate = parseIsoDateUtc(addDaysIso(currentEnd, 1));
        if (middleDate && middleDate.getUTCDay() === 0) isAdjacent = true;
      }

      if (isAdjacent) {
        currentGroup.push(app);
        if (app.toDate > currentEnd) currentEnd = app.toDate;
      } else {
        flush();
        currentGroup = [app];
        currentEnd = app.toDate;
      }
    }
    flush();
  }

  streaks.sort((a, b) => {
    const cmp = b.calendarSpanDays - a.calendarSpanDays;
    if (cmp !== 0) return cmp;
    return b.streakStart.localeCompare(a.streakStart);
  });

  return streaks.map((s, idx) => ({ ...s, srNo: idx + 1 }));
}

// ---------------------------------------------------------------------------
// 3. Leave Calendar Matrix Builder (HR-LCR-01)
// ---------------------------------------------------------------------------

export interface LeaveCalendarAppInput {
  employeeId: string;
  leaveTypeCode: string;
  leaveTypeName: string;
  fromDate: string;
  toDate: string;
  isHalfDay?: boolean;
  halfDayType?: string | null;
  status: string;
}

export interface LeaveCalendarEmployeeRow {
  srNo: number;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  departmentName: string;
  cells: Record<string, string>;
  totalLeaveDays: number;
}

export function buildLeaveCalendarMatrix(params: {
  month: string;
  employees: Array<{ id: string; employeeCode: string; employeeName: string; departmentName: string }>;
  applications: LeaveCalendarAppInput[];
  holidays?: Array<{ holidayDate: string; holidayName: string }>;
}) {
  const days = getMonthDays(params.month);
  const holidaySet = new Set(params.holidays?.map((h) => String(h.holidayDate).slice(0, 10)) || []);
  const monthStart = days[0]?.isoDate || `${params.month}-01`;
  const monthEnd = days[days.length - 1]?.isoDate || `${params.month}-31`;

  const appsByEmp = new Map<string, LeaveCalendarAppInput[]>();
  for (const app of params.applications) {
    const f = String(app.fromDate).slice(0, 10);
    const t = String(app.toDate).slice(0, 10);
    if (t < monthStart || f > monthEnd) continue;
    const list = appsByEmp.get(app.employeeId) || [];
    list.push({ ...app, fromDate: f, toDate: t });
    appsByEmp.set(app.employeeId, list);
  }

  const dailyTotals: Record<string, number> = {};
  for (const d of days) dailyTotals[d.isoDate] = 0;

  const rows: LeaveCalendarEmployeeRow[] = params.employees.map((emp, idx) => {
    const cells: Record<string, string> = {};
    const empApps = appsByEmp.get(emp.id) || [];
    let totalLeaveDays = 0;

    for (const d of days) {
      const matched = empApps.find((a) => d.isoDate >= a.fromDate && d.isoDate <= a.toDate);
      if (matched) {
        const baseCode = (matched.leaveTypeCode || matched.leaveTypeName.slice(0, 2) || 'LV').toUpperCase();
        const isHalf = Boolean(matched.isHalfDay);
        cells[d.isoDate] = isHalf ? `${baseCode}/½` : baseCode;
        const inc = isHalf ? 0.5 : 1;
        totalLeaveDays += inc;
        dailyTotals[d.isoDate] = (dailyTotals[d.isoDate] || 0) + inc;
      } else if (holidaySet.has(d.isoDate)) {
        cells[d.isoDate] = 'HOL';
      } else if (d.isWeekend) {
        cells[d.isoDate] = 'OFF';
      } else {
        cells[d.isoDate] = '';
      }
    }

    return {
      srNo: idx + 1,
      employeeId: emp.id,
      employeeCode: emp.employeeCode,
      employeeName: emp.employeeName,
      departmentName: emp.departmentName,
      cells,
      totalLeaveDays: Number(totalLeaveDays.toFixed(1)),
    };
  });

  return { days, rows, dailyTotals };
}

// ---------------------------------------------------------------------------
// 4. Allowances & Deduction Register Builders (HR-ALR-01 / HR-DDR-01)
// ---------------------------------------------------------------------------

export interface PayrollRegisterInputRow {
  resultId: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  departmentName: string;
  designationName: string;
  basicSalary: number;
  hraAllowance: number;
  medicalAllowance: number;
  conveyanceAllowance: number;
  utilityAllowance: number;
  specialAllowance: number;
  otherAllowances: number;
  fuelAllowance: number;
  overtimeAmount: number;
  bonusAmount: number;
  incentiveAmount: number;
  commissionAmount: number;
  arrearsAmount: number;
  otherEarnings: number;
  allowancesTotal: number;
  totalEarnings: number;
  grossSalary: number;
  attendanceDeduction: number;
  lwpDeduction: number;
  loanDeduction: number;
  taxDeduction: number;
  eobiDeduction: number;
  pessiDeduction: number;
  otherDeductions: number;
  totalDeductions: number;
  netSalary: number;
}

export interface PayrollRegisterComponentRow {
  resultId: string;
  componentCode: string;
  componentName: string;
  componentType: string;
  amount: number;
}

export interface DynamicRegisterColumn {
  key: string;
  label: string;
}

function normalizeColKey(label: string): string {
  return String(label || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

export function buildAllowancesRegister(
  results: PayrollRegisterInputRow[],
  components: PayrollRegisterComponentRow[]
) {
  const compsByResult = new Map<string, PayrollRegisterComponentRow[]>();
  for (const c of components) {
    if (String(c.componentType || '').toUpperCase() !== 'EARNING') continue;
    if (!Number(c.amount)) continue;
    const list = compsByResult.get(c.resultId) || [];
    list.push(c);
    compsByResult.set(c.resultId, list);
  }

  const colMap = new Map<string, DynamicRegisterColumn>();
  const ensureCol = (key: string, label: string) => {
    if (!colMap.has(key)) colMap.set(key, { key, label });
  };

  const rows = results.map((r, idx) => {
    const amounts: Record<string, number> = {};
    const compRows = compsByResult.get(r.resultId) || [];

    if (compRows.length > 0) {
      for (const c of compRows) {
        const key = normalizeColKey(c.componentCode || c.componentName) || 'earning';
        if (key === 'basic' || key === 'basic_salary' || c.componentName.toLowerCase() === 'basic salary') {
          continue;
        }
        ensureCol(key, c.componentName || c.componentCode);
        amounts[key] = Number(((amounts[key] || 0) + Number(c.amount || 0)).toFixed(2));
      }
    } else {
      const legacyFields: Array<[string, string, number]> = [
        ['hra', 'House Rent', Number(r.hraAllowance || 0)],
        ['medical', 'Medical', Number(r.medicalAllowance || 0)],
        ['conveyance', 'Conveyance', Number(r.conveyanceAllowance || 0)],
        ['utility', 'Utilities', Number(r.utilityAllowance || 0)],
        ['special', 'Special', Number(r.specialAllowance || 0)],
        ['fuel', 'Fuel Allowance', Number(r.fuelAllowance || 0)],
        ['overtime', 'Overtime', Number(r.overtimeAmount || 0)],
        ['bonus', 'Bonus', Number(r.bonusAmount || 0)],
        ['incentive', 'Incentive', Number(r.incentiveAmount || 0)],
        ['commission', 'Commission', Number(r.commissionAmount || 0)],
        ['arrears', 'Arrears', Number(r.arrearsAmount || 0)],
        ['other_allowances', 'Other Allow.', Number(r.otherAllowances || 0) + Number(r.otherEarnings || 0)],
      ];
      for (const [k, label, val] of legacyFields) {
        if (val > 0) {
          ensureCol(k, label);
          amounts[k] = Number(val.toFixed(2));
        }
      }
    }

    const totalAllowances = Number(
      Object.values(amounts).reduce((s, v) => s + Number(v || 0), 0).toFixed(2)
    );

    return {
      srNo: idx + 1,
      employeeId: r.employeeId,
      employeeCode: r.employeeCode,
      employeeName: r.employeeName,
      departmentName: r.departmentName,
      designationName: r.designationName,
      basicSalary: Number(r.basicSalary || 0),
      amounts,
      totalAllowances,
      grossEarnings: Number(r.totalEarnings || r.grossSalary || 0),
    };
  });

  const columns = Array.from(colMap.values());
  const totalsByColumn: Record<string, number> = {};
  for (const col of columns) {
    totalsByColumn[col.key] = Number(
      rows.reduce((s, r) => s + Number(r.amounts[col.key] || 0), 0).toFixed(2)
    );
  }

  const summary = {
    employeeCount: rows.length,
    totalBasic: Number(rows.reduce((s, r) => s + r.basicSalary, 0).toFixed(2)),
    totalAllowances: Number(rows.reduce((s, r) => s + r.totalAllowances, 0).toFixed(2)),
    totalGrossEarnings: Number(rows.reduce((s, r) => s + r.grossEarnings, 0).toFixed(2)),
    totalsByColumn,
  };

  return { columns, rows, summary };
}

export function buildDeductionRegister(
  results: PayrollRegisterInputRow[],
  components: PayrollRegisterComponentRow[]
) {
  const compsByResult = new Map<string, PayrollRegisterComponentRow[]>();
  for (const c of components) {
    if (String(c.componentType || '').toUpperCase() !== 'DEDUCTION') continue;
    if (!Number(c.amount)) continue;
    const list = compsByResult.get(c.resultId) || [];
    list.push(c);
    compsByResult.set(c.resultId, list);
  }

  const colMap = new Map<string, DynamicRegisterColumn>();
  const ensureCol = (key: string, label: string) => {
    if (!colMap.has(key)) colMap.set(key, { key, label });
  };

  const rows = results.map((r, idx) => {
    const amounts: Record<string, number> = {};
    const compRows = compsByResult.get(r.resultId) || [];

    if (compRows.length > 0) {
      for (const c of compRows) {
        const key = normalizeColKey(c.componentCode || c.componentName) || 'deduction';
        ensureCol(key, c.componentName || c.componentCode);
        amounts[key] = Number(((amounts[key] || 0) + Number(c.amount || 0)).toFixed(2));
      }
    } else {
      const legacyFields: Array<[string, string, number]> = [
        ['income_tax', 'Income Tax', Number(r.taxDeduction || 0)],
        ['eobi', 'EOBI (Emp)', Number(r.eobiDeduction || 0)],
        ['pessi', 'PESSI (Emp)', Number(r.pessiDeduction || 0)],
        ['loan_advance', 'Loan / Advance', Number(r.loanDeduction || 0)],
        ['attendance_ded', 'Absent / Late', Number(r.attendanceDeduction || 0)],
        ['lwp_ded', 'Unpaid Leave (LWP)', Number(r.lwpDeduction || 0)],
        ['other_deductions', 'Other Ded.', Number(r.otherDeductions || 0)],
      ];
      for (const [k, label, val] of legacyFields) {
        if (val > 0) {
          ensureCol(k, label);
          amounts[k] = Number(val.toFixed(2));
        }
      }
    }

    const totalDeductions = Number(
      (
        compRows.length > 0
          ? Object.values(amounts).reduce((s, v) => s + Number(v || 0), 0)
          : Number(r.totalDeductions || Object.values(amounts).reduce((s, v) => s + Number(v || 0), 0))
      ).toFixed(2)
    );

    return {
      srNo: idx + 1,
      employeeId: r.employeeId,
      employeeCode: r.employeeCode,
      employeeName: r.employeeName,
      departmentName: r.departmentName,
      designationName: r.designationName,
      grossEarnings: Number(r.totalEarnings || r.grossSalary || 0),
      amounts,
      totalDeductions,
      netSalary: Number(r.netSalary || 0),
    };
  });

  const columns = Array.from(colMap.values());
  const totalsByColumn: Record<string, number> = {};
  for (const col of columns) {
    totalsByColumn[col.key] = Number(
      rows.reduce((s, r) => s + Number(r.amounts[col.key] || 0), 0).toFixed(2)
    );
  }

  const summary = {
    employeeCount: rows.length,
    totalGrossEarnings: Number(rows.reduce((s, r) => s + r.grossEarnings, 0).toFixed(2)),
    totalDeductions: Number(rows.reduce((s, r) => s + r.totalDeductions, 0).toFixed(2)),
    totalNetSalary: Number(rows.reduce((s, r) => s + r.netSalary, 0).toFixed(2)),
    totalsByColumn,
  };

  return { columns, rows, summary };
}
