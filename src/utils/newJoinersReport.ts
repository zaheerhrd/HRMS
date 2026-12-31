/**
 * Pure filtering, summary aggregation, formatting, and Excel export shaping helpers
 * for the New Joiners Report (HR-NJR-01).
 */

export interface NewJoinerInput {
  id: string;
  employeeId: string;
  fullName: string;
  fatherName: string;
  gender: string;
  dateOfBirth?: string | null;
  cnic?: string | null;
  mobileNumber?: string | null;
  officialEmail?: string | null;
  personalEmail?: string | null;
  joiningDate: string;
  confirmationDate?: string | null;
  confirmationStatus?: string | null;
  employmentStatus: string;
  status?: string | null;
  companyId: string;
  companyName?: string | null;
  departmentId?: string | null;
  departmentName?: string | null;
  designationName?: string | null;
  locationId?: string | null;
  locationName?: string | null;
  gradeId?: string | null;
  gradeName?: string | null;
  shiftName?: string | null;
  employmentTypeName?: string | null;
  reportingManagerName?: string | null;
  basicSalary?: number | null;
  grossSalary?: number | null;
}

export interface NewJoinerRow {
  srNo: number;
  id: string;
  empId: string;
  fullName: string;
  fatherName: string;
  gender: string;
  cnic: string;
  mobileNumber: string;
  email: string;
  joiningDate: string; // YYYY-MM-DD
  joiningDateLabel: string; // DD MMM YYYY
  joiningMonthKey: string; // YYYY-MM
  joiningMonthLabel: string; // MMM YYYY
  confirmationDate: string;
  employmentStatus: string;
  companyName: string;
  departmentName: string;
  designationName: string;
  locationName: string;
  gradeName: string;
  employmentTypeName: string;
  reportingManagerName: string;
  basicSalary: number;
  grossSalary: number;
}

export interface BreakdownItem {
  label: string;
  count: number;
}

