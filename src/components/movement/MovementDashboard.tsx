import React, { useState, useEffect } from 'react';
import {
  ArrowRightLeft,
  TrendingUp,
  TrendingDown,
  Building2,
  MapPin,
  Clock,
  UserCheck,
  CheckCircle2,
  AlertCircle,
  Plus,
  ArrowRight,
  Shield,
  Layers,
  Sparkles,
  Users,
  Award,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { MovementDashboardStats, EmployeeMovementRequest, MovementSubView } from '../../types/movement.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface MovementDashboardProps {
  onNavigateSubView: (subView: MovementSubView) => void;
  onOpenInitiateModal?: () => void;
}

export const MovementDashboard: React.FC<MovementDashboardProps> = ({
  onNavigateSubView,
  onOpenInitiateModal,
}) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [stats, setStats] = useState<MovementDashboardStats>({
    pendingRequests: 0,
    transfersThisMonth: 0,
    promotionsThisMonth: 0,
    demotionsCount: 0,
    positionChangesCount: 0,
    gradeChangesCount: 0,
    managerChangesCount: 0,
    activeTemporaryAssignments: 0,
    pendingApprovalsCount: 0,
    upcomingEffectiveMovements: 0,
    criticalPositionsCount: 0,
    totalSuccessorsCount: 0,
    readyNowSuccessorsCount: 0,
    successionBenchStrengthPct: 0,
  });

  const [recentRequests, setRecentRequests] = useState<EmployeeMovementRequest[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchDashboardData = async () => {
    if (!selectedCompanyId) return;
    try {
      setLoading(true);
      const [statsRes, reqsRes] = await Promise.all([
        authFetch(`/api/movement/stats?companyId=${selectedCompanyId}`),
        authFetch(`/api/movement/requests?companyId=${selectedCompanyId}`),
      ]);

      if (statsRes.ok) {
        const statsData = await statsRes.json();
        setStats(statsData);
      }
      if (reqsRes.ok) {
        const reqsData = await reqsRes.json();
        setRecentRequests(reqsData.slice(0, 6));
      }
    } catch (err) {
      console.error('Error loading movement dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [selectedCompanyId]);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'APPROVED':
        return <span className="px-2 py-0.5 text-[11px] font-bold bg-emerald-100 text-emerald-800 rounded">Approved</span>;
      case 'IMPLEMENTED':
        return <span className="px-2 py-0.5 text-[11px] font-bold bg-blue-100 text-blue-800 rounded">Implemented</span>;
      case 'REJECTED':
        return <span className="px-2 py-0.5 text-[11px] font-bold bg-rose-100 text-rose-800 rounded">Rejected</span>;
      case 'APPROVAL_PENDING':
      case 'SUBMITTED':
      case 'UNDER_REVIEW':
        return <span className="px-2 py-0.5 text-[11px] font-bold bg-amber-100 text-amber-800 rounded">Pending Approval</span>;
      default:
        return <span className="px-2 py-0.5 text-[11px] font-bold bg-slate-100 text-slate-700 rounded">{status}</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Quick Actions */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-purple-950 text-white rounded-2xl p-6 shadow-xl relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-[10px] font-extrabold uppercase tracking-widest bg-purple-500/30 text-purple-300 border border-purple-400/30 px-2 py-0.5 rounded">
                Core HRMS Module
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              Employee Movement & Career Management
            </h1>
            <p className="text-slate-300 text-sm max-w-2xl mt-1 leading-relaxed">
              Orchestrate department transfers, plant relocations, merit promotions, job position transitions,
              temporary assignments, and organizational succession planning with full historical integrity.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => onNavigateSubView('requests')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl shadow-lg transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Initiate Movement</span>
            </button>

            <button
              onClick={() => onNavigateSubView('approvals')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-purple-600/80 hover:bg-purple-600 text-white text-xs font-bold rounded-xl shadow-lg transition-all cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Approvals Queue ({stats.pendingApprovalsCount})</span>
            </button>
          </div>
        </div>
      </div>

      {/* Primary KPI Metrics Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 gap-4">
        {/* Pending Requests */}
        <div
          onClick={() => onNavigateSubView('requests')}
          className="bg-white border border-slate-200 hover:border-amber-400 p-4 rounded-xl shadow-xs transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Pending Movements</span>
            <div className="p-2 bg-amber-50 text-amber-600 rounded-lg group-hover:scale-110 transition-transform">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900">{stats.pendingRequests}</div>
          <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
            <span>Awaiting supervisor or HR review</span>
          </div>
        </div>

        {/* Promotions */}
        <div
          onClick={() => onNavigateSubView('promotions')}
          className="bg-white border border-slate-200 hover:border-purple-400 p-4 rounded-xl shadow-xs transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Promotions</span>
            <div className="p-2 bg-purple-50 text-purple-600 rounded-lg group-hover:scale-110 transition-transform">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-purple-900">{stats.promotionsThisMonth}</div>
          <div className="text-[11px] text-purple-700 mt-1 flex items-center gap-1 font-medium">
            <span>Merit & appraisal progression</span>
          </div>
        </div>

        {/* Transfers */}
        <div
          onClick={() => onNavigateSubView('transfers')}
          className="bg-white border border-slate-200 hover:border-indigo-400 p-4 rounded-xl shadow-xs transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Transfers</span>
            <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg group-hover:scale-110 transition-transform">
              <ArrowRightLeft className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-indigo-900">{stats.transfersThisMonth}</div>
          <div className="text-[11px] text-indigo-700 mt-1 flex items-center gap-1 font-medium">
            <span>Dept & Plant/Location relocations</span>
          </div>
        </div>

        {/* Temporary Assignments */}
        <div
          onClick={() => onNavigateSubView('temporary-assignments')}
          className="bg-white border border-slate-200 hover:border-blue-400 p-4 rounded-xl shadow-xs transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Temporary & Acting</span>
            <div className="p-2 bg-blue-50 text-blue-600 rounded-lg group-hover:scale-110 transition-transform">
              <UserCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-blue-900">{stats.activeTemporaryAssignments}</div>
          <div className="text-[11px] text-blue-700 mt-1 flex items-center gap-1 font-medium">
            <span>Acting roles & project secondments</span>
          </div>
        </div>
      </div>

      {/* Succession Readiness & Bench Card */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-1 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-purple-600" />
                <h3 className="font-bold text-slate-900 text-sm">Succession Bench Strength</h3>
              </div>
              <span className="text-[10px] font-extrabold uppercase bg-purple-100 text-purple-800 px-2 py-0.5 rounded">
                Leadership
              </span>
            </div>

            <div className="space-y-4 my-4">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-slate-500 font-medium">Critical Positions</span>
                <span className="text-sm font-black text-slate-800">{stats.criticalPositionsCount}</span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-slate-500 font-medium">Total Successor Pipeline</span>
                <span className="text-sm font-black text-slate-800">{stats.totalSuccessorsCount}</span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-emerald-700 font-bold">Ready-Now Candidates</span>
                <span className="text-sm font-black text-emerald-700">{stats.readyNowSuccessorsCount}</span>
              </div>

              {/* Progress bar */}
              <div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 mb-1">
                  <span>Bench Coverage Ratio</span>
                  <span>{stats.successionBenchStrengthPct}%</span>
                </div>
                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-purple-600 to-indigo-600 rounded-full"
                    style={{ width: `${Math.min(100, stats.successionBenchStrengthPct)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigateSubView('succession-planning')}
            className="w-full mt-2 py-2 px-3 bg-purple-50 hover:bg-purple-100 text-purple-800 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <span>Open Succession Pipeline</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Quick Launchpad to 9 Functional Sub-Modules */}
        <div className="md:col-span-2 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-600" />
              <span>Movement Functional Modules</span>
            </h3>
            <span className="text-xs text-slate-400">16 Integrated Sub-Views</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <button
              onClick={() => onNavigateSubView('transfers')}
              className="p-3 border border-slate-100 rounded-xl hover:bg-indigo-50/50 hover:border-indigo-200 text-left transition-all cursor-pointer group"
            >
              <div className="text-xs font-bold text-slate-800 group-hover:text-indigo-600">Transfers</div>
              <div className="text-[11px] text-slate-400">Department & Plant</div>
            </button>

            <button
              onClick={() => onNavigateSubView('promotions')}
              className="p-3 border border-slate-100 rounded-xl hover:bg-purple-50/50 hover:border-purple-200 text-left transition-all cursor-pointer group"
            >
              <div className="text-xs font-bold text-slate-800 group-hover:text-purple-600">Promotions</div>
              <div className="text-[11px] text-slate-400">Appraisal & Merit</div>
            </button>

            <button
              onClick={() => onNavigateSubView('position-changes')}
              className="p-3 border border-slate-100 rounded-xl hover:bg-blue-50/50 hover:border-blue-200 text-left transition-all cursor-pointer group"
            >
              <div className="text-xs font-bold text-slate-800 group-hover:text-blue-600">Position Changes</div>
              <div className="text-[11px] text-slate-400">Headcount & Roles</div>
            </button>

            <button
              onClick={() => onNavigateSubView('designation-changes')}
              className="p-3 border border-slate-100 rounded-xl hover:bg-amber-50/50 hover:border-amber-200 text-left transition-all cursor-pointer group"
            >
              <div className="text-xs font-bold text-slate-800 group-hover:text-amber-600">Designations</div>
              <div className="text-[11px] text-slate-400">Re-designations</div>
            </button>

            <button
              onClick={() => onNavigateSubView('grade-changes')}
              className="p-3 border border-slate-100 rounded-xl hover:bg-emerald-50/50 hover:border-emerald-200 text-left transition-all cursor-pointer group"
            >
              <div className="text-xs font-bold text-slate-800 group-hover:text-emerald-600">Grade Changes</div>
              <div className="text-[11px] text-slate-400">Levels & Scales</div>
            </button>

            <button
              onClick={() => onNavigateSubView('reporting-manager-changes')}
              className="p-3 border border-slate-100 rounded-xl hover:bg-sky-50/50 hover:border-sky-200 text-left transition-all cursor-pointer group"
            >
              <div className="text-xs font-bold text-slate-800 group-hover:text-sky-600">Reporting Hierarchy</div>
              <div className="text-[11px] text-slate-400">Manager Changes</div>
            </button>

            <button
              onClick={() => onNavigateSubView('temporary-assignments')}
              className="p-3 border border-slate-100 rounded-xl hover:bg-violet-50/50 hover:border-violet-200 text-left transition-all cursor-pointer group"
            >
              <div className="text-xs font-bold text-slate-800 group-hover:text-violet-600">Temporary Duty</div>
              <div className="text-[11px] text-slate-400">Acting & Project</div>
            </button>

            <button
              onClick={() => onNavigateSubView('career-history')}
              className="p-3 border border-slate-100 rounded-xl hover:bg-pink-50/50 hover:border-pink-200 text-left transition-all cursor-pointer group"
            >
              <div className="text-xs font-bold text-slate-800 group-hover:text-pink-600">Career History</div>
              <div className="text-[11px] text-slate-400">Chronological Journey</div>
            </button>

            <button
              onClick={() => onNavigateSubView('salary-revisions')}
              className="p-3 border border-slate-100 rounded-xl hover:bg-teal-50/50 hover:border-teal-200 text-left transition-all cursor-pointer group"
            >
              <div className="text-xs font-bold text-slate-800 group-hover:text-teal-600">Salary Revisions</div>
              <div className="text-[11px] text-slate-400">Payroll Integration</div>
            </button>
          </div>
        </div>
      </div>

      {/* Recent Movement Requests Table */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-slate-900 text-sm">Recent Movement Transactions</h3>
            <p className="text-xs text-slate-500">Live requests transitioning through approval or implementation</p>
          </div>

          <button
            onClick={() => onNavigateSubView('requests')}
            className="text-xs font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 cursor-pointer"
          >
            <span>View All Requests</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {loading ? (
          <div className="p-8 text-center text-slate-400 text-xs">Loading movement transactions...</div>
        ) : recentRequests.length === 0 ? (
          <div className="p-8 text-center text-slate-500 text-sm">
            <p className="font-medium">No movement requests recorded yet.</p>
            <p className="text-xs text-slate-400 mt-1">Initiate a transfer, promotion, or reassignment above.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-100">
                <tr>
                  <th className="py-3 px-4">Request #</th>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Movement Type</th>
                  <th className="py-3 px-4">Current → Proposed</th>
                  <th className="py-3 px-4">Effective Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentRequests.map((req) => (
                  <tr key={req.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-indigo-600">{req.requestNumber}</td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{req.employeeName}</div>
                      <div className="text-[10px] text-slate-400 font-mono">{req.employeeCode}</div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-bold text-slate-700">
                        {formatStatusLabel(req.movementType)}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-600 flex items-center gap-1.5 flex-wrap">
                        <span className="bg-slate-100 px-1.5 py-0.5 rounded text-[11px]">
                          {req.currentDepartmentName || req.currentDesignationName || 'Current'}
                        </span>
                        <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className="bg-indigo-50 text-indigo-800 font-semibold px-1.5 py-0.5 rounded text-[11px]">
                          {req.proposedDepartmentName || req.proposedDesignationName || 'Proposed'}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-600 font-medium">{formatDate(req.effectiveDate)}</td>
                    <td className="py-3 px-4">{getStatusBadge(req.status)}</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => onNavigateSubView('requests')}
                        className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
