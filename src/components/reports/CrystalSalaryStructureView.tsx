import React, { useState, useEffect, useCallback } from 'react';
import { ReportPdfDownloadButton } from './ReportPdfDownloadButton';
import * as XLSX from '../../utils/excelAdapter.ts';
import {
  ArrowLeft,
  Download,
  Printer,
  RefreshCw,
  Search,
  Building2,
  AlertCircle,
  Loader2,
  Filter,
  Layers,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  type SalaryStructureDepartmentRow,
  type SalaryStructureEmployeeRow,
  type SalaryStructureTotals,
  buildSalaryStructureDetailMatrix,
  buildSalaryStructureSummaryMatrix,
} from '../../utils/salaryStructureReport';

interface SalaryStructurePayload {
  meta: {
    formCode: string;
    title: string;
    companyId: string | null;
    companyName: string;
    onlyConfigured: boolean;
    generatedAt: string;
  };
  companies: { id: string; companyName: string; companyCode?: string }[];
  departments: { id: string; departmentName: string }[];
  grades: { id: string; gradeName: string }[];
  structures: { id: string; structureCode: string; structureName: string }[];
  employeeRows: SalaryStructureEmployeeRow[];
  departmentRows: SalaryStructureDepartmentRow[];
  totals: SalaryStructureTotals;
}

export interface CrystalSalaryStructureViewProps {
  initialCompanyId?: string;
  initialDepartmentId?: string;
  initialGradeId?: string;
  initialStructureId?: string;
  initialEmploymentStatus?: string;
  initialPaymentMethod?: string;
  initialSearch?: string;
  initialOnlyConfigured?: boolean;
  initialShowBank?: boolean;
  initialShowKpi?: boolean;
  initialShowSignatures?: boolean;
  onBack?: () => void;
}

function fmt(n: number): string {
  const v = Number(n || 0);
  if (!Number.isFinite(v) || v === 0) return '—';
  return v.toLocaleString('en-PK', { maximumFractionDigits: 0 });
}

function fmtTotal(n: number): string {
  return Number(n || 0).toLocaleString('en-PK', { maximumFractionDigits: 0 });
}

function formatSheet(ws: XLSX.WorkSheet, matrix: (string | number)[][], textCols: number[], numCols: number[]) {
  const colCount = matrix[2]?.length || 1;
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: colCount - 1 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: colCount - 1 } },
  ];
  ws['!cols'] = Array.from({ length: colCount }, (_, c) => ({
    wch: c === 2 ? 22 : c === 3 || c === 4 || c === 6 ? 16 : c === 0 ? 7 : 12,
  }));
  const range = XLSX.utils.decode_range(ws['!ref'] || 'A1');
  for (let r = 3; r <= range.e.r; r++) {
    for (const c of textCols) {
      const ref = XLSX.utils.encode_cell({ r, c });
      if (ws[ref] && ws[ref].v !== '' && ws[ref].v != null) {
        ws[ref].t = 's';
        ws[ref].v = String(ws[ref].v);
        ws[ref].z = '@';
      }
    }
    for (const c of numCols) {
      const ref = XLSX.utils.encode_cell({ r, c });
      if (ws[ref] && typeof ws[ref].v === 'number') {
        ws[ref].z = '#,##0';
      }
    }
  }
}

