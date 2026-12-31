export type CnicExpiryStatus =
  | 'EXPIRED'
  | 'EXPIRING_30'
  | 'EXPIRING_60'
  | 'EXPIRING_90'
  | 'VALID'
  | 'MISSING_EXPIRY'
  | 'MISSING_CNIC';

export interface CnicExpiryInput {
  id: string;
  employeeId: string;
  fullName: string;
  fatherName?: string | null;
  companyId?: string | null;
  companyName?: string | null;
  departmentId?: string | null;
  departmentName?: string | null;
  designationName?: string | null;
  locationId?: string | null;
  locationName?: string | null;
  employmentStatus?: string | null;
  joiningDate?: string | null;
  mobileNumber?: string | null;
  cnicNumber?: string | null;
  issueDate?: string | null;
  expiryDate?: string | null;
  verificationStatus?: string | null;
}

export interface CnicExpiryRow {
  srNo: number;
  id: string;
  employeeId: string;
  fullName: string;
  fatherName: string;
  companyName: string;
  departmentName: string;
  designationName: string;
  locationName: string;
  employmentStatus: string;
  mobileNumber: string;
  cnicNumber: string;
  issueDate: string;
  expiryDate: string;
  daysRemaining: number | null;
  expiryStatus: CnicExpiryStatus;
  expiryStatusLabel: string;
  verificationStatus: string;
}

export interface CnicExpirySummary {
  totalEmployees: number;
  expiredCount: number;
  expiring30Count: number;
  expiring60Count: number;
  expiring90Count: number;
  validCount: number;
  missingExpiryCount: number;
  missingCnicCount: number;
  actionRequiredCount: number;
  byStatus: { status: CnicExpiryStatus; label: string; count: number }[];
  byDepartment: {
    departmentName: string;
    total: number;
    expired: number;
    expiringSoon: number;
    missing: number;
    valid: number;
  }[];
}

const STATUS_LABELS: Record<CnicExpiryStatus, string> = {
  EXPIRED: 'Expired',
  EXPIRING_30: 'Expiring ≤ 30 Days',
  EXPIRING_60: 'Expiring 31–60 Days',
  EXPIRING_90: 'Expiring 61–90 Days',
  VALID: 'Valid',
  MISSING_EXPIRY: 'Missing Expiry Date',
  MISSING_CNIC: 'Missing CNIC',
};

const STATUS_ORDER: Record<CnicExpiryStatus, number> = {
  EXPIRED: 0,
  EXPIRING_30: 1,
  EXPIRING_60: 2,
  EXPIRING_90: 3,
  MISSING_CNIC: 4,
  MISSING_EXPIRY: 5,
  VALID: 6,
};

export function getCnicExpiryStatusLabel(status: CnicExpiryStatus): string {
  return STATUS_LABELS[status] || status;
}

