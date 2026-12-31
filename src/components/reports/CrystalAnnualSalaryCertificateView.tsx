import React, { useState, useEffect, useCallback } from 'react';
import { ReportPdfDownloadButton } from './ReportPdfDownloadButton';
import * as XLSX from '../../utils/excelAdapter.ts';
import {
  ArrowLeft,
  Download,
  Printer,
  RefreshCw,
  Award,
  AlertCircle,
  Loader2,
  Filter,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { numberToWordsPKR } from '../../utils/pdfExport';
import {
  type CertificateMonthRow,
  type CertificateTotals,
  buildCertificateMonthlyMatrix,
  buildCertificateSummaryMatrix,
} from '../../utils/annualSalaryCertificateReport';

interface AnnualCertificatePayload {
  meta: {
    formCode: string;
    title: string;
    refNo: string;
    fiscalStartYear: number;
    fiscalYearLabel: string;
    companyId: string;
    companyName: string;
    includeDraft: boolean;
    issuedDate: string;
    generatedAt: string;
  };
  employee: {
    id: string;
    empId: string;
    fullName: string;
    fatherName: string;
    cnic: string;
    ntn: string;
    taxStatus: string;
    departmentName: string;
    designationName: string;
    joiningDate: string;
    employmentStatus: string;
    currentMonthlyBasic: number;
    currentMonthlyGross: number;
  };
  employees: { id: string; employeeId: string; fullName: string }[];
  monthlyRows: CertificateMonthRow[];
  totals: CertificateTotals;
}

export interface CrystalAnnualSalaryCertificateViewProps {
  initialEmployeeId?: string;
  initialFiscalStartYear?: number;
  initialCompanyId?: string;
  initialPurpose?: string;
  initialIncludeDraft?: boolean;
  initialShowMonthly?: boolean;
  initialShowComponents?: boolean;
  initialShowIds?: boolean;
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

function fmtDate(d?: string | null): string {
  if (!d) return '—';
  const m = String(d).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return d;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

export const CrystalAnnualSalaryCertificateView: React.FC<CrystalAnnualSalaryCertificateViewProps> = ({
  initialEmployeeId = '',
  initialFiscalStartYear,
  initialCompanyId = '',
  initialPurpose = 'General Verification / Banking / Personal Record',
  initialIncludeDraft = false,
  initialShowMonthly = true,
  initialShowComponents = true,
  initialShowIds = true,
  initialShowSignatures = true,
  onBack,
}) => {
  const { authFetch } = useAuth();
  const now = new Date();
  const defaultFy = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
  const [employeeId, setEmployeeId] = useState(initialEmployeeId);
  const [fiscalStartYear, setFiscalStartYear] = useState(initialFiscalStartYear || defaultFy);
  const [purpose, setPurpose] = useState(initialPurpose);
  const [includeDraft, setIncludeDraft] = useState(initialIncludeDraft);
  const [showMonthly, setShowMonthly] = useState(initialShowMonthly);
  const [showComponents, setShowComponents] = useState(initialShowComponents);
  const [showIds, setShowIds] = useState(initialShowIds);
  const [showSignatures, setShowSignatures] = useState(initialShowSignatures);
  const [data, setData] = useState<AnnualCertificatePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fyOptions = [defaultFy + 1, defaultFy, defaultFy - 1, defaultFy - 2, defaultFy - 3];

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (employeeId) qs.set('employee', employeeId);
      if (initialCompanyId) qs.set('companyId', initialCompanyId);
      qs.set('fiscalStartYear', String(fiscalStartYear));
      qs.set('includeDraft', String(includeDraft));

      const res = await authFetch(`/api/payroll/annual-salary-certificate-report?${qs.toString()}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to load Annual Salary Certificate');
      }
      const payload: AnnualCertificatePayload = await res.json();
      setData(payload);
      if (!employeeId && payload.employee?.id) {
        setEmployeeId(payload.employee.id);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load Annual Salary Certificate');
    } finally {
      setLoading(false);
    }
  }, [authFetch, employeeId, initialCompanyId, fiscalStartYear, includeDraft]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleExportExcel = () => {
    if (!data) return;
    const subtitle = `Annual Salary Certificate — ${data.meta.fiscalYearLabel}`;
    const summaryMatrix = buildCertificateSummaryMatrix(
      data.meta.companyName,
      subtitle,
      data.meta.refNo,
      data.employee,
      data.totals
    );
    const monthlyMatrix = buildCertificateMonthlyMatrix(
      data.meta.companyName,
      `${subtitle} — ${data.employee.empId} ${data.employee.fullName}`,
      data.monthlyRows,
      data.totals
    );

    const wb = XLSX.utils.book_new();
    const wsSummary = XLSX.utils.aoa_to_sheet(summaryMatrix);
    wsSummary['!cols'] = [{ wch: 28 }, { wch: 28 }];
    const wsMonthly = XLSX.utils.aoa_to_sheet(monthlyMatrix);
    wsMonthly['!cols'] = [
      { wch: 6 }, { wch: 13 }, { wch: 12 }, { wch: 12 }, { wch: 11 }, { wch: 11 },
      { wch: 12 }, { wch: 11 }, { wch: 10 }, { wch: 10 }, { wch: 11 }, { wch: 11 },
      { wch: 11 }, { wch: 12 }, { wch: 12 }, { wch: 12 },
    ];
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Annual Summary');
    XLSX.utils.book_append_sheet(wb, wsMonthly, 'Monthly Breakdown');

    XLSX.writeFile(wb, `Annual_Salary_Certificate_${data.employee.empId}_${fiscalStartYear}-${fiscalStartYear + 1}.xlsx`);
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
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
                <Award className="w-4 h-4 text-slate-800" />
                <h1 className="text-base font-bold text-slate-900">Annual Salary Certificate</h1>
                <span className="text-[11px] font-mono font-semibold text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                  HR-ASC-01
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Formal fiscal-year earnings &amp; tax deduction certificate ready for A4 letterhead printing.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
              disabled={!data}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Export Excel (.xlsx)
            </button>
            <ReportPdfDownloadButton
              targetId="crystal-annual-salary-certificate-print-sheet"
              title="Annual_Salary_Certificate"
              filenameSuffix={data?.employee ? `${data.employee.empId}_${fiscalStartYear}-${fiscalStartYear + 1}` : `${fiscalStartYear}-${fiscalStartYear + 1}`}
              companyName={data?.meta?.companyName || 'Continental Plastic Industries (Pvt) Ltd.'}
              orientation="portrait"
              fitToPage={true}
              disabled={!data}
            />
            <button
              type="button"
              onClick={() => window.print()}
              disabled={!data}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Print Certificate
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100">
          <div>
            <label className="text-[11px] font-semibold text-slate-600 block mb-1">Employee</label>
            <select
              aria-label="Employee"
              className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
            >
              {(data?.employees || []).map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.employeeId} — {emp.fullName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] font-semibold text-slate-600 block mb-1">Fiscal Year (Jul – Jun)</label>
            <select
              aria-label="Fiscal Year"
              className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              value={fiscalStartYear}
              onChange={(e) => setFiscalStartYear(Number(e.target.value))}
            >
              {fyOptions.map((y) => (
                <option key={y} value={y}>
                  FY {y}-{y + 1} (Jul - {y} to Jun - {y + 1})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] font-semibold text-slate-600 block mb-1">Certificate Purpose</label>
            <input
              type="text"
              aria-label="Certificate Purpose"
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700 pt-1">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase text-slate-500">
            <Filter className="w-3 h-3" /> Display:
          </span>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={includeDraft} onChange={(e) => setIncludeDraft(e.target.checked)} />
            Include draft months
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={showComponents} onChange={(e) => setShowComponents(e.target.checked)} />
            Annual component summary
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={showMonthly} onChange={(e) => setShowMonthly(e.target.checked)} />
            Monthly breakdown table
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={showIds} onChange={(e) => setShowIds(e.target.checked)} />
            Show CNIC / NTN
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={showSignatures} onChange={(e) => setShowSignatures(e.target.checked)} />
            Authorized sign-off
          </label>
        </div>
      </div>

      {loading && (
        <div className="bg-white border border-slate-200 rounded-xl p-12 flex flex-col items-center justify-center gap-2 text-slate-500 text-xs">
          <Loader2 className="w-6 h-6 animate-spin text-slate-700" />
          Preparing Annual Salary Certificate...
        </div>
      )}
      {!loading && error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl p-4 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}

      {/* Formal A4 Portrait Certificate */}
      {!loading && !error && data && (
        <div
          id="crystal-annual-salary-certificate-print-sheet"
          className="mx-auto max-w-[210mm] bg-white border border-slate-300 shadow-sm p-8 sm:p-10 space-y-5 text-slate-900"
        >
          {/* Letterhead */}
          <div className="border-b-2 border-slate-900 pb-4 flex items-start justify-between gap-4">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">
                Human Resources &amp; Payroll Department
              </div>
              <h2 className="text-xl font-extrabold tracking-tight text-slate-900 mt-1">
                {data.meta.companyName}
              </h2>
              <div className="text-xs font-semibold text-slate-600 mt-0.5">
                Official Annual Remuneration &amp; Tax Deduction Certificate
              </div>
            </div>
            <div className="text-right text-[11px] font-mono border border-slate-400 px-3 py-2 bg-slate-50 shrink-0">
              <div className="font-bold text-slate-900">Ref: {data.meta.refNo}</div>
              <div>Date: {fmtDate(data.meta.issuedDate)}</div>
              <div>Form: {data.meta.formCode}</div>
            </div>
          </div>

          {/* Title Banner */}
          <div className="text-center py-1">
            <h3 className="text-base font-extrabold uppercase tracking-[0.14em] underline underline-offset-4">
              To Whom It May Concern
            </h3>
            <div className="text-xs font-semibold text-slate-600 mt-1">
              ANNUAL SALARY CERTIFICATE — {data.meta.fiscalYearLabel}
            </div>
          </div>

          {/* Certification Paragraph */}
          <p className="text-[13px] leading-relaxed text-justify text-slate-800">
            This is to certify that <strong>{data.employee.fullName}</strong>
            {data.employee.fatherName ? <> s/o / d/o <strong>{data.employee.fatherName}</strong></> : null},
            Employee ID <strong>{data.employee.empId}</strong>, joined{' '}
            <strong>{data.meta.companyName}</strong> on <strong>{fmtDate(data.employee.joiningDate)}</strong> and
            is currently serving as <strong>{data.employee.designationName || 'Employee'}</strong> in the{' '}
            <strong>{data.employee.departmentName}</strong> department. During the fiscal period{' '}
            <strong>{data.meta.fiscalYearLabel}</strong> ({data.totals.monthsWithPayroll} payroll month
            {data.totals.monthsWithPayroll === 1 ? '' : 's'} processed), his/her total gross earnings amounted to{' '}
            <strong>PKR {fmtTotal(data.totals.grossEarnings)}</strong> and net salary disbursed after statutory
            and other deductions amounted to <strong>PKR {fmtTotal(data.totals.netSalary)}</strong>{' '}
            ({numberToWordsPKR(data.totals.netSalary)}).
          </p>

          {/* Employee Particulars Box */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-2 border border-slate-300 rounded-md p-3.5 bg-slate-50/70 text-xs">
            <div>
              <span className="text-slate-500 text-[10px] uppercase font-semibold block">Employee ID</span>
              <span className="font-mono font-bold">{data.employee.empId}</span>
            </div>
            <div>
              <span className="text-slate-500 text-[10px] uppercase font-semibold block">Department</span>
              <span className="font-semibold">{data.employee.departmentName}</span>
            </div>
            <div>
              <span className="text-slate-500 text-[10px] uppercase font-semibold block">Designation</span>
              <span className="font-semibold">{data.employee.designationName || '—'}</span>
            </div>
            <div>
              <span className="text-slate-500 text-[10px] uppercase font-semibold block">Date of Joining</span>
              <span className="font-mono font-semibold">{fmtDate(data.employee.joiningDate)}</span>
            </div>
            {showIds && (
              <>
                <div>
                  <span className="text-slate-500 text-[10px] uppercase font-semibold block">CNIC No.</span>
                  <span className="font-mono font-semibold">{data.employee.cnic || '—'}</span>
                </div>
                <div>
                  <span className="text-slate-500 text-[10px] uppercase font-semibold block">NTN / Tax Status</span>
                  <span className="font-mono font-semibold">
                    {data.employee.ntn || '—'}{data.employee.taxStatus ? ` (${data.employee.taxStatus})` : ''}
                  </span>
                </div>
              </>
            )}
          </div>

          {/* Annual Component Summary */}
          {showComponents && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <table className="w-full border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-slate-900 text-white text-[10px] uppercase">
                    <th className="px-2.5 py-1.5 text-left">Annual Earnings</th>
                    <th className="px-2.5 py-1.5 text-right">Amount (PKR)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-t border-slate-200"><td className="px-2.5 py-1">Basic Salary</td><td className="px-2.5 py-1 text-right font-mono">{fmtTotal(data.totals.basicSalary)}</td></tr>
                  <tr className="border-t border-slate-200 bg-slate-50/60"><td className="px-2.5 py-1">Allowances (HRA, Med, Conv, Fuel, etc.)</td><td className="px-2.5 py-1 text-right font-mono">{fmtTotal(data.totals.allowancesTotal)}</td></tr>
                  <tr className="border-t border-slate-200"><td className="px-2.5 py-1">Overtime</td><td className="px-2.5 py-1 text-right font-mono">{fmt(data.totals.overtimeAmount)}</td></tr>
                  <tr className="border-t border-slate-200 bg-slate-50/60"><td className="px-2.5 py-1">Bonus / Incentives / Arrears</td><td className="px-2.5 py-1 text-right font-mono">{fmt(data.totals.variableAdditions)}</td></tr>
                  <tr className="border-t-2 border-slate-900 bg-slate-100 font-bold"><td className="px-2.5 py-1.5">Total Gross Earnings</td><td className="px-2.5 py-1.5 text-right font-mono">{fmtTotal(data.totals.grossEarnings)}</td></tr>
                </tbody>
              </table>

              <table className="w-full border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-slate-900 text-white text-[10px] uppercase">
                    <th className="px-2.5 py-1.5 text-left">Deductions &amp; Net Pay</th>
                    <th className="px-2.5 py-1.5 text-right">Amount (PKR)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-t border-slate-200"><td className="px-2.5 py-1">Income Tax Withheld</td><td className="px-2.5 py-1 text-right font-mono">{fmt(data.totals.taxDeduction)}</td></tr>
                  <tr className="border-t border-slate-200 bg-slate-50/60"><td className="px-2.5 py-1">EOBI / PESSI (Employee)</td><td className="px-2.5 py-1 text-right font-mono">{fmt(data.totals.eobiDeduction + data.totals.pessiDeduction)}</td></tr>
                  <tr className="border-t border-slate-200"><td className="px-2.5 py-1">Loan / Advance Recovery</td><td className="px-2.5 py-1 text-right font-mono">{fmt(data.totals.loanDeduction)}</td></tr>
                  <tr className="border-t border-slate-200 bg-slate-50/60"><td className="px-2.5 py-1">Attendance / LWP / Other</td><td className="px-2.5 py-1 text-right font-mono">{fmt(data.totals.attendanceAndLwpDeduction + data.totals.otherDeductions)}</td></tr>
                  <tr className="border-t-2 border-slate-900 bg-slate-100 font-bold"><td className="px-2.5 py-1.5">Net Annual Salary Paid</td><td className="px-2.5 py-1.5 text-right font-mono">{fmtTotal(data.totals.netSalary)}</td></tr>
                </tbody>
              </table>
            </div>
          )}

          {/* Monthly Breakdown Table */}
          {showMonthly && (
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                Month-by-Month Payroll Breakdown (Jul - {data.meta.fiscalStartYear} to Jun - {data.meta.fiscalStartYear + 1})
              </div>
              <table className="w-full border-collapse text-[10.5px]">
                <thead>
                  <tr className="bg-slate-800 text-white text-[9.5px] uppercase">
                    <th className="border border-slate-700 px-1.5 py-1.5 text-left">Month</th>
                    <th className="border border-slate-700 px-1.5 py-1.5 text-right">Basic</th>
                    <th className="border border-slate-700 px-1.5 py-1.5 text-right">Allow.</th>
                    <th className="border border-slate-700 px-1.5 py-1.5 text-right">OT/Add.</th>
                    <th className="border border-slate-700 px-1.5 py-1.5 text-right">Gross</th>
                    <th className="border border-slate-700 px-1.5 py-1.5 text-right">Tax</th>
                    <th className="border border-slate-700 px-1.5 py-1.5 text-right">EOBI/PES</th>
                    <th className="border border-slate-700 px-1.5 py-1.5 text-right">Loan/Oth</th>
                    <th className="border border-slate-700 px-1.5 py-1.5 text-right">Net Pay</th>
                  </tr>
                </thead>
                <tbody>
                  {data.monthlyRows.map((m) => (
                    <tr key={m.salaryMonth} className={m.hasPayroll ? 'odd:bg-white even:bg-slate-50/70' : 'text-slate-400 bg-slate-50/30'}>
                      <td className="border border-slate-200 px-1.5 py-1 font-medium whitespace-nowrap">
                        {m.monthLabel}{m.source === 'DRAFT' ? ' *' : ''}
                      </td>
                      <td className="border border-slate-200 px-1.5 py-1 text-right font-mono">{m.hasPayroll ? fmtTotal(m.basicSalary) : '—'}</td>
                      <td className="border border-slate-200 px-1.5 py-1 text-right font-mono">{m.hasPayroll ? fmt(m.allowancesTotal) : '—'}</td>
                      <td className="border border-slate-200 px-1.5 py-1 text-right font-mono">{m.hasPayroll ? fmt(m.overtimeAmount + m.variableAdditions) : '—'}</td>
                      <td className="border border-slate-200 px-1.5 py-1 text-right font-mono font-semibold">{m.hasPayroll ? fmtTotal(m.grossEarnings) : '—'}</td>
                      <td className="border border-slate-200 px-1.5 py-1 text-right font-mono">{m.hasPayroll ? fmt(m.taxDeduction) : '—'}</td>
                      <td className="border border-slate-200 px-1.5 py-1 text-right font-mono">{m.hasPayroll ? fmt(m.eobiDeduction + m.pessiDeduction) : '—'}</td>
                      <td className="border border-slate-200 px-1.5 py-1 text-right font-mono">{m.hasPayroll ? fmt(m.loanDeduction + m.attendanceAndLwpDeduction + m.otherDeductions) : '—'}</td>
                      <td className="border border-slate-200 px-1.5 py-1 text-right font-mono font-bold">{m.hasPayroll ? fmtTotal(m.netSalary) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-200 font-bold text-slate-900 font-mono">
                    <td className="border border-slate-400 px-1.5 py-1.5 font-sans text-[10px] uppercase">Annual Total</td>
                    <td className="border border-slate-400 px-1.5 py-1.5 text-right">{fmtTotal(data.totals.basicSalary)}</td>
                    <td className="border border-slate-400 px-1.5 py-1.5 text-right">{fmtTotal(data.totals.allowancesTotal)}</td>
                    <td className="border border-slate-400 px-1.5 py-1.5 text-right">{fmtTotal(data.totals.overtimeAmount + data.totals.variableAdditions)}</td>
                    <td className="border border-slate-400 px-1.5 py-1.5 text-right">{fmtTotal(data.totals.grossEarnings)}</td>
                    <td className="border border-slate-400 px-1.5 py-1.5 text-right">{fmtTotal(data.totals.taxDeduction)}</td>
                    <td className="border border-slate-400 px-1.5 py-1.5 text-right">{fmtTotal(data.totals.eobiDeduction + data.totals.pessiDeduction)}</td>
                    <td className="border border-slate-400 px-1.5 py-1.5 text-right">{fmtTotal(data.totals.loanDeduction + data.totals.attendanceAndLwpDeduction + data.totals.otherDeductions)}</td>
                    <td className="border border-slate-400 px-1.5 py-1.5 text-right">{fmtTotal(data.totals.netSalary)}</td>
                  </tr>
                </tfoot>
              </table>
              {data.totals.draftMonths > 0 && (
                <div className="text-[10px] text-amber-800">* Includes unposted draft payroll month(s).</div>
              )}
            </div>
          )}

          {/* Purpose & Closing */}
          <div className="text-xs text-slate-700 leading-relaxed pt-1">
            This certificate is issued at the request of the employee for <strong>{purpose}</strong> without any
            financial liability or guarantee on the part of the company or its signatories.
          </div>

          {showSignatures && (
            <div className="grid grid-cols-2 gap-14 pt-12 text-xs">
              <div>
                <div className="border-b border-slate-500 h-8 mb-1.5" />
                <div className="font-bold text-slate-900">Head of Human Resources</div>
                <div className="text-[10.5px] text-slate-500">{data.meta.companyName}</div>
              </div>
              <div>
                <div className="border-b border-slate-500 h-8 mb-1.5" />
                <div className="font-bold text-slate-900">Authorized Finance Signatory &amp; Stamp</div>
                <div className="text-[10.5px] text-slate-500">Issued: {fmtDate(data.meta.issuedDate)}</div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