export interface NewJoinersSummary {
  totalJoiners: number;
  probationCount: number;
  confirmedOrActiveCount: number;
  separatedCount: number;
  maleCount: number;
  femaleCount: number;
  otherGenderCount: number;
  departmentCount: number;
  totalBasicSalary: number;
  totalGrossSalary: number;
  averageGrossSalary: number;
  byDepartment: BreakdownItem[];
  byMonth: BreakdownItem[];
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatJoinDate(isoDate: string | null | undefined): string {
  const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return isoDate ? String(isoDate) : '—';
  const idx = Number(m[2]) - 1;
  return `${m[3]} ${SHORT_MONTHS[idx] || m[2]} ${m[1]}`;
}

export function formatJoinMonth(yearMonth: string | null | undefined): string {
  const m = String(yearMonth || '').match(/^(\d{4})-(\d{2})/);
  if (!m) return yearMonth ? String(yearMonth) : '—';
  const idx = Number(m[2]) - 1;
  return `${SHORT_MONTHS[idx] || m[2]} ${m[1]}`;
}

export function formatEmploymentStatusLabel(status: string | null | undefined): string {
  const s = String(status || '').trim().toUpperCase();
  if (!s) return '—';
  return s
    .split('_')
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(' ');
}

export function getDefaultNewJoinersRange(todayIso?: string): { fromDate: string; toDate: string } {
  const today =
    todayIso && /^\d{4}-\d{2}-\d{2}$/.test(todayIso)
      ? todayIso
      : new Date().toLocaleDateString('en-CA');
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const fyStartYear = month >= 7 ? year : year - 1;
  return {
    fromDate: `${fyStartYear}-07-01`,
    toDate: today,
  };
}

export function isJoiningDateInRange(
  joiningDate: string | null | undefined,
  fromDate?: string | null,
  toDate?: string | null
): boolean {
  const d = String(joiningDate || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  if (fromDate && /^\d{4}-\d{2}-\d{2}$/.test(fromDate) && d < fromDate) return false;
  if (toDate && /^\d{4}-\d{2}-\d{2}$/.test(toDate) && d > toDate) return false;
  return true;
}

export function buildNewJoinersReport(inputs: NewJoinerInput[]): {
  rows: NewJoinerRow[];
  summary: NewJoinersSummary;
} {
  const sorted = [...inputs].sort((a, b) => {
    const da = String(a.joiningDate || '').slice(0, 10);
    const db = String(b.joiningDate || '').slice(0, 10);
    if (da !== db) return da.localeCompare(db);
    return String(a.employeeId || '').localeCompare(String(b.employeeId || ''), undefined, {
      numeric: true,
      sensitivity: 'base',
    });
  });

  let probationCount = 0;
  let confirmedOrActiveCount = 0;
  let separatedCount = 0;
  let maleCount = 0;
  let femaleCount = 0;
  let otherGenderCount = 0;
  let totalBasicSalary = 0;
  let totalGrossSalary = 0;

  const deptCounts = new Map<string, number>();
  const monthCounts = new Map<string, number>();

  const rows: NewJoinerRow[] = sorted.map((emp, idx) => {
    const joinIso = String(emp.joiningDate || '').slice(0, 10);
    const monthKey = /^\d{4}-\d{2}/.test(joinIso) ? joinIso.slice(0, 7) : 'Unknown';
    const deptName = String(emp.departmentName || '').trim() || 'Unassigned';
    const statusUpper = String(emp.employmentStatus || '').trim().toUpperCase();
    const genderLower = String(emp.gender || '').trim().toLowerCase();

    if (statusUpper === 'PROBATION') {
      probationCount += 1;
    } else if (
      ['RESIGNED', 'TERMINATED', 'RETIRED', 'CONTRACT_EXPIRED', 'DECEASED', 'FORMER_EMPLOYEE', 'INACTIVE'].includes(
        statusUpper
      )
    ) {
      separatedCount += 1;
    } else {
      confirmedOrActiveCount += 1;
    }

    if (genderLower === 'male' || genderLower === 'm') maleCount += 1;
    else if (genderLower === 'female' || genderLower === 'f') femaleCount += 1;
    else otherGenderCount += 1;

    const basic = Number.isFinite(Number(emp.basicSalary)) ? Math.round(Number(emp.basicSalary)) : 0;
    const gross = Number.isFinite(Number(emp.grossSalary)) ? Math.round(Number(emp.grossSalary)) : 0;
    totalBasicSalary += basic;
    totalGrossSalary += gross;

    deptCounts.set(deptName, (deptCounts.get(deptName) || 0) + 1);
    monthCounts.set(monthKey, (monthCounts.get(monthKey) || 0) + 1);

    return {
      srNo: idx + 1,
      id: emp.id,
      empId: String(emp.employeeId || '').trim(),
      fullName: String(emp.fullName || '').trim(),
      fatherName: String(emp.fatherName || '').trim(),
      gender: String(emp.gender || '').trim() || '—',
      cnic: String(emp.cnic || '').trim(),
      mobileNumber: String(emp.mobileNumber || '').trim(),
      email: String(emp.officialEmail || emp.personalEmail || '').trim(),
      joiningDate: joinIso,
      joiningDateLabel: formatJoinDate(joinIso),
      joiningMonthKey: monthKey,
      joiningMonthLabel: monthKey === 'Unknown' ? 'Unknown' : formatJoinMonth(monthKey),
      confirmationDate: emp.confirmationDate ? formatJoinDate(emp.confirmationDate) : '—',
      employmentStatus: statusUpper || 'ACTIVE',
      companyName: String(emp.companyName || '').trim() || '—',
      departmentName: deptName,
      designationName: String(emp.designationName || '').trim() || '—',
      locationName: String(emp.locationName || '').trim() || '—',
      gradeName: String(emp.gradeName || '').trim() || '—',
      employmentTypeName: String(emp.employmentTypeName || '').trim() || '—',
      reportingManagerName: String(emp.reportingManagerName || '').trim() || '—',
      basicSalary: basic,
      grossSalary: gross,
    };
  });

  const byDepartment: BreakdownItem[] = Array.from(deptCounts.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  const byMonth: BreakdownItem[] = Array.from(monthCounts.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([monthKey, count]) => ({
      label: monthKey === 'Unknown' ? 'Unknown' : formatJoinMonth(monthKey),
      count,
    }));

  const totalJoiners = rows.length;
  const averageGrossSalary = totalJoiners > 0 ? Math.round(totalGrossSalary / totalJoiners) : 0;

  return {
    rows,
    summary: {
      totalJoiners,
      probationCount,
      confirmedOrActiveCount,
      separatedCount,
      maleCount,
      femaleCount,
      otherGenderCount,
      departmentCount: byDepartment.length,
      totalBasicSalary,
      totalGrossSalary,
      averageGrossSalary,
      byDepartment,
      byMonth,
    },
  };
}

export function buildNewJoinersExcelMatrix(
  companyName: string,
  subtitle: string,
  rows: NewJoinerRow[],
  summary: NewJoinersSummary,
  includeSalary: boolean
): (string | number)[][] {
  const headers: (string | number)[] = [
    'Sr. No.',
    'Emp. ID',
    'Employee Name',
    "Father's Name",
    'CNIC',
    'Gender',
    'Joining Date',
    'Department',
    'Designation',
    'Location',
    'Grade',
    'Employment Type',
    'Reporting To',
    'Mobile No.',
    'Email',
    'Status',
    ...(includeSalary ? ['Basic Salary (PKR)', 'Gross Salary (PKR)'] : []),
  ];

  const dataRows: (string | number)[][] = rows.map((r) => [
    r.srNo,
    r.empId,
    r.fullName,
    r.fatherName,
    r.cnic,
    r.gender,
    r.joiningDateLabel,
    r.departmentName,
    r.designationName,
    r.locationName,
    r.gradeName,
    r.employmentTypeName,
    r.reportingManagerName,
    r.mobileNumber,
    r.email,
    formatEmploymentStatusLabel(r.employmentStatus),
    ...(includeSalary ? [r.basicSalary, r.grossSalary] : []),
  ]);

  const totalRow: (string | number)[] = [
    '',
    '',
    `Total (${summary.totalJoiners} New Joiners)`,
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    ...(includeSalary ? [summary.totalBasicSalary, summary.totalGrossSalary] : []),
  ];

  return [[companyName.toUpperCase()], [subtitle], headers, ...dataRows, totalRow];
}

export function buildNewJoinersSummaryExcelMatrix(
  companyName: string,
  subtitle: string,
  summary: NewJoinersSummary
): (string | number)[][] {
  const rows: (string | number)[][] = [
    [companyName.toUpperCase()],
    [subtitle],
    ['Metric', 'Count / Value'],
    ['Total New Joiners', summary.totalJoiners],
    ['On Probation', summary.probationCount],
    ['Confirmed / Active', summary.confirmedOrActiveCount],
    ['Separated / Inactive', summary.separatedCount],
    ['Male', summary.maleCount],
    ['Female', summary.femaleCount],
    ['Departments', summary.departmentCount],
    [''],
    ['Department-wise Breakdown', 'Joiners'],
    ...summary.byDepartment.map((d) => [d.label, d.count]),
    [''],
    ['Month-wise Breakdown', 'Joiners'],
    ...summary.byMonth.map((m) => [m.label, m.count]),
  ];
  return rows;
}
