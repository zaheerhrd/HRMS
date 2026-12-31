import React, { useState, useEffect } from 'react';
import {
  AlertCircle,
  Clock,
  CheckCircle2,
  AlertTriangle,
  History,
  TrendingUp,
  FileText,
  Users,
  Shield,
  Layers,
  Sparkles,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { ERDashboardStats, ERSubView } from '../../types/er.ts';
import { formatDate } from '../../utils/dateUtils.ts';

interface ERDashboardViewProps {
  onNavigate: (view: ERSubView) => void;
  onOpenNewCase: () => void;
}

export const ERDashboardView: React.FC<ERDashboardViewProps> = ({ onNavigate, onOpenNewCase }) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [stats, setStats] = useState<ERDashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadStats();
  }, [selectedCompanyId]);

  const loadStats = async () => {
    setLoading(true);
    setError(null);
    try {
      const compParam = selectedCompanyId ? `?companyId=${selectedCompanyId}` : '';
      const res = await authFetch(`/api/er/dashboard-stats${compParam}`);
      if (!res.ok) throw new Error('Failed to load dashboard metrics');
      const data = await res.json();
      setStats(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Metric Cards Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div
          onClick={() => onNavigate('complaints')}
          className="p-4 rounded-xl border border-slate-200 bg-white hover:border-indigo-300 transition-colors cursor-pointer group shadow-xs"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span>Open Complaints</span>
            <AlertCircle className="w-4 h-4 text-rose-500" />
          </div>
          <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {loading ? '—' : stats?.openComplaints ?? 0}
          </div>
          <div className="mt-2 text-[11px] text-slate-400 flex items-center justify-between">
            <span>Active conduct matters</span>
            <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
          </div>
        </div>

        <div
          onClick={() => onNavigate('grievances')}
          className="p-4 rounded-xl border border-slate-200 bg-white hover:border-indigo-300 transition-colors cursor-pointer group shadow-xs"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span>Open Grievances</span>
            <FileText className="w-4 h-4 text-amber-500" />
          </div>
          <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {loading ? '—' : stats?.openGrievances ?? 0}
          </div>
          <div className="mt-2 text-[11px] text-slate-400 flex items-center justify-between">
            <span>Workplace & policy disputes</span>
            <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
          </div>
        </div>

        <div
          onClick={() => onNavigate('investigations')}
          className="p-4 rounded-xl border border-slate-200 bg-white hover:border-indigo-300 transition-colors cursor-pointer group shadow-xs"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span>Active Investigations</span>
            <Shield className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {loading ? '—' : stats?.activeInvestigations ?? 0}
          </div>
          <div className="mt-2 text-[11px] text-slate-400 flex items-center justify-between">
            <span>Under probe by assigned leads</span>
            <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
          </div>
        </div>

        <div
          onClick={() => onNavigate('resolutions')}
          className="p-4 rounded-xl border border-slate-200 bg-white hover:border-indigo-300 transition-colors cursor-pointer group shadow-xs"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span>Pending Resolutions</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {loading ? '—' : stats?.pendingResolutions ?? 0}
          </div>
          <div className="mt-2 text-[11px] text-slate-400 flex items-center justify-between">
            <span>Proposed & awaiting sign-off</span>
            <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
          </div>
        </div>
      </div>

      {/* Secondary Metrics Ribbon */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/60">
          <span className="text-xs text-slate-500 block">SLA Breaches</span>
          <span className={`font-mono text-lg font-bold tabular-nums ${stats?.slaBreachCount ? 'text-rose-600' : 'text-slate-700'}`}>
            {loading ? '—' : stats?.slaBreachCount ?? 0}
          </span>
          <span className="text-[10px] text-slate-400 block mt-0.5">Past target resolution date</span>
        </div>

        <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/60">
          <span className="text-xs text-slate-500 block">Counselling Sessions</span>
          <span className="font-mono text-lg font-bold text-slate-800 tabular-nums">
            {loading ? '—' : stats?.counsellingSessionsThisMonth ?? 0}
          </span>
          <span className="text-[10px] text-slate-400 block mt-0.5">Conducted this month</span>
        </div>

        <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/60">
          <span className="text-xs text-slate-500 block">Active Conflicts</span>
          <span className="font-mono text-lg font-bold text-slate-800 tabular-nums">
            {loading ? '—' : stats?.openConflicts ?? 0}
          </span>
          <span className="text-[10px] text-slate-400 block mt-0.5">In mediation / review</span>
        </div>

        <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/60">
          <span className="text-xs text-slate-500 block">Appeals Lodged</span>
          <span className="font-mono text-lg font-bold text-amber-600 tabular-nums">
            {loading ? '—' : stats?.appealedCases ?? 0}
          </span>
          <span className="text-[10px] text-slate-400 block mt-0.5">Under secondary executive review</span>
        </div>
      </div>

      {/* Two Column Layout: Categories & Departments Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Cases by Category */}
        <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-900">Cases by Category</h3>
            <span className="text-xs text-slate-400">Distribution</span>
          </div>

          <div className="space-y-3">
            {loading ? (
              <div className="py-8 text-center text-xs text-slate-400">Loading breakdown...</div>
            ) : !stats?.byCategory?.length ? (
              <div className="py-8 text-center text-xs text-slate-400">No cases recorded yet.</div>
            ) : (
              stats.byCategory.map((cat, idx) => (
                <div key={idx} className="flex items-center justify-between text-xs">
                  <span className="text-slate-700 truncate max-w-[260px]">{cat.name}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-medium text-slate-900 tabular-nums">{cat.count}</span>
                    <span className="text-slate-400 text-[10px]">cases</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Priority & Status Breakdown */}
        <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-900">Cases by Priority Tier</h3>
            <span className="text-xs text-slate-400">Severity</span>
          </div>

          <div className="grid grid-cols-2 gap-3 mb-4">
            <div className="p-3 bg-rose-50/50 rounded-lg border border-rose-100">
              <span className="text-[11px] text-rose-700 font-medium block">CRITICAL</span>
              <span className="font-mono text-xl font-bold text-rose-800 tabular-nums">
                {stats?.byPriority?.CRITICAL ?? 0}
              </span>
            </div>
            <div className="p-3 bg-amber-50/50 rounded-lg border border-amber-100">
              <span className="text-[11px] text-amber-700 font-medium block">HIGH</span>
              <span className="font-mono text-xl font-bold text-amber-800 tabular-nums">
                {stats?.byPriority?.HIGH ?? 0}
              </span>
            </div>
            <div className="p-3 bg-indigo-50/50 rounded-lg border border-indigo-100">
              <span className="text-[11px] text-indigo-700 font-medium block">MEDIUM</span>
              <span className="font-mono text-xl font-bold text-indigo-800 tabular-nums">
                {stats?.byPriority?.MEDIUM ?? 0}
              </span>
            </div>
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
              <span className="text-[11px] text-slate-600 font-medium block">LOW</span>
              <span className="font-mono text-xl font-bold text-slate-700 tabular-nums">
                {stats?.byPriority?.LOW ?? 0}
              </span>
            </div>
          </div>

          {stats?.byDepartment && stats.byDepartment.length > 0 && (
            <div className="pt-3 border-t border-slate-100">
              <span className="text-xs font-semibold text-slate-700 block mb-2">Affected Departments</span>
              <div className="space-y-1.5">
                {stats.byDepartment.slice(0, 4).map((d, i) => (
                  <div key={i} className="flex items-center justify-between text-xs text-slate-600">
                    <span className="truncate max-w-[200px]">{d.name}</span>
                    <span className="font-mono text-slate-800 tabular-nums">{d.count}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Recent Activities Audit Stream */}
      <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Recent Employee Relations Audit Stream</h3>
            <p className="text-xs text-slate-500 mt-0.5">Chronological record of status changes, investigations, and resolutions</p>
          </div>
          <button
            onClick={() => onNavigate('history')}
            className="text-xs font-medium text-indigo-600 hover:text-indigo-800"
          >
            View Full Timeline →
          </button>
        </div>

        <div className="space-y-3">
          {loading ? (
            <div className="py-6 text-center text-xs text-slate-400">Loading audit log...</div>
          ) : !stats?.recentActivities?.length ? (
            <div className="py-6 text-center text-xs text-slate-400">No activity recorded yet.</div>
          ) : (
            stats.recentActivities.map((act) => (
              <div key={act.id} className="flex items-start justify-between p-2.5 rounded-lg hover:bg-slate-50 transition-colors text-xs border border-transparent hover:border-slate-100">
                <div className="space-y-0.5">
                  <div className="font-medium text-slate-900">{act.title}</div>
                  {act.details && <div className="text-slate-500 line-clamp-1">{act.details}</div>}
                </div>
                <div className="text-right shrink-0 text-slate-400 text-[11px]">
                  <div>{formatDate(act.createdAt)}</div>
                  <div>{act.actionByName || 'System'}</div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
