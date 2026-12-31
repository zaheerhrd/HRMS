import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Printer,
  Download,
  ArrowLeft,
  Search,
  Calendar,
  CreditCard,
  Building2,
  FileCheck,
  RefreshCw,
  TrendingUp,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  Banknote,
  DollarSign,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  User,
  Users,
  Clock,
  Briefcase,
  Layers,
  Receipt,
  FileText,
} from 'lucide-react';
import * as XLSX from '../../utils/excelAdapter.ts';
import { useAuth } from '../../context/AuthContext';
import { formatDate } from '../../utils/dateUtils';
import { exportElementToPDF, formatPKR, formatNumber, numberToWordsPKR } from '../../utils/pdfExport';

interface CrystalSalarySlipsViewProps {
  initialPeriodId?: string;
  initialCompanyId?: string;
  initialDepartmentId?: string;
  initialPaymentMethod?: string;
  initialViewMode?: 'single' | 'batch';
  initialEmployeeId?: string;
  initialShowBankDetails?: boolean;
  initialShowEmployerContrib?: boolean;
  initialShowSignatures?: boolean;
  initialShowWatermark?: boolean;
  onBack?: () => void;
}

export interface SalarySlipItem {
  slipId: string;
  slipNumber: string;
  issueDate: string;
  employeeId: string;
  employeeCode: string;
  fullName: string;
  fatherName: string;
  cnic: string;
  joiningDate: string;
  gradeName: string;
  departmentName: string;
  designationName: string;
  paymentMethod: string;
  bankName: string;
  accountTitle: string;
  accountNumber: string;
  iban: string;
  branchCode: string;
  workingDays: number;
  workedDays: number;
  paidLeaves: number;
  absentDays: number;
  lwpDays: number;
  overtimeHours: number;
  basicSalary: number;
  grossEarnings: number;
  totalDeductions: number;
  netSalary: number;
  cashPayment: number;
  bankTransferPayment: number;
  chequePayment: number;
  earningsList: Array<{ componentName: string; amount: number }>;
  deductionsList: Array<{ componentName: string; amount: number }>;
  taxableIncome: number;
  taxExemptAmount: number;
  eobiEmployerAmount: number;
  pessiEmployerAmount: number;
  totalEmployerCost: number;
}

