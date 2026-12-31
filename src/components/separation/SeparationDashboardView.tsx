import React from 'react';
import {
  UserMinus,
  FileText,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Building2,
  DollarSign,
  Award,
  Layers,
  ArrowRight,
  TrendingDown,
  Calendar,
  AlertCircle,
  ShieldCheck,
} from 'lucide-react';
import type { SeparationCase, SeparationDashboardStats } from '../../types/separation.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';
import { formatDate } from '../../utils/dateUtils.ts';

interface SeparationDashboardViewProps {
  stats: SeparationDashboardStats | null;
  cases: SeparationCase[];
  onOpenCase: (caseItem: SeparationCase) => void;
  onInitiateCase: () => void;
  onNavigateSubView: (view: any) => void;
}

export const SeparationDashboardView: React.FC<SeparationDashboardViewProps> = ({
  stats,
  cases,
  onOpenCase,
  onInitiateCase,
  onNavigateSubView,
}) => {
  const activeCases = cases.filter(
    (c) => c.status !== 'COMPLETED' && c.status !== 'REJECTED' && c.status !== 'WITHDRAWN' && c.status !== 'CANCELLED'
  );

  const pendingClearancesCount = stats?.pendingClearances ?? 0;
  const pendingSettlementsCount = stats?.pendingFinalSettlements ?? 0;
  const servingNoticeCount = stats?.servingNoticePeriod ?? 0;

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Hero Action Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-amber-950 to-slate-900 rounded-2xl p-6 text-white shadow-md border border-amber-900/40 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-slate-950 uppercase tracking-wider">
              Exit Lifecycle • Active
            </span>
            <span className="text-amber-300 text-xs font-medium">
              Single Source of Truth HRMS
            </span>
          </div>
          <h2 className="text-xl font-bold tracking-tight text-white">
            Employee Lifecycle & Separation Management
          </h2>
          <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
            Institutional governance for resignations, notice periods, departmental clearances, asset recoveries, final dues settlement, and service certificates. Preserves complete historical audit ledgers.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onInitiateCase}
            className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-bold transition-colors flex items-center gap-2 shadow-xs cursor-pointer"
          >
            <UserMinus className="w-4 h-4" />
            <span>Initiate Separation Case</span>
          </button>
        </div>
      </div>

      {/* Pending Resignations Alert Banner */}
      {(stats?.pendingResignations ?? 0) > 0 && (
        <div
          onClick={() => onNavigateSubView('resignations')}
          className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer hover:border-amber-400 transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-100 text-amber-800 rounded-xl">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-amber-950">
                {stats?.pendingResignations} Resignation Request{(stats?.pendingResignations || 0) > 1 ? 's' : ''} Awaiting Approval
              </div>
              <p className="text-[11px] text-amber-800">
                Review and approve or reject pending employee resignations and set confirmed last working dates.
              </p>
            </div>
          </div>
          <span className="px-3 py-1.5 bg-amber-600 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 self-start sm:self-center">
            <span>Review Resignations</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </div>
      )}

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div
          onClick={() => onNavigateSubView('cases')}
          className="p-4 bg-white rounded-xl border border-slate-200 shadow-2xs hover:border-amber-400 transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-slate-500 text-xs font-medium">Active Separations</span>
            <div className="p-2 bg-amber-50 text-amber-600 rounded-lg group-hover:bg-amber-100 transition-colors">
              <UserMinus className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">{stats?.activeCases ?? activeCases.length}</span>
            <span className="text-[11px] text-slate-400">Cases</span>
          </div>
          <span className="text-[11px] text-amber-700 font-medium block mt-1">In lifecycle funnel</span>
        </div>

        <div
          onClick={() => onNavigateSubView('notice-period')}
          className="p-4 bg-white rounded-xl border border-slate-200 shadow-2xs hover:border-indigo-400 transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-slate-500 text-xs font-medium">Serving Notice Period</span>
            <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg group-hover:bg-indigo-100 transition-colors">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">{servingNoticeCount}</span>
            <span className="text-[11px] text-slate-400">Employees</span>
          </div>
          <span className="text-[11px] text-indigo-700 font-medium block mt-1">Active handover period</span>
        </div>

        <div
          onClick={() => onNavigateSubView('clearance')}
          className="p-4 bg-white rounded-xl border border-slate-200 shadow-2xs hover:border-rose-400 transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-slate-500 text-xs font-medium">Pending Clearances</span>
            <div className="p-2 bg-rose-50 text-rose-600 rounded-lg group-hover:bg-rose-100 transition-colors">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">{pendingClearancesCount}</span>
            <span className="text-[11px] text-slate-400">Checklists</span>
          </div>
          <span className="text-[11px] text-rose-700 font-medium block mt-1">IT, Finance, Assets</span>
        </div>

        <div
          onClick={() => onNavigateSubView('settlements')}
          className="p-4 bg-white rounded-xl border border-slate-200 shadow-2xs hover:border-emerald-400 transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-slate-500 text-xs font-medium">Pending Settlements</span>
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg group-hover:bg-emerald-100 transition-colors">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">{pendingSettlementsCount}</span>
            <span className="text-[11px] text-slate-400">Drafts / Approvals</span>
          </div>
          <span className="text-[11px] text-emerald-700 font-medium block mt-1">Final dues processing</span>
        </div>
      </div>

      {/* Main Grid: Active Pipeline & Stage Funnel */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Active Separation Cases */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Active Separation Pipeline</h3>
              <p className="text-xs text-slate-500">Live cases currently undergoing exit management</p>
            </div>
            <button
              onClick={() => onNavigateSubView('cases')}
              className="text-xs text-amber-700 hover:text-amber-900 font-semibold flex items-center gap-1"
            >
              <span>View All Cases</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {activeCases.length === 0 ? (
            <div className="py-12 border-2 border-dashed border-slate-200 rounded-xl text-center text-xs text-slate-400">
              No active separation cases at this time.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden">
              {activeCases.slice(0, 5).map((c) => (
                <div
                  key={c.id}
                  onClick={() => onOpenCase(c)}
                  className="p-3.5 flex items-center justify-between text-xs hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-slate-900">{c.caseNumber}</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900">
                        {formatStatusLabel(c.separationType)}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-700">
                        Stage: {formatStatusLabel(c.currentStage)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-slate-600 text-[11px]">
                      <span className="font-semibold text-slate-800">{c.employeeName}</span>
                      <span>({c.employeeCode})</span>
                      <span>• {c.departmentName}</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] text-slate-400 block">Proposed LWD</span>
                    <span className="font-semibold text-slate-800">{formatDate(c.proposedLastWorkingDate, '—')}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Breakdown by Separation Scenario */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
          <h3 className="font-bold text-slate-900 text-sm">Separation by Category</h3>
          
          <div className="space-y-2.5 text-xs">
            <div
              onClick={() => onNavigateSubView('resignations')}
              className="p-3 bg-slate-50 hover:bg-amber-50 rounded-xl flex items-center justify-between cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                <span className="text-slate-700 font-medium">Resignations</span>
              </div>
              <div className="flex items-center gap-2">
                {(stats?.pendingResignations ?? 0) > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                    {stats?.pendingResignations} pending
                  </span>
                )}
                <span className="font-bold text-slate-900">{stats?.byType?.RESIGNATION ?? 0}</span>
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                <span className="text-slate-700 font-medium">Terminations</span>
              </div>
              <span className="font-bold text-slate-900">{stats?.byType?.TERMINATION ?? 0}</span>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-red-600" />
                <span className="text-slate-700 font-medium">Dismissals (Disciplinary)</span>
              </div>
              <span className="font-bold text-slate-900">{stats?.byType?.DISMISSAL ?? 0}</span>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" />
                <span className="text-slate-700 font-medium">Retirements (Superannuation)</span>
              </div>
              <span className="font-bold text-slate-900">{stats?.byType?.RETIREMENT ?? 0}</span>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                <span className="text-slate-700 font-medium">Contract Expiry</span>
              </div>
              <span className="font-bold text-slate-900">{stats?.byType?.CONTRACT_EXPIRY ?? 0}</span>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-purple-500" />
                <span className="text-slate-700 font-medium">Position Abolition / Redundancy</span>
              </div>
              <span className="font-bold text-slate-900">{stats?.byType?.POSITION_ABOLITION ?? 0}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
