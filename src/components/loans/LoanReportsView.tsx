import React, { useState, useEffect } from 'react';
import {
  FileText,
  Download,
  Filter,
  BarChart3,
  DollarSign,
  TrendingUp,
  AlertTriangle,
  Building2,
  Calendar,
  Users,
  Printer,
  Search,
  Loader2,
  FileSpreadsheet,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { EmployeeLoan, LoanDashboardStats } from '../../types/loan.ts';
import { exportTableToPDF, formatPKR, formatNumber } from '../../utils/pdfExport.ts';
import { CrystalEmployeeLoanLedgerView } from '../reports/CrystalEmployeeLoanLedgerView.tsx';
import { buildFilterWindowUrl, getReportWindowName } from '../reports/reportCatalog.ts';

export const LoanReportsView: React.FC = () => {
  const { authFetch, canAccessView } = useAuth();
  const { selectedCompany } = useCompany();
  const [showEmployeeLoanLedger, setShowEmployeeLoanLedger] = useState(false);

  const [loans, setLoans] = useState<EmployeeLoan[]>([]);
  const [stats, setStats] = useState<LoanDashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [exportingPDF, setExportingPDF] = useState(false);
  const [activeReport, setActiveReport] = useState<
    'portfolio' | 'delinquency' | 'payroll_impact' | 'settlement'
  >('portfolio');
  const [searchTerm, setSearchTerm] = useState('');

  const fetchData = async () => {
    if (!selectedCompany) return;
    try {
      setLoading(true);
      const [loanRes, statRes] = await Promise.all([
        authFetch(`/api/loans/loans?companyId=${selectedCompany.id}`),
        authFetch(`/api/loans/stats?companyId=${selectedCompany.id}`),
      ]);

      if (loanRes.ok) setLoans(await loanRes.json());
      if (statRes.ok) setStats(await statRes.json());
    } catch (err) {
      console.error('Error fetching report data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedCompany]);

  const handleDownloadPDF = async () => {
    if (!loans || loans.length === 0) return;
    try {
      setExportingPDF(true);

      const totalPrincipal = loans.reduce((s, l) => s + Number(l.approvedAmount || 0), 0);
      const totalRecovered = loans.reduce((s, l) => s + Number(l.totalRecovered || 0), 0);
      const totalBalance = loans.reduce((s, l) => s + Number(l.outstandingBalance || 0), 0);
      const totalInstallments = loans.reduce((s, l) => s + Number(l.installmentAmount || 0), 0);

      await exportTableToPDF({
        title: 'Company Loan & Advance Portfolio Register',
        subtitle: `Authorized Financial Audit & Recovery Schedule • Entity: ${selectedCompany?.companyName || 'Enterprise HRMS'}`,
        orientation: 'landscape',
        companyName: selectedCompany?.companyName || 'Continental Plastic Industries (Pvt) Ltd.',
        companyLegalName: selectedCompany?.legalName,
        moduleName: 'Loans & Advances Financial Ledger',
        confidentialityLabel: 'FINANCIAL & RECOVERY AUDIT - STRICTLY CONFIDENTIAL',
        filters: {
          Report: activeReport.toUpperCase(),
          Company: selectedCompany?.companyName || 'All Companies',
          Records: `${loans.length} Accounts`,
        },
        summaryCards: [
          { label: 'Active Loan Accounts', value: `${loans.length} Loans`, highlight: true },
          { label: 'Total Sanctioned Principal', value: formatPKR(totalPrincipal) },
          { label: 'Total Historical Recovered', value: formatPKR(totalRecovered) },
          { label: 'Current Outstanding Balance', value: formatPKR(totalBalance), highlight: true },
        ],
        columns: [
          { header: 'Loan #', dataKey: 'loanNumber', align: 'left' },
          { header: 'Emp Code', dataKey: 'employeeCode', align: 'left' },
          { header: 'Borrower Name', dataKey: 'employeeName', align: 'left' },
          { header: 'Loan Scheme', dataKey: 'typeName', align: 'left' },
          { header: 'Principal Sanctioned', dataKey: 'approvedAmount', align: 'right' },
          { header: 'Total Recovered', dataKey: 'totalRecovered', align: 'right' },
          { header: 'Outstanding Balance', dataKey: 'outstandingBalance', align: 'right' },
          { header: 'Monthly Installment', dataKey: 'installmentAmount', align: 'right' },
          { header: 'Status', dataKey: 'loanStatus', align: 'center' },
        ],
        data: loans.map((l) => ({
          loanNumber: l.loanNumber || '—',
          employeeCode: l.employeeCode || '—',
          employeeName: l.employeeName || '—',
          typeName: l.typeName || '—',
          approvedAmount: formatPKR(l.approvedAmount),
          totalRecovered: formatPKR(l.totalRecovered),
          outstandingBalance: formatPKR(l.outstandingBalance),
          installmentAmount: formatPKR(l.installmentAmount),
          loanStatus: l.loanStatus || '—',
        })),
        totalsRow: {
          loanNumber: 'PORTFOLIO TOTALS',
          approvedAmount: formatPKR(totalPrincipal),
          totalRecovered: formatPKR(totalRecovered),
          outstandingBalance: formatPKR(totalBalance),
          installmentAmount: formatPKR(totalInstallments),
        },
        filename: `Loan_Portfolio_Report_${new Date().toISOString().split('T')[0]}.pdf`,
      });
    } catch (err) {
      console.error('Error generating loan PDF:', err);
    } finally {
      setExportingPDF(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  if (showEmployeeLoanLedger) {
    return (
      <CrystalEmployeeLoanLedgerView onBack={() => setShowEmployeeLoanLedger(false)} />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Loan & Advance Analytics & Reports</h2>
          <p className="text-sm text-slate-500 mt-1">
            Generate auditable financial reports, portfolio summaries, recovery schedules, and delinquency registers.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {(canAccessView('reports-crystal-employee-loan-ledger') || canAccessView('loans-reports')) && (
            <button
              type="button"
              onClick={() => setShowEmployeeLoanLedger(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl transition shadow-xs cursor-pointer"
              title="Open Employee Loan Ledger showing monthly deductions per employee (HR-LON-03)"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Employee Loan Ledger (HR-LON-03)
            </button>
          )}
          <button
            onClick={handleDownloadPDF}
            disabled={exportingPDF || loans.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-xl transition shadow-xs disabled:opacity-50 cursor-pointer"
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
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl transition shadow-xs cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Print View
          </button>
        </div>
      </div>

      {/* Downloadable Loan & Advance Crystal Reports Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2.5">
          Downloadable Crystal Loan & Advance Reports (PDF / Excel / Print A4)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {[
            { id: 'salary-advance-register', code: 'HR-LON-04', label: 'Salary Advance Register', viewKey: 'reports-crystal-salary-advance-register' },
            { id: 'salary-advance-recovery', code: 'HR-LON-05', label: 'Salary Advance Recovery Report', viewKey: 'reports-crystal-salary-advance-recovery' },
            { id: 'loan-settlement-report', code: 'HR-LON-06', label: 'Loan Settlement Report', viewKey: 'reports-crystal-loan-settlement' },
            { id: 'loan-adjustment-report', code: 'HR-LON-07', label: 'Loan Adjustment Report', viewKey: 'reports-crystal-loan-adjustment' },
            { id: 'skipped-instalment-report', code: 'HR-LON-08', label: 'Skipped Instalment Report', viewKey: 'reports-crystal-skipped-instalment' },
            { id: 'loan-closure-register', code: 'HR-LON-09', label: 'Loan Closure Register', viewKey: 'reports-crystal-loan-closure-register' },
          ]
            .filter((rep) => canAccessView(rep.viewKey) || canAccessView('loans-reports'))
            .map((rep) => (
              <button
                key={rep.id}
                type="button"
                onClick={() => {
                  const url = buildFilterWindowUrl(window.location.origin, rep.id);
                  const win = window.open(
                    url,
                    getReportWindowName('filter', rep.id),
                    'popup=yes,width=780,height=640,noopener,noreferrer'
                  );
                  if (!win) {
                    const a = document.createElement('a');
                    a.href = url;
                    a.target = '_blank';
                    a.rel = 'noopener noreferrer';
                    a.click();
                  }
                }}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50 text-left transition cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <FileSpreadsheet className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span className="text-xs font-semibold text-slate-800 truncate">{rep.label}</span>
                </div>
                <span className="text-[10px] font-mono text-slate-500 shrink-0">{rep.code}</span>
              </button>
            ))}
        </div>
      </div>

      {/* Report Selector Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          onClick={() => setActiveReport('portfolio')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition ${
            activeReport === 'portfolio'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          1. Portfolio Overview & Ledger
        </button>
        <button
          onClick={() => setActiveReport('delinquency')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition ${
            activeReport === 'delinquency'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          2. Delinquency & Aging Report
        </button>
        <button
          onClick={() => setActiveReport('payroll_impact')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition ${
            activeReport === 'payroll_impact'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          3. Monthly Payroll Deduction Forecast
        </button>
      </div>

      {/* Summary KPI Strip */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
            <span className="text-xs text-slate-400 block font-medium">Total Loan Sanctions</span>
            <span className="text-xl font-bold text-slate-900 mt-1 block">
              Rs. {Number(stats.totalDisbursedAmount).toLocaleString()}
            </span>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
            <span className="text-xs text-slate-400 block font-medium">Recovered Collections</span>
            <span className="text-xl font-bold text-emerald-600 mt-1 block">
              Rs. {Number(stats.totalRecoveredAmount).toLocaleString()}
            </span>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
            <span className="text-xs text-slate-400 block font-medium">Active Outstanding Liability</span>
            <span className="text-xl font-bold text-slate-900 mt-1 block">
              Rs. {Number(stats.totalOutstandingAmount).toLocaleString()}
            </span>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
            <span className="text-xs text-slate-400 block font-medium">Active Salary Advances</span>
            <span className="text-xl font-bold text-teal-600 mt-1 block">
              Rs. {Number(stats.advancesOutstandingAmount).toLocaleString()}
            </span>
          </div>
        </div>
      )}

      {/* Report Table Display */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden p-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4">
          <div>
            <h3 className="font-bold text-slate-900 text-base">
              {activeReport === 'portfolio' && 'Company Loan Portfolio Register'}
              {activeReport === 'delinquency' && 'Delinquency & Default Risk Analysis'}
              {activeReport === 'payroll_impact' && 'Upcoming Payroll Deduction Forecast'}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Authorized Finance & Audit View • Entity: {selectedCompany?.companyName || 'Enterprise HRMS'}
            </p>
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-slate-500">Generating report...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="bg-slate-50 text-slate-700 uppercase text-xs font-semibold tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Loan #</th>
                  <th className="px-4 py-3">Borrower</th>
                  <th className="px-4 py-3">Scheme</th>
                  <th className="px-4 py-3 text-right">Sanctioned</th>
                  <th className="px-4 py-3 text-right">Recovered</th>
                  <th className="px-4 py-3 text-right">Balance</th>
                  <th className="px-4 py-3 text-right">Monthly Installment</th>
                  <th className="px-4 py-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loans.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 font-mono font-medium text-slate-900">{l.loanNumber}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{l.employeeName}</div>
                      <div className="text-xs text-slate-400">{l.employeeCode}</div>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-700">{l.typeName}</td>
                    <td className="px-4 py-3 text-right font-medium">
                      Rs. {Number(l.approvedAmount).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right text-emerald-600 font-medium">
                      Rs. {Number(l.totalRecovered).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900">
                      Rs. {Number(l.outstandingBalance).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-slate-800">
                      Rs. {Number(l.installmentAmount).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                        {l.loanStatus}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
