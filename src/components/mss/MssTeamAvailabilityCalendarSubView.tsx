import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useMss } from './MssContext.tsx';
import {
  CalendarDays,
  Calendar,
  Clock,
  List,
  ChevronLeft,
  ChevronRight,
  Search,
  Filter,
  Download,
  Printer,
  Users,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Sparkles,
  ShieldAlert,
  ShieldCheck,
  Settings,
  X,
  Info,
  Building2,
  MapPin,
  Briefcase,
  HelpCircle,
} from 'lucide-react';
import {
  TeamAvailabilityResponse,
  EmployeeAvailabilityDay,
  TeamMemberAvailabilityRow,
  AvailabilityStatus,
  StaffingThresholdSettings,
} from '../../types/teamAvailability.ts';

type ViewMode = 'monthly' | 'weekly' | 'daily' | 'list';

function formatDateISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getStartAndEndDates(date: Date, mode: ViewMode): { startDate: string; endDate: string } {
  if (mode === 'daily') {
    const s = formatDateISO(date);
    return { startDate: s, endDate: s };
  }

  if (mode === 'weekly') {
    const current = new Date(date);
    const day = current.getDay(); // 0 is Sunday
    // Map Monday to 0, Sunday to 6
    const diffToMonday = day === 0 ? -6 : 1 - day;
    const monday = new Date(current);
    monday.setDate(current.getDate() + diffToMonday);

    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);

    return {
      startDate: formatDateISO(monday),
      endDate: formatDateISO(sunday),
    };
  }

  // Monthly and List mode
  const y = date.getFullYear();
  const m = date.getMonth();
  const firstDay = new Date(y, m, 1);
  const lastDay = new Date(y, m + 1, 0);

  return {
    startDate: formatDateISO(firstDay),
    endDate: formatDateISO(lastDay),
  };
}