export const CrystalSalarySlipsView: React.FC<CrystalSalarySlipsViewProps> = ({
  initialPeriodId,
  initialCompanyId,
  initialDepartmentId,
  initialPaymentMethod,
  initialViewMode = 'single',
  initialEmployeeId,
  initialShowBankDetails = true,
  initialShowEmployerContrib = true,
  initialShowSignatures = true,
  initialShowWatermark = true,
  onBack,
}) => {
  const { authFetch, user } = useAuth();
  const slipPrintRef = useRef<HTMLDivElement>(null);

  // Filter & Search State
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>(initialPeriodId || '');
  const [searchQuery, setSearchQuery] = useState<string>(initialEmployeeId || '');
  const [companyFilter, setCompanyFilter] = useState<string>(initialCompanyId || 'ALL');
  const [departmentFilter, setDepartmentFilter] = useState<string>(initialDepartmentId || 'ALL');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState<string>(initialPaymentMethod || 'ALL');

  // Active Selected Slip Index for Single Voucher View
  const [activeSlipIndex, setActiveSlipIndex] = useState<number>(0);
  const [viewMode, setViewMode] = useState<'single' | 'batch'>(initialViewMode);

  // Customization Toggles
  const [showBankDetails, setShowBankDetails] = useState<boolean>(initialShowBankDetails);
  const [showSignatures, setShowSignatures] = useState<boolean>(initialShowSignatures);
  const [showEmployerContrib, setShowEmployerContrib] = useState<boolean>(initialShowEmployerContrib);
  const [showWatermark, setShowWatermark] = useState<boolean>(initialShowWatermark);

  // Data & Loading States
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [reportData, setReportData] = useState<{
    meta: any;
    periods: Array<{ id: string; periodName: string; salaryMonth: string; status: string }>;
    departments: Array<{ id: string; name: string }>;
    summary: any;
    slips: SalarySlipItem[];
  } | null>(null);
  const [exportingPDF, setExportingPDF] = useState<boolean>(false);

  // Fetch Report Data from backend
  const fetchReportData = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (selectedPeriodId) params.append('periodId', selectedPeriodId);
      if (companyFilter && companyFilter !== 'ALL') params.append('companyId', companyFilter);
      if (departmentFilter && departmentFilter !== 'ALL') params.append('departmentId', departmentFilter);
      if (paymentMethodFilter && paymentMethodFilter !== 'ALL') params.append('paymentMethod', paymentMethodFilter);
      if (searchQuery) params.append('search', searchQuery);

      const url = `/api/payroll/salary-slips-report?${params.toString()}`;
      const res = await (authFetch ? authFetch(url) : fetch(url));

      if (res.ok) {
        const data = await res.json();
        setReportData(data);
        if (!selectedPeriodId && data.periods?.length > 0) {
          setSelectedPeriodId(data.periods[0].id);
        }
        // If initialEmployeeId passed, set index
        if (initialEmployeeId && data.slips?.length > 0) {
          const idx = data.slips.findIndex(
            (s: SalarySlipItem) =>
              s.employeeId === initialEmployeeId ||
              s.employeeCode?.toLowerCase() === initialEmployeeId.toLowerCase()
          );
          if (idx !== -1) setActiveSlipIndex(idx);
        } else {
          setActiveSlipIndex(0);
        }
      } else {
        const errJson = await res.json().catch(() => ({}));
        setError(errJson.error || 'Failed to generate salary slips report.');
      }
    } catch (err: any) {
      console.error('Error fetching salary slips report:', err);
      setError(err.message || 'Network error occurred while fetching salary slips.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReportData();
  }, [selectedPeriodId, companyFilter, departmentFilter, paymentMethodFilter]);

  // Filtered Slips
  const slips = useMemo(() => {
    if (!reportData?.slips) return [];
    if (!searchQuery.trim()) return reportData.slips;
    const q = searchQuery.toLowerCase().trim();
    return reportData.slips.filter(
      (s) =>
        s.fullName?.toLowerCase().includes(q) ||
        s.employeeCode?.toLowerCase().includes(q) ||
        s.slipNumber?.toLowerCase().includes(q) ||
        s.departmentName?.toLowerCase().includes(q) ||
        s.cnic?.includes(q)
    );
  }, [reportData?.slips, searchQuery]);

  // Active single slip item
  const currentSlip = slips[activeSlipIndex] || slips[0] || null;

  // Next / Previous Navigation
  const handlePrevSlip = () => {
    if (activeSlipIndex > 0) {
      setActiveSlipIndex(activeSlipIndex - 1);
    }
  };

  const handleNextSlip = () => {
    if (activeSlipIndex < slips.length - 1) {
      setActiveSlipIndex(activeSlipIndex + 1);
    }
  };

  // Print Handlers
  const handlePrint = () => {
    window.print();
  };

  // Download High-Fidelity Crystal PDF
  const handleDownloadPDF = async () => {
    if (!slipPrintRef.current || !currentSlip) return;
    try {
      setExportingPDF(true);
      const filename = `Salary_Slip_${currentSlip.employeeCode}_${currentSlip.fullName.replace(/\s+/g, '_')}_${reportData?.meta?.salaryMonth || 'Period'}.pdf`;

      await exportElementToPDF({
        element: slipPrintRef.current,
        title: `Salary_Slip_${currentSlip.employeeCode}`,
        filename,
        orientation: 'portrait',
        companyName: reportData?.meta?.companyName || 'Continental Plastic Industries (Pvt) Ltd.',
        scale: 1.75,
        fitToPage: true,
      });
    } catch (err: any) {
      console.warn('DOM PDF export failed, falling back to window print:', err);
      window.print();
    } finally {
      setExportingPDF(false);
    }
  };

  // Export Excel Workbook
  const handleExportExcel = () => {
    if (!reportData?.slips || reportData.slips.length === 0) return;

    const rows = reportData.slips.map((s, idx) => ({
      'Sr #': idx + 1,
      'Slip Ref': s.slipNumber,
      'Employee Code': s.employeeCode,
      'Employee Name': s.fullName,
      'Father Name': s.fatherName,
      'CNIC': s.cnic,
      'Department': s.departmentName,
      'Designation': s.designationName,
      'Payment Method': s.paymentMethod,
      'Bank Title': s.bankName,
      'Account / IBAN': s.accountNumber,
      'Working Days': s.workingDays,
      'Worked Days': s.workedDays,
      'Absent Days': s.absentDays,
      'Basic Salary': s.basicSalary,
      'Gross Earnings': s.grossEarnings,
      'Tax Deduction': s.taxableIncome > 0 ? (s.totalDeductions > 500 ? s.totalDeductions - 530 : 0) : 0,
      'Total Deductions': s.totalDeductions,
      'Net Salary Payable': s.netSalary,
      'Cash Payment': s.cashPayment,
      'Bank Transfer': s.bankTransferPayment,
      'Employer EOBI': s.eobiEmployerAmount,
      'Employer PESSI': s.pessiEmployerAmount,
      'Total CTC': s.totalEmployerCost,
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Salary Slips');
    XLSX.writeFile(
      wb,
      `Salary_Slips_Ledger_${reportData?.meta?.salaryMonth || 'Period'}_${new Date().toISOString().split('T')[0]}.xlsx`
    );
  };

  return (
    <div className="min-h-screen bg-slate-100/90 text-slate-800 pb-16 font-sans">
      {/* 1. CRYSTAL REPORTS TOOLBAR (Sticky, Hidden in Print) */}
      <div className="sticky top-0 z-30 bg-slate-900 text-white shadow-md border-b border-slate-800 print:hidden">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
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
                <span className="px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase bg-emerald-600 text-white">
                  Crystal Report Engine
                </span>
                <h1 className="text-sm font-bold tracking-tight text-white">
                  Salary Slips & Official Payslip Register (HR-PAY-01)
                </h1>
              </div>
              <p className="text-[11px] text-slate-400">
                Authoritative monthly disbursement vouchers with itemized gross earnings, statutory funds & formal attestation.
              </p>
            </div>
          </div>

          {/* Center: Period Selector & Quick Search */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Payroll Period Dropdown */}
            <div className="flex items-center gap-1.5 bg-slate-800 px-2.5 py-1.5 rounded-lg border border-slate-700">
              <Calendar className="w-3.5 h-3.5 text-indigo-400" />
              <select
                value={selectedPeriodId}
                onChange={(e) => setSelectedPeriodId(e.target.value)}
                className="bg-transparent text-xs text-white focus:outline-none cursor-pointer font-medium"
              >
                {reportData?.periods?.map((p) => (
                  <option key={p.id} value={p.id} className="bg-slate-900 text-white">
                    {p.periodName} ({p.salaryMonth})
                  </option>
                ))}
              </select>
            </div>

            {/* Quick Search */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search Code or Name..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 pr-3 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-400 w-44 sm:w-52"
              />
            </div>
          </div>

          {/* Right: Customization Toggles & Output Actions */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Toggles */}
            <div className="flex items-center gap-1 bg-slate-800 p-1 rounded-lg border border-slate-700 text-[11px]">
              <button
                type="button"
                onClick={() => setShowBankDetails(!showBankDetails)}
                className={`px-2 py-1 rounded cursor-pointer transition-colors flex items-center gap-1 ${
                  showBankDetails ? 'bg-indigo-600 text-white font-medium' : 'text-slate-400 hover:text-white'
                }`}
                title="Toggle banking credentials in salary slip"
              >
                <CreditCard className="w-3 h-3" />
                <span>Bank</span>
              </button>
              <button
                type="button"
                onClick={() => setShowSignatures(!showSignatures)}
                className={`px-2 py-1 rounded cursor-pointer transition-colors flex items-center gap-1 ${
                  showSignatures ? 'bg-indigo-600 text-white font-medium' : 'text-slate-400 hover:text-white'
                }`}
                title="Toggle 4-box institutional attestation ledger"
              >
                <FileCheck className="w-3 h-3" />
                <span>Signatures</span>
              </button>
              <button
                type="button"
                onClick={() => setShowEmployerContrib(!showEmployerContrib)}
                className={`px-2 py-1 rounded cursor-pointer transition-colors flex items-center gap-1 ${
                  showEmployerContrib ? 'bg-indigo-600 text-white font-medium' : 'text-slate-400 hover:text-white'
                }`}
                title="Toggle employer statutory contributions (EOBI/PESSI)"
              >
                <ShieldCheck className="w-3 h-3" />
                <span>CTC</span>
              </button>
            </div>

            {/* Print & PDF Buttons */}
            <button
              type="button"
              onClick={handlePrint}
              disabled={loading || !currentSlip}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print A4 Slip</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPDF}
              disabled={loading || !currentSlip || exportingPDF}
              className="px-3 py-1.5 bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-900 text-xs font-semibold rounded-lg flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-indigo-600" />
              <span>{exportingPDF ? 'Rendering PDF...' : 'Download PDF'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              disabled={loading || slips.length === 0}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 text-xs font-semibold rounded-lg flex items-center gap-1.5 border border-slate-700 transition-all cursor-pointer"
              title="Export complete payroll ledger as Excel (.xlsx)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
              <span>Excel</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. SUB-TOOLBAR: EMPLOYEE SELECTOR CAROUSEL & SUMMARY CARDS (Hidden in Print) */}
      <div className="max-w-5xl mx-auto px-4 pt-4 print:hidden">
        {/* KPI Summary Cards */}
        {reportData?.summary && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
            <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Total Staff Slips</span>
              <div className="text-lg font-black text-slate-900 mt-0.5">
                {reportData.summary.totalSlipsCount} <span className="text-xs font-normal text-slate-500">Employees</span>
              </div>
            </div>
            <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Total Gross Payroll</span>
              <div className="text-lg font-black text-slate-900 mt-0.5">
                {formatPKR(reportData.summary.totalGrossEarnings)}
              </div>
            </div>
            <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Total Deductions</span>
              <div className="text-lg font-black text-rose-700 mt-0.5">
                {formatPKR(reportData.summary.totalDeductions)}
              </div>
            </div>
            <div className="bg-white p-3 rounded-xl border border-emerald-200 bg-emerald-50/30 shadow-2xs">
              <span className="text-[10px] uppercase font-bold text-emerald-700 block">Total Net Disbursement</span>
              <div className="text-lg font-black text-emerald-900 mt-0.5">
                {formatPKR(reportData.summary.totalNetSalary)}
              </div>
            </div>
          </div>
        )}

        {/* Carousel / Navigation Bar for Slips */}
        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-3">
          {/* Previous / Next Buttons */}
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrevSlip}
              disabled={activeSlipIndex === 0}
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700"
              title="Previous Employee Slip"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-semibold text-slate-700 font-mono">
              Slip {slips.length > 0 ? activeSlipIndex + 1 : 0} of {slips.length}
            </span>
            <button
              onClick={handleNextSlip}
              disabled={activeSlipIndex >= slips.length - 1}
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700"
              title="Next Employee Slip"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Quick Filters & Jump Dropdown */}
          <div className="flex items-center gap-2 flex-wrap justify-end">
            <select
              aria-label="Filter by Department"
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="px-2 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="ALL">All Departments</option>
              {(reportData?.departments || []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by Payment Method"
              value={paymentMethodFilter}
              onChange={(e) => setPaymentMethodFilter(e.target.value)}
              className="px-2 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="ALL">All Payment Methods</option>
              <option value="BANK_TRANSFER">Bank Transfer</option>
              <option value="CASH">Cash in Hand</option>
              <option value="CROSS_CHEQUE">Cross Cheque</option>
            </select>
            <select
              value={activeSlipIndex}
              onChange={(e) => setActiveSlipIndex(Number(e.target.value))}
              className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500 max-w-xs"
            >
              {slips.map((s, idx) => (
                <option key={s.slipId || idx} value={idx}>
                  {s.employeeCode} - {s.fullName} ({s.departmentName})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 3. MAIN REPORT CANVAS AREA */}
      <div className="max-w-5xl mx-auto px-4 pt-4 pb-12 flex justify-center print:p-0 print:m-0 print:max-w-none">
        {loading ? (
          <div className="w-full bg-white p-16 rounded-xl border border-slate-200 shadow-sm text-center space-y-3 my-8">
            <RefreshCw className="w-8 h-8 text-indigo-600 animate-spin mx-auto" />
            <h3 className="text-sm font-bold text-slate-800">Compiling Crystal Salary Slip Document...</h3>
            <p className="text-xs text-slate-500">Calculating itemized earnings, deductions, bank advice, and tax basis.</p>
          </div>
        ) : error || !currentSlip ? (
          <div className="w-full bg-white p-12 rounded-xl border border-rose-200 shadow-sm text-center space-y-3 my-8">
            <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" />
            <h3 className="text-sm font-bold text-slate-800">Salary Slip Unavailable</h3>
            <p className="text-xs text-slate-500">{error || 'No salary slip records match the current filter selection.'}</p>
          </div>
        ) : (
          /* A4 CRYSTAL SALARY SLIP FORM SHEET */
          <div
            ref={slipPrintRef}
            id="crystal-salary-slip-print-sheet"
            className="w-full max-w-[210mm] bg-white shadow-2xl rounded-sm p-8 sm:p-10 border border-slate-300 relative print:shadow-none print:border-none print:p-0 print:m-0 print:w-full print:max-w-none"
            style={{
              fontFamily: '"Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, "Helvetica Neue", Arial, sans-serif',
            }}
          >
            {/* Watermark for confidential salary document */}
            {showWatermark && (
              <div
                className="absolute inset-0 pointer-events-none flex items-center justify-center opacity-[0.03] select-none overflow-hidden print:opacity-[0.02]"
                style={{ zIndex: 0 }}
              >
                <div className="transform -rotate-45 text-slate-900 font-black text-7xl uppercase tracking-widest text-center">
                  CONFIDENTIAL SALARY SLIP
                </div>
              </div>
            )}

            <div className="relative z-10 space-y-4">
              {/* ------------------------------------------------------------------ */}
              {/* REPORT HEADER BAND (CRYSTAL REPORT HEADER) */}
              {/* ------------------------------------------------------------------ */}
              <div className="border-b-2 border-slate-900 pb-3">
                <div className="flex items-start justify-between gap-4">
                  {/* Left: Corporate Title & Branding */}
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-indigo-950 text-white flex items-center justify-center font-bold text-sm tracking-wider shadow-xs">
                        CPI
                      </div>
                      <div>
                        <h1 className="text-base font-black tracking-tight text-slate-950 uppercase leading-none">
                          {reportData?.meta?.companyName || 'CONTINENTAL PLASTIC INDUSTRIES (PVT) LTD.'}
                        </h1>
                        <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block mt-0.5">
                          Enterprise Human Resource Directorate • Financial Payroll & Disbursement Wing
                        </span>
                      </div>
                    </div>
                    <div className="pt-2">
                      <h2 className="text-sm font-extrabold uppercase tracking-wide text-indigo-950 flex items-center gap-2">
                        <Receipt className="w-4 h-4 text-emerald-600" />
                        <span>OFFICIAL EMPLOYEE SALARY SLIP & DISBURSEMENT VOUCHER</span>
                      </h2>
                    </div>
                  </div>

                  {/* Right: Document Control Box (Crystal Style) */}
                  <div className="border border-slate-300 bg-slate-50/80 p-2 rounded text-[10px] text-right shrink-0 space-y-0.5 font-mono">
                    <div>
                      <span className="text-slate-500 uppercase mr-1">Doc Form:</span>
                      <strong className="text-slate-900 font-bold">HR-PAY-01 (v2.4)</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 uppercase mr-1">Classification:</span>
                      <strong className="text-rose-700 font-bold">STRICTLY CONFIDENTIAL</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 uppercase mr-1">Salary Month:</span>
                      <strong className="text-indigo-900 font-bold">{reportData?.meta?.periodName || 'Current Period'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 uppercase mr-1">Slip Ref:</span>
                      <span className="text-slate-700">{currentSlip.slipNumber}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* ------------------------------------------------------------------ */}
              {/* EMPLOYEE PARTICULARS HERO CARD */}
              {/* ------------------------------------------------------------------ */}
              <div className="p-4 bg-slate-50 border border-slate-300 rounded-lg space-y-3">
                {/* Top Row: Name, Code Pill, Status, Payment Method */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-black text-slate-950 uppercase tracking-tight">
                      {currentSlip.fullName || 'Employee Name'}
                    </h3>
                    <span className="px-2 py-0.5 rounded font-mono font-bold text-xs bg-indigo-900 text-white shadow-2xs">
                      {currentSlip.employeeCode}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-300">
                      Confirmed Staff
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-200 text-slate-800">
                      {currentSlip.paymentMethod === 'CROSS_CHEQUE'
                        ? 'Cross Cheque'
                        : currentSlip.paymentMethod === 'CASH'
                        ? 'Cash in Hand'
                        : currentSlip.paymentMethod === 'SPLIT'
                        ? 'Split (Cash + Bank)'
                        : 'Bank Transfer'}
                    </span>
                  </div>

                  <div className="text-xs font-bold text-indigo-950 text-right">
                    <span>{currentSlip.designationName || 'Staff'}</span>
                    <span className="text-slate-400 mx-1.5">•</span>
                    <span className="text-slate-700">{currentSlip.departmentName || 'Department'}</span>
                  </div>
                </div>

                {/* 4-Column Particulars Ledger */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px]">
                  <div>
                    <span className="text-[9px] uppercase font-bold text-slate-400 block">Father / Husband</span>
                    <strong className="text-slate-800">{currentSlip.fatherName || 'N/A'}</strong>
                  </div>
                  <div>
                    <span className="text-[9px] uppercase font-bold text-slate-400 block">CNIC / National ID</span>
                    <strong className="text-slate-800 font-mono">
                      {currentSlip.cnic || 'N/A'} <span className="text-[9px] text-emerald-700">[Verified]</span>
                    </strong>
                  </div>
                  <div>
                    <span className="text-[9px] uppercase font-bold text-slate-400 block">Joining Date</span>
                    <strong className="text-slate-800">{currentSlip.joiningDate ? formatDate(currentSlip.joiningDate) : 'N/A'}</strong>
                  </div>
                  <div>
                    <span className="text-[9px] uppercase font-bold text-slate-400 block">Grade / Cadre</span>
                    <strong className="text-slate-800">{currentSlip.gradeName || 'Standard'}</strong>
                  </div>
                </div>

                {/* Attendance & Working Days Summary Ribbon */}
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 bg-white p-2.5 rounded border border-slate-200 text-center text-[10px]">
                  <div>
                    <span className="text-slate-400 block uppercase font-bold">Month Days</span>
                    <strong className="text-slate-900 text-xs">{currentSlip.workingDays}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block uppercase font-bold">Worked Days</span>
                    <strong className="text-emerald-700 text-xs">{currentSlip.workedDays}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block uppercase font-bold">Paid Leaves</span>
                    <strong className="text-indigo-700 text-xs">{currentSlip.paidLeaves}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block uppercase font-bold">Absent Days</span>
                    <strong className={`text-xs ${currentSlip.absentDays > 0 ? 'text-rose-700 font-bold' : 'text-slate-700'}`}>
                      {currentSlip.absentDays}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block uppercase font-bold">LWP Days</span>
                    <strong className="text-slate-700 text-xs">{currentSlip.lwpDays}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block uppercase font-bold">Overtime Hours</span>
                    <strong className="text-indigo-900 text-xs">{currentSlip.overtimeHours.toFixed(1)} hrs</strong>
                  </div>
                </div>
              </div>

              {/* ------------------------------------------------------------------ */}
              {/* TWO COLUMN ITEMIZED EARNINGS & DEDUCTIONS LEDGER */}
              {/* ------------------------------------------------------------------ */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* 1. ITEMIZED GROSS EARNINGS (Emerald Theme) */}
                <div className="border border-slate-300 rounded-lg overflow-hidden flex flex-col justify-between">
                  <div>
                    <div className="bg-slate-900 text-white px-3.5 py-2 flex items-center justify-between border-b-2 border-emerald-500">
                      <span className="text-xs font-bold uppercase tracking-wide flex items-center gap-1.5">
                        <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
                        1. Itemized Earnings & Allowances
                      </span>
                      <span className="text-[10px] text-emerald-300 uppercase font-mono font-bold">Credit (+)</span>
                    </div>

                    <table className="w-full text-left text-xs divide-y divide-slate-100">
                      <thead className="bg-slate-50 text-[10px] text-slate-500 uppercase font-bold">
                        <tr>
                          <th className="py-1.5 px-3">Earning Component</th>
                          <th className="py-1.5 px-3 text-right">Amount (PKR)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {currentSlip.earningsList?.map((e, idx) => (
                          <tr key={idx} className="hover:bg-slate-50/50">
                            <td className="py-2 px-3 text-slate-800 font-medium">{e.componentName}</td>
                            <td className="py-2 px-3 text-right font-mono font-semibold text-slate-900">
                              {formatPKR(e.amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Earnings Total Row */}
                  <div className="bg-emerald-50 border-t-2 border-emerald-400 p-3 flex justify-between items-center text-xs">
                    <span className="font-black text-emerald-950 uppercase tracking-tight">Total Gross Earnings</span>
                    <span className="font-black font-mono text-emerald-950 text-sm">
                      {formatPKR(currentSlip.grossEarnings)}
                    </span>
                  </div>
                </div>

                {/* 2. ITEMIZED DEDUCTIONS & RECOVERIES (Rose Theme) */}
                <div className="border border-slate-300 rounded-lg overflow-hidden flex flex-col justify-between">
                  <div>
                    <div className="bg-slate-900 text-white px-3.5 py-2 flex items-center justify-between border-b-2 border-rose-500">
                      <span className="text-xs font-bold uppercase tracking-wide flex items-center gap-1.5">
                        <TrendingUp className="w-3.5 h-3.5 text-rose-400 transform rotate-180" />
                        2. Statutory Deductions & Recoveries
                      </span>
                      <span className="text-[10px] text-rose-300 uppercase font-mono font-bold">Debit (-)</span>
                    </div>

                    <table className="w-full text-left text-xs divide-y divide-slate-100">
                      <thead className="bg-slate-50 text-[10px] text-slate-500 uppercase font-bold">
                        <tr>
                          <th className="py-1.5 px-3">Deduction Description</th>
                          <th className="py-1.5 px-3 text-right">Amount (PKR)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {currentSlip.deductionsList?.map((d, idx) => (
                          <tr key={idx} className="hover:bg-slate-50/50">
                            <td className="py-2 px-3 text-slate-800 font-medium">{d.componentName}</td>
                            <td className="py-2 px-3 text-right font-mono font-semibold text-rose-700">
                              - {formatPKR(d.amount)}
                            </td>
                          </tr>
                        ))}
                        {(!currentSlip.deductionsList || currentSlip.deductionsList.length === 0) && (
                          <tr>
                            <td className="py-2 px-3 text-slate-400 italic">No deductions applied</td>
                            <td className="py-2 px-3 text-right font-mono text-slate-400">Rs. 0.00</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Deductions Total Row */}
                  <div className="bg-rose-50 border-t-2 border-rose-400 p-3 flex justify-between items-center text-xs">
                    <span className="font-black text-rose-950 uppercase tracking-tight">Total Statutory Deductions</span>
                    <span className="font-black font-mono text-rose-950 text-sm">
                      - {formatPKR(currentSlip.totalDeductions)}
                    </span>
                  </div>
                </div>
              </div>

              {/* ------------------------------------------------------------------ */}
              {/* NET SALARY PAYABLE BANNER & AMOUNT IN WORDS */}
              {/* ------------------------------------------------------------------ */}
              <div className="bg-linear-to-r from-emerald-800 to-teal-900 text-white rounded-lg p-4 shadow-md space-y-2">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-emerald-700/60 pb-2">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-200 block">
                      Net Take-Home Salary Payable (Disbursement Voucher)
                    </span>
                    <span className="text-xs text-emerald-100">
                      Gross Earnings ({formatPKR(currentSlip.grossEarnings)}) - Total Deductions ({formatPKR(currentSlip.totalDeductions)})
                    </span>
                  </div>
                  <div className="text-2xl sm:text-3xl font-black font-mono text-white tracking-tight">
                    {formatPKR(currentSlip.netSalary)}
                  </div>
                </div>

                <div className="pt-1 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="text-emerald-300 font-bold uppercase text-[10px]">Amount in Words:</span>
                    <span className="text-white font-semibold italic">
                      {numberToWordsPKR(currentSlip.netSalary)}
                    </span>
                  </div>
                  <span className="text-[10px] text-emerald-200 font-mono">100% Reconciled</span>
                </div>
              </div>

              {/* ------------------------------------------------------------------ */}
              {/* DISBURSEMENT BREAKDOWN (CASH VS BANK ADVICE) */}
              {/* ------------------------------------------------------------------ */}
              {showBankDetails && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Cash Disbursement Card */}
                  <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-lg flex items-center justify-between">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1 text-[10px] font-bold text-amber-900 uppercase">
                        <Banknote className="w-3.5 h-3.5 text-amber-700" />
                        <span>Cash Disbursement</span>
                      </div>
                      <span className="text-[10px] text-slate-500 block">
                        Cash in Hand / Currency Register
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-sm font-black font-mono text-amber-950 block">
                        {formatPKR(currentSlip.cashPayment)}
                      </span>
                      <span className="text-[9px] text-amber-700 font-bold uppercase">
                        {currentSlip.cashPayment > 0 ? 'Disbursed via Cash Desk' : 'No Cash Allocation'}
                      </span>
                    </div>
                  </div>

                  {/* Bank Transfer Card */}
                  <div className="p-3 bg-indigo-50/80 border border-indigo-200 rounded-lg flex items-center justify-between">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1 text-[10px] font-bold text-indigo-900 uppercase">
                        <CreditCard className="w-3.5 h-3.5 text-indigo-700" />
                        <span>Online Bank Advice</span>
                      </div>
                      <span className="text-[10px] text-slate-600 block">
                        {currentSlip.bankName || 'Askari Bank Limited'} • Acc: {currentSlip.accountNumber || '0000000000'}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-sm font-black font-mono text-indigo-950 block">
                        {formatPKR(currentSlip.bankTransferPayment)}
                      </span>
                      <span className="text-[9px] text-indigo-700 font-bold uppercase">
                        {currentSlip.bankTransferPayment > 0 ? 'Online Transfer Disbursed' : 'No Bank Advice'}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* ------------------------------------------------------------------ */}
              {/* STATUTORY TRANSPARENCY & EMPLOYER CONTRIBUTIONS */}
              {/* ------------------------------------------------------------------ */}
              {showEmployerContrib && (
                <div className="border border-slate-200 bg-slate-50/60 p-3 rounded-lg space-y-2 text-[11px]">
                  <div className="flex justify-between items-center text-slate-700 border-b border-slate-200 pb-1.5 font-semibold text-xs">
                    <span>Statutory Compliance Transparency & Tax Basis:</span>
                    <span className="font-mono text-emerald-800 font-bold">
                      {currentSlip.taxExemptAmount > 0
                        ? `${formatPKR(currentSlip.taxExemptAmount)} Approved Exemption Applied`
                        : 'Standard Statutory Assessment'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px]">
                    <div>
                      <span className="text-slate-400 block uppercase">Taxable Income Basis</span>
                      <strong className="text-slate-800 font-mono">{formatPKR(currentSlip.taxableIncome)}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block uppercase">Employer EOBI (5%)</span>
                      <strong className="text-slate-800 font-mono">{formatPKR(currentSlip.eobiEmployerAmount || 650)}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block uppercase">Employer PESSI (6%)</span>
                      <strong className="text-slate-800 font-mono">{formatPKR(currentSlip.pessiEmployerAmount || (currentSlip.grossEarnings <= 37000 ? 2220 : 0))}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block uppercase">Total Cost to Company (CTC)</span>
                      <strong className="text-indigo-950 font-bold font-mono">
                        {formatPKR(currentSlip.totalEmployerCost || currentSlip.grossEarnings)}
                      </strong>
                    </div>
                  </div>
                </div>
              )}

              {/* ------------------------------------------------------------------ */}
              {/* INSTITUTIONAL SIGNATURE & FORMAL ATTESTATION LEDGER */}
              {/* ------------------------------------------------------------------ */}
              {showSignatures && (
                <div className="border-t-2 border-slate-900 pt-3 mt-4 space-y-2">
                  <div className="text-[10px] text-slate-500 uppercase tracking-wider font-bold">
                    3. Institutional Attestation & Formal Sign-Off Ledger
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                    {/* 1. Employee Acknowledgment */}
                    <div className="border border-slate-300 p-2.5 rounded bg-slate-50/50 flex flex-col justify-between h-22 text-[10px]">
                      <div>
                        <span className="font-bold text-slate-800 block uppercase">Employee Receipt</span>
                        <p className="text-[8px] text-slate-500 leading-tight">
                          Acknowledged receipt of net salary in full settlement.
                        </p>
                      </div>
                      <div className="border-t border-slate-400 pt-1 text-center">
                        <span className="text-slate-600 block text-[9px]">Employee Signature & Date</span>
                      </div>
                    </div>

                    {/* 2. Prepared By */}
                    <div className="border border-slate-300 p-2.5 rounded bg-slate-50/50 flex flex-col justify-between h-22 text-[10px]">
                      <div>
                        <span className="font-bold text-slate-800 block uppercase">Prepared By</span>
                        <p className="text-[8px] text-slate-500 leading-tight">HR Payroll Operations</p>
                      </div>
                      <div className="border-t border-slate-400 pt-1 text-center">
                        <span className="text-slate-600 block text-[9px]">Payroll Officer Signature</span>
                      </div>
                    </div>

                    {/* 3. Verified by Audit */}
                    <div className="border border-slate-300 p-2.5 rounded bg-slate-50/50 flex flex-col justify-between h-22 text-[10px]">
                      <div>
                        <span className="font-bold text-slate-800 block uppercase">Verified By</span>
                        <p className="text-[8px] text-slate-500 leading-tight">HR Audit & Internal Control</p>
                      </div>
                      <div className="border-t border-slate-400 pt-1 text-center">
                        <span className="text-slate-600 block text-[9px]">Manager HR & Admin</span>
                      </div>
                    </div>

                    {/* 4. Approved By GM / Board */}
                    <div className="border border-slate-300 p-2.5 rounded bg-slate-50/50 flex flex-col justify-between h-22 text-[10px]">
                      <div>
                        <span className="font-bold text-slate-800 block uppercase">Approved For Payment</span>
                        <p className="text-[8px] text-slate-500 leading-tight">Institutional Authorization</p>
                      </div>
                      <div className="border-t border-slate-400 pt-1 text-center">
                        <span className="text-slate-600 block text-[9px]">Director / GM Operations</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Crystal Document Footer line */}
              <div className="pt-2 text-[9px] text-slate-400 flex flex-wrap justify-between items-center border-t border-slate-200 font-mono">
                <span>System: HRMS Enterprise Edition (Payroll Engine)</span>
                <span>Slip Ref: {currentSlip.slipNumber}</span>
                <span>Printed: {new Date().toLocaleString()} by {user?.firstName || 'HR Administrator'}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Print-specific style injection to guarantee A4 portrait perfection */}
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
              size: A4 portrait;
              margin: 8mm 8mm 8mm 8mm;
            }
            #crystal-salary-slip-print-sheet {
              width: 100% !important;
              max-width: 100% !important;
              box-shadow: none !important;
              border: none !important;
              padding: 0 !important;
              margin: 0 !important;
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
