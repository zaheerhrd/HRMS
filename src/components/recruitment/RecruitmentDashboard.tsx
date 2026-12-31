import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { RecruitmentDashboardStats } from '../../types/recruitment.ts';
import {
  Users,
  Briefcase,
  FileCheck2,
  Calendar,
  CheckCircle2,
  Clock,
  Sparkles,
  ArrowRight,
  TrendingUp,
  FileText,
  UserCheck,
  AlertCircle,
  ShieldCheck,
  Building2,
  Award,
} from 'lucide-react';

interface RecruitmentDashboardProps {
  onNavigateSubView: (subView: string) => void;
  onRefreshData?: () => void;
}

export const RecruitmentDashboard: React.FC<RecruitmentDashboardProps> = ({
  onNavigateSubView,
  onRefreshData,
}) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId, selectedCompany } = useCompany();

  const [stats, setStats] = useState<RecruitmentDashboardStats>({
    openRequisitions: 0,
    openVacancies: 0,
    totalCandidates: 0,
    activeApplications: 0,
    screeningPending: 0,
    interviewsScheduled: 0,
    testsPending: 0,
    selectionPending: 0,
    offersIssued: 0,
    offersAccepted: 0,
    preEmploymentPending: 0,
    readyToJoin: 0,
    hiredCount: 0,
    pipelineStages: [],
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchStats = async () => {
    try {
      setLoading(true);
      setError(null);
      const q = selectedCompanyId ? `?companyId=${selectedCompanyId}` : '';
      const res = await authFetch(`/api/recruitment/stats${q}`);
      if (res.ok) {
        const data = await res.json();
        setStats(data);
      } else {
        const err = await res.json();
        setError(err.error || 'Failed to load recruitment dashboard');
      }
    } catch (e: any) {
      setError(e.message || 'Error fetching recruitment stats');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, [selectedCompanyId]);

  const getStageColor = (stage: string) => {
    switch (stage) {
      case 'NEW':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'SCREENING':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'SHORTLISTED':
        return 'bg-indigo-50 text-indigo-700 border-indigo-200';
      case 'TEST':
        return 'bg-purple-50 text-purple-700 border-purple-200';
      case 'INTERVIEW':
        return 'bg-cyan-50 text-cyan-700 border-cyan-200';
      case 'SELECTION':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'OFFER':
        return 'bg-teal-50 text-teal-700 border-teal-200';
      case 'PRE_EMPLOYMENT':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      case 'JOINING':
        return 'bg-orange-50 text-orange-700 border-orange-200';
      case 'JOINED':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300 font-bold';
      default:
        return 'bg-slate-50 text-slate-700 border-slate-200';
    }
  };

  return (
    <div className="space-y-6">
      {/* Hero Welcome Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-2xl p-6 sm:p-7 text-white shadow-md relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 mb-2">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Recruitment & Hiring Lifecycle</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
              Talent Acquisition & Manpower Operations
            </h2>
            <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
              End-to-end recruitment lifecycle from departmental manpower requisitions and job postings,
              through candidate screenings, technical evaluations, interview panels, and offer letters, to automated employee onboarding conversion.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigateSubView('requisitions')}
              className="px-3.5 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors shadow-sm flex items-center gap-1.5"
            >
              <Briefcase className="w-4 h-4" />
              <span>Raise Requisition</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateSubView('candidates')}
              className="px-3.5 py-2 text-xs font-semibold bg-white/10 hover:bg-white/20 text-white rounded-lg border border-white/20 transition-colors flex items-center gap-1.5"
            >
              <Users className="w-4 h-4" />
              <span>Add Candidate</span>
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-center gap-3 text-red-700 text-sm">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Primary KPI Stats Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div
          onClick={() => onNavigateSubView('requisitions')}
          className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs hover:border-indigo-300 hover:shadow-xs cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Requisitions</span>
            <FileText className="w-4 h-4 text-indigo-500" />
          </div>
          <span className="text-2xl font-bold text-slate-900 mt-1 block">{stats.openRequisitions}</span>
          <span className="text-[10px] text-slate-400 mt-0.5 block">Approved & In Review</span>
        </div>

        <div
          onClick={() => onNavigateSubView('vacancies')}
          className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs hover:border-indigo-300 hover:shadow-xs cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Open Vacancies</span>
            <Briefcase className="w-4 h-4 text-emerald-500" />
          </div>
          <span className="text-2xl font-bold text-emerald-700 mt-1 block">{stats.openVacancies}</span>
          <span className="text-[10px] text-slate-400 mt-0.5 block">Active headcount openings</span>
        </div>

        <div
          onClick={() => onNavigateSubView('candidates')}
          className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs hover:border-indigo-300 hover:shadow-xs cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Talent Pool</span>
            <Users className="w-4 h-4 text-blue-500" />
          </div>
          <span className="text-2xl font-bold text-blue-700 mt-1 block">{stats.totalCandidates}</span>
          <span className="text-[10px] text-slate-400 mt-0.5 block">Registered candidates</span>
        </div>

        <div
          onClick={() => onNavigateSubView('pipeline')}
          className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs hover:border-indigo-300 hover:shadow-xs cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Applications</span>
            <TrendingUp className="w-4 h-4 text-purple-500" />
          </div>
          <span className="text-2xl font-bold text-purple-700 mt-1 block">{stats.activeApplications}</span>
          <span className="text-[10px] text-slate-400 mt-0.5 block">Active in pipeline</span>
        </div>

        <div
          onClick={() => onNavigateSubView('interviews')}
          className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs hover:border-indigo-300 hover:shadow-xs cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Interviews</span>
            <Calendar className="w-4 h-4 text-cyan-500" />
          </div>
          <span className="text-2xl font-bold text-cyan-700 mt-1 block">{stats.interviewsScheduled}</span>
          <span className="text-[10px] text-slate-400 mt-0.5 block">Scheduled rounds</span>
        </div>

        <div
          onClick={() => onNavigateSubView('offers')}
          className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs hover:border-indigo-300 hover:shadow-xs cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Offers Accepted</span>
            <CheckCircle2 className="w-4 h-4 text-teal-500" />
          </div>
          <span className="text-2xl font-bold text-teal-700 mt-1 block">{stats.offersAccepted}</span>
          <span className="text-[10px] text-slate-400 mt-0.5 block">Ready for onboarding</span>
        </div>
      </div>

      {/* Visual Pipeline Funnel Tracker */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Live Recruitment Pipeline Funnel</h3>
            <p className="text-xs text-slate-500">
              Real-time distribution of candidate applications across progressive selection stages.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSubView('pipeline')}
            className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold flex items-center gap-1"
          >
            <span>Open Pipeline Board</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-11 gap-2">
          {stats.pipelineStages.map((ps) => (
            <div
              key={ps.stage}
              onClick={() => onNavigateSubView('pipeline')}
              className={`p-3 rounded-lg border text-center cursor-pointer transition-all hover:shadow-2xs ${getStageColor(
                ps.stage
              )}`}
            >
              <span className="text-[10px] uppercase font-bold tracking-wider block truncate">
                {ps.stage.replace('_', ' ')}
              </span>
              <span className="text-xl font-bold mt-1 block">{ps.count}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Operational Action Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Requisition to Vacancy */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-3 flex flex-col justify-between">
          <div className="space-y-2">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
              <Building2 className="w-4 h-4" />
            </div>
            <h4 className="font-bold text-sm text-slate-900">1. Manpower & Vacancy Architecture</h4>
            <p className="text-xs text-slate-500 leading-relaxed">
              Verify authorized vs active headcounts directly against the existing Job Position structure.
              Raise requisitions for new or replacement staff with workflow approvals.
            </p>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">
              {stats.openRequisitions} Requisitions • {stats.openVacancies} Vacancies
            </span>
            <button
              type="button"
              onClick={() => onNavigateSubView('vacancies')}
              className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold flex items-center gap-1"
            >
              <span>Manage</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Evaluation & Panel */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-3 flex flex-col justify-between">
          <div className="space-y-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
              <Award className="w-4 h-4" />
            </div>
            <h4 className="font-bold text-sm text-slate-900">2. Structured Assessment & Panel</h4>
            <p className="text-xs text-slate-500 leading-relaxed">
              Assemble interview panels using existing employee records. Evaluate candidates on technical
              knowledge, communication, and leadership with objective scoring and comparisons.
            </p>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">
              {stats.interviewsScheduled} Scheduled • {stats.screeningPending} Screening
            </span>
            <button
              type="button"
              onClick={() => onNavigateSubView('interviews')}
              className="text-xs text-emerald-600 hover:text-emerald-800 font-semibold flex items-center gap-1"
            >
              <span>Interviews</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Verification & Conversion */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-3 flex flex-col justify-between">
          <div className="space-y-2">
            <div className="w-8 h-8 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-600">
              <UserCheck className="w-4 h-4" />
            </div>
            <h4 className="font-bold text-sm text-slate-900">3. Verification & Employee Conversion</h4>
            <p className="text-xs text-slate-500 leading-relaxed">
              Verify mandatory CNIC, degrees, and medical fitness certificates before executing
              one-click candidate-to-employee conversion with controlled EMP-ID generation.
            </p>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">
              {stats.offersAccepted} Accepted • {stats.hiredCount} Converted
            </span>
            <button
              type="button"
              onClick={() => onNavigateSubView('preEmployment')}
              className="text-xs text-teal-600 hover:text-teal-800 font-semibold flex items-center gap-1"
            >
              <span>Onboard</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