export const MssTeamAvailabilityCalendarSubView: React.FC = () => {
  const { mssFetch, activeManagerId, managerProfile } = useMss();

  const [viewMode, setViewMode] = useState<ViewMode>('monthly');
  const [currentDate, setCurrentDate] = useState<Date>(new Date());
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [shiftFilter, setShiftFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<TeamAvailabilityResponse | null>(null);

  // Selected cell for sanitized employee day detail modal
  const [selectedDayDetail, setSelectedDayDetail] = useState<EmployeeAvailabilityDay | null>(null);

  // Threshold modal
  const [isThresholdModalOpen, setIsThresholdModalOpen] = useState(false);
  const [thresholdCount, setThresholdCount] = useState<number>(5);
  const [thresholdPct, setThresholdPct] = useState<number>(70);
  const [thresholdAlertEnabled, setThresholdAlertEnabled] = useState<boolean>(true);
  const [savingThreshold, setSavingThreshold] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);

  // Compute active date range
  const { startDate, endDate } = useMemo(
    () => getStartAndEndDates(currentDate, viewMode),
    [currentDate, viewMode],
  );

  // Fetch Team Availability
  const fetchAvailability = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({
        startDate,
        endDate,
        viewMode,
      });

      if (departmentFilter) params.append('departmentId', departmentFilter);
      if (shiftFilter) params.append('shiftId', shiftFilter);
      if (statusFilter) params.append('status', statusFilter);

      const res = await mssFetch(`/api/mss/availability?${params.toString()}`);
      if (res.ok) {
        const json: TeamAvailabilityResponse = await res.json();
        setData(json);
        if (json.thresholdSettings) {
          setThresholdCount(json.thresholdSettings.minimumStaffCount);
          setThresholdPct(json.thresholdSettings.minimumStaffPercentage);
          setThresholdAlertEnabled(json.thresholdSettings.isEnabled);
        }
      } else {
        console.error('Failed to load team availability');
      }
    } catch (err) {
      console.error('Error fetching availability:', err);
    } finally {
      setLoading(false);
    }
  }, [mssFetch, startDate, endDate, viewMode, departmentFilter, shiftFilter, statusFilter]);

  useEffect(() => {
    fetchAvailability();
  }, [fetchAvailability, activeManagerId]);

  // Navigate date
  const handlePrev = () => {
    const next = new Date(currentDate);
    if (viewMode === 'monthly' || viewMode === 'list') {
      next.setMonth(next.getMonth() - 1);
    } else if (viewMode === 'weekly') {
      next.setDate(next.getDate() - 7);
    } else {
      next.setDate(next.getDate() - 1);
    }
    setCurrentDate(next);
  };

  const handleNext = () => {
    const next = new Date(currentDate);
    if (viewMode === 'monthly' || viewMode === 'list') {
      next.setMonth(next.getMonth() + 1);
    } else if (viewMode === 'weekly') {
      next.setDate(next.getDate() + 7);
    } else {
      next.setDate(next.getDate() + 1);
    }
    setCurrentDate(next);
  };

  const handleToday = () => {
    setCurrentDate(new Date());
  };

  // Save Threshold Settings
  const handleSaveThreshold = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingThreshold(true);
      const res = await mssFetch('/api/mss/availability/threshold', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          minimumStaffCount: thresholdCount,
          minimumStaffPercentage: thresholdPct,
          isEnabled: thresholdAlertEnabled,
        }),
      });

      if (res.ok) {
        setIsThresholdModalOpen(false);
        await fetchAvailability();
      } else {
        alert('Failed to save staffing threshold settings');
      }
    } catch (err) {
      console.error('Failed to save threshold:', err);
    } finally {
      setSavingThreshold(false);
    }
  };

  // Export to Excel
  const handleExportExcel = async () => {
    try {
      setExportingExcel(true);
      const params = new URLSearchParams({
        startDate,
        endDate,
      });
      if (departmentFilter) params.append('departmentId', departmentFilter);
      if (shiftFilter) params.append('shiftId', shiftFilter);
      if (statusFilter) params.append('status', statusFilter);

      const res = await mssFetch(`/api/mss/availability/export?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to download report');

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Team_Availability_${startDate}_to_${endDate}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Export error:', err);
      alert('Failed to export Team Availability to Excel');
    } finally {
      setExportingExcel(false);
    }
  };

  // Printable View
  const handlePrint = () => {
    window.print();
  };

  // Filter members by local search
  const filteredMembers = useMemo(() => {
    if (!data?.members) return [];
    if (!search.trim()) return data.members;
    const term = search.toLowerCase();
    return data.members.filter(
      (m) =>
        m.employeeName.toLowerCase().includes(term) ||
        m.employeeCode.toLowerCase().includes(term) ||
        (m.designationName && m.designationName.toLowerCase().includes(term)) ||
        (m.departmentName && m.departmentName.toLowerCase().includes(term)),
    );
  }, [data?.members, search]);

  // Unique departments & shifts for filter dropdowns
  const availableDepts = useMemo(() => {
    const set = new Set<string>();
    data?.members.forEach((m) => {
      if (m.departmentName) set.add(m.departmentName);
    });
    return Array.from(set).sort();
  }, [data?.members]);

  const availableShifts = useMemo(() => {
    const set = new Set<string>();
    data?.members.forEach((m) => {
      if (m.defaultShiftName) set.add(m.defaultShiftName);
    });
    return Array.from(set).sort();
  }, [data?.members]);

  // Helper for Status Badge styling
  const renderStatusBadge = (status: AvailabilityStatus, label: string, isCompact: boolean = true) => {
    switch (status) {
      case 'PRESENT':
        return (
          <span
            className={`inline-flex items-center justify-center font-semibold rounded-md border ${
              isCompact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs'
            } bg-emerald-50 text-emerald-700 border-emerald-200`}
            title={label}
          >
            {isCompact ? 'P' : 'Present'}
          </span>
        );
      case 'ABSENT':
        return (
          <span
            className={`inline-flex items-center justify-center font-semibold rounded-md border ${
              isCompact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs'
            } bg-rose-50 text-rose-700 border-rose-200`}
            title={label}
          >
            {isCompact ? 'A' : 'Absent'}
          </span>
        );
      case 'ON_LEAVE_APPROVED':
        return (
          <span
            className={`inline-flex items-center justify-center font-semibold rounded-md border ${
              isCompact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs'
            } bg-amber-50 text-amber-800 border-amber-300 shadow-2xs`}
            title={label}
          >
            {isCompact ? 'LV' : 'On Leave (Approved)'}
          </span>
        );
      case 'LEAVE_PENDING':
        return (
          <span
            className={`inline-flex items-center justify-center font-semibold rounded-md border border-dashed ${
              isCompact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs'
            } bg-yellow-50 text-yellow-800 border-yellow-400`}
            title={label}
          >
            {isCompact ? 'LP' : 'Leave Pending'}
          </span>
        );
      case 'WEEKLY_OFF':
        return (
          <span
            className={`inline-flex items-center justify-center font-semibold rounded-md border ${
              isCompact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs'
            } bg-slate-100 text-slate-600 border-slate-300`}
            title={label}
          >
            {isCompact ? 'WO' : 'Weekly Off'}
          </span>
        );
      case 'PUBLIC_HOLIDAY':
        return (
          <span
            className={`inline-flex items-center justify-center font-semibold rounded-md border ${
              isCompact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs'
            } bg-purple-50 text-purple-700 border-purple-200`}
            title={label}
          >
            {isCompact ? 'PH' : 'Holiday'}
          </span>
        );
      case 'SHIFT_ASSIGNED':
        return (
          <span
            className={`inline-flex items-center justify-center font-medium rounded-md border ${
              isCompact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs'
            } bg-sky-50 text-sky-700 border-sky-200`}
            title={label}
          >
            {isCompact ? 'SH' : 'Shift Assigned'}
          </span>
        );
      case 'HALF_DAY':
        return (
          <span
            className={`inline-flex items-center justify-center font-semibold rounded-md border ${
              isCompact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs'
            } bg-teal-50 text-teal-700 border-teal-200`}
            title={label}
          >
            {isCompact ? 'HD' : 'Half Day'}
          </span>
        );
      case 'OFFICIAL_DUTY':
        return (
          <span
            className={`inline-flex items-center justify-center font-semibold rounded-md border ${
              isCompact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs'
            } bg-cyan-50 text-cyan-800 border-cyan-300`}
            title={label}
          >
            {isCompact ? 'OD' : 'Official Duty'}
          </span>
        );
      case 'NOT_RECORDED':
        return (
          <span
            className={`inline-flex items-center justify-center font-medium rounded-md border ${
              isCompact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs'
            } bg-amber-50/60 text-amber-700 border-amber-200`}
            title={label}
          >
            {isCompact ? 'NR' : 'Not Recorded'}
          </span>
        );
      default:
        return (
          <span
            className={`inline-flex items-center justify-center font-normal rounded-md border ${
              isCompact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs'
            } bg-slate-50 text-slate-400 border-slate-200`}
            title={label}
          >
            {isCompact ? '-' : 'Not Scheduled'}
          </span>
        );
    }
  };

  // Format header period title
  const periodTitle = useMemo(() => {
    if (viewMode === 'daily') {
      return currentDate.toLocaleDateString('en-US', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
    }
    if (viewMode === 'weekly') {
      return `Week: ${startDate} to ${endDate}`;
    }
    return currentDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }, [currentDate, viewMode, startDate, endDate]);

  const summary = data?.overallSummary;
  const isUnderstaffedToday = summary?.isUnderstaffed || false;

  return (
    <div className="space-y-6">
      {/* 1. Header Summary Cards (8 metrics) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        <div className="bg-white rounded-xl border border-slate-200/80 p-3.5 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[11px] font-medium uppercase tracking-wider">Team</span>
            <Users className="w-4 h-4 text-slate-600" />
          </div>
          <div className="text-xl font-bold text-slate-800">
            {summary ? summary.totalTeamMembers : 0}
          </div>
          <div className="text-[10px] text-slate-400">Total in Scope</div>
        </div>

        <div className="bg-white rounded-xl border border-emerald-100 p-3.5 shadow-2xs bg-emerald-50/30">
          <div className="flex items-center justify-between text-emerald-700 mb-1">
            <span className="text-[11px] font-medium uppercase tracking-wider">Present</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-bold text-emerald-700">
            {summary ? summary.presentCount : 0}
          </div>
          <div className="text-[10px] text-emerald-600/70">On-duty today</div>
        </div>

        <div className="bg-white rounded-xl border border-rose-100 p-3.5 shadow-2xs bg-rose-50/30">
          <div className="flex items-center justify-between text-rose-700 mb-1">
            <span className="text-[11px] font-medium uppercase tracking-wider">Absent</span>
            <XCircle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-xl font-bold text-rose-700">
            {summary ? summary.absentCount : 0}
          </div>
          <div className="text-[10px] text-rose-600/70">Unexcused</div>
        </div>

        <div className="bg-white rounded-xl border border-amber-200 p-3.5 shadow-2xs bg-amber-50/40">
          <div className="flex items-center justify-between text-amber-800 mb-1">
            <span className="text-[11px] font-medium uppercase tracking-wider">On Leave</span>
            <Calendar className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-xl font-bold text-amber-800">
            {summary ? summary.onApprovedLeaveCount : 0}
          </div>
          <div className="text-[10px] text-amber-700/70">Approved</div>
        </div>

        <div className="bg-white rounded-xl border border-yellow-200 p-3.5 shadow-2xs bg-yellow-50/40">
          <div className="flex items-center justify-between text-yellow-800 mb-1">
            <span className="text-[11px] font-medium uppercase tracking-wider">Leave Pend.</span>
            <Clock className="w-4 h-4 text-yellow-600" />
          </div>
          <div className="text-xl font-bold text-yellow-800">
            {summary ? summary.leavePendingCount : 0}
          </div>
          <div className="text-[10px] text-yellow-700/70">Awaiting action</div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[11px] font-medium uppercase tracking-wider">Weekly Off</span>
            <CalendarDays className="w-4 h-4 text-slate-500" />
          </div>
          <div className="text-xl font-bold text-slate-700">
            {summary ? summary.weeklyOffCount : 0}
          </div>
          <div className="text-[10px] text-slate-400">Rest day</div>
        </div>

        <div className="bg-white rounded-xl border border-purple-200 p-3.5 shadow-2xs bg-purple-50/30">
          <div className="flex items-center justify-between text-purple-700 mb-1">
            <span className="text-[11px] font-medium uppercase tracking-wider">Holiday</span>
            <Sparkles className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-xl font-bold text-purple-700">
            {summary ? summary.publicHolidayCount : 0}
          </div>
          <div className="text-[10px] text-purple-600/70">Public / Plant</div>
        </div>

        <div className="bg-white rounded-xl border border-indigo-100 p-3.5 shadow-2xs bg-indigo-50/30">
          <div className="flex items-center justify-between text-indigo-700 mb-1">
            <span className="text-[11px] font-medium uppercase tracking-wider">Available</span>
            <ShieldCheck className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-xl font-bold text-indigo-700">
            {summary ? summary.availableStaffCount : 0}
          </div>
          <div className="text-[10px] text-indigo-600/70">
            {summary ? `${summary.coveragePercentage}% coverage` : '0%'}
          </div>
        </div>
      </div>

      {/* 2. Staffing Coverage & Threshold Alert Banner */}
      <div
        className={`rounded-xl border p-4 transition-all flex flex-col md:flex-row md:items-center justify-between gap-4 ${
          isUnderstaffedToday
            ? 'bg-rose-50 border-rose-200 text-rose-900 shadow-xs'
            : 'bg-emerald-50/70 border-emerald-200 text-emerald-900 shadow-2xs'
        }`}
      >
        <div className="flex items-start md:items-center gap-3">
          <div
            className={`p-2.5 rounded-xl ${
              isUnderstaffedToday ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'
            }`}
          >
            {isUnderstaffedToday ? (
              <ShieldAlert className="w-5 h-5 animate-pulse" />
            ) : (
              <ShieldCheck className="w-5 h-5" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h4 className="text-sm font-bold">
                {isUnderstaffedToday
                  ? `Staffing Level Warning: Understaffed by ${summary?.understaffedBy} team member(s)!`
                  : 'Staffing Coverage Adequate'}
              </h4>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                  isUnderstaffedToday
                    ? 'bg-rose-200 text-rose-800'
                    : 'bg-emerald-200 text-emerald-800'
                }`}
              >
                {summary?.coveragePercentage || 0}% Coverage
              </span>
            </div>
            <p className="text-xs opacity-90 mt-0.5">
              Available staff: <strong>{summary?.availableStaffCount || 0}</strong> &nbsp;|&nbsp;
              Minimum required threshold: <strong>{summary?.minimumRequiredStaff || 0}</strong>{' '}
              (Minimum {data?.thresholdSettings.minimumStaffPercentage}% staffing ratio)
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsThresholdModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs self-start md:self-auto cursor-pointer"
        >
          <Settings className="w-3.5 h-3.5 text-slate-500" />
          <span>Configure Threshold</span>
        </button>
      </div>

      {/* 3. Controls & Navigation Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* View switcher */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setViewMode('monthly')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                viewMode === 'monthly'
                  ? 'bg-white text-indigo-600 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>Monthly</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('weekly')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                viewMode === 'weekly'
                  ? 'bg-white text-indigo-600 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Weekly</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('daily')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                viewMode === 'daily'
                  ? 'bg-white text-indigo-600 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Daily</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-white text-indigo-600 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>List</span>
            </button>
          </div>

          {/* Date Navigation */}
          <div className="flex items-center gap-2">
            <div className="flex items-center border border-slate-200 rounded-xl overflow-hidden bg-slate-50">
              <button
                type="button"
                onClick={handlePrev}
                className="p-2 hover:bg-slate-200 transition-colors text-slate-600 cursor-pointer"
                title="Previous"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleToday}
                className="px-3 py-1.5 text-xs font-semibold hover:bg-slate-200 transition-colors text-slate-700 cursor-pointer border-x border-slate-200"
              >
                Today
              </button>
              <button
                type="button"
                onClick={handleNext}
                className="p-2 hover:bg-slate-200 transition-colors text-slate-600 cursor-pointer"
                title="Next"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <span className="text-sm font-bold text-slate-800 ml-2">{periodTitle}</span>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={exportingExcel}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{exportingExcel ? 'Exporting...' : 'Export Excel'}</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 text-slate-700 hover:bg-slate-100 transition-colors shadow-2xs cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-slate-500" />
              <span>Print / PDF</span>
            </button>
          </div>
        </div>

        {/* Filters bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search team member..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:border-transparent bg-slate-50/50"
            />
          </div>

          <div>
            <select
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 bg-white"
            >
              <option value="">All Departments</option>
              {availableDepts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div>
            <select
              value={shiftFilter}
              onChange={(e) => setShiftFilter(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 bg-white"
            >
              <option value="">All Shifts</option>
              {availableShifts.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 bg-white"
            >
              <option value="">All Statuses</option>
              <option value="PRESENT">Present</option>
              <option value="ABSENT">Absent</option>
              <option value="ON_LEAVE_APPROVED">On Leave (Approved)</option>
              <option value="LEAVE_PENDING">Leave Pending</option>
              <option value="WEEKLY_OFF">Weekly Off</option>
              <option value="PUBLIC_HOLIDAY">Public Holiday</option>
              <option value="SHIFT_ASSIGNED">Shift Assigned</option>
            </select>
          </div>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-3 pt-2 text-[11px] text-slate-500">
          <span className="font-semibold text-slate-700">Legend:</span>
          <span className="inline-flex items-center gap-1">
            {renderStatusBadge('PRESENT', 'Present')} <span>Present</span>
          </span>
          <span className="inline-flex items-center gap-1">
            {renderStatusBadge('ABSENT', 'Absent')} <span>Absent</span>
          </span>
          <span className="inline-flex items-center gap-1">
            {renderStatusBadge('ON_LEAVE_APPROVED', 'Approved Leave')} <span>Leave (Approved)</span>
          </span>
          <span className="inline-flex items-center gap-1">
            {renderStatusBadge('LEAVE_PENDING', 'Leave Pending')} <span>Leave (Pending)</span>
          </span>
          <span className="inline-flex items-center gap-1">
            {renderStatusBadge('WEEKLY_OFF', 'Weekly Off')} <span>Weekly Off</span>
          </span>
          <span className="inline-flex items-center gap-1">
            {renderStatusBadge('PUBLIC_HOLIDAY', 'Holiday')} <span>Holiday</span>
          </span>
          <span className="inline-flex items-center gap-1">
            {renderStatusBadge('SHIFT_ASSIGNED', 'Shift Assigned')} <span>Shift Assigned</span>
          </span>
        </div>
      </div>

      {/* 4. Active Calendar View Body */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-500 shadow-2xs">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-indigo-500 border-t-transparent mb-3" />
          <p className="text-sm font-medium">Loading team availability matrix...</p>
        </div>
      ) : filteredMembers.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-500 shadow-2xs">
          <Users className="w-12 h-12 mx-auto text-slate-300 mb-3" />
          <h3 className="text-base font-semibold text-slate-800">No Team Members Found</h3>
          <p className="text-xs text-slate-500 mt-1">
            There are no team members in your authorized scope matching the selected filters.
          </p>
        </div>
      ) : (
        <>
          {/* A. MONTHLY VIEW */}
          {viewMode === 'monthly' && data && (
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
              <div className="overflow-x-auto max-w-full">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200">
                      <th className="sticky left-0 bg-slate-50 z-20 py-3 px-3 font-semibold text-slate-700 min-w-[200px] border-r border-slate-200 shadow-xs">
                        Team Member
                      </th>
                      {data.dates.map((d) => {
                        const dayNum = parseInt(d.split('-')[2], 10);
                        const isToday = d === data.today;
                        const ds = data.dailySummaries[d];
                        const understaffed = ds?.isUnderstaffed;

                        return (
                          <th
                            key={d}
                            className={`py-2 px-1 text-center font-semibold border-r border-slate-100 min-w-[34px] ${
                              isToday
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                : understaffed
                                ? 'bg-rose-50/50 text-rose-700'
                                : 'text-slate-600'
                            }`}
                          >
                            <div className="text-[10px] uppercase opacity-70">
                              {new Date(d).toLocaleDateString('en-US', { weekday: 'narrow', timeZone: 'UTC' })}
                            </div>
                            <div
                              className={`text-xs ${
                                isToday ? 'font-bold text-indigo-700' : 'font-medium'
                              }`}
                            >
                              {dayNum}
                            </div>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredMembers.map((member) => (
                      <tr key={member.employeeId} className="hover:bg-slate-50/60 transition-colors">
                        <td className="sticky left-0 bg-white z-10 py-2.5 px-3 border-r border-slate-200 shadow-xs">
                          <div className="font-semibold text-slate-800 truncate max-w-[190px]">
                            {member.employeeName}
                          </div>
                          <div className="text-[10px] text-slate-400 flex items-center gap-1.5">
                            <span>{member.employeeCode}</span>
                            {member.designationName && <span>• {member.designationName}</span>}
                          </div>
                        </td>
                        {data.dates.map((d) => {
                          const day = member.days[d];
                          const isToday = d === data.today;

                          if (!day) {
                            return (
                              <td
                                key={d}
                                className="py-1 px-0.5 text-center border-r border-slate-100 text-slate-300"
                              >
                                -
                              </td>
                            );
                          }

                          return (
                            <td
                              key={d}
                              onClick={() => setSelectedDayDetail(day)}
                              className={`py-1 px-0.5 text-center border-r border-slate-100 cursor-pointer transition-colors hover:bg-indigo-50/40 ${
                                isToday ? 'bg-indigo-50/30' : ''
                              }`}
                            >
                              {renderStatusBadge(day.status, day.statusLabel, true)}
                            </td>
                          );
                        })}
                      </tr>
                    ))}

                    {/* Coverage Summary Row */}
                    <tr className="bg-slate-50 font-semibold border-t-2 border-slate-300">
                      <td className="sticky left-0 bg-slate-50 z-10 py-2.5 px-3 border-r border-slate-200 text-slate-800">
                        Staff Coverage (Avail)
                      </td>
                      {data.dates.map((d) => {
                        const ds = data.dailySummaries[d];
                        const isUnder = ds?.isUnderstaffed;
                        return (
                          <td
                            key={d}
                            className={`py-2 px-0.5 text-center text-[10px] border-r border-slate-200 font-bold ${
                              isUnder ? 'bg-rose-100 text-rose-800' : 'text-emerald-700'
                            }`}
                            title={`Available: ${ds?.availableStaffCount || 0} / Total: ${
                              ds?.totalTeamMembers || 0
                            } (${ds?.coveragePercentage || 0}%)`}
                          >
                            {ds?.availableStaffCount || 0}
                          </td>
                        );
                      })}
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* B. WEEKLY VIEW */}
          {viewMode === 'weekly' && data && (
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200">
                      <th className="py-3 px-4 font-semibold text-slate-700 w-1/4">Team Member</th>
                      {data.dates.map((d) => {
                        const dayDate = new Date(d);
                        const isToday = d === data.today;
                        const ds = data.dailySummaries[d];
                        const understaffed = ds?.isUnderstaffed;

                        return (
                          <th
                            key={d}
                            className={`py-2.5 px-3 font-semibold border-r border-slate-100 text-center ${
                              isToday
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                : understaffed
                                ? 'bg-rose-50 text-rose-700'
                                : 'text-slate-700'
                            }`}
                          >
                            <div className="text-[11px] uppercase">
                              {dayDate.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })}
                            </div>
                            <div className="text-xs font-bold">{d.slice(5)}</div>
                            <div className="text-[10px] font-normal opacity-80 mt-0.5">
                              {ds?.availableStaffCount || 0} avail
                            </div>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredMembers.map((member) => (
                      <tr key={member.employeeId} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-3 px-4 border-r border-slate-100">
                          <div className="font-semibold text-slate-800">{member.employeeName}</div>
                          <div className="text-[11px] text-slate-500">
                            {member.employeeCode} • {member.designationName || 'Staff'}
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {member.defaultShiftName || 'Default Shift'}
                          </div>
                        </td>
                        {data.dates.map((d) => {
                          const day = member.days[d];
                          if (!day) return <td key={d} className="p-3 text-center">-</td>;

                          return (
                            <td
                              key={d}
                              onClick={() => setSelectedDayDetail(day)}
                              className="py-2.5 px-2 border-r border-slate-100 text-center cursor-pointer hover:bg-indigo-50/30 transition-colors"
                            >
                              <div className="flex flex-col items-center gap-1">
                                {renderStatusBadge(day.status, day.statusLabel, false)}
                                {day.startTime && (
                                  <span className="text-[10px] text-slate-500 font-mono">
                                    {day.startTime}-{day.endTime}
                                  </span>
                                )}
                                {day.inTime && (
                                  <span className="text-[10px] text-emerald-700 font-semibold">
                                    In: {day.inTime}
                                  </span>
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* C. DAILY VIEW */}
          {viewMode === 'daily' && data && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredMembers.map((member) => {
                  const targetDay = member.days[startDate];
                  if (!targetDay) return null;

                  return (
                    <div
                      key={member.employeeId}
                      onClick={() => setSelectedDayDetail(targetDay)}
                      className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs hover:shadow-xs hover:border-indigo-300 transition-all cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-bold text-slate-800">
                            {member.employeeName}
                          </h4>
                          <p className="text-xs text-slate-500">
                            {member.employeeCode} • {member.designationName || 'Staff'}
                          </p>
                        </div>
                        {renderStatusBadge(targetDay.status, targetDay.statusLabel, false)}
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-100 space-y-2 text-xs">
                        <div className="flex items-center justify-between text-slate-600">
                          <span className="flex items-center gap-1 text-slate-400">
                            <Clock className="w-3.5 h-3.5" /> Shift
                          </span>
                          <span className="font-medium text-slate-800">
                            {targetDay.shiftName || 'Not Scheduled'}{' '}
                            {targetDay.startTime ? `(${targetDay.startTime}-${targetDay.endTime})` : ''}
                          </span>
                        </div>

                        {targetDay.inTime && (
                          <div className="flex items-center justify-between text-slate-600">
                            <span className="flex items-center gap-1 text-slate-400">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Punches
                            </span>
                            <span className="font-semibold text-emerald-700">
                              In: {targetDay.inTime} {targetDay.outTime ? `| Out: ${targetDay.outTime}` : ''}
                            </span>
                          </div>
                        )}

                        {targetDay.leaveType && (
                          <div className="flex items-center justify-between text-amber-800 bg-amber-50 p-2 rounded-lg">
                            <span className="font-medium">Leave Type:</span>
                            <span className="font-semibold">
                              {targetDay.leaveType} ({targetDay.leaveStatus})
                            </span>
                          </div>
                        )}

                        {targetDay.holidayName && (
                          <div className="flex items-center justify-between text-purple-800 bg-purple-50 p-2 rounded-lg">
                            <span className="font-medium">Holiday:</span>
                            <span className="font-semibold">{targetDay.holidayName}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* D. LIST VIEW */}
          {viewMode === 'list' && data && (
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200">
                      <th className="py-3 px-4 font-semibold text-slate-700">Emp Code</th>
                      <th className="py-3 px-4 font-semibold text-slate-700">Team Member</th>
                      <th className="py-3 px-4 font-semibold text-slate-700">Designation</th>
                      <th className="py-3 px-4 font-semibold text-slate-700">Department</th>
                      <th className="py-3 px-4 font-semibold text-slate-700">Shift</th>
                      <th className="py-3 px-4 font-semibold text-slate-700">Today Status</th>
                      <th className="py-3 px-4 font-semibold text-slate-700">Punches</th>
                      <th className="py-3 px-4 font-semibold text-slate-700 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredMembers.map((member) => {
                      const day = member.days[data.today] || Object.values(member.days)[0];
                      return (
                        <tr
                          key={member.employeeId}
                          className="hover:bg-slate-50/60 transition-colors"
                        >
                          <td className="py-3 px-4 font-mono font-medium text-slate-600">
                            {member.employeeCode}
                          </td>
                          <td className="py-3 px-4 font-semibold text-slate-800">
                            {member.employeeName}
                          </td>
                          <td className="py-3 px-4 text-slate-600">
                            {member.designationName || '-'}
                          </td>
                          <td className="py-3 px-4 text-slate-600">
                            {member.departmentName || '-'}
                          </td>
                          <td className="py-3 px-4 text-slate-600">
                            {member.defaultShiftName || '-'}
                          </td>
                          <td className="py-3 px-4">
                            {day && renderStatusBadge(day.status, day.statusLabel, false)}
                          </td>
                          <td className="py-3 px-4 text-slate-600">
                            {day?.inTime ? (
                              <span className="font-mono text-emerald-700">
                                {day.inTime} - {day.outTime || '—'}
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            {day && (
                              <button
                                type="button"
                                onClick={() => setSelectedDayDetail(day)}
                                className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
                              >
                                Details
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* 5. Sanitized Employee Day Detail Modal (Strict Privacy: No CNIC, No Salary, No Bank) */}
      {selectedDayDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2">
                <CalendarDays className="w-5 h-5 text-indigo-600" />
                <h3 className="text-sm font-bold text-slate-800">Availability Schedule Detail</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDayDetail(null)}
                className="p-1 rounded-lg hover:bg-slate-200 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-4 text-xs">
              {/* Employee Summary Banner */}
              <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/80">
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="font-bold text-slate-800 text-sm">
                      {selectedDayDetail.employeeName}
                    </h4>
                    <p className="text-slate-500 text-[11px] mt-0.5">
                      Code: <strong className="font-mono">{selectedDayDetail.employeeCode}</strong>{' '}
                      • {selectedDayDetail.designationName || 'Staff Member'}
                    </p>
                  </div>
                  {renderStatusBadge(
                    selectedDayDetail.status,
                    selectedDayDetail.statusLabel,
                    false,
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 mt-3 pt-2.5 border-t border-slate-200 text-[11px] text-slate-600">
                  <div>
                    <span className="text-slate-400">Department:</span>{' '}
                    <strong>{selectedDayDetail.departmentName || '-'}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400">Section:</span>{' '}
                    <strong>{selectedDayDetail.sectionName || '-'}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400">Location:</span>{' '}
                    <strong>{selectedDayDetail.locationName || '-'}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400">Date:</span>{' '}
                    <strong>{selectedDayDetail.date}</strong>
                  </div>
                </div>
              </div>

              {/* Shift Information */}
              <div className="space-y-1.5">
                <div className="font-semibold text-slate-700 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-slate-400" /> Assigned Shift & Timings
                </div>
                <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 text-slate-700 space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Shift Name:</span>
                    <span className="font-semibold">
                      {selectedDayDetail.shiftName || 'Standard / General Shift'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Scheduled Hours:</span>
                    <span className="font-mono font-semibold">
                      {selectedDayDetail.startTime || '09:00'} -{' '}
                      {selectedDayDetail.endTime || '18:00'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Punch & Attendance Data */}
              <div className="space-y-1.5">
                <div className="font-semibold text-slate-700 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Attendance Ledger
                </div>
                <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 text-slate-700 space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-500">First Check-In:</span>
                    <span className="font-mono font-semibold text-emerald-700">
                      {selectedDayDetail.inTime || '—'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Last Check-Out:</span>
                    <span className="font-mono font-semibold text-slate-800">
                      {selectedDayDetail.outTime || '—'}
                    </span>
                  </div>
                  {selectedDayDetail.totalWorkHours !== null && (
                    <div className="flex justify-between pt-1 border-t border-slate-200">
                      <span className="text-slate-500">Total Work Hours:</span>
                      <span className="font-bold text-slate-800">
                        {selectedDayDetail.totalWorkHours} hrs
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Leave Info if present */}
              {selectedDayDetail.leaveType && (
                <div className="bg-amber-50 rounded-xl p-3 border border-amber-200 text-amber-900 space-y-1">
                  <div className="font-semibold flex items-center gap-1.5 text-amber-800">
                    <Calendar className="w-4 h-4" /> Leave Details
                  </div>
                  <div className="flex justify-between text-[11px] pt-1">
                    <span>Leave Type:</span>
                    <span className="font-semibold">{selectedDayDetail.leaveType}</span>
                  </div>
                  <div className="flex justify-between text-[11px]">
                    <span>Approval Status:</span>
                    <span className="font-semibold">{selectedDayDetail.leaveStatus}</span>
                  </div>
                  {selectedDayDetail.leaveDays && (
                    <div className="flex justify-between text-[11px]">
                      <span>Total Days:</span>
                      <span className="font-semibold">{selectedDayDetail.leaveDays} day(s)</span>
                    </div>
                  )}
                </div>
              )}

              {/* Holiday Info if present */}
              {selectedDayDetail.holidayName && (
                <div className="bg-purple-50 rounded-xl p-3 border border-purple-200 text-purple-900 space-y-1">
                  <div className="font-semibold flex items-center gap-1.5 text-purple-800">
                    <Sparkles className="w-4 h-4" /> Public Holiday
                  </div>
                  <div className="text-[11px] pt-1 font-semibold">
                    {selectedDayDetail.holidayName}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedDayDetail(null)}
                className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-slate-200 text-slate-700 hover:bg-slate-300 transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. Threshold Configuration Modal */}
      {isThresholdModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <form onSubmit={handleSaveThreshold}>
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
                <div className="flex items-center gap-2">
                  <Settings className="w-5 h-5 text-indigo-600" />
                  <h3 className="text-sm font-bold text-slate-800">
                    Configure Staffing Coverage Threshold
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsThresholdModalOpen(false)}
                  className="p-1 rounded-lg hover:bg-slate-200 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs">
                <p className="text-slate-500 text-[11px]">
                  Define the minimum required team members to maintain continuous operational
                  coverage. A visual understaffing warning triggers when available staff falls below
                  this threshold.
                </p>

                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 block">
                    Minimum Staff Count (Members)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={thresholdCount}
                    onChange={(e) => setThresholdCount(parseInt(e.target.value, 10) || 1)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 font-semibold text-slate-800"
                  />
                  <span className="text-[10px] text-slate-400">
                    Minimum absolute number of on-duty staff required per shift/day.
                  </span>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 block">
                    Minimum Staffing Percentage (%)
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min="10"
                      max="100"
                      step="5"
                      value={thresholdPct}
                      onChange={(e) => setThresholdPct(parseInt(e.target.value, 10))}
                      className="w-full accent-indigo-600 cursor-pointer"
                    />
                    <span className="font-bold text-sm text-indigo-600 w-12 text-right">
                      {thresholdPct}%
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400">
                    Ratio of active team required to avoid understaffing alerts.
                  </span>
                </div>

                <div className="pt-2">
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={thresholdAlertEnabled}
                      onChange={(e) => setThresholdAlertEnabled(e.target.checked)}
                      className="w-4 h-4 rounded-md text-indigo-600 focus:ring-indigo-500 border-slate-300"
                    />
                    <span className="font-semibold text-slate-800 text-xs">
                      Enable Visual Understaffing Warnings
                    </span>
                  </label>
                </div>
              </div>

              <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsThresholdModalOpen(false)}
                  className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-slate-200 text-slate-700 hover:bg-slate-300 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingThreshold}
                  className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition-colors cursor-pointer shadow-2xs disabled:opacity-50"
                >
                  {savingThreshold ? 'Saving...' : 'Save Settings'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
