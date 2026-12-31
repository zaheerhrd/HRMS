/**
 * Fuel Allocation Report (HR-FAR-02)
 * Tracks employee fuel allocation entries, deactivated/superseded records,
 * and revision deltas (previous litres -> new litres) across time.
 */

export type FuelAllocationChangeType =
  | 'INITIAL'
  | 'INCREASED'
  | 'DECREASED'
  | 'FUEL_TYPE_CHANGED'
  | 'NO_CHANGE';

export type FuelAllocationStatusFilter =
  | 'ALL'
  | 'CURRENT_ONLY'
  | 'ACTIVE'
  | 'INACTIVE_OR_SUPERSEDED'
  | 'REVISED_ONLY';

export interface FuelAllocationRawRow {
  id: string;
  companyId: string;
  companyName?: string | null;
  employeeUuid: string;
  employeeCode: string;
  employeeName: string;
  departmentId?: string | null;
  departmentName?: string | null;
  designationName?: string | null;
  fuelType?: string | null;
  allocatedLitres: number | string;
  effectiveFrom: string;
  effectiveTo?: string | null;
  isCurrent: boolean;
  status: string;
  remarks?: string | null;
  createdByName?: string | null;
  createdAt?: string | Date | null;
  updatedAt?: string | Date | null;
}

export interface FuelAllocationDetailRow {
  srNo: number;
  id: string;
  companyId: string;
  companyName: string;
  employeeUuid: string;
  employeeCode: string;
  employeeName: string;
  departmentId: string;
  departmentName: string;
  designationName: string;
  revisionNo: number;
  totalRevisions: number;
  fuelType: string;
  fuelTypeLabel: string;
  previousFuelType: string | null;
  previousFuelTypeLabel: string | null;
  previousLitres: number | null;
  allocatedLitres: number;
  litresChange: number | null;
  percentChange: number | null;
  changeType: FuelAllocationChangeType;
  changeLabel: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  isCurrent: boolean;
  status: string;
  recordStateLabel: string;
  remarks: string;
  createdByName: string;
  createdAt: string | null;
}

export interface FuelAllocationEmployeeSummaryRow {
  srNo: number;
  employeeUuid: string;
  employeeCode: string;
  employeeName: string;
  companyName: string;
  departmentName: string;
  designationName: string;
  initialLitres: number;
  currentLitres: number;
  netLitresChange: number;
  percentChange: number | null;
  totalRevisions: number;
  activeCount: number;
  deactivatedCount: number;
  currentFuelTypeLabel: string;
  currentStatusLabel: string;
  lastEffectiveFrom: string;
  hasChange: boolean;
}

export interface FuelAllocationSummary {
  totalEmployees: number;
  totalRecords: number;
  activeCurrentCount: number;
  deactivatedCount: number;
  increasedCount: number;
  decreasedCount: number;
  fuelTypeChangedCount: number;
  currentTotalLitres: number;
  netLitresChange: number;
}