export function formatReportDate(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const clean = String(dateStr).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return String(dateStr);
  const [y, m, d] = clean.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${String(d).padStart(2, '0')}-${months[(m || 1) - 1] || 'Jan'}-${y}`;
}

export function computeDaysUntil(expiryDate: string | null | undefined, referenceDate?: string): number | null {
  if (!expiryDate) return null;
  const cleanExp = String(expiryDate).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanExp)) return null;
  const ref = referenceDate && /^\d{4}-\d{2}-\d{2}$/.test(referenceDate.slice(0, 10))
    ? referenceDate.slice(0, 10)
    : new Date().toISOString().slice(0, 10);

  const [ey, em, ed] = cleanExp.split('-').map(Number);
  const [ry, rm, rd] = ref.split('-').map(Number);
  const expUtc = Date.UTC(ey, em - 1, ed);
  const refUtc = Date.UTC(ry, rm - 1, rd);
  return Math.round((expUtc - refUtc) / 86400000);
}

export function classifyCnicExpiry(
  cnicNumber: string | null | undefined,
  expiryDate: string | null | undefined,
  referenceDate?: string
): { status: CnicExpiryStatus; daysRemaining: number | null } {
  const cleanCnic = String(cnicNumber || '').trim();
  if (!cleanCnic) {
    return { status: 'MISSING_CNIC', daysRemaining: null };
  }
  const days = computeDaysUntil(expiryDate, referenceDate);
  if (days === null) {
    return { status: 'MISSING_EXPIRY', daysRemaining: null };
  }
  if (days < 0) return { status: 'EXPIRED', daysRemaining: days };
  if (days <= 30) return { status: 'EXPIRING_30', daysRemaining: days };
  if (days <= 60) return { status: 'EXPIRING_60', daysRemaining: days };
  if (days <= 90) return { status: 'EXPIRING_90', daysRemaining: days };
  return { status: 'VALID', daysRemaining: days };
}

export function matchesCnicStatusFilter(
  status: CnicExpiryStatus,
  daysRemaining: number | null,
  statusFilter: string,
  daysHorizon = 90
): boolean {
  const filter = String(statusFilter || 'ALL').trim().toUpperCase();
  if (filter === 'ALL') return true;
  if (filter === 'EXPIRED') return status === 'EXPIRED';
  if (filter === 'EXPIRING_30') return status === 'EXPIRING_30';
  if (filter === 'EXPIRING_60') return status === 'EXPIRING_30' || status === 'EXPIRING_60';
  if (filter === 'EXPIRING_90') {
    return (
      status === 'EXPIRING_30' ||
      status === 'EXPIRING_60' ||
      status === 'EXPIRING_90' ||
      (daysRemaining !== null && daysRemaining >= 0 && daysRemaining <= daysHorizon)
    );
  }
  if (filter === 'ACTION_REQUIRED') {
    return (
      status === 'EXPIRED' ||
      status === 'EXPIRING_30' ||
      status === 'EXPIRING_60' ||
      status === 'EXPIRING_90' ||
      status === 'MISSING_CNIC' ||
      status === 'MISSING_EXPIRY'
    );
  }
  if (filter === 'MISSING') return status === 'MISSING_CNIC' || status === 'MISSING_EXPIRY';
  if (filter === 'VALID') return status === 'VALID';
  return true;
}

export function buildCnicExpiryReport(
  inputs: CnicExpiryInput[],
  options?: {
    referenceDate?: string;
    statusFilter?: string;
    daysHorizon?: number;
  }
): { rows: CnicExpiryRow[]; summary: CnicExpirySummary } {
  const refDate = options?.referenceDate;
  const statusFilter = options?.statusFilter || 'ALL';
  const daysHorizon = Number.isFinite(options?.daysHorizon) ? Number(options?.daysHorizon) : 90;

  const classified = inputs.map((emp) => {
    const { status, daysRemaining } = classifyCnicExpiry(emp.cnicNumber, emp.expiryDate, refDate);
    return {
      emp,
      status,
      daysRemaining,
    };
  });

  const filtered = classified
    .filter((item) => matchesCnicStatusFilter(item.status, item.daysRemaining, statusFilter, daysHorizon))
    .sort((a, b) => {
      const orderDiff = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
      if (orderDiff !== 0) return orderDiff;
      if (a.daysRemaining !== null && b.daysRemaining !== null && a.daysRemaining !== b.daysRemaining) {
        return a.daysRemaining - b.daysRemaining;
      }
      return String(a.emp.employeeId || '').localeCompare(String(b.emp.employeeId || ''));
    });

  const rows: CnicExpiryRow[] = filtered.map((item, idx) => ({
    srNo: idx + 1,
    id: item.emp.id,
    employeeId: String(item.emp.employeeId || ''),
    fullName: String(item.emp.fullName || ''),
    fatherName: String(item.emp.fatherName || ''),
    companyName: String(item.emp.companyName || ''),
    departmentName: String(item.emp.departmentName || 'Unassigned'),
    designationName: String(item.emp.designationName || ''),
    locationName: String(item.emp.locationName || ''),
    employmentStatus: String(item.emp.employmentStatus || 'ACTIVE'),
    mobileNumber: String(item.emp.mobileNumber || ''),
    cnicNumber: String(item.emp.cnicNumber || ''),
    issueDate: item.emp.issueDate ? String(item.emp.issueDate).slice(0, 10) : '',
    expiryDate: item.emp.expiryDate ? String(item.emp.expiryDate).slice(0, 10) : '',
    daysRemaining: item.daysRemaining,
    expiryStatus: item.status,
    expiryStatusLabel: getCnicExpiryStatusLabel(item.status),
    verificationStatus: String(item.emp.verificationStatus || 'Unverified'),
  }));

  const countBy = (s: CnicExpiryStatus) => rows.filter((r) => r.expiryStatus === s).length;
  const expiredCount = countBy('EXPIRED');
  const expiring30Count = countBy('EXPIRING_30');
  const expiring60Count = countBy('EXPIRING_60');
  const expiring90Count = countBy('EXPIRING_90');
  const validCount = countBy('VALID');
  const missingExpiryCount = countBy('MISSING_EXPIRY');
  const missingCnicCount = countBy('MISSING_CNIC');

  const deptMap = new Map<
    string,
    { departmentName: string; total: number; expired: number; expiringSoon: number; missing: number; valid: number }
  >();
  for (const r of rows) {
    const key = r.departmentName || 'Unassigned';
    const cur = deptMap.get(key) || {
      departmentName: key,
      total: 0,
      expired: 0,
      expiringSoon: 0,
      missing: 0,
      valid: 0,
    };
    cur.total += 1;
    if (r.expiryStatus === 'EXPIRED') cur.expired += 1;
    else if (r.expiryStatus === 'EXPIRING_30' || r.expiryStatus === 'EXPIRING_60' || r.expiryStatus === 'EXPIRING_90') {
      cur.expiringSoon += 1;
    } else if (r.expiryStatus === 'MISSING_CNIC' || r.expiryStatus === 'MISSING_EXPIRY') {
      cur.missing += 1;
    } else {
      cur.valid += 1;
    }
    deptMap.set(key, cur);
  }

  const byStatus: CnicExpirySummary['byStatus'] = [
    { status: 'EXPIRED', label: STATUS_LABELS.EXPIRED, count: expiredCount },
    { status: 'EXPIRING_30', label: STATUS_LABELS.EXPIRING_30, count: expiring30Count },
    { status: 'EXPIRING_60', label: STATUS_LABELS.EXPIRING_60, count: expiring60Count },
    { status: 'EXPIRING_90', label: STATUS_LABELS.EXPIRING_90, count: expiring90Count },
    { status: 'MISSING_CNIC', label: STATUS_LABELS.MISSING_CNIC, count: missingCnicCount },
    { status: 'MISSING_EXPIRY', label: STATUS_LABELS.MISSING_EXPIRY, count: missingExpiryCount },
    { status: 'VALID', label: STATUS_LABELS.VALID, count: validCount },
  ];

  return {
    rows,
    summary: {
      totalEmployees: rows.length,
      expiredCount,
      expiring30Count,
      expiring60Count,
      expiring90Count,
      validCount,
      missingExpiryCount,
      missingCnicCount,
      actionRequiredCount: expiredCount + expiring30Count + expiring60Count + expiring90Count + missingCnicCount + missingExpiryCount,
      byStatus,
      byDepartment: Array.from(deptMap.values()).sort((a, b) => a.departmentName.localeCompare(b.departmentName)),
    },
  };
}

export function buildCnicExpiryDetailMatrix(
  companyTitle: string,
  subtitle: string,
  rows: CnicExpiryRow[]
): (string | number)[][] {
  const header = [
    'Sr #',
    'Emp ID',
    'Employee Name',
    'Father Name',
    'Department',
    'Designation',
    'Location',
    'CNIC Number',
    'Issue Date',
    'Expiry Date',
    'Days Left',
    'Expiry Status',
    'Mobile Number',
    'Verification',
  ];
  const data = rows.map((r) => [
    r.srNo,
    r.employeeId,
    r.fullName,
    r.fatherName || '—',
    r.departmentName,
    r.designationName || '—',
    r.locationName || '—',
    r.cnicNumber || '—',
    r.issueDate ? formatReportDate(r.issueDate) : '—',
    r.expiryDate ? formatReportDate(r.expiryDate) : '—',
    r.daysRemaining !== null ? r.daysRemaining : '—',
    r.expiryStatusLabel,
    r.mobileNumber || '—',
    r.verificationStatus,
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
    '',
    '',
  ];
  return [[companyTitle], [subtitle], header, ...data, total];
}

export function buildCnicExpirySummaryMatrix(
  companyTitle: string,
  subtitle: string,
  summary: CnicExpirySummary
): (string | number)[][] {
  const header = ['Department', 'Total Employees', 'Expired', 'Expiring ≤ 90 Days', 'Missing CNIC / Expiry', 'Valid'];
  const data = summary.byDepartment.map((d) => [
    d.departmentName,
    d.total,
    d.expired,
    d.expiringSoon,
    d.missing,
    d.valid,
  ]);
  const total = [
    'TOTAL',
    summary.totalEmployees,
    summary.expiredCount,
    summary.expiring30Count + summary.expiring60Count + summary.expiring90Count,
    summary.missingCnicCount + summary.missingExpiryCount,
    summary.validCount,
  ];
  return [[companyTitle], [subtitle], header, ...data, total];
}
