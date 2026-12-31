import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { LeaveStats, LeaveApplication } from '../../types/leave.ts';
import { ApplyLeaveModal } from './ApplyLeaveModal.tsx';
import { AllocateLeaveModal } from './AllocateLeaveModal.tsx';
import { LeaveDetailModal } from './LeaveDetailModal.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import {
  Calendar,
  Clock,
  Users,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Plus,
  RefreshCw,
  TrendingUp,
  FileText,
  DollarSign,
  ArrowRight,
  ShieldCheck,
  ChevronRight,
} from 'lucide-react';

interface LeaveDashboardProps {
  onNavigateSubView: (view: any) => void;
}

export const LeaveDashboard: React.FC<LeaveDashboardProps> = ({ onNavigateSubView }) => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [stats, setStats] = useState<LeaveStats | null>(null);
  const [recentApplications, setRecentApplications] = useState<LeaveApplication[]>([]);
  const [upcomingLeaves, setUpcomingLeaves] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);
  const [isAllocateModalOpen, setIsAllocateModalOpen] = useState(false);
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
  const [duplicates, setDuplicates] = useState<any[]>([]);
  const [resolvingDuplicates, setResolvingDuplicates] = useState(false);

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const [statsRes, appsRes, calRes, dupsRes] = await Promise.all([
        authFetch(`/api/leave/stats${compParam}`),
        authFetch(`/api/leave/applications${compParam}&limit=6`),
        authFetch(`/api/leave/calendar${compParam}`),
        authFetch(`/api/leave/applications/duplicates${compParam}`),
      ]);

      if (statsRes.ok) {
        const data = await statsRes.json();
        setStats(data);
      }
      if (appsRes.ok) {
        const data = await appsRes.json();
        setRecentApplications(data.applications || []);
      }
      if (calRes.ok) {
        const data = await calRes.json();
        const today = new Date().toISOString().split('T')[0];
        const upcoming = (data.leaves || []).filter((l: any) => l.date >= today).slice(0, 5);
        setUpcomingLeaves(upcoming);
      }
      if (dupsRes.ok) {
        const dupsData = await dupsRes.json();
        setDuplicates(dupsData.duplicates || []);
      }
    } catch (err) {
      console.error('Error loading leave dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleResolveDuplicates = async () => {
    if (
      !confirm(
        'Duplicate Resolution Confirmation:\n\nThe system will retain the primary leave application and automatically withdraw duplicate applications for the same date, restoring leave entitlement balances. Continue?'
      )
    ) {
      return;
    }

    setResolvingDuplicates(true);
    try {
      const res = await authFetch('/api/leave/applications/cleanup-duplicates', {
        method: 'POST',
      });
      if (res.ok) {
        const data = await res.json();
        alert(data.message || 'Duplicate leave applications resolved successfully.');
        await fetchDashboardData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to resolve duplicate applications');
      }
    } catch (e: any) {
      alert(e.message || 'Error resolving duplicates');
    } finally {
      setResolvingDuplicates(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [selectedCompany]);

  return (
    <div className="space-y-6">
      {/* Top Banner & Quick Actions */}
      <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 rounded-2xl p-6 text-white shadow-lg flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="bg-blue-500/20 text-blue-300 text-xs font-semibold px-2.5 py-0.5 rounded-md border border-blue-400/30">
              {stats?.leaveCycleType === 'FISCAL_YEAR'
                ? 'Fiscal Year · Jul – Jun'
                : 'Calendar Year · Jan – Dec'}
            </span>
            {stats?.activeLeaveYear && (
              <span className="bg-emerald-500/20 text-emerald-300 text-xs font-semibold px-2.5 py-0.5 rounded-md border border-emerald-400/30 font-mono tabular-nums">
                Active Year: {stats.activeLeaveYear.yearCode} ({formatDate(stats.activeLeaveYear.startDate)} → {formatDate(stats.activeLeaveYear.endDate)})
              </span>
            )}
          </div>
          <h2 className="text-2xl font-bold tracking-tight">Leave Management Dashboard</h2>
          <p className="text-slate-300 text-xs mt-1 max-w-xl">
            Immutable transaction-ledger balance engine, configurable accrual rules, automated holiday &amp; weekend deduction calculation, and attendance sync.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => setIsApplyModalOpen(true)}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Apply for Leave
          </button>
          <button
            onClick={() => setIsAllocateModalOpen(true)}
            className="px-3.5 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-semibold border border-white/20 flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" /> Allow / Allocate Leaves
          </button>
          <button
            onClick={() => onNavigateSubView('accrual')}
            className="px-3.5 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-semibold border border-white/20 flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Run Accrual
          </button>
        </div>
      </div>

      {/* Duplicate Leave Applications Alert & Quick Fix */}
      {duplicates.length > 0 && (
        <div className="bg-rose-50 border-2 border-rose-300 rounded-2xl p-4.5 shadow-sm text-xs text-rose-900">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-rose-600 text-white rounded-xl shadow-xs shrink-0 mt-0.5">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-rose-950 text-sm">
                    {duplicates.length} Duplicate Leave Application{duplicates.length > 1 ? 's' : ''} Detected
                  </span>
                  <span className="bg-rose-100 text-rose-800 text-[10px] font-bold px-2 py-0.5 rounded-full border border-rose-300">
                    Same-Date Conflict
                  </span>
                </div>
                <p className="text-rose-800 leading-relaxed">
                  Employees have multiple active leave applications registered for the same date (e.g.{' '}
                  <strong>{duplicates[0].duplicateApplication?.applicationNumber}</strong> overlaps with{' '}
                  <strong>{duplicates[0].primaryApplication?.applicationNumber}</strong> on date{' '}
                  <strong className="underline">{duplicates[0].overlappingDates}</strong>).
                </p>
              </div>
            </div>
            <button
              onClick={handleResolveDuplicates}
              disabled={resolvingDuplicates}
              className="px-4 py-2.5 bg-rose-700 hover:bg-rose-800 disabled:bg-rose-400 text-white font-bold rounded-xl shadow-xs text-xs flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap self-start sm:self-auto"
            >
              {resolvingDuplicates ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Resolving...
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" /> Resolve & Withdraw Duplicates
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {/* On Leave Today */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider">On Leave Today</span>
            <span className="p-1.5 bg-blue-50 text-blue-600 rounded-lg">
              <Calendar className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-bold text-slate-900">{stats?.onLeaveToday ?? 0}</div>
          <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
            <span>out of {stats?.totalEmployees ?? 0} employees</span>
          </div>
        </div>

        {/* Pending Approvals */}
        <div
          onClick={() => onNavigateSubView('approvals')}
          className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm hover:border-amber-300 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">Pending Approvals</span>
            <span className="p-1.5 bg-amber-50 text-amber-600 rounded-lg">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-bold text-amber-600">{stats?.pendingApprovals ?? 0}</div>
          <div className="text-[11px] text-amber-700 mt-1 flex items-center gap-0.5">
            <span>Action required</span>
            <ChevronRight className="w-3 h-3" />
          </div>
        </div>

        {/* Approved This Month */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Approved (MTD)</span>
            <span className="p-1.5 bg-emerald-50 text-emerald-600 rounded-lg">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-bold text-emerald-600">{stats?.approvedThisMonth ?? 0}</div>
          <div className="text-[11px] text-slate-400 mt-1">This calendar month</div>
        </div>

        {/* Upcoming (14d) */}
        <div
          onClick={() => onNavigateSubView('calendar')}
          className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm hover:border-blue-300 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Upcoming (14d)</span>
            <span className="p-1.5 bg-purple-50 text-purple-600 rounded-lg">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-bold text-purple-700">{stats?.upcomingLeavesCount ?? 0}</div>
          <div className="text-[11px] text-purple-600 mt-1">View calendar</div>
        </div>

        {/* Low Balances */}
        <div
          onClick={() => onNavigateSubView('balances')}
          className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm hover:border-rose-300 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Low Balances</span>
            <span className="p-1.5 bg-rose-50 text-rose-600 rounded-lg">
              <AlertCircle className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-bold text-rose-600">{stats?.lowBalanceCount ?? 0}</div>
          <div className="text-[11px] text-rose-500 mt-1">&lt; 2 days remaining</div>
        </div>

        {/* Pending Encashments */}
        <div
          onClick={() => onNavigateSubView('encashment')}
          className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm hover:border-indigo-300 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Encashments</span>
            <span className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg">
              <DollarSign className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-bold text-indigo-600">{stats?.pendingEncashments ?? 0}</div>
          <div className="text-[11px] text-indigo-600 mt-1">Payroll queue</div>
        </div>
      </div>

      {/* Main Grid: Recent Applications & Upcoming Absences */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Recent Applications */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-blue-600" />
              <h3 className="font-bold text-slate-800 text-sm">Recent Leave Applications</h3>
            </div>
            <button
              onClick={() => onNavigateSubView('applications')}
              className="text-xs text-blue-600 hover:text-blue-700 font-semibold flex items-center gap-1 cursor-pointer"
            >
              View All <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 font-semibold uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-3">Application #</th>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Leave Type</th>
                  <th className="px-4 py-3">Dates</th>
                  <th className="px-4 py-3 text-center">Days</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentApplications.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      No leave applications found. Apply above or initialize demo data.
                    </td>
                  </tr>
                ) : (
                  recentApplications.map((app) => (
                    <tr key={app.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3 font-mono font-bold text-blue-700">{app.applicationNumber}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-800">{app.employeeName}</div>
                        <div className="text-[11px] text-slate-400">{app.departmentName}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold text-white"
                          style={{ backgroundColor: app.colorCode || '#2563EB' }}
                        >
                          {app.leaveTypeCode}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-800 font-medium">
                          {formatDate(app.fromDate)} → {formatDate(app.toDate)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center font-bold text-slate-800">
                        {app.workingDaysDeducted}
                      </td>
                      <td className="px-4 py-3">
                        {app.status === 'APPROVED' && (
                          <span className="px-2 py-0.5 text-[10px] font-semibold bg-emerald-100 text-emerald-800 rounded-full">
                            Approved
                          </span>
                        )}
                        {app.status === 'PENDING_APPROVAL' && (
                          <span className="px-2 py-0.5 text-[10px] font-semibold bg-amber-100 text-amber-800 rounded-full">
                            Pending
                          </span>
                        )}
                        {app.status === 'REJECTED' && (
                          <span className="px-2 py-0.5 text-[10px] font-semibold bg-rose-100 text-rose-800 rounded-full">
                            Rejected
                          </span>
                        )}
                        {app.status === 'CANCELLED' && (
                          <span className="px-2 py-0.5 text-[10px] font-semibold bg-slate-200 text-slate-700 rounded-full">
                            Cancelled
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => setSelectedAppId(app.id)}
                          className="px-2.5 py-1 text-[11px] bg-slate-100 hover:bg-slate-200 font-medium text-slate-700 rounded transition-colors cursor-pointer"
                        >
                          Review
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Column: Upcoming Absences & Quick Links */}
        <div className="space-y-6">
          {/* Upcoming Leaves Widget */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
            <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-100">
              <h4 className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-blue-600" /> Upcoming Absences
              </h4>
              <button
                onClick={() => onNavigateSubView('calendar')}
                className="text-[11px] text-blue-600 hover:underline font-medium"
              >
                Calendar
              </button>
            </div>

            {upcomingLeaves.length === 0 ? (
              <div className="py-6 text-center text-slate-400 text-xs">No upcoming leaves scheduled.</div>
            ) : (
              <div className="space-y-2.5">
                {upcomingLeaves.map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between p-2 bg-slate-50 rounded-lg text-xs">
                    <div>
                      <div className="font-semibold text-slate-800">{item.employeeName}</div>
                      <div className="text-[11px] text-slate-500">
                        {item.leaveTypeName} • {item.departmentName}
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="font-mono font-bold text-blue-700 block">{item.date}</span>
                      <span className="text-[10px] text-slate-400">{item.leaveUnits} day</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Quick Submenu Shortcuts */}
          <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-2 text-xs">
            <h4 className="font-bold text-slate-800 mb-2">Leave Management Submenus</h4>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => onNavigateSubView('types')}
                className="p-2.5 bg-white hover:bg-blue-50 border border-slate-200 rounded-lg font-medium text-slate-700 text-left transition-colors cursor-pointer"
              >
                ⚙️ Leave Types
              </button>
              <button
                onClick={() => onNavigateSubView('policies')}
                className="p-2.5 bg-white hover:bg-blue-50 border border-slate-200 rounded-lg font-medium text-slate-700 text-left transition-colors cursor-pointer"
              >
                📋 Leave Policies
              </button>
              <button
                onClick={() => onNavigateSubView('entitlements')}
                className="p-2.5 bg-white hover:bg-blue-50 border border-slate-200 rounded-lg font-medium text-slate-700 text-left transition-colors cursor-pointer"
              >
                📊 Entitlements
              </button>
              <button
                onClick={() => onNavigateSubView('balances')}
                className="p-2.5 bg-white hover:bg-blue-50 border border-slate-200 rounded-lg font-medium text-slate-700 text-left transition-colors cursor-pointer"
              >
                💳 Balances Matrix
              </button>
              <button
                onClick={() => onNavigateSubView('adjustments')}
                className="p-2.5 bg-white hover:bg-blue-50 border border-slate-200 rounded-lg font-medium text-slate-700 text-left transition-colors cursor-pointer"
              >
                ⚖️ Adjustments
              </button>
              <button
                onClick={() => onNavigateSubView('reports')}
                className="p-2.5 bg-white hover:bg-blue-50 border border-slate-200 rounded-lg font-medium text-slate-700 text-left transition-colors cursor-pointer"
              >
                📈 Ledger Reports
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Modals */}
      <ApplyLeaveModal
        isOpen={isApplyModalOpen}
        onClose={() => setIsApplyModalOpen(false)}
        onSuccess={() => fetchDashboardData()}
      />

      <AllocateLeaveModal
        isOpen={isAllocateModalOpen}
        onClose={() => setIsAllocateModalOpen(false)}
        onSuccess={() => fetchDashboardData()}
      />

      {selectedAppId && (
        <LeaveDetailModal
          isOpen={Boolean(selectedAppId)}
          applicationId={selectedAppId}
          onClose={() => setSelectedAppId(null)}
          onActionComplete={() => fetchDashboardData()}
        />
      )}
    </div>
  );
};
