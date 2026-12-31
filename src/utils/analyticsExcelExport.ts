import * as XLSX from './excelAdapter.ts';
import {
  DepartmentHeadcountItem,
  HeadcountAnalyticsData,
  ManpowerCostData,
  AttendanceAnalyticsSummary,
  OvertimeAnalyticsSummary,
  LeaveAnalyticsSummary,
  PayrollAnalyticsSummary,
  TurnoverAnalyticsSummary,
  RecruitmentAnalyticsSummary,
  TrainingAnalyticsSummary,
  PerformanceAnalyticsSummary,
  DisciplinaryAnalyticsSummary,
  MovementAnalyticsSummary,
  StatutoryComplianceSummary,
} from '../types/analytics';
import { formatDate } from './dateUtils';

/**
 * Helper to auto-fit worksheet columns based on content
 */
function autoFitColumns(data: any[][]): Array<{ wch: number }> {
  if (!data || data.length === 0) return [];
  const colCount = Math.max(...data.map((r) => r.length));
  const colWidths: number[] = new Array(colCount).fill(10);

  for (const row of data) {
    for (let c = 0; c < row.length; c++) {
      const val = row[c];
      const strLen = val !== null && val !== undefined ? String(val).length : 0;
      if (strLen > colWidths[c]) {
        colWidths[c] = Math.min(strLen + 3, 50); // cap max width at 50
      }
    }
  }

  return colWidths.map((w) => ({ wch: Math.max(w, 10) }));
}

const KNOWN_HEADER_LABELS: Record<string, string> = {
  srNo: 'Sr. No.',
  webInAllowed: 'Web Check-In Allowed',
  webOutAllowed: 'Web Check-Out Allowed',
  mobileInAllowed: 'Mobile GPS Punch Allowed',
  attendanceMachineId: 'Biometric Machine ID',
};

/**
 * Format camelCase or snake_case key into clean Title Case
 */
