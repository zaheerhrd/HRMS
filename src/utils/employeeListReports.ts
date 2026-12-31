import { formatDate } from './dateUtils.ts';

export type EmployeeListGroupBy = 'department' | 'designation' | 'location' | 'company';

export interface EmployeeListConfig {
  groupBy: EmployeeListGroupBy;
  reportId: string;
  viewKey: string;
  formCode: string;
  title: string;
  subtitle: string;
  groupColumnLabel: string;
  groupPluralLabel: string;
  unassignedLabel: string;
  filenamePrefix: string;
}

export const EMPLOYEE_LIST_CONFIGS: Record<EmployeeListGroupBy, EmployeeListConfig> = {
  department: {
    groupBy: 'department',
    reportId: 'department-employee-list',
    viewKey: 'reports-crystal-department-employee-list',
    formCode: 'HR-DEL-01',
    title: 'Department-wise Employee List',
    subtitle: 'Complete Employee Directory Grouped by Department',
    groupColumnLabel: 'Department',
    groupPluralLabel: 'Departments',
    unassignedLabel: 'Unassigned Department',
    filenamePrefix: 'Department_Wise_Employee_List',
  },
  designation: {
    groupBy: 'designation',
    reportId: 'designation-employee-list',
    viewKey: 'reports-crystal-designation-employee-list',
    formCode: 'HR-DGL-01',
    title: 'Designation-wise Employee List',
    subtitle: 'Complete Employee Directory Grouped by Designation',
    groupColumnLabel: 'Designation',
    groupPluralLabel: 'Designations',
    unassignedLabel: 'Unassigned Designation',
    filenamePrefix: 'Designation_Wise_Employee_List',
  },
  location: {
    groupBy: 'location',
    reportId: 'location-employee-list',
    viewKey: 'reports-crystal-location-employee-list',
    formCode: 'HR-LEL-01',
    title: 'Location-wise Employee List',
    subtitle: 'Complete Employee Directory Grouped by Location / Station',
    groupColumnLabel: 'Location',
    groupPluralLabel: 'Locations',
    unassignedLabel: 'Unassigned Location',
    filenamePrefix: 'Location_Wise_Employee_List',
  },
  company: {
    groupBy: 'company',
    reportId: 'company-employee-list',
    viewKey: 'reports-crystal-company-employee-list',
    formCode: 'HR-CEL-01',
    title: 'Company-wise Employee List',
    subtitle: 'Complete Employee Directory Grouped by Company / Legal Entity',
    groupColumnLabel: 'Company',
    groupPluralLabel: 'Companies',
    unassignedLabel: 'Unassigned Company',
    filenamePrefix: 'Company_Wise_Employee_List',
  },
};

export interface EmployeeListInput {
  id: string;
  employeeId: string;
  fullName: string;
  fatherName?: string | null;
  gender?: string | null;
  joiningDate?: string | null;
  cnic?: string | null;
  mobileNumber?: string | null;
  officialEmail?: string | null;
  companyId?: string | null;
  companyName?: string | null;
  departmentId?: string | null;
  departmentName?: string | null;
  designationId?: string | null;
  designationName?: string | null;
  locationId?: string | null;
  locationName?: string | null;
  gradeName?: string | null;
  employmentStatus?: string | null;
  status?: string | null;
}

export interface EmployeeListRow {
  srNo: number;
  groupSrNo: number;
  id: string;
  employeeId: string;
  fullName: string;
  fatherName: string;
  gender: string;
  joiningDate: string; // raw YYYY-MM-DD
  joiningDateFormatted: string; // dd-mm-yyyy
  cnic: string;
  mobileNumber: string;
  officialEmail: string;
  companyName: string;
  departmentName: string;
  designationName: string;
  locationName: string;
  gradeName: string;
  employmentStatus: string;
  status: string;
  isActive: boolean;
  groupKey: string;
  groupName: string;
}

export interface EmployeeListGroup {
  groupSrNo: number;
  groupKey: string;
  groupName: string;
  totalEmployees: number;
  activeCount: number;
  inactiveCount: number;
  maleCount: number;
  femaleCount: number;
  otherGenderCount: number;
  sharePercent: number;
  employees: EmployeeListRow[];
}

export interface EmployeeListSummary {
  totalEmployees: number;
  totalGroups: number;
  activeCount: number;
  inactiveCount: number;
  maleCount: number;
  femaleCount: number;
  otherGenderCount: number;
  avgPerGroup: number;
  largestGroupName: string;
  largestGroupCount: number;
}

export interface EmployeeListBuildOptions {
  employmentStatus?: string; // 'ACTIVE_ONLY' | 'ALL' | specific status
  gender?: string; // 'ALL' | 'Male' | 'Female' | 'Other'
  search?: string;
}

