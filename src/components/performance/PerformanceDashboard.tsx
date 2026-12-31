import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  Target,
  Award,
  Users,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ArrowRight,
  Shield,
  Layers,
  ChevronRight,
  Plus,
  RefreshCw,
  Database,
  BarChart3,
  Calendar,
} from 'lucide-react';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { PerformanceSubView } from '../../types/performance.ts';

interface PerformanceDashboardProps {
  onNavigateSubView: (view: PerformanceSubView) => void;
}

export const PerformanceDashboard: React.FC<PerformanceDashboardProps> = ({
  onNavigateSubView,
}) => {
  const { selectedCompany } = useCompany();
  const [stats, setStats] = useState<any>({
    totalCycles: 0,
    totalReviews: 0,
    completedReviews: 0,
    averageScore: 0,
    activePips: 0,
    incrementRecommendations: 0,
    distribution: [],
    recentCycles: [],
  });
  const [loading, setLoading] = useState(true);

  const fetchStats = async () => {
    if (!selectedCompany?.id) return;
    try {
      setLoading(true);
      const res = await fetch(`/api/performance/dashboard/stats?companyId=${selectedCompany.id}`);
      if (res.ok) {
        const data = await res.json();
        setStats(data);
      }
    } catch (err) {
      console.error('Error loading performance stats:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, [selectedCompany?.id]);

  const completionRate =
    stats.totalReviews > 0
      ? Math.round((stats.completedReviews / stats.totalReviews) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-purple-900 via-indigo-900 to-slate-900 rounded-2xl p-6 text-white shadow-xl relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 opacity-10 flex items-center pr-10 pointer-events-none">
          <TrendingUp className="w-64 h-64 text-white" />
        </div>

        <div className="relative z-10">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-3">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 bg-emerald-500/20 border border-emerald-400/30 rounded-full text-xs font-semibold text-emerald-300">
                Connected with Payroll & Movement
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={fetchStats}
                className="p-1.5 bg-white/10 hover:bg-white/20 rounded-lg text-white transition-colors"
                title="Refresh stats"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2.5">
            <Award className="w-7 h-7 text-purple-400" />
            Performance Management & Appraisals
          </h1>
          <p className="mt-1 text-xs text-purple-200/90 max-w-2xl leading-relaxed">
            Standardize organizational goals, evaluate employee competencies, administer multi-stage review workflows,
            calibrate with 9-box talent matrix, and auto-feed approved merit increments directly into Payroll!
          </p>
        </div>
      </div>

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Active Cycles */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Performance Cycles
            </span>
            <div className="w-9 h-9 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
              <Calendar className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">{stats.totalCycles}</span>
            <span className="text-xs text-slate-500 font-medium">Configured</span>
          </div>
          <button
            onClick={() => onNavigateSubView('cycles')}
            className="mt-3 text-xs font-semibold text-purple-600 hover:text-purple-700 flex items-center gap-1 transition-colors"
          >
            <span>Manage cycles</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Reviews & Completion */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Appraisal Completion
            </span>
            <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">{completionRate}%</span>
            <span className="text-xs text-slate-500 font-medium">
              ({stats.completedReviews} / {stats.totalReviews} reviews)
            </span>
          </div>
          <div className="mt-2 w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
            <div
              className="bg-indigo-600 h-1.5 rounded-full transition-all duration-500"
              style={{ width: `${completionRate}%` }}
            />
          </div>
        </div>

        {/* Avg Performance Score */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Org Average Score
            </span>
            <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">{stats.averageScore}%</span>
            <span className="text-xs text-emerald-600 font-medium">Standard Band</span>
          </div>
          <button
            onClick={() => onNavigateSubView('matrix')}
            className="mt-3 text-xs font-semibold text-emerald-600 hover:text-emerald-700 flex items-center gap-1 transition-colors"
          >
            <span>View 9-Box matrix</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Merit Pipeline */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Merit Increments Queued
            </span>
            <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Award className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">{stats.incrementRecommendations}</span>
            <span className="text-xs text-amber-700 font-medium">Ready for Payroll</span>
          </div>
          <button
            onClick={() => onNavigateSubView('increments')}
            className="mt-3 text-xs font-semibold text-amber-600 hover:text-amber-700 flex items-center gap-1 transition-colors"
          >
            <span>Hand off to Payroll</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Grid: Rating Distribution & Quick Workspaces */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Rating Distribution Breakdown */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-6 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-purple-600" />
                Performance Rating Distribution & Calibration
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Current employee distribution across standard corporate performance bands
              </p>
            </div>
            <button
              onClick={() => onNavigateSubView('matrix')}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-lg transition-colors"
            >
              Bell Curve Calibration
            </button>
          </div>

          {stats.distribution && stats.distribution.length > 0 ? (
            <div className="space-y-3 pt-2">
              {stats.distribution.map((item: any, idx: number) => {
                const total = stats.totalReviews || 1;
                const pct = Math.round((item.count / total) * 100);
                const colorMap: Record<string, string> = {
                  Outstanding: 'bg-emerald-500',
                  'Exceeds Expectations': 'bg-blue-500',
                  'Meets Expectations': 'bg-indigo-500',
                  'Needs Improvement': 'bg-amber-500',
                  Unsatisfactory: 'bg-rose-500',
                };
                const bgBar = colorMap[item.rating] || 'bg-slate-400';

                return (
                  <div key={idx} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-slate-800">{item.rating}</span>
                      <span className="text-slate-500 font-mono">
                        {item.count} employees ({pct}%)
                      </span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                      <div
                        className={`${bgBar} h-2 rounded-full transition-all duration-500`}
                        style={{ width: `${Math.max(pct, 4)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-10 text-center text-slate-400 text-xs">
              <Users className="w-8 h-8 mx-auto mb-2 text-slate-300" />
              <span>No appraisal reviews logged yet. Initiate an appraisal cycle to begin reviews.</span>
            </div>
          )}

          {/* Quick Stats Bar */}
          <div className="mt-6 pt-5 border-t border-slate-100 grid grid-cols-3 gap-4 text-center">
            <div className="p-3 bg-slate-50 rounded-lg">
              <span className="text-xs text-slate-500 block">Active PIPs</span>
              <span className="text-base font-bold text-rose-600">{stats.activePips}</span>
            </div>
            <div className="p-3 bg-slate-50 rounded-lg">
              <span className="text-xs text-slate-500 block">Total Evaluated</span>
              <span className="text-base font-bold text-slate-800">{stats.completedReviews}</span>
            </div>
            <div className="p-3 bg-slate-50 rounded-lg">
              <span className="text-xs text-slate-500 block">Awaiting Review</span>
              <span className="text-base font-bold text-amber-600">
                {Math.max(0, stats.totalReviews - stats.completedReviews)}
              </span>
            </div>
          </div>
        </div>

        {/* Quick Launchpad & Workspaces */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-2xs flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-1">
              <Layers className="w-4 h-4 text-purple-600" />
              Quick Module Launchpad
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Direct access into key performance workflows
            </p>

            <div className="space-y-2">
              <button
                onClick={() => onNavigateSubView('reviews')}
                className="w-full text-left p-3 rounded-lg border border-slate-200 hover:border-purple-300 hover:bg-purple-50/30 transition-all flex items-center justify-between group"
              >
                <div>
                  <span className="text-xs font-bold text-slate-900 group-hover:text-purple-700 block">
                    1. Self & Manager Evaluations
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Conduct employee reviews & manager grading
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-purple-600" />
              </button>

              <button
                onClick={() => onNavigateSubView('matrix')}
                className="w-full text-left p-3 rounded-lg border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/30 transition-all flex items-center justify-between group"
              >
                <div>
                  <span className="text-xs font-bold text-slate-900 group-hover:text-indigo-700 block">
                    2. 9-Box Talent Matrix
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Map Performance vs Potential grids
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-600" />
              </button>

              <button
                onClick={() => onNavigateSubView('increments')}
                className="w-full text-left p-3 rounded-lg border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/30 transition-all flex items-center justify-between group"
              >
                <div>
                  <span className="text-xs font-bold text-slate-900 group-hover:text-emerald-700 block">
                    3. Merit Salary Increments
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Hand off ratings into Payroll
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600" />
              </button>

              <button
                onClick={() => onNavigateSubView('pip')}
                className="w-full text-left p-3 rounded-lg border border-slate-200 hover:border-amber-300 hover:bg-amber-50/30 transition-all flex items-center justify-between group"
              >
                <div>
                  <span className="text-xs font-bold text-slate-900 group-hover:text-amber-700 block">
                    4. Performance Improvement (PIP)
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Track 30/60/90-day recovery plans
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-amber-600" />
              </button>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Module Edition: <strong>Enterprise Suite</strong></span>
            <span className="font-semibold text-purple-700">PostgreSQL</span>
          </div>
        </div>
      </div>
    </div>
  );
};
