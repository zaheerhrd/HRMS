import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFuelAllocationExcelRows,
  buildFuelAllocationReport,
  buildFuelAllocationSummaryExcelRows,
  type FuelAllocationRawRow,
} from './fuelAllocationReport.ts';

const SAMPLE_ROWS: FuelAllocationRawRow[] = [
  {
    id: 'a1',
    companyId: 'c1',
    companyName: 'Continental Plastic Industries',
    employeeUuid: 'e1',
    employeeCode: 'EMP-101',
    employeeName: 'Ali Raza',
    departmentId: 'd1',
    departmentName: 'Sales',
    designationName: 'Manager',
    fuelType: 'PETROL',
    allocatedLitres: 100,
    effectiveFrom: '2026-01-01',
    effectiveTo: '2026-06-30',
    isCurrent: false,
    status: 'INACTIVE',
    remarks: 'Initial allocation',
    createdByName: 'HR Admin',
    createdAt: '2026-01-01T08:00:00Z',
  },
  {
    id: 'a2',
    companyId: 'c1',
    companyName: 'Continental Plastic Industries',
    employeeUuid: 'e1',
    employeeCode: 'EMP-101',
    employeeName: 'Ali Raza',
    departmentId: 'd1',
    departmentName: 'Sales',
    designationName: 'Manager',
    fuelType: 'PETROL',
    allocatedLitres: 140,
    effectiveFrom: '2026-07-01',
    effectiveTo: null,
    isCurrent: true,
    status: 'ACTIVE',
    remarks: 'Revised upward for territory expansion',
    createdByName: 'HR Admin',
    createdAt: '2026-07-01T09:00:00Z',
  },
  {
    id: 'a3',
    companyId: 'c1',
    companyName: 'Continental Plastic Industries',
    employeeUuid: 'e2',
    employeeCode: 'EMP-102',
    employeeName: 'Bilal Khan',
    departmentId: 'd2',
    departmentName: 'Logistics',
    designationName: 'Officer',
    fuelType: 'PETROL',
    allocatedLitres: 80,
    effectiveFrom: '2026-02-01',
    effectiveTo: '2026-08-01',
    isCurrent: false,
    status: 'ACTIVE',
    remarks: 'Superseded',
    createdByName: 'HR Admin',
    createdAt: '2026-02-01T08:00:00Z',
  },
  {
    id: 'a4',
    companyId: 'c1',
    companyName: 'Continental Plastic Industries',
    employeeUuid: 'e2',
    employeeCode: 'EMP-102',
    employeeName: 'Bilal Khan',
    departmentId: 'd2',
    departmentName: 'Logistics',
    designationName: 'Officer',
    fuelType: 'DIESEL',
    allocatedLitres: 80,
    effectiveFrom: '2026-08-01',
    effectiveTo: null,
    isCurrent: true,
    status: 'ACTIVE',
    remarks: 'Switched vehicle to diesel',
    createdByName: 'HR Admin',
    createdAt: '2026-08-01T08:00:00Z',
  },
];

test('buildFuelAllocationReport tracks deactivated old row and new increased entry', () => {
  const { rows, employeeSummary, summary } = buildFuelAllocationReport(SAMPLE_ROWS);

  assert.equal(rows.length, 4);
  const aliOld = rows.find((r) => r.id === 'a1')!;
  const aliNew = rows.find((r) => r.id === 'a2')!;
  assert.equal(aliOld.revisionNo, 1);
  assert.equal(aliOld.changeType, 'INITIAL');
  assert.equal(aliOld.recordStateLabel, 'Deactivated (Old)');

  assert.equal(aliNew.revisionNo, 2);
  assert.equal(aliNew.previousLitres, 100);
  assert.equal(aliNew.allocatedLitres, 140);
  assert.equal(aliNew.litresChange, 40);
  assert.equal(aliNew.percentChange, 40);
  assert.equal(aliNew.changeType, 'INCREASED');
  assert.equal(aliNew.recordStateLabel, 'Active (Current)');

  const bilalNew = rows.find((r) => r.id === 'a4')!;
  assert.equal(bilalNew.changeType, 'FUEL_TYPE_CHANGED');
  assert.equal(bilalNew.changeLabel, 'Petrol → Diesel');

  const aliSum = employeeSummary.find((e) => e.employeeCode === 'EMP-101')!;
  assert.equal(aliSum.initialLitres, 100);
  assert.equal(aliSum.currentLitres, 140);
  assert.equal(aliSum.netLitresChange, 40);
  assert.equal(aliSum.deactivatedCount, 1);
  assert.equal(aliSum.activeCount, 1);

  assert.equal(summary.totalEmployees, 2);
  assert.equal(summary.totalRecords, 4);
  assert.equal(summary.activeCurrentCount, 2);
  assert.equal(summary.deactivatedCount, 2);
  assert.equal(summary.increasedCount, 1);
  assert.equal(summary.fuelTypeChangedCount, 1);
  assert.equal(summary.currentTotalLitres, 220);
  assert.equal(summary.netLitresChange, 40);
});

test('filtering to INCREASED preserves prior litres comparison', () => {
  const { rows } = buildFuelAllocationReport(SAMPLE_ROWS, { changeType: 'INCREASED' });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, 'a2');
  assert.equal(rows[0].previousLitres, 100);
  assert.equal(rows[0].litresChange, 40);
  assert.equal(rows[0].revisionNo, 2);
});

test('filtering to INACTIVE_OR_SUPERSEDED returns only old entries', () => {
  const { rows } = buildFuelAllocationReport(SAMPLE_ROWS, { statusFilter: 'INACTIVE_OR_SUPERSEDED' });
  assert.deepEqual(rows.map((r) => r.id), ['a1', 'a3']);
});

test('Excel row builders produce readable headers and accurate values', () => {
  const { rows, employeeSummary } = buildFuelAllocationReport(SAMPLE_ROWS);
  const detail = buildFuelAllocationExcelRows(rows);
  const summaryRows = buildFuelAllocationSummaryExcelRows(employeeSummary);
  assert.equal(detail.length, 4);
  assert.equal(detail[1]['Prev. Litres'], 100);
  assert.equal(detail[1]['Allocated Litres'], 140);
  assert.equal(detail[1]['Change (L)'], 40);
  assert.equal(summaryRows.length, 2);
  assert.equal(summaryRows[0]['Net Change (L)'], 40);
});