export interface EmployeeListBuildResult {
  groupBy: EmployeeListGroupBy;
  config: EmployeeListConfig;
  groups: EmployeeListGroup[];
  rows: EmployeeListRow[];
  summary: EmployeeListSummary;
}

const INACTIVE_STATUSES = new Set([
  'INACTIVE',
  'RESIGNED',
  'TERMINATED',
  'RETIRED',
  'CONTRACT_EXPIRED',
  'DECEASED',
  'FORMER_EMPLOYEE',
]);

export function normalizeEmployeeListGroupBy(raw: unknown): EmployeeListGroupBy {
  const s = String(raw || 'department').trim().toLowerCase();
  if (s === 'designation' || s === 'location' || s === 'company' || s === 'department') {
    return s;
  }
  return 'department';
}

export function isRecordActive(status?: string | null, employmentStatus?: string | null): boolean {
  const s = String(status || '').trim().toUpperCase();
  const es = String(employmentStatus || '').trim().toUpperCase();
  if (s === 'INACTIVE' || INACTIVE_STATUSES.has(es)) return false;
  return true;
}

export function formatEmploymentStatusLabel(status?: string | null): string {
  const clean = String(status || '').trim();
  if (!clean) return '—';
  return clean
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function getGroupValue(
  input: EmployeeListInput,
  groupBy: EmployeeListGroupBy
): { key: string; name: string } {
  const cfg = EMPLOYEE_LIST_CONFIGS[groupBy];
  let rawName = '';
  let rawId = '';

  switch (groupBy) {
    case 'department':
      rawName = String(input.departmentName || '').trim();
      rawId = String(input.departmentId || '').trim();
      break;
    case 'designation':
      rawName = String(input.designationName || '').trim();
      rawId = String(input.designationId || '').trim();
      break;
    case 'location':
      rawName = String(input.locationName || '').trim();
      rawId = String(input.locationId || '').trim();
      break;
    case 'company':
      rawName = String(input.companyName || '').trim();
      rawId = String(input.companyId || '').trim();
      break;
  }

  if (!rawName) {
    return { key: `__unassigned__:${groupBy}`, name: cfg.unassignedLabel };
  }
  return {
    key: rawId ? `${groupBy}:${rawId}` : `${groupBy}:name:${rawName.toLowerCase()}`,
    name: rawName,
  };
}

function compareEmpId(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function buildEmployeeListReport(
  inputs: EmployeeListInput[],
  groupBy: EmployeeListGroupBy,
  options: EmployeeListBuildOptions = {}
): EmployeeListBuildResult {
  const config = EMPLOYEE_LIST_CONFIGS[groupBy];
  const empStatusFilter = String(options.employmentStatus || 'ALL').trim().toUpperCase();
  const genderFilter = String(options.gender || 'ALL').trim().toLowerCase();
  const search = String(options.search || '').trim().toLowerCase();

  const filtered = inputs.filter((item) => {
    const active = isRecordActive(item.status, item.employmentStatus);
    if (empStatusFilter === 'ACTIVE_ONLY' && !active) return false;
    if (
      empStatusFilter &&
      empStatusFilter !== 'ALL' &&
      empStatusFilter !== 'ACTIVE_ONLY' &&
      String(item.employmentStatus || '').trim().toUpperCase() !== empStatusFilter
    ) {
      return false;
    }

    if (genderFilter && genderFilter !== 'all') {
      const g = String(item.gender || '').trim().toLowerCase();
      if (g !== genderFilter) return false;
    }

    if (search) {
      const haystack = [
        item.employeeId,
        item.fullName,
        item.fatherName,
        item.cnic,
        item.mobileNumber,
        item.officialEmail,
        item.companyName,
        item.departmentName,
        item.designationName,
        item.locationName,
        item.gradeName,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(search)) return false;
    }

    return true;
  });

  const bucketMap = new Map<
    string,
    {
      groupName: string;
      items: EmployeeListInput[];
    }
  >();

  for (const emp of filtered) {
    const { key, name } = getGroupValue(emp, groupBy);
    let bucket = bucketMap.get(key);
    if (!bucket) {
      bucket = { groupName: name, items: [] };
      bucketMap.set(key, bucket);
    }
    bucket.items.push(emp);
  }

  // Sort groups alphabetically, with Unassigned bucket always last
  const sortedBuckets = Array.from(bucketMap.entries()).sort(([keyA, a], [keyB, b]) => {
    const aUn = keyA.startsWith('__unassigned__:');
    const bUn = keyB.startsWith('__unassigned__:');
    if (aUn !== bUn) return aUn ? 1 : -1;
    return a.groupName.localeCompare(b.groupName, undefined, { sensitivity: 'base' });
  });

  const totalEmployees = filtered.length;
  let globalSr = 0;
  let activeTotal = 0;
  let inactiveTotal = 0;
  let maleTotal = 0;
  let femaleTotal = 0;
  let otherGenderTotal = 0;
  let largestGroupName = '—';
  let largestGroupCount = 0;

  const allRows: EmployeeListRow[] = [];
  const groups: EmployeeListGroup[] = [];

  sortedBuckets.forEach(([groupKey, bucket], gIdx) => {
    const sortedItems = [...bucket.items].sort((a, b) => compareEmpId(a.employeeId, b.employeeId));
    let activeCount = 0;
    let inactiveCount = 0;
    let maleCount = 0;
    let femaleCount = 0;
    let otherGenderCount = 0;

    const groupRows: EmployeeListRow[] = sortedItems.map((emp, idx) => {
      globalSr += 1;
      const isActive = isRecordActive(emp.status, emp.employmentStatus);
      if (isActive) activeCount += 1;
      else inactiveCount += 1;

      const g = String(emp.gender || '').trim().toLowerCase();
      if (g === 'male') maleCount += 1;
      else if (g === 'female') femaleCount += 1;
      else otherGenderCount += 1;

      const joiningDate = String(emp.joiningDate || '').trim();
      const row: EmployeeListRow = {
        srNo: globalSr,
        groupSrNo: idx + 1,
        id: emp.id,
        employeeId: emp.employeeId || '—',
        fullName: emp.fullName || '—',
        fatherName: String(emp.fatherName || '').trim() || '—',
        gender: String(emp.gender || '').trim() || '—',
        joiningDate,
        joiningDateFormatted: joiningDate ? formatDate(joiningDate) : '—',
        cnic: String(emp.cnic || '').trim() || '—',
        mobileNumber: String(emp.mobileNumber || '').trim() || '—',
        officialEmail: String(emp.officialEmail || '').trim() || '—',
        companyName: String(emp.companyName || '').trim() || EMPLOYEE_LIST_CONFIGS.company.unassignedLabel,
        departmentName:
          String(emp.departmentName || '').trim() || EMPLOYEE_LIST_CONFIGS.department.unassignedLabel,
        designationName:
          String(emp.designationName || '').trim() || EMPLOYEE_LIST_CONFIGS.designation.unassignedLabel,
        locationName:
          String(emp.locationName || '').trim() || EMPLOYEE_LIST_CONFIGS.location.unassignedLabel,
        gradeName: String(emp.gradeName || '').trim() || '—',
        employmentStatus: formatEmploymentStatusLabel(emp.employmentStatus || emp.status),
        status: String(emp.status || (isActive ? 'ACTIVE' : 'INACTIVE')).toUpperCase(),
        isActive,
        groupKey,
        groupName: bucket.groupName,
      };
      allRows.push(row);
      return row;
    });

    activeTotal += activeCount;
    inactiveTotal += inactiveCount;
    maleTotal += maleCount;
    femaleTotal += femaleCount;
    otherGenderTotal += otherGenderCount;

    if (groupRows.length > largestGroupCount) {
      largestGroupCount = groupRows.length;
      largestGroupName = bucket.groupName;
    }

    groups.push({
      groupSrNo: gIdx + 1,
      groupKey,
      groupName: bucket.groupName,
      totalEmployees: groupRows.length,
      activeCount,
      inactiveCount,
      maleCount,
      femaleCount,
      otherGenderCount,
      sharePercent: totalEmployees > 0 ? round1((groupRows.length / totalEmployees) * 100) : 0,
      employees: groupRows,
    });
  });

  const totalGroups = groups.length;

  return {
    groupBy,
    config,
    groups,
    rows: allRows,
    summary: {
      totalEmployees,
      totalGroups,
      activeCount: activeTotal,
      inactiveCount: inactiveTotal,
      maleCount: maleTotal,
      femaleCount: femaleTotal,
      otherGenderCount: otherGenderTotal,
      avgPerGroup: totalGroups > 0 ? round1(totalEmployees / totalGroups) : 0,
      largestGroupName,
      largestGroupCount,
    },
  };
}

export interface SecondaryColumnSpec {
  header: string;
  key: 'departmentName' | 'designationName' | 'locationName' | 'companyName';
  width: number;
}

export function getSecondaryColumnsForGroup(groupBy: EmployeeListGroupBy): SecondaryColumnSpec[] {
  switch (groupBy) {
    case 'department':
      return [
        { header: 'Designation', key: 'designationName', width: 82 },
        { header: 'Location', key: 'locationName', width: 72 },
        { header: 'Company', key: 'companyName', width: 76 },
      ];
    case 'designation':
      return [
        { header: 'Department', key: 'departmentName', width: 82 },
        { header: 'Location', key: 'locationName', width: 72 },
        { header: 'Company', key: 'companyName', width: 76 },
      ];
    case 'location':
      return [
        { header: 'Department', key: 'departmentName', width: 82 },
        { header: 'Designation', key: 'designationName', width: 76 },
        { header: 'Company', key: 'companyName', width: 72 },
      ];
    case 'company':
      return [
        { header: 'Department', key: 'departmentName', width: 82 },
        { header: 'Designation', key: 'designationName', width: 76 },
        { header: 'Location', key: 'locationName', width: 72 },
      ];
  }
}

export function buildEmployeeListExcelData(
  result: EmployeeListBuildResult,
  meta: {
    companyName: string;
    filtersText?: string;
    generatedAtLabel?: string;
  }
): {
  detailedRows: (string | number)[][];
  summaryRows: (string | number)[][];
} {
  const { config, groups, summary, groupBy } = result;
  const secondary = getSecondaryColumnsForGroup(groupBy);

  const detailedHeader = [
    'Sr.',
    'Emp ID',
    'Employee Name',
    'Father Name',
    config.groupColumnLabel,
    secondary[0].header,
    secondary[1].header,
    secondary[2].header,
    'Joining Date',
    'Gender',
    'CNIC',
    'Mobile',
    'Status',
  ];

  const detailedRows: (string | number)[][] = [
    [config.title.toUpperCase()],
    [`Form: ${config.formCode}  |  Entity: ${meta.companyName}`],
    meta.filtersText ? [`Filters: ${meta.filtersText}`] : ['Filters: All'],
    meta.generatedAtLabel ? [`Generated: ${meta.generatedAtLabel}`] : [''],
    [],
    detailedHeader,
  ];

  for (const grp of groups) {
    detailedRows.push([
      `${config.groupColumnLabel}: ${grp.groupName} (${grp.totalEmployees} Employees | Active: ${grp.activeCount} | Male: ${grp.maleCount} | Female: ${grp.femaleCount})`,
    ]);
    for (const r of grp.employees) {
      detailedRows.push([
        r.srNo,
        r.employeeId,
        r.fullName,
        r.fatherName,
        r.groupName,
        r[secondary[0].key],
        r[secondary[1].key],
        r[secondary[2].key],
        r.joiningDateFormatted,
        r.gender,
        r.cnic,
        r.mobileNumber,
        r.employmentStatus,
      ]);
    }
    detailedRows.push([
      '',
      '',
      `Subtotal — ${grp.groupName}`,
      `${grp.totalEmployees} Employee${grp.totalEmployees === 1 ? '' : 's'}`,
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
    ]);
  }

  detailedRows.push([
    '',
    '',
    `GRAND TOTAL (${summary.totalGroups} ${summary.totalGroups === 1 ? config.groupColumnLabel : config.groupPluralLabel})`,
    `${summary.totalEmployees} Employee${summary.totalEmployees === 1 ? '' : 's'}`,
    '',
    '',
    '',
    '',
    '',
    `M:${summary.maleCount} / F:${summary.femaleCount}`,
    '',
    '',
    `Active: ${summary.activeCount}`,
  ]);

  const summaryHeader = [
    'Sr.',
    config.groupColumnLabel,
    'Total Employees',
    'Active',
    'Inactive / Other',
    'Male',
    'Female',
    'Other',
    'Share %',
  ];

  const summaryRows: (string | number)[][] = [
    [`${config.title.toUpperCase()} — SUMMARY`],
    [`Form: ${config.formCode}  |  Entity: ${meta.companyName}`],
    meta.filtersText ? [`Filters: ${meta.filtersText}`] : ['Filters: All'],
    [],
    summaryHeader,
    ...groups.map((grp) => [
      grp.groupSrNo,
      grp.groupName,
      grp.totalEmployees,
      grp.activeCount,
      grp.inactiveCount,
      grp.maleCount,
      grp.femaleCount,
      grp.otherGenderCount,
      `${grp.sharePercent.toFixed(1)}%`,
    ]),
    [
      '',
      `GRAND TOTAL (${summary.totalGroups} Groups)`,
      summary.totalEmployees,
      summary.activeCount,
      summary.inactiveCount,
      summary.maleCount,
      summary.femaleCount,
      summary.otherGenderCount,
      '100.0%',
    ],
  ];

  return { detailedRows, summaryRows };
}
