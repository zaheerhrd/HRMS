import React from 'react';
import {
  Scale,
  AlertTriangle,
  Send,
  Shield,
  Calendar,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  FileText,
  Clock,
  Users,
  Award,
} from 'lucide-react';
import type { DisciplineDashboardStats, DisciplineCase } from '../../types/discipline.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface DisciplineDashboardViewProps {
  stats: DisciplineDashboardStats | null;
  cases: DisciplineCase[];
  onNavigateSubView: (view: any) => void;
  onOpenCase: (caseItem: DisciplineCase) => void;
  onInitiateCase: () => void;
}

export const DisciplineDashboardView: React.FC<DisciplineDashboardViewProps> = ({
  stats,
  cases,
  onNavigateSubView,
  onOpenCase,
  onInitiateCase,
}) => {
  return (
    <div className="space-y-6">
      {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div
          onClick={() => onNavigateSubView('cases')}
          className="p-4 bg-slate-900 border border-slate-800 rounded-xl hover:border-slate-700 cursor-pointer transition-all shadow-xs"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Total Cases</span>
            <div className="w-8 h-8 rounded-lg bg-indigo-500/20 text-indigo-400 flex items-center justify-center">
              <Scale className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold text-white font-mono">{stats?.totalCases || 0}</span>
            <span className="text-xs text-slate-500 ml-2">({stats?.activeCases || 0} Active)</span>
          </div>
        </div>

        <div
          onClick={() => onNavigateSubView('notices')}
          className="p-4 bg-slate-900 border border-slate-800 rounded-xl hover:border-slate-700 cursor-pointer transition-all shadow-xs"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-amber-400">Show Cause Pending</span>
            <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center">
              <Send className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold text-amber-300 font-mono">{stats?.pendingShowCause || 0}</span>
            <span className="text-xs text-slate-500 ml-2">Due responses</span>
          </div>
        </div>

        <div
          onClick={() => onNavigateSubView('investigations')}
          className="p-4 bg-slate-900 border border-slate-800 rounded-xl hover:border-slate-700 cursor-pointer transition-all shadow-xs"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-purple-400">Investigations</span>
            <div className="w-8 h-8 rounded-lg bg-purple-500/20 text-purple-400 flex items-center justify-center">
              <Shield className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold text-purple-300 font-mono">{stats?.pendingInvestigations || 0}</span>
            <span className="text-xs text-slate-500 ml-2">In inquiry</span>
          </div>
        </div>

        <div
          onClick={() => onNavigateSubView('warnings')}
          className="p-4 bg-slate-900 border border-slate-800 rounded-xl hover:border-slate-700 cursor-pointer transition-all shadow-xs"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-orange-400">Active Warnings</span>
            <div className="w-8 h-8 rounded-lg bg-orange-500/20 text-orange-400 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold text-orange-300 font-mono">{stats?.activeWarnings || 0}</span>
            <span className="text-xs text-slate-500 ml-2">Under observation</span>
          </div>
        </div>
      </div>

      {/* Secondary KPI Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div
          onClick={() => onNavigateSubView('hearings')}
          className="p-3 bg-slate-900/60 border border-slate-800 rounded-lg flex items-center justify-between cursor-pointer hover:bg-slate-800/40"
        >
          <div>
            <span className="text-[11px] text-slate-400">Scheduled Hearings</span>
            <div className="text-lg font-bold text-white font-mono">{stats?.pendingHearings || 0}</div>
          </div>
          <Calendar className="w-4 h-4 text-indigo-400" />
        </div>

        <div
          onClick={() => onNavigateSubView('decisions')}
          className="p-3 bg-slate-900/60 border border-slate-800 rounded-lg flex items-center justify-between cursor-pointer hover:bg-slate-800/40"
        >
          <div>
            <span className="text-[11px] text-slate-400">Pending Decisions</span>
            <div className="text-lg font-bold text-teal-400 font-mono">{stats?.pendingDecisions || 0}</div>
          </div>
          <CheckCircle2 className="w-4 h-4 text-teal-400" />
        </div>

        <div
          onClick={() => onNavigateSubView('appeals')}
          className="p-3 bg-slate-900/60 border border-slate-800 rounded-lg flex items-center justify-between cursor-pointer hover:bg-slate-800/40"
        >
          <div>
            <span className="text-[11px] text-slate-400">Pending Appeals</span>
            <div className="text-lg font-bold text-pink-400 font-mono">{stats?.activeAppeals || 0}</div>
          </div>
          <FileText className="w-4 h-4 text-pink-400" />
        </div>

        <div
          onClick={() => onNavigateSubView('cases')}
          className="p-3 bg-slate-900/60 border border-slate-800 rounded-lg flex items-center justify-between cursor-pointer hover:bg-slate-800/40"
        >
          <div>
            <span className="text-[11px] text-slate-400">Closed Cases</span>
            <div className="text-lg font-bold text-emerald-400 font-mono">{stats?.closedThisQuarter || 0}</div>
          </div>
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
        </div>
      </div>

      {/* Main Breakdown & Recent Cases */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Stage & Severity Breakdown */}
        <div className="lg:col-span-1 space-y-4">
          <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl space-y-3">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center justify-between">
              <span>Severity Breakdown</span>
              <AlertCircle className="w-3.5 h-3.5 text-slate-400" />
            </h3>
            <div className="space-y-2">
              {[
                { label: 'Gross Misconduct', key: 'GROSS_MISCONDUCT', count: stats?.bySeverity?.GROSS_MISCONDUCT || 0, color: 'bg-red-500' },
                { label: 'Major Violations', key: 'MAJOR', count: stats?.bySeverity?.MAJOR || 0, color: 'bg-orange-500' },
                { label: 'Moderate Infractions', key: 'MODERATE', count: stats?.bySeverity?.MODERATE || 0, color: 'bg-amber-500' },
                { label: 'Minor Issues', key: 'MINOR', count: stats?.bySeverity?.MINOR || 0, color: 'bg-blue-500' },
              ].map((item) => (
                <div key={item.key} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${item.color}`} />
                    <span className="text-slate-300">{item.label}</span>
                  </div>
                  <span className="font-mono font-bold text-white">{item.count}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl space-y-3">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center justify-between">
              <span>Stage Distribution</span>
              <Clock className="w-3.5 h-3.5 text-slate-400" />
            </h3>
            <div className="space-y-2 text-xs">
              {Object.entries(stats?.byStage || {}).map(([stage, count]) => (
                <div key={stage} className="flex items-center justify-between">
                  <span className="text-slate-400">{formatStatusLabel(stage)}</span>
                  <span className="font-mono text-slate-200">{count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Recent Disciplinary Cases Feed */}
        <div className="lg:col-span-2 p-5 bg-slate-900 border border-slate-800 rounded-xl space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Scale className="w-4 h-4 text-indigo-400" />
              <span>Recent Disciplinary Cases</span>
            </h3>
            <button
              onClick={() => onNavigateSubView('cases')}
              className="text-xs text-indigo-400 hover:text-indigo-300 font-medium"
            >
              View All Cases →
            </button>
          </div>

          <div className="divide-y divide-slate-800">
            {cases.slice(0, 6).map((c) => (
              <div
                key={c.id}
                onClick={() => onOpenCase(c)}
                className="py-3 flex items-center justify-between hover:bg-slate-800/40 px-2 rounded-lg cursor-pointer transition-colors"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-indigo-400">{c.caseNumber}</span>
                    <span className="text-xs font-semibold text-white">{c.employeeName}</span>
                    <span className="text-[10px] text-slate-400 font-mono">({c.employeeCode})</span>
                  </div>
                  <p className="text-xs text-slate-300 line-clamp-1">{c.allegedViolation}</p>
                </div>
                <div className="text-right space-y-1">
                  <span className="text-[10px] bg-slate-800 text-slate-300 px-2 py-0.5 rounded font-medium">
                    {formatStatusLabel(c.currentStage)}
                  </span>
                  <div className="text-[10px] text-slate-500 font-mono">{formatDate(c.incidentDate)}</div>
                </div>
              </div>
            ))}
            {cases.length === 0 && (
              <div className="py-8 text-center text-slate-500 text-xs">No disciplinary cases recorded.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
