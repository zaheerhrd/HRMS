/**
 * Pure aggregation, formatting, and Excel matrix builders for
 * Salary Structure Report (HR-SSR-01).
 */

export interface SalaryStructureInputRow {
  employeeDbId: string;
  employeeCode: string;
  employeeName: string;
  fatherName?: string | null;
  departmentId?: string | null;
  departmentName?: string | null;
  designationName?: string | null;
  gradeName?: string | null;
  locationName?: string | null;
  structureCode?: string | null;
  structureName?: string | null;
  employmentStatus?: string | null;
  joiningDate?: string | null;
  effectiveFrom?: string | null;
  basicSalary: number;
  hraAllowance: number;
  medicalAllowance: number;
  conveyanceAllowance: number;
  utilityAllowance: number;
  specialAllowance: number;
  fuelAllowance: number;
  otherAllowances: number;
  grossSalary: number;
  paymentMethod?: string | null;
  cashAllocation: number;
  taxExemptCashAllocation: number;
  isOvertimeEligible?: boolean;
  bankName?: string | null;
  accountNumber?: string | null;
  iban?: string | null;
  hasActiveStructure: boolean;
}

export interface SalaryStructureEmployeeRow {
  srNo: number;
  employeeDbId: string;
  empId: string;
  employeeName: string;
  fatherName: string;
  departmentId: string;
  departmentName: string;
  designationName: string;
  gradeName: string;
  locationName: string;
  structureCode: string;
  structureName: string;
  employmentStatus: string;
  joiningDate: string;
  effectiveFrom: string;
  basicSalary: number;
  hraAllowance: number;
  medicalAllowance: number;
  conveyanceAllowance: number;
  utilityAllowance: number;
  specialAllowance: number;
  fuelAllowance: number;
  otherAllowances: number;
  totalAllowances: number;
  grossSalary: number;
  paymentMethod: string;
  cashAllocation: number;
  bankAllocation: number;
  taxExemptCashAllocation: number;
  isOvertimeEligible: boolean;
  bankName: string;
  accountNumber: string;
  iban: string;
  hasActiveStructure: boolean;
}

export interface SalaryStructureDepartmentRow {
  srNo: number;
  departmentKey: string;
  departmentName: string;
  headcount: number;
  basicSalary: number;
  hraAllowance: number;
  medicalAllowance: number;
  conveyanceAllowance: number;
  utilityAllowance: number;
  specialAllowance: number;
  fuelAllowance: number;
  otherAllowances: number;
  totalAllowances: number;
  grossSalary: number;
  averageGross: number;
  cashAllocation: number;
  bankAllocation: number;
}

export interface SalaryStructureTotals {
  headcount: number;
  departmentCount: number;
  configuredCount: number;
  unconfiguredCount: number;
  basicSalary: number;
  hraAllowance: number;
  medicalAllowance: number;
  conveyanceAllowance: number;
  utilityAllowance: number;
  specialAllowance: number;
  fuelAllowance: number;
  otherAllowances: number;
  totalAllowances: number;
  grossSalary: number;
  averageGross: number;
  cashAllocation: number;
  bankAllocation: number;
  otEligibleCount: number;
}

