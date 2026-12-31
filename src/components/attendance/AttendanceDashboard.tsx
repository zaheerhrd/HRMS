import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { AttendanceStats, DailyAttendanceRecord } from '../../types/attendance.ts';
import { WebPunchModal } from './WebPunchModal.tsx';
import {
  Clock,
  Users,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  ShieldCheck,
  TrendingUp,
  FileCheck2,
  MapPin,
  Fingerprint,
  Sparkles,
  ChevronRight,
  Search,
  Filter,
} from 'lucide-react';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface Props {
  onNavigateSubView: (sub: any) => void;
}

export const AttendanceDashboard: React.FC<Props> = ({ onNavigateSubView }) => {
  const { authFetch } = useAuth();
  const { activeCompany } = useCompany();

  const [stats, setStats] = useState<AttendanceStats | null>(null);
  const [recentRecords, setRecentRecords] = useState<DailyAttendanceRecord[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [loading, setLoading] = useState(true);
  const [isPunchModalOpen, setIsPunchModalOpen] = useState(false);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const q = activeCompany ? `companyId=${activeCompany.id}&` : '';
      const [statsRes, dailyRes] = await Promise.all([
        authFetch(`/api/attendance/stats?${q}date=${selectedDate}`),
        authFetch(`/api/attendance/daily?${q}date=${selectedDate}`),
      ]);

      if (statsRes.ok) setStats(await statsRes.json());
      if (dailyRes.ok) setRecentRecords(await dailyRes.json());
    } catch (err) {
      console.error('Error loading attendance dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [activeCompany, selectedDate]);

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-linear-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-2xl p-6 text-white shadow-md border border-slate-800 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 uppercase tracking-wider">
              Core Attendance Module
            </span>
            <span className="text-xs text-slate-400">Raw Punches → Processing Engine → Daily Ledger</span>
          </div>
          <h2 className="text-xl font-bold mt-1 text-white">Attendance & Time Management</h2>
          <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
            Multi-source attendance processing (Biometric, Mobile GPS Geofenced, Web, and Manual). Calculates
            exact worked hours, shifts, late arrival thresholds, early leaves, short hours, overtime, and off-day working.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-3 py-1.5 bg-slate-800 text-white border border-slate-700 rounded-xl text-xs font-semibold focus:outline-none"
          />

          <button
            type="button"
            onClick={() => setIsPunchModalOpen(true)}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold flex items-center gap-2 shadow-sm transition-all hover:shadow-indigo-500/20"
          >
            <Clock className="w-4 h-4" />
            <span>Record Punch</span>
          </button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <div
          onClick={() => onNavigateSubView('daily')}
          className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs cursor-pointer hover:border-emerald-300 transition-colors"
        >
          <div className="flex justify-between items-start">
            <span className="text-[11px] font-semibold text-slate-500">Present</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-bold text-emerald-700 mt-2">
            {loading ? '...' : stats?.presentToday ?? 0}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            Total Staff: {stats?.totalActiveEmployees ?? 0}
          </div>
        </div>

        <div
          onClick={() => onNavigateSubView('lateEarly')}
          className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs cursor-pointer hover:border-amber-300 transition-colors"
        >
          <div className="flex justify-between items-start">
            <span className="text-[11px] font-semibold text-slate-500">Late Arrivals</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-xl font-bold text-amber-600 mt-2">
            {loading ? '...' : stats?.lateToday ?? 0}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Past grace period</div>
        </div>

        <div
          onClick={() => onNavigateSubView('daily')}
          className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs cursor-pointer hover:border-rose-300 transition-colors"
        >
          <div className="flex justify-between items-start">
            <span className="text-[11px] font-semibold text-slate-500">Absent</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-xl font-bold text-rose-700 mt-2">
            {loading ? '...' : stats?.absentToday ?? 0}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">No punch or leave</div>
        </div>

        <div
          onClick={() => onNavigateSubView('missing')}
          className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs cursor-pointer hover:border-purple-300 transition-colors"
        >
          <div className="flex justify-between items-start">
            <span className="text-[11px] font-semibold text-slate-500">Missing Punch</span>
            <Clock className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-xl font-bold text-purple-700 mt-2">
            {loading ? '...' : stats?.missingPunchesToday ?? 0}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Single / unclosed punch</div>
        </div>

        <div
          onClick={() => onNavigateSubView('overtime')}
          className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs cursor-pointer hover:border-indigo-300 transition-colors"
        >
          <div className="flex justify-between items-start">
            <span className="text-[11px] font-semibold text-slate-500">Overtime</span>
            <TrendingUp className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-xl font-bold text-indigo-700 mt-2">
            {loading ? '...' : stats?.overtimeToday ?? 0}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Approved & calculated</div>
        </div>

        <div
          onClick={() => onNavigateSubView('regularization')}
          className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs cursor-pointer hover:border-sky-300 transition-colors"
        >
          <div className="flex justify-between items-start">
            <span className="text-[11px] font-semibold text-slate-500">Regularization Due</span>
            <FileCheck2 className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-xl font-bold text-sky-700 mt-2">
            {loading ? '...' : stats?.pendingRegularizations ?? 0}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Awaiting HOD approval</div>
        </div>
      </div>

      {/* Layer Architecture Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
        <h3 className="text-sm font-bold text-slate-900 mb-3">Authoritative 3-Layer Attendance Architecture</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs">
          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
            <div className="flex items-center gap-1.5 font-bold text-indigo-900">
              <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[10px]">1</span>
              <span>Layer 1: Raw Attendance Punches</span>
            </div>
            <p className="text-slate-600 text-[11px] mt-1.5 leading-relaxed">
              Biometric devices, Mobile GPS with geofencing, and Web punches. <strong>Strictly immutable</strong>; never altered or deleted.
            </p>
          </div>

          <div className="p-3.5 bg-indigo-50/50 rounded-xl border border-indigo-200">
            <div className="flex items-center gap-1.5 font-bold text-indigo-900">
              <span className="w-5 h-5 rounded-full bg-indigo-700 text-white flex items-center justify-center text-[10px]">2</span>
              <span>Layer 2: Calculation Engine</span>
            </div>
            <p className="text-slate-700 text-[11px] mt-1.5 leading-relaxed">
              Pairs IN/OUT punches chronologically, applies shift grace rules, break minutes, overnight shifts, and holiday calendars.
            </p>
          </div>

          <div className="p-3.5 bg-emerald-50/50 rounded-xl border border-emerald-200">
            <div className="flex items-center gap-1.5 font-bold text-emerald-950">
              <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[10px]">3</span>
              <span>Layer 3: Daily Processed Ledger</span>
            </div>
            <p className="text-emerald-800 text-[11px] mt-1.5 leading-relaxed">
              One authoritative daily record per employee/date with regularizations, overtime splits, and payroll readiness.
            </p>
          </div>
        </div>
      </div>

      {/* Daily Records Preview Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Daily Attendance Records for {selectedDate}
            </h3>
            <p className="text-xs text-slate-500">
              Authoritative processed ledger showing actual punches, hours worked, and attendance status.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSubView('daily')}
            className="text-xs text-indigo-600 font-semibold hover:text-indigo-800 flex items-center gap-1"
          >
            <span>View Full Ledger</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {loading ? (
          <div className="py-16 text-center text-slate-400 text-xs">Loading attendance ledger...</div>
        ) : recentRecords.length === 0 ? (
          <div className="py-12 text-center bg-slate-50/50">
            <Clock className="w-8 h-8 text-slate-400 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-700">No Attendance Processed for {selectedDate}</p>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              Record biometric punches, mobile check-ins, or trigger the calculation engine to process this date.
            </p>
            <button
              type="button"
              onClick={() => setIsPunchModalOpen(true)}
              className="mt-4 px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-semibold hover:bg-indigo-500"
            >
              Record First Punch
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 text-slate-600 text-[10px] uppercase border-b border-slate-200 font-semibold">
                <tr>
                  <th className="p-3.5">Employee ID & Name</th>
                  <th className="p-3.5">Department</th>
                  <th className="p-3.5">Shift</th>
                  <th className="p-3.5">Actual IN / OUT</th>
                  <th className="p-3.5">Worked Hours</th>
                  <th className="p-3.5">Late (Mins)</th>
                  <th className="p-3.5">OT Hours</th>
                  <th className="p-3.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentRecords.slice(0, 10).map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="p-3.5">
                      <div className="font-bold text-slate-900">{r.employeeName}</div>
                      <div className="font-mono text-[10px] text-emerald-700 font-semibold">{r.employeeCode}</div>
                    </td>
                    <td className="p-3.5 text-slate-600">{r.departmentName || 'General'}</td>
                    <td className="p-3.5 text-slate-600 font-medium">{r.shiftName || 'Standard'}</td>
                    <td className="p-3.5 font-mono text-[11px]">
                      {r.actualIn ? (
                        <span className="font-bold text-slate-900">{r.actualIn}</span>
                      ) : (
                        <span className="text-slate-400">--:--</span>
                      )}
                      <span className="text-slate-400 mx-1">→</span>
                      {r.actualOut ? (
                        <span className="font-bold text-slate-900">{r.actualOut}</span>
                      ) : (
                        <span className="text-slate-400">--:--</span>
                      )}
                    </td>
                    <td className="p-3.5 font-bold text-slate-900">{r.workedHours}h</td>
                    <td className="p-3.5">
                      {r.lateMinutes > 0 ? (
                        <span className="font-mono font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                          +{r.lateMinutes}m
                        </span>
                      ) : (
                        <span className="text-slate-400">0</span>
                      )}
                    </td>
                    <td className="p-3.5">
                      {Number(r.overtimeHours) > 0 ? (
                        <span className="font-mono font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded">
                          {r.overtimeHours}h
                        </span>
                      ) : (
                        <span className="text-slate-400">0</span>
                      )}
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          r.attendanceStatus === 'PRESENT'
                            ? 'bg-emerald-100 text-emerald-800'
                            : r.attendanceStatus === 'LATE'
                            ? 'bg-amber-100 text-amber-800'
                            : r.attendanceStatus === 'ABSENT'
                            ? 'bg-rose-100 text-rose-800'
                            : r.attendanceStatus === 'MISSING_PUNCH'
                            ? 'bg-purple-100 text-purple-800'
                            : r.attendanceStatus === 'HOLIDAY' || r.attendanceStatus === 'HOLIDAY_WORKED'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {formatStatusLabel(r.attendanceStatus)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Web Punch Modal */}
      <WebPunchModal
        isOpen={isPunchModalOpen}
        onClose={() => setIsPunchModalOpen(false)}
        onSuccess={fetchDashboardData}
      />
    </div>
  );
};
