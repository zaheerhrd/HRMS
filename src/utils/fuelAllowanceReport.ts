/**
 * Pure aggregation, formatting, and Excel matrix builders for
 * Monthly Fuel Allowance Report (HR-FAR-01).
 */

export interface FuelAllowanceInputRow {
  employeeDbId: string;
  employeeCode: string;
  employeeName: string;
  departmentId?: string | null;
  departmentName?: string | null;
  designationName?: string | null;
  fuelType?: string | null;
  allocatedLitres: number;
  ratePerLitre: number;
  fullMonthlyAllowance: number;
  calendarDays: number;
  eligiblePayableDays: number;
  absentDaysDeducted: number;
  unroundedPayableAllowance: number;
  adjustmentAmount: number;
  adjustmentRemarks?: string | null;
  finalPayableAllowance: number;
  calculationStatus?: string | null;
  isIncludedInPayroll?: boolean;
  source: 'FUEL_CALC' | 'PAYROLL_FINALIZED' | 'PAYROLL_DRAFT';
  remarks?: string | null;
}

export interface FuelAllowanceEmployeeRow {
  srNo: number;
  employeeDbId: string;
  empId: string;
  employeeName: string;
  departmentId: string;
  departmentName: string;
  designationName: string;
  fuelType: string;
  allocatedLitres: number;
  ratePerLitre: number;
  fullMonthlyAllowance: number;
  calendarDays: number;
  eligiblePayableDays: number;
  absentDaysDeducted: number;
  adjustmentAmount: number;
  finalPayableAllowance: number;
  calculationStatus: string;
  isIncludedInPayroll: boolean;
  source: 'FUEL_CALC' | 'PAYROLL_FINALIZED' | 'PAYROLL_DRAFT';
  remarks: string;
}

export interface FuelAllowanceDepartmentRow {
  srNo: number;
  departmentKey: string;
  departmentName: string;
  headcount: number;
  allocatedLitres: number;
  fullMonthlyAllowance: number;
  adjustmentAmount: number;
  finalPayableAllowance: number;
  averageAllowance: number;
}

