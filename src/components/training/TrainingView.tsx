import React, { useEffect } from 'react';
import {
  GraduationCap,
  Calendar,
  Building2,
  Users,
  UserCheck,
  Clock,
  DollarSign,
  Star,
  Award,
  Target,
  FileText,
  Layers,
  Compass,
  BarChart3,
  Settings,
  ChevronRight,
} from 'lucide-react';
import type { TrainingSubView } from '../../types/training.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { filterAccessibleTabs } from '../../utils/rbacRules.ts';
import { TrainingDashboard } from './TrainingDashboard.tsx';
import { TrainingProgramsView } from './TrainingProgramsView.tsx';
import { TrainingProvidersView } from './TrainingProvidersView.tsx';
import { TrainersMasterView } from './TrainersMasterView.tsx';
import { TrainingSessionsView } from './TrainingSessionsView.tsx';
import { TrainingCalendarView } from './TrainingCalendarView.tsx';
import { ParticipantEnrollmentView } from './ParticipantEnrollmentView.tsx';
import { AttendanceTrackingView } from './AttendanceTrackingView.tsx';
import { TrainingCostsBudgetView } from './TrainingCostsBudgetView.tsx';
import { EvaluationsFeedbackView } from './EvaluationsFeedbackView.tsx';
import { CertificationsExpiryView } from './CertificationsExpiryView.tsx';
import { TrainingNeedsView } from './TrainingNeedsView.tsx';
import { TrainingRequestsView } from './TrainingRequestsView.tsx';
import { SkillsMatrixView } from './SkillsMatrixView.tsx';
import { IndividualDevelopmentPlansView } from './IndividualDevelopmentPlansView.tsx';
import { TrainingReportsView } from './TrainingReportsView.tsx';
import { TrainingSettingsView } from './TrainingSettingsView.tsx';
import { TrainingQuizzesView } from './TrainingQuizzesView.tsx';

export type { TrainingSubView };

interface TrainingViewProps {
  currentSubView: TrainingSubView;
  onNavigateSubView: (subView: TrainingSubView) => void;
}

