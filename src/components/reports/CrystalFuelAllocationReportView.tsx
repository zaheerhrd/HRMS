import React, { useCallback, useEffect, useState } from 'react';
import * as XLSX from '../../utils/excelAdapter.ts';
import {
  ArrowRight,
  Fuel,
  History,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatDate } from '../../utils/dateUtils';
import {
  buildFuelAllocationExcelRows,
  buildFuelAllocationSummaryExcelRows,
  type FuelAllocationDetailRow,
  type FuelAllocationEmployeeSummaryRow,
  type FuelAllocationSummary,
} from '../../utils/fuelAllocationReport';
import {
  CrystalLeavePdfColumn,
  CrystalLeavePdfFooterCell,
  exportCrystalLeaveReportToPDF,
} from '../../utils/crystalLeavePdfExport';
import {
  CrystalLeaveReportShell,
} from './CrystalLeaveReportShell';

interface OptionCompany {
  id: string;
  companyName: string;
  companyCode?: string;
}

interface OptionDepartment {
  id: string;
  departmentName: string;
}

interface FuelAllocationPayload {
  meta: {
    formCode: string;
    title: string;
    companyId: string | null;
    companyName: string;
    fromDate: string | null;
    toDate: string | null;
    generatedAt: string;
    generatedBy: string;
  };
  companies: OptionCompany[];
  departments: OptionDepartment[];
  rows: FuelAllocationDetailRow[];
  employeeSummary: FuelAllocationEmployeeSummaryRow[];
  summary: FuelAllocationSummary;
}

export interface CrystalFuelAllocationReportViewProps {
  initialCompanyId?: string;
  initialDepartmentId?: string;
  initialFuelType?: string;
  initialStatusFilter?: string;
  initialChangeType?: string;
  initialFromDate?: string;
  initialToDate?: string;
  initialSearch?: string;
  initialShowKpi?: boolean;
  initialShowSignatures?: boolean;
  onBack?: () => void;
}

const INPUT_CLS =
  'px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/30';

function fmtLitres(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(Number(n))) return '—';
  const v = Number(n);
  return v.toLocaleString('en-PK', {
    minimumFractionDigits: Math.abs(v % 1) > 0.001 ? 2 : 0,
    maximumFractionDigits: 2,
  });
}

function fmtDelta(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(Number(n))) return '—';
  const v = Number(n);
  if (v === 0) return '0 L';
  return `${v > 0 ? '+' : ''}${fmtLitres(v)} L`;
}

function fmtDateRange(fromDate: string, toDate: string): string {
  if (fromDate && toDate) return `${formatDate(fromDate)} to ${formatDate(toDate)}`;
  if (fromDate) return `From ${formatDate(fromDate)}`;
  if (toDate) return `Up to ${formatDate(toDate)}`;
  return 'All Allocation History';
}

function statusPillClasses(label: string): string {
  const s = label.toUpperCase();
  if (s.includes('ACTIVE (CURRENT)')) return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (s.includes('DEACTIVATED') || s.includes('INACTIVE')) return 'bg-rose-50 text-rose-700 border-rose-200';
  if (s.includes('SUSPENDED')) return 'bg-amber-50 text-amber-700 border-amber-200';
  return 'bg-slate-100 text-slate-700 border-slate-200';
}

function changePillClasses(changeType: string): string {
  if (changeType === 'INCREASED') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (changeType === 'DECREASED') return 'bg-rose-50 text-rose-700 border-rose-200';
  if (changeType === 'FUEL_TYPE_CHANGED') return 'bg-indigo-50 text-indigo-700 border-indigo-200';
  if (changeType === 'INITIAL') return 'bg-sky-50 text-sky-700 border-sky-200';
  return 'bg-slate-100 text-slate-600 border-slate-200';
}