export interface FuelAllocationFilterOptions {
  fuelType?: string;
  statusFilter?: string;
  changeType?: string;
  fromDate?: string | null;
  toDate?: string | null;
  search?: string;
  departmentId?: string | null;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function formatFuelType(raw?: string | null): string {
  const upper = String(raw || '').trim().toUpperCase();
  if (!upper) return '—';
  if (upper === 'PETROL') return 'Petrol';
  if (upper === 'DIESEL') return 'Diesel';
  if (upper === 'HIGH_OCTANE' || upper === 'HOBC') return 'High Octane';
  if (upper === 'CNG') return 'CNG';
  return upper
    .split('_')
    .map((p) => (p ? p[0] + p.slice(1).toLowerCase() : ''))
    .join(' ');
}

export function computeRecordStateLabel(isCurrent: boolean, status: string): string {
  const upper = String(status || 'ACTIVE').trim().toUpperCase();
  if (upper === 'INACTIVE') return isCurrent ? 'Inactive (Deactivated)' : 'Deactivated (Old)';
  if (upper === 'SUSPENDED') return isCurrent ? 'Suspended' : 'Suspended (Old)';
  if (isCurrent) return 'Active (Current)';
  return 'Superseded (Old)';
}

export function computeChangeLabel(
  changeType: FuelAllocationChangeType,
  previousFuelTypeLabel: string | null,
  fuelTypeLabel: string,
  litresChange: number | null
): string {
  const fuelChanged = previousFuelTypeLabel && previousFuelTypeLabel !== fuelTypeLabel;
  if (changeType === 'INITIAL') return 'Initial Allocation';
  if (changeType === 'INCREASED') {
    const base = `Increased (+${round2(litresChange || 0)} L)`;
    return fuelChanged ? `${base} • ${previousFuelTypeLabel} → ${fuelTypeLabel}` : base;
  }
  if (changeType === 'DECREASED') {
    const base = `Decreased (${round2(litresChange || 0)} L)`;
    return fuelChanged ? `${base} • ${previousFuelTypeLabel} → ${fuelTypeLabel}` : base;
  }
  if (changeType === 'FUEL_TYPE_CHANGED') {
    return `${previousFuelTypeLabel || '—'} → ${fuelTypeLabel}`;
  }
  return 'No Change';
}

function toSortTimestamp(val?: string | Date | null): number {
  if (!val) return 0;
  const d = val instanceof Date ? val : new Date(val);
  return Number.isNaN(d.getTime()) ? 0 : d.getTime();
}

function normalizeDateKey(val?: string | null): string {
  if (!val) return '';
  const s = String(val).trim();
  const match = s.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : s;
}

/**
 * Builds the Fuel Allocation Report with full chronological revision lineage per employee.
 * Important: lineage (revisionNo, previousLitres, litresChange) is computed BEFORE applying
 * date/status/change filters so filtered reports still show accurate before/after comparisons.
 */
export function buildFuelAllocationReport(
  rawRows: FuelAllocationRawRow[],
  options: FuelAllocationFilterOptions = {}
): {
  rows: FuelAllocationDetailRow[];
  employeeSummary: FuelAllocationEmployeeSummaryRow[];
  summary: FuelAllocationSummary;
} {
  // 1. Group rows by employee and compute chronological revision lineage
  const byEmployee = new Map<string, FuelAllocationRawRow[]>();
  for (const r of rawRows) {
    const key = r.employeeUuid || r.employeeCode;
    const list = byEmployee.get(key) || [];
    list.push(r);
    byEmployee.set(key, list);
  }

  const enrichedAll: FuelAllocationDetailRow[] = [];
  const summaryByEmployeeAll = new Map<string, FuelAllocationEmployeeSummaryRow>();

  for (const [, empRows] of byEmployee.entries()) {
    const sorted = [...empRows].sort((a, b) => {
      const dateCmp = normalizeDateKey(a.effectiveFrom).localeCompare(normalizeDateKey(b.effectiveFrom));
      if (dateCmp !== 0) return dateCmp;
      const createdCmp = toSortTimestamp(a.createdAt) - toSortTimestamp(b.createdAt);
      if (createdCmp !== 0) return createdCmp;
      // Put inactive/superseded rows before current rows when effective date & timestamp match
      if (a.isCurrent !== b.isCurrent) return a.isCurrent ? 1 : -1;
      return String(a.id).localeCompare(String(b.id));
    });

    const totalRevisions = sorted.length;
    let prevRow: FuelAllocationDetailRow | null = null;
    const empDetailRows: FuelAllocationDetailRow[] = [];

    sorted.forEach((raw, idx) => {
      const allocatedLitres = round2(Number(raw.allocatedLitres || 0));
      const fuelType = String(raw.fuelType || 'PETROL').trim().toUpperCase();
      const fuelTypeLabel = formatFuelType(fuelType);
      const status = String(raw.status || 'ACTIVE').trim().toUpperCase();

      const previousLitres = prevRow ? prevRow.allocatedLitres : null;
      const previousFuelType = prevRow ? prevRow.fuelType : null;
      const previousFuelTypeLabel = prevRow ? prevRow.fuelTypeLabel : null;
      const litresChange = previousLitres !== null ? round2(allocatedLitres - previousLitres) : null;
      const percentChange =
        previousLitres !== null && previousLitres > 0 && litresChange !== null
          ? round2((litresChange / previousLitres) * 100)
          : null;

      let changeType: FuelAllocationChangeType;
      if (prevRow === null) {
        changeType = 'INITIAL';
      } else if (litresChange !== null && litresChange > 0) {
        changeType = 'INCREASED';
      } else if (litresChange !== null && litresChange < 0) {
        changeType = 'DECREASED';
      } else if (previousFuelType && previousFuelType !== fuelType) {
        changeType = 'FUEL_TYPE_CHANGED';
      } else {
        changeType = 'NO_CHANGE';
      }

      const detail: FuelAllocationDetailRow = {
        srNo: 0,
        id: raw.id,
        companyId: raw.companyId,
        companyName: String(raw.companyName || '—'),
        employeeUuid: raw.employeeUuid,
        employeeCode: String(raw.employeeCode || '—'),
        employeeName: String(raw.employeeName || '—'),
        departmentId: String(raw.departmentId || ''),
        departmentName: String(raw.departmentName || 'Unassigned'),
        designationName: String(raw.designationName || '—'),
        revisionNo: idx + 1,
        totalRevisions,
        fuelType,
        fuelTypeLabel,
        previousFuelType,
        previousFuelTypeLabel,
        previousLitres,
        allocatedLitres,
        litresChange,
        percentChange,
        changeType,
        changeLabel: computeChangeLabel(changeType, previousFuelTypeLabel, fuelTypeLabel, litresChange),
        effectiveFrom: normalizeDateKey(raw.effectiveFrom),
        effectiveTo: raw.effectiveTo ? normalizeDateKey(raw.effectiveTo) : null,
        isCurrent: Boolean(raw.isCurrent),
        status,
        recordStateLabel: computeRecordStateLabel(Boolean(raw.isCurrent), status),
        remarks: String(raw.remarks || '').trim(),
        createdByName: String(raw.createdByName || '—'),
        createdAt: raw.createdAt
          ? (raw.createdAt instanceof Date ? raw.createdAt.toISOString() : String(raw.createdAt))
          : null,
      };

      empDetailRows.push(detail);
      prevRow = detail;
    });

    const first = empDetailRows[0];
    const latest = empDetailRows[empDetailRows.length - 1];
    const activeCurrent = [...empDetailRows].reverse().find((r) => r.isCurrent && r.status === 'ACTIVE');
    const chosenCurrent = activeCurrent || latest;

    const netChange = round2(chosenCurrent.allocatedLitres - first.allocatedLitres);
    const pct = first.allocatedLitres > 0 ? round2((netChange / first.allocatedLitres) * 100) : null;
    const activeCount = empDetailRows.filter((r) => r.isCurrent && r.status === 'ACTIVE').length;
    const deactivatedCount = empDetailRows.filter((r) => !r.isCurrent || r.status !== 'ACTIVE').length;

    summaryByEmployeeAll.set(first.employeeUuid || first.employeeCode, {
      srNo: 0,
      employeeUuid: first.employeeUuid,
      employeeCode: first.employeeCode,
      employeeName: first.employeeName,
      companyName: chosenCurrent.companyName,
      departmentName: chosenCurrent.departmentName,
      designationName: chosenCurrent.designationName,
      initialLitres: first.allocatedLitres,
      currentLitres: chosenCurrent.allocatedLitres,
      netLitresChange: netChange,
      percentChange: pct,
      totalRevisions: empDetailRows.length,
      activeCount,
      deactivatedCount,
      currentFuelTypeLabel: chosenCurrent.fuelTypeLabel,
      currentStatusLabel: chosenCurrent.recordStateLabel,
      lastEffectiveFrom: chosenCurrent.effectiveFrom,
      hasChange: empDetailRows.length > 1 || netChange !== 0,
    });

    enrichedAll.push(...empDetailRows);
  }

  // 2. Apply user filters while keeping lineage intact
  const deptFilter = String(options.departmentId || '').trim();
  const fuelTypeFilter = String(options.fuelType || 'ALL').trim().toUpperCase();
  const statusFilter = String(options.statusFilter || 'ALL').trim().toUpperCase();
  const changeTypeFilter = String(options.changeType || 'ALL').trim().toUpperCase();
  const fromDate = options.fromDate ? normalizeDateKey(options.fromDate) : '';
  const toDate = options.toDate ? normalizeDateKey(options.toDate) : '';
  const search = String(options.search || '').trim().toLowerCase();

  const filtered = enrichedAll.filter((r) => {
    if (deptFilter && deptFilter !== 'ALL' && r.departmentId !== deptFilter) return false;
    if (fuelTypeFilter && fuelTypeFilter !== 'ALL' && r.fuelType !== fuelTypeFilter) return false;

    if (statusFilter === 'CURRENT_ONLY' && !r.isCurrent) return false;
    if (statusFilter === 'ACTIVE' && !(r.isCurrent && r.status === 'ACTIVE')) return false;
    if (statusFilter === 'INACTIVE_OR_SUPERSEDED' && r.isCurrent && r.status === 'ACTIVE') return false;
    if (statusFilter === 'REVISED_ONLY' && r.totalRevisions < 2) return false;

    if (changeTypeFilter && changeTypeFilter !== 'ALL' && r.changeType !== changeTypeFilter) return false;
    if (fromDate && r.effectiveFrom < fromDate) return false;
    if (toDate && r.effectiveFrom > toDate) return false;

    if (search) {
      const hay = [
        r.employeeCode,
        r.employeeName,
        r.departmentName,
        r.designationName,
        r.companyName,
        r.fuelTypeLabel,
        r.recordStateLabel,
        r.remarks,
        r.createdByName,
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(search)) return false;
    }

    return true;
  });

  // Sort detail rows by department -> employeeCode -> revisionNo ASC (reads cleanly like a revision ledger)
  filtered.sort((a, b) => {
    const codeCmp = a.employeeCode.localeCompare(b.employeeCode, undefined, { numeric: true });
    if (codeCmp !== 0) return codeCmp;
    return a.revisionNo - b.revisionNo;
  });

  filtered.forEach((row, idx) => {
    row.srNo = idx + 1;
  });

  // Employee summary includes only employees matching filtered rows
  const matchingEmpKeys = new Set(filtered.map((r) => r.employeeUuid || r.employeeCode));
  const employeeSummary = Array.from(summaryByEmployeeAll.entries())
    .filter(([key]) => matchingEmpKeys.has(key))
    .map(([, s]) => ({ ...s }))
    .sort((a, b) => a.employeeCode.localeCompare(b.employeeCode, undefined, { numeric: true }));

  employeeSummary.forEach((s, idx) => {
    s.srNo = idx + 1;
  });

  const activeCurrentCount = filtered.filter((r) => r.isCurrent && r.status === 'ACTIVE').length;
  const deactivatedCount = filtered.filter((r) => !r.isCurrent || r.status !== 'ACTIVE').length;
  const increasedCount = filtered.filter((r) => r.changeType === 'INCREASED').length;
  const decreasedCount = filtered.filter((r) => r.changeType === 'DECREASED').length;
  const fuelTypeChangedCount = filtered.filter((r) => r.changeType === 'FUEL_TYPE_CHANGED').length;
  const currentTotalLitres = round2(
    filtered
      .filter((r) => r.isCurrent && r.status === 'ACTIVE')
      .reduce((acc, r) => acc + r.allocatedLitres, 0)
  );
  const netLitresChange = round2(
    filtered.reduce((acc, r) => acc + (r.litresChange ?? 0), 0)
  );

  return {
    rows: filtered,
    employeeSummary,
    summary: {
      totalEmployees: employeeSummary.length,
      totalRecords: filtered.length,
      activeCurrentCount,
      deactivatedCount,
      increasedCount,
      decreasedCount,
      fuelTypeChangedCount,
      currentTotalLitres,
      netLitresChange,
    },
  };
}

export function buildFuelAllocationExcelRows(rows: FuelAllocationDetailRow[]): Record<string, string | number>[] {
  return rows.map((r) => ({
    'Sr.': r.srNo,
    'Emp Code': r.employeeCode,
    'Employee Name': r.employeeName,
    Company: r.companyName,
    Department: r.departmentName,
    Designation: r.designationName,
    'Rev #': `Rev ${r.revisionNo} of ${r.totalRevisions}`,
    'Fuel Type': r.fuelTypeLabel,
    'Prev. Litres': r.previousLitres ?? '',
    'Allocated Litres': r.allocatedLitres,
    'Change (L)': r.litresChange ?? '',
    'Change (%)': r.percentChange !== null ? `${r.percentChange > 0 ? '+' : ''}${r.percentChange}%` : '',
    'Change Type': r.changeLabel,
    'Effective From': r.effectiveFrom,
    'Effective To': r.effectiveTo || 'Ongoing',
    Status: r.recordStateLabel,
    Remarks: r.remarks || '',
    'Recorded By': r.createdByName,
  }));
}

export function buildFuelAllocationSummaryExcelRows(
  rows: FuelAllocationEmployeeSummaryRow[]
): Record<string, string | number>[] {
  return rows.map((s) => ({
    'Sr.': s.srNo,
    'Emp Code': s.employeeCode,
    'Employee Name': s.employeeName,
    Company: s.companyName,
    Department: s.departmentName,
    Designation: s.designationName,
    'Fuel Type': s.currentFuelTypeLabel,
    'Initial Litres': s.initialLitres,
    'Current Litres': s.currentLitres,
    'Net Change (L)': s.netLitresChange,
    'Change (%)': s.percentChange !== null ? `${s.percentChange > 0 ? '+' : ''}${s.percentChange}%` : '',
    'Total Entries': s.totalRevisions,
    'Active Entries': s.activeCount,
    'Old / Deactivated': s.deactivatedCount,
    'Last Effective Date': s.lastEffectiveFrom,
    'Current Status': s.currentStatusLabel,
  }));
}