export interface FuelAllowanceTotals {
  headcount: number;
  departmentCount: number;
  allocatedLitres: number;
  fullMonthlyAllowance: number;
  adjustmentAmount: number;
  finalPayableAllowance: number;
  averageAllowance: number;
  includedInPayrollCount: number;
  flaggedCount: number;
  petrolCount: number;
  dieselCount: number;
  otherFuelCount: number;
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

function compareDepartmentNames(a: string, b: string): number {
  const nameA = String(a || 'Unassigned').trim() || 'Unassigned';
  const nameB = String(b || 'Unassigned').trim() || 'Unassigned';
  const unassignedA = nameA.toLowerCase() === 'unassigned';
  const unassignedB = nameB.toLowerCase() === 'unassigned';
  if (unassignedA && unassignedB) return 0;
  if (unassignedA !== unassignedB) return unassignedA ? 1 : -1;
  return nameA.localeCompare(nameB, undefined, { sensitivity: 'base' });
}

export function formatFuelTypeLabel(fuelType?: string | null): string {
  const upper = String(fuelType || '').trim().toUpperCase();
  if (!upper) return '—';
  if (upper === 'HIGH_OCTANE') return 'High Octane';
  if (upper === 'PETROL') return 'Petrol';
  if (upper === 'DIESEL') return 'Diesel';
  if (upper === 'CNG') return 'CNG';
  return upper.replace(/_/g, ' ');
}

export function buildMonthlyFuelAllowanceReport(
  inputs: FuelAllowanceInputRow[],
  options: { onlyWithAmount?: boolean; fuelType?: string } = {}
): {
  employeeRows: FuelAllowanceEmployeeRow[];
  departmentRows: FuelAllowanceDepartmentRow[];
  totals: FuelAllowanceTotals;
} {
  const onlyWithAmount = options.onlyWithAmount !== false;
  const fuelTypeFilter = String(options.fuelType || 'ALL').trim().toUpperCase();

  const filtered = inputs.filter((r) => {
    if (fuelTypeFilter && fuelTypeFilter !== 'ALL') {
      const ft = String(r.fuelType || '').trim().toUpperCase();
      if (ft !== fuelTypeFilter) return false;
    }
    if (onlyWithAmount) {
      return num(r.finalPayableAllowance) > 0 || num(r.fullMonthlyAllowance) > 0 || num(r.allocatedLitres) > 0;
    }
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    const cmp = compareDepartmentNames(a.departmentName || 'Unassigned', b.departmentName || 'Unassigned');
    if (cmp !== 0) return cmp;
    return compareEmpCode(a.employeeCode, b.employeeCode);
  });

  const employeeRows: FuelAllowanceEmployeeRow[] = [];
  const deptMap = new Map<string, FuelAllowanceDepartmentRow>();

  const totals: FuelAllowanceTotals = {
    headcount: 0,
    departmentCount: 0,
    allocatedLitres: 0,
    fullMonthlyAllowance: 0,
    adjustmentAmount: 0,
    finalPayableAllowance: 0,
    averageAllowance: 0,
    includedInPayrollCount: 0,
    flaggedCount: 0,
    petrolCount: 0,
    dieselCount: 0,
    otherFuelCount: 0,
  };

  for (let i = 0; i < sorted.length; i++) {
    const r = sorted[i];
    const allocatedLitres = round2(num(r.allocatedLitres));
    const ratePerLitre = round2(num(r.ratePerLitre));
    const fullMonthlyAllowance = round2(
      num(r.fullMonthlyAllowance) > 0
        ? num(r.fullMonthlyAllowance)
        : allocatedLitres > 0 && ratePerLitre > 0
        ? allocatedLitres * ratePerLitre
        : num(r.finalPayableAllowance)
    );
    const adjustmentAmount = round2(num(r.adjustmentAmount));
    const finalPayableAllowance = round2(num(r.finalPayableAllowance));
    const deptName = String(r.departmentName || 'Unassigned').trim() || 'Unassigned';
    const deptKey = r.departmentId || deptName.toLowerCase();
    const rawFt = String(r.fuelType || '').trim().toUpperCase();
    const status = String(r.calculationStatus || (r.source === 'PAYROLL_DRAFT' ? 'DRAFT' : 'FINALIZED')).trim();

    const row: FuelAllowanceEmployeeRow = {
      srNo: i + 1,
      employeeDbId: r.employeeDbId,
      empId: String(r.employeeCode || '').trim(),
      employeeName: String(r.employeeName || '').trim(),
      departmentId: r.departmentId || '',
      departmentName: deptName,
      designationName: String(r.designationName || '').trim(),
      fuelType: formatFuelTypeLabel(r.fuelType),
      allocatedLitres,
      ratePerLitre,
      fullMonthlyAllowance,
      calendarDays: Math.max(0, Math.round(num(r.calendarDays))),
      eligiblePayableDays: round2(num(r.eligiblePayableDays)),
      absentDaysDeducted: round2(num(r.absentDaysDeducted)),
      adjustmentAmount,
      finalPayableAllowance,
      calculationStatus: status,
      isIncludedInPayroll: r.isIncludedInPayroll !== false,
      source: r.source,
      remarks: String(r.adjustmentRemarks || r.remarks || '').trim(),
    };
    employeeRows.push(row);

    let d = deptMap.get(deptKey);
    if (!d) {
      d = {
        srNo: 0,
        departmentKey: deptKey,
        departmentName: deptName,
        headcount: 0,
        allocatedLitres: 0,
        fullMonthlyAllowance: 0,
        adjustmentAmount: 0,
        finalPayableAllowance: 0,
        averageAllowance: 0,
      };
      deptMap.set(deptKey, d);
    }
    d.headcount += 1;
    d.allocatedLitres = round2(d.allocatedLitres + allocatedLitres);
    d.fullMonthlyAllowance = round2(d.fullMonthlyAllowance + fullMonthlyAllowance);
    d.adjustmentAmount = round2(d.adjustmentAmount + adjustmentAmount);
    d.finalPayableAllowance = round2(d.finalPayableAllowance + finalPayableAllowance);

    totals.headcount += 1;
    totals.allocatedLitres = round2(totals.allocatedLitres + allocatedLitres);
    totals.fullMonthlyAllowance = round2(totals.fullMonthlyAllowance + fullMonthlyAllowance);
    totals.adjustmentAmount = round2(totals.adjustmentAmount + adjustmentAmount);
    totals.finalPayableAllowance = round2(totals.finalPayableAllowance + finalPayableAllowance);
    if (row.isIncludedInPayroll) totals.includedInPayrollCount += 1;
    if (status.toUpperCase().includes('FLAG')) totals.flaggedCount += 1;
    if (rawFt === 'PETROL') totals.petrolCount += 1;
    else if (rawFt === 'DIESEL') totals.dieselCount += 1;
    else if (rawFt) totals.otherFuelCount += 1;
  }

  const departmentRows = Array.from(deptMap.values())
    .sort((a, b) => compareDepartmentNames(a.departmentName, b.departmentName))
    .map((d, idx) => ({
      ...d,
      srNo: idx + 1,
      averageAllowance: d.headcount > 0 ? round2(d.finalPayableAllowance / d.headcount) : 0,
    }));

  totals.departmentCount = departmentRows.length;
  totals.averageAllowance =
    totals.headcount > 0 ? round2(totals.finalPayableAllowance / totals.headcount) : 0;

  return { employeeRows, departmentRows, totals };
}

export function buildFuelAllowanceDetailMatrix(
  companyName: string,
  subtitle: string,
  rows: FuelAllowanceEmployeeRow[],
  totals: FuelAllowanceTotals
): (string | number)[][] {
  const headers = [
    'Sr. No.',
    'Emp. ID',
    'Employee Name',
    'Department',
    'Designation',
    'Fuel Type',
    'Litres',
    'Rate / Ltr',
    'Full Allowance',
    'Cal. Days',
    'Payable Days',
    'Absent Ded.',
    'Adjustment',
    'Net Fuel Payable',
    'Status',
    'Remarks',
  ];

  return [
    [companyName],
    [subtitle],
    headers,
    ...rows.map((r) => [
      r.srNo,
      r.empId,
      r.employeeName,
      r.departmentName,
      r.designationName,
      r.fuelType,
      r.allocatedLitres,
      r.ratePerLitre,
      r.fullMonthlyAllowance,
      r.calendarDays,
      r.eligiblePayableDays,
      r.absentDaysDeducted,
      r.adjustmentAmount,
      r.finalPayableAllowance,
      r.calculationStatus,
      r.remarks,
    ]),
    [
      '',
      '',
      'GRAND TOTAL',
      `${totals.departmentCount} Depts`,
      `${totals.headcount} Staff`,
      '',
      totals.allocatedLitres,
      '',
      totals.fullMonthlyAllowance,
      '',
      '',
      '',
      totals.adjustmentAmount,
      totals.finalPayableAllowance,
      '',
      '',
    ],
  ];
}

export function buildFuelAllowanceSummaryMatrix(
  companyName: string,
  subtitle: string,
  rows: FuelAllowanceDepartmentRow[],
  totals: FuelAllowanceTotals
): (string | number)[][] {
  const headers = [
    'Sr. No.',
    'Department',
    'Beneficiaries',
    'Total Litres',
    'Full Monthly Allowance',
    'Adjustments',
    'Net Fuel Payable',
    'Avg. / Employee',
  ];

  return [
    [companyName],
    [subtitle],
    headers,
    ...rows.map((d) => [
      d.srNo,
      d.departmentName,
      d.headcount,
      d.allocatedLitres,
      d.fullMonthlyAllowance,
      d.adjustmentAmount,
      d.finalPayableAllowance,
      d.averageAllowance,
    ]),
    [
      '',
      'GRAND TOTAL',
      totals.headcount,
      totals.allocatedLitres,
      totals.fullMonthlyAllowance,
      totals.adjustmentAmount,
      totals.finalPayableAllowance,
      totals.averageAllowance,
    ],
  ];
}
