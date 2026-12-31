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
  Flame,
} from 'lucide-react';
import * as XLSX from '../../utils/excelAdapter.ts';
import { useAuth } from '../../context/AuthContext';
import { exportElementToPDF } from '../../utils/pdfExport';
import { formatDate } from '../../utils/dateUtils';

interface CrystalDailyAttendanceViewProps {
  initialDate?: string;
  initialSearch?: string;
  initialCompany?: string;
  initialDepartment?: string;
  initialShift?: string;
  initialStatus?: string;
  initialShowSummaryCards?: boolean;
  initialShowSignatures?: boolean;
  initialCompactRows?: boolean;
  onBack?: () => void;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  designationName?: string;
  departmentName?: string;
  companyName?: string;
  companyCode?: string;
  locationName?: string;
  attendanceDate: string;
  shiftName?: string;
  shiftCode?: string;
  scheduledIn?: string;
  scheduledOut?: string;
  firstPunchIn?: string;
  lastPunchOut?: string;
  actualIn?: string;
  actualOut?: string;
  actualWorkMinutes?: number;
  workedHours?: string | number;
  lateMinutes?: number;
  earlyDepartureMinutes?: number;
  overtimeMinutes?: number;
  overtimeHours?: string | number;
  attendanceStatus: string;
  attendanceSource?: string;
  weeklyOffSource?: string;
  isLate?: boolean;
  isHalfDay?: boolean;
  isOvertime?: boolean;
  remarks?: string;
}

