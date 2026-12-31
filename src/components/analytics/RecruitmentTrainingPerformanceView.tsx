import React, { useState, useEffect } from 'react';
import {
  Briefcase,
  GraduationCap,
  Award,
  TrendingUp,
  FileSpreadsheet,
  RefreshCw,
  Users,
  CheckCircle2,
  Clock,
  PieChart,
} from 'lucide-react';
import {
  RecruitmentAnalyticsSummary,
  TrainingAnalyticsSummary,
  PerformanceAnalyticsSummary,
} from '../../types/analytics';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface RecruitmentTrainingPerformanceViewProps {
  recruitment: RecruitmentAnalyticsSummary | null;
  training: TrainingAnalyticsSummary | null;
  performance: PerformanceAnalyticsSummary | null;
  loading: boolean;
  onRefresh: () => void;
  onExport: () => void;
  initialSection?: 'recruitment' | 'training' | 'performance';
  onSectionChange?: (section: 'recruitment' | 'training' | 'performance') => void;
}

export const RecruitmentTrainingPerformanceView: React.FC<RecruitmentTrainingPerformanceViewProps> = ({
  recruitment,
  training,
  performance,
  loading,
  onRefresh,
  onExport,
  initialSection = 'recruitment',
  onSectionChange,
}) => {
  const [activeSection, setActiveSection] = useState<'recruitment' | 'training' | 'performance'>(initialSection);

  useEffect(() => {
    if (initialSection) {
      setActiveSection(initialSection);
    }
  }, [initialSection]);

  const handleSectionSwitch = (sec: 'recruitment' | 'training' | 'performance') => {
    setActiveSection(sec);
    onSectionChange?.(sec);
  };

  if (loading || !recruitment || !training || !performance) {
    return (
      <div className="flex flex-col items-center justify-center p-16 text-slate-500">
        <RefreshCw className="w-8 h-8 animate-spin text-blue-600 mb-3" />
        <p className="text-sm font-medium">Aggregating talent and development analytics...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Talent Acquisition, Training & Performance</h2>
          <p className="text-xs text-slate-500">
            Hiring efficiency, employee competency development, and institutional performance appraisal ratings.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200">
            <button
              onClick={() => handleSectionSwitch('recruitment')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                activeSection === 'recruitment'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Recruitment
            </button>
            <button
              onClick={() => handleSectionSwitch('training')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                activeSection === 'training'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Training & Development
            </button>
            <button
              onClick={() => handleSectionSwitch('performance')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                activeSection === 'performance'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Performance Appraisals
            </button>
          </div>

          <button
            onClick={onRefresh}
            className="p-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 transition-colors"
            title="Refresh"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onExport}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-medium transition-colors shadow-sm"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export
          </button>
        </div>
      </div>

      {activeSection === 'recruitment' && (
        <div className="space-y-6">
          {/* Key Recruitment KPI Tiles */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-medium text-slate-500">Open Vacancies</span>
              <div className="text-2xl font-bold text-slate-900 mt-1">{recruitment.openVacancies} positions</div>
              <div className="text-xs text-slate-500 mt-0.5">{recruitment.totalRequisitions} Total Requisitions</div>
            </div>

            <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-200 shadow-sm">
              <span className="text-xs font-medium text-emerald-800">Offer Acceptance Rate</span>
              <div className="text-2xl font-bold text-emerald-900 mt-1">{recruitment.offerAcceptanceRate}%</div>
              <div className="text-xs text-emerald-700 mt-0.5">
                {recruitment.offersAccepted} Accepted / {recruitment.offersIssued} Issued
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-medium text-slate-500">Avg Time to Fill</span>
              <div className="text-2xl font-bold text-slate-900 mt-1">{recruitment.averageTimeToFillDays} Days</div>
              <div className="text-xs text-slate-500 mt-0.5">Target: &le; 30 Days</div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-medium text-slate-500">Total Joined Hires</span>
              <div className="text-2xl font-bold text-slate-900 mt-1">{recruitment.joinedCandidates} Candidates</div>
              <div className="text-xs text-slate-500 mt-0.5">{recruitment.candidateConversionRate}% Funnel conversion</div>
            </div>
          </div>

          {/* Recruitment Funnel Stages */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <h3 className="font-semibold text-sm text-slate-900 pb-3 border-b border-slate-100 mb-4 flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-purple-600" />
              Recruitment Conversion Funnel
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-center text-xs">
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
                <span className="text-slate-500 block">1. Applications</span>
                <span className="text-xl font-bold text-slate-900 mt-1 block">{recruitment.totalApplications}</span>
                <span className="text-[11px] text-slate-400">Total received</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
                <span className="text-slate-500 block">2. Shortlisted</span>
                <span className="text-xl font-bold text-blue-700 mt-1 block">{recruitment.shortlistedCandidates}</span>
                <span className="text-[11px] text-slate-400">Pre-screened</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
                <span className="text-slate-500 block">3. Interviewed</span>
                <span className="text-xl font-bold text-indigo-700 mt-1 block">{recruitment.interviewedCandidates}</span>
                <span className="text-[11px] text-slate-400">Panel evaluations</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
                <span className="text-slate-500 block">4. Offers Issued</span>
                <span className="text-xl font-bold text-amber-700 mt-1 block">{recruitment.offersIssued}</span>
                <span className="text-[11px] text-slate-400">{recruitment.offersAccepted} accepted</span>
              </div>
              <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-200">
                <span className="text-emerald-800 font-semibold block">5. Onboarded Hires</span>
                <span className="text-xl font-bold text-emerald-900 mt-1 block">{recruitment.joinedCandidates}</span>
                <span className="text-[11px] text-emerald-700">Formally joined</span>
              </div>
            </div>
          </div>

          {/* Sourcing Channels Effectiveness */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <h3 className="font-semibold text-sm text-slate-900 pb-3 border-b border-slate-100 mb-3">
              Recruitment Sourcing Channel Effectiveness
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                    <th className="py-2.5 px-3">Sourcing Channel</th>
                    <th className="py-2.5 px-3 text-right">Candidates Attracted</th>
                    <th className="py-2.5 px-3 text-right">Successful Hires</th>
                    <th className="py-2.5 px-3 text-right">Conversion %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recruitment.recruitmentSources.map((src, index) => (
                    <tr key={src.source || `src-${index}`} className="hover:bg-slate-50/50">
                      <td className="py-2.5 px-3 font-medium text-slate-800">{formatStatusLabel(src.source)}</td>
                      <td className="py-2.5 px-3 text-right text-slate-600">{src.count}</td>
                      <td className="py-2.5 px-3 text-right font-bold text-slate-900">{src.hires}</td>
                      <td className="py-2.5 px-3 text-right font-semibold text-emerald-700">
                        {src.count > 0 ? ((src.hires / src.count) * 100).toFixed(1) : 0}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeSection === 'training' && (
        <div className="space-y-6">
          {/* Training KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-medium text-slate-500">Trainings Conducted</span>
              <div className="text-2xl font-bold text-slate-900 mt-1">{training.totalPrograms} Programs</div>
              <div className="text-xs text-slate-500 mt-0.5">{training.totalSessions} Total Sessions</div>
            </div>

            <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-200 shadow-sm">
              <span className="text-xs font-medium text-emerald-800">Mandatory Completion</span>
              <div className="text-2xl font-bold text-emerald-900 mt-1">
                {training.mandatoryTrainingCompletionRate}%
              </div>
              <div className="text-xs text-emerald-700 mt-0.5">Safety & Quality SOPs</div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-medium text-slate-500">Training Volume</span>
              <div className="text-2xl font-bold text-slate-900 mt-1">{training.totalTrainingHours} Hours</div>
              <div className="text-xs text-slate-500 mt-0.5">{training.averageHoursPerEmployee} hrs / employee</div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-medium text-slate-500">Feedback Rating</span>
              <div className="text-2xl font-bold text-slate-900 mt-1">{training.averageEvaluationScore} / 5.0</div>
              <div className="text-xs text-slate-500 mt-0.5">Post-session evaluation</div>
            </div>
          </div>

          {/* Training Topic Breakdown */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <h3 className="font-semibold text-sm text-slate-900 pb-3 border-b border-slate-100 mb-3 flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-emerald-600" />
              Training Focus Area Breakdown
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                    <th className="py-2.5 px-3">Subject / Focus Area</th>
                    <th className="py-2.5 px-3 text-right">Sessions Held</th>
                    <th className="py-2.5 px-3 text-right">Trained Attendees</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {training.categoryBreakdown.map((cat, index) => (
                    <tr key={cat.category || `cat-${index}`} className="hover:bg-slate-50/50">
                      <td className="py-2.5 px-3 font-medium text-slate-800">{formatStatusLabel(cat.category)}</td>
                      <td className="py-2.5 px-3 text-right text-slate-700">{cat.sessionsCount}</td>
                      <td className="py-2.5 px-3 text-right font-bold text-slate-900">{cat.attendeesCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeSection === 'performance' && (
        <div className="space-y-6">
          {/* Performance KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-medium text-slate-500">Appraisal Completion</span>
              <div className="text-2xl font-bold text-slate-900 mt-1">{performance.completionRate}%</div>
              <div className="text-xs text-slate-500 mt-0.5">
                {performance.reviewsCompleted} of {performance.totalEligibleEmployees} completed
              </div>
            </div>

            <div className="bg-amber-50 p-4 rounded-xl border border-amber-200 shadow-sm">
              <span className="text-xs font-medium text-amber-800">Active PIP Enrolments</span>
              <div className="text-2xl font-bold text-amber-900 mt-1">{performance.openPIPsCount} Staff</div>
              <div className="text-xs text-amber-700 mt-0.5">Performance Improvement Plans</div>
            </div>

            <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-200 shadow-sm">
              <span className="text-xs font-medium text-emerald-800">Increment Recommended</span>
              <div className="text-2xl font-bold text-emerald-900 mt-1">
                {performance.incrementRecommendedCount} Employees
              </div>
              <div className="text-xs text-emerald-700 mt-0.5">Merit salary recommendations</div>
            </div>

            <div className="bg-blue-50 p-4 rounded-xl border border-blue-200 shadow-sm">
              <span className="text-xs font-medium text-blue-800">Promotion Recommended</span>
              <div className="text-2xl font-bold text-blue-900 mt-1">
                {performance.promotionRecommendedCount} Employees
              </div>
              <div className="text-xs text-blue-700 mt-0.5">Elevation recommendations</div>
            </div>
          </div>

          {/* Rating Scale Bell Curve Distribution */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <h3 className="font-semibold text-sm text-slate-900 pb-3 border-b border-slate-100 mb-3 flex items-center gap-2">
              <PieChart className="w-4 h-4 text-blue-600" />
              Authorized Performance Rating Distribution
            </h3>
            <div className="space-y-3 text-xs">
              {performance.ratingDistribution.map((r, index) => (
                <div key={r.ratingLabel || `rating-${index}`} className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-800">
                      {r.ratingLabel} <span className="text-slate-400 text-[11px]">({r.scoreRange})</span>
                    </span>
                    <span className="font-bold text-slate-900">
                      {r.count} ({r.percentage}%)
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-2">
                    <div
                      className={`h-2 rounded-full ${
                        r.ratingLabel.includes('Outstanding')
                          ? 'bg-purple-600'
                          : r.ratingLabel.includes('Exceeds')
                          ? 'bg-blue-600'
                          : r.ratingLabel.includes('Meets')
                          ? 'bg-emerald-500'
                          : 'bg-amber-500'
                      }`}
                      style={{ width: `${r.percentage}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