function round2(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

function num(v: number | null | undefined): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function extractNumericSuffix(code: string): number {
  const m = String(code || '').match(/(\d+)\s*$/);
  return m ? parseInt(m[1], 10) : Number.MAX_SAFE_INTEGER;
}

function compareEmpCode(a: string, b: string): number {
  const na = extractNumericSuffix(a);
  const nb = extractNumericSuffix(b);
  if (na !== nb) return na - nb;
  return String(a || '').localeCompare(String(b || ''));
}

export function formatStructurePaymentMethod(method?: string | null): string {
  const upper = String(method || '').trim().toUpperCase();
  if (!upper) return '—';
  if (upper === 'ONLINE_TRANSFER' || upper === 'BANK_TRANSFER' || upper === 'BANK') return 'Bank';
  if (upper === 'CROSS_CHEQUE' || upper === 'CHEQUE') return 'Cheque';
  if (upper === 'SPLIT') return 'Split';
  if (upper === 'CASH') return 'Cash';
  return upper.replace(/_/g, ' ');
}

export function classifyAllowanceBucket(name?: string | null, code?: string | null): keyof Pick<
  SalaryStructureInputRow,
  | 'hraAllowance'
  | 'medicalAllowance'
  | 'conveyanceAllowance'
  | 'utilityAllowance'
  | 'specialAllowance'
  | 'fuelAllowance'
  | 'otherAllowances'
> {
  const token = `${code || ''} ${name || ''}`.toUpperCase();
  if (/\b(HRA|HOUSE\s*RENT|HOUSE)\b/.test(token)) return 'hraAllowance';
  if (/\b(MED|MEDICAL|HEALTH)\b/.test(token)) return 'medicalAllowance';
  if (/\b(CONV|CONVEYANCE|TRANSPORT|TRAVEL)\b/.test(token)) return 'conveyanceAllowance';
  if (/\b(UTIL|UTILITY|UTILITIES|ELECTRIC|GAS)\b/.test(token)) return 'utilityAllowance';
  if (/\b(FUEL|PETROL|DIESEL|POL)\b/.test(token)) return 'fuelAllowance';
  if (/\b(SPEC|SPECIAL|COL|DEARNESS|COLA)\b/.test(token)) return 'specialAllowance';
  return 'otherAllowances';
}

export interface AllowanceBuckets {
  hraAllowance: number;
  medicalAllowance: number;
  conveyanceAllowance: number;
  utilityAllowance: number;
  specialAllowance: number;
  fuelAllowance: number;
  otherAllowances: number;
}

export function createEmptyAllowanceBuckets(): AllowanceBuckets {
  return {
    hraAllowance: 0,
    medicalAllowance: 0,
    conveyanceAllowance: 0,
    utilityAllowance: 0,
    specialAllowance: 0,
    fuelAllowance: 0,
    otherAllowances: 0,
  };
}

export function normalizeLookupId(id?: string | null): string {
  return String(id || '').trim().toLowerCase();
}

export function compareDepartmentNames(a: string, b: string): number {
  const nameA = String(a || 'Unassigned').trim() || 'Unassigned';
  const nameB = String(b || 'Unassigned').trim() || 'Unassigned';
  const unassignedA = nameA.toLowerCase() === 'unassigned';
  const unassignedB = nameB.toLowerCase() === 'unassigned';
  if (unassignedA && unassignedB) return 0;
  if (unassignedA !== unassignedB) return unassignedA ? 1 : -1;
  return nameA.localeCompare(nameB, undefined, { sensitivity: 'base' });
}

export function resolveEffectiveDepartmentId(
  empDeptId?: string | null,
  payrollDeptId?: string | null,
  draftDeptId?: string | null,
  validDeptIds?: Set<string>
): string {
  const candidates = [empDeptId, payrollDeptId, draftDeptId];
  for (const raw of candidates) {
    const clean = String(raw || '').trim();
    if (!clean) continue;
    if (!validDeptIds || validDeptIds.has(normalizeLookupId(clean))) {
      return clean;
    }
  }
  return '';
}

export interface CompensationCandidate {
  id: string;
  salaryStructureId?: string | null;
  isCurrent?: boolean | null;
  status?: string | null;
  effectiveFrom?: string | Date | null;
  createdAt?: string | Date | null;
}

function toTimestamp(val?: string | Date | null): number {
  if (!val) return 0;
  if (val instanceof Date) return Number.isFinite(val.getTime()) ? val.getTime() : 0;
  const parsed = Date.parse(String(val));
  return Number.isFinite(parsed) ? parsed : 0;
}

export function pickBestCompensationRecord<T extends CompensationCandidate>(records: T[]): T | undefined {
  if (!records || records.length === 0) return undefined;
  return [...records].sort((a, b) => {
    const currDiff = Number(Boolean(b.isCurrent)) - Number(Boolean(a.isCurrent));
    if (currDiff !== 0) return currDiff;

    const activeA = String(a.status || '').trim().toUpperCase() === 'ACTIVE' ? 1 : 0;
    const activeB = String(b.status || '').trim().toUpperCase() === 'ACTIVE' ? 1 : 0;
    if (activeB !== activeA) return activeB - activeA;

    const structA = normalizeLookupId(a.salaryStructureId) ? 1 : 0;
    const structB = normalizeLookupId(b.salaryStructureId) ? 1 : 0;
    if (structB !== structA) return structB - structA;

    const effDiff = toTimestamp(b.effectiveFrom) - toTimestamp(a.effectiveFrom);
    if (effDiff !== 0) return effDiff;

    return toTimestamp(b.createdAt) - toTimestamp(a.createdAt);
  })[0];
}

export interface SalaryStructureRef {
  id: string;
  companyId?: string | null;
  gradeId?: string | null;
  status?: string | null;
  structureCode?: string | null;
  structureName?: string | null;
}

export function resolveSalaryStructure<T extends SalaryStructureRef>(
  compStructureId: string | null | undefined,
  empGradeId: string | null | undefined,
  empCompanyId: string | null | undefined,
  allStructures: T[],
  structMap?: Map<string, T>
): T | undefined {
  const directKey = normalizeLookupId(compStructureId);
  if (directKey) {
    const direct = structMap
      ? structMap.get(directKey)
      : allStructures.find((s) => normalizeLookupId(s.id) === directKey);
    if (direct) return direct;
  }

  const gradeKey = normalizeLookupId(empGradeId);
  if (!gradeKey) return undefined;

  const compKey = normalizeLookupId(empCompanyId);
  const gradeMatches = allStructures.filter((s) => {
    if (normalizeLookupId(s.gradeId) !== gradeKey) return false;
    const statusUp = String(s.status || 'ACTIVE').trim().toUpperCase();
    return statusUp === 'ACTIVE';
  });
  if (gradeMatches.length === 0) return undefined;

  if (compKey) {
    const exactCompany = gradeMatches.find((s) => normalizeLookupId(s.companyId) === compKey);
    if (exactCompany) return exactCompany;
  }

  const globalMatch = gradeMatches.find((s) => !normalizeLookupId(s.companyId));
  if (globalMatch) return globalMatch;

  return gradeMatches[0];
}

export interface StructureComponentDefaultInput {
  componentCode?: string | null;
  componentName?: string | null;
  componentType?: string | null;
  calculationMethod?: string | null;
  calculationType?: string | null;
  defaultValue?: number | string | null;
}

export function computeStructureComponentDefaults(
  structComps: StructureComponentDefaultInput[],
  grossSalary: number,
  basicSalary: number
): AllowanceBuckets {
  const buckets = createEmptyAllowanceBuckets();
  const gross = num(grossSalary);
  const basic = num(basicSalary);

  for (const sc of structComps) {
    const ct = String(sc.componentType || '').trim().toUpperCase();
    if (ct !== 'EARNING' && ct !== 'REIMBURSEMENT') continue;
    const codeUp = String(sc.componentCode || '').trim().toUpperCase();
    const nameUp = String(sc.componentName || '').trim().toUpperCase();
    if (codeUp === 'BASIC' || codeUp === 'GROSS' || nameUp === 'BASIC SALARY' || nameUp === 'BASIC') {
      continue;
    }

    const defVal = num(Number(sc.defaultValue || 0));
    if (defVal <= 0) continue;

    let calcType = String(sc.calculationType || 'FIXED').trim().toUpperCase();
    const compMethod = String(sc.calculationMethod || '').trim().toUpperCase();
    if (compMethod === 'FIXED' || defVal > 100) {
      calcType = 'FIXED';
    }

    let amount = 0;
    if (calcType === 'PERCENTAGE_OF_BASIC') {
      amount = round2((basic * defVal) / 100);
    } else if (calcType === 'PERCENTAGE_OF_GROSS') {
      amount = round2((gross * defVal) / 100);
    } else {
      amount = round2(defVal);
    }

    if (amount > 0) {
      const bucketKey = classifyAllowanceBucket(sc.componentName, sc.componentCode);
      buckets[bucketKey] = round2(buckets[bucketKey] + amount);
    }
  }

  return buckets;
}

export function buildSalaryStructureReport(inputs: SalaryStructureInputRow[]): {
  employeeRows: SalaryStructureEmployeeRow[];
  departmentRows: SalaryStructureDepartmentRow[];
  totals: SalaryStructureTotals;
} {
  const sorted = [...inputs].sort((a, b) => {
    const deptCmp = compareDepartmentNames(a.departmentName || 'Unassigned', b.departmentName || 'Unassigned');
    if (deptCmp !== 0) return deptCmp;
    return compareEmpCode(a.employeeCode, b.employeeCode);
  });

  const employeeRows: SalaryStructureEmployeeRow[] = [];
  const deptMap = new Map<string, SalaryStructureDepartmentRow>();

  const totals: SalaryStructureTotals = {
    headcount: 0,
    departmentCount: 0,
    configuredCount: 0,
    unconfiguredCount: 0,
    basicSalary: 0,
    hraAllowance: 0,
    medicalAllowance: 0,
    conveyanceAllowance: 0,
    utilityAllowance: 0,
    specialAllowance: 0,
    fuelAllowance: 0,
    otherAllowances: 0,
    totalAllowances: 0,
    grossSalary: 0,
    averageGross: 0,
    cashAllocation: 0,
    bankAllocation: 0,
    otEligibleCount: 0,
  };

  for (let i = 0; i < sorted.length; i++) {
    const r = sorted[i];
    const basicSalary = round2(num(r.basicSalary));
    const hraAllowance = round2(num(r.hraAllowance));
    const medicalAllowance = round2(num(r.medicalAllowance));
    const conveyanceAllowance = round2(num(r.conveyanceAllowance));
    const utilityAllowance = round2(num(r.utilityAllowance));
    const specialAllowance = round2(num(r.specialAllowance));
    const fuelAllowance = round2(num(r.fuelAllowance));
    const otherAllowances = round2(num(r.otherAllowances));
    const totalAllowances = round2(
      hraAllowance +
        medicalAllowance +
        conveyanceAllowance +
        utilityAllowance +
        specialAllowance +
        fuelAllowance +
        otherAllowances
    );
    const grossSalary = round2(
      num(r.grossSalary) > 0 ? num(r.grossSalary) : basicSalary + totalAllowances
    );
    const pmUpper = String(r.paymentMethod || '').toUpperCase();
    let cashAllocation = round2(num(r.cashAllocation));
    if (cashAllocation <= 0 && pmUpper === 'CASH') cashAllocation = grossSalary;
    if (cashAllocation > grossSalary) cashAllocation = grossSalary;
    const bankAllocation = round2(Math.max(0, grossSalary - cashAllocation));
    const deptName = String(r.departmentName || 'Unassigned').trim() || 'Unassigned';
    const deptKey = r.departmentId || deptName.toLowerCase();

    const empRow: SalaryStructureEmployeeRow = {
      srNo: i + 1,
      employeeDbId: r.employeeDbId,
      empId: String(r.employeeCode || '').trim(),
      employeeName: String(r.employeeName || '').trim(),
      fatherName: String(r.fatherName || '').trim(),
      departmentId: r.departmentId || '',
      departmentName: deptName,
      designationName: String(r.designationName || '').trim(),
      gradeName: String(r.gradeName || '').trim(),
      locationName: String(r.locationName || '').trim(),
      structureCode: String(r.structureCode || '').trim(),
      structureName: String(r.structureName || (r.hasActiveStructure ? 'Custom Package' : 'Not Configured')).trim(),
      employmentStatus: String(r.employmentStatus || 'Active').trim(),
      joiningDate: String(r.joiningDate || '').trim(),
      effectiveFrom: String(r.effectiveFrom || '').trim(),
      basicSalary,
      hraAllowance,
      medicalAllowance,
      conveyanceAllowance,
      utilityAllowance,
      specialAllowance,
      fuelAllowance,
      otherAllowances,
      totalAllowances,
      grossSalary,
      paymentMethod: formatStructurePaymentMethod(r.paymentMethod),
      cashAllocation,
      bankAllocation,
      taxExemptCashAllocation: round2(num(r.taxExemptCashAllocation)),
      isOvertimeEligible: Boolean(r.isOvertimeEligible),
      bankName: String(r.bankName || '').trim(),
      accountNumber: String(r.accountNumber || '').trim(),
      iban: String(r.iban || '').trim(),
      hasActiveStructure: Boolean(r.hasActiveStructure),
    };
    employeeRows.push(empRow);

    let d = deptMap.get(deptKey);
    if (!d) {
      d = {
        srNo: 0,
        departmentKey: deptKey,
        departmentName: deptName,
        headcount: 0,
        basicSalary: 0,
        hraAllowance: 0,
        medicalAllowance: 0,
        conveyanceAllowance: 0,
        utilityAllowance: 0,
        specialAllowance: 0,
        fuelAllowance: 0,
        otherAllowances: 0,
        totalAllowances: 0,
        grossSalary: 0,
        averageGross: 0,
        cashAllocation: 0,
        bankAllocation: 0,
      };
      deptMap.set(deptKey, d);
    }
    d.headcount += 1;
    d.basicSalary = round2(d.basicSalary + basicSalary);
    d.hraAllowance = round2(d.hraAllowance + hraAllowance);
    d.medicalAllowance = round2(d.medicalAllowance + medicalAllowance);
    d.conveyanceAllowance = round2(d.conveyanceAllowance + conveyanceAllowance);
    d.utilityAllowance = round2(d.utilityAllowance + utilityAllowance);
    d.specialAllowance = round2(d.specialAllowance + specialAllowance);
    d.fuelAllowance = round2(d.fuelAllowance + fuelAllowance);
    d.otherAllowances = round2(d.otherAllowances + otherAllowances);
    d.totalAllowances = round2(d.totalAllowances + totalAllowances);
    d.grossSalary = round2(d.grossSalary + grossSalary);
    d.cashAllocation = round2(d.cashAllocation + cashAllocation);
    d.bankAllocation = round2(d.bankAllocation + bankAllocation);

    totals.headcount += 1;
    if (empRow.hasActiveStructure) totals.configuredCount += 1;
    else totals.unconfiguredCount += 1;
    if (empRow.isOvertimeEligible) totals.otEligibleCount += 1;
    totals.basicSalary = round2(totals.basicSalary + basicSalary);
    totals.hraAllowance = round2(totals.hraAllowance + hraAllowance);
    totals.medicalAllowance = round2(totals.medicalAllowance + medicalAllowance);
    totals.conveyanceAllowance = round2(totals.conveyanceAllowance + conveyanceAllowance);
    totals.utilityAllowance = round2(totals.utilityAllowance + utilityAllowance);
    totals.specialAllowance = round2(totals.specialAllowance + specialAllowance);
    totals.fuelAllowance = round2(totals.fuelAllowance + fuelAllowance);
    totals.otherAllowances = round2(totals.otherAllowances + otherAllowances);
    totals.totalAllowances = round2(totals.totalAllowances + totalAllowances);
    totals.grossSalary = round2(totals.grossSalary + grossSalary);
    totals.cashAllocation = round2(totals.cashAllocation + cashAllocation);
    totals.bankAllocation = round2(totals.bankAllocation + bankAllocation);
  }

  const departmentRows = Array.from(deptMap.values())
    .sort((a, b) => compareDepartmentNames(a.departmentName, b.departmentName))
    .map((d, idx) => ({
      ...d,
      srNo: idx + 1,
      averageGross: d.headcount > 0 ? round2(d.grossSalary / d.headcount) : 0,
    }));

  totals.departmentCount = departmentRows.length;
  totals.averageGross = totals.headcount > 0 ? round2(totals.grossSalary / totals.headcount) : 0;

  return { employeeRows, departmentRows, totals };
}

export function buildSalaryStructureDetailMatrix(
  companyName: string,
  subtitle: string,
  rows: SalaryStructureEmployeeRow[],
  totals: SalaryStructureTotals,
  showBank: boolean
): (string | number)[][] {
  const headers = [
    'Sr. No.',
    'Emp. ID',
    'Employee Name',
    'Department',
    'Designation',
    'Grade',
    'Structure',
    'Effective Date',
    'Basic Salary',
    'HRA',
    'Medical',
    'Conveyance',
    'Utility',
    'Special',
    'Fuel',
    'Other Allow.',
    'Total Allow.',
    'Gross Salary',
    'Pay Mode',
    'Bank Payable',
    'Cash Payable',
    'OT Elig.',
    ...(showBank ? ['Bank Name', 'Account / IBAN'] : []),
  ];

  const matrix: (string | number)[][] = [
    [companyName],
    [subtitle],
    headers,
    ...rows.map((r) => [
      r.srNo,
      r.empId,
      r.employeeName,
      r.departmentName,
      r.designationName,
      r.gradeName,
      r.structureName,
      r.effectiveFrom,
      r.basicSalary,
      r.hraAllowance,
      r.medicalAllowance,
      r.conveyanceAllowance,
      r.utilityAllowance,
      r.specialAllowance,
      r.fuelAllowance,
      r.otherAllowances,
      r.totalAllowances,
      r.grossSalary,
      r.paymentMethod,
      r.bankAllocation,
      r.cashAllocation,
      r.isOvertimeEligible ? 'Yes' : 'No',
      ...(showBank ? [r.bankName, r.iban || r.accountNumber] : []),
    ]),
    [
      '',
      '',
      'GRAND TOTAL',
      `${totals.departmentCount} Depts`,
      `${totals.headcount} Staff`,
      '',
      '',
      '',
      totals.basicSalary,
      totals.hraAllowance,
      totals.medicalAllowance,
      totals.conveyanceAllowance,
      totals.utilityAllowance,
      totals.specialAllowance,
      totals.fuelAllowance,
      totals.otherAllowances,
      totals.totalAllowances,
      totals.grossSalary,
      '',
      totals.bankAllocation,
      totals.cashAllocation,
      totals.otEligibleCount,
      ...(showBank ? ['', ''] : []),
    ],
  ];

  return matrix;
}

export function buildSalaryStructureSummaryMatrix(
  companyName: string,
  subtitle: string,
  rows: SalaryStructureDepartmentRow[],
  totals: SalaryStructureTotals
): (string | number)[][] {
  const headers = [
    'Sr. No.',
    'Department',
    'Headcount',
    'Basic Salary',
    'HRA',
    'Medical',
    'Conveyance',
    'Utility',
    'Special',
    'Fuel',
    'Other Allow.',
    'Total Allow.',
    'Gross Salary',
    'Avg. Gross',
    'Bank Payable',
    'Cash Payable',
  ];

  return [
    [companyName],
    [subtitle],
    headers,
    ...rows.map((d) => [
      d.srNo,
      d.departmentName,
      d.headcount,
      d.basicSalary,
      d.hraAllowance,
      d.medicalAllowance,
      d.conveyanceAllowance,
      d.utilityAllowance,
      d.specialAllowance,
      d.fuelAllowance,
      d.otherAllowances,
      d.totalAllowances,
      d.grossSalary,
      d.averageGross,
      d.bankAllocation,
      d.cashAllocation,
    ]),
    [
      '',
      'GRAND TOTAL',
      totals.headcount,
      totals.basicSalary,
      totals.hraAllowance,
      totals.medicalAllowance,
      totals.conveyanceAllowance,
      totals.utilityAllowance,
      totals.specialAllowance,
      totals.fuelAllowance,
      totals.otherAllowances,
      totals.totalAllowances,
      totals.grossSalary,
      totals.averageGross,
      totals.bankAllocation,
      totals.cashAllocation,
    ],
  ];
}
