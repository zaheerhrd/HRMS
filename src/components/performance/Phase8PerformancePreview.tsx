import React from 'react';
import {
  TrendingUp,
  Target,
  Award,
  Users,
  CheckCircle2,
  Layers,
  Compass,
  FileText,
  BarChart3,
  Sparkles,
  ArrowRight,
  Shield,
  X,
  CreditCard,
  Briefcase,
  UserCheck,
} from 'lucide-react';

interface Phase8PerformancePreviewProps {
  isOpen: boolean;
  onClose: () => void;
  onProceedToImplement?: () => void;
}

export const Phase8PerformancePreview: React.FC<Phase8PerformancePreviewProps> = ({
  isOpen,
  onClose,
}) => {
  if (!isOpen) return null;

  const plannedSubModules = [
    {
      id: 'kpi-library',
      title: '1. KPI & KRA Library',
      description: 'Standardized key performance indicators categorized by Department, Designation, and Job Family.',
      integration: 'Consumes KPIs defined in Recruitment Job Descriptions (Phase 3).',
    },
    {
      id: 'goal-cascading',
      title: '2. OKRs & Goal Cascading',
      description: 'Top-down organizational objectives cascading down to Departmental and Individual Employee OKRs.',
      integration: 'Utilizes Department Master and Reporting Hierarchy from Phase 1.',
    },
    {
      id: 'appraisal-cycles',
      title: '3. Appraisal Cycle Engine',
      description: 'Annual, Mid-Year, and Quarterly performance review cycles with configurable cutoff dates and status locks.',
      integration: 'Orchestrated via Approval Workflows & Fiscal Calendars.',
    },
    {
      id: 'evaluations',
      title: '4. Self & Manager Evaluations',
      description: 'Multi-stage assessment with employee self-evaluation, direct supervisor rating, and HOD final sign-off.',
      integration: 'Bound to Employee Master line managers and approval hierarchy.',
    },
    {
      id: 'feedback-360',
      title: '5. 360-Degree Peer Feedback',
      description: 'Anonymous or identified peer reviews, subordinate evaluations, and cross-functional feedback loops.',
      integration: 'Consumes internal org reporting structures and peer directories.',
    },
    {
      id: 'nine-box',
      title: '6. 9-Box Talent & Potential Matrix',
      description: 'Interactive Performance vs. Potential grid plotting high performers, future leaders, and core contributors.',
      integration: 'Feeds succession planning and career development pathways.',
    },
    {
      id: 'bell-curve',
      title: '7. Bell Curve Normalization',
      description: 'Departmental forced distribution and score calibration against corporate performance quotas.',
      integration: 'Ensures equitable, unbiased performance grading across business units.',
    },
    {
      id: 'pip',
      title: '8. Performance Improvement Plans (PIP)',
      description: 'Structured 30/60/90-day corrective action plans with measurable milestones and mentor assignments.',
      integration: 'Feeds Disciplinary & Exit workflows if non-compliant.',
    },
    {
      id: 'merit-increments',
      title: '9. Merit Salary Increment Pipeline',
      description: 'Direct pipeline converting appraisal ratings (e.g. Exceeds Expectations) into recommended salary revision percentages.',
      integration: 'Directly hooks into Phase 7 Payroll: Salary Revisions, Increments & Performance Bonuses!',
    },
    {
      id: 'probation-confirmation',
      title: '10. Probation Confirmation Reviews',
      description: 'End-of-probation appraisal evaluation determining confirmation, extension, or separation.',
      integration: 'Directly connected with Phase 4 Onboarding Probation Master.',
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="bg-gradient-to-r from-purple-900 via-indigo-900 to-slate-900 text-white p-6 relative">
          <button
            onClick={onClose}
            className="absolute top-5 right-5 p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2 mb-2">
            <span className="px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider rounded-full bg-purple-500/30 text-purple-300 border border-purple-400/30 flex items-center gap-1">
              <Sparkles className="w-3 h-3" /> Upcoming Release
            </span>
            <span className="px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
              Phase 8 Roadmap
            </span>
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-white flex items-center gap-3">
            <TrendingUp className="w-7 h-7 text-purple-400" />
            Phase 8: Performance Management & Appraisals
          </h2>
          <p className="mt-1 text-xs text-purple-200/90 max-w-2xl leading-relaxed">
            The Performance Management module is designed as the next sequential module (Phase 8), scheduled to follow
            the newly implemented Phase 7 (Payroll & Compensation). It directly connects organizational objectives to employee evaluations,
            9-box talent matrix, and merit-based salary increments.
          </p>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar text-slate-800">
          {/* Integration Matrix */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-2">
              <Shield className="w-4 h-4 text-indigo-600" />
              Cross-Module Architectural Integration Points
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="p-3 bg-purple-50/70 border border-purple-200 rounded-xl">
                <div className="font-bold text-purple-900 flex items-center gap-1.5 mb-1">
                  <CreditCard className="w-3.5 h-3.5 text-purple-600" />
                  Phase 7 Payroll & Comp
                </div>
                <p className="text-slate-600 text-[11px]">
                  Final appraisal ratings immediately generate approved <strong>Salary Revisions</strong>, <strong>Merit Increments</strong>, and <strong>Performance Bonuses</strong>.
                </p>
              </div>

              <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl">
                <div className="font-bold text-indigo-900 flex items-center gap-1.5 mb-1">
                  <Briefcase className="w-3.5 h-3.5 text-indigo-600" />
                  Phase 3 Recruitment
                </div>
                <p className="text-slate-600 text-[11px]">
                  Inherits role-specific <strong>KRAs and KPIs</strong> defined within job specifications during recruitment.
                </p>
              </div>

              <div className="p-3 bg-teal-50/70 border border-teal-200 rounded-xl">
                <div className="font-bold text-teal-900 flex items-center gap-1.5 mb-1">
                  <UserCheck className="w-3.5 h-3.5 text-teal-600" />
                  Phase 4 Onboarding
                </div>
                <p className="text-slate-600 text-[11px]">
                  Automates <strong>Probationary Appraisals</strong> at 3 and 6-month intervals before permanent confirmation.
                </p>
              </div>
            </div>
          </div>

          {/* Module Blueprint */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-2">
              <Target className="w-4 h-4 text-purple-600" />
              Planned Submodules Specification (10 Areas)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {plannedSubModules.map((sub) => (
                <div
                  key={sub.id}
                  className="p-3.5 border border-slate-200 rounded-xl hover:border-purple-300 hover:bg-purple-50/20 transition-all text-xs bg-white shadow-2xs"
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-slate-900">{sub.title}</span>
                    <span className="text-[10px] bg-slate-100 text-slate-600 font-semibold px-1.5 py-0.5 rounded">
                      Planned
                    </span>
                  </div>
                  <p className="text-slate-600 text-[11px] mb-2">{sub.description}</p>
                  <div className="text-[10px] text-purple-700 bg-purple-50 px-2 py-1 rounded font-medium border border-purple-100 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 text-purple-500 shrink-0" />
                    <span>{sub.integration}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
          <div className="text-slate-500">
            Current Active Module: <strong className="text-emerald-700 font-semibold">Phase 7 (Payroll & Compensation)</strong>
          </div>
          <button
            onClick={onClose}
            className="px-5 py-2 bg-slate-900 text-white font-semibold rounded-lg hover:bg-slate-800 transition-colors shadow-2xs"
          >
            Close Preview
          </button>
        </div>
      </div>
    </div>
  );
};
