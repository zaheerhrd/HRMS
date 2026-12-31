import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Printer,
  Download,
  ArrowLeft,
  Search,
  Calendar,
  Clock,
  ChevronLeft,
  ChevronRight,
  Filter,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  Building2,
  FileCheck,
  Shield,
  Layers,
  RefreshCw,
  TrendingUp,
  UserCheck,
  UserX,
  AlertTriangle,
  HelpCircle,
} from 'lucide-react';
import * as XLSX from '../../utils/excelAdapter.ts';
import { useAuth } from '../../context/AuthContext';
import { exportElementToPDF } from '../../utils/pdfExport';
import { formatDate } from '../../utils/dateUtils';

interface CrystalMonthlyMusterRollViewProps {
  initialMonth?: string; // YYYY-MM
  initialSearch?: string;
  initialCompany?: string;
  initialDepartment?: string;
  initialShift?: string;
  initialShowSummaryCards?: boolean;
  initialShowLegend?: boolean;
  initialShowSignatures?: boolean;
  onBack?: () => void;
}

interface DayAttendance {
  status: string;
  code: string;
  inTime?: string | null;
  outTime?: string | null;
  workedHours?: string | number;
  lateMinutes?: number;
  otHours?: string | number;
}

interface EmployeeMusterRow {
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  designationName?: string;
  departmentName?: string;
  companyName?: string;
  shiftName?: string;
  days: Record<number, DayAttendance>;
  summary: {
    totalDays: number;
    scheduledWorkingDays: number;
    presentDays: number;
    lateDays: number;
    absentDays: number;
    leaveDays: number;
    halfDays: number;
    weeklyOffDays: number;
    holidayDays: number;
    totalWorkedHours: number;
    totalOvertimeHours: number;
    payableDays: number;
  };
}

interface DayMetadata {
  dayNumber: number;
  dateStr: string;
  dayOfWeek: string;
  isWeekend: boolean;
}

interface MusterRollResponse {
  year: number;
  month: number;
  monthName: string;
  monthString: string;
  totalDays: number;
  daysMetadata: DayMetadata[];
  employees: EmployeeMusterRow[];
  stats: {
    totalHeadcount: number;
    totalScheduledManDays: number;
    totalPresentManDays: number;
    totalAbsentManDays: number;
    totalLeaveManDays: number;
    totalLateOccurrences: number;
    totalOvertimeHours: number;
    averageAttendanceRate: number;
  };
}

