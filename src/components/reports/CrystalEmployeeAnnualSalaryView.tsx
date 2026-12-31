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
  Calendar,
  Briefcase,
  Filter,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  buildAnnualSalaryExcelMatrix,
  formatSalaryAmount,
  getSalaryBasisLabel,
  normalizeSalaryBasis,
  type AnnualSalaryEmployeeRow,
  type AnnualSalaryMonthColumn,
  type SalaryBasis,
} from '../../utils/employeeAnnualSalaryReport';

interface FiscalYearOption {
  id: string;
  fiscalYearCode: string;
  fiscalYearName: string;
  label: string;
  startYear: number;
  endYear: number;
  startDate: string;
  endDate: string;
  status: string;
  isCurrent: boolean;
}

interface AnnualSalaryMeta {
  formCode: string;
  title: string;
  companyId: string | null;
  companyName: string;
  fiscalYearId: string;
  fiscalYearCode: string;
  fiscalYearName: string;
  fiscalYearLabel: string;
  startYear: number;
  endYear: number;
  salaryBasis: SalaryBasis;
  salaryBasisLabel: string;
  includeDraft: boolean;
  showEmptyMonths: boolean;
  hasFinalizedData: boolean;
  hasDraftBatches: boolean;
  draftBatchCount: number;
  generatedAt: string;
}

interface AnnualSalaryPayload {
  meta: AnnualSalaryMeta;
  companies: { id: string; companyName: string; companyCode?: string }[];
  fiscalYears: FiscalYearOption[];
  departments: { id: string; departmentName: string }[];
  designations: { id: string; designationName: string }[];
  months: AnnualSalaryMonthColumn[];
  rows: AnnualSalaryEmployeeRow[];
  monthTotals: Record<string, number>;
  grandTotal: number;
  totalEmployees: number;
}

export interface CrystalEmployeeAnnualSalaryViewProps {
  initialCompanyId?: string;
  initialFiscalYearId?: string;
  initialFiscalStartYear?: number;
  initialSalaryBasis?: SalaryBasis;
  initialDepartmentId?: string;
  initialDesignationId?: string;
  initialSearch?: string;
  initialIncludeDraft?: boolean;
  initialShowEmptyMonths?: boolean;
  onBack?: () => void;
}