export const TrainingView: React.FC<TrainingViewProps> = ({
  currentSubView,
  onNavigateSubView,
}) => {
  const { currentUser } = useAuth();

  // Navigation categories for quick switcher
  const subViewGroups: Array<{
    groupName: string;
    items: Array<{ key: TrainingSubView; label: string }>;
  }> = [
    {
      groupName: 'Core Dashboard & Curriculum',
      items: [
        { key: 'dashboard', label: 'Training Dashboard' },
        { key: 'programs', label: 'Training Programs' },
        { key: 'providers', label: 'Training Providers' },
        { key: 'trainers', label: 'Internal & External Trainers' },
      ],
    },
    {
      groupName: 'Batches, Calendar & Enrollment',
      items: [
        { key: 'sessions', label: 'Sessions & Batches' },
        { key: 'calendar', label: 'Training Calendar' },
        { key: 'enrollment', label: 'Participant Enrollment' },
        { key: 'attendance', label: 'Attendance & Log Tracking' },
      ],
    },
    {
      groupName: 'Assessments, Quality & Certifications',
      items: [
        { key: 'quizzes', label: 'Training Quizzes & Tests' },
        { key: 'evaluations', label: 'Evaluations & Feedback' },
        { key: 'certifications', label: 'Certifications & Expiry' },
        { key: 'costs', label: 'Training Costs & Budget' },
      ],
    },
    {
      groupName: 'Needs, Competency & Career Growth',
      items: [
        { key: 'needs', label: 'Training Needs (TNI / TNA)' },
        { key: 'requests', label: 'Training Requests' },
        { key: 'skills', label: 'Skills Matrix & Gaps' },
        { key: 'idp', label: 'Development Plans (IDP)' },
      ],
    },
    {
      groupName: 'Analytics & Policies',
      items: [
        { key: 'reports', label: 'Reports & Analytics' },
        { key: 'settings', label: 'Training Settings' },
      ],
    },
  ];

  const quickViewPills: Array<{ key: TrainingSubView; label: string }> = [
    { key: 'dashboard', label: 'Dashboard' },
    { key: 'programs', label: 'Programs' },
    { key: 'providers', label: 'Vendors' },
    { key: 'trainers', label: 'Trainers' },
    { key: 'sessions', label: 'Batches' },
    { key: 'calendar', label: 'Calendar' },
    { key: 'enrollment', label: 'Enrollment' },
    { key: 'attendance', label: 'Attendance' },
    { key: 'quizzes', label: 'Quizzes' },
    { key: 'costs', label: 'Costs & Budget' },
    { key: 'evaluations', label: 'Evaluations' },
    { key: 'certifications', label: 'Certifications' },
    { key: 'needs', label: 'Needs (TNA)' },
    { key: 'requests', label: 'Requests' },
    { key: 'skills', label: 'Skills Matrix' },
    { key: 'idp', label: 'IDP Plans' },
    { key: 'reports', label: 'Reports' },
    { key: 'settings', label: 'Settings' },
  ];

  const visibleQuickViewPills = filterAccessibleTabs(currentUser, quickViewPills, (pill) => `training-${pill.key}`);
  const resolvedSubView = visibleQuickViewPills.some((pill) => pill.key === currentSubView)
    ? currentSubView
    : visibleQuickViewPills[0]?.key;

  useEffect(() => {
    if (resolvedSubView && resolvedSubView !== currentSubView) {
      onNavigateSubView(resolvedSubView);
    }
  }, [resolvedSubView, currentSubView]);

  // Find active group and item label
  const activeItem = subViewGroups
    .flatMap((g) => g.items)
    .find((item) => item.key === resolvedSubView);

  const activeGroup = subViewGroups.find((g) =>
    g.items.some((item) => item.key === resolvedSubView)
  );

  const renderContent = () => {
    switch (resolvedSubView) {
      case 'dashboard':
        return <TrainingDashboard onNavigateSubView={onNavigateSubView} />;
      case 'programs':
        return <TrainingProgramsView />;
      case 'providers':
        return <TrainingProvidersView />;
      case 'trainers':
        return <TrainersMasterView />;
      case 'sessions':
        return <TrainingSessionsView />;
      case 'calendar':
        return <TrainingCalendarView />;
      case 'enrollment':
        return <ParticipantEnrollmentView />;
      case 'attendance':
        return <AttendanceTrackingView />;
      case 'quizzes':
        return <TrainingQuizzesView />;
      case 'costs':
        return <TrainingCostsBudgetView />;
      case 'evaluations':
        return <EvaluationsFeedbackView />;
      case 'certifications':
        return <CertificationsExpiryView />;
      case 'needs':
        return <TrainingNeedsView />;
      case 'requests':
        return <TrainingRequestsView />;
      case 'skills':
        return <SkillsMatrixView />;
      case 'idp':
        return <IndividualDevelopmentPlansView />;
      case 'reports':
        return <TrainingReportsView />;
      case 'settings':
        return <TrainingSettingsView />;
      default:
        return null;
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner with Module Identity & Active Breadcrumbs */}
      <div className="bg-linear-to-r from-indigo-950 via-slate-900 to-slate-900 text-white rounded-2xl p-6 shadow-sm border border-indigo-800/40">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-xs text-slate-400">Enterprise HRMS Core Suite</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2.5">
              <GraduationCap className="w-6 h-6 text-indigo-400" />
              Training & Development (L&D)
            </h1>
            <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
              Unified enterprise learning management system managing program catalogs, batch scheduling,
              Kirkpatrick evaluations, certification expiry tracking, skills matrix, and individual development plans.
            </p>
          </div>

          <div className="flex items-center gap-2 bg-slate-800/80 px-3.5 py-2 rounded-xl border border-slate-700/80 text-xs">
            <span className="text-slate-400">{activeGroup?.groupName || 'Module'}</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
            <span className="font-semibold text-indigo-400">{activeItem?.label || 'Restricted'}</span>
          </div>
        </div>

        {/* Quick Horizontal Jump Pills for Permitted Sections */}
        {visibleQuickViewPills.length > 0 && (
          <div className="mt-5 pt-4 border-t border-slate-800 flex items-center gap-2 overflow-x-auto pb-1 text-xs custom-scrollbar">
            <span className="text-[11px] uppercase font-bold text-slate-400 shrink-0 mr-1">Quick Views:</span>
            {visibleQuickViewPills.map((pill) => (
              <button
                key={pill.key}
                onClick={() => onNavigateSubView(pill.key)}
                className={`px-3 py-1 rounded-lg shrink-0 font-medium transition-all ${
                  resolvedSubView === pill.key
                    ? 'bg-indigo-600 text-white font-semibold shadow-xs'
                    : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700/80 hover:text-white'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Main Subview Content */}
      <div className="min-h-[500px]">{renderContent()}</div>
    </div>
  );
};
