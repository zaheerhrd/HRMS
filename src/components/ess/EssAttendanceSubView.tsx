import React, { useState, useEffect } from 'react';
import {
  Clock,
  MapPin,
  Calendar,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Sliders,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  AlertTriangle,
  Flame,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useEss } from './EssContext.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const EssAttendanceSubView: React.FC = () => {
  const { authFetch } = useAuth();
  const { currentEmployee, selectedEmployeeId, setActiveSubView, language } = useEss();

  const [currentTime, setCurrentTime] = useState(new Date());
  const [geoState, setGeoState] = useState<{
    latitude?: number;
    longitude?: number;
    accuracy?: number;
    distanceMeters?: number;
    withinGeofence?: boolean;
    checking: boolean;
    error?: string;
  }>({ checking: false });

  const [punching, setPunching] = useState(false);
  const [punchResult, setPunchResult] = useState<any>(null);

  // Month navigation for attendance history
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [historyData, setHistoryData] = useState<any>(null);
  const [loadingHistory, setLoadingHistory] = useState(true);

  const isUrdu = language === 'ur';

  // Clock ticker
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Fetch device GPS coordinates and check against plant location
  const checkGeofence = () => {
    if (!navigator.geolocation) {
      setGeoState({ checking: false, error: 'Geolocation is not supported by your browser.' });
      return;
    }

    setGeoState((prev) => ({ ...prev, checking: true, error: undefined }));

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const userLat = pos.coords.latitude;
        const userLon = pos.coords.longitude;
        const accuracy = pos.coords.accuracy;

        const plantLat = currentEmployee?.locationCoordinates?.latitude || 24.8607;
        const plantLon = currentEmployee?.locationCoordinates?.longitude || 67.0011;
        const radius = currentEmployee?.locationCoordinates?.geofenceRadiusMeters || 500;

        // Haversine calculation
        const R = 6371e3;
        const φ1 = (userLat * Math.PI) / 180;
        const φ2 = (plantLat * Math.PI) / 180;
        const Δφ = ((plantLat - userLat) * Math.PI) / 180;
        const Δλ = ((plantLon - userLon) * Math.PI) / 180;

        const a =
          Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
          Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        const distance = Math.round(R * c);

        setGeoState({
          latitude: userLat,
          longitude: userLon,
          accuracy,
          distanceMeters: distance,
          withinGeofence: distance <= radius,
          checking: false,
        });
      },
      (err) => {
        setGeoState({ checking: false, error: err.message || 'Unable to retrieve location.' });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  useEffect(() => {
    checkGeofence();
  }, [currentEmployee]);

  // Load monthly attendance history
  const fetchAttendanceHistory = async () => {
    try {
      setLoadingHistory(true);
      const url = selectedEmployeeId
        ? `/api/ess/attendance/history?asEmployeeId=${selectedEmployeeId}&month=${selectedMonth}&year=${selectedYear}`
        : `/api/ess/attendance/history?month=${selectedMonth}&year=${selectedYear}`;

      const res = await authFetch(url);
      if (res.ok) {
        const json = await res.json();
        setHistoryData(json);
      }
    } catch (err) {
      console.error('Failed to load attendance history:', err);
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    fetchAttendanceHistory();
  }, [selectedMonth, selectedYear, selectedEmployeeId]);

  const handlePunch = async (punchType: 'CHECK_IN' | 'CHECK_OUT') => {
    try {
      setPunching(true);
      setPunchResult(null);

      const res = await authFetch('/api/ess/attendance/punch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(selectedEmployeeId ? { 'x-ess-employee-id': selectedEmployeeId } : {}),
        },
        body: JSON.stringify({
          punchType,
          source: 'ESS_WEB',
          latitude: geoState.latitude,
          longitude: geoState.longitude,
          accuracy: geoState.accuracy,
        }),
      });

      const resJson = await res.json();
      if (res.ok) {
        setPunchResult({
          type: 'success',
          message: `${punchType === 'CHECK_IN' ? 'CHECK-IN' : 'CHECK-OUT'} recorded at ${new Date().toLocaleTimeString()}! Status calculated: ${resJson.dailyAttendance?.attendanceStatus || 'PRESENT'}`,
        });
        await fetchAttendanceHistory();
      } else {
        setPunchResult({
          type: 'error',
          message: resJson.error || 'Failed to record attendance punch.',
        });
      }
    } catch (err: any) {
      setPunchResult({ type: 'error', message: err.message || 'Network error' });
    } finally {
      setPunching(false);
    }
  };

  // Month navigation
  const prevMonth = () => {
    if (selectedMonth === 1) {
      setSelectedMonth(12);
      setSelectedYear((y) => y - 1);
    } else {
      setSelectedMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (selectedMonth === 12) {
      setSelectedMonth(1);
      setSelectedYear((y) => y + 1);
    } else {
      setSelectedMonth((m) => m + 1);
    }
  };

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];

  return (
    <div className="space-y-6">
      {/* 1. Mark Attendance / Live Geofence Clock Card */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-2xl p-6 text-white shadow-lg border border-slate-800">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          {/* Live Clock & Shift */}
          <div>
            <span className="text-xs font-semibold text-indigo-300 tracking-wider uppercase">
              Authoritative Time & Geofence Verification
            </span>
            <div className="text-4xl font-extrabold tracking-tight mt-1 font-mono">
              {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </div>
            <p className="text-xs text-slate-300 mt-1">
              {currentTime.toLocaleDateString([], { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
            </p>
            <div className="mt-3 flex items-center gap-2 text-xs text-slate-300">
              <Clock className="w-3.5 h-3.5 text-indigo-400" />
              <span>Shift: <strong className="text-white">{currentEmployee?.shiftName}</strong> ({currentEmployee?.shiftTimings})</span>
            </div>
          </div>

          {/* GPS Geofence Pill */}
          <div className="bg-white/10 backdrop-blur-md rounded-xl p-4 border border-white/10 max-w-md w-full">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-sky-400" />
                <span>Plant Geofence</span>
              </span>
              <button
                onClick={checkGeofence}
                disabled={geoState.checking}
                className="text-[11px] text-indigo-300 hover:text-white flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${geoState.checking ? 'animate-spin' : ''}`} />
                <span>Re-check GPS</span>
              </button>
            </div>

            <div className="mt-2 text-xs">
              <div className="text-slate-300">
                Assigned Plant: <strong className="text-white">{currentEmployee?.locationName}</strong>
              </div>

              {geoState.checking ? (
                <div className="mt-2 text-xs text-slate-300 flex items-center gap-1.5">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Detecting GPS satellite coordinates...</span>
                </div>
              ) : geoState.distanceMeters !== undefined ? (
                <div className="mt-2 flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold flex items-center gap-1 ${
                      geoState.withinGeofence
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    }`}
                  >
                    {geoState.withinGeofence ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                    <span>{geoState.withinGeofence ? 'Inside Plant Geofence' : 'Remote / Off-Site'}</span>
                  </span>
                  <span className="text-[11px] text-slate-300">
                    Distance: <strong>{geoState.distanceMeters}m</strong> (Allowed: {currentEmployee?.locationCoordinates?.geofenceRadiusMeters || 500}m)
                  </span>
                </div>
              ) : (
                <div className="mt-2 text-xs text-slate-400">
                  {geoState.error || 'Coordinates recorded on punch.'}
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="mt-4 pt-3 border-t border-white/10 flex items-center gap-3">
              <button
                type="button"
                onClick={() => handlePunch('CHECK_IN')}
                disabled={punching}
                className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-lg text-xs font-bold shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {punching ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Clock className="w-3.5 h-3.5" />}
                <span>{isUrdu ? 'حاضری لگائیں (MARK IN)' : 'MARK IN'}</span>
              </button>

              <button
                type="button"
                onClick={() => handlePunch('CHECK_OUT')}
                disabled={punching}
                className="flex-1 py-2.5 bg-slate-700 hover:bg-slate-600 disabled:opacity-50 text-white rounded-lg text-xs font-bold shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {punching ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Clock className="w-3.5 h-3.5" />}
                <span>{isUrdu ? 'روانگی درج کریں (MARK OUT)' : 'MARK OUT'}</span>
              </button>
            </div>
          </div>
        </div>

        {punchResult && (
          <div
            className={`mt-4 p-3 rounded-xl text-xs font-medium flex items-center gap-2 animate-in fade-in ${
              punchResult.type === 'success'
                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/40'
                : 'bg-rose-500/20 text-rose-200 border border-rose-500/40'
            }`}
          >
            {punchResult.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" /> : <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />}
            <span>{punchResult.message}</span>
          </div>
        )}
      </div>

      {/* 2. Monthly Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-xs">
          <span className="text-[11px] font-medium text-slate-500">Present Days</span>
          <div className="text-xl font-bold text-emerald-600 mt-1">
            {historyData?.summary?.presentDays || 0}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-xs">
          <span className="text-[11px] font-medium text-slate-500">Late Arrivals</span>
          <div className="text-xl font-bold text-amber-600 mt-1">
            {historyData?.summary?.lateDays || 0}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-xs">
          <span className="text-[11px] font-medium text-slate-500">Absences</span>
          <div className="text-xl font-bold text-rose-600 mt-1">
            {historyData?.summary?.absentDays || 0}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-xs">
          <span className="text-[11px] font-medium text-slate-500">Leaves Taken</span>
          <div className="text-xl font-bold text-indigo-600 mt-1">
            {historyData?.summary?.leaveDays || 0}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-xs">
          <span className="text-[11px] font-medium text-slate-500">Total Worked</span>
          <div className="text-xl font-bold text-slate-900 mt-1">
            {historyData?.summary?.totalWorkedHours || 0} <span className="text-xs font-normal">hrs</span>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-xs">
          <span className="text-[11px] font-medium text-slate-500">Approved OT</span>
          <div className="text-xl font-bold text-sky-600 mt-1">
            {historyData?.summary?.totalOvertimeHours || 0} <span className="text-xs font-normal">hrs</span>
          </div>
        </div>
      </div>

      {/* 3. Monthly Attendance Ledger */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {/* Month Selector Bar */}
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-indigo-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Attendance Records — {monthNames[selectedMonth - 1]} {selectedYear}
            </h3>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={prevMonth}
              className="p-1.5 border border-slate-300 rounded-lg hover:bg-white text-slate-600 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-semibold px-2 text-slate-700">
              {monthNames[selectedMonth - 1]} {selectedYear}
            </span>
            <button
              onClick={nextMonth}
              className="p-1.5 border border-slate-300 rounded-lg hover:bg-white text-slate-600 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Attendance Records Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">First IN</th>
                <th className="py-3 px-4">Last OUT</th>
                <th className="py-3 px-4">Worked Hours</th>
                <th className="py-3 px-4">Late Mins</th>
                <th className="py-3 px-4">OT Mins</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loadingHistory ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-600" />
                    <span>Loading attendance records...</span>
                  </td>
                </tr>
              ) : !historyData?.records || historyData.records.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No attendance records found for {monthNames[selectedMonth - 1]} {selectedYear}.
                  </td>
                </tr>
              ) : (
                historyData.records.map((r: any) => {
                  const statusColors: Record<string, string> = {
                    PRESENT: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                    LATE: 'bg-amber-50 text-amber-700 border-amber-200',
                    ABSENT: 'bg-rose-50 text-rose-700 border-rose-200',
                    ON_LEAVE: 'bg-indigo-50 text-indigo-700 border-indigo-200',
                    WEEKLY_OFF: 'bg-slate-100 text-slate-600 border-slate-200',
                    HOLIDAY: 'bg-sky-50 text-sky-700 border-sky-200',
                    MISSING_PUNCH: 'bg-orange-50 text-orange-700 border-orange-200',
                  };

                  const badgeColor = statusColors[r.attendanceStatus] || 'bg-slate-50 text-slate-700 border-slate-200';

                  return (
                    <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-medium text-slate-900">
                        {formatDate(r.attendanceDate)}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {r.firstIn ? new Date(r.firstIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--:--'}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {r.lastOut ? new Date(r.lastOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--:--'}
                      </td>
                      <td className="py-3 px-4 text-slate-800 font-semibold">
                        {(Number(r.actualWorkMinutes || 0) / 60).toFixed(1)} hrs
                      </td>
                      <td className="py-3 px-4 text-amber-600">
                        {r.lateMinutes > 0 ? `${r.lateMinutes} mins` : '-'}
                      </td>
                      <td className="py-3 px-4 text-sky-600">
                        {r.overtimeMinutes > 0 ? `${r.overtimeMinutes} mins` : '-'}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${badgeColor}`}>
                          {formatStatusLabel(r.attendanceStatus)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {(r.attendanceStatus === 'MISSING_PUNCH' || r.attendanceStatus === 'ABSENT' || !r.lastOut) && (
                          <button
                            onClick={() => setActiveSubView('regularization')}
                            className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded text-[11px] font-semibold transition-colors cursor-pointer"
                          >
                            Regularize
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