export const CrystalEmployeeAnnualSalaryView: React.FC<CrystalEmployeeAnnualSalaryViewProps> = ({
  initialCompanyId,
  initialFiscalYearId,
  initialFiscalStartYear,
  initialSalaryBasis = 'NET',
  initialDepartmentId = 'ALL',
  initialDesignationId = 'ALL',
  initialSearch = '',
  initialIncludeDraft = false,
  initialShowEmptyMonths = false,
  onBack,
}) => {
  const { authFetch } = useAuth();

  const [companyId, setCompanyId] = useState<string>(initialCompanyId || '');
  const [fiscalYearId, setFiscalYearId] = useState<string>(initialFiscalYearId || '');
  const [fiscalStartYear, setFiscalStartYear] = useState<number | undefined>(initialFiscalStartYear);
  const [salaryBasis, setSalaryBasis] = useState<SalaryBasis>(normalizeSalaryBasis(initialSalaryBasis));
  const [departmentId, setDepartmentId] = useState<string>(initialDepartmentId || 'ALL');
  const [designationId, setDesignationId] = useState<string>(initialDesignationId || 'ALL');
  const [search, setSearch] = useState<string>(initialSearch || '');
  const [includeDraft, setIncludeDraft] = useState<boolean>(initialIncludeDraft);
  const [showEmptyMonths, setShowEmptyMonths] = useState<boolean>(initialShowEmptyMonths);

  const [data, setData] = useState<AnnualSalaryPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (companyId) params.set('companyId', companyId);
      if (fiscalYearId) params.set('fiscalYearId', fiscalYearId);
      else if (fiscalStartYear) params.set('fiscalStartYear', String(fiscalStartYear));
      params.set('salaryBasis', salaryBasis);
      if (departmentId && departmentId !== 'ALL') params.set('departmentId', departmentId);
      if (designationId && designationId !== 'ALL') params.set('designationId', designationId);
      if (search.trim()) params.set('search', search.trim());
      params.set('includeDraft', includeDraft ? 'true' : 'false');
      params.set('showEmptyMonths', showEmptyMonths ? 'true' : 'false');

      const res = await authFetch(`/api/payroll/employee-annual-salary-report?${params.toString()}`);
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || 'Failed to load Employee Annual Salary Report');
      }
      const json: AnnualSalaryPayload = await res.json();
      setData(json);

      if (!companyId && json.meta.companyId) {
        setCompanyId(json.meta.companyId);
      }
      if (!fiscalYearId && json.meta.fiscalYearId) {
        setFiscalYearId(json.meta.fiscalYearId);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to fetch Employee Annual Salary Report.');
    } finally {
      setLoading(false);
    }
  }, [
    authFetch,
    companyId,
    fiscalYearId,
    fiscalStartYear,
    salaryBasis,
    departmentId,
    designationId,
    search,
    includeDraft,
    showEmptyMonths,
  ]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const handleCompanyChange = (nextCompanyId: string) => {
    setCompanyId(nextCompanyId);
    setFiscalYearId('');
    setFiscalStartYear(undefined);
    setDepartmentId('ALL');
    setDesignationId('ALL');
  };

  const handleFiscalYearChange = (nextFyId: string) => {
    setFiscalYearId(nextFyId);
    const matched = data?.fiscalYears.find((f) => f.id === nextFyId);
    setFiscalStartYear(matched?.startYear);
  };

  const handleExportExcel = () => {
    if (!data || data.rows.length === 0) return;

    const spec = buildAnnualSalaryExcelMatrix({
      companyName: data.meta.companyName,
      fiscalYearLabel: data.meta.fiscalYearLabel,
      salaryBasis: data.meta.salaryBasis,
      months: data.months,
      rows: data.rows,
      monthTotals: data.monthTotals,
      grandTotal: data.grandTotal,
    });

    const ws = XLSX.utils.aoa_to_sheet(spec.matrix);
    ws['!merges'] = spec.merges;

    ws['!cols'] = [
      { wch: 14 }, // Employee ID
      { wch: 26 }, // Employee Name
      { wch: 24 }, // Designation
      ...data.months.map(() => ({ wch: 14 })),
      { wch: 16 }, // Total
    ];

    // Keep Employee ID as text so leading zeros / long codes stay intact; format amounts with #,##0.00
    for (let r = spec.headerRowCount; r < spec.matrix.length; r++) {
      const idCellRef = XLSX.utils.encode_cell({ r, c: 0 });
      if (r < spec.matrix.length - 1 && ws[idCellRef]) {
        ws[idCellRef].t = 's';
        ws[idCellRef].v = String(ws[idCellRef].v ?? '');
        ws[idCellRef].z = '@';
      }
      for (let c = 3; c < spec.totalCols; c++) {
        const cellRef = XLSX.utils.encode_cell({ r, c });
        if (ws[cellRef] && typeof ws[cellRef].v === 'number') {
          ws[cellRef].z = '#,##0.00';
        }
      }
    }

    const wb = XLSX.utils.book_new();
    const sheetTitle = `Annual ${data.meta.salaryBasis === 'GROSS' ? 'Gross' : 'Net'} Salary`;
    XLSX.utils.book_append_sheet(wb, ws, sheetTitle.slice(0, 31));

    const safeComp = (data.meta.companyName || 'Company')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 24);
    const safeFy = `${data.meta.startYear}-${data.meta.endYear}`;
    XLSX.writeFile(wb, `Employee_Annual_${data.meta.salaryBasis === 'GROSS' ? 'Gross' : 'Net'}_Salary_${safeComp}_${safeFy}.xlsx`);
  };

  const handlePrint = () => {
    window.print();
  };

  const months = data?.months || [];
  const rows = data?.rows || [];
  const monthTotals = data?.monthTotals || {};
  const grandTotal = data?.grandTotal || 0;
  const companyName = data?.meta.companyName || 'ENTERPRISE HRMS';
  const fiscalYearLabel = data?.meta.fiscalYearLabel || 'Fiscal Year';
  const activeBasisLabel = getSalaryBasisLabel(data?.meta.salaryBasis || salaryBasis);

  return (
    <div className="space-y-4">
      {/* Dark Control Toolbar (hidden in print) */}
      <div className="bg-slate-900 text-white rounded-xl p-4 shadow-sm border border-slate-800 space-y-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>
            )}
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-white tracking-tight">Employee Annual Salary Report</h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  HR-ANS-01
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Fiscal year month-by-month salary schedule — choose Gross Salary or Net Salary
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Single-select Salary Basis Toggle */}
            <div
              role="radiogroup"
              aria-label="Salary Basis"
              className="inline-flex items-center rounded-lg bg-slate-800 p-0.5 border border-slate-700"
            >
              <button
                type="button"
                role="radio"
                aria-checked={salaryBasis === 'GROSS'}
                onClick={() => setSalaryBasis('GROSS')}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  salaryBasis === 'GROSS'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Gross Salary
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={salaryBasis === 'NET'}
                onClick={() => setSalaryBasis('NET')}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  salaryBasis === 'NET'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Net Salary
              </button>
            </div>

            <button
              type="button"
              onClick={fetchReport}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={!data || rows.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              Export Excel (.xlsx)
            </button>
            <ReportPdfDownloadButton
              targetId="crystal-employee-annual-salary-print-sheet"
              title={`Employee_Annual_${salaryBasis === 'GROSS' ? 'Gross' : 'Net'}_Salary`}
              filenameSuffix={data ? `${data.meta.startYear}-${data.meta.endYear}` : ''}
              companyName={companyName}
              orientation="landscape"
              variant="dark"
              disabled={!data || rows.length === 0}
            />
            <button
              type="button"
              onClick={handlePrint}
              disabled={!data || rows.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-900 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              Print A4
            </button>
          </div>
        </div>

        {/* Filters Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 pt-2 border-t border-slate-800">
          <div className="flex flex-col gap-1">
            <label htmlFor="annual-salary-company" className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 flex items-center gap-1">
              <Building2 className="w-3 h-3" /> Company
            </label>
            <select
              id="annual-salary-company"
              value={companyId}
              onChange={(e) => handleCompanyChange(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-slate-100 rounded-lg px-2.5 py-1.5 text-xs"
            >
              {(data?.companies || []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.companyName}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="annual-salary-fy" className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 flex items-center gap-1">
              <Calendar className="w-3 h-3" /> Fiscal Year
            </label>
            <select
              id="annual-salary-fy"
              value={fiscalYearId}
              onChange={(e) => handleFiscalYearChange(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-slate-100 rounded-lg px-2.5 py-1.5 text-xs"
            >
              {(data?.fiscalYears || []).map((fy) => (
                <option key={fy.id} value={fy.id}>
                  {fy.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="annual-salary-dept" className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 flex items-center gap-1">
              <Filter className="w-3 h-3" /> Department
            </label>
            <select
              id="annual-salary-dept"
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-slate-100 rounded-lg px-2.5 py-1.5 text-xs"
            >
              <option value="ALL">All Departments</option>
              {(data?.departments || []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.departmentName}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="annual-salary-desig" className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 flex items-center gap-1">
              <Briefcase className="w-3 h-3" /> Designation
            </label>
            <select
              id="annual-salary-desig"
              value={designationId}
              onChange={(e) => setDesignationId(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-slate-100 rounded-lg px-2.5 py-1.5 text-xs"
            >
              <option value="ALL">All Designations</option>
              {(data?.designations || []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.designationName}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="annual-salary-search" className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 flex items-center gap-1">
              <Search className="w-3 h-3" /> Search Employee
            </label>
            <input
              id="annual-salary-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Employee ID, Name..."
              className="bg-slate-800 border border-slate-700 text-slate-100 placeholder-slate-500 rounded-lg px-2.5 py-1.5 text-xs"
            />
          </div>

          <div className="flex flex-col justify-end gap-1.5 text-xs">
            <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showEmptyMonths}
                onChange={(e) => setShowEmptyMonths(e.target.checked)}
                className="rounded border-slate-600 bg-slate-800 accent-emerald-500"
              />
              <span>Show all 12 FY months</span>
            </label>
            <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeDraft}
                onChange={(e) => setIncludeDraft(e.target.checked)}
                className="rounded border-slate-600 bg-slate-800 accent-amber-500"
              />
              <span>Include unposted draft payroll</span>
            </label>
          </div>
        </div>
      </div>

      {/* Draft batch notice if no finalized payroll exists yet */}
      {!loading && data && !data.meta.hasFinalizedData && data.meta.hasDraftBatches && !includeDraft && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 print:hidden">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              No finalized payroll exists for <strong>{fiscalYearLabel}</strong>, but{' '}
              <strong>{data.meta.draftBatchCount}</strong> unposted draft payroll batch(es) are available.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setIncludeDraft(true)}
            className="px-3 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
          >
            Include Draft Payroll
          </button>
        </div>
      )}

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-lg text-xs font-medium print:hidden">
          {error}
        </div>
      )}

      {/* Printable Report Sheet matching attached screenshot layout */}
      <div
        id="crystal-employee-annual-salary-print-sheet"
        className="bg-white border border-slate-300 rounded-lg shadow-xs overflow-hidden print:border-none print:shadow-none print:rounded-none"
      >
        <div className="text-center px-6 pt-5 pb-3 border-b border-slate-900 bg-white">
          <h1 className="text-lg font-extrabold text-slate-900 tracking-wide uppercase">
            {companyName.toUpperCase()}
          </h1>
          <p className="text-xs font-semibold text-slate-700 mt-0.5">
            Employee Annual Salary Report — {activeBasisLabel}
          </p>
        </div>

        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-500 text-xs">
            <Loader2 className="w-6 h-6 animate-spin text-slate-600" />
            <span>Loading Employee Annual Salary Report...</span>
          </div>
        ) : rows.length === 0 || months.length === 0 ? (
          <div className="py-12 px-6 text-center text-slate-500 text-xs">
            No salary records found for <strong>{fiscalYearLabel}</strong> ({activeBasisLabel}) with the selected filters.
          </div>
        ) : (
          <div className="overflow-x-auto print:overflow-visible p-3 print:p-0">
            <table className="w-full border-collapse text-[12px] text-slate-900 border border-slate-900">
              <thead>
                <tr className="bg-white">
                  <th
                    rowSpan={2}
                    className="border border-slate-900 px-3 py-2 font-bold text-slate-900 text-center align-middle whitespace-nowrap"
                  >
                    Employee ID
                  </th>
                  <th
                    rowSpan={2}
                    className="border border-slate-900 px-3 py-2 font-bold text-slate-900 text-center align-middle whitespace-nowrap"
                  >
                    Employee Name
                  </th>
                  <th
                    rowSpan={2}
                    className="border border-slate-900 px-3 py-2 font-bold text-slate-900 text-center align-middle whitespace-nowrap"
                  >
                    Designation
                  </th>
                  <th
                    colSpan={months.length + 1}
                    className="border border-slate-900 px-3 py-1.5 font-bold text-slate-900 text-center align-middle whitespace-nowrap"
                  >
                    {fiscalYearLabel}
                  </th>
                </tr>
                <tr className="bg-white">
                  {months.map((col) => (
                    <th
                      key={col.salaryMonth}
                      className="border border-slate-900 px-3 py-1.5 font-bold text-slate-900 text-center align-middle whitespace-nowrap"
                    >
                      {col.label}
                    </th>
                  ))}
                  <th className="border border-slate-900 px-3 py-1.5 font-bold text-slate-900 text-center align-middle whitespace-nowrap">
                    Total
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.employeeDbId} className="hover:bg-slate-50">
                    <td className="border border-slate-700 px-2.5 py-1.5 text-left font-mono tabular-nums whitespace-nowrap">
                      {r.employeeId}
                    </td>
                    <td className="border border-slate-700 px-2.5 py-1.5 text-left whitespace-nowrap">
                      {r.employeeName}
                    </td>
                    <td className="border border-slate-700 px-2.5 py-1.5 text-left whitespace-nowrap">
                      {r.designation}
                    </td>
                    {months.map((col) => (
                      <td
                        key={col.salaryMonth}
                        className="border border-slate-700 px-2.5 py-1.5 text-right tabular-nums whitespace-nowrap"
                      >
                        {formatSalaryAmount(r.amountsByMonth[col.salaryMonth])}
                      </td>
                    ))}
                    <td className="border border-slate-700 px-2.5 py-1.5 text-right font-bold tabular-nums whitespace-nowrap">
                      {formatSalaryAmount(r.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 font-bold text-slate-900">
                  <td
                    colSpan={3}
                    className="border border-slate-900 px-3 py-2 text-right whitespace-nowrap"
                  >
                    Grand Total ({rows.length} {rows.length === 1 ? 'Employee' : 'Employees'})
                  </td>
                  {months.map((col) => (
                    <td
                      key={col.salaryMonth}
                      className="border border-slate-900 px-2.5 py-2 text-right tabular-nums whitespace-nowrap"
                    >
                      {formatSalaryAmount(monthTotals[col.salaryMonth])}
                    </td>
                  ))}
                  <td className="border border-slate-900 px-2.5 py-2 text-right font-extrabold tabular-nums whitespace-nowrap">
                    {formatSalaryAmount(grandTotal)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