function formatHeaderLabel(key: string): string {
  if (KNOWN_HEADER_LABELS[key]) return KNOWN_HEADER_LABELS[key];
  return key
    .replace(/([A-Z])/g, ' $1')
    .replace(/[_-]/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

/**
 * Clean cell value: prevents [object Object] and safely formats nested data
 */
function cleanCellValue(val: any): string | number {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number') return val;
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (typeof val === 'string') return val;
  if (Array.isArray(val)) {
    if (val.length === 0) return '0 items';
    if (typeof val[0] === 'object') {
      const names = val
        .map((item) => item.name || item.title || item.label || item.sectionName || item.designationName || item.fullName)
        .filter(Boolean);
      return names.length > 0 ? names.join(', ') : `${val.length} items`;
    }
    return val.join(', ');
  }
  if (typeof val === 'object') {
    return val.name || val.title || val.label || val.departmentName || JSON.stringify(val);
  }
  return String(val);
}

/**
 * 1. Export Department Headcount & Benchmarking Report (Multi-Sheet Workbook)
 */
function exportDepartmentHeadcountReport(title: string, departments: DepartmentHeadcountItem[]) {
  const wb = XLSX.utils.book_new();

  // ----------------------------------------------------
  // Sheet 1: Department Summary
  // ----------------------------------------------------
  const summaryHeaders = [
    'Sr. No.',
    'Department Name',
    'Location / Plant',
    'Head of Department (HOD)',
    'Actual Headcount',
    'Budgeted Positions',
    'Variance',
    'Vacant Positions',
    'Staffing Status',
    'New Joiners (MTD)',
    'Separations (MTD)',
    'Sections Count',
    'Designations Count',
  ];

  let totalActual = 0;
  let totalBudgeted = 0;
  let totalVariance = 0;
  let totalVacancies = 0;
  let totalNewJoiners = 0;
  let totalSeparations = 0;
  let totalSections = 0;
  let totalDesignations = 0;

  const summaryRows: any[][] = departments.map((dept, idx) => {
    const actual = dept.actualHeadcount || 0;
    const budgeted = typeof dept.budgetedHeadcount === 'number' ? dept.budgetedHeadcount : 0;
    const variance = typeof dept.variance === 'number' ? dept.variance : actual - budgeted;
    const vacancies = dept.vacantPositions || 0;
    const joiners = dept.newJoiners || 0;
    const seps = dept.separations || 0;
    const secCount = dept.sections?.length || 0;
    const desigCount = dept.designations?.length || 0;

    totalActual += actual;
    totalBudgeted += budgeted;
    totalVariance += variance;
    totalVacancies += vacancies;
    totalNewJoiners += joiners;
    totalSeparations += seps;
    totalSections += secCount;
    totalDesignations += desigCount;

    return [
      idx + 1,
      dept.departmentName || '—',
      dept.locationName || 'Main Plant',
      dept.hodName || 'Department Head',
      actual,
      dept.budgetedHeadcount !== null && dept.budgetedHeadcount !== undefined ? dept.budgetedHeadcount : 'N/A',
      variance,
      vacancies,
      dept.staffingStatus || (actual === budgeted ? 'ON_BUDGET' : actual < budgeted ? 'UNDERSTAFFED' : 'OVERSTAFFED'),
      joiners,
      seps,
      secCount,
      desigCount,
    ];
  });

  // Summary Totals Row
  const totalRow = [
    'TOTAL / SUMMARY',
    `${departments.length} Departments`,
    '',
    '',
    totalActual,
    totalBudgeted,
    totalVariance,
    totalVacancies,
    totalVariance === 0 ? 'ON_BUDGET' : totalVariance < 0 ? 'UNDERSTAFFED' : 'OVERSTAFFED',
    totalNewJoiners,
    totalSeparations,
    totalSections,
    totalDesignations,
  ];

  const sheet1Data = [summaryHeaders, ...summaryRows, totalRow];
  const wsSummary = XLSX.utils.aoa_to_sheet(sheet1Data);
  wsSummary['!cols'] = autoFitColumns(sheet1Data);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Department Summary');

  // ----------------------------------------------------
  // Sheet 2: Staff Roster (Drill-Down Data)
  // ----------------------------------------------------
  const staffHeaders = [
    'Sr. No.',
    'Department',
    'Location / Plant',
    'Employee Code',
    'Full Name',
    'Designation',
    'Grade',
    'Employment Status',
    'Joining Date',
  ];

  const staffRows: any[][] = [];
  let staffSr = 1;

  for (const dept of departments) {
    if (Array.isArray(dept.employees) && dept.employees.length > 0) {
      for (const emp of dept.employees) {
        staffRows.push([
          staffSr++,
          dept.departmentName,
          dept.locationName || 'Main Plant',
          emp.employeeCode || '—',
          emp.fullName || '—',
          emp.designationName || '—',
          emp.gradeName || '—',
          emp.employmentStatus || 'ACTIVE',
          emp.joiningDate || '—',
        ]);
      }
    }
  }

  if (staffRows.length > 0) {
    const sheet2Data = [staffHeaders, ...staffRows];
    const wsStaff = XLSX.utils.aoa_to_sheet(sheet2Data);
    wsStaff['!cols'] = autoFitColumns(sheet2Data);
    XLSX.utils.book_append_sheet(wb, wsStaff, 'Employee Staff Roster');
  }

  // ----------------------------------------------------
  // Sheet 3: Designation Allocations
  // ----------------------------------------------------
  const desigHeaders = ['Sr. No.', 'Department', 'Designation Name', 'Assigned Headcount'];
  const desigRows: any[][] = [];
  let desigSr = 1;

  for (const dept of departments) {
    if (Array.isArray(dept.designations) && dept.designations.length > 0) {
      for (const d of dept.designations) {
        desigRows.push([desigSr++, dept.departmentName, d.designationName || '—', d.count || 0]);
      }
    }
  }

  if (desigRows.length > 0) {
    const sheet3Data = [desigHeaders, ...desigRows];
    const wsDesig = XLSX.utils.aoa_to_sheet(sheet3Data);
    wsDesig['!cols'] = autoFitColumns(sheet3Data);
    XLSX.utils.book_append_sheet(wb, wsDesig, 'Designation Allocations');
  }

  // ----------------------------------------------------
  // Sheet 4: Section Allocations
  // ----------------------------------------------------
  const secHeaders = ['Sr. No.', 'Department', 'Section Name', 'Assigned Headcount'];
  const secRows: any[][] = [];
  let secSr = 1;

  for (const dept of departments) {
    if (Array.isArray(dept.sections) && dept.sections.length > 0) {
      for (const s of dept.sections) {
        secRows.push([secSr++, dept.departmentName, s.sectionName || 'General', s.count || 0]);
      }
    }
  }

  if (secRows.length > 0) {
    const sheet4Data = [secHeaders, ...secRows];
    const wsSec = XLSX.utils.aoa_to_sheet(sheet4Data);
    wsSec['!cols'] = autoFitColumns(sheet4Data);
    XLSX.utils.book_append_sheet(wb, wsSec, 'Section Allocations');
  }

  const filename = `${title.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.xlsx`;
  XLSX.writeFile(wb, filename);
}

/**
 * 2. Export Employee Headcount Analytics Report
 */
function exportHeadcountAnalyticsReport(title: string, data: HeadcountAnalyticsData) {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Metrics Overview
  const overviewData = [
    ['Key Headcount Metric', 'Value'],
    ['Report As Of Date', data.asOfDate || new Date().toISOString().split('T')[0]],
    ['Total Headcount', data.totalHeadcount || 0],
    ['Active Employees', data.activeCount || 0],
    ['Inactive / On Leave', data.inactiveCount || 0],
    ['Probationary Employees', data.probationCount || 0],
    ['Confirmed Employees', data.confirmedCount || 0],
    ['Permanent Staff', data.permanentCount || 0],
    ['Contractual Staff', data.contractCount || 0],
    ['Temporary / Daily Wage', data.temporaryCount || 0],
    ['New Joiners (Current Month)', data.newJoinersCount || 0],
    ['Separations (Current Month)', data.separationsCount || 0],
    ['Approaching Retirement', data.approachingRetirementCount || 0],
    ['Expiring Contracts (90 Days)', data.expiringContractsCount || 0],
  ];
  const wsOverview = XLSX.utils.aoa_to_sheet(overviewData);
  wsOverview['!cols'] = [{ wch: 32 }, { wch: 18 }];
  XLSX.utils.book_append_sheet(wb, wsOverview, 'Headcount Overview');

  // Sheet 2: Department Breakdown
  if (Array.isArray(data.byDepartment) && data.byDepartment.length > 0) {
    const deptHeaders = [
      'Sr. No.',
      'Department Name',
      'Total Count',
      'Active',
      'Probation',
      'Confirmed',
      'Permanent',
      'Contract',
      'Temporary',
    ];
    const deptRows = data.byDepartment.map((d, i) => [
      i + 1,
      d.departmentName,
      d.count,
      d.active,
      d.probation,
      d.confirmed,
      d.permanent,
      d.contract,
      d.temporary,
    ]);
    const wsDept = XLSX.utils.aoa_to_sheet([deptHeaders, ...deptRows]);
    wsDept['!cols'] = autoFitColumns([deptHeaders, ...deptRows]);
    XLSX.utils.book_append_sheet(wb, wsDept, 'Department Distribution');
  }

  // Sheet 3: Location Breakdown
  if (Array.isArray(data.byLocation) && data.byLocation.length > 0) {
    const locHeaders = ['Sr. No.', 'Plant / Location', 'Headcount', 'Percentage'];
    const locRows = data.byLocation.map((l, i) => [i + 1, l.locationName, l.count, `${l.percentage}%`]);
    const wsLoc = XLSX.utils.aoa_to_sheet([locHeaders, ...locRows]);
    wsLoc['!cols'] = autoFitColumns([locHeaders, ...locRows]);
    XLSX.utils.book_append_sheet(wb, wsLoc, 'Location Breakdown');
  }

  // Sheet 4: Employment Type Breakdown
  if (Array.isArray(data.byEmploymentType) && data.byEmploymentType.length > 0) {
    const typeHeaders = ['Sr. No.', 'Employment Type', 'Headcount'];
    const typeRows = data.byEmploymentType.map((t, i) => [i + 1, t.typeName, t.count]);
    const wsType = XLSX.utils.aoa_to_sheet([typeHeaders, ...typeRows]);
    wsType['!cols'] = autoFitColumns([typeHeaders, ...typeRows]);
    XLSX.utils.book_append_sheet(wb, wsType, 'Employment Type Breakdown');
  }

  const filename = `${title.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.xlsx`;
  XLSX.writeFile(wb, filename);
}

/**
 * 3. Export Manpower Cost Statement Report
 */
function exportManpowerCostReport(title: string, data: ManpowerCostData) {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Summary Statement
  const summaryData = [
    ['Cost Component / Statement', 'Amount (PKR)'],
    ['Salary Period', data.periodLabel || 'Current Month'],
    ['Total Employee Headcount', data.totalEmployeeCount || 0],
    ['Total Basic Salary', data.totalBasicSalary || 0],
    ['Total Allowances', data.totalAllowances || 0],
    ['Total Fuel Allowance', data.totalFuelAllowance || 0],
    ['Total Overtime Disbursement', data.totalOvertimePayment || 0],
    ['Total Gross Salary', data.totalGrossSalary || 0],
    ['Total Net Salary Payable', data.totalNetSalaryPayable || 0],
    ['Employer EOBI Contribution', data.totalEmployerEOBI || 0],
    ['Employer Social Security (PESSI)', data.totalEmployerSocialSecurity || 0],
    ['Employer Provident Fund', data.totalEmployerProvidentFund || 0],
    ['Group Health & Life Insurance', data.totalInsuranceCost || 0],
    ['Total Statutory & Benefits Cost', data.totalEmployerContributions || 0],
    ['TOTAL EMPLOYER MANPOWER COST', data.totalEmployerManpowerCost || 0],
    ['Average Cost Per Employee', data.averageCostPerEmployee || 0],
  ];
  const wsSum = XLSX.utils.aoa_to_sheet(summaryData);
  wsSum['!cols'] = [{ wch: 35 }, { wch: 20 }];
  XLSX.utils.book_append_sheet(wb, wsSum, 'Executive Statement');

  // Sheet 2: Department Cost Breakdown
  if (Array.isArray(data.byDepartmentCost) && data.byDepartmentCost.length > 0) {
    const deptHeaders = [
      'Sr. No.',
      'Department Name',
      'Headcount',
      'Gross Salary (PKR)',
      'Net Salary (PKR)',
      'Fuel Allowance (PKR)',
      'Overtime (PKR)',
      'Total Employer Cost (PKR)',
      'Cost Share (%)',
    ];
    const deptRows = data.byDepartmentCost.map((d, i) => [
      i + 1,
      d.departmentName,
      d.employeeCount,
      d.grossSalary,
      d.netSalary,
      d.fuelAllowance,
      d.overtime,
      d.employerCost,
      `${d.costSharePercentage}%`,
    ]);
    const wsDept = XLSX.utils.aoa_to_sheet([deptHeaders, ...deptRows]);
    wsDept['!cols'] = autoFitColumns([deptHeaders, ...deptRows]);
    XLSX.utils.book_append_sheet(wb, wsDept, 'Department Cost Breakdown');
  }

  const filename = `${title.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.xlsx`;
  XLSX.writeFile(wb, filename);
}

/**
 * 4. Export Attendance & Absenteeism Report
 */
function exportAttendanceReport(title: string, data: AttendanceAnalyticsSummary) {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Overview
  const overviewData = [
    ['Attendance Metric', 'Value'],
    ['Period Range', `${data.periodStart ? formatDate(data.periodStart) : 'Start'} to ${data.periodEnd ? formatDate(data.periodEnd) : 'End'}`],
    ['Total Scheduled Shifts', data.totalScheduled || 0],
    ['Present Count', data.presentCount || 0],
    ['Absent Count', data.absentCount || 0],
    ['Late Arrivals', data.lateCount || 0],
    ['Half Day Departures', data.halfDayCount || 0],
    ['Approved Leaves', data.leaveCount || 0],
    ['Weekly Offs', data.weeklyOffCount || 0],
    ['Public Holidays', data.holidayCount || 0],
    ['Missing Punches', data.missingPunchesCount || 0],
    ['Overall Attendance Rate (%)', `${data.attendanceRate || 0}%`],
    ['Unplanned Absence Rate (%)', `${data.unplannedAbsenceRate || 0}%`],
    ['Late Arrival Rate (%)', `${data.lateRate || 0}%`],
  ];
  const wsOverview = XLSX.utils.aoa_to_sheet(overviewData);
  wsOverview['!cols'] = [{ wch: 30 }, { wch: 22 }];
  XLSX.utils.book_append_sheet(wb, wsOverview, 'Attendance Overview');

  // Sheet 2: Department Breakdown
  if (Array.isArray(data.departmentBreakdown) && data.departmentBreakdown.length > 0) {
    const deptHeaders = [
      'Sr. No.',
      'Department Name',
      'Scheduled',
      'Present',
      'Absent',
      'Late',
      'Attendance Rate (%)',
      'Unplanned Absence Rate (%)',
    ];
    const deptRows = data.departmentBreakdown.map((d, i) => [
      i + 1,
      d.departmentName,
      d.scheduled,
      d.present,
      d.absent,
      d.late,
      `${d.attendanceRate}%`,
      `${d.unplannedAbsenceRate}%`,
    ]);
    const wsDept = XLSX.utils.aoa_to_sheet([deptHeaders, ...deptRows]);
    wsDept['!cols'] = autoFitColumns([deptHeaders, ...deptRows]);
    XLSX.utils.book_append_sheet(wb, wsDept, 'Department Breakdown');
  }

  // Sheet 3: Repeated Absenteeism Watchlist
  if (Array.isArray(data.repeatedAbsenteeism) && data.repeatedAbsenteeism.length > 0) {
    const absHeaders = [
      'Sr. No.',
      'Employee Code',
      'Full Name',
      'Department',
      'Total Absent Days',
      'Consecutive Days',
      'Unapproved Days',
    ];
    const absRows = data.repeatedAbsenteeism.map((a, i) => [
      i + 1,
      a.employeeCode,
      a.fullName,
      a.departmentName,
      a.absentDays,
      a.consecutiveDays,
      a.unapprovedDays,
    ]);
    const wsAbs = XLSX.utils.aoa_to_sheet([absHeaders, ...absRows]);
    wsAbs['!cols'] = autoFitColumns([absHeaders, ...absRows]);
    XLSX.utils.book_append_sheet(wb, wsAbs, 'Chronic Absenteeism Watchlist');
  }

  const filename = `${title.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.xlsx`;
  XLSX.writeFile(wb, filename);
}

/**
 * 4b. Export Leave Analytics Report (Multi-Sheet Workbook)
 */
function exportLeaveAnalyticsReport(title: string, data: LeaveAnalyticsSummary) {
  const wb = XLSX.utils.book_new();

  const summarySheetData = [
    ['Metric', 'Value'],
    ['Total Leave Applications', data.totalApplications],
    ['Approved Leaves', data.approvedLeaves],
    ['Pending Leaves', data.pendingLeaves],
    ['Rejected Leaves', data.rejectedLeaves],
    ['Cancelled Leaves', data.cancelledLeaves],
    ['Total Leave Days Taken', data.leaveDaysTaken],
    ['Leave Without Pay (LWP) Days', data.leaveWithoutPayDays],
    ['Average Leave Days / Employee', data.averageLeaveDaysPerEmployee],
    ['Leave Utilization Rate (%)', `${data.leaveUtilizationRate}%`],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summarySheetData);
  wsSummary['!cols'] = autoFitColumns(summarySheetData);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Leave Summary');

  if (data.byLeaveType && data.byLeaveType.length > 0) {
    const typeHeaders = ['Leave Type', 'Days Taken', 'Share (%)'];
    const typeRows = data.byLeaveType.map((t) => [t.leaveTypeName, t.daysTaken, `${t.percentage}%`]);
    const wsTypes = XLSX.utils.aoa_to_sheet([typeHeaders, ...typeRows]);
    wsTypes['!cols'] = autoFitColumns([typeHeaders, ...typeRows]);
    XLSX.utils.book_append_sheet(wb, wsTypes, 'By Leave Type');
  }

  if (data.byDepartment && data.byDepartment.length > 0) {
    const deptHeaders = ['Department Name', 'Days Taken', 'Utilization Rate (%)'];
    const deptRows = data.byDepartment.map((d) => [d.departmentName, d.daysTaken, `${d.utilizationRate}%`]);
    const wsDepts = XLSX.utils.aoa_to_sheet([deptHeaders, ...deptRows]);
    wsDepts['!cols'] = autoFitColumns([deptHeaders, ...deptRows]);
    XLSX.utils.book_append_sheet(wb, wsDepts, 'By Department');
  }

  if (data.highUtilizationEmployees && data.highUtilizationEmployees.length > 0) {
    const empHeaders = ['Emp Code', 'Employee Name', 'Department', 'Allocated Days', 'Used Days', 'Remaining Days', 'Utilization %'];
    const empRows = data.highUtilizationEmployees.map((e) => [
      e.employeeCode,
      e.fullName,
      e.departmentName,
      e.allocatedDays,
      e.usedDays,
      e.remainingDays,
      `${e.utilizationPct}%`,
    ]);
    const wsEmp = XLSX.utils.aoa_to_sheet([empHeaders, ...empRows]);
    wsEmp['!cols'] = autoFitColumns([empHeaders, ...empRows]);
    XLSX.utils.book_append_sheet(wb, wsEmp, 'Employee Balances');
  }

  if (data.monthlyTrend && data.monthlyTrend.length > 0) {
    const trendHeaders = ['Month', 'Leave Days Taken'];
    const trendRows = data.monthlyTrend.map((m) => [m.month, m.daysTaken]);
    const wsTrend = XLSX.utils.aoa_to_sheet([trendHeaders, ...trendRows]);
    wsTrend['!cols'] = autoFitColumns([trendHeaders, ...trendRows]);
    XLSX.utils.book_append_sheet(wb, wsTrend, 'Monthly Trend');
  }

  const filename = `${title.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.xlsx`;
  XLSX.writeFile(wb, filename);
}

/**
 * 5. Generic Tabular Export (Clean Fallback that NEVER produces [object Object] and strips raw UUIDs)
 */
function exportGenericTabularReport(
  title: string,
  dataRows: any[],
  columns?: Array<{ key: string; label: string }>
) {
  const wb = XLSX.utils.book_new();

  if (!dataRows || dataRows.length === 0) {
    const ws = XLSX.utils.aoa_to_sheet([
      ['Report Title', title],
      ['Export Date', new Date().toISOString()],
      ['Status', 'No records matching query criteria.'],
    ]);
    XLSX.utils.book_append_sheet(wb, ws, 'Report Data');
    const filename = `${title.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.xlsx`;
    XLSX.writeFile(wb, filename);
    return;
  }

  let exportColumns: Array<{ key: string; label: string }>;
  if (columns && columns.length > 0) {
    exportColumns = columns.filter((col) => col.key !== 'srNo');
  } else {
    // Detect keys, filtering out internal UUIDs while keeping user-facing IDs like employeeId & attendanceMachineId
    const sample = dataRows[0];
    const keys = Object.keys(sample).filter((key) => {
      if (key === 'id' || key === 'srNo') return false;
      if (
        key.endsWith('Id') &&
        key !== 'employeeId' &&
        key !== 'staffId' &&
        key !== 'attendanceMachineId'
      ) {
        return false;
      }
      if (typeof sample[key] === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sample[key])) {
        return false;
      }
      return true;
    });
    exportColumns = keys.map((key) => ({ key, label: formatHeaderLabel(key) }));
  }

  const headers = ['Sr. No.', ...exportColumns.map((col) => col.label || formatHeaderLabel(col.key))];

  const rows = dataRows.map((row, idx) => {
    const rowValues = exportColumns.map((col) => cleanCellValue(row[col.key]));
    return [idx + 1, ...rowValues];
  });

  const sheetData = [headers, ...rows];
  const ws = XLSX.utils.aoa_to_sheet(sheetData);
  ws['!cols'] = autoFitColumns(sheetData);
  XLSX.utils.book_append_sheet(wb, ws, title.slice(0, 31).replace(/[\\/?*[\]]/g, ''));

  const filename = `${title.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.xlsx`;
  XLSX.writeFile(wb, filename);
}

/**
 * Main Dispatcher: Analyzes report title and data payload to generate professional multi-sheet Excel workbooks.
 */
export async function exportAnalyticsToExcel(
  title: string,
  dataPayload?: any,
  columns?: Array<{ key: string; label: string }>
): Promise<void> {
  try {
    // 1. Department Headcount Report
    if (title.toLowerCase().includes('dept_headcount') || title.toLowerCase().includes('department_headcount')) {
      const departments: DepartmentHeadcountItem[] = Array.isArray(dataPayload)
        ? dataPayload
        : dataPayload?.departments || [];
      if (departments.length > 0) {
        exportDepartmentHeadcountReport(title, departments);
        return;
      }
    }

    // 2. Employee Headcount Report
    if (title.toLowerCase().includes('employee_headcount') && dataPayload && typeof dataPayload === 'object') {
      if ('totalHeadcount' in dataPayload) {
        exportHeadcountAnalyticsReport(title, dataPayload as HeadcountAnalyticsData);
        return;
      }
    }

    // 3. Manpower Cost Statement
    if (title.toLowerCase().includes('manpower_cost') && dataPayload && typeof dataPayload === 'object') {
      if ('totalEmployerManpowerCost' in dataPayload || 'totalGrossSalary' in dataPayload) {
        exportManpowerCostReport(title, dataPayload as ManpowerCostData);
        return;
      }
    }

    // 4. Attendance & Absenteeism Report
    if ((title.toLowerCase().includes('attendance') || title.toLowerCase().includes('absenteeism')) && dataPayload && typeof dataPayload === 'object') {
      if ('totalScheduled' in dataPayload) {
        exportAttendanceReport(title, dataPayload as AttendanceAnalyticsSummary);
        return;
      }
    }

    // 4b. Leave Analytics Report
    if (title.toLowerCase().includes('leave') && dataPayload && typeof dataPayload === 'object') {
      if ('totalApplications' in dataPayload) {
        exportLeaveAnalyticsReport(title, dataPayload as LeaveAnalyticsSummary);
        return;
      }
    }

    // 5. Generic Tabular Data (Array of rows from custom report builder or other views)
    if (Array.isArray(dataPayload)) {
      exportGenericTabularReport(title, dataPayload, columns);
      return;
    }

    // 6. If payload is an object with a primary rows array:
    if (dataPayload && typeof dataPayload === 'object') {
      const arrayKey = Object.keys(dataPayload).find((k) => Array.isArray(dataPayload[k]));
      if (arrayKey && Array.isArray(dataPayload[arrayKey])) {
        exportGenericTabularReport(title, dataPayload[arrayKey], columns);
        return;
      }
    }

    // Fallback
    exportGenericTabularReport(title, [], columns);
  } catch (err) {
    console.error('Failed to export analytics Excel workbook:', err);
    alert('An error occurred while generating the Excel workbook. Please check console logs.');
  }
}
