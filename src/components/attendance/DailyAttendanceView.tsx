import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { DailyAttendanceRecord } from '../../types/attendance.ts';
import { Modal } from '../common/Modal.tsx';
import {
  Calendar,
  Clock,
  Filter,
  Search,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  User,
  Building2,
  SlidersHorizontal,
  Download,
  Eye,
  Plus,
  Printer,
} from 'lucide-react';
import { CrystalDailyAttendanceView } from '../reports/CrystalDailyAttendanceView.tsx';
import { CrystalMonthlyMusterRollView } from '../reports/CrystalMonthlyMusterRollView.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface Props {
  onNavigateSubView?: (sub: any) => void;
}

export const DailyAttendanceView: React.FC<Props> = ({ onNavigateSubView }) => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [records, setRecords] = useState<DailyAttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [restDayFilter, setRestDayFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRecord, setSelectedRecord] = useState<DailyAttendanceRecord | null>(null);
  const [overrideStatus, setOverrideStatus] = useState<string>('ABSENT');
  const [overrideReason, setOverrideReason] = useState<string>('');
  const [overrideSaving, setOverrideSaving] = useState<boolean>(false);
  const [overrideError, setOverrideError] = useState<string | null>(null);
  const [overrideSuccess, setOverrideSuccess] = useState<string | null>(null);
  const [showCrystalView, setShowCrystalView] = useState(false);
  const [showMusterView, setShowMusterView] = useState(false);

  // Recalculate Modal
  const [recalculatingId, setRecalculatingId] = useState<string | null>(null);
  const [syncingAll, setSyncingAll] = useState(false);

  const handleSyncAllToday = async () => {
    if (!selectedCompany) return;
    try {
      setSyncingAll(true);
      await authFetch('/api/attendance/batch-process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompany.id,
          dateFrom: selectedDate,
          dateTo: selectedDate,
        }),
      });
      await fetchRecords();
    } catch (e) {
      console.error(e);
    } finally {
      setSyncingAll(false);
    }
  };
  const [isRegularizeModalOpen, setIsRegularizeModalOpen] = useState(false);
  const [targetRegRecord, setTargetRegRecord] = useState<DailyAttendanceRecord | null>(null);
  const [regType, setRegType] = useState('MISSING_IN');
  const [regIn, setRegIn] = useState('09:00');
  const [regOut, setRegOut] = useState('18:00');
  const [regReason, setRegReason] = useState('');
  const [regSubmitting, setRegSubmitting] = useState(false);

  const fetchRecords = async () => {
    try {
      setLoading(true);
      const compParam = selectedCompany ? `companyId=${selectedCompany.id}&` : '';
      const statusParam = statusFilter !== 'ALL' ? `status=${statusFilter}&` : '';
      const dayParam = restDayFilter !== 'ALL' ? `weeklyOffDay=${restDayFilter}&` : '';
      const res = await authFetch(`/api/attendance/daily?${compParam}${statusParam}${dayParam}date=${selectedDate}`);
      if (res.ok) {
        const data = await res.json();
        setRecords(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Error fetching daily attendance:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, [selectedCompany, selectedDate, statusFilter, restDayFilter]);

  const handleRecalculate = async (employeeId: string, attendanceDate: string) => {
    try {
      setRecalculatingId(employeeId);
      const res = await authFetch('/api/attendance/daily/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ employeeId, attendanceDate }),
      });
      if (res.ok) {
        await fetchRecords();
      }
    } catch (err) {
      console.error('Error reprocessing attendance:', err);
    } finally {
      setRecalculatingId(null);
    }
  };

  const handleOpenRecordDetail = (rec: DailyAttendanceRecord) => {
    setSelectedRecord(rec);
    const cur = String(rec.attendanceStatus || '').toUpperCase();
    setOverrideStatus(
      cur === 'WEEKLY_OFF' || cur === 'HOLIDAY' || cur === 'SCHEDULED' ? 'ABSENT' : cur || 'ABSENT'
    );
    setOverrideReason('');
    setOverrideError(null);
    setOverrideSuccess(null);
  };

  const handleManualStatusOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRecord || overrideSaving) return;
    try {
      setOverrideSaving(true);
      setOverrideError(null);
      setOverrideSuccess(null);
      const res = await authFetch('/api/attendance/daily/manual-status', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId: selectedRecord.employeeId,
          attendanceDate: selectedRecord.attendanceDate,
          attendanceStatus: overrideStatus,
          reason: overrideReason.trim() || `Manual HR override to ${overrideStatus}`,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setOverrideError(data.error || 'Failed to update attendance status.');
        return;
      }
      setOverrideSuccess(data.message || `Updated to ${overrideStatus}.`);
      setSelectedRecord({
        ...selectedRecord,
        attendanceStatus: overrideStatus as DailyAttendanceRecord['attendanceStatus'],
        attendanceSource: 'MANUAL',
        remarks: overrideReason.trim() || `Manual HR override to ${overrideStatus}`,
      });
      await fetchRecords();
    } catch (err: any) {
      setOverrideError(err?.message || 'Network error updating status.');
    } finally {
      setOverrideSaving(false);
    }
  };

  const handleOpenRegularize = (rec: DailyAttendanceRecord) => {
    setTargetRegRecord(rec);
    setRegIn(rec.actualIn || rec.scheduledIn || '09:00');
    setRegOut(rec.actualOut || rec.scheduledOut || '18:00');
    setRegReason('');
    setIsRegularizeModalOpen(true);
  };

  const handleSubmitRegularization = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetRegRecord || !regReason.trim()) return;

    try {
      setRegSubmitting(true);
      const res = await authFetch('/api/attendance/regularizations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId: targetRegRecord.employeeId,
          attendanceDate: targetRegRecord.attendanceDate,
          regularizationType: regType,
          requestedIn: regIn,
          requestedOut: regOut,
          reason: regReason.trim(),
        }),
      });

      if (res.ok) {
        setIsRegularizeModalOpen(false);
        await fetchRecords();
      }
    } catch (err) {
      console.error('Error submitting regularization:', err);
    } finally {
      setRegSubmitting(false);
    }
  };

  const filtered = records.filter(
    (r) =>
      r.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.employeeCode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.departmentName?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getStatusBadge = (status: string, rec?: DailyAttendanceRecord) => {
    switch (status) {
      case 'PRESENT':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">PRESENT</span>;
      case 'LATE':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">LATE</span>;
      case 'HALF_DAY':
        return (
          <div className="inline-flex flex-col items-start gap-0.5">
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200">HALF DAY</span>
            {rec && (
              <span className={`text-[9px] font-bold ${rec.isLeave ? 'text-blue-700' : 'text-rose-700'}`}>
                {rec.isLeave ? `0.5d Leave (${rec.leaveTypeCode || rec.leaveTypeName || 'Paid'})` : '0.5d Absent'}
              </span>
            )}
          </div>
        );
      case 'ABSENT':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">ABSENT</span>;
      case 'ON_LEAVE':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">ON LEAVE</span>;
      case 'HOLIDAY':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-100 text-cyan-800 border border-cyan-200">HOLIDAY</span>;
      case 'WEEKLY_OFF':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">WEEKLY OFF</span>;
      case 'OFF_DAY_WORKED':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-100 text-teal-800 border border-teal-200">OFF-DAY WORKED</span>;
      case 'HOLIDAY_WORKED':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">HOLIDAY WORKED</span>;
      case 'MISSING_PUNCH':
      case 'INCOMPLETE':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-100 text-orange-800 border border-orange-200">MISSING PUNCH</span>;
      default:
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">{status}</span>;
    }
  };

  const getSourceBadge = (source: string) => {
    switch (source) {
      case 'BIOMETRIC':
      case 'DEVICE':
        return <span className="text-[10px] font-medium text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded">Biometric</span>;
      case 'MOBILE':
        return <span className="text-[10px] font-medium text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">Mobile GPS</span>;
      case 'WEB':
        return <span className="text-[10px] font-medium text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">Web Portal</span>;
      case 'MANUAL':
        return <span className="text-[10px] font-medium text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">Manual</span>;
      default:
        return <span className="text-[10px] font-medium text-slate-500 bg-slate-50 px-1.5 py-0.5 rounded">{source}</span>;
    }
  };

  const exportCSV = () => {
    const headers = [
      'Date',
      'Employee Code',
      'Employee Name',
      'Department',
      'Shift',
      'Scheduled In',
      'Scheduled Out',
      'Actual In',
      'Actual Out',
      'Worked Hours',
      'Normal Hours',
      'Overtime Hours',
      'Late (Mins)',
      'Early Leave (Mins)',
      'Short Hours',
      'Status',
      'Source',
    ];
    const rows = filtered.map((r) => [
      r.attendanceDate,
      `"${r.employeeCode || ''}"`,
      `"${r.employeeName || ''}"`,
      `"${r.departmentName || ''}"`,
      `"${r.shiftName || ''}"`,
      r.scheduledIn || '—',
      r.scheduledOut || '—',
      r.actualIn || '—',
      r.actualOut || '—',
      r.workedHours || '0.00',
      r.normalHours || '0.00',
      r.overtimeHours || '0.00',
      r.lateMinutes || 0,
      r.earlyDepartureMinutes || 0,
      r.shortHours || '0.00',
      r.attendanceStatus,
      r.attendanceSource,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Daily_Attendance_${selectedDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (showCrystalView) {
    return (
      <CrystalDailyAttendanceView
        initialDate={selectedDate}
        onBack={() => setShowCrystalView(false)}
      />
    );
  }

  if (showMusterView) {
    return (
      <CrystalMonthlyMusterRollView
        initialMonth={selectedDate.slice(0, 7)}
        onBack={() => setShowMusterView(false)}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Header Controls */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div>
          <h2 className="text-base font-bold text-slate-800">Daily Attendance Ledger (Layer 3)</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Authoritative processed daily attendance result per employee. Source of truth for Leave, Payroll & Overtime.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-3 py-1.5 bg-slate-50 text-slate-800 border border-slate-300 rounded-lg text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />

          <button
            onClick={() => setShowCrystalView(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg shadow-xs transition-colors cursor-pointer"
            title="Open Crystal Reports Printable A4 Ledger with Institutional Sign-off Bands"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Crystal A4 Ledger</span>
          </button>

          <button
            onClick={() => setShowMusterView(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg shadow-xs transition-colors cursor-pointer"
            title="Open Crystal Reports Monthly Muster Roll (Form HR-ATT-02)"
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Monthly Muster</span>
          </button>

          <button
            onClick={handleSyncAllToday}
            disabled={syncingAll}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            title="Recalculate attendance ledger for all active employees for this date"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingAll ? 'animate-spin' : ''}`} />
            <span>{syncingAll ? 'Calculating...' : 'Sync Day'}</span>
          </button>

          <button
            onClick={exportCSV}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium rounded-lg transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row gap-3 items-center justify-between">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search employee, ID, department..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
          <select
            value={restDayFilter}
            onChange={(e) => setRestDayFilter(e.target.value)}
            className="px-2 py-1 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 focus:outline-none focus:ring-1 focus:ring-indigo-500 shadow-xs"
            title="Filter by Scheduled Weekly Off Day"
          >
            <option value="ALL">All Days</option>
            <option value="Sunday">Sunday</option>
            <option value="Monday">Monday</option>
            <option value="Tuesday">Tuesday</option>
            <option value="Wednesday">Wednesday</option>
            <option value="Thursday">Thursday</option>
            <option value="Friday">Friday</option>
            <option value="Saturday">Saturday</option>
          </select>

          {['ALL', 'PRESENT', 'LATE', 'HALF_DAY', 'ABSENT', 'ON_LEAVE', 'WEEKLY_OFF', 'OFF_DAY_WORKED', 'MISSING_PUNCH'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                statusFilter === st
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {formatStatusLabel(st)}
            </button>
          ))}
        </div>
      </div>

      {/* Table Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-3">Shift</th>
                <th className="py-3 px-3">Scheduled</th>
                <th className="py-3 px-3">Actual In / Out</th>
                <th className="py-3 px-3">Worked / Norm</th>
                <th className="py-3 px-3">OT (Hrs)</th>
                <th className="py-3 px-3">Late / Early</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3">Source</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw className="w-5 h-5 animate-spin text-indigo-500" />
                      <span>Loading attendance records...</span>
                    </div>
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-400">
                    <Calendar className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="font-medium text-slate-600">
                      {searchTerm ? `No attendance records matching "${searchTerm}"` : 'No attendance records found for this date and filter.'}
                    </p>
                    {searchTerm && (
                      <div className="mt-2 text-xs text-slate-400 max-w-md mx-auto">
                        <span>If this employee was newly onboarded, click "Sync Day" to initialize scheduled attendance for this date.</span>
                        <div className="mt-3">
                          <button
                            onClick={handleSyncAllToday}
                            disabled={syncingAll}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold shadow-xs cursor-pointer disabled:opacity-50"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${syncingAll ? 'animate-spin' : ''}`} />
                            <span>{syncingAll ? 'Calculating...' : 'Sync Day Now'}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </td>
                </tr>
              ) : (
                filtered.map((record) => (
                  <tr key={record.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{record.employeeName}</div>
                      <div className="text-[11px] text-slate-400">
                        {record.employeeCode} • {record.departmentName || 'General'}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium text-slate-800">{record.shiftName || 'General'}</span>
                        {record.weeklyOffSource && record.weeklyOffSource !== 'NONE' && (
                          <span className="text-[9px] px-1 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold border border-slate-200" title={`Precedence Source: ${record.weeklyOffSource}`}>
                            {record.weeklyOffSource}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400">{record.scheduledIn} - {record.scheduledOut}</div>
                    </td>
                    <td className="py-3 px-3 text-slate-600 font-mono text-[11px]">
                      {record.scheduledIn || '—'} → {record.scheduledOut || '—'}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-mono text-[11px] font-semibold text-slate-800 flex items-center gap-1">
                        <span>{record.actualIn || '—'} → {record.actualOut || '—'}</span>
                        {(record.remarks?.toLowerCase().includes('overnight') ||
                          (record.firstPunchIn && record.lastPunchOut && new Date(record.lastPunchOut).getUTCDate() !== new Date(record.firstPunchIn).getUTCDate())) && (
                          <span className="text-[9px] px-1 py-0.2 bg-purple-50 text-purple-700 font-sans font-bold rounded border border-purple-200" title="Overnight night shift check-out">
                            +1D
                          </span>
                        )}
                      </div>
                      {record.isRegularized && (
                        <span className="text-[9px] text-indigo-600 font-medium bg-indigo-50 px-1 rounded">Regularized</span>
                      )}
                    </td>
                    <td className="py-3 px-3 font-mono">
                      <span className="font-semibold text-slate-900">{record.workedHours}h</span>
                      <span className="text-slate-400 text-[10px]"> / {record.normalHours}h</span>
                    </td>
                    <td className="py-3 px-3 font-mono">
                      {Number(record.overtimeHours) > 0 ? (
                        <span className="font-bold text-emerald-600">+{record.overtimeHours}h</span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      {record.lateMinutes > 0 && (
                        <div className="text-amber-600 font-medium text-[11px]">Late: {record.lateMinutes}m</div>
                      )}
                      {record.earlyDepartureMinutes > 0 && (
                        <div className="text-rose-600 font-medium text-[11px]">Early: {record.earlyDepartureMinutes}m</div>
                      )}
                      {record.lateMinutes === 0 && record.earlyDepartureMinutes === 0 && (
                        <span className="text-slate-400 text-[11px]">—</span>
                      )}
                    </td>
                    <td className="py-3 px-3">{getStatusBadge(record.attendanceStatus, record)}</td>
                    <td className="py-3 px-3">{getSourceBadge(record.attendanceSource)}</td>
                    <td className="py-3 px-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => handleOpenRecordDetail(record)}
                          title="View Details"
                          className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>

                        <button
                          onClick={() => handleOpenRegularize(record)}
                          title="Request Regularization"
                          className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                        </button>

                        <button
                          onClick={() => handleRecalculate(record.employeeId, record.attendanceDate)}
                          disabled={recalculatingId === record.employeeId}
                          title="Recalculate Day"
                          className="p-1.5 text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${recalculatingId === record.employeeId ? 'animate-spin' : ''}`} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Detail Modal */}
      {selectedRecord && (
        <Modal
          isOpen={!!selectedRecord}
          onClose={() => setSelectedRecord(null)}
          title={`Attendance Record: ${selectedRecord.employeeName}`}
          maxWidth="lg"
        >
          <div className="space-y-4 text-xs text-slate-700">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
              <div>
                <span className="text-[10px] text-slate-400 block uppercase font-bold">Employee Code</span>
                <span className="font-semibold text-slate-900">{selectedRecord.employeeCode}</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block uppercase font-bold">Date</span>
                <span className="font-semibold text-slate-900">{formatDate(selectedRecord.attendanceDate)}</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block uppercase font-bold">Status</span>
                <div className="mt-0.5">{getStatusBadge(selectedRecord.attendanceStatus, selectedRecord)}</div>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block uppercase font-bold">Source</span>
                <div className="mt-0.5">{getSourceBadge(selectedRecord.attendanceSource)}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-2">
                <span className="text-xs font-bold text-slate-800 block border-b border-slate-100 pb-1">Scheduled Timing</span>
                <div className="flex justify-between">
                  <span className="text-slate-500">Shift Name:</span>
                  <span className="font-semibold">{selectedRecord.shiftName || 'General'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Scheduled In:</span>
                  <span className="font-mono font-semibold">{selectedRecord.scheduledIn || '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Scheduled Out:</span>
                  <span className="font-mono font-semibold">{selectedRecord.scheduledOut || '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Scheduled Hours:</span>
                  <span className="font-mono font-semibold">{selectedRecord.scheduledHours}h</span>
                </div>
                {selectedRecord.weeklyOffSource && selectedRecord.weeklyOffSource !== 'NONE' && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Weekly Off Source:</span>
                    <span className="font-semibold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded text-[11px] border border-indigo-200">
                      {selectedRecord.weeklyOffSource}
                    </span>
                  </div>
                )}
              </div>

              <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-2">
                <span className="text-xs font-bold text-slate-800 block border-b border-slate-100 pb-1">Actual Worked Times</span>
                <div className="flex justify-between">
                  <span className="text-slate-500">Actual In:</span>
                  <span className="font-mono font-semibold text-indigo-700">{selectedRecord.actualIn || '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Actual Out:</span>
                  <span className="font-mono font-semibold text-indigo-700">{selectedRecord.actualOut || '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Worked:</span>
                  <span className="font-mono font-bold text-slate-900">{selectedRecord.workedHours}h</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Normal / OT:</span>
                  <span className="font-mono">{selectedRecord.normalHours}h / {selectedRecord.overtimeHours}h</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-center">
                <span className="text-[10px] text-amber-700 block font-bold uppercase">Late Arrival</span>
                <span className="text-sm font-bold text-amber-900">{selectedRecord.lateMinutes} mins</span>
              </div>
              <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-center">
                <span className="text-[10px] text-rose-700 block font-bold uppercase">Early Leave</span>
                <span className="text-sm font-bold text-rose-900">{selectedRecord.earlyDepartureMinutes} mins</span>
              </div>
              <div className="p-2.5 bg-purple-50 border border-purple-200 rounded-lg text-center">
                <span className="text-[10px] text-purple-700 block font-bold uppercase">Short Hours</span>
                <span className="text-sm font-bold text-purple-900">{selectedRecord.shortHours} hrs</span>
              </div>
            </div>

            {selectedRecord.remarks && (
              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                <span className="text-[10px] text-slate-400 block font-bold uppercase mb-0.5">Remarks / Audit Note</span>
                <p className="text-slate-700">{selectedRecord.remarks}</p>
              </div>
            )}

            <form
              onSubmit={handleManualStatusOverride}
              className="p-3.5 bg-indigo-50/50 rounded-xl border border-indigo-200 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900">Manual HR Status Override</span>
                <span className="text-[10px] font-semibold text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded-full">
                  Overrides Holiday / Weekly Off / Auto Status
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                    Set Day Status
                  </label>
                  <select
                    value={overrideStatus}
                    onChange={(e) => setOverrideStatus(e.target.value)}
                    className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  >
                    <option value="ABSENT">ABSENT (Mark Absent / Unpaid)</option>
                    <option value="NOT_SCHEDULED">NOT SCHEDULED (Exclude Post-LWD / Pre-Join)</option>
                    <option value="PRESENT">PRESENT (Mark Full Day Present)</option>
                    <option value="HALF_DAY">HALF DAY</option>
                    <option value="WEEKLY_OFF">WEEKLY OFF (Paid Rest Day)</option>
                    <option value="HOLIDAY">HOLIDAY (Public Holiday)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                    Reason / Audit Note
                  </label>
                  <input
                    type="text"
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    placeholder="e.g., Holiday not payable after exit"
                    className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {overrideError && (
                <div className="flex items-center gap-2 p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-medium">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{overrideError}</span>
                </div>
              )}

              {overrideSuccess && (
                <div className="flex items-center gap-2 p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{overrideSuccess}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSelectedRecord(null)}
                  className="px-4 py-2 bg-white border border-slate-300 text-slate-700 rounded-lg font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={overrideSaving}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {overrideSaving ? 'Saving...' : 'Apply Status Override'}
                </button>
              </div>
            </form>
          </div>
        </Modal>
      )}

      {/* Regularize Modal */}
      {isRegularizeModalOpen && targetRegRecord && (
        <Modal
          isOpen={isRegularizeModalOpen}
          onClose={() => setIsRegularizeModalOpen(false)}
          title={`Regularize Attendance: ${targetRegRecord.employeeName}`}
          maxWidth="md"
        >
          <form onSubmit={handleSubmitRegularization} className="space-y-4 text-xs text-slate-700">
            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
              <div className="flex justify-between mb-1">
                <span className="text-slate-500">Date:</span>
                <span className="font-semibold text-slate-900">{formatDate(targetRegRecord.attendanceDate)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Current In/Out:</span>
                <span className="font-mono">{targetRegRecord.actualIn || '—'} → {targetRegRecord.actualOut || '—'}</span>
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Regularization Reason Type</label>
              <select
                value={regType}
                onChange={(e) => setRegType(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value="MISSING_IN">Missing Check-In</option>
                <option value="MISSING_OUT">Missing Check-Out</option>
                <option value="WRONG_PUNCH">Wrong Punch Time</option>
                <option value="MANUAL_ATTENDANCE">Manual Attendance</option>
                <option value="OFFICIAL_DUTY">Official Duty (OD)</option>
                <option value="FIELD_VISIT">Approved Field Visit</option>
                <option value="EXCUSED_LATE">Excused Late Coming</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Requested IN</label>
                <input
                  type="time"
                  value={regIn}
                  onChange={(e) => setRegIn(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                  required
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Requested OUT</label>
                <input
                  type="time"
                  value={regOut}
                  onChange={(e) => setRegOut(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Justification / Reason <span className="text-rose-500">*</span></label>
              <textarea
                value={regReason}
                onChange={(e) => setRegReason(e.target.value)}
                placeholder="Explain the reason for regularization..."
                rows={3}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                required
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsRegularizeModalOpen(false)}
                className="px-4 py-2 bg-slate-100 text-slate-700 rounded-lg font-semibold hover:bg-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={regSubmitting}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold transition-colors disabled:opacity-50 cursor-pointer"
              >
                {regSubmitting ? 'Submitting...' : 'Submit Regularization'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
