export const STANDARD_BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;

export interface BloodGroupInput {
  id: string;
  employeeId: string;
  fullName: string;
  fatherName?: string | null;
  gender?: string | null;
  bloodGroup?: string | null;
  companyId?: string | null;
  companyName?: string | null;
  departmentId?: string | null;
  departmentName?: string | null;
  designationName?: string | null;
  locationId?: string | null;
  locationName?: string | null;
  employmentStatus?: string | null;
  mobileNumber?: string | null;
  alternateMobileNumber?: string | null;
  emergencyContactName?: string | null;
  emergencyContactRelation?: string | null;
  emergencyContactPhone?: string | null;
}

export interface BloodGroupRow {
  srNo: number;
  id: string;
  employeeId: string;
  fullName: string;
  fatherName: string;
  gender: string;
  bloodGroup: string;
  isRecorded: boolean;
  companyName: string;
  departmentName: string;
  designationName: string;
  locationName: string;
  employmentStatus: string;
  mobileNumber: string;
  alternateMobileNumber: string;
  emergencyContactName: string;
  emergencyContactRelation: string;
  emergencyContactPhone: string;
}

export interface BloodGroupBreakdownItem {
  bloodGroup: string;
  count: number;
  sharePercent: number;
}

export interface BloodGroupSummary {
  totalEmployees: number;
  recordedCount: number;
  missingCount: number;
  withEmergencyContactCount: number;
  breakdown: BloodGroupBreakdownItem[];
}

export function normalizeBloodGroup(raw?: string | null): string {
  const cleaned = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/POSITIVE/g, '+')
    .replace(/NEGATIVE/g, '-')
    .replace(/POS$/g, '+')
    .replace(/NEG$/g, '-')
    .replace(/VE$/g, '');
  if (!cleaned || cleaned === 'UNKNOWN' || cleaned === 'N/A' || cleaned === 'NA' || cleaned === '-') {
    return 'Not Recorded';
  }
  if ((STANDARD_BLOOD_GROUPS as readonly string[]).includes(cleaned)) {
    return cleaned;
  }
  return cleaned;
}

export function buildBloodGroupReport(
  inputs: BloodGroupInput[],
  bloodGroupFilter = 'ALL'
): { rows: BloodGroupRow[]; summary: BloodGroupSummary } {
  const normalizedFilter = String(bloodGroupFilter || 'ALL').trim().toUpperCase();

  const mapped: BloodGroupRow[] = inputs
    .map((emp) => {
      const bg = normalizeBloodGroup(emp.bloodGroup);
      return {
        srNo: 0,
        id: emp.id,
        employeeId: String(emp.employeeId || ''),
        fullName: String(emp.fullName || ''),
        fatherName: String(emp.fatherName || ''),
        gender: String(emp.gender || ''),
        bloodGroup: bg,
        isRecorded: bg !== 'Not Recorded',
        companyName: String(emp.companyName || ''),
        departmentName: String(emp.departmentName || 'Unassigned'),
        designationName: String(emp.designationName || ''),
        locationName: String(emp.locationName || ''),
        employmentStatus: String(emp.employmentStatus || 'ACTIVE'),
        mobileNumber: String(emp.mobileNumber || ''),
        alternateMobileNumber: String(emp.alternateMobileNumber || ''),
        emergencyContactName: String(emp.emergencyContactName || ''),
        emergencyContactRelation: String(emp.emergencyContactRelation || ''),
        emergencyContactPhone: String(emp.emergencyContactPhone || ''),
      };
    })
    .filter((row) => {
      if (normalizedFilter === 'ALL') return true;
      if (normalizedFilter === 'NOT_RECORDED' || normalizedFilter === 'MISSING') {
        return !row.isRecorded;
      }
      return row.bloodGroup.toUpperCase() === normalizeBloodGroup(normalizedFilter).toUpperCase();
    })
    .sort((a, b) => {
      const ai = (STANDARD_BLOOD_GROUPS as readonly string[]).indexOf(a.bloodGroup);
      const bi = (STANDARD_BLOOD_GROUPS as readonly string[]).indexOf(b.bloodGroup);
      const ao = ai === -1 ? (a.isRecorded ? 50 : 99) : ai;
      const bo = bi === -1 ? (b.isRecorded ? 50 : 99) : bi;
      if (ao !== bo) return ao - bo;
      return a.employeeId.localeCompare(b.employeeId);
    })
    .map((r, i) => ({ ...r, srNo: i + 1 }));

  const counts = new Map<string, number>();
  for (const bg of STANDARD_BLOOD_GROUPS) counts.set(bg, 0);
  counts.set('Not Recorded', 0);

  let recordedCount = 0;
  let missingCount = 0;
  let withEmergencyContactCount = 0;

  for (const r of mapped) {
    counts.set(r.bloodGroup, (counts.get(r.bloodGroup) || 0) + 1);
    if (r.isRecorded) recordedCount += 1;
    else missingCount += 1;
    if (r.emergencyContactPhone.trim()) withEmergencyContactCount += 1;
  }

  const total = mapped.length;
  const breakdown: BloodGroupBreakdownItem[] = Array.from(counts.entries())
    .sort(([a], [b]) => {
      const ai = (STANDARD_BLOOD_GROUPS as readonly string[]).indexOf(a);
      const bi = (STANDARD_BLOOD_GROUPS as readonly string[]).indexOf(b);
      if (a === 'Not Recorded') return 1;
      if (b === 'Not Recorded') return -1;
      if (ai !== -1 && bi !== -1) return ai - bi;
      return a.localeCompare(b);
    })
    .map(([bloodGroup, count]) => ({
      bloodGroup,
      count,
      sharePercent: total > 0 ? Math.round((count / total) * 1000) / 10 : 0,
    }));

  return {
    rows: mapped,
    summary: {
      totalEmployees: total,
      recordedCount,
      missingCount,
      withEmergencyContactCount,
      breakdown,
    },
  };
}

export function buildBloodGroupDetailMatrix(
  companyTitle: string,
  subtitle: string,
  rows: BloodGroupRow[]
): (string | number)[][] {
  const header = [
    'Sr #',
    'Emp ID',
    'Employee Name',
    'Blood Group',
    'Department',
    'Designation',
    'Location',
    'Mobile Number',
    'Alternate Mobile',
    'Emergency Contact Name',
    'Relation',
    'Emergency Phone',
  ];
  const data = rows.map((r) => [
    r.srNo,
    r.employeeId,
    r.fullName,
    r.bloodGroup,
    r.departmentName,
    r.designationName || '—',
    r.locationName || '—',
    r.mobileNumber || '—',
    r.alternateMobileNumber || '—',
    r.emergencyContactName || '—',
    r.emergencyContactRelation || '—',
    r.emergencyContactPhone || '—',
  ]);
  const total = [
    '',
    'TOTAL',
    `${rows.length} Employees`,
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
  ];
  return [[companyTitle], [subtitle], header, ...data, total];
}

export function buildBloodGroupSummaryMatrix(
  companyTitle: string,
  subtitle: string,
  summary: BloodGroupSummary
): (string | number)[][] {
  const header = ['Blood Group', 'Employee Count', 'Share (%)'];
  const data = summary.breakdown.map((b) => [b.bloodGroup, b.count, b.sharePercent]);
  const total = ['TOTAL', summary.totalEmployees, summary.totalEmployees > 0 ? 100 : 0];
  return [[companyTitle], [subtitle], header, ...data, total];
}
