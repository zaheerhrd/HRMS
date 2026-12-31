import React, { useState, useEffect } from 'react';
import { useMss } from './MssContext.tsx';
import {
  Clock,
  Calendar,
  Search,
  Filter,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  FileCheck,
  TrendingUp,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const MssTeamAttendanceSubView: React.FC = () => {
  const { mssFetch, activeManagerId, setActiveSubView } = useMss();
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'daily' | 'monthly'>('daily');
  const [monthlyRecords, setMonthlyRecords] = useState<any[]>([]);
  const [selectedMonth, setSelectedMonth] = useState<string>(new Date().toISOString().slice(0, 7));

  const fetchAttendance = async () => {
    try {
      setLoading(true);
      if (viewMode === 'daily') {
        const params = new URLSearchParams({ date: selectedDate });
        if (statusFilter) params.append('status', statusFilter);
        if (search) params.append('search', search);

        const res = await mssFetch(`/api/mss/attendance?${params.toString()}`);
        if (res.ok) {
          setRecords(await res.json());
        }
      } else {
        const res = await mssFetch(`/api/mss/attendance/monthly?month=${selectedMonth}`);
        if (res.ok) {
          const d = await res.json();
          setMonthlyRecords(d.records || []);
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAttendance();
  }, [activeManagerId, selectedDate, statusFilter, viewMode, selectedMonth]);

  const presentCount = records.filter((r) => ['PRESENT', 'LATE', 'HALF_DAY'].includes(r.status)).length;
  const lateCount = records.filter((r) => r.lateMinutes && r.lateMinutes > 0).length;
  const absentCount = records.filter((r) => ['ABSENT', 'UNEXCUSED_ABSENCE'].includes(r.status)).length;
  const leaveCount = records.filter((r) => ['ON_LEAVE', 'HALF_DAY_LEAVE'].includes(r.status)).length;
  const missingPunchCount = records.filter((r) => r.isMissingPunch).length;

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Clock className="w-5 h-5 text-indigo-600" />
              <span>Team Attendance & Exception Monitoring</span>
            </h2>
            <p className="text-xs text-slate-500">
              Biometric check-ins, scheduled shifts vs actual punches for your authorized team
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setViewMode('daily')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition-all ${
                viewMode === 'daily'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Daily Roster
            </button>
            <button
              type="button"
              onClick={() => setViewMode('monthly')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition-all ${
                viewMode === 'monthly'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Monthly Summary
            </button>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
          {viewMode === 'daily' ? (
            <div>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 bg-white"
              />
            </div>
          ) : (
            <div>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 bg-white"
              />
            </div>
          )}

          {viewMode === 'daily' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 bg-white"
            >
              <option value="">All Punch Statuses</option>
              <option value="PRESENT">Present</option>
              <option value="LATE">Late Arrival</option>
              <option value="ABSENT">Absent</option>
              <option value="ON_LEAVE">On Leave</option>
              <option value="WEEKLY_OFF">Weekly Off</option>
            </select>
          )}

          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search team members in attendance..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 bg-white"
            />
          </div>

          <button
            type="button"
            onClick={fetchAttendance}
            className="px-3 py-1.5 text-xs font-semibold bg-slate-800 text-white rounded-xl hover:bg-slate-900 transition-colors flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Summary KPI Pills */}
      {viewMode === 'daily' && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 flex items-center justify-between">
            <div>
              <span className="text-[11px] text-slate-500 block">Present</span>
              <span className="text-xl font-bold text-emerald-600">{presentCount}</span>
            </div>
            <CheckCircle2 className="w-6 h-6 text-emerald-500/30" />
          </div>
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 flex items-center justify-between">
            <div>
              <span className="text-[11px] text-slate-500 block">Late Arrivals</span>
              <span className="text-xl font-bold text-amber-600">{lateCount}</span>
            </div>
            <Clock className="w-6 h-6 text-amber-500/30" />
          </div>
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 flex items-center justify-between">
            <div>
              <span className="text-[11px] text-slate-500 block">Absent</span>
              <span className="text-xl font-bold text-rose-600">{absentCount}</span>
            </div>
            <XCircle className="w-6 h-6 text-rose-500/30" />
          </div>
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 flex items-center justify-between">
            <div>
              <span className="text-[11px] text-slate-500 block">On Leave</span>
              <span className="text-xl font-bold text-indigo-600">{leaveCount}</span>
            </div>
            <Calendar className="w-6 h-6 text-indigo-500/30" />
          </div>
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 flex items-center justify-between">
            <div>
              <span className="text-[11px] text-slate-500 block">Missing Punch</span>
              <span className="text-xl font-bold text-purple-600">{missingPunchCount}</span>
            </div>
            <AlertTriangle className="w-6 h-6 text-purple-500/30" />
          </div>
        </div>
      )}

      {/* Main Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400 text-xs flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-indigo-600" />
            <span>Processing team attendance records...</span>
          </div>
        ) : viewMode === 'daily' ? (
          records.length === 0 ? (
            <div className="p-12 text-center text-slate-400 text-xs">
              No team attendance records found for {selectedDate}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase tracking-wider text-[10px] font-bold">
                    <th className="py-3 px-4">Employee</th>
                    <th className="py-3 px-4">Shift & Scheduled</th>
                    <th className="py-3 px-4">First IN</th>
                    <th className="py-3 px-4">Last OUT</th>
                    <th className="py-3 px-4">Worked Hrs</th>
                    <th className="py-3 px-4">Late / Early</th>
                    <th className="py-3 px-4">OT (Mins)</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Exception</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {records.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{r.fullName}</div>
                        <div className="text-[11px] text-slate-400 font-mono">{r.employeeCode}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-800">{r.shiftName || 'Standard'}</div>
                        <div className="text-[11px] text-slate-400 font-mono">
                          {r.shiftStartTime || '09:00'} - {r.shiftEndTime || '18:00'}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono font-medium text-slate-800">
                        {r.firstIn || '—'}
                      </td>
                      <td className="py-3 px-4 font-mono font-medium text-slate-800">
                        {r.lastOut || '—'}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-700">
                        {r.workedHours || '0.00'}
                      </td>
                      <td className="py-3 px-4 font-mono">
                        {r.lateMinutes && r.lateMinutes > 0 ? (
                          <span className="text-amber-600 font-semibold">+{r.lateMinutes}m Late</span>
                        ) : (
                          <span className="text-slate-400">On Time</span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-700">
                        {r.overtimeMinutes && r.overtimeMinutes > 0 ? (
                          <span className="text-indigo-600 font-bold">{r.overtimeMinutes} m</span>
                        ) : (
                          '0'
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            r.status === 'PRESENT'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : r.status === 'LATE'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : r.status === 'ON_LEAVE'
                              ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}
                        >
                          {formatStatusLabel(r.status)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {r.isMissingPunch ? (
                          <button
                            type="button"
                            onClick={() => setActiveSubView('regularizations')}
                            className="px-2 py-1 text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200 rounded-lg hover:bg-purple-100 transition-colors inline-flex items-center gap-1"
                          >
                            <AlertTriangle className="w-3 h-3" />
                            <span>Missing Punch</span>
                          </button>
                        ) : (
                          <span className="text-slate-300 text-[11px]">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : (
          /* Monthly Summary View */
          <div className="p-5 space-y-4">
            <p className="text-xs text-slate-500">
              Aggregated team attendance trends for month {selectedMonth}:
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase tracking-wider text-[10px] font-bold">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Employee</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">In / Out</th>
                    <th className="py-3 px-4">Worked Hrs</th>
                    <th className="py-3 px-4">Late Mins</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {monthlyRecords.slice(0, 100).map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-4 font-mono text-slate-600">{formatDate(m.attendanceDate)}</td>
                      <td className="py-2.5 px-4 font-semibold text-slate-800">{m.fullName}</td>
                      <td className="py-2.5 px-4">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                          {formatStatusLabel(m.status)}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-500">
                        {m.firstIn || '—'} / {m.lastOut || '—'}
                      </td>
                      <td className="py-2.5 px-4 font-mono">{m.workedHours || '0.00'}</td>
                      <td className="py-2.5 px-4 font-mono text-amber-600">{m.lateMinutes || 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
