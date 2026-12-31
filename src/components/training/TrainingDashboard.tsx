import React, { useState, useEffect } from 'react';
import {
  GraduationCap,
  Calendar,
  Users,
  Clock,
  DollarSign,
  AlertTriangle,
  Award,
  FileText,
  Target,
  Plus,
  ArrowRight,
  TrendingUp,
  RefreshCw,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import type {
  TrainingDashboardStats,
  TrainingSubView,
  TrainingSession,
  TrainingCertificationRecord,
} from '../../types/training.ts';

interface TrainingDashboardProps {
  onNavigateSubView: (subView: TrainingSubView) => void;
}

export const TrainingDashboard: React.FC<TrainingDashboardProps> = ({ onNavigateSubView }) => {
  const { authFetch } = useAuth();
  const { currentCompany } = useCompany();

  const [stats, setStats] = useState<TrainingDashboardStats | null>(null);
  const [upcomingSessions, setUpcomingSessions] = useState<TrainingSession[]>([]);
  const [expiringCerts, setExpiringCerts] = useState<TrainingCertificationRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadDashboardData = async () => {
    setIsLoading(true);
    try {
      const compParam = currentCompany ? `?companyId=${currentCompany.id}` : '';

      // 1. Stats
      const statsRes = await authFetch(`/api/training/dashboard/stats${compParam}`);
      if (statsRes.ok) {
        const statsData = await statsRes.json();
        setStats(statsData);
      }

      // 2. Upcoming Sessions
      const sessionsRes = await authFetch(`/api/training/sessions${compParam}&status=SCHEDULED`);
      if (sessionsRes.ok) {
        const sessionsData = await sessionsRes.json();
        setUpcomingSessions(sessionsData.slice(0, 4));
      }

      // 3. Expiring Certs
      const certsRes = await authFetch(`/api/training/certifications${compParam}&status=EXPIRING`);
      if (certsRes.ok) {
        const certsData = await certsRes.json();
        setExpiringCerts(certsData.slice(0, 5));
      }
    } catch (err) {
      console.error('Failed to load training dashboard metrics:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, [currentCompany]);

  return (
    <div className="space-y-6">
      {/* Hero Welcome & Actions Bar */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200">
              Training Intelligence
            </span>
            <span className="text-xs text-slate-500 font-medium">Enterprise Learning Management</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Workforce Competency & Skill Development Center
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time analytics on employee training hours, certification compliance, batch schedules, and budget tracking.
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2.5">
          <button
            onClick={loadDashboardData}
            disabled={isLoading}
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-indigo-600' : ''}`} />
            Refresh
          </button>

          <button
            onClick={() => onNavigateSubView('programs')}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1.5 transition-colors shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Program
          </button>

          <button
            onClick={() => onNavigateSubView('sessions')}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg flex items-center gap-1.5 transition-colors shadow-xs"
          >
            <Calendar className="w-3.5 h-3.5" />
            Schedule Batch
          </button>
        </div>
      </div>

      {/* Expiry Warning Callout if any */}
      {stats && stats.expiringCertificationsCount > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-100 text-amber-700 rounded-lg shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-amber-900">
                {stats.expiringCertificationsCount} Employee Certification(s) Expiring Within 45 Days
              </h4>
              <p className="text-xs text-amber-700 mt-0.5">
                Statutory safety and compliance credentials require mandatory re-certification batches.
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigateSubView('certifications')}
            className="px-3 py-1.5 text-xs font-semibold text-amber-900 bg-amber-200/80 hover:bg-amber-300 rounded-lg flex items-center gap-1 shrink-0"
          >
            View Expirations
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Metric Cards Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {/* Active Programs */}
        <div
          onClick={() => onNavigateSubView('programs')}
          className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs hover:border-indigo-300 hover:shadow-xs cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium">Active Programs</span>
            <div className="p-1.5 bg-indigo-50 text-indigo-600 rounded-md">
              <GraduationCap className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900">
            {isLoading ? '-' : stats?.programsCount ?? 0}
          </div>
          <span className="text-[11px] text-slate-400 mt-1 inline-block">Curriculum catalog</span>
        </div>

        {/* Total Sessions */}
        <div
          onClick={() => onNavigateSubView('sessions')}
          className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs hover:border-indigo-300 hover:shadow-xs cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium">Batches / Sessions</span>
            <div className="p-1.5 bg-blue-50 text-blue-600 rounded-md">
              <Calendar className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900">
            {isLoading ? '-' : stats?.sessionsCount ?? 0}
          </div>
          <span className="text-[11px] text-blue-600 font-semibold mt-1 inline-block">
            {stats?.upcomingSessionsCount ?? 0} upcoming
          </span>
        </div>

        {/* Trained Employees */}
        <div
          onClick={() => onNavigateSubView('enrollment')}
          className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs hover:border-indigo-300 hover:shadow-xs cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium">Employees Trained</span>
            <div className="p-1.5 bg-emerald-50 text-emerald-600 rounded-md">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900">
            {isLoading ? '-' : stats?.trainedEmployeesCount ?? 0}
          </div>
          <span className="text-[11px] text-emerald-600 font-semibold mt-1 inline-block">
            Unique headcount
          </span>
        </div>

        {/* Total Training Hours */}
        <div
          onClick={() => onNavigateSubView('reports')}
          className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs hover:border-indigo-300 hover:shadow-xs cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium">Training Hours</span>
            <div className="p-1.5 bg-purple-50 text-purple-600 rounded-md">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900">
            {isLoading ? '-' : Number(stats?.totalTrainingHours || 0).toFixed(0)}h
          </div>
          <span className="text-[11px] text-slate-400 mt-1 inline-block">Delivered total</span>
        </div>

        {/* Training Costs Invested */}
        <div
          onClick={() => onNavigateSubView('costs')}
          className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs hover:border-indigo-300 hover:shadow-xs cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium">Total Cost</span>
            <div className="p-1.5 bg-amber-50 text-amber-600 rounded-md">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900">
            ${isLoading ? '-' : Number(stats?.totalTrainingCost || 0).toLocaleString()}
          </div>
          <span className="text-[11px] text-slate-400 mt-1 inline-block">Budget utilized</span>
        </div>

        {/* Certifications Active */}
        <div
          onClick={() => onNavigateSubView('certifications')}
          className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs hover:border-indigo-300 hover:shadow-xs cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium">Certifications</span>
            <div className="p-1.5 bg-teal-50 text-teal-600 rounded-md">
              <Award className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900">
            {isLoading ? '-' : stats?.activeCertificationsCount ?? 0}
          </div>
          <span className="text-[11px] text-teal-600 font-semibold mt-1 inline-block">
            Compliant records
          </span>
        </div>
      </div>

      {/* Two Columns: Upcoming Batches & Pending Action Pipeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Upcoming Training Batches */}
        <div className="lg:col-span-7 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Scheduled Training Batches</h3>
              <p className="text-xs text-slate-500 mt-0.5">Upcoming instructor-led and online cohorts</p>
            </div>
            <button
              onClick={() => onNavigateSubView('calendar')}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
            >
              Open Calendar
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>

          {upcomingSessions.length === 0 ? (
            <div className="py-12 text-center text-slate-400 bg-slate-50/60 rounded-xl border border-dashed border-slate-200">
              <Calendar className="w-8 h-8 mx-auto text-slate-300 mb-2" />
              <p className="text-sm font-medium text-slate-600">No scheduled batches found</p>
              <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                Schedule a new training batch to begin tracking employee cohorts.
              </p>
              <button
                onClick={() => onNavigateSubView('sessions')}
                className="mt-3.5 px-3 py-1.5 text-xs font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-lg inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Schedule Session
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {upcomingSessions.map((session) => (
                <div
                  key={session.id}
                  className="p-4 rounded-xl border border-slate-200/80 hover:border-slate-300 bg-white hover:bg-slate-50/50 transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 text-slate-700">
                        {session.batchNumber}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          session.deliveryMode === 'VIRTUAL'
                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        {session.deliveryMode}
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-slate-900">{session.sessionTitle}</h4>
                    <div className="text-xs text-slate-500 flex items-center gap-3">
                      <span>
                        Dates: <strong className="text-slate-700">{formatDate(session.startDate)}</strong> to{' '}
                        <strong className="text-slate-700">{formatDate(session.endDate)}</strong>
                      </span>
                      <span>
                        Duration: <strong className="text-slate-700">{session.totalDurationHours} hrs</strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto gap-2">
                    <div className="text-right">
                      <span className="text-xs text-slate-400">Enrollment</span>
                      <div className="text-sm font-bold text-indigo-700">
                        {session.enrolledCount} / {session.maxCapacity} seats
                      </div>
                    </div>
                    <button
                      onClick={() => onNavigateSubView('enrollment')}
                      className="px-2.5 py-1 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-md"
                    >
                      Manage
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Training Needs & Workflow Pipeline */}
        <div className="lg:col-span-5 space-y-6">
          {/* Quick Action Matrix Card */}
          <div className="bg-linear-to-br from-indigo-900 via-slate-900 to-slate-900 text-white p-6 rounded-2xl shadow-sm border border-indigo-800/40">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Target className="w-5 h-5 text-indigo-400" />
              Learning & Development Hub
            </h3>
            <p className="text-xs text-indigo-200/80 mt-1">
              Direct connection with Appraisal Cycles, Employee Master, and Leave Balances.
            </p>

            <div className="grid grid-cols-2 gap-2 mt-4 pt-4 border-t border-indigo-800/50">
              <button
                onClick={() => onNavigateSubView('needs')}
                className="p-3 rounded-xl bg-slate-800/70 hover:bg-slate-700/80 text-left transition-colors border border-slate-700"
              >
                <div className="text-xs font-medium text-slate-300">TNI / TNA</div>
                <div className="text-lg font-bold text-white mt-0.5">{stats?.openNeedsCount ?? 0} Needs</div>
                <span className="text-[10px] text-indigo-300 flex items-center gap-1 mt-1">
                  Identify Gaps <ArrowRight className="w-2.5 h-2.5" />
                </span>
              </button>

              <button
                onClick={() => onNavigateSubView('requests')}
                className="p-3 rounded-xl bg-slate-800/70 hover:bg-slate-700/80 text-left transition-colors border border-slate-700"
              >
                <div className="text-xs font-medium text-slate-300">Approvals</div>
                <div className="text-lg font-bold text-white mt-0.5">{stats?.pendingRequestsCount ?? 0} Pending</div>
                <span className="text-[10px] text-amber-300 flex items-center gap-1 mt-1">
                  Review Queue <ArrowRight className="w-2.5 h-2.5" />
                </span>
              </button>

              <button
                onClick={() => onNavigateSubView('skills')}
                className="p-3 rounded-xl bg-slate-800/70 hover:bg-slate-700/80 text-left transition-colors border border-slate-700"
              >
                <div className="text-xs font-medium text-slate-300">Skills Matrix</div>
                <div className="text-sm font-bold text-white mt-0.5">Proficiency 1-5</div>
                <span className="text-[10px] text-emerald-300 flex items-center gap-1 mt-1">
                  View Matrix <ArrowRight className="w-2.5 h-2.5" />
                </span>
              </button>

              <button
                onClick={() => onNavigateSubView('idp')}
                className="p-3 rounded-xl bg-slate-800/70 hover:bg-slate-700/80 text-left transition-colors border border-slate-700"
              >
                <div className="text-xs font-medium text-slate-300">IDP Plans</div>
                <div className="text-lg font-bold text-white mt-0.5">{stats?.activeIdpsCount ?? 0} Active</div>
                <span className="text-[10px] text-purple-300 flex items-center gap-1 mt-1">
                  Career Plans <ArrowRight className="w-2.5 h-2.5" />
                </span>
              </button>
            </div>
          </div>

          {/* Expiring Certifications List Preview */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-600" />
                Certificates Expiring Soon
              </h3>
              <button
                onClick={() => onNavigateSubView('certifications')}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-800"
              >
                View All
              </button>
            </div>

            {expiringCerts.length === 0 ? (
              <p className="text-xs text-slate-400 py-3 text-center">
                All employee certifications are currently valid and compliant.
              </p>
            ) : (
              <div className="space-y-2.5">
                {expiringCerts.map((cert) => (
                  <div
                    key={cert.id}
                    className="p-2.5 rounded-lg border border-amber-200/80 bg-amber-50/40 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-bold text-slate-900">{cert.employeeName || 'Employee'}</div>
                      <div className="text-[11px] text-slate-500">{cert.certificateName}</div>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded">
                        Exp: {formatDate(cert.expiryDate)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