export const CrystalFuelAllocationReportView: React.FC<CrystalFuelAllocationReportViewProps> = ({
  initialCompanyId = '',
  initialDepartmentId = 'ALL',
  initialFuelType = 'ALL',
  initialStatusFilter = 'ALL',
  initialChangeType = 'ALL',
  initialFromDate = '',
  initialToDate = '',
  initialSearch = '',
  initialShowKpi = true,
  initialShowSignatures = true,
  onBack,
}) => {
  const { authFetch } = useAuth();
  const [companyId, setCompanyId] = useState(initialCompanyId);
  const [departmentId, setDepartmentId] = useState(initialDepartmentId || 'ALL');
  const [fuelType, setFuelType] = useState(initialFuelType || 'ALL');
  const [statusFilter, setStatusFilter] = useState(initialStatusFilter || 'ALL');
  const [changeType, setChangeType] = useState(initialChangeType || 'ALL');
  const [fromDate, setFromDate] = useState(initialFromDate);
  const [toDate, setToDate] = useState(initialToDate);
  const [search, setSearch] = useState(initialSearch);
  const [showKpi, setShowKpi] = useState(initialShowKpi);
  const [showSignatures, setShowSignatures] = useState(initialShowSignatures);
  const [viewMode, setViewMode] = useState<'history' | 'summary'>('history');

  const [data, setData] = useState<FuelAllocationPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (companyId) qs.set('companyId', companyId);
      if (departmentId && departmentId !== 'ALL') qs.set('departmentId', departmentId);
      if (fuelType && fuelType !== 'ALL') qs.set('fuelType', fuelType);
      if (statusFilter && statusFilter !== 'ALL') qs.set('statusFilter', statusFilter);
      if (changeType && changeType !== 'ALL') qs.set('changeType', changeType);
      if (fromDate) qs.set('fromDate', fromDate);
      if (toDate) qs.set('toDate', toDate);
      if (search.trim()) qs.set('search', search.trim());

      const res = await authFetch(`/api/payroll/fuel-allocation-report?${qs.toString()}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to load Fuel Allocation Report');
      }
      const payload: FuelAllocationPayload = await res.json();
      setData(payload);
    } catch (err: any) {
      setError(err?.message || 'Unable to load Fuel Allocation Report');
    } finally {
      setLoading(false);
    }
  }, [authFetch, companyId, departmentId, fuelType, statusFilter, changeType, fromDate, toDate, search]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleExportExcel = () => {
    if (!data) return;
    const wb = XLSX.utils.book_new();
    const detailRows = buildFuelAllocationExcelRows(data.rows);
    const summaryRows = buildFuelAllocationSummaryExcelRows(data.employeeSummary);

    const wsDetail = XLSX.utils.json_to_sheet(
      detailRows.length > 0 ? detailRows : [{ Notice: 'No allocation records matched selected filters' }]
    );
    wsDetail['!cols'] = [
      { wch: 6 }, { wch: 11 }, { wch: 22 }, { wch: 20 }, { wch: 16 }, { wch: 16 },
      { wch: 12 }, { wch: 11 }, { wch: 12 }, { wch: 14 }, { wch: 12 }, { wch: 11 },
      { wch: 24 }, { wch: 13 }, { wch: 13 }, { wch: 20 }, { wch: 28 }, { wch: 18 },
    ];

    const wsSummary = XLSX.utils.json_to_sheet(
      summaryRows.length > 0 ? summaryRows : [{ Notice: 'No employees matched selected filters' }]
    );
    wsSummary['!cols'] = [
      { wch: 6 }, { wch: 11 }, { wch: 22 }, { wch: 20 }, { wch: 16 }, { wch: 16 },
      { wch: 11 }, { wch: 13 }, { wch: 13 }, { wch: 13 }, { wch: 11 },
      { wch: 12 }, { wch: 12 }, { wch: 15 }, { wch: 15 }, { wch: 20 },
    ];

    XLSX.utils.book_append_sheet(wb, wsDetail, 'Allocation History');
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Employee Summary');
    const stamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `Fuel_Allocation_Report_${stamp}.xlsx`);
  };

  const handleExportPdf = async () => {
    if (!data) return;
    const isHistory = viewMode === 'history';
    const filterParts: string[] = [];
    if (departmentId !== 'ALL') {
      const deptName = data.departments.find((d) => d.id === departmentId)?.departmentName || 'Selected';
      filterParts.push(`Dept: ${deptName}`);
    }
    if (fuelType !== 'ALL') filterParts.push(`Fuel: ${fuelType}`);
    if (statusFilter !== 'ALL') filterParts.push(`Scope: ${statusFilter.replace(/_/g, ' ')}`);
    if (changeType !== 'ALL') filterParts.push(`Change: ${changeType.replace(/_/g, ' ')}`);
    if (search.trim()) filterParts.push(`Search: "${search.trim()}"`);

    const kpis = [
      { label: 'Employees', value: data.summary.totalEmployees, tone: 'slate' as const },
      { label: 'Total Entries', value: data.summary.totalRecords, tone: 'indigo' as const },
      { label: 'Active Current', value: data.summary.activeCurrentCount, tone: 'emerald' as const },
      { label: 'Old / Deactivated', value: data.summary.deactivatedCount, tone: 'rose' as const },
      { label: 'Increased', value: data.summary.increasedCount, tone: 'emerald' as const },
      { label: 'Current Litres', value: `${fmtLitres(data.summary.currentTotalLitres)} L`, tone: 'blue' as const },
    ];

    const historyColumns: CrystalLeavePdfColumn[] = [
      { header: 'Sr.', dataKey: 'srNo', width: 22, align: 'center' },
      { header: 'Emp ID', dataKey: 'employeeCode', width: 46, bold: true },
      { header: 'Employee Name', dataKey: 'employeeName', width: 88, bold: true },
      { header: 'Department', dataKey: 'departmentName', width: 68 },
      { header: 'Rev', dataKey: 'revLabel', width: 34, align: 'center' },
      { header: 'Fuel Type', dataKey: 'fuelTypeLabel', width: 46 },
      { header: 'Prev (L)', dataKey: 'prevLitresText', width: 38, align: 'right' },
      { header: 'New (L)', dataKey: 'newLitresText', width: 40, align: 'right', bold: true },
      { header: 'Change', dataKey: 'changeText', width: 52, align: 'right', bold: true },
      { header: 'Eff. From', dataKey: 'effFromText', width: 50, align: 'center' },
      { header: 'Eff. To', dataKey: 'effToText', width: 50, align: 'center' },
      { header: 'Status', dataKey: 'recordStateLabel', width: 66, isStatus: true },
      { header: 'Remarks', dataKey: 'remarks', width: 86 },
      { header: 'Recorded By', dataKey: 'createdByName', width: 60 },
    ];

    const summaryColumns: CrystalLeavePdfColumn[] = [
      { header: 'Sr.', dataKey: 'srNo', width: 24, align: 'center' },
      { header: 'Emp ID', dataKey: 'employeeCode', width: 50, bold: true },
      { header: 'Employee Name', dataKey: 'employeeName', width: 105, bold: true },
      { header: 'Department', dataKey: 'departmentName', width: 82 },
      { header: 'Designation', dataKey: 'designationName', width: 80 },
      { header: 'Fuel Type', dataKey: 'currentFuelTypeLabel', width: 52 },
      { header: 'Initial (L)', dataKey: 'initialText', width: 48, align: 'right' },
      { header: 'Current (L)', dataKey: 'currentText', width: 50, align: 'right', bold: true },
      { header: 'Net Change', dataKey: 'netText', width: 56, align: 'right', bold: true },
      { header: 'Entries', dataKey: 'totalRevisions', width: 38, align: 'center' },
      { header: 'Old/Deact.', dataKey: 'deactivatedCount', width: 44, align: 'center' },
      { header: 'Last Eff.', dataKey: 'lastEffText', width: 56, align: 'center' },
      { header: 'Status', dataKey: 'currentStatusLabel', width: 76, isStatus: true },
    ];

    const pdfRows = isHistory
      ? data.rows.map((r) => ({
          ...r,
          revLabel: `R${r.revisionNo}/${r.totalRevisions}`,
          prevLitresText: r.previousLitres !== null ? fmtLitres(r.previousLitres) : '—',
          newLitresText: fmtLitres(r.allocatedLitres),
          changeText:
            r.changeType === 'INITIAL'
              ? 'Initial'
              : r.changeType === 'FUEL_TYPE_CHANGED'
              ? `${r.previousFuelTypeLabel || ''}→${r.fuelTypeLabel}`
              : `${fmtDelta(r.litresChange)}${r.percentChange !== null ? ` (${r.percentChange > 0 ? '+' : ''}${r.percentChange}%)` : ''}`,
          effFromText: r.effectiveFrom ? formatDate(r.effectiveFrom) : '—',
          effToText: r.effectiveTo ? formatDate(r.effectiveTo) : 'Ongoing',
          remarks: r.remarks || '—',
        }))
      : data.employeeSummary.map((s) => ({
          ...s,
          initialText: fmtLitres(s.initialLitres),
          currentText: fmtLitres(s.currentLitres),
          netText: fmtDelta(s.netLitresChange),
          lastEffText: s.lastEffectiveFrom ? formatDate(s.lastEffectiveFrom) : '—',
        }));

    const footerRow: CrystalLeavePdfFooterCell[] = isHistory
      ? [
          { content: `TOTAL (${data.summary.totalRecords} entries • ${data.summary.totalEmployees} employees)`, colSpan: 7, align: 'left' },
          { content: `${fmtLitres(data.summary.currentTotalLitres)} L*`, align: 'right' },
          { content: fmtDelta(data.summary.netLitresChange), align: 'right' },
          { content: `${data.summary.activeCurrentCount} Active / ${data.summary.deactivatedCount} Old`, colSpan: 5, align: 'left' },
        ]
      : [
          { content: `TOTAL (${data.summary.totalEmployees} employees)`, colSpan: 7, align: 'left' },
          { content: `${fmtLitres(data.summary.currentTotalLitres)} L`, align: 'right' },
          { content: fmtDelta(data.summary.netLitresChange), align: 'right' },
          { content: data.summary.totalRecords, align: 'center' },
          { content: data.summary.deactivatedCount, align: 'center' },
          { content: `${data.summary.increasedCount} Increased`, colSpan: 2, align: 'left' },
        ];

    const stamp = new Date().toISOString().slice(0, 10);
    await exportCrystalLeaveReportToPDF({
      formCode: 'HR-FAR-02',
      title: isHistory ? 'Fuel Allocation & Revision Report' : 'Fuel Allocation Summary by Employee',
      subtitle: isHistory
        ? 'Complete Fuel Allocation History Including Deactivated Entries & Litre Revisions (*Active Current Litres)'
        : 'Employee-wise Comparison of Initial vs Current Fuel Allocation',
      companyName: data.meta.companyName,
      periodLabel: fmtDateRange(fromDate, toDate),
      generatedAt: data.meta.generatedAt,
      generatedBy: data.meta.generatedBy,
      filtersText: filterParts.join('  •  '),
      kpis,
      showKpi,
      showSignatures,
      columns: isHistory ? historyColumns : summaryColumns,
      rows: pdfRows,
      footerRow,
      filename: `Fuel_Allocation_Report_${isHistory ? 'History' : 'Summary'}_${stamp}.pdf`,
      orientation: 'landscape',
      format: 'a4',
      preparedBySubtitle: 'HR / Benefits Administration',
    });
  };

  const activeFiltersList: string[] = [];
  if (departmentId !== 'ALL') {
    const deptName = data?.departments.find((d) => d.id === departmentId)?.departmentName || 'Selected';
    activeFiltersList.push(`Dept: ${deptName}`);
  }
  if (fuelType !== 'ALL') activeFiltersList.push(`Fuel: ${fuelType}`);
  if (statusFilter !== 'ALL') activeFiltersList.push(`Scope: ${statusFilter.replace(/_/g, ' ')}`);
  if (changeType !== 'ALL') activeFiltersList.push(`Change: ${changeType.replace(/_/g, ' ')}`);
  if (search.trim()) activeFiltersList.push(`Search: "${search.trim()}"`);

  return (
    <CrystalLeaveReportShell
      sheetId="crystal-fuel-allocation-report-sheet"
      formCode="HR-FAR-02"
      title={viewMode === 'history' ? 'Fuel Allocation & Revision Report' : 'Fuel Allocation Summary by Employee'}
      subtitle="Audit trail of employee fuel allocations, deactivated entries, and revised litre entitlements"
      companyName={data?.meta.companyName || 'Continental Plastic Industries (Pvt) Ltd.'}
      periodLabel={fmtDateRange(fromDate, toDate)}
      generatedAt={data?.meta.generatedAt}
      generatedBy={data?.meta.generatedBy || 'HR Administrator'}
      icon={<Fuel className="w-4 h-4 text-indigo-600" />}
      pdfTitle={viewMode === 'history' ? 'Fuel Allocation & Revision Report' : 'Fuel Allocation Summary'}
      pdfFilenameSuffix={new Date().toISOString().slice(0, 10)}
      orientation="landscape"
      loading={loading}
      hasData={Boolean(data && (viewMode === 'history' ? data.rows.length > 0 : data.employeeSummary.length > 0))}
      error={error}
      onExportPdf={handleExportPdf}
      onExportExcel={handleExportExcel}
      onRefresh={fetchData}
      onBack={onBack}
      showKpi={showKpi}
      showSignatures={showSignatures}
      preparedBySubtitle="HR / Benefits Administration"
      kpis={
        data
          ? [
              { label: 'Employees', value: data.summary.totalEmployees, tone: 'slate' },
              { label: 'Total Entries', value: data.summary.totalRecords, tone: 'indigo' },
              { label: 'Active Current', value: data.summary.activeCurrentCount, tone: 'emerald' },
              { label: 'Old / Deactivated', value: data.summary.deactivatedCount, tone: 'rose' },
              { label: 'Increased / Decreased', value: `${data.summary.increasedCount} / ${data.summary.decreasedCount}`, tone: 'amber' },
              { label: 'Current Litres', value: `${fmtLitres(data.summary.currentTotalLitres)} L`, tone: 'blue' },
            ]
          : []
      }
      filters={
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {/* View Mode Toggle */}
            <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden text-xs font-semibold">
              <button
                type="button"
                onClick={() => setViewMode('history')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 cursor-pointer transition-colors ${
                  viewMode === 'history'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                Allocation History
              </button>
              <button
                type="button"
                onClick={() => setViewMode('summary')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 cursor-pointer transition-colors ${
                  viewMode === 'summary'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                Employee Summary
              </button>
            </div>

            <select
              value={companyId}
              onChange={(e) => setCompanyId(e.target.value)}
              className={INPUT_CLS}
              aria-label="Company"
            >
              <option value="">All Companies</option>
              {(data?.companies || []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.companyName}
                </option>
              ))}
            </select>

            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className={INPUT_CLS}
              aria-label="Department"
            >
              <option value="ALL">All Departments</option>
              {(data?.departments || []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.departmentName}
                </option>
              ))}
            </select>

            <select
              value={fuelType}
              onChange={(e) => setFuelType(e.target.value)}
              className={INPUT_CLS}
              aria-label="Fuel Type"
            >
              <option value="ALL">All Fuel Types</option>
              <option value="PETROL">Petrol</option>
              <option value="DIESEL">Diesel</option>
              <option value="HIGH_OCTANE">High Octane</option>
              <option value="CNG">CNG</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className={INPUT_CLS}
              aria-label="Record Scope"
            >
              <option value="ALL">All Records (Active + Old)</option>
              <option value="REVISED_ONLY">Revised Employees Only</option>
              <option value="ACTIVE">Active Current Only</option>
              <option value="INACTIVE_OR_SUPERSEDED">Deactivated / Old Only</option>
              <option value="CURRENT_ONLY">Current Entries Only</option>
            </select>

            <select
              value={changeType}
              onChange={(e) => setChangeType(e.target.value)}
              className={INPUT_CLS}
              aria-label="Change Type"
            >
              <option value="ALL">All Changes</option>
              <option value="INCREASED">Increased Litres</option>
              <option value="DECREASED">Decreased Litres</option>
              <option value="FUEL_TYPE_CHANGED">Fuel Type Changed</option>
              <option value="INITIAL">Initial Allocation</option>
              <option value="NO_CHANGE">No Change</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
              <span>From</span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className={INPUT_CLS}
              />
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
              <span>To</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className={INPUT_CLS}
              />
            </label>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search emp code, name, dept, remarks..."
              className={`${INPUT_CLS} w-64`}
            />
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 ml-1 cursor-pointer">
              <input
                type="checkbox"
                checked={showKpi}
                onChange={(e) => setShowKpi(e.target.checked)}
              />
              KPI Strip
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={showSignatures}
                onChange={(e) => setShowSignatures(e.target.checked)}
              />
              Signatures
            </label>
          </div>
          {activeFiltersList.length > 0 && (
            <div className="text-[10px] text-slate-500">
              Active filters: {activeFiltersList.join('  •  ')}
            </div>
          )}
        </div>
      }
    >
      {data && viewMode === 'history' && (
        <div className="overflow-x-auto">
          <table className="w-full text-[11px] border-collapse">
            <thead className="bg-slate-900 text-white text-[10px] uppercase tracking-wider">
              <tr>
                <th className="px-2 py-2.5 text-center border border-slate-700 w-9">Sr.</th>
                <th className="px-2 py-2.5 text-left border border-slate-700">Emp ID</th>
                <th className="px-2.5 py-2.5 text-left border border-slate-700">Employee</th>
                <th className="px-2 py-2.5 text-left border border-slate-700">Department</th>
                <th className="px-2 py-2.5 text-center border border-slate-700">Rev</th>
                <th className="px-2 py-2.5 text-left border border-slate-700">Fuel Type</th>
                <th className="px-2 py-2.5 text-right border border-slate-700">Prev (L)</th>
                <th className="px-2 py-2.5 text-right border border-slate-700">New (L)</th>
                <th className="px-2.5 py-2.5 text-right border border-slate-700">Change</th>
                <th className="px-2 py-2.5 text-center border border-slate-700">Eff. From</th>
                <th className="px-2 py-2.5 text-center border border-slate-700">Eff. To</th>
                <th className="px-2 py-2.5 text-left border border-slate-700">Status</th>
                <th className="px-2 py-2.5 text-left border border-slate-700">Remarks</th>
                <th className="px-2 py-2.5 text-left border border-slate-700">Recorded By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {data.rows.map((r) => (
                <tr
                  key={r.id}
                  className={
                    r.isCurrent && r.status === 'ACTIVE'
                      ? 'bg-white hover:bg-emerald-50/30'
                      : 'bg-slate-50/70 hover:bg-slate-100/70 text-slate-600'
                  }
                >
                  <td className="px-2 py-2 text-center border border-slate-200">{r.srNo}</td>
                  <td className="px-2 py-2 font-mono font-semibold text-slate-800 border border-slate-200 whitespace-nowrap">
                    {r.employeeCode}
                  </td>
                  <td className="px-2.5 py-2 border border-slate-200">
                    <div className="font-semibold text-slate-900">{r.employeeName}</div>
                    <div className="text-[10px] text-slate-500">{r.designationName}</div>
                  </td>
                  <td className="px-2 py-2 border border-slate-200">{r.departmentName}</td>
                  <td className="px-2 py-2 text-center font-mono border border-slate-200 whitespace-nowrap">
                    R{r.revisionNo}/{r.totalRevisions}
                  </td>
                  <td className="px-2 py-2 border border-slate-200 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1">
                      <Fuel className="w-3 h-3 text-slate-400" />
                      {r.fuelTypeLabel}
                    </span>
                  </td>
                  <td className="px-2 py-2 text-right font-mono border border-slate-200 whitespace-nowrap">
                    {r.previousLitres !== null ? fmtLitres(r.previousLitres) : '—'}
                  </td>
                  <td className="px-2 py-2 text-right font-mono font-bold text-slate-900 border border-slate-200 whitespace-nowrap">
                    {fmtLitres(r.allocatedLitres)}
                  </td>
                  <td className="px-2.5 py-2 text-right border border-slate-200 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold ${changePillClasses(
                        r.changeType
                      )}`}
                    >
                      {r.changeType === 'INCREASED' && <TrendingUp className="w-3 h-3" />}
                      {r.changeType === 'DECREASED' && <TrendingDown className="w-3 h-3" />}
                      {r.changeType === 'FUEL_TYPE_CHANGED' && <ArrowRight className="w-3 h-3" />}
                      {r.changeType === 'INITIAL'
                        ? 'Initial'
                        : r.changeType === 'FUEL_TYPE_CHANGED'
                        ? `${r.previousFuelTypeLabel || ''} → ${r.fuelTypeLabel}`
                        : r.litresChange !== null
                        ? `${fmtDelta(r.litresChange)}${r.percentChange !== null ? ` (${r.percentChange > 0 ? '+' : ''}${r.percentChange}%)` : ''}`
                        : '—'}
                    </span>
                  </td>
                  <td className="px-2 py-2 text-center font-mono border border-slate-200 whitespace-nowrap">
                    {r.effectiveFrom ? formatDate(r.effectiveFrom) : '—'}
                  </td>
                  <td className="px-2 py-2 text-center font-mono border border-slate-200 whitespace-nowrap">
                    {r.effectiveTo ? formatDate(r.effectiveTo) : 'Ongoing'}
                  </td>
                  <td className="px-2 py-2 border border-slate-200 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-semibold ${statusPillClasses(
                        r.recordStateLabel
                      )}`}
                    >
                      {r.recordStateLabel}
                    </span>
                  </td>
                  <td className="px-2 py-2 border border-slate-200 max-w-[180px] break-words">
                    {r.remarks || '—'}
                  </td>
                  <td className="px-2 py-2 border border-slate-200 whitespace-nowrap">{r.createdByName}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 font-bold text-slate-900 text-[11px]">
                <td colSpan={7} className="px-2.5 py-2.5 border border-slate-300">
                  TOTAL ({data.summary.totalRecords} entries across {data.summary.totalEmployees} employees)
                </td>
                <td className="px-2 py-2.5 text-right font-mono border border-slate-300 whitespace-nowrap">
                  {fmtLitres(data.summary.currentTotalLitres)} L*
                </td>
                <td className="px-2.5 py-2.5 text-right font-mono border border-slate-300 whitespace-nowrap">
                  {fmtDelta(data.summary.netLitresChange)}
                </td>
                <td colSpan={5} className="px-2.5 py-2.5 border border-slate-300 text-[10px] font-semibold text-slate-600">
                  *Active Current Litres  •  {data.summary.activeCurrentCount} Active  •  {data.summary.deactivatedCount} Old/Deactivated
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {data && viewMode === 'summary' && (
        <div className="overflow-x-auto">
          <table className="w-full text-[11px] border-collapse">
            <thead className="bg-slate-900 text-white text-[10px] uppercase tracking-wider">
              <tr>
                <th className="px-2 py-2.5 text-center border border-slate-700 w-9">Sr.</th>
                <th className="px-2 py-2.5 text-left border border-slate-700">Emp ID</th>
                <th className="px-2.5 py-2.5 text-left border border-slate-700">Employee</th>
                <th className="px-2 py-2.5 text-left border border-slate-700">Department</th>
                <th className="px-2 py-2.5 text-left border border-slate-700">Designation</th>
                <th className="px-2 py-2.5 text-left border border-slate-700">Fuel Type</th>
                <th className="px-2 py-2.5 text-right border border-slate-700">Initial (L)</th>
                <th className="px-2 py-2.5 text-right border border-slate-700">Current (L)</th>
                <th className="px-2.5 py-2.5 text-right border border-slate-700">Net Change</th>
                <th className="px-2 py-2.5 text-center border border-slate-700">Entries</th>
                <th className="px-2 py-2.5 text-center border border-slate-700">Old / Deact.</th>
                <th className="px-2 py-2.5 text-center border border-slate-700">Last Effective</th>
                <th className="px-2 py-2.5 text-left border border-slate-700">Current Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {data.employeeSummary.map((s) => (
                <tr key={s.employeeUuid || s.employeeCode} className="bg-white hover:bg-slate-50">
                  <td className="px-2 py-2 text-center border border-slate-200">{s.srNo}</td>
                  <td className="px-2 py-2 font-mono font-semibold text-slate-800 border border-slate-200 whitespace-nowrap">
                    {s.employeeCode}
                  </td>
                  <td className="px-2.5 py-2 font-semibold text-slate-900 border border-slate-200">
                    {s.employeeName}
                  </td>
                  <td className="px-2 py-2 border border-slate-200">{s.departmentName}</td>
                  <td className="px-2 py-2 border border-slate-200">{s.designationName}</td>
                  <td className="px-2 py-2 border border-slate-200 whitespace-nowrap">{s.currentFuelTypeLabel}</td>
                  <td className="px-2 py-2 text-right font-mono border border-slate-200">{fmtLitres(s.initialLitres)}</td>
                  <td className="px-2 py-2 text-right font-mono font-bold text-slate-900 border border-slate-200">
                    {fmtLitres(s.currentLitres)}
                  </td>
                  <td className="px-2.5 py-2 text-right border border-slate-200 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold ${
                        s.netLitresChange > 0
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : s.netLitresChange < 0
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : 'bg-slate-100 text-slate-600 border-slate-200'
                      }`}
                    >
                      {fmtDelta(s.netLitresChange)}
                      {s.percentChange !== null && s.netLitresChange !== 0
                        ? ` (${s.percentChange > 0 ? '+' : ''}${s.percentChange}%)`
                        : ''}
                    </span>
                  </td>
                  <td className="px-2 py-2 text-center font-mono border border-slate-200">{s.totalRevisions}</td>
                  <td className="px-2 py-2 text-center font-mono border border-slate-200">{s.deactivatedCount}</td>
                  <td className="px-2 py-2 text-center font-mono border border-slate-200 whitespace-nowrap">
                    {s.lastEffectiveFrom ? formatDate(s.lastEffectiveFrom) : '—'}
                  </td>
                  <td className="px-2 py-2 border border-slate-200 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-semibold ${statusPillClasses(
                        s.currentStatusLabel
                      )}`}
                    >
                      {s.currentStatusLabel}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 font-bold text-slate-900 text-[11px]">
                <td colSpan={7} className="px-2.5 py-2.5 border border-slate-300">
                  TOTAL ({data.summary.totalEmployees} employees)
                </td>
                <td className="px-2 py-2.5 text-right font-mono border border-slate-300 whitespace-nowrap">
                  {fmtLitres(data.summary.currentTotalLitres)} L
                </td>
                <td className="px-2.5 py-2.5 text-right font-mono border border-slate-300 whitespace-nowrap">
                  {fmtDelta(data.summary.netLitresChange)}
                </td>
                <td className="px-2 py-2.5 text-center font-mono border border-slate-300">
                  {data.summary.totalRecords}
                </td>
                <td className="px-2 py-2.5 text-center font-mono border border-slate-300">
                  {data.summary.deactivatedCount}
                </td>
                <td colSpan={2} className="px-2.5 py-2.5 border border-slate-300 text-[10px] text-slate-600">
                  {data.summary.increasedCount} Increased • {data.summary.decreasedCount} Decreased
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </CrystalLeaveReportShell>
  );
};