export const CrystalSalaryStructureView: React.FC<CrystalSalaryStructureViewProps> = ({
  initialCompanyId = '',
  initialDepartmentId = 'ALL',
  initialGradeId = 'ALL',
  initialStructureId = 'ALL',
  initialEmploymentStatus = 'ACTIVE_ONLY',
  initialPaymentMethod = 'ALL',
  initialSearch = '',
  initialOnlyConfigured = true,
  initialShowBank = false,
  initialShowKpi = true,
  initialShowSignatures = true,
  onBack,
}) => {
  const { authFetch, currentUser } = useAuth();
  const [companyId, setCompanyId] = useState(initialCompanyId);
  const [departmentId, setDepartmentId] = useState(initialDepartmentId || 'ALL');
  const [gradeId, setGradeId] = useState(initialGradeId || 'ALL');
  const [structureId, setStructureId] = useState(initialStructureId || 'ALL');
  const [employmentStatus, setEmploymentStatus] = useState(initialEmploymentStatus || 'ACTIVE_ONLY');
  const [paymentMethod, setPaymentMethod] = useState(initialPaymentMethod || 'ALL');
  const [search, setSearch] = useState(initialSearch);
  const [onlyConfigured, setOnlyConfigured] = useState(initialOnlyConfigured);
  const [showBank, setShowBank] = useState(initialShowBank);
  const [showKpi, setShowKpi] = useState(initialShowKpi);
  const [showSignatures, setShowSignatures] = useState(initialShowSignatures);
  const [viewMode, setViewMode] = useState<'employee' | 'department'>('employee');
  const [data, setData] = useState<SalaryStructurePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (companyId) qs.set('companyId', companyId);
      if (departmentId && departmentId !== 'ALL') qs.set('departmentId', departmentId);
      if (gradeId && gradeId !== 'ALL') qs.set('gradeId', gradeId);
      if (structureId && structureId !== 'ALL') qs.set('structureId', structureId);
      if (employmentStatus) qs.set('employmentStatus', employmentStatus);
      if (paymentMethod && paymentMethod !== 'ALL') qs.set('paymentMethod', paymentMethod);
      if (search.trim()) qs.set('search', search.trim());
      qs.set('onlyConfigured', String(onlyConfigured));

      const res = await authFetch(`/api/payroll/salary-structure-report?${qs.toString()}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to load Salary Structure Report');
      }
      const payload: SalaryStructurePayload = await res.json();
      setData(payload);
    } catch (err: any) {
      setError(err?.message || 'Unable to load Salary Structure Report');
    } finally {
      setLoading(false);
    }
  }, [authFetch, companyId, departmentId, gradeId, structureId, employmentStatus, paymentMethod, search, onlyConfigured]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleExportExcel = () => {
    if (!data) return;
    const companyName = data.meta.companyName || 'All Companies';
    const subtitle = `Employee Salary Structure Report — Generated ${new Date(data.meta.generatedAt).toLocaleDateString('en-GB')}`;
    const detailMatrix = buildSalaryStructureDetailMatrix(companyName, subtitle, data.employeeRows, data.totals, showBank);
    const summaryMatrix = buildSalaryStructureSummaryMatrix(companyName, `${subtitle} (Department Summary)`, data.departmentRows, data.totals);

    const wb = XLSX.utils.book_new();
    const wsDetail = XLSX.utils.aoa_to_sheet(detailMatrix);
    formatSheet(
      wsDetail,
      detailMatrix,
      showBank ? [1, 23] : [1],
      [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 19, 20]
    );
    const wsSummary = XLSX.utils.aoa_to_sheet(summaryMatrix);
    formatSheet(wsSummary, summaryMatrix, [], [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);

    XLSX.utils.book_append_sheet(wb, wsDetail, 'Salary Structures');
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Department Summary');

    const safeComp = companyName.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '');
    XLSX.writeFile(wb, `Salary_Structure_Report_${safeComp || 'ALL'}.xlsx`);
  };

  return (
    <div className="space-y-4">
      {/* Toolbar (hidden in print) */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 border border-slate-300 rounded-lg px-2.5 py-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </button>
            )}
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-slate-900">Salary Structure Report</h1>
                <span className="text-[11px] font-mono font-semibold text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                  HR-SSR-01
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Active compensation breakdown by component, structure, payment split, and department.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden">
              <button
                type="button"
                onClick={() => setViewMode('employee')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  viewMode === 'employee' ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Users className="w-3.5 h-3.5" /> Employee Register
              </button>
              <button
                type="button"
                onClick={() => setViewMode('department')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  viewMode === 'department' ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Layers className="w-3.5 h-3.5" /> Dept. Summary
              </button>
            </div>

            <button
              type="button"
              onClick={fetchData}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={!data || data.employeeRows.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Export Excel (.xlsx)
            </button>
            <ReportPdfDownloadButton
              targetId="crystal-salary-structure-print-sheet"
              title="Salary_Structure_Report"
              filenameSuffix={data?.meta?.companyName || 'All'}
              companyName={data?.meta?.companyName || 'Continental Plastic Industries (Pvt) Ltd.'}
              orientation="landscape"
              disabled={!data || data.employeeRows.length === 0}
            />
            <button
              type="button"
              onClick={() => window.print()}
              disabled={!data || data.employeeRows.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Print A4
            </button>
          </div>
        </div>

        {/* Inline Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 pt-2 border-t border-slate-100">
          <div>
            <label className="text-[11px] font-semibold text-slate-600 flex items-center gap-1 mb-1">
              <Building2 className="w-3 h-3" /> Company
            </label>
            <select
              aria-label="Company"
              className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              value={companyId}
              onChange={(e) => setCompanyId(e.target.value)}
            >
              <option value="">All Companies</option>
              {(data?.companies || []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.companyCode ? `${c.companyCode} — ${c.companyName}` : c.companyName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[11px] font-semibold text-slate-600 block mb-1">Department</label>
            <select
              aria-label="Department"
              className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
            >
              <option value="ALL">All Departments</option>
              {(data?.departments || []).map((d) => (
                <option key={d.id} value={d.id}>{d.departmentName}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[11px] font-semibold text-slate-600 block mb-1">Grade</label>
            <select
              aria-label="Grade"
              className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              value={gradeId}
              onChange={(e) => setGradeId(e.target.value)}
            >
              <option value="ALL">All Grades</option>
              {(data?.grades || []).map((g) => (
                <option key={g.id} value={g.id}>{g.gradeName}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[11px] font-semibold text-slate-600 block mb-1">Structure</label>
            <select
              aria-label="Salary Structure"
              className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              value={structureId}
              onChange={(e) => setStructureId(e.target.value)}
            >
              <option value="ALL">All Structures</option>
              {(data?.structures || []).map((s) => (
                <option key={s.id} value={s.id}>{s.structureName}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[11px] font-semibold text-slate-600 block mb-1">Pay Mode</label>
            <select
              aria-label="Payment Method"
              className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
            >
              <option value="ALL">All Modes</option>
              <option value="ONLINE_TRANSFER">Bank Transfer</option>
              <option value="CASH">Cash</option>
              <option value="SPLIT">Split</option>
              <option value="CROSS_CHEQUE">Cheque</option>
            </select>
          </div>

          <div>
            <label className="text-[11px] font-semibold text-slate-600 flex items-center gap-1 mb-1">
              <Search className="w-3 h-3" /> Search
            </label>
            <input
              type="text"
              aria-label="Search employees"
              placeholder="Code, name, structure..."
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700 pt-1">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase text-slate-500">
            <Filter className="w-3 h-3" /> Options:
          </span>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={onlyConfigured} onChange={(e) => setOnlyConfigured(e.target.checked)} />
            Configured packages only
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={showBank} onChange={(e) => setShowBank(e.target.checked)} />
            Show bank details
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={showKpi} onChange={(e) => setShowKpi(e.target.checked)} />
            KPI summary strip
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={showSignatures} onChange={(e) => setShowSignatures(e.target.checked)} />
            Sign-off ledger
          </label>
          <select
            aria-label="Employment Status"
            className="ml-auto px-2 py-1 text-xs border border-slate-300 rounded-md bg-white"
            value={employmentStatus}
            onChange={(e) => setEmploymentStatus(e.target.value)}
          >
            <option value="ACTIVE_ONLY">Active Employees</option>
            <option value="ALL">All Statuses</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="PROBATION">Probation</option>
            <option value="ACTIVE">Active</option>
          </select>
        </div>
      </div>

      {/* Loading / Error */}
      {loading && (
        <div className="bg-white border border-slate-200 rounded-xl p-12 flex flex-col items-center justify-center gap-2 text-slate-500 text-xs">
          <Loader2 className="w-6 h-6 animate-spin text-slate-700" />
          Loading salary structures...
        </div>
      )}
      {!loading && error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl p-4 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}

      {/* Printable Sheet */}
      {!loading && !error && data && (
        <div
          id="crystal-salary-structure-print-sheet"
          className="bg-white border border-slate-300 rounded-xl shadow-sm p-5 space-y-4 text-slate-900"
        >
          {/* Formal Header */}
          <div className="flex items-start justify-between border-b-2 border-slate-900 pb-3 gap-4">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">
                Compensation &amp; Benefits Master Register
              </div>
              <h2 className="text-lg font-extrabold text-slate-900 leading-tight mt-0.5">
                {data.meta.companyName}
              </h2>
              <div className="text-sm font-semibold text-slate-700">
                Employee Salary Structure Report ({viewMode === 'employee' ? 'Employee Register' : 'Department Summary'})
              </div>
            </div>
            <div className="text-right text-[11px] font-mono border border-slate-300 rounded px-3 py-1.5 bg-slate-50 shrink-0">
              <div className="font-bold text-slate-900">Form {data.meta.formCode}</div>
              <div>Generated: {new Date(data.meta.generatedAt).toLocaleDateString('en-GB')}</div>
              <div>Headcount: {data.totals.headcount}</div>
            </div>
          </div>

          {/* KPI Band */}
          {showKpi && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div className="border border-slate-200 rounded-lg px-3 py-2 bg-slate-50">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Employees</div>
                <div className="text-base font-bold font-mono text-slate-900">{data.totals.headcount}</div>
                <div className="text-[10px] text-slate-500">{data.totals.departmentCount} departments</div>
              </div>
              <div className="border border-slate-200 rounded-lg px-3 py-2 bg-slate-50">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Total Basic</div>
                <div className="text-base font-bold font-mono text-slate-900">PKR {fmtTotal(data.totals.basicSalary)}</div>
                <div className="text-[10px] text-slate-500">Monthly committed</div>
              </div>
              <div className="border border-slate-200 rounded-lg px-3 py-2 bg-slate-50">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Total Allowances</div>
                <div className="text-base font-bold font-mono text-slate-900">PKR {fmtTotal(data.totals.totalAllowances)}</div>
                <div className="text-[10px] text-slate-500">Incl. Fuel {fmtTotal(data.totals.fuelAllowance)}</div>
              </div>
              <div className="border border-slate-900 rounded-lg px-3 py-2 bg-slate-900 text-white">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-300">Monthly Gross</div>
                <div className="text-base font-bold font-mono">PKR {fmtTotal(data.totals.grossSalary)}</div>
                <div className="text-[10px] text-slate-300">Avg. {fmtTotal(data.totals.averageGross)} / emp</div>
              </div>
              <div className="border border-slate-200 rounded-lg px-3 py-2 bg-slate-50">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Disbursement Split</div>
                <div className="text-xs font-bold font-mono text-slate-900">Bank: {fmtTotal(data.totals.bankAllocation)}</div>
                <div className="text-xs font-semibold font-mono text-slate-600">Cash: {fmtTotal(data.totals.cashAllocation)}</div>
              </div>
            </div>
          )}

          {/* Table */}
          <div className="overflow-x-auto">
            {viewMode === 'employee' ? (
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="bg-slate-900 text-white text-[10px] uppercase tracking-wide">
                    <th className="border border-slate-700 px-1.5 py-2 text-center w-8">#</th>
                    <th className="border border-slate-700 px-1.5 py-2 text-left">Emp. ID</th>
                    <th className="border border-slate-700 px-1.5 py-2 text-left">Employee</th>
                    <th className="border border-slate-700 px-1.5 py-2 text-left">Dept. / Desig.</th>
                    <th className="border border-slate-700 px-1.5 py-2 text-left">Structure</th>
                    <th className="border border-slate-700 px-1.5 py-2 text-right">Basic</th>
                    <th className="border border-slate-700 px-1.5 py-2 text-right">HRA</th>
                    <th className="border border-slate-700 px-1.5 py-2 text-right">Med.</th>
                    <th className="border border-slate-700 px-1.5 py-2 text-right">Conv.</th>
                    <th className="border border-slate-700 px-1.5 py-2 text-right">Util.</th>
                    <th className="border border-slate-700 px-1.5 py-2 text-right">Fuel</th>
                    <th className="border border-slate-700 px-1.5 py-2 text-right">Other</th>
                    <th className="border border-slate-700 px-1.5 py-2 text-right">Gross</th>
                    <th className="border border-slate-700 px-1.5 py-2 text-center">Mode</th>
                    {showBank && <th className="border border-slate-700 px-1.5 py-2 text-left">Bank / Acct</th>}
                  </tr>
                </thead>
                <tbody>
                  {data.employeeRows.length === 0 ? (
                    <tr>
                      <td colSpan={showBank ? 15 : 14} className="border border-slate-200 px-4 py-8 text-center text-slate-500">
                        No salary structure records matched the selected criteria.
                      </td>
                    </tr>
                  ) : (
                    data.employeeRows.map((r) => (
                      <tr key={r.employeeDbId} className="odd:bg-white even:bg-slate-50/70 hover:bg-indigo-50/40">
                        <td className="border border-slate-200 px-1.5 py-1.5 text-center font-mono text-slate-500">{r.srNo}</td>
                        <td className="border border-slate-200 px-1.5 py-1.5 font-mono font-semibold whitespace-nowrap">{r.empId}</td>
                        <td className="border border-slate-200 px-1.5 py-1.5 font-semibold text-slate-900">{r.employeeName}</td>
                        <td className="border border-slate-200 px-1.5 py-1.5">
                          <div className="font-medium text-slate-800">{r.departmentName}</div>
                          <div className="text-[10px] text-slate-500">{r.designationName || '—'}</div>
                        </td>
                        <td className="border border-slate-200 px-1.5 py-1.5 text-slate-700">
                          <div>{r.structureName}</div>
                          {r.effectiveFrom && <div className="text-[9.5px] font-mono text-slate-400">WEF {r.effectiveFrom}</div>}
                        </td>
                        <td className="border border-slate-200 px-1.5 py-1.5 text-right font-mono">{fmt(r.basicSalary)}</td>
                        <td className="border border-slate-200 px-1.5 py-1.5 text-right font-mono">{fmt(r.hraAllowance)}</td>
                        <td className="border border-slate-200 px-1.5 py-1.5 text-right font-mono">{fmt(r.medicalAllowance)}</td>
                        <td className="border border-slate-200 px-1.5 py-1.5 text-right font-mono">{fmt(r.conveyanceAllowance)}</td>
                        <td className="border border-slate-200 px-1.5 py-1.5 text-right font-mono">{fmt(r.utilityAllowance)}</td>
                        <td className="border border-slate-200 px-1.5 py-1.5 text-right font-mono">{fmt(r.fuelAllowance)}</td>
                        <td className="border border-slate-200 px-1.5 py-1.5 text-right font-mono">
                          {fmt(r.specialAllowance + r.otherAllowances)}
                        </td>
                        <td className="border border-slate-200 px-1.5 py-1.5 text-right font-mono font-bold text-slate-900 bg-slate-100/70">
                          {fmtTotal(r.grossSalary)}
                        </td>
                        <td className="border border-slate-200 px-1.5 py-1.5 text-center text-[10px] font-semibold">
                          {r.paymentMethod}
                        </td>
                        {showBank && (
                          <td className="border border-slate-200 px-1.5 py-1.5 text-[10px]">
                            <div className="font-medium">{r.bankName || '—'}</div>
                            <div className="font-mono text-slate-500">{r.iban || r.accountNumber || ''}</div>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
                {data.employeeRows.length > 0 && (
                  <tfoot>
                    <tr className="bg-slate-200 font-bold text-slate-900 font-mono">
                      <td colSpan={5} className="border border-slate-400 px-2 py-2 text-right font-sans uppercase text-[10px]">
                        Grand Total ({data.totals.headcount} Employees)
                      </td>
                      <td className="border border-slate-400 px-1.5 py-2 text-right">{fmtTotal(data.totals.basicSalary)}</td>
                      <td className="border border-slate-400 px-1.5 py-2 text-right">{fmtTotal(data.totals.hraAllowance)}</td>
                      <td className="border border-slate-400 px-1.5 py-2 text-right">{fmtTotal(data.totals.medicalAllowance)}</td>
                      <td className="border border-slate-400 px-1.5 py-2 text-right">{fmtTotal(data.totals.conveyanceAllowance)}</td>
                      <td className="border border-slate-400 px-1.5 py-2 text-right">{fmtTotal(data.totals.utilityAllowance)}</td>
                      <td className="border border-slate-400 px-1.5 py-2 text-right">{fmtTotal(data.totals.fuelAllowance)}</td>
                      <td className="border border-slate-400 px-1.5 py-2 text-right">
                        {fmtTotal(data.totals.specialAllowance + data.totals.otherAllowances)}
                      </td>
                      <td className="border border-slate-400 px-1.5 py-2 text-right">{fmtTotal(data.totals.grossSalary)}</td>
                      <td className="border border-slate-400 px-1.5 py-2"></td>
                      {showBank && <td className="border border-slate-400 px-1.5 py-2"></td>}
                    </tr>
                  </tfoot>
                )}
              </table>
            ) : (
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="bg-slate-900 text-white text-[10px] uppercase tracking-wide">
                    <th className="border border-slate-700 px-2 py-2 text-center w-8">#</th>
                    <th className="border border-slate-700 px-2 py-2 text-left">Department</th>
                    <th className="border border-slate-700 px-2 py-2 text-center">Staff</th>
                    <th className="border border-slate-700 px-2 py-2 text-right">Basic</th>
                    <th className="border border-slate-700 px-2 py-2 text-right">HRA</th>
                    <th className="border border-slate-700 px-2 py-2 text-right">Medical</th>
                    <th className="border border-slate-700 px-2 py-2 text-right">Conv.</th>
                    <th className="border border-slate-700 px-2 py-2 text-right">Fuel</th>
                    <th className="border border-slate-700 px-2 py-2 text-right">Other</th>
                    <th className="border border-slate-700 px-2 py-2 text-right">Total Gross</th>
                    <th className="border border-slate-700 px-2 py-2 text-right">Avg. Gross</th>
                    <th className="border border-slate-700 px-2 py-2 text-right">Bank Split</th>
                    <th className="border border-slate-700 px-2 py-2 text-right">Cash Split</th>
                  </tr>
                </thead>
                <tbody>
                  {data.departmentRows.map((d) => (
                    <tr key={d.departmentKey} className="odd:bg-white even:bg-slate-50/70">
                      <td className="border border-slate-200 px-2 py-1.5 text-center font-mono text-slate-500">{d.srNo}</td>
                      <td className="border border-slate-200 px-2 py-1.5 font-semibold">{d.departmentName}</td>
                      <td className="border border-slate-200 px-2 py-1.5 text-center font-mono">{d.headcount}</td>
                      <td className="border border-slate-200 px-2 py-1.5 text-right font-mono">{fmtTotal(d.basicSalary)}</td>
                      <td className="border border-slate-200 px-2 py-1.5 text-right font-mono">{fmt(d.hraAllowance)}</td>
                      <td className="border border-slate-200 px-2 py-1.5 text-right font-mono">{fmt(d.medicalAllowance)}</td>
                      <td className="border border-slate-200 px-2 py-1.5 text-right font-mono">{fmt(d.conveyanceAllowance)}</td>
                      <td className="border border-slate-200 px-2 py-1.5 text-right font-mono">{fmt(d.fuelAllowance)}</td>
                      <td className="border border-slate-200 px-2 py-1.5 text-right font-mono">
                        {fmt(d.utilityAllowance + d.specialAllowance + d.otherAllowances)}
                      </td>
                      <td className="border border-slate-200 px-2 py-1.5 text-right font-mono font-bold bg-slate-100/70">
                        {fmtTotal(d.grossSalary)}
                      </td>
                      <td className="border border-slate-200 px-2 py-1.5 text-right font-mono text-slate-600">{fmtTotal(d.averageGross)}</td>
                      <td className="border border-slate-200 px-2 py-1.5 text-right font-mono">{fmtTotal(d.bankAllocation)}</td>
                      <td className="border border-slate-200 px-2 py-1.5 text-right font-mono">{fmt(d.cashAllocation)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-200 font-bold text-slate-900 font-mono">
                    <td colSpan={2} className="border border-slate-400 px-2 py-2 text-right font-sans uppercase text-[10px]">Grand Total</td>
                    <td className="border border-slate-400 px-2 py-2 text-center">{data.totals.headcount}</td>
                    <td className="border border-slate-400 px-2 py-2 text-right">{fmtTotal(data.totals.basicSalary)}</td>
                    <td className="border border-slate-400 px-2 py-2 text-right">{fmtTotal(data.totals.hraAllowance)}</td>
                    <td className="border border-slate-400 px-2 py-2 text-right">{fmtTotal(data.totals.medicalAllowance)}</td>
                    <td className="border border-slate-400 px-2 py-2 text-right">{fmtTotal(data.totals.conveyanceAllowance)}</td>
                    <td className="border border-slate-400 px-2 py-2 text-right">{fmtTotal(data.totals.fuelAllowance)}</td>
                    <td className="border border-slate-400 px-2 py-2 text-right">
                      {fmtTotal(data.totals.utilityAllowance + data.totals.specialAllowance + data.totals.otherAllowances)}
                    </td>
                    <td className="border border-slate-400 px-2 py-2 text-right">{fmtTotal(data.totals.grossSalary)}</td>
                    <td className="border border-slate-400 px-2 py-2 text-right">{fmtTotal(data.totals.averageGross)}</td>
                    <td className="border border-slate-400 px-2 py-2 text-right">{fmtTotal(data.totals.bankAllocation)}</td>
                    <td className="border border-slate-400 px-2 py-2 text-right">{fmtTotal(data.totals.cashAllocation)}</td>
                  </tr>
                </tfoot>
              </table>
            )}
          </div>

          {showSignatures && (
            <div className="grid grid-cols-3 gap-8 pt-8 mt-4 border-t border-slate-200 text-xs">
              {['Prepared By (HR / Payroll)', 'Checked By (Finance / Accounts)', 'Approved By (Director / GM)'].map((label) => (
                <div key={label} className="text-center">
                  <div className="border-b border-slate-400 h-8 mb-1.5" />
                  <div className="font-semibold text-slate-800">{label}</div>
                  <div className="text-[10px] text-slate-400">
                    {label.startsWith('Prepared') ? currentUser?.fullName || 'Name & Signature' : 'Name, Signature & Date'}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
