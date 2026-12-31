import React, { useState, useEffect } from 'react';
import { useMss } from './MssContext.tsx';
import {
  Users,
  UserCheck,
  Calendar,
  Clock,
  TrendingUp,
  FileCheck,
  AlertTriangle,
  Award,
  GraduationCap,
  Briefcase,
  ShieldAlert,
  ArrowRight,
  Sparkles,
  ChevronRight,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Building2,
  MapPin,
  RefreshCw,
} from 'lucide-react';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const MssDashboardSubView: React.FC = () => {
  const { mssFetch, managerProfile, setActiveSubView, activeManagerId } = useMss();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDashboard = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await mssFetch('/api/mss/dashboard');
      if (res.ok) {
        const d = await res.json();
        setData(d);
      } else {
        const err = await res.json();
        setError(err.error || 'Failed to fetch manager dashboard data');
      }
    } catch (e: any) {
      setError(e.message || 'Error loading dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, [activeManagerId]);

  if (loading && !data) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-slate-500 space-y-3">
        <RefreshCw className="w-8 h-8 animate-spin text-indigo-600" />
        <p className="text-sm font-medium">Loading Manager Dashboard & Team Scope...</p>
      </div>
    );
  }

  const overview = data?.teamOverview || {};
  const pending = data?.pendingApprovals || {};

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-2xl p-6 shadow-md border border-slate-800">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 text-[11px] font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 rounded-full flex items-center gap-1.5">
                <Sparkles className="w-3 h-3 text-indigo-400" />
                Manager & HOD Self-Service
              </span>
              <span className="text-xs text-slate-400">
                Authorized Team Scope Active
              </span>
            </div>
            <h1 className="text-xl md:text-2xl font-bold tracking-tight text-white">
              Welcome back, {managerProfile?.fullName || 'Manager'}
            </h1>
            <p className="text-xs text-slate-300 flex items-center gap-3">
              <span>{managerProfile?.designationName || 'Department Head'}</span>
              <span>•</span>
              <span>{managerProfile?.departmentName || 'Operations'}</span>
              <span>•</span>
              <span className="text-emerald-400 font-medium">
                {overview.totalTeam || 0} Authorized Team Members
              </span>
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={fetchDashboard}
              className="px-3.5 py-2 text-xs font-semibold bg-white/10 hover:bg-white/20 text-white rounded-xl border border-white/20 transition-all flex items-center gap-2"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh Team Metrics</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSubView('leaves')}
              className="px-4 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl shadow-sm transition-all flex items-center gap-2"
            >
              <span>Review Pending ({pending.totalPending || 0})</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Primary KPI Row: Team Overview */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-medium text-slate-600">Total Team</span>
            <Users className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">{overview.totalTeam || 0}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {overview.activeCount || 0} active headcount
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-medium text-slate-600">Present Today</span>
            <UserCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-600">{overview.presentToday || 0}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {overview.lateToday || 0} arrived late
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-medium text-slate-600">Absent Today</span>
            <XCircle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-bold text-rose-600">{overview.absentToday || 0}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {overview.missingPunchToday || 0} missing punch
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-medium text-slate-600">On Leave</span>
            <Calendar className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-amber-600">{overview.onLeaveCount || 0}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Approved leave today</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-medium text-slate-600">Overtime (Hrs)</span>
            <TrendingUp className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">{overview.overtimeHoursToday || '0.00'}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Today's recorded OT</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-medium text-slate-600">New Joiners</span>
            <Sparkles className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-2xl font-bold text-purple-700">{overview.newJoinersCount || 0}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Last 30 days</div>
        </div>
      </div>

      {/* Pending Approvals Section (Section 5.C) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-indigo-600" />
              <span>Pending Approvals & Department Actions</span>
            </h2>
            <p className="text-xs text-slate-500">
              Assigned supervisory decisions requiring your authorized review or remarks
            </p>
          </div>
          <span className="px-2.5 py-1 text-xs font-bold rounded-lg bg-amber-50 text-amber-700 border border-amber-200">
            {pending.totalPending || 0} Total Pending
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => setActiveSubView('leaves')}
            className="p-4 rounded-xl border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/30 transition-all text-left flex items-center justify-between group"
          >
            <div className="space-y-1">
              <span className="text-xs font-semibold text-slate-700 group-hover:text-indigo-600 transition-colors">
                Leave Applications
              </span>
              <div className="text-2xl font-bold text-slate-900">{pending.leaves || 0}</div>
              <span className="text-[11px] text-slate-400">Awaiting your approval</span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-600 group-hover:scale-105 transition-transform">
              <Calendar className="w-5 h-5" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubView('regularizations')}
            className="p-4 rounded-xl border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/30 transition-all text-left flex items-center justify-between group"
          >
            <div className="space-y-1">
              <span className="text-xs font-semibold text-slate-700 group-hover:text-indigo-600 transition-colors">
                Attendance Corrections
              </span>
              <div className="text-2xl font-bold text-slate-900">{pending.regularizations || 0}</div>
              <span className="text-[11px] text-slate-400">Missing punch & field visits</span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 flex items-center justify-center text-amber-600 group-hover:scale-105 transition-transform">
              <FileCheck className="w-5 h-5" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubView('overtimes')}
            className="p-4 rounded-xl border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/30 transition-all text-left flex items-center justify-between group"
          >
            <div className="space-y-1">
              <span className="text-xs font-semibold text-slate-700 group-hover:text-indigo-600 transition-colors">
                Overtime Requests
              </span>
              <div className="text-2xl font-bold text-slate-900">{pending.overtimes || 0}</div>
              <span className="text-[11px] text-slate-400">Hours authorization</span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600 group-hover:scale-105 transition-transform">
              <TrendingUp className="w-5 h-5" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubView('performance')}
            className="p-4 rounded-xl border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/30 transition-all text-left flex items-center justify-between group"
          >
            <div className="space-y-1">
              <span className="text-xs font-semibold text-slate-700 group-hover:text-indigo-600 transition-colors">
                Performance Reviews
              </span>
              <div className="text-2xl font-bold text-slate-900">{pending.performanceReviews || 0}</div>
              <span className="text-[11px] text-slate-400">Supervisor & HOD reviews</span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-purple-50 flex items-center justify-center text-purple-600 group-hover:scale-105 transition-transform">
              <Award className="w-5 h-5" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubView('requisitions')}
            className="p-4 rounded-xl border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/30 transition-all text-left flex items-center justify-between group"
          >
            <div className="space-y-1">
              <span className="text-xs font-semibold text-slate-700 group-hover:text-indigo-600 transition-colors">
                Manpower Requisitions
              </span>
              <div className="text-2xl font-bold text-slate-900">{pending.requisitions || 0}</div>
              <span className="text-[11px] text-slate-400">Department vacancy pipeline</span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600 group-hover:scale-105 transition-transform">
              <Briefcase className="w-5 h-5" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubView('training')}
            className="p-4 rounded-xl border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/30 transition-all text-left flex items-center justify-between group"
          >
            <div className="space-y-1">
              <span className="text-xs font-semibold text-slate-700 group-hover:text-indigo-600 transition-colors">
                Training Requests
              </span>
              <div className="text-2xl font-bold text-slate-900">{pending.trainingRequests || 0}</div>
              <span className="text-[11px] text-slate-400">Skill & compliance needs</span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-cyan-50 flex items-center justify-center text-cyan-600 group-hover:scale-105 transition-transform">
              <GraduationCap className="w-5 h-5" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubView('discipline')}
            className="p-4 rounded-xl border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/30 transition-all text-left flex items-center justify-between group"
          >
            <div className="space-y-1">
              <span className="text-xs font-semibold text-slate-700 group-hover:text-indigo-600 transition-colors">
                Disciplinary Recommendations
              </span>
              <div className="text-2xl font-bold text-slate-900">{pending.disciplinaryRecommendations || 0}</div>
              <span className="text-[11px] text-slate-400">Under HR initial review</span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-rose-50 flex items-center justify-center text-rose-600 group-hover:scale-105 transition-transform">
              <ShieldAlert className="w-5 h-5" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubView('requests')}
            className="p-4 rounded-xl border border-slate-200 hover:border-amber-400 hover:bg-amber-50/30 transition-all text-left flex items-center justify-between group"
          >
            <div className="space-y-1">
              <span className="text-xs font-semibold text-slate-700 group-hover:text-amber-700 transition-colors">
                Team Resignations
              </span>
              <div className="text-2xl font-bold text-slate-900">{pending.resignations || 0}</div>
              <span className="text-[11px] text-slate-400">Manager signoff required</span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 flex items-center justify-center text-amber-600 group-hover:scale-105 transition-transform">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubView('delegations')}
            className="p-4 rounded-xl border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/30 transition-all text-left flex items-center justify-between group"
          >
            <div className="space-y-1">
              <span className="text-xs font-semibold text-slate-700 group-hover:text-indigo-600 transition-colors">
                Delegated Authority
              </span>
              <div className="text-2xl font-bold text-indigo-700">Manage</div>
              <span className="text-[11px] text-slate-400">Temporary approver setup</span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-700 group-hover:scale-105 transition-transform">
              <ArrowRight className="w-5 h-5" />
            </div>
          </button>
        </div>
      </div>

      {/* Two Column Layout: Today's Team Attendance & Recent Submissions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Today's Attendance Snapshot */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-emerald-600" />
                <span>Today's Team Attendance Snapshot</span>
              </h3>
              <p className="text-xs text-slate-500">Live check-in and punch status for authorized team</p>
            </div>
            <button
              type="button"
              onClick={() => setActiveSubView('attendance')}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1"
            >
              <span>View All</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-2">
            {(data?.attendanceToday || []).length === 0 ? (
              <div className="py-8 text-center text-slate-400 text-xs">
                No attendance punches logged for your team today yet.
              </div>
            ) : (
              (data.attendanceToday || []).map((att: any) => (
                <div
                  key={att.id}
                  className="flex items-center justify-between p-2.5 rounded-xl border border-slate-100 hover:bg-slate-50 transition-colors text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="font-semibold text-slate-900">{att.fullName}</div>
                    <div className="text-[11px] text-slate-500">
                      {att.employeeCode} • {att.designationName || att.departmentName}
                    </div>
                  </div>
                  <div className="text-right space-y-0.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        att.status === 'PRESENT'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : att.status === 'LATE'
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : att.status === 'ON_LEAVE'
                          ? 'bg-blue-50 text-blue-700 border border-blue-200'
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
                      }`}
                    >
                      {formatStatusLabel(att.status)}
                    </span>
                    <div className="text-[11px] font-mono text-slate-400">
                      IN: {att.firstIn || '—'} {att.lastOut ? `| OUT: ${att.lastOut}` : ''}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Leave Submissions */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-indigo-600" />
                <span>Recent Team Submissions</span>
              </h3>
              <p className="text-xs text-slate-500">Latest applications and requests submitted by team</p>
            </div>
            <button
              type="button"
              onClick={() => setActiveSubView('requests')}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1"
            >
              <span>View Hub</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-2.5">
            {(data?.recentRequests || []).length === 0 ? (
              <div className="py-8 text-center text-slate-400 text-xs">
                No recent requests pending action for your team.
              </div>
            ) : (
              (data.recentRequests || []).map((req: any) => (
                <div
                  key={req.id}
                  className="flex items-center justify-between p-3 rounded-xl border border-slate-100 hover:bg-slate-50 transition-colors text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                      <span className="px-1.5 py-0.5 bg-indigo-50 text-indigo-700 font-bold text-[10px] rounded">
                        {req.type}
                      </span>
                      <span>{req.title}</span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {req.employeeName} ({req.employeeCode})
                    </div>
                  </div>
                  <div className="text-right space-y-1">
                    <span className="px-2 py-0.5 bg-amber-50 text-amber-700 font-bold text-[10px] rounded-full border border-amber-200">
                      {formatStatusLabel(req.status)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveSubView('leaves')}
                      className="block text-[11px] font-semibold text-indigo-600 hover:underline"
                    >
                      Action →
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
