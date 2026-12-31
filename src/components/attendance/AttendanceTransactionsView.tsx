import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { AttendancePunch } from '../../types/attendance.ts';
import {
  Clock,
  Layers,
  Search,
  Filter,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  Building2,
  RefreshCw,
} from 'lucide-react';

export const AttendanceTransactionsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [punches, setPunches] = useState<AttendancePunch[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [searchTerm, setSearchTerm] = useState('');

  const fetchTransactions = async () => {
    try {
      setLoading(true);
      const res = await authFetch(`/api/attendance/punches?date=${selectedDate}`);
      if (res.ok) {
        const data = await res.json();
        setPunches(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Error fetching transactions:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTransactions();
  }, [selectedDate, selectedCompany]);

  // Group punches by employee
  const employeePunchMap = new Map<string, AttendancePunch[]>();
  punches.forEach((p) => {
    const list = employeePunchMap.get(p.employeeId) || [];
    list.push(p);
    employeePunchMap.set(p.employeeId, list);
  });

  // Calculate paired sessions per employee
  const pairedEmployees = Array.from(employeePunchMap.entries()).map(([empId, empPunches]) => {
    // Sort chronologically ascending
    const sorted = [...empPunches].sort((a, b) => new Date(a.punchTime).getTime() - new Date(b.punchTime).getTime());
    const empInfo = sorted[0];

    const sessions: { inTime: string; outTime: string | null; durationMinutes: number; isUnmatched: boolean }[] = [];
    let curIn: AttendancePunch | null = null;

    for (const p of sorted) {
      const isCheckIn = p.punchType === 'CHECK_IN' || p.punchType === 'IN';
      const isCheckOut = p.punchType === 'CHECK_OUT' || p.punchType === 'OUT';

      if (isCheckIn) {
        if (curIn) {
          // Previous IN was unmatched
          sessions.push({
            inTime: new Date(curIn.punchTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            outTime: null,
            durationMinutes: 0,
            isUnmatched: true,
          });
        }
        curIn = p;
      } else if (isCheckOut) {
        if (curIn) {
          const diffMs = new Date(p.punchTime).getTime() - new Date(curIn.punchTime).getTime();
          const duration = Math.max(0, Math.round(diffMs / (1000 * 60)));
          sessions.push({
            inTime: new Date(curIn.punchTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            outTime: new Date(p.punchTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            durationMinutes: duration,
            isUnmatched: false,
          });
          curIn = null;
        } else {
          // Standalone OUT unmatched
          sessions.push({
            inTime: '—',
            outTime: new Date(p.punchTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            durationMinutes: 0,
            isUnmatched: true,
          });
        }
      }
    }

    if (curIn) {
      sessions.push({
        inTime: new Date(curIn.punchTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        outTime: null,
        durationMinutes: 0,
        isUnmatched: true,
      });
    }

    const totalMinutes = sessions.reduce((acc, s) => acc + s.durationMinutes, 0);
    const firstPunchTime = sorted[0]?.punchTime ? new Date(sorted[0].punchTime) : null;
    const lastPunchTime = sorted.length > 1 && sorted[sorted.length - 1]?.punchTime ? new Date(sorted[sorted.length - 1].punchTime) : null;
    const firstLastMinutes =
      firstPunchTime && lastPunchTime
        ? Math.max(0, Math.round((lastPunchTime.getTime() - firstPunchTime.getTime()) / (1000 * 60)))
        : 0;

    return {
      employeeId: empId,
      employeeName: empInfo.employeeName || 'Unknown Employee',
      employeeCode: empInfo.employeeCode || '—',
      rawPunches: sorted,
      sessions,
      totalMinutes,
      totalHours: (totalMinutes / 60).toFixed(2),
      firstInDisplay: firstPunchTime ? firstPunchTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—',
      lastOutDisplay: lastPunchTime ? lastPunchTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—',
      firstLastMinutes,
      firstLastHours: (firstLastMinutes / 60).toFixed(2),
    };
  });

  const filtered = pairedEmployees.filter(
    (e) =>
      e.employeeName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      e.employeeCode.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-5">
      {/* Top Header Controls */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div>
          <h2 className="text-base font-bold text-slate-800">Attendance Transactions & First-In / Last-Out Analysis</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Inspect raw walkthrough gate punch streams alongside the authoritative First-In to Last-Out payroll span.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-3 py-1.5 bg-slate-50 text-slate-800 border border-slate-300 rounded-lg text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>
      </div>

      {/* Search */}
      <div className="relative w-full sm:w-80">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          placeholder="Filter by employee name or code..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-xs"
        />
      </div>

      {/* Paired Sessions List */}
      <div className="space-y-3">
        {loading ? (
          <div className="bg-white p-12 text-center rounded-xl border border-slate-200 text-slate-400 flex flex-col items-center gap-2">
            <RefreshCw className="w-5 h-5 animate-spin text-indigo-500" />
            <span>Analyzing punch transactions...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-white p-12 text-center rounded-xl border border-slate-200 text-slate-400">
            <Clock className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <span>No punch transactions found for this date.</span>
          </div>
        ) : (
          filtered.map((emp) => (
            <div key={emp.employeeId} className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex flex-wrap justify-between items-center gap-2 border-b border-slate-100 pb-2.5">
                <div>
                  <span className="font-bold text-slate-900 text-xs">{emp.employeeName}</span>
                  <span className="text-[11px] text-slate-500 ml-2 font-mono">{emp.employeeCode}</span>
                  <span className="text-[10px] text-slate-400 ml-2">({emp.rawPunches.length} scans)</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-500">First-In → Last-Out:</span>
                  <span className="font-mono font-bold text-xs px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg">
                    {emp.firstInDisplay} → {emp.lastOutDisplay} ({emp.firstLastHours} hrs gross)
                  </span>
                  <span className="text-xs text-slate-500">Paired Sub-Intervals:</span>
                  <span className="font-mono font-bold text-xs px-2 py-0.5 bg-slate-100 text-slate-700 rounded-lg">
                    {emp.totalHours} hrs ({emp.totalMinutes} mins)
                  </span>
                </div>
              </div>

              {/* Sessions Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
                {emp.sessions.map((sess, idx) => (
                  <div
                    key={idx}
                    className={`p-2.5 rounded-lg border text-xs flex flex-col justify-between ${
                      sess.isUnmatched
                        ? 'bg-rose-50/70 border-rose-200 text-rose-800'
                        : 'bg-slate-50 border-slate-200 text-slate-700'
                    }`}
                  >
                    <div className="flex justify-between items-center mb-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Session #{idx + 1}
                      </span>
                      {sess.isUnmatched ? (
                        <span className="text-[9px] font-bold text-rose-600 bg-rose-100 px-1 rounded">Unmatched</span>
                      ) : (
                        <span className="text-[10px] font-semibold text-emerald-700">
                          {sess.durationMinutes} mins
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 font-mono font-semibold text-slate-800 mt-1">
                      <span>{sess.inTime}</span>
                      <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                      <span>{sess.outTime || 'MISSING'}</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Raw Punches Breakdown Bar */}
              <div className="pt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                <span className="text-slate-400 font-semibold uppercase text-[9px]">Chronological Punches:</span>
                {emp.rawPunches.map((p, pIdx) => (
                  <span
                    key={p.id || pIdx}
                    className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono border border-slate-200"
                  >
                    {new Date(p.punchTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} ({p.punchType})
                  </span>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
