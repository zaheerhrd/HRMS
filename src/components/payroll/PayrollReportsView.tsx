import React, { useState, useEffect } from 'react';
import {
  BarChart3,
  Download,
  Calendar,
  Building,
  Printer,
  FileSpreadsheet,
  Users,
  DollarSign,
  Search,
  FileText,
  Loader2,
  Scale,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { PayrollPeriod } from '../../types/payroll.ts';
import { exportTableToPDF, formatPKR, formatNumber } from '../../utils/pdfExport.ts';
import { CrystalYearlyTaxView } from '../reports/CrystalYearlyTaxView';
import {
  CrystalAllowancesRegisterView,
  CrystalDeductionRegisterView,
} from '../reports/CrystalOperationsReportsView';

export const PayrollReportsView: React.FC = () => {
  const { authFetch, canAccessView } = useAuth();
  const { selectedCompany } = useCompany();

  const [periods, setPeriods] = useState<PayrollPeriod[]>([]);
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>('');
  const [reportData, setReportData] = useState<any>(null);
  const [activeReportTab, setActiveReportTab] = useState<'register' | 'department' | 'tax' | 'statutory'>('register');
  const [loading, setLoading] = useState(true);
  const [exportingPDF, setExportingPDF] = useState(false);
  const [showYearlyTaxCrystal, setShowYearlyTaxCrystal] = useState(false);
  const [activeCrystalRegister, setActiveCrystalRegister] = useState<'ALLOWANCES' | 'DEDUCTIONS' | null>(null);

  const fetchPeriods = async () => {
    try {
      setLoading(true);
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const res = await authFetch(`/api/payroll/periods${compParam}`);
      if (res.ok) {
        const data = await res.json();
        setPeriods(data);
        if (data.length > 0 && !selectedPeriodId) {
          setSelectedPeriodId(data[0].id);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchReport = async (periodId: string) => {
    if (!periodId) return;
    try {
      setLoading(true);
      const res = await authFetch(`/api/payroll/reports/register?periodId=${periodId}`);
      if (res.ok) setReportData(await res.json());
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPeriods();
  }, [selectedCompany]);

  useEffect(() => {
    if (selectedPeriodId) fetchReport(selectedPeriodId);
  }, [selectedPeriodId]);

  const handleExportCSV = () => {
    if (!reportData?.employees) return;
    const rows = [
      [
        'Emp Code',
        'Employee Name',
        'Department',
        'Designation',
        'Gross Earnings',
        'Approved Tax-Exempt Cash',
        'Final Taxable Basis',
        'Tax Deduction',
        'Total Deductions',
        'Final Net Salary',
        'Cash Payment',
        'Bank Transfer',
        'Disbursement Reconciliation',
      ],
      ...reportData.employees.map((e: any) => [
        e.employeeCode,
        `"${e.employeeName}"`,
        `"${e.departmentName}"`,
        `"${e.designationTitle || '—'}"`,
        e.totalEarnings,
        e.approvedTaxExemptAmount || 0,
        e.finalTaxableIncome || 0,
        e.taxDeduction,
        e.totalDeductions,
        e.netSalary,
        e.cashSalaryPayable || 0,
        e.bankTransferPayable || e.netSalary,
        Number(e.cashSalaryPayable || 0) + Number(e.bankTransferPayable || e.netSalary) === Number(e.netSalary)
          ? 'RECONCILED'
          : 'CHECK',
      ]),
    ];
    const csvContent = 'data:text/csv;charset=utf-8,' + rows.map((r) => r.join(',')).join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Payroll-Register-${reportData.period?.salaryMonth}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportPDF = async () => {
    if (!reportData?.employees || reportData.employees.length === 0) return;
    try {
      setExportingPDF(true);
      const employees = reportData.employees;

      const totalGross = employees.reduce((s: number, e: any) => s + Number(e.totalEarnings || 0), 0);
      const totalTaxExempt = employees.reduce((s: number, e: any) => s + Number(e.approvedTaxExemptAmount || 0), 0);
      const totalTaxable = employees.reduce((s: number, e: any) => s + Number(e.finalTaxableIncome || 0), 0);
      const totalTax = employees.reduce((s: number, e: any) => s + Number(e.taxDeduction || 0), 0);
      const totalDeductions = employees.reduce((s: number, e: any) => s + Number(e.totalDeductions || 0), 0);
      const totalNet = employees.reduce((s: number, e: any) => s + Number(e.netSalary || 0), 0);
      const totalCash = employees.reduce((s: number, e: any) => s + Number(e.cashSalaryPayable || 0), 0);
      const totalBank = employees.reduce((s: number, e: any) => s + Number(e.bankTransferPayable || e.netSalary || 0), 0);

      await exportTableToPDF({
        title: 'Monthly Master Salary & Payment Reconciliation Register',
        subtitle: `Official Salary Register for ${reportData.period?.periodName || 'Selected Period'} (${reportData.period?.salaryMonth || ''})`,
        orientation: 'landscape',
        companyName: selectedCompany?.companyName || 'Continental Plastic Industries (Pvt) Ltd.',
        companyLegalName: selectedCompany?.legalName,
        moduleName: 'Payroll & Compensation Management',
        period: `${reportData.period?.periodName || ''} (${reportData.period?.salaryMonth || ''})`,
        confidentialityLabel: 'STRICTLY CONFIDENTIAL - PAYROLL LEDGER',
        filters: {
          Company: selectedCompany?.companyName || 'Consolidated',
          Status: reportData.period?.status || 'Finalized',
          Workforce: `${employees.length} Staff`,
        },
        summaryCards: [
          { label: 'Workforce Processed', value: `${employees.length} Staff`, highlight: true },
          { label: 'Total Gross Payroll', value: formatPKR(totalGross) },
          { label: 'Total Deductions', value: formatPKR(totalDeductions) },
          { label: 'Net Take-Home', value: formatPKR(totalNet), highlight: true },
        ],
        columns: [
          { header: 'Code', dataKey: 'employeeCode', align: 'left' },
          { header: 'Employee Name', dataKey: 'employeeName', align: 'left' },
          { header: 'Department', dataKey: 'departmentName', align: 'left' },
          { header: 'Designation', dataKey: 'designationTitle', align: 'left' },
          { header: 'Gross Earnings', dataKey: 'totalEarningsFormatted', align: 'right' },
          { header: 'Tax-Exempt Cash', dataKey: 'taxExemptFormatted', align: 'right' },
          { header: 'Taxable Basis', dataKey: 'taxableFormatted', align: 'right' },
          { header: 'Income Tax', dataKey: 'taxFormatted', align: 'right' },
          { header: 'Net Salary', dataKey: 'netSalaryFormatted', align: 'right' },
          { header: 'Cash Portion', dataKey: 'cashFormatted', align: 'right' },
          { header: 'Bank Advice', dataKey: 'bankFormatted', align: 'right' },
        ],
        data: employees.map((e: any) => ({
          employeeCode: e.employeeCode || '—',
          employeeName: e.employeeName || '—',
          departmentName: e.departmentName || '—',
          designationTitle: e.designationTitle || '—',
          totalEarningsFormatted: formatPKR(e.totalEarnings),
          taxExemptFormatted: formatPKR(e.approvedTaxExemptAmount || 0),
          taxableFormatted: formatPKR(e.finalTaxableIncome || 0),
          taxFormatted: formatPKR(e.taxDeduction || 0),
          netSalaryFormatted: formatPKR(e.netSalary),
          cashFormatted: formatPKR(e.cashSalaryPayable || 0),
          bankFormatted: formatPKR(e.bankTransferPayable || e.netSalary),
        })),
        totalsRow: {
          employeeCode: 'SUMMARY TOTALS',
          totalEarningsFormatted: formatPKR(totalGross),
          taxExemptFormatted: formatPKR(totalTaxExempt),
          taxableFormatted: formatPKR(totalTaxable),
          taxFormatted: formatPKR(totalTax),
          netSalaryFormatted: formatPKR(totalNet),
          cashFormatted: formatPKR(totalCash),
          bankFormatted: formatPKR(totalBank),
        },
        filename: `Payroll_Register_${reportData.period?.salaryMonth || 'Period'}.pdf`,
      });
    } catch (err) {
      console.error('PDF export failed:', err);
    } finally {
      setExportingPDF(false);
    }
  };

  if (showYearlyTaxCrystal) {
    return <CrystalYearlyTaxView onBack={() => setShowYearlyTaxCrystal(false)} />;
  }
  if (activeCrystalRegister === 'ALLOWANCES') {
    return (
      <CrystalAllowancesRegisterView
        initialPeriodId={selectedPeriodId}
        initialCompanyId={selectedCompany?.id}
        onBack={() => setActiveCrystalRegister(null)}
      />
    );
  }
  if (activeCrystalRegister === 'DEDUCTIONS') {
    return (
      <CrystalDeductionRegisterView
        initialPeriodId={selectedPeriodId}
        initialCompanyId={selectedCompany?.id}
        onBack={() => setActiveCrystalRegister(null)}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header and Controls */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Payroll Reports & Analytics</h2>
          <p className="text-sm text-slate-500">
            Official monthly salary registers, tax statements, department allocations, and compliance reporting
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {(canAccessView('reports-crystal-yearly-tax') || canAccessView('payroll-reports')) && (
            <button
              type="button"
              onClick={() => setShowYearlyTaxCrystal(true)}
              className="flex items-center gap-1.5 bg-sky-700 hover:bg-sky-800 text-white px-3.5 py-2 rounded-lg text-sm font-semibold shadow-xs cursor-pointer transition-colors"
              title="Open Employee Yearly Tax Report (HR-TAX-01 • July–June Crystal Ledger)"
            >
              <Scale className="w-4 h-4" />
              <span>Yearly Tax Report (Crystal)</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveCrystalRegister('ALLOWANCES')}
            className="flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-2 rounded-lg text-sm font-semibold shadow-xs cursor-pointer transition-colors"
            title="Open Allowances Register (HR-ALR-01)"
          >
            <DollarSign className="w-4 h-4" />
            <span>Allowances Register</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveCrystalRegister('DEDUCTIONS')}
            className="flex items-center gap-1.5 bg-amber-700 hover:bg-amber-800 text-white px-3 py-2 rounded-lg text-sm font-semibold shadow-xs cursor-pointer transition-colors"
            title="Open Deduction Register (HR-DDR-01)"
          >
            <BarChart3 className="w-4 h-4" />
            <span>Deduction Register</span>
          </button>

          <select
            value={selectedPeriodId}
            onChange={(e) => setSelectedPeriodId(e.target.value)}
            className="p-2 border border-slate-300 rounded-lg text-sm bg-white font-semibold text-slate-800"
          >
            {periods.map((p) => (
              <option key={p.id} value={p.id}>
                {p.periodName} ({p.salaryMonth})
              </option>
            ))}
          </select>

          <button
            onClick={handleExportPDF}
            disabled={exportingPDF || !reportData?.employees?.length}
            className="flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-2 rounded-lg text-sm font-semibold shadow-xs disabled:opacity-50 cursor-pointer transition-colors"
            title="Download Professional PDF with Letterhead, Totals & Page Numbering"
          >
            {exportingPDF ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileText className="w-4 h-4" />
            )}
            Download PDF
          </button>

          <button
            onClick={handleExportCSV}
            className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-lg text-sm font-semibold shadow-xs cursor-pointer transition-colors"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
        </div>
      </div>

      {/* KPI Overview of Report Period */}
      {reportData?.period && (
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
            <span className="text-xs font-semibold text-slate-500 uppercase">Total Workforce Count</span>
            <div className="text-2xl font-bold text-slate-800 mt-2">{reportData.employees?.length || 0} Staff</div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
            <span className="text-xs font-semibold text-slate-500 uppercase">Total Gross Payroll</span>
            <div className="text-2xl font-bold text-slate-800 mt-2">
              Rs. {Number(reportData.period?.grossPayroll || 0).toLocaleString()}
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
            <span className="text-xs font-semibold text-slate-500 uppercase">Total Deductions</span>
            <div className="text-2xl font-bold text-rose-700 mt-2">
              - Rs. {Number(reportData.period?.totalDeductions || 0).toLocaleString()}
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
            <span className="text-xs font-semibold text-slate-500 uppercase">Net Disbursed Take-Home</span>
            <div className="text-2xl font-bold text-emerald-700 mt-2">
              Rs. {Number(reportData.period?.netPayroll || 0).toLocaleString()}
            </div>
          </div>
        </div>
      )}

      {/* Master Register Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-x-auto custom-scrollbar">
        <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50/50">
          <div>
            <h3 className="font-bold text-slate-800 text-sm">Monthly Master Salary & Payment Reconciliation Register</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Comprehensive breakdown of Gross, Tax Basis, Income Tax, Net Take-Home, Cash Register Portions, and Bank Advice Portions.
            </p>
          </div>
          <span className="text-xs text-slate-500 font-mono">Period: {reportData?.period?.periodName}</span>
        </div>

        <table className="w-full text-left border-collapse text-xs min-w-[1000px]">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
              <th className="py-3 px-3">Code</th>
              <th className="py-3 px-3">Employee Name</th>
              <th className="py-3 px-3">Department</th>
              <th className="py-3 px-3 text-right">Gross Earnings</th>
              <th className="py-3 px-3 text-right text-emerald-800">Tax-Exempt Cash</th>
              <th className="py-3 px-3 text-right">Taxable Basis</th>
              <th className="py-3 px-3 text-right text-rose-700">Income Tax</th>
              <th className="py-3 px-3 text-right font-bold text-slate-900">Final Net</th>
              <th className="py-3 px-3 text-right text-amber-800">Cash Disbursed</th>
              <th className="py-3 px-3 text-right text-indigo-800">Bank Disbursed</th>
              <th className="py-3 px-3 text-center">Reconciliation</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {reportData?.employees?.map((emp: any) => {
              const cashPay = Number(emp.cashSalaryPayable || 0);
              const bankPay = Number(emp.bankTransferPayable || emp.netSalary || 0);
              const netSal = Number(emp.netSalary || 0);
              const exemptCash = Number(emp.approvedTaxExemptAmount || 0);

              return (
                <tr key={emp.id} className="hover:bg-slate-50/60">
                  <td className="py-3 px-3 font-mono font-semibold text-slate-700">{emp.employeeCode}</td>
                  <td className="py-3 px-3 font-medium text-slate-900">{emp.employeeName}</td>
                  <td className="py-3 px-3 text-slate-600">{emp.departmentName}</td>
                  <td className="py-3 px-3 text-right font-mono font-semibold text-slate-900">
                    Rs. {Number(emp.totalEarnings).toLocaleString()}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-emerald-700 font-semibold">
                    {exemptCash > 0 ? `Rs. ${exemptCash.toLocaleString()}` : '—'}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-slate-700">
                    Rs. {Number(emp.finalTaxableIncome || 0).toLocaleString()}
                  </td>
                  <td className="py-3 px-3 text-right text-rose-700 font-mono font-semibold">
                    Rs. {Number(emp.taxDeduction).toLocaleString()}
                  </td>
                  <td className="py-3 px-3 text-right font-bold text-slate-900 font-mono bg-slate-50/40">
                    Rs. {netSal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-3 px-3 text-right font-bold text-amber-800 font-mono">
                    {cashPay > 0 ? `Rs. ${cashPay.toLocaleString(undefined, { minimumFractionDigits: 2 })}` : 'Rs. 0.00'}
                  </td>
                  <td className="py-3 px-3 text-right font-bold text-indigo-800 font-mono">
                    Rs. {bankPay.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-3 px-3 text-center">
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                      ✓ {Math.round(cashPay + bankPay) === Math.round(netSal) ? 'RECONCILED' : 'DISCREPANCY'}
                    </span>
                  </td>
                </tr>
              );
            })}
            {(!reportData?.employees || reportData.employees.length === 0) && (
              <tr>
                <td colSpan={11} className="py-8 text-center text-slate-400 text-sm">
                  Select a calculated payroll period to view comprehensive register reports.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