export const CrystalMonthlyMusterRollView: React.FC<CrystalMonthlyMusterRollViewProps> = ({
  initialMonth,
  initialSearch,
  initialCompany = 'ALL',
  initialDepartment = 'ALL',
  initialShift = 'ALL',
  initialShowSummaryCards = true,
  initialShowLegend = true,
  initialShowSignatures = true,
  onBack,
}) => {
  const { authFetch } = useAuth();
  const printSheetRef = useRef<HTMLDivElement>(null);

  // Month state (default to current month or specified initialMonth)
  const currentMonthStr = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }, []);

  const [selectedMonth, setSelectedMonth] = useState<string>(initialMonth || currentMonthStr);

  // Filter States
  const [companyFilter, setCompanyFilter] = useState<string>(initialCompany || 'ALL');
  const [departmentFilter, setDepartmentFilter] = useState<string>(initialDepartment || 'ALL');
  const [shiftFilter, setShiftFilter] = useState<string>(initialShift || 'ALL');
  const [searchQuery, setSearchQuery] = useState<string>(initialSearch || '');

  // Toggles
  const [showSignatures, setShowSignatures] = useState<boolean>(initialShowSignatures);
  const [showSummaryCards, setShowSummaryCards] = useState<boolean>(initialShowSummaryCards);
  const [showLegend, setShowLegend] = useState<boolean>(initialShowLegend);

  // Data & Loading
  const [musterData, setMusterData] = useState<MusterRollResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [exportingPDF, setExportingPDF] = useState<boolean>(false);

  // Derived filter options
  const [companiesList, setCompaniesList] = useState<string[]>([]);
  const [departmentsList, setDepartmentsList] = useState<string[]>([]);
  const [shiftsList, setShiftsList] = useState<string[]>([]);

  // Fetch monthly muster roll
  const fetchMusterRoll = async (monthStr: string) => {
    setLoading(true);
    setError(null);
    try {
      const url = `/api/attendance/monthly-muster?month=${encodeURIComponent(monthStr)}`;
      const res = await (authFetch ? authFetch(url) : fetch(url));
      if (res.ok) {
        const data: MusterRollResponse = await res.json();
        setMusterData(data);

        // Derive distinct filter dropdown items
        const comps = new Set(data.employees.map((e) => e.companyName).filter(Boolean) as string[]);
        if (initialCompany && initialCompany !== 'ALL') comps.add(initialCompany);
        const depts = new Set(data.employees.map((e) => e.departmentName).filter(Boolean) as string[]);
        if (initialDepartment && initialDepartment !== 'ALL') depts.add(initialDepartment);
        const shfts = new Set(data.employees.map((e) => e.shiftName).filter(Boolean) as string[]);
        if (initialShift && initialShift !== 'ALL') shfts.add(initialShift);

        setCompaniesList(Array.from(comps).sort());
        setDepartmentsList(Array.from(depts).sort());
        setShiftsList(Array.from(shfts).sort());
      } else {
        const errJson = await res.json().catch(() => ({}));
        setError(errJson.error || 'Failed to generate monthly muster roll.');
      }
    } catch (err: any) {
      console.error('Muster roll fetch error:', err);
      setError('Network communication error loading muster roll.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMusterRoll(selectedMonth);
  }, [selectedMonth]);

  // Month navigation helpers
  const handlePrevMonth = () => {
    const [y, m] = selectedMonth.split('-').map(Number);
    const prev = new Date(y, m - 2, 1);
    setSelectedMonth(`${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`);
  };

  const handleNextMonth = () => {
    const [y, m] = selectedMonth.split('-').map(Number);
    const next = new Date(y, m, 1);
    setSelectedMonth(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`);
  };

  const handleCurrentMonth = () => {
    setSelectedMonth(currentMonthStr);
  };

  // Filtered employee rows
  const filteredEmployees = useMemo(() => {
    if (!musterData) return [];
    return musterData.employees.filter((emp) => {
      if (companyFilter !== 'ALL' && (emp.companyName || '').trim().toLowerCase() !== companyFilter.trim().toLowerCase()) return false;
      if (departmentFilter !== 'ALL' && (emp.departmentName || '').trim().toLowerCase() !== departmentFilter.trim().toLowerCase()) return false;
      if (shiftFilter !== 'ALL' && (emp.shiftName || '').trim().toLowerCase() !== shiftFilter.trim().toLowerCase()) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const codeMatch = (emp.employeeCode || '').toLowerCase().includes(q);
        const nameMatch = (emp.employeeName || '').toLowerCase().includes(q);
        const desigMatch = (emp.designationName || '').toLowerCase().includes(q);
        const deptMatch = (emp.departmentName || '').toLowerCase().includes(q);
        if (!codeMatch && !nameMatch && !desigMatch && !deptMatch) return false;
      }
      return true;
    });
  }, [musterData, companyFilter, departmentFilter, shiftFilter, searchQuery]);

  // Aggregate stats on filtered rows
  const filteredStats = useMemo(() => {
    const totalHeadcount = filteredEmployees.length;
    const totalScheduledManDays = filteredEmployees.reduce((acc, r) => acc + r.summary.scheduledWorkingDays, 0);
    const totalPresentManDays = filteredEmployees.reduce((acc, r) => acc + r.summary.presentDays, 0);
    const totalAbsentManDays = filteredEmployees.reduce((acc, r) => acc + r.summary.absentDays, 0);
    const totalLeaveManDays = filteredEmployees.reduce((acc, r) => acc + r.summary.leaveDays, 0);
    const totalLateOccurrences = filteredEmployees.reduce((acc, r) => acc + r.summary.lateDays, 0);
    const totalOvertimeHours = Number(filteredEmployees.reduce((acc, r) => acc + r.summary.totalOvertimeHours, 0).toFixed(1));
    const averageAttendanceRate = totalScheduledManDays > 0
      ? Number(((totalPresentManDays / totalScheduledManDays) * 100).toFixed(1))
      : 0;

    return {
      totalHeadcount,
      totalScheduledManDays,
      totalPresentManDays,
      totalAbsentManDays,
      totalLeaveManDays,
      totalLateOccurrences,
      totalOvertimeHours,
      averageAttendanceRate,
    };
  }, [filteredEmployees]);

  // Cell color helper for Day columns
  const getCellStyles = (code: string, isWeekend?: boolean) => {
    switch (code) {
      case 'P':
        return 'bg-emerald-50 text-emerald-800 font-bold';
      case 'L':
        return 'bg-amber-100 text-amber-900 font-bold';
      case 'A':
        return 'bg-rose-100 text-rose-900 font-black';
      case 'LV':
        return 'bg-blue-100 text-blue-800 font-bold';
      case 'HD':
        return 'bg-purple-100 text-purple-800 font-bold';
      case 'HD-L':
        return 'bg-indigo-100 text-blue-800 font-bold';
      case 'WO':
        return 'bg-slate-100 text-slate-500 font-medium';
      case 'H':
        return 'bg-sky-100 text-sky-800 font-bold';
      case 'WOP':
        return 'bg-teal-100 text-teal-800 font-black';
      case 'M':
        return 'bg-orange-100 text-orange-800 font-bold';
      default:
        return isWeekend ? 'bg-slate-100/70 text-slate-400' : 'bg-white text-slate-600';
    }
  };

  // Excel Export Handler
  const handleExportExcel = () => {
    if (!musterData || filteredEmployees.length === 0) return;

    const daysCount = musterData.totalDays;

    const excelRows = filteredEmployees.map((emp, idx) => {
      const row: Record<string, any> = {
        'Sr. No': idx + 1,
        'Employee Code': emp.employeeCode,
        'Employee Name': emp.employeeName,
        'Designation': emp.designationName || 'Staff',
        'Department': emp.departmentName || 'General',
        'Company': emp.companyName || 'CPI',
        'Shift': emp.shiftName || 'General Shift',
      };

      // Day 1 to daysCount
      for (let d = 1; d <= daysCount; d++) {
        row[`Day ${d}`] = emp.days[d]?.code || '—';
      }

      // Summaries
      row['Present Days'] = emp.summary.presentDays;
      row['Late Days'] = emp.summary.lateDays;
      row['Absent (LOP)'] = emp.summary.absentDays;
      row['Approved Leaves'] = emp.summary.leaveDays;
      row['Weekly Offs'] = emp.summary.weeklyOffDays;
      row['Holidays'] = emp.summary.holidayDays;
      row['Worked Hours'] = emp.summary.totalWorkedHours;
      row['Overtime (Hrs)'] = emp.summary.totalOvertimeHours;
      row['Payable Days (Salary)'] = emp.summary.payableDays;

      return row;
    });

    const ws = XLSX.utils.json_to_sheet(excelRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'MonthlyMusterRoll');
    XLSX.writeFile(wb, `Monthly_Muster_Roll_${musterData.monthString}.xlsx`);
  };

  // Print Handler
  const handlePrint = () => {
    window.print();
  };

  // PDF Download Handler (Powered by html2canvas-pro)
  const handleDownloadPDF = async () => {
    if (!printSheetRef.current || !musterData) return;
    try {
      setExportingPDF(true);
      await exportElementToPDF({
        element: printSheetRef.current,
        title: `Monthly_Muster_Roll_${musterData.monthString}`,
        filename: `Monthly_Muster_Roll_${musterData.monthString}.pdf`,
        orientation: 'landscape',
        companyName: 'Continental Plastic Industries (Pvt) Ltd.',
        scale: 1.75,
        fitToPage: false,
      });
    } catch (err: any) {
      console.error('PDF generation error, opening print dialog:', err);
      window.print();
    } finally {
      setExportingPDF(false);
    }
  };

  const daysCount = musterData?.totalDays || 30;

  return (
    <div className="min-h-screen bg-slate-100/90 text-slate-800 pb-16 font-sans">
      {/* ------------------------------------------------------------- */}
      {/* 1. CRYSTAL REPORTS TOOLBAR (Sticky Top, Hidden in Print)      */}
      {/* ------------------------------------------------------------- */}
      <div className="sticky top-0 z-30 bg-slate-900 text-white shadow-md border-b border-slate-800 print:hidden">
        <div className="max-w-[1440px] mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          {/* Left: Navigation & Branding */}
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
                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-800 text-indigo-300 border border-slate-700">
                  FORM: HR-ATT-02
                </span>
                <h1 className="text-sm font-bold tracking-tight text-white hidden sm:inline">
                  Monthly Attendance Register & Muster Roll (A4 Landscape Edition)
                </h1>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Statutory Form B Labor Audit & Payroll Calculation Time-Office Ledger.
              </p>
            </div>
          </div>

          {/* Center: Month Selector & Quick Navigation */}
          <div className="flex items-center gap-1.5 bg-slate-800 p-1 rounded-lg border border-slate-700">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-1.5 hover:bg-slate-700 text-slate-300 rounded cursor-pointer transition-colors"
              title="Previous Month"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <div className="flex items-center gap-1 px-2">
              <Calendar className="w-3.5 h-3.5 text-indigo-400" />
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="bg-transparent text-xs text-white font-mono focus:outline-none cursor-pointer"
              />
            </div>
            <button
              type="button"
              onClick={handleNextMonth}
              className="p-1.5 hover:bg-slate-700 text-slate-300 rounded cursor-pointer transition-colors"
              title="Next Month"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleCurrentMonth}
              className={`px-2 py-1 text-[11px] font-bold rounded cursor-pointer transition-colors ${
                selectedMonth === currentMonthStr ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              This Month
            </button>
          </div>

          {/* Right: Customization Toggles & Output Actions */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1 bg-slate-800 p-1 rounded-lg border border-slate-700 text-[11px]">
              <button
                type="button"
                onClick={() => setShowSummaryCards(!showSummaryCards)}
                className={`px-2 py-1 rounded cursor-pointer transition-colors flex items-center gap-1 ${
                  showSummaryCards ? 'bg-indigo-600 text-white font-medium' : 'text-slate-400 hover:text-white'
                }`}
                title="Toggle top KPI summary band"
              >
                <Layers className="w-3 h-3" />
                <span>KPIs</span>
              </button>
              <button
                type="button"
                onClick={() => setShowLegend(!showLegend)}
                className={`px-2 py-1 rounded cursor-pointer transition-colors flex items-center gap-1 ${
                  showLegend ? 'bg-indigo-600 text-white font-medium' : 'text-slate-400 hover:text-white'
                }`}
                title="Toggle attendance codes legend"
              >
                <HelpCircle className="w-3 h-3" />
                <span>Legend</span>
              </button>
              <button
                type="button"
                onClick={() => setShowSignatures(!showSignatures)}
                className={`px-2 py-1 rounded cursor-pointer transition-colors flex items-center gap-1 ${
                  showSignatures ? 'bg-indigo-600 text-white font-medium' : 'text-slate-400 hover:text-white'
                }`}
                title="Toggle signature blocks band"
              >
                <FileCheck className="w-3 h-3" />
                <span>Signatures</span>
              </button>
            </div>

            {/* Export Buttons */}
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={loading || filteredEmployees.length === 0}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel (.xlsx)</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              disabled={loading || filteredEmployees.length === 0}
              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print A4 Muster</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPDF}
              disabled={loading || filteredEmployees.length === 0 || exportingPDF}
              className="px-3 py-1.5 bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-900 text-xs font-semibold rounded-lg flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-indigo-600" />
              <span>{exportingPDF ? 'Rendering PDF...' : 'Download PDF'}</span>
            </button>
          </div>
        </div>

        {/* 1.1 Secondary Parameter Filtering Strip */}
        <div className="bg-slate-950 border-t border-slate-800 px-4 py-2">
          <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-slate-400 font-bold uppercase text-[10px] tracking-wider flex items-center gap-1">
                <Filter className="w-3 h-3 text-indigo-400" />
                <span>Filter Muster Roll:</span>
              </span>

              {/* Company Scope */}
              <select
                value={companyFilter}
                onChange={(e) => setCompanyFilter(e.target.value)}
                className="bg-slate-900 text-slate-200 border border-slate-700 rounded px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-400"
              >
                <option value="ALL">All Companies</option>
                {companiesList.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              {/* Department */}
              <select
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="bg-slate-900 text-slate-200 border border-slate-700 rounded px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-400"
              >
                <option value="ALL">All Departments</option>
                {departmentsList.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>

              {/* Shift */}
              <select
                value={shiftFilter}
                onChange={(e) => setShiftFilter(e.target.value)}
                className="bg-slate-900 text-slate-200 border border-slate-700 rounded px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-400"
              >
                <option value="ALL">All Shifts</option>
                {shiftsList.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            {/* Quick Text Search */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search employee code, name, designation..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 pr-3 py-1 bg-slate-900 border border-slate-700 rounded text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-400 w-56 sm:w-64"
              />
            </div>
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* 2. MAIN MUSTER ROLL CANVAS AREA                               */}
      {/* ------------------------------------------------------------- */}
      <div className="max-w-[1440px] mx-auto px-4 pt-6 pb-12 flex justify-center print:p-0 print:m-0 print:max-w-none">
        {loading ? (
          <div className="w-full bg-white p-16 rounded-xl border border-slate-200 shadow-sm text-center space-y-3 my-8">
            <RefreshCw className="w-8 h-8 text-indigo-600 animate-spin mx-auto" />
            <h3 className="text-sm font-bold text-slate-800">Compiling Monthly Muster Roll...</h3>
            <p className="text-xs text-slate-500">Cross-referencing 30-day biometric logs, shift rosters, and payable days.</p>
          </div>
        ) : error || !musterData ? (
          <div className="w-full bg-white p-12 rounded-xl border border-rose-200 shadow-sm text-center space-y-3 my-8">
            <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" />
            <h3 className="text-sm font-bold text-slate-800">Muster Roll Unavailable</h3>
            <p className="text-xs text-slate-500">{error || 'Please select a valid month period.'}</p>
          </div>
        ) : (
          /* A4 LANDSCAPE CRYSTAL FORM SHEET (PRINT TARGET) */
          <div
            ref={printSheetRef}
            id="crystal-monthly-muster-sheet"
            className="w-full max-w-[297mm] bg-white shadow-2xl rounded-sm p-5 sm:p-7 border border-slate-300 relative print:shadow-none print:border-none print:p-0 print:m-0 print:w-full print:max-w-none"
            style={{
              fontFamily: '"Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, "Helvetica Neue", Arial, sans-serif',
            }}
          >
            {/* Watermark */}
            <div
              className="absolute inset-0 pointer-events-none flex items-center justify-center opacity-[0.015] select-none overflow-hidden print:opacity-[0.01]"
              style={{ zIndex: 0 }}
            >
              <div className="transform -rotate-25 text-slate-900 font-black text-8xl uppercase tracking-widest text-center">
                STATUTORY MUSTER ROLL
              </div>
            </div>

            <div className="relative z-10 space-y-3">
              {/* ========================================================= */}
              {/* REPORT HEADER BAND (CRYSTAL REPORT HEADER)                */}
              {/* ========================================================= */}
              <div className="border-b-2 border-slate-900 pb-2.5">
                <div className="flex items-start justify-between gap-4">
                  {/* Left: Corporate Title & Branding */}
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <div className="w-9 h-9 rounded-lg bg-indigo-950 text-white flex items-center justify-center font-bold text-sm tracking-wider shadow-xs">
                        CPI
                      </div>
                      <div>
                        <h1 className="text-base font-black tracking-tight text-slate-950 uppercase leading-none">
                          CONTINENTAL PLASTIC INDUSTRIES (PVT) LTD.
                        </h1>
                        <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block mt-0.5">
                          Enterprise Human Resource Directorate • Time Office & Statutory Labor Foundation
                        </span>
                      </div>
                    </div>
                    <div className="pt-2 flex items-center gap-2 flex-wrap">
                      <h2 className="text-sm font-extrabold uppercase tracking-wide text-indigo-950">
                        MONTHLY ATTENDANCE REGISTER & MUSTER ROLL (FORM HR-ATT-02)
                      </h2>
                      <span className="text-slate-400">•</span>
                      <span className="text-xs font-bold text-slate-800 font-mono bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                        Period: {musterData.monthName} {musterData.year} ({musterData.totalDays} Calendar Days)
                      </span>
                    </div>
                  </div>

                  {/* Right: Document Control Box (Crystal Style) */}
                  <div className="border border-slate-300 bg-slate-50/80 p-2 rounded text-[10px] text-right shrink-0 space-y-0.5 font-mono">
                    <div>
                      <span className="text-slate-500 uppercase mr-1">Doc Form:</span>
                      <strong className="text-slate-900 font-bold">HR-ATT-02 (v2.0)</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 uppercase mr-1">Classification:</span>
                      <strong className="text-rose-700 font-bold">STATUTORY LABOR AUDIT</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 uppercase mr-1">Generated:</span>
                      <span className="text-slate-700">
                        {formatDate(new Date())}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 uppercase mr-1">Payroll Status:</span>
                      <strong className="text-emerald-700 font-bold">AUDITED & CERTIFIED</strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* ========================================================= */}
              {/* SUMMARY METRIC KPI BAND (OPTIONAL TOGGLE)                 */}
              {/* ========================================================= */}
              {showSummaryCards && (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 bg-slate-50 p-2 rounded border border-slate-300 text-xs">
                  <div className="bg-white p-2 rounded border border-slate-200 text-center">
                    <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wider block">
                      Enrolled Workforce
                    </span>
                    <strong className="text-sm font-black text-slate-900">{filteredStats.totalHeadcount}</strong>
                    <span className="text-[9px] text-slate-400 block">Total Active Staff</span>
                  </div>

                  <div className="bg-emerald-50/80 p-2 rounded border border-emerald-200 text-center">
                    <span className="text-[9px] font-bold text-emerald-800 uppercase tracking-wider block">
                      Present Man-Days
                    </span>
                    <strong className="text-sm font-black text-emerald-700">{filteredStats.totalPresentManDays}</strong>
                    <span className="text-[9px] font-bold text-emerald-600 block">
                      {filteredStats.averageAttendanceRate}% Monthly Avg
                    </span>
                  </div>

                  <div className="bg-rose-50/80 p-2 rounded border border-rose-200 text-center">
                    <span className="text-[9px] font-bold text-rose-800 uppercase tracking-wider block">
                      Absences (LOP)
                    </span>
                    <strong className="text-sm font-black text-rose-700">{filteredStats.totalAbsentManDays}</strong>
                    <span className="text-[9px] text-rose-600 block">Deduction Days</span>
                  </div>

                  <div className="bg-blue-50/80 p-2 rounded border border-blue-200 text-center">
                    <span className="text-[9px] font-bold text-blue-800 uppercase tracking-wider block">
                      Approved Leaves
                    </span>
                    <strong className="text-sm font-black text-blue-700">{filteredStats.totalLeaveManDays}</strong>
                    <span className="text-[9px] text-blue-600 block">Authorized Quota</span>
                  </div>

                  <div className="bg-amber-50/80 p-2 rounded border border-amber-200 text-center">
                    <span className="text-[9px] font-bold text-amber-800 uppercase tracking-wider block">
                      Late Occurrences
                    </span>
                    <strong className="text-sm font-black text-amber-700">{filteredStats.totalLateOccurrences}</strong>
                    <span className="text-[9px] text-amber-600 block">Grace Exceeded</span>
                  </div>

                  <div className="bg-indigo-50/80 p-2 rounded border border-indigo-200 text-center">
                    <span className="text-[9px] font-bold text-indigo-800 uppercase tracking-wider block">
                      Overtime (Payroll)
                    </span>
                    <strong className="text-sm font-black text-indigo-700">{filteredStats.totalOvertimeHours}h</strong>
                    <span className="text-[9px] text-indigo-600 block">Certified OT Hours</span>
                  </div>
                </div>
              )}

              {/* ========================================================= */}
              {/* MUSTER ROLL LEGEND STRIP                                  */}
              {/* ========================================================= */}
              {showLegend && (
                <div className="flex flex-wrap items-center gap-2 p-1.5 bg-slate-50 border border-slate-200 rounded text-[10px] text-slate-700">
                  <span className="font-bold text-slate-500 uppercase text-[9px] mr-1">Code Legend:</span>
                  <span className="inline-flex items-center gap-1">
                    <strong className="w-4 h-4 rounded bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center justify-center font-bold">P</strong>
                    <span>Present</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <strong className="w-4 h-4 rounded bg-amber-100 text-amber-800 border border-amber-300 flex items-center justify-center font-bold">L</strong>
                    <span>Late</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <strong className="w-4 h-4 rounded bg-rose-100 text-rose-800 border border-rose-300 flex items-center justify-center font-bold">A</strong>
                    <span>Absent (LOP)</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <strong className="w-4 h-4 rounded bg-blue-100 text-blue-800 border border-blue-300 flex items-center justify-center font-bold">LV</strong>
                    <span>Leave</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <strong className="w-4 h-4 rounded bg-purple-100 text-purple-800 border border-purple-300 flex items-center justify-center font-bold">HD</strong>
                    <span>Half Day (0.5 Abs)</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <strong className="px-1 h-4 rounded bg-indigo-100 text-blue-800 border border-blue-300 flex items-center justify-center font-bold text-[9px]">HD-L</strong>
                    <span>Half Day Leave</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <strong className="w-4 h-4 rounded bg-slate-200 text-slate-700 border border-slate-300 flex items-center justify-center font-bold">WO</strong>
                    <span>Weekly Off</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <strong className="w-4 h-4 rounded bg-sky-100 text-sky-800 border border-sky-300 flex items-center justify-center font-bold">H</strong>
                    <span>Holiday</span>
                  </span>
                </div>
              )}

              {/* ========================================================= */}
              {/* MUSTER ROLL 1-31 DAY MATRIX GRID                          */}
              {/* ========================================================= */}
              <div className="border border-slate-300 rounded overflow-x-auto">
                <table className="w-full text-left text-[10px] border-collapse min-w-[1100px]">
                  <thead>
                    {/* Primary Header Row */}
                    <tr className="bg-slate-900 text-white font-bold text-[9px] uppercase tracking-wider">
                      <th className="py-1 px-1.5 text-center w-7 border-r border-slate-700 shrink-0">Sr.</th>
                      <th className="py-1 px-1.5 text-center w-14 border-r border-slate-700 shrink-0">Emp Code</th>
                      <th className="py-1 px-2 border-r border-slate-700 min-w-[130px]">Employee Name & Designation</th>
                      <th className="py-1 px-1.5 border-r border-slate-700 min-w-[70px]">Dept</th>

                      {/* Day 1 to daysCount headers */}
                      {musterData.daysMetadata.map((d) => (
                        <th
                          key={d.dayNumber}
                          className={`py-1 px-0.5 text-center w-5 border-r border-slate-700 font-mono ${
                            d.isWeekend ? 'bg-indigo-950 text-indigo-200' : ''
                          }`}
                          title={`${d.dateStr} (${d.dayOfWeek})`}
                        >
                          <div>{d.dayNumber}</div>
                          <div className="text-[7.5px] opacity-75">{d.dayOfWeek[0]}</div>
                        </th>
                      ))}

                      {/* Summary Columns */}
                      <th className="py-1 px-1 text-center w-7 border-r border-slate-700 bg-emerald-950 text-emerald-200">P</th>
                      <th className="py-1 px-1 text-center w-7 border-r border-slate-700 bg-amber-950 text-amber-200">L</th>
                      <th className="py-1 px-1 text-center w-7 border-r border-slate-700 bg-rose-950 text-rose-200">A</th>
                      <th className="py-1 px-1 text-center w-7 border-r border-slate-700 bg-blue-950 text-blue-200">LV</th>
                      <th className="py-1 px-1 text-center w-7 border-r border-slate-700 bg-slate-800 text-slate-300">WO</th>
                      <th className="py-1 px-1 text-center w-9 border-r border-slate-700 bg-indigo-900 text-white">OT(h)</th>
                      <th className="py-1 px-1.5 text-center w-12 bg-emerald-700 text-white font-bold">
                        Payable
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {filteredEmployees.length === 0 ? (
                      <tr>
                        <td colSpan={daysCount + 11} className="py-8 text-center text-slate-400">
                          No employees found matching selected muster roll criteria.
                        </td>
                      </tr>
                    ) : (
                      filteredEmployees.map((emp, idx) => {
                        const isEven = idx % 2 === 0;

                        return (
                          <tr
                            key={emp.employeeId || idx}
                            className={`${isEven ? 'bg-white' : 'bg-slate-50/50'} hover:bg-slate-100/70 transition-colors`}
                          >
                            <td className="py-1 px-1 text-center font-mono text-slate-500 text-[9px] border-r border-slate-200">
                              {idx + 1}
                            </td>
                            <td className="py-1 px-1 text-center font-mono font-bold text-indigo-900 text-[10px] border-r border-slate-200">
                              {emp.employeeCode}
                            </td>
                            <td className="py-1 px-2 border-r border-slate-200 leading-tight min-w-[140px]">
                              <span className="font-bold text-slate-900 block leading-tight break-words">
                                {emp.employeeName}
                              </span>
                              <span className="text-[8.5px] text-slate-500 block leading-tight mt-0.5 break-words">
                                {emp.designationName || 'Staff'}
                              </span>
                            </td>
                            <td className="py-1 px-1.5 text-slate-700 border-r border-slate-200 text-[9px] leading-tight min-w-[75px]">
                              <span className="block break-words">{emp.departmentName || 'General'}</span>
                            </td>

                            {/* 1 to daysCount Day Cells */}
                            {musterData.daysMetadata.map((d) => {
                              const dayData = emp.days[d.dayNumber];
                              const code = dayData?.code || (d.isWeekend ? 'WO' : 'A');
                              const cellStyle = getCellStyles(code, d.isWeekend);

                              return (
                                <td
                                  key={d.dayNumber}
                                  className={`py-0.5 px-0.5 text-center text-[8.5px] border-r border-slate-200 font-mono ${cellStyle}`}
                                  title={`Day ${d.dayNumber} (${d.dayOfWeek}): ${code} - ${dayData?.status || 'No Record'}`}
                                >
                                  {code}
                                </td>
                              );
                            })}

                            {/* Row Summary Values */}
                            <td className="py-1 px-1 text-center font-mono font-bold text-emerald-800 bg-emerald-50/40 border-r border-slate-200">
                              {emp.summary.presentDays}
                            </td>
                            <td className="py-1 px-1 text-center font-mono font-bold text-amber-800 bg-amber-50/40 border-r border-slate-200">
                              {emp.summary.lateDays}
                            </td>
                            <td className="py-1 px-1 text-center font-mono font-bold text-rose-800 bg-rose-50/40 border-r border-slate-200">
                              {emp.summary.absentDays}
                            </td>
                            <td className="py-1 px-1 text-center font-mono text-blue-800 bg-blue-50/40 border-r border-slate-200">
                              {emp.summary.leaveDays}
                            </td>
                            <td className="py-1 px-1 text-center font-mono text-slate-600 bg-slate-100/50 border-r border-slate-200">
                              {emp.summary.weeklyOffDays}
                            </td>
                            <td className="py-1 px-1 text-center font-mono text-indigo-900 border-r border-slate-200">
                              {emp.summary.totalOvertimeHours > 0 ? `${emp.summary.totalOvertimeHours}h` : '—'}
                            </td>
                            <td className="py-1 px-1 text-center font-mono font-black text-emerald-900 bg-emerald-100/70">
                              {emp.summary.payableDays}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                  {/* Totals Summary Footer */}
                  {filteredEmployees.length > 0 && (
                    <tfoot>
                      <tr className="bg-slate-100 font-bold text-[9px] text-slate-900 border-t-2 border-slate-400">
                        <td colSpan={4} className="py-1.5 px-2 uppercase text-right border-r border-slate-300">
                          Muster Roll Monthly Totals:
                        </td>

                        {/* Per-day present counts */}
                        {musterData.daysMetadata.map((d) => {
                          const dayPresentCount = filteredEmployees.filter(
                            (e) => e.days[d.dayNumber]?.code === 'P' || e.days[d.dayNumber]?.code === 'L' || e.days[d.dayNumber]?.code === 'WOP'
                          ).length;

                          return (
                            <td
                              key={d.dayNumber}
                              className={`py-1 px-0.5 text-center font-mono text-[8px] border-r border-slate-300 ${
                                d.isWeekend ? 'bg-slate-200/80 text-slate-600' : 'text-slate-800'
                              }`}
                              title={`Total Present on Day ${d.dayNumber}: ${dayPresentCount}`}
                            >
                              {dayPresentCount}
                            </td>
                          );
                        })}

                        {/* Summary totals */}
                        <td className="py-1.5 px-1 text-center font-mono text-emerald-900 border-r border-slate-300">
                          {filteredStats.totalPresentManDays}
                        </td>
                        <td className="py-1.5 px-1 text-center font-mono text-amber-900 border-r border-slate-300">
                          {filteredStats.totalLateOccurrences}
                        </td>
                        <td className="py-1.5 px-1 text-center font-mono text-rose-900 border-r border-slate-300">
                          {filteredStats.totalAbsentManDays}
                        </td>
                        <td className="py-1.5 px-1 text-center font-mono text-blue-900 border-r border-slate-300">
                          {filteredStats.totalLeaveManDays}
                        </td>
                        <td className="py-1.5 px-1 text-center font-mono text-slate-700 border-r border-slate-300">
                          {filteredEmployees.reduce((acc, r) => acc + r.summary.weeklyOffDays, 0)}
                        </td>
                        <td className="py-1.5 px-1 text-center font-mono text-indigo-900 border-r border-slate-300">
                          {filteredStats.totalOvertimeHours}h
                        </td>
                        <td className="py-1.5 px-1 text-center font-mono text-emerald-950 bg-emerald-200/80">
                          {filteredEmployees
                            .reduce((acc, r) => acc + r.summary.payableDays, 0)
                            .toFixed(1)}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>

              {/* ========================================================= */}
              {/* INSTITUTIONAL SIGN-OFF & ATTESTATION BAND (CRYSTAL FOOTER)*/}
              {/* ========================================================= */}
              {showSignatures && (
                <div className="border-t-2 border-slate-900 pt-3 mt-4 space-y-2">
                  <div className="text-[10px] text-slate-500 uppercase tracking-wider font-bold">
                    Statutory Attestation & Monthly Payroll Certification Ledger
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                    {/* 1. Time Office Incharge */}
                    <div className="border border-slate-300 p-2.5 rounded bg-slate-50/50 flex flex-col justify-between h-22 text-[10px]">
                      <div>
                        <span className="font-bold text-slate-800 block uppercase">1. Time Office Incharge</span>
                        <p className="text-[8px] text-slate-500 leading-tight">
                          Biometric timestamps & monthly punch reconciliation audited.
                        </p>
                      </div>
                      <div className="border-t border-slate-400 pt-1 text-center">
                        <span className="text-slate-600 block text-[9px]">Time Office Signature</span>
                      </div>
                    </div>

                    {/* 2. Department Head / Shift Manager */}
                    <div className="border border-slate-300 p-2.5 rounded bg-slate-50/50 flex flex-col justify-between h-22 text-[10px]">
                      <div>
                        <span className="font-bold text-slate-800 block uppercase">2. Plant / Shift Manager</span>
                        <p className="text-[8px] text-slate-500 leading-tight">
                          Shift rotations, OT hours & departmental presence attested.
                        </p>
                      </div>
                      <div className="border-t border-slate-400 pt-1 text-center">
                        <span className="text-slate-600 block text-[9px]">HOD Signature</span>
                      </div>
                    </div>

                    {/* 3. Manager HR & Admin */}
                    <div className="border border-slate-300 p-2.5 rounded bg-slate-50/50 flex flex-col justify-between h-22 text-[10px]">
                      <div>
                        <span className="font-bold text-slate-800 block uppercase">3. Manager HR & Admin</span>
                        <p className="text-[8px] text-slate-500 leading-tight">
                          Labor compliance, leave quota deductions & audit clearance.
                        </p>
                      </div>
                      <div className="border-t border-slate-400 pt-1 text-center">
                        <span className="text-slate-600 block text-[9px]">Manager HR Signature</span>
                      </div>
                    </div>

                    {/* 4. Head of Internal Audit / Finance */}
                    <div className="border border-slate-300 p-2.5 rounded bg-slate-50/50 flex flex-col justify-between h-22 text-[10px]">
                      <div>
                        <span className="font-bold text-slate-800 block uppercase">4. Internal Audit & Finance</span>
                        <p className="text-[8px] text-slate-500 leading-tight">
                          Certified payable days approved for monthly salary advice.
                        </p>
                      </div>
                      <div className="border-t border-slate-400 pt-1 text-center">
                        <span className="text-slate-600 block text-[9px]">Finance Controller Signature</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Crystal Document Footer line */}
              <div className="pt-2 text-[9px] text-slate-400 flex flex-wrap justify-between items-center border-t border-slate-200 font-mono">
                <div>
                  Ref: CPI-HR-ATT-02-{musterData.monthString} • Classification: STATUTORY LABOR MUSTER ROLL
                </div>
                <div>
                  System: HRMS Enterprise Edition • Form HR-ATT-02 (v2.0)
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Print-specific style injection to guarantee A4 landscape perfection */}
      <style
        dangerouslySetInnerHTML={{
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
                margin: 4mm 4mm 4mm 4mm;
              }
              #crystal-monthly-muster-sheet {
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
              .overflow-x-auto {
                overflow: visible !important;
              }
              table {
                width: 100% !important;
              }
              * {
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }
            }
          `,
        }}
      />
    </div>
  );
};
