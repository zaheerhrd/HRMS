import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Printer,
  Download,
  ArrowLeft,
  Search,
  Filter,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  Building2,
  Calendar,
  CreditCard,
  Receipt,
  FileCheck,
  ChevronDown,
  ChevronRight,
  TrendingDown,
  Clock,
  ShieldCheck,
  DollarSign,
  Percent,
} from 'lucide-react';
import * as XLSX from '../../utils/excelAdapter.ts';
import { useAuth } from '../../context/AuthContext';
import { useCompany } from '../../context/CompanyContext';
import { exportLoanRecoveryLedgerToPDF, formatPKR } from '../../utils/pdfExport';
import { formatDate } from '../../utils/dateUtils';
import { formatStatusLabel } from '../../utils/uiLabels';

interface CrystalLoanRecoveryLedgerViewProps {
  initialPeriod?: string;
  initialCompanyId?: string;
  initialDepartmentId?: string;
  initialType?: string;
  initialStatus?: string;
  initialSearch?: string;
  initialShowKpiBand?: boolean;
  initialShowSignatures?: boolean;
  onBack?: () => void;
}

export const CrystalLoanRecoveryLedgerView: React.FC<CrystalLoanRecoveryLedgerViewProps> = ({
  initialPeriod,
  initialCompanyId,
  initialDepartmentId = 'ALL',
  initialType = 'ALL',
  initialStatus = 'ALL',
  initialSearch = '',
  initialShowKpiBand = true,
  initialShowSignatures = true,
  onBack,
}) => {
  const { authFetch, user } = useAuth();
  const { selectedCompany } = useCompany();
  const printSheetRef = useRef<HTMLDivElement>(null);

  // Filter & Search State
  const [searchTerm, setSearchTerm] = useState<string>(initialSearch);
  const [selectedType, setSelectedType] = useState<string>(initialType || 'ALL'); // ALL, LOAN, ADVANCE
  const [selectedStatus, setSelectedStatus] = useState<string>(initialStatus || 'ALL'); // ALL, ACTIVE, SETTLED, OVERDUE
  const [selectedDepartment, setSelectedDepartment] = useState<string>(initialDepartmentId || 'ALL');
  const [selectedPeriod, setSelectedPeriod] = useState<string>(initialPeriod || new Date().toISOString().slice(0, 7));

  const effectiveCompanyId =
    initialCompanyId && initialCompanyId !== 'ALL' ? initialCompanyId : selectedCompany?.id;

  // Toggles
  const [showKpiBand, setShowKpiBand] = useState<boolean>(initialShowKpiBand);
  const [showSignatures, setShowSignatures] = useState<boolean>(initialShowSignatures);
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});

  // Data & Loading State
  const [ledgerData, setLedgerData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [exportingPDF, setExportingPDF] = useState<boolean>(false);

  // Fetch report data from backend
  const fetchLedgerData = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (effectiveCompanyId) params.append('companyId', effectiveCompanyId);
      if (selectedType !== 'ALL') params.append('type', selectedType);
      if (selectedStatus !== 'ALL') params.append('status', selectedStatus);
      if (selectedDepartment !== 'ALL') params.append('departmentId', selectedDepartment);
      if (selectedPeriod) params.append('period', selectedPeriod);

      const url = `/api/loans/recovery-ledger?${params.toString()}`;
      const res = await (authFetch ? authFetch(url) : fetch(url));

      if (res.ok) {
        const data = await res.json();
        setLedgerData(data);
      } else {
        const err = await res.json().catch(() => ({}));
        setError(err.error || 'Failed to load staff loan recovery ledger.');
      }
    } catch (e: any) {
      console.error('Error fetching loan recovery ledger:', e);
      setError('Network communication error while fetching recovery ledger.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLedgerData();
  }, [effectiveCompanyId, selectedType, selectedStatus, selectedDepartment, selectedPeriod]);

  // Client-side search filtering
  const filteredItems = useMemo(() => {
    if (!ledgerData?.items) return [];
    return ledgerData.items.filter((item: any) => {
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase().trim();
        const codeMatch = (item.employeeCode || '').toLowerCase().includes(q);
        const nameMatch = (item.employeeName || '').toLowerCase().includes(q);
        const refMatch = (item.referenceNumber || '').toLowerCase().includes(q);
        const deptMatch = (item.departmentName || '').toLowerCase().includes(q);
        const desigMatch = (item.designationName || '').toLowerCase().includes(q);
        if (!codeMatch && !nameMatch && !refMatch && !deptMatch && !desigMatch) return false;
      }
      return true;
    });
  }, [ledgerData, searchTerm]);

  // Aggregate stats over filtered items
  const summaryStats = useMemo(() => {
    const items = filteredItems;
    const totalAccounts = items.length;
    const totalDisbursed = items.reduce((sum: number, i: any) => sum + (i.disbursedAmount || 0), 0);
    const totalRecovered = items.reduce((sum: number, i: any) => sum + (i.totalRecovered || 0), 0);
    const totalOutstanding = items.reduce((sum: number, i: any) => sum + (i.outstandingBalance || 0), 0);
    const totalCurrentMonthDeductions = items.reduce((sum: number, i: any) => sum + (i.currentMonthDeduction || 0), 0);
    const activeCount = items.filter((i: any) => i.status === 'ACTIVE' || i.status === 'DISBURSED').length;
    const settledCount = items.filter((i: any) => i.status === 'SETTLED' || i.status === 'RECOVERED').length;
    const recoveryRate = totalDisbursed > 0 ? Number(((totalRecovered / totalDisbursed) * 100).toFixed(1)) : 0;

    return {
      totalAccounts,
      activeCount,
      settledCount,
      totalDisbursed,
      totalRecovered,
      totalOutstanding,
      totalCurrentMonthDeductions,
      recoveryRate,
    };
  }, [filteredItems]);

  const toggleRowExpand = (id: string) => {
    setExpandedRows((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Print Handler
  const handlePrint = () => {
    window.print();
  };

  // High-fidelity Multi-Page Vector Landscape PDF Download
  const handleDownloadPDF = async () => {
    if (!ledgerData) return;
    try {
      setExportingPDF(true);
      exportLoanRecoveryLedgerToPDF({
        companyName: ledgerData.company?.name || selectedCompany?.companyName || 'Continental Plastic Industries (Pvt) Ltd.',
        companyCode: ledgerData.company?.code || selectedCompany?.companyCode || 'CPI',
        period: selectedPeriod,
        scopeType: selectedType,
        statusFilter: selectedStatus,
        items: filteredItems,
        summary: summaryStats,
        showKpiBand,
        showSignatures,
        generatedBy: user?.firstName || 'HR Administrator',
        filename: `CPI_Loan_Advance_Recovery_Ledger_${selectedPeriod || new Date().toISOString().split('T')[0]}.pdf`,
      });
    } catch (err: any) {
      console.warn('PDF export encountered issue, opening print dialog:', err);
      window.print();
    } finally {
      setExportingPDF(false);
    }
  };

  // Excel Spreadsheet Export
  const handleExportExcel = () => {
    if (filteredItems.length === 0) return;

    const rows = filteredItems.map((item: any, idx: number) => ({
      'Sr. #': idx + 1,
      'Employee Code': item.employeeCode,
      'Employee Name': item.employeeName,
      'Department': item.departmentName,
      'Designation': item.designationName,
      'Instrument Type': item.itemType === 'LOAN' ? 'Staff Loan' : 'Salary Advance',
      'Loan / Advance Title': item.instrumentName,
      'Reference #': item.referenceNumber,
      'Disbursement Date': formatDate(item.disbursementDate),
      'Disbursed Principal (PKR)': item.disbursedAmount,
      'Tenure (Months)': item.tenureMonths,
      'Monthly Installment (PKR)': item.monthlyInstallment,
      'Total Installments': item.totalInstallments,
      'Paid Installments': item.paidInstallments,
      'Remaining Installments': item.remainingInstallments,
      'Total Recovered (PKR)': item.totalRecovered,
      'Monthly Deduction Demand (PKR)': item.currentMonthDeduction,
      'Outstanding Balance (PKR)': item.outstandingBalance,
      'Account Status': item.status,
      'Repayment Method': item.repaymentMethod,
    }));

    // Append summary totals row
    rows.push({
      'Sr. #': 'TOTAL',
      'Employee Code': `${filteredItems.length} ACCOUNTS`,
      'Employee Name': '',
      'Department': '',
      'Designation': '',
      'Instrument Type': '',
      'Loan / Advance Title': '',
      'Reference #': '',
      'Disbursement Date': '',
      'Disbursed Principal (PKR)': summaryStats.totalDisbursed,
      'Tenure (Months)': '',
      'Monthly Installment (PKR)': '',
      'Total Installments': '',
      'Paid Installments': '',
      'Remaining Installments': '',
      'Total Recovered (PKR)': summaryStats.totalRecovered,
      'Monthly Deduction Demand (PKR)': summaryStats.totalCurrentMonthDeductions,
      'Outstanding Balance (PKR)': summaryStats.totalOutstanding,
      'Account Status': `RECOVERY RATE: ${summaryStats.recoveryRate}%`,
      'Repayment Method': '',
    } as any);

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Loan_Recovery_Ledger');
    XLSX.writeFile(
      workbook,
      `CPI_Staff_Loan_Recovery_Ledger_${selectedPeriod || new Date().toISOString().split('T')[0]}.xlsx`
    );
  };

  return (
    <div className="min-h-screen bg-slate-100/90 text-slate-800 pb-16 font-sans">
      {/* 1. CRYSTAL REPORTS STICKY TOOLBAR (Hidden in Print) */}
      <div className="sticky top-0 z-30 bg-slate-900 text-white shadow-md border-b border-slate-800 print:hidden">
        <div className="max-w-[1440px] mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          {/* Left: Navigation & Title */}
          <div className="flex items-center gap-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Return to reports hub"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            )}
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase bg-emerald-600 text-white flex items-center gap-1">
                  <CreditCard className="w-3 h-3" />
                  Crystal Treasury Engine
                </span>
                <h1 className="text-sm font-bold tracking-tight text-white">
                  Staff Loan & Advance Recovery Ledger (HR-LON-02)
                </h1>
              </div>
              <p className="text-[11px] text-slate-400">
                Official employee loan disbursement, amortization schedule, payroll recovery, and outstanding liability ledger.
              </p>
            </div>
          </div>

          {/* Center: Search & Quick Filters */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Search */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search employee / loan #..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8 pr-3 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-400 w-44 sm:w-52"
              />
            </div>

            {/* Instrument Type Filter */}
            <select
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-400 cursor-pointer"
            >
              <option value="ALL">All Instruments</option>
              <option value="LOAN">Staff Loans</option>
              <option value="ADVANCE">Salary Advances</option>
            </select>

            {/* Status Filter */}
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-400 cursor-pointer"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active / Running</option>
              <option value="SETTLED">Settled / Recovered</option>
              <option value="OVERDUE">Overdue / Defaulted</option>
            </select>

            {/* Department Filter */}
            <select
              value={selectedDepartment}
              onChange={(e) => setSelectedDepartment(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-400 cursor-pointer"
            >
              <option value="ALL">All Departments</option>
              {ledgerData?.lookups?.departments?.map((d: any) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>

            {/* Period / Month */}
            <div className="flex items-center gap-1 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1">
              <Calendar className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <input
                type="month"
                value={selectedPeriod}
                onChange={(e) => setSelectedPeriod(e.target.value)}
                className="bg-transparent text-xs text-white focus:outline-none cursor-pointer"
              />
            </div>
          </div>

          {/* Right: Customization Toggles & Output Actions */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Toggles */}
            <div className="flex items-center gap-1 bg-slate-800 p-1 rounded-lg border border-slate-700 text-[11px]">
              <button
                type="button"
                onClick={() => setShowKpiBand(!showKpiBand)}
                className={`px-2 py-1 rounded cursor-pointer transition-colors ${
                  showKpiBand ? 'bg-indigo-600 text-white font-medium' : 'text-slate-400 hover:text-white'
                }`}
                title="Toggle KPI Summary Cards"
              >
                <span>KPIs</span>
              </button>
              <button
                type="button"
                onClick={() => setShowSignatures(!showSignatures)}
                className={`px-2 py-1 rounded cursor-pointer transition-colors ${
                  showSignatures ? 'bg-indigo-600 text-white font-medium' : 'text-slate-400 hover:text-white'
                }`}
                title="Toggle 4-tier Signatures Ledger"
              >
                <span>Signatures</span>
              </button>
            </div>

            {/* Excel Export */}
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={loading || !ledgerData}
              className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
              title="Download structured multi-column Excel spreadsheet"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>

            {/* Print Button */}
            <button
              type="button"
              onClick={handlePrint}
              disabled={loading || !ledgerData}
              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
              title="Open browser print dialog in Landscape A4"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print A4</span>
            </button>

            {/* Download PDF */}
            <button
              type="button"
              onClick={handleDownloadPDF}
              disabled={loading || !ledgerData || exportingPDF}
              className="px-3 py-1.5 bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-900 text-xs font-semibold rounded-lg flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
              title="Download pixel-perfect Landscape PDF document"
            >
              <Download className="w-3.5 h-3.5 text-indigo-600" />
              <span>{exportingPDF ? 'Rendering...' : 'Download PDF'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. MAIN REPORT CANVAS AREA */}
      <div className="max-w-[1440px] mx-auto px-4 pt-6 pb-12 flex justify-center print:p-0 print:m-0 print:max-w-none">
        {loading ? (
          <div className="w-full bg-white p-16 rounded-xl border border-slate-200 shadow-sm text-center space-y-3 my-8">
            <div className="w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto" />
            <h3 className="text-sm font-bold text-slate-800">Compiling Staff Loan & Advance Ledger...</h3>
            <p className="text-xs text-slate-500">
              Aggregating disbursements, amortization schedules, payroll deductions, and recovery records.
            </p>
          </div>
        ) : error || !ledgerData ? (
          <div className="w-full bg-white p-12 rounded-xl border border-rose-200 shadow-sm text-center space-y-3 my-8">
            <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" />
            <h3 className="text-sm font-bold text-slate-800">Ledger Data Unavailable</h3>
            <p className="text-xs text-slate-500">{error || 'Unable to retrieve loan recovery ledger.'}</p>
          </div>
        ) : (
          /* A4 LANDSCAPE PRINT SHEET */
          <div
            ref={printSheetRef}
            id="crystal-loan-ledger-print-sheet"
            className="w-full bg-white shadow-2xl rounded-sm p-6 sm:p-8 border border-slate-300 relative print:shadow-none print:border-none print:p-0 print:m-0 print:w-full print:max-w-none"
            style={{
              fontFamily: '"Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, "Helvetica Neue", Arial, sans-serif',
            }}
          >
            <div className="space-y-4">
              {/* ------------------------------------------------------------------ */}
              {/* 1. CRYSTAL REPORT CORPORATE HEADER BAND                            */}
              {/* ------------------------------------------------------------------ */}
              <div className="border-b-2 border-slate-900 pb-3">
                <div className="flex items-start justify-between gap-4">
                  {/* Left: Branding & Title */}
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-lg bg-indigo-950 text-white flex items-center justify-center font-black text-sm tracking-wider shadow-xs shrink-0">
                        CPI
                      </div>
                      <div>
                        <h1 className="text-base font-black tracking-tight text-slate-950 uppercase leading-none">
                          {ledgerData.company?.name || 'CONTINENTAL PLASTIC INDUSTRIES (PVT) LTD.'}
                        </h1>
                        <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block mt-0.5">
                          Enterprise Human Resource Directorate • Treasury & Personnel Recovery Foundation
                        </span>
                      </div>
                    </div>
                    <div className="pt-1.5 flex items-center gap-2">
                      <h2 className="text-sm font-extrabold uppercase tracking-wide text-indigo-950 flex items-center gap-1.5">
                        <CreditCard className="w-4 h-4 text-indigo-600" />
                        <span>OFFICIAL STAFF LOAN & SALARY ADVANCE RECOVERY LEDGER</span>
                      </h2>
                      <span className="text-[10px] font-semibold text-slate-500 font-mono">
                        [SCOPE: {selectedType === 'ALL' ? 'ALL INSTRUMENTS' : selectedType === 'LOAN' ? 'STAFF LOANS ONLY' : 'SALARY ADVANCES ONLY'} • PERIOD: {selectedPeriod || 'ACTIVE'}]
                      </span>
                    </div>
                  </div>

                  {/* Right: Document Control Box */}
                  <div className="border border-slate-300 bg-slate-50/90 p-2 rounded text-[10px] text-right shrink-0 space-y-0.5 font-mono shadow-2xs">
                    <div>
                      <span className="text-slate-500 uppercase mr-1">Doc Form:</span>
                      <strong className="text-slate-900 font-bold">HR-LON-02 (v2.4)</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 uppercase mr-1">Classification:</span>
                      <strong className="text-rose-700 font-bold">STRICTLY CONFIDENTIAL</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 uppercase mr-1">Generated:</span>
                      <span className="text-slate-700">
                        {formatDate(new Date())}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* ------------------------------------------------------------------ */}
              {/* 2. EXECUTIVE KPI SUMMARY BAND                                      */}
              {/* ------------------------------------------------------------------ */}
              {showKpiBand && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pdf-avoid-break">
                  <div className="bg-slate-50 border border-slate-200 p-2.5 rounded-lg">
                    <span className="text-[9px] font-bold text-slate-500 uppercase block tracking-wider">
                      Total Accounts
                    </span>
                    <strong className="text-sm font-black text-slate-900 block mt-0.5">
                      {summaryStats.totalAccounts} Records
                    </strong>
                    <span className="text-[9px] text-slate-500 block">
                      {summaryStats.activeCount} Active • {summaryStats.settledCount} Settled
                    </span>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 p-2.5 rounded-lg">
                    <span className="text-[9px] font-bold text-slate-500 uppercase block tracking-wider">
                      Total Disbursed
                    </span>
                    <strong className="text-sm font-black text-slate-900 block mt-0.5">
                      {formatPKR(summaryStats.totalDisbursed)}
                    </strong>
                    <span className="text-[9px] text-indigo-700 font-semibold block">
                      Cumulative Principal
                    </span>
                  </div>

                  <div className="bg-emerald-50/70 border border-emerald-200 p-2.5 rounded-lg">
                    <span className="text-[9px] font-bold text-emerald-800 uppercase block tracking-wider">
                      Total Recovered
                    </span>
                    <strong className="text-sm font-black text-emerald-900 block mt-0.5">
                      {formatPKR(summaryStats.totalRecovered)}
                    </strong>
                    <span className="text-[9px] text-emerald-700 font-medium block">
                      Payroll & Bank Receipts
                    </span>
                  </div>

                  <div className="bg-rose-50/70 border border-rose-200 p-2.5 rounded-lg">
                    <span className="text-[9px] font-bold text-rose-800 uppercase block tracking-wider">
                      Net Outstanding
                    </span>
                    <strong className="text-sm font-black text-rose-900 block mt-0.5">
                      {formatPKR(summaryStats.totalOutstanding)}
                    </strong>
                    <span className="text-[9px] text-rose-700 font-medium block">
                      Active Corporate Asset
                    </span>
                  </div>

                  <div className="bg-indigo-50/70 border border-indigo-200 p-2.5 rounded-lg">
                    <span className="text-[9px] font-bold text-indigo-800 uppercase block tracking-wider">
                      Monthly Demand
                    </span>
                    <strong className="text-sm font-black text-indigo-950 block mt-0.5">
                      {formatPKR(summaryStats.totalCurrentMonthDeductions)}
                    </strong>
                    <span className="text-[9px] text-indigo-700 font-medium block">
                      Period: {selectedPeriod || 'Current'}
                    </span>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 p-2.5 rounded-lg">
                    <span className="text-[9px] font-bold text-slate-500 uppercase block tracking-wider">
                      Recovery Rate
                    </span>
                    <div className="flex items-center justify-between gap-1 mt-0.5">
                      <strong className="text-sm font-black text-slate-900">
                        {summaryStats.recoveryRate}%
                      </strong>
                    </div>
                    <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden mt-1">
                      <div
                        className="bg-emerald-600 h-full rounded-full transition-all"
                        style={{ width: `${Math.min(100, summaryStats.recoveryRate)}%` }}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* ------------------------------------------------------------------ */}
              {/* 3. MULTI-COLUMN AUDIT RECOVERY LEDGER TABLE                        */}
              {/* ------------------------------------------------------------------ */}
              <div className="border border-slate-300 rounded overflow-x-auto shadow-xs">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-slate-900 text-white font-bold uppercase text-[9.5px] tracking-wider border-b border-slate-800">
                      <th className="py-2.5 px-2 text-center w-8">#</th>
                      <th className="py-2.5 px-2 w-20">Emp Code</th>
                      <th className="py-2.5 px-2.5 min-w-[150px]">Employee Full Name</th>
                      <th className="py-2.5 px-2.5 min-w-[140px]">Department & Role</th>
                      <th className="py-2.5 px-2.5 min-w-[130px]">Instrument & Ref</th>
                      <th className="py-2.5 px-2 text-center w-20">Disbursed</th>
                      <th className="py-2.5 px-2.5 text-right w-24">Principal (PKR)</th>
                      <th className="py-2.5 px-2 text-center w-24">Installments</th>
                      <th className="py-2.5 px-2.5 text-right w-24 text-emerald-300">Recovered</th>
                      <th className="py-2.5 px-2.5 text-right w-24 text-indigo-200">Mo. Demand</th>
                      <th className="py-2.5 px-2.5 text-right w-28 text-rose-300">Outstanding</th>
                      <th className="py-2.5 px-2 text-center w-20">Status</th>
                      <th className="py-2.5 px-2 text-center w-10 print:hidden">View</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {filteredItems.length === 0 ? (
                      <tr>
                        <td colSpan={13} className="py-8 text-center text-slate-500">
                          No loan or advance records matching selected criteria.
                        </td>
                      </tr>
                    ) : (
                      filteredItems.map((item: any, idx: number) => {
                        const isExpanded = Boolean(expandedRows[item.id]);
                        const isLoan = item.itemType === 'LOAN';
                        const percentPaid = item.disbursedAmount > 0
                          ? Math.min(100, Math.round((item.totalRecovered / item.disbursedAmount) * 100))
                          : 0;

                        return (
                          <React.Fragment key={item.id}>
                            <tr
                              className={`hover:bg-slate-50/80 transition-colors ${
                                idx % 2 === 1 ? 'bg-slate-50/40' : 'bg-white'
                              } ${isExpanded ? 'bg-indigo-50/30' : ''}`}
                            >
                              {/* # */}
                              <td className="py-2 px-2 text-center text-slate-500 font-mono text-[10px]">
                                {idx + 1}
                              </td>

                              {/* Emp Code */}
                              <td className="py-2 px-2">
                                <span className="inline-block px-1.5 py-0.5 rounded font-mono font-bold text-[10px] bg-indigo-50 text-indigo-900 border border-indigo-200">
                                  {item.employeeCode}
                                </span>
                              </td>

                              {/* Employee Full Name */}
                              <td className="py-2 px-2.5 font-bold text-slate-900 break-words leading-tight">
                                {item.employeeName}
                              </td>

                              {/* Department & Role */}
                              <td className="py-2 px-2.5 leading-tight">
                                <span className="text-slate-800 font-medium block">
                                  {item.designationName}
                                </span>
                                <span className="text-slate-500 text-[9.5px] block">
                                  {item.departmentName}
                                </span>
                              </td>

                              {/* Instrument & Ref */}
                              <td className="py-2 px-2.5 leading-tight">
                                <div className="flex items-center gap-1">
                                  <span
                                    className={`px-1.5 py-0.2 rounded text-[8.5px] font-extrabold uppercase tracking-wider ${
                                      isLoan ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800'
                                    }`}
                                  >
                                    {isLoan ? 'LOAN' : 'ADV'}
                                  </span>
                                  <strong className="text-slate-900 text-[10.5px]">
                                    {item.instrumentName}
                                  </strong>
                                </div>
                                <span className="font-mono text-[9px] text-slate-500 block mt-0.5">
                                  {item.referenceNumber}
                                </span>
                              </td>

                              {/* Disbursed Date */}
                              <td className="py-2 px-2 text-center text-slate-600 font-mono text-[10px]">
                                {formatDate(item.disbursementDate)}
                              </td>

                              {/* Principal */}
                              <td className="py-2 px-2.5 text-right font-bold text-slate-900 font-mono">
                                {formatPKR(item.disbursedAmount)}
                              </td>

                              {/* Installments Progress */}
                              <td className="py-2 px-2 text-center">
                                <span className="text-[10px] font-semibold text-slate-700 block">
                                  {item.paidInstallments} / {item.totalInstallments}
                                </span>
                                <div className="w-16 bg-slate-200 h-1.5 rounded-full overflow-hidden mx-auto mt-0.5">
                                  <div
                                    className="bg-emerald-600 h-full rounded-full"
                                    style={{ width: `${percentPaid}%` }}
                                  />
                                </div>
                              </td>

                              {/* Total Recovered */}
                              <td className="py-2 px-2.5 text-right font-bold text-emerald-800 font-mono">
                                {formatPKR(item.totalRecovered)}
                              </td>

                              {/* Monthly Demand */}
                              <td className="py-2 px-2.5 text-right font-bold text-indigo-900 font-mono">
                                {formatPKR(item.currentMonthDeduction)}
                              </td>

                              {/* Net Outstanding Balance */}
                              <td className="py-2 px-2.5 text-right font-black font-mono text-rose-800">
                                {formatPKR(item.outstandingBalance)}
                              </td>

                              {/* Status Badge */}
                              <td className="py-2 px-2 text-center">
                                <span
                                  className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase tracking-wider ${
                                    item.status === 'ACTIVE' || item.status === 'DISBURSED'
                                      ? 'bg-blue-100 text-blue-800 border border-blue-300'
                                      : item.status === 'SETTLED' || item.status === 'RECOVERED'
                                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                      : 'bg-rose-100 text-rose-800 border border-rose-300'
                                  }`}
                                >
                                  {formatStatusLabel(item.status)}
                                </span>
                              </td>

                              {/* Expand Chevron (Hidden in Print) */}
                              <td className="py-2 px-2 text-center print:hidden">
                                <button
                                  type="button"
                                  onClick={() => toggleRowExpand(item.id)}
                                  className="p-1 hover:bg-slate-200 rounded text-slate-600 transition-colors cursor-pointer"
                                  title="View installment repayment schedule"
                                >
                                  {isExpanded ? (
                                    <ChevronDown className="w-3.5 h-3.5 text-indigo-600" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </td>
                            </tr>

                            {/* EXPANDABLE REPAYMENT SCHEDULE SUB-TABLE */}
                            {isExpanded && item.schedules && item.schedules.length > 0 && (
                              <tr className="bg-slate-50 border-y border-indigo-200 print:hidden">
                                <td colSpan={13} className="p-3 pl-10">
                                  <div className="bg-white p-3 rounded-lg border border-indigo-200 shadow-2xs space-y-2">
                                    <div className="flex items-center justify-between">
                                      <h4 className="text-xs font-bold text-indigo-950 uppercase flex items-center gap-1.5">
                                        <Clock className="w-3.5 h-3.5 text-indigo-600" />
                                        <span>Amortization Repayment Schedule • {item.referenceNumber}</span>
                                      </h4>
                                      <span className="text-[10px] text-slate-500 font-mono">
                                        Method: {item.repaymentMethod} • Installment: {formatPKR(item.monthlyInstallment)}/mo
                                      </span>
                                    </div>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2">
                                      {item.schedules.map((sch: any) => (
                                        <div
                                          key={sch.installmentNumber}
                                          className={`p-2 rounded border text-[10px] ${
                                            sch.status === 'PAID'
                                              ? 'bg-emerald-50/80 border-emerald-300 text-emerald-950'
                                              : sch.status === 'PARTIALLY_PAID'
                                              ? 'bg-amber-50/80 border-amber-300 text-amber-950'
                                              : 'bg-slate-50 border-slate-200 text-slate-800'
                                          }`}
                                        >
                                          <div className="flex justify-between items-center font-bold">
                                            <span>Inst. #{sch.installmentNumber}</span>
                                            <span
                                              className={`text-[8.5px] uppercase px-1 py-0.2 rounded font-extrabold ${
                                                sch.status === 'PAID'
                                                  ? 'bg-emerald-200 text-emerald-900'
                                                  : 'bg-slate-200 text-slate-700'
                                              }`}
                                            >
                                              {formatStatusLabel(sch.status)}
                                            </span>
                                          </div>
                                          <span className="text-[9px] text-slate-500 font-mono block mt-0.5">
                                            {sch.dueMonth || formatDate(sch.dueDate)}
                                          </span>
                                          <div className="mt-1 flex justify-between items-baseline font-mono">
                                            <span className="text-slate-500 text-[8.5px]">Due:</span>
                                            <strong className="text-slate-900 font-semibold">
                                              {formatPKR(sch.amount)}
                                            </strong>
                                          </div>
                                          {sch.paidAmount > 0 && (
                                            <div className="flex justify-between items-baseline font-mono text-emerald-800 text-[9px]">
                                              <span>Paid:</span>
                                              <span className="font-bold">{formatPKR(sch.paidAmount)}</span>
                                            </div>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })
                    )}

                    {/* GRAND TOTALS ROW (AUDIT GRADE) */}
                    {filteredItems.length > 0 && (
                      <tr className="bg-slate-200/90 font-black text-slate-950 border-t-2 border-slate-900 text-[10.5px]">
                        <td colSpan={6} className="py-3 px-3 text-right uppercase tracking-wider">
                          GRAND AUDIT LEDGER TOTALS ({summaryStats.totalAccounts} ACCOUNTS):
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono font-black text-slate-950">
                          {formatPKR(summaryStats.totalDisbursed)}
                        </td>
                        <td className="py-3 px-2 text-center font-mono">
                          {summaryStats.recoveryRate}% RECOVERED
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono font-black text-emerald-900">
                          {formatPKR(summaryStats.totalRecovered)}
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono font-black text-indigo-950">
                          {formatPKR(summaryStats.totalCurrentMonthDeductions)}
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono font-black text-rose-950">
                          {formatPKR(summaryStats.totalOutstanding)}
                        </td>
                        <td colSpan={2} className="py-3 px-2 text-center font-mono text-[9.5px]">
                          AUDITED LEDGER
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* ------------------------------------------------------------------ */}
              {/* 4. INSTITUTIONAL ATTESTATION & FORMAL SIGN-OFF LEDGER (FOOTER)      */}
              {/* ------------------------------------------------------------------ */}
              {showSignatures && (
                <div className="border-t-2 border-slate-900 pt-3 mt-6 space-y-3 pdf-avoid-break">
                  <div className="text-[10px] text-slate-500 uppercase tracking-wider font-bold flex items-center justify-between">
                    <span>Institutional Attestation & Formal Financial Sign-Off Ledger</span>
                    <span className="font-mono text-[9px]">Document Form: HR-LON-02 • Classification: Strictly Confidential</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                    {/* 1. Payroll & Loan Specialist */}
                    <div className="border border-slate-300 p-2.5 rounded bg-slate-50/50 flex flex-col justify-between h-24 text-[10px]">
                      <div>
                        <span className="font-bold text-slate-800 block uppercase">Prepared By</span>
                        <p className="text-[8px] text-slate-500 leading-tight">Staff Loans & Amortization Specialist</p>
                      </div>
                      <div className="border-t border-slate-400 pt-1 text-center">
                        <span className="text-slate-600 block text-[9px]">Loan Officer Signature & Date</span>
                      </div>
                    </div>

                    {/* 2. Treasury Reviewer */}
                    <div className="border border-slate-300 p-2.5 rounded bg-slate-50/50 flex flex-col justify-between h-24 text-[10px]">
                      <div>
                        <span className="font-bold text-slate-800 block uppercase">Checked By</span>
                        <p className="text-[8px] text-slate-500 leading-tight">Corporate Treasury & Disbursement Officer</p>
                      </div>
                      <div className="border-t border-slate-400 pt-1 text-center">
                        <span className="text-slate-600 block text-[9px]">Treasury Accountant Signature</span>
                      </div>
                    </div>

                    {/* 3. Internal Audit / Manager Finance */}
                    <div className="border border-slate-300 p-2.5 rounded bg-slate-50/50 flex flex-col justify-between h-24 text-[10px]">
                      <div>
                        <span className="font-bold text-slate-800 block uppercase">Verified By</span>
                        <p className="text-[8px] text-slate-500 leading-tight">Manager Finance & Internal Audit</p>
                      </div>
                      <div className="border-t border-slate-400 pt-1 text-center">
                        <span className="text-slate-600 block text-[9px]">Finance Manager Signature</span>
                      </div>
                    </div>

                    {/* 4. Executive Director / GM Operations */}
                    <div className="border border-slate-300 p-2.5 rounded bg-slate-50/50 flex flex-col justify-between h-24 text-[10px]">
                      <div>
                        <span className="font-bold text-slate-800 block uppercase">Institutional Approval</span>
                        <p className="text-[8px] text-slate-500 leading-tight">Director / GM Operations</p>
                      </div>
                      <div className="border-t border-slate-400 pt-1 text-center">
                        <span className="text-slate-600 block text-[9px]">Executive Authority Signature</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Crystal Document Footer line */}
              <div className="pt-2 text-[9px] text-slate-400 flex flex-wrap justify-between items-center border-t border-slate-200 font-mono">
                <span>System: HRMS Enterprise Edition (Crystal Loan Ledger Engine)</span>
                <span>Ref: CPI-HR-LON-02</span>
                <span>
                  Printed: {new Date().toLocaleString()} by {user?.firstName || 'HR Administrator'}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Print-specific style injection to guarantee A4 Landscape perfection */}
      <style dangerouslySetInnerHTML={{
        __html: `
          @media print {
            body {
              background: #ffffff !important;
              color: #000000 !important;
              margin: 0 !important;
              padding: 0 !important;
            }
            @page {
              size: A4 landscape;
              margin: 5mm;
            }
            #crystal-loan-ledger-print-sheet {
              width: 100% !important;
              max-width: 100% !important;
              box-shadow: none !important;
              border: none !important;
              padding: 0 !important;
              margin: 0 !important;
            }
            .overflow-x-auto {
              overflow: visible !important;
            }
            thead {
              display: table-header-group !important;
            }
            tr, .pdf-avoid-break {
              break-inside: avoid !important;
              page-break-inside: avoid !important;
            }
            .print\\:hidden {
              display: none !important;
            }
            * {
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
          }
        `,
      }} />
    </div>
  );
};