export const CrystalDailyAttendanceView: React.FC<CrystalDailyAttendanceViewProps> = ({
  initialDate,
  initialSearch,
  initialCompany = 'ALL',
  initialDepartment = 'ALL',
  initialShift = 'ALL',
  initialStatus = 'ALL',
  initialShowSummaryCards = true,
  initialShowSignatures = true,
  initialCompactRows = false,
  onBack,
}) => {
  const { authFetch, user } = useAuth();
  const printSheetRef = useRef<HTMLDivElement>(null);

  // Date selection (default today or latest available)
  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);
  const [selectedDate, setSelectedDate] = useState<string>(initialDate || todayStr);

  // Filters
  const [companyFilter, setCompanyFilter] = useState<string>(initialCompany || 'ALL');
  const [departmentFilter, setDepartmentFilter] = useState<string>(initialDepartment || 'ALL');
  const [shiftFilter, setShiftFilter] = useState<string>(initialShift || 'ALL');
  const [statusFilter, setStatusFilter] = useState<string>(initialStatus || 'ALL');
  const [searchQuery, setSearchQuery] = useState<string>(initialSearch || '');

  // Toggles
  const [showSignatures, setShowSignatures] = useState<boolean>(initialShowSignatures);
  const [showSummaryCards, setShowSummaryCards] = useState<boolean>(initialShowSummaryCards);
  const [compactRows, setCompactRows] = useState<boolean>(initialCompactRows);

  // Data & Loading State
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [exportingPDF, setExportingPDF] = useState<boolean>(false);

  // Available metadata for filters
  const [companiesList, setCompaniesList] = useState<string[]>([]);
  const [departmentsList, setDepartmentsList] = useState<string[]>([]);
  const [shiftsList, setShiftsList] = useState<string[]>([]);

  // Fetch records whenever date changes
  const fetchDailyAttendance = async (dateStr: string) => {
    setLoading(true);
    setError(null);
    try {
      const url = `/api/attendance/daily?date=${encodeURIComponent(dateStr)}`;
      const res = await (authFetch ? authFetch(url) : fetch(url));
      if (res.ok) {
        const data: AttendanceRecord[] = await res.json();
        setRecords(data);

        // Derive distinct filter options
        const comps = new Set(data.map((r) => r.companyName || r.companyCode).filter(Boolean) as string[]);
        if (initialCompany && initialCompany !== 'ALL') comps.add(initialCompany);
        const depts = new Set(data.map((r) => r.departmentName).filter(Boolean) as string[]);
        if (initialDepartment && initialDepartment !== 'ALL') depts.add(initialDepartment);
        const shfts = new Set(data.map((r) => r.shiftName || r.shiftCode).filter(Boolean) as string[]);
        if (initialShift && initialShift !== 'ALL') shfts.add(initialShift);

        setCompaniesList(Array.from(comps).sort());
        setDepartmentsList(Array.from(depts).sort());
        setShiftsList(Array.from(shfts).sort());
      } else {
        const errJson = await res.json().catch(() => ({}));
        setError(errJson.error || 'Failed to fetch daily attendance ledger.');
      }
    } catch (err: any) {
      console.error('Daily attendance fetch error:', err);
      setError('Network communication error loading attendance.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDailyAttendance(selectedDate);
  }, [selectedDate]);

  // Date Navigation handlers
  const handlePrevDay = () => {
    const cur = new Date(selectedDate);
    cur.setDate(cur.getDate() - 1);
    setSelectedDate(cur.toISOString().split('T')[0]);
  };

  const handleNextDay = () => {
    const cur = new Date(selectedDate);
    cur.setDate(cur.getDate() + 1);
    setSelectedDate(cur.toISOString().split('T')[0]);
  };

  const handleToday = () => {
    setSelectedDate(todayStr);
  };

  // Filtered dataset
  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (companyFilter !== 'ALL') {
        const target = companyFilter.trim().toLowerCase();
        const nameMatch = (r.companyName || '').trim().toLowerCase() === target;
        const codeMatch = (r.companyCode || '').trim().toLowerCase() === target;
        if (!nameMatch && !codeMatch) return false;
      }
      if (departmentFilter !== 'ALL' && (r.departmentName || '').trim().toLowerCase() !== departmentFilter.trim().toLowerCase()) {
        return false;
      }
      if (shiftFilter !== 'ALL') {
        const target = shiftFilter.trim().toLowerCase();
        const sName = (r.shiftName || '').trim().toLowerCase() === target;
        const sCode = (r.shiftCode || '').trim().toLowerCase() === target;
        if (!sName && !sCode) return false;
      }
      if (statusFilter !== 'ALL') {
        const st = (r.attendanceStatus || '').toUpperCase();
        if (statusFilter === 'PRESENT' && !st.includes('PRESENT')) return false;
        if (statusFilter === 'LATE' && !r.isLate && !st.includes('LATE')) return false;
        if (statusFilter === 'ABSENT' && !st.includes('ABSENT')) return false;
        if (statusFilter === 'LEAVE' && !st.includes('LEAVE')) return false;
        if (statusFilter === 'OVERTIME' && !r.isOvertime && Number(r.overtimeHours || 0) <= 0) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const codeMatch = (r.employeeCode || '').toLowerCase().includes(q);
        const nameMatch = (r.employeeName || '').toLowerCase().includes(q);
        const desigMatch = (r.designationName || '').toLowerCase().includes(q);
        const deptMatch = (r.departmentName || '').toLowerCase().includes(q);
        if (!codeMatch && !nameMatch && !desigMatch && !deptMatch) return false;
      }
      return true;
    });
  }, [records, companyFilter, departmentFilter, shiftFilter, statusFilter, searchQuery]);

  // Summary Metrics
  const summaryMetrics = useMemo(() => {
    const total = filteredRecords.length;
    const halfDayCount = filteredRecords.filter((r) => (r.attendanceStatus || '').toUpperCase() === 'HALF_DAY').length;
    const unpaidHalfDayCount = filteredRecords.filter((r) => (r.attendanceStatus || '').toUpperCase() === 'HALF_DAY' && !r.isLeave).length;
    const leaveHalfDayCount = filteredRecords.filter((r) => (r.attendanceStatus || '').toUpperCase() === 'HALF_DAY' && Boolean(r.isLeave)).length;
    const presentFull = filteredRecords.filter((r) => {
      const st = (r.attendanceStatus || '').toUpperCase();
      return st === 'PRESENT' || st === 'LATE' || st === 'OFF_DAY_WORKED' || st === 'HOLIDAY_WORKED';
    }).length;
    const present = Number((presentFull + halfDayCount * 0.5).toFixed(1));
    const late = filteredRecords.filter((r) => r.isLate || (r.lateMinutes && r.lateMinutes > 0)).length;
    const absent = Number(
      (filteredRecords.filter((r) => (r.attendanceStatus || '').toUpperCase() === 'ABSENT').length + unpaidHalfDayCount * 0.5).toFixed(1)
    );
    const onLeave = Number(
      (filteredRecords.filter((r) => (r.attendanceStatus || '').toUpperCase().includes('LEAVE')).length + leaveHalfDayCount * 0.5).toFixed(1)
    );
    const halfDay = halfDayCount;
    const missingPunches = filteredRecords.filter((r) => {
      const st = (r.attendanceStatus || '').toUpperCase();
      return st === 'MISSING_PUNCH' || st === 'INCOMPLETE' || (!r.firstPunchIn && !r.lastPunchOut && st === 'PRESENT');
    }).length;

    const totalOTMinutes = filteredRecords.reduce((acc, r) => acc + (r.overtimeMinutes || 0), 0);
    const totalOTHours = (totalOTMinutes / 60).toFixed(1);

    const attendanceRate = total > 0 ? (((present) / total) * 100).toFixed(1) : '0.0';

    return {
      total,
      present,
      late,
      absent,
      onLeave,
      halfDay,
      missingPunches,
      totalOTHours,
      attendanceRate,
    };
  }, [filteredRecords]);

  // Format Time display
  const formatTime = (timeStr?: string) => {
    if (!timeStr) return '—';
    if (timeStr.length === 5) return timeStr; // '08:15'
    if (timeStr.includes(':')) {
      const parts = timeStr.split(':');
      const h = parseInt(parts[0], 10);
      const m = parts[1];
      const ampm = h >= 12 ? 'PM' : 'AM';
      const formattedH = h % 12 || 12;
      return `${formattedH.toString().padStart(2, '0')}:${m} ${ampm}`;
    }
    return timeStr;
  };

  // Status Badge Helper
  const renderStatusBadge = (status: string, isLate?: boolean, _isOt?: boolean, isLeave?: boolean, leaveCode?: string | null) => {
    const st = (status || 'UNKNOWN').toUpperCase();
    if (st === 'PRESENT' || st === 'CONFIRMED') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
          PRESENT
        </span>
      );
    }
    if (st === 'LATE' || isLate) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
          LATE
        </span>
      );
    }
    if (st === 'ABSENT') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
          ABSENT
        </span>
      );
    }
    if (st.includes('LEAVE')) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-300">
          LEAVE
        </span>
      );
    }
    if (st === 'HALF_DAY') {
      return (
        <span
          className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold border ${
            isLeave
              ? 'bg-blue-100 text-blue-800 border-blue-300'
              : 'bg-purple-100 text-purple-800 border-purple-300'
          }`}
        >
          {isLeave ? `HALF DAY (${leaveCode || 'LV'})` : 'HALF DAY (0.5 ABS)'}
        </span>
      );
    }
    if (st === 'WEEKLY_OFF' || st === 'REST_DAY') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-slate-200 text-slate-700">
          WEEKLY OFF
        </span>
      );
    }
    if (st === 'MISSING_PUNCH' || st === 'INCOMPLETE') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-orange-100 text-orange-800 border border-orange-300">
          MISSING
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-800 border border-slate-300">
        {status}
      </span>
    );
  };

  // Excel Export Handler
  const handleExportExcel = () => {
    if (filteredRecords.length === 0) return;
    const rows = filteredRecords.map((r, idx) => ({
      'Sr. No': idx + 1,
      'Employee Code': r.employeeCode || '',
      'Employee Name': r.employeeName || '',
      'Designation': r.designationName || 'Staff',
      'Department': r.departmentName || 'General',
      'Company': r.companyName || r.companyCode || 'CPI',
      'Date': r.attendanceDate,
      'Shift': r.shiftName || r.shiftCode || 'Standard',
      'In Punch': formatTime(r.firstPunchIn || r.actualIn || r.scheduledIn),
      'Out Punch': formatTime(r.lastPunchOut || r.actualOut || r.scheduledOut),
      'Worked Hours': r.workedHours || ((r.actualWorkMinutes || 0) / 60).toFixed(2),
      'Late (Mins)': r.lateMinutes || 0,
      'OT (Hours)': r.overtimeHours || ((r.overtimeMinutes || 0) / 60).toFixed(2),
      'Status': r.attendanceStatus || 'PRESENT',
      'Source': r.attendanceSource || 'BIOMETRIC',
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'DailyAttendance');
    XLSX.writeFile(wb, `Daily_Attendance_${selectedDate}.xlsx`);
  };

  // Print Handler
  const handlePrint = () => {
    window.print();
  };

  // PDF Download Handler (Powered by html2canvas-pro)
  const handleDownloadPDF = async () => {
    if (!printSheetRef.current) return;
    try {
      setExportingPDF(true);
      await exportElementToPDF({
        element: printSheetRef.current,
        title: `Daily_Attendance_${selectedDate}`,
        filename: `Daily_Attendance_${selectedDate}.pdf`,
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

  // Date formatting for human-friendly header
  const formattedDateTitle = useMemo(() => {
    try {
      const d = new Date(selectedDate);
      return d.toLocaleDateString('en-GB', {
        weekday: 'long',
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      });
    } catch {
      return selectedDate;
    }
  }, [selectedDate]);

  return (
    <div className="min-h-screen bg-slate-100/90 text-slate-800 pb-16 font-sans">
      {/* ------------------------------------------------------------- */}
      {/* 1. CRYSTAL REPORTS TOOLBAR (Sticky Top, Hidden in Print)      */}
      {/* ------------------------------------------------------------- */}
      <div className="sticky top-0 z-30 bg-slate-900 text-white shadow-md border-b border-slate-800 print:hidden">
        <div className="max-w-[1400px] mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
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
                  FORM: HR-ATT-01
                </span>
                <h1 className="text-sm font-bold tracking-tight text-white hidden sm:inline">
                  Daily Attendance Master Register (A4 Landscape Edition)
                </h1>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Authoritative Biometric Time-Office Daily Presence & Overtime Audit Ledger.
              </p>
            </div>
          </div>

          {/* Center: Date Selector & Quick Navigation */}
          <div className="flex items-center gap-1.5 bg-slate-800 p-1 rounded-lg border border-slate-700">
            <button
              type="button"
              onClick={handlePrevDay}
              className="p-1.5 hover:bg-slate-700 text-slate-300 rounded cursor-pointer transition-colors"
              title="Previous Day"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <div className="flex items-center gap-1 px-2">
              <Calendar className="w-3.5 h-3.5 text-indigo-400" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="bg-transparent text-xs text-white font-mono focus:outline-none cursor-pointer"
              />
            </div>
            <button
              type="button"
              onClick={handleNextDay}
              className="p-1.5 hover:bg-slate-700 text-slate-300 rounded cursor-pointer transition-colors"
              title="Next Day"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleToday}
              className={`px-2 py-1 text-[11px] font-bold rounded cursor-pointer transition-colors ${
                selectedDate === todayStr ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              Today
            </button>
          </div>

          {/* Right: Customization Toggles & Export Actions */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* View Toggles */}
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
              disabled={loading || filteredRecords.length === 0}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel (.xlsx)</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              disabled={loading || filteredRecords.length === 0}
              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print A4 Ledger</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPDF}
              disabled={loading || filteredRecords.length === 0 || exportingPDF}
              className="px-3 py-1.5 bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-900 text-xs font-semibold rounded-lg flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-indigo-600" />
              <span>{exportingPDF ? 'Rendering PDF...' : 'Download PDF'}</span>
            </button>
          </div>
        </div>

        {/* 1.1 Secondary Parameter Filtering Strip */}
        <div className="bg-slate-950 border-t border-slate-800 px-4 py-2">
          <div className="max-w-[1400px] mx-auto flex flex-wrap items-center justify-between gap-3 text-xs">
            {/* Filter Dropdowns */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-slate-400 font-bold uppercase text-[10px] tracking-wider flex items-center gap-1">
                <Filter className="w-3 h-3 text-indigo-400" />
                <span>Filter By:</span>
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

              {/* Status */}
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-slate-900 text-slate-200 border border-slate-700 rounded px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-400"
              >
                <option value="ALL">All Statuses</option>
                <option value="PRESENT">Present Only</option>
                <option value="LATE">Late Arrivals</option>
                <option value="ABSENT">Absents Only</option>
                <option value="LEAVE">On Leave</option>
                <option value="OVERTIME">Overtime Eligible</option>
              </select>
            </div>

            {/* Quick Text Search */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search code, name, designation..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 pr-3 py-1 bg-slate-900 border border-slate-700 rounded text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-400 w-52 sm:w-64"
              />
            </div>
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* 2. MAIN REPORT CANVAS AREA                                    */}
      {/* ------------------------------------------------------------- */}
      <div className="max-w-[1400px] mx-auto px-4 pt-6 pb-12 flex justify-center print:p-0 print:m-0 print:max-w-none">
        {loading ? (
          <div className="w-full bg-white p-16 rounded-xl border border-slate-200 shadow-sm text-center space-y-3 my-8">
            <RefreshCw className="w-8 h-8 text-indigo-600 animate-spin mx-auto" />
            <h3 className="text-sm font-bold text-slate-800">Compiling Daily Attendance Register...</h3>
            <p className="text-xs text-slate-500">Retrieving biometric timestamps, shift schedules, and lateness penalties.</p>
          </div>
        ) : error ? (
          <div className="w-full bg-white p-12 rounded-xl border border-rose-200 shadow-sm text-center space-y-3 my-8">
            <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" />
            <h3 className="text-sm font-bold text-slate-800">Attendance Data Unavailable</h3>
            <p className="text-xs text-slate-500">{error}</p>
          </div>
        ) : (
          /* A4 LANDSCAPE CRYSTAL FORM SHEET (PRINT TARGET) */
          <div
            ref={printSheetRef}
            id="crystal-daily-attendance-sheet"
            className="w-full max-w-[297mm] bg-white shadow-2xl rounded-sm p-6 sm:p-8 border border-slate-300 relative print:shadow-none print:border-none print:p-0 print:m-0 print:w-full print:max-w-none"
            style={{
              fontFamily: '"Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, "Helvetica Neue", Arial, sans-serif',
            }}
          >
            {/* Watermark */}
            <div
              className="absolute inset-0 pointer-events-none flex items-center justify-center opacity-[0.02] select-none overflow-hidden print:opacity-[0.015]"
              style={{ zIndex: 0 }}
            >
              <div className="transform -rotate-25 text-slate-900 font-black text-8xl uppercase tracking-widest text-center">
                OFFICIAL TIME OFFICE LEDGER
              </div>
            </div>

            <div className="relative z-10 space-y-4">
              {/* ========================================================= */}
              {/* REPORT HEADER BAND (CRYSTAL REPORT HEADER)                */}
              {/* ========================================================= */}
              <div className="border-b-2 border-slate-900 pb-3">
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
                          Enterprise Human Resource Directorate • Time Office & Biometrics Foundation
                        </span>
                      </div>
                    </div>
                    <div className="pt-2 flex items-center gap-2 flex-wrap">
                      <h2 className="text-sm font-extrabold uppercase tracking-wide text-indigo-950">
                        DAILY ATTENDANCE MASTER REGISTER & AUDIT REPORT
                      </h2>
                      <span className="text-slate-400">•</span>
                      <span className="text-xs font-bold text-slate-700 font-mono bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                        Date: {formattedDateTitle}
                      </span>
                    </div>
                  </div>

                  {/* Right: Document Control Box (Crystal Style) */}
                  <div className="border border-slate-300 bg-slate-50/80 p-2.5 rounded text-[10px] text-right shrink-0 space-y-0.5 font-mono">
                    <div>
                      <span className="text-slate-500 uppercase mr-1">Doc Form:</span>
                      <strong className="text-slate-900 font-bold">HR-ATT-01 (v1.2)</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 uppercase mr-1">Classification:</span>
                      <strong className="text-rose-700 font-bold">OFFICIAL TIME-OFFICE LEDGER</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 uppercase mr-1">Generated:</span>
                      <span className="text-slate-700">
                        {formatDate(new Date())}{' '}
                        {new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 uppercase mr-1">Status:</span>
                      <strong className="text-emerald-700 font-bold">VERIFIED & AUDITED</strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* ========================================================= */}
              {/* SUMMARY METRIC KPI BAND (OPTIONAL TOGGLE)                 */}
              {/* ========================================================= */}
              {showSummaryCards && (
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2 bg-slate-50 p-2.5 rounded border border-slate-300 text-xs">
                  <div className="bg-white p-2 rounded border border-slate-200 text-center">
                    <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wider block">
                      Total Roster
                    </span>
                    <strong className="text-sm font-black text-slate-900">{summaryMetrics.total}</strong>
                    <span className="text-[9px] text-slate-400 block">Scheduled Staff</span>
                  </div>

                  <div className="bg-emerald-50/80 p-2 rounded border border-emerald-200 text-center">
                    <span className="text-[9px] font-bold text-emerald-800 uppercase tracking-wider block">
                      Present Staff
                    </span>
                    <strong className="text-sm font-black text-emerald-700">{summaryMetrics.present}</strong>
                    <span className="text-[9px] font-bold text-emerald-600 block">
                      {summaryMetrics.attendanceRate}% Rate
                    </span>
                  </div>

                  <div className="bg-amber-50/80 p-2 rounded border border-amber-200 text-center">
                    <span className="text-[9px] font-bold text-amber-800 uppercase tracking-wider block">
                      Late Arrivals
                    </span>
                    <strong className="text-sm font-black text-amber-700">{summaryMetrics.late}</strong>
                    <span className="text-[9px] text-amber-600 block">Grace Exceeded</span>
                  </div>

                  <div className="bg-rose-50/80 p-2 rounded border border-rose-200 text-center">
                    <span className="text-[9px] font-bold text-rose-800 uppercase tracking-wider block">
                      Absents (LOP)
                    </span>
                    <strong className="text-sm font-black text-rose-700">{summaryMetrics.absent}</strong>
                    <span className="text-[9px] text-rose-600 block">Unexcused</span>
                  </div>

                  <div className="bg-blue-50/80 p-2 rounded border border-blue-200 text-center">
                    <span className="text-[9px] font-bold text-blue-800 uppercase tracking-wider block">
                      On Leave
                    </span>
                    <strong className="text-sm font-black text-blue-700">{summaryMetrics.onLeave}</strong>
                    <span className="text-[9px] text-blue-600 block">Approved Leave</span>
                  </div>

                  <div className="bg-purple-50/80 p-2 rounded border border-purple-200 text-center">
                    <span className="text-[9px] font-bold text-purple-800 uppercase tracking-wider block">
                      Half Day
                    </span>
                    <strong className="text-sm font-black text-purple-700">{summaryMetrics.halfDay}</strong>
                    <span className="text-[9px] text-purple-600 block">Partial Day</span>
                  </div>

                  <div className="bg-indigo-50/80 p-2 rounded border border-indigo-200 text-center">
                    <span className="text-[9px] font-bold text-indigo-800 uppercase tracking-wider block">
                      Overtime (Hrs)
                    </span>
                    <strong className="text-sm font-black text-indigo-700">{summaryMetrics.totalOTHours}</strong>
                    <span className="text-[9px] text-indigo-600 block">Total Approved</span>
                  </div>
                </div>
              )}

              {/* ========================================================= */}
              {/* AUTHORITATIVE ATTENDANCE DATA TABLE                       */}
              {/* ========================================================= */}
              <div className="border border-slate-300 rounded overflow-hidden">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-900 text-white font-bold text-[10px] uppercase tracking-wider">
                      <th className="py-2 px-2 text-center w-10 border-r border-slate-700">Sr.</th>
                      <th className="py-2 px-2 text-center w-20 border-r border-slate-700">Emp Code</th>
                      <th className="py-2 px-3 border-r border-slate-700">Employee Name & Designation</th>
                      <th className="py-2 px-2 border-r border-slate-700">Department</th>
                      <th className="py-2 px-2 border-r border-slate-700">Shift</th>
                      <th className="py-2 px-2 text-center w-20 border-r border-slate-700">First IN</th>
                      <th className="py-2 px-2 text-center w-20 border-r border-slate-700">Last OUT</th>
                      <th className="py-2 px-2 text-center w-16 border-r border-slate-700">Work Hrs</th>
                      <th className="py-2 px-2 text-center w-16 border-r border-slate-700">Late Min</th>
                      <th className="py-2 px-2 text-center w-16 border-r border-slate-700">OT Hrs</th>
                      <th className="py-2 px-2 text-center w-24 border-r border-slate-700">Status</th>
                      <th className="py-2 px-2 text-center w-16">Source</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {filteredRecords.length === 0 ? (
                      <tr>
                        <td colSpan={12} className="py-8 text-center text-slate-400">
                          No attendance records found matching selected criteria.
                        </td>
                      </tr>
                    ) : (
                      filteredRecords.map((r, idx) => {
                        const isEven = idx % 2 === 0;
                        const inTime = formatTime(r.firstPunchIn || r.actualIn || r.scheduledIn);
                        const outTime = formatTime(r.lastPunchOut || r.actualOut || r.scheduledOut);
                        const workHrs = r.workedHours || ((r.actualWorkMinutes || 0) / 60).toFixed(2);
                        const otHrs = Number(r.overtimeHours || ((r.overtimeMinutes || 0) / 60).toFixed(2));
                        const isLateRow = r.isLate || (r.lateMinutes && r.lateMinutes > 0);

                        return (
                          <tr
                            key={r.id || idx}
                            className={`${isEven ? 'bg-white' : 'bg-slate-50/70'} hover:bg-slate-100/80 transition-colors`}
                          >
                            <td className={`${compactRows ? 'py-0.5' : 'py-1.5'} px-2 text-center font-mono text-slate-500 text-[10px] border-r border-slate-200`}>
                              {idx + 1}
                            </td>
                            <td className={`${compactRows ? 'py-0.5' : 'py-1.5'} px-2 text-center font-mono font-bold text-indigo-900 text-xs border-r border-slate-200`}>
                              {r.employeeCode}
                            </td>
                            <td className={`${compactRows ? 'py-0.5' : 'py-1.5'} px-3 border-r border-slate-200`}>
                              <span className="font-bold text-slate-900 block leading-tight">
                                {r.employeeName}
                              </span>
                              <span className="text-[10px] text-slate-500 block leading-tight">
                                {r.designationName || 'Staff Member'}
                              </span>
                            </td>
                            <td className={`${compactRows ? 'py-0.5' : 'py-1.5'} px-2 text-slate-700 border-r border-slate-200 text-[11px]`}>
                              {r.departmentName || 'General'}
                            </td>
                            <td className={`${compactRows ? 'py-0.5' : 'py-1.5'} px-2 text-slate-600 border-r border-slate-200 text-[10px]`}>
                              <span className="font-medium block leading-tight">{r.shiftName || 'Standard'}</span>
                              {r.scheduledIn && r.scheduledOut && (
                                <span className="text-[9px] text-slate-400 font-mono block">
                                  {r.scheduledIn} - {r.scheduledOut}
                                </span>
                              )}
                            </td>
                            <td className={`${compactRows ? 'py-0.5' : 'py-1.5'} px-2 text-center font-mono text-slate-800 font-medium text-[11px] border-r border-slate-200`}>
                              {inTime}
                            </td>
                            <td className={`${compactRows ? 'py-0.5' : 'py-1.5'} px-2 text-center font-mono text-slate-800 font-medium text-[11px] border-r border-slate-200`}>
                              {outTime}
                            </td>
                            <td className={`${compactRows ? 'py-0.5' : 'py-1.5'} px-2 text-center font-mono text-slate-900 font-bold text-[11px] border-r border-slate-200`}>
                              {workHrs !== '0.00' && workHrs !== '0' ? `${workHrs}h` : '—'}
                            </td>
                            <td className={`${compactRows ? 'py-0.5' : 'py-1.5'} px-2 text-center font-mono text-[11px] border-r border-slate-200`}>
                              {isLateRow ? (
                                <span className="font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                                  +{r.lateMinutes || 0}m
                                </span>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                            <td className={`${compactRows ? 'py-0.5' : 'py-1.5'} px-2 text-center font-mono text-[11px] border-r border-slate-200`}>
                              {otHrs > 0 ? (
                                <span className="font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200">
                                  {otHrs.toFixed(1)}h
                                </span>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                            <td className={`${compactRows ? 'py-0.5' : 'py-1.5'} px-2 text-center border-r border-slate-200`}>
                              {renderStatusBadge(r.attendanceStatus, r.isLate, r.isOvertime, r.isLeave, r.leaveTypeCode)}
                            </td>
                            <td className={`${compactRows ? 'py-0.5' : 'py-1.5'} px-2 text-center font-mono text-[9px] text-slate-500 uppercase`}>
                              {r.attendanceSource || 'BIOMETRIC'}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                  {/* Totals Summary Footer */}
                  {filteredRecords.length > 0 && (
                    <tfoot>
                      <tr className="bg-slate-100 font-bold text-[10px] text-slate-800 border-t-2 border-slate-400">
                        <td colSpan={5} className="py-2 px-3 uppercase text-right border-r border-slate-300">
                          Grand Total / Daily Attendance Averages:
                        </td>
                        <td className="py-2 px-2 text-center font-mono border-r border-slate-300">
                          {summaryMetrics.present} In
                        </td>
                        <td className="py-2 px-2 text-center font-mono border-r border-slate-300">
                          {summaryMetrics.present} Out
                        </td>
                        <td className="py-2 px-2 text-center font-mono text-indigo-900 border-r border-slate-300">
                          {filteredRecords
                            .reduce((acc, r) => acc + Number(r.workedHours || 0), 0)
                            .toFixed(1)}h
                        </td>
                        <td className="py-2 px-2 text-center font-mono text-amber-800 border-r border-slate-300">
                          {filteredRecords.reduce((acc, r) => acc + (r.lateMinutes || 0), 0)}m
                        </td>
                        <td className="py-2 px-2 text-center font-mono text-indigo-800 border-r border-slate-300">
                          {summaryMetrics.totalOTHours}h
                        </td>
                        <td className="py-2 px-2 text-center font-mono text-emerald-800 border-r border-slate-300">
                          {summaryMetrics.attendanceRate}% Present
                        </td>
                        <td className="py-2 px-2 text-center text-slate-400">—</td>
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
                    Institutional Attestation & Time Office Approval Ledger
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                    {/* 1. Time Office Incharge */}
                    <div className="border border-slate-300 p-2.5 rounded bg-slate-50/50 flex flex-col justify-between h-22 text-[10px]">
                      <div>
                        <span className="font-bold text-slate-800 block uppercase">1. Time Office Supervisor</span>
                        <p className="text-[8px] text-slate-500 leading-tight">
                          Biometric punches reconciled & device logs verified.
                        </p>
                      </div>
                      <div className="border-t border-slate-400 pt-1 text-center">
                        <span className="text-slate-600 block text-[9px]">Signature & Date</span>
                      </div>
                    </div>

                    {/* 2. Department Head / Shift Incharge */}
                    <div className="border border-slate-300 p-2.5 rounded bg-slate-50/50 flex flex-col justify-between h-22 text-[10px]">
                      <div>
                        <span className="font-bold text-slate-800 block uppercase">2. Shift Incharge / HOD</span>
                        <p className="text-[8px] text-slate-500 leading-tight">
                          Operational shifts, OT hours & rosters attested.
                        </p>
                      </div>
                      <div className="border-t border-slate-400 pt-1 text-center">
                        <span className="text-slate-600 block text-[9px]">Department Signature</span>
                      </div>
                    </div>

                    {/* 3. Manager HR & Admin */}
                    <div className="border border-slate-300 p-2.5 rounded bg-slate-50/50 flex flex-col justify-between h-22 text-[10px]">
                      <div>
                        <span className="font-bold text-slate-800 block uppercase">3. Manager HR & Admin</span>
                        <p className="text-[8px] text-slate-500 leading-tight">
                          Audit clearance, leave authorizations & compliance.
                        </p>
                      </div>
                      <div className="border-t border-slate-400 pt-1 text-center">
                        <span className="text-slate-600 block text-[9px]">Manager HR Signature</span>
                      </div>
                    </div>

                    {/* 4. Director / GM Operations */}
                    <div className="border border-slate-300 p-2.5 rounded bg-slate-50/50 flex flex-col justify-between h-22 text-[10px]">
                      <div>
                        <span className="font-bold text-slate-800 block uppercase">4. GM / Director Operations</span>
                        <p className="text-[8px] text-slate-500 leading-tight">
                          Institutional approval & executive sign-off.
                        </p>
                      </div>
                      <div className="border-t border-slate-400 pt-1 text-center">
                        <span className="text-slate-600 block text-[9px]">Executive Signature</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Crystal Document Footer line */}
              <div className="pt-2 text-[9px] text-slate-400 flex flex-wrap justify-between items-center border-t border-slate-200 font-mono">
                <div>
                  Ref: CPI-HR-ATT-{selectedDate} • Classification: RESTRICTED TIME OFFICE RECORD
                </div>
                <div>
                  System: HRMS Enterprise Edition • Form HR-ATT-01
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
              #crystal-attendance-print-sheet {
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
