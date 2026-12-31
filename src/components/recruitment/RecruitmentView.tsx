import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { filterAccessibleTabs } from '../../utils/rbacRules.ts';
import { useCompany } from '../../context/CompanyContext.tsx';
import { RecruitmentDashboard } from './RecruitmentDashboard.tsx';
import { ManpowerRequisitionsView } from './ManpowerRequisitionsView.tsx';
import { VacanciesView } from './VacanciesView.tsx';
import { JobDescriptionsView } from './JobDescriptionsView.tsx';
import { JobAdvertisementsView } from './JobAdvertisementsView.tsx';
import { CandidatesView } from './CandidatesView.tsx';
import { ApplicationsView } from './ApplicationsView.tsx';
import { ScreeningView } from './ScreeningView.tsx';
import { InterviewsView } from './InterviewsView.tsx';
import { AssessmentsView } from './AssessmentsView.tsx';
import { ShortlistingComparisonView } from './ShortlistingComparisonView.tsx';
import { SelectionApprovalView } from './SelectionApprovalView.tsx';
import { OfferLettersView } from './OfferLettersView.tsx';
import { PreEmploymentVerificationView } from './PreEmploymentVerificationView.tsx';
import { RecruitmentReportsView } from './RecruitmentReportsView.tsx';
import {
  LayoutDashboard,
  FileText,
  Briefcase,
  FileCheck2,
  Globe,
  Users,
  TrendingUp,
  FileCheck,
  Calendar,
  Award,
  Layers,
  UserCheck,
  CheckCircle2,
  ShieldCheck,
  HeartPulse,
  BarChart3,
  Building2,
  ChevronRight,
} from 'lucide-react';

export type RecruitmentSubView =
  | 'dashboard'
  | 'requisitions'
  | 'vacancies'
  | 'jobDescriptions'
  | 'advertisements'
  | 'candidates'
  | 'applications'
  | 'screening'
  | 'interviews'
  | 'tests'
  | 'shortlisting'
  | 'selection'
  | 'offers'
  | 'preEmployment'
  | 'verification'
  | 'medical'
  | 'reports';

interface Props {
  currentSubView?: RecruitmentSubView;
  onNavigateSubView?: (subView: RecruitmentSubView) => void;
  onNavigateToEmployeeProfile?: (employeeId: string) => void;
}

export const RecruitmentView: React.FC<Props> = ({
  currentSubView: externalSubView,
  onNavigateSubView,
  onNavigateToEmployeeProfile,
}) => {
  const { currentUser, canAccessView } = useAuth();
  const [internalSubView, setInternalSubView] = useState<RecruitmentSubView>('dashboard');
  const [assessmentsInitialTab, setAssessmentsInitialTab] = useState<'overview' | 'reports'>('overview');
  const activeSubView = externalSubView || internalSubView;

  const setActiveSubView = (subView: RecruitmentSubView) => {
    if (onNavigateSubView) {
      onNavigateSubView(subView);
    } else {
      setInternalSubView(subView);
    }
  };

  const mapToViewKey = (key: RecruitmentSubView) => {
    if (key === 'jobDescriptions') return 'recruitment-job-descriptions';
    if (key === 'preEmployment') return 'recruitment-pre-employment';
    return `recruitment-${key}`;
  };

  const navTabs = [
    { key: 'dashboard' as RecruitmentSubView, label: 'Dashboard', icon: LayoutDashboard },
    { key: 'requisitions' as RecruitmentSubView, label: 'Requisitions', icon: FileText },
    { key: 'vacancies' as RecruitmentSubView, label: 'Vacancies', icon: Briefcase },
    { key: 'jobDescriptions' as RecruitmentSubView, label: 'Job Descriptions', icon: FileCheck2 },
    { key: 'advertisements' as RecruitmentSubView, label: 'Job Ads & Sources', icon: Globe },
    { key: 'candidates' as RecruitmentSubView, label: 'Candidates', icon: Users },
    { key: 'applications' as RecruitmentSubView, label: 'Applications & Funnel', icon: TrendingUp },
    { key: 'screening' as RecruitmentSubView, label: 'Screening', icon: FileCheck },
    { key: 'interviews' as RecruitmentSubView, label: 'Interviews & Panels', icon: Calendar },
    { key: 'tests' as RecruitmentSubView, label: 'Tests & Assessments', icon: Award },
    { key: 'shortlisting' as RecruitmentSubView, label: 'Shortlist & Compare', icon: Layers },
    { key: 'selection' as RecruitmentSubView, label: 'Selection Approval', icon: UserCheck },
    { key: 'offers' as RecruitmentSubView, label: 'Offer Letters', icon: CheckCircle2 },
    { key: 'preEmployment' as RecruitmentSubView, label: 'Pre-Employment & Onboard', icon: ShieldCheck },
    { key: 'medical' as RecruitmentSubView, label: 'Medical Clearance', icon: HeartPulse },
    { key: 'reports' as RecruitmentSubView, label: 'Recruitment Reports', icon: BarChart3 },
  ];

  const visibleNavTabs = filterAccessibleTabs(currentUser, navTabs, (tab) => mapToViewKey(tab.key));
  const isCurrentAllowed = canAccessView(mapToViewKey(activeSubView));
  const resolvedSubView = isCurrentAllowed ? activeSubView : visibleNavTabs[0]?.key;

  useEffect(() => {
    if (resolvedSubView && resolvedSubView !== activeSubView) {
      setActiveSubView(resolvedSubView);
    }
  }, [resolvedSubView, activeSubView]);

  return (
    <div className="space-y-4">
      {/* Submenu Navigation Bar */}
      {visibleNavTabs.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-1.5 shadow-2xs">
          <div className="flex items-center gap-1 overflow-x-auto custom-scrollbar pb-0.5">
            {visibleNavTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = resolvedSubView === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveSubView(tab.key)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Subview Content */}
      <div>
        {resolvedSubView === 'dashboard' && (
          <RecruitmentDashboard
            onNavigateSubView={(sub) => setActiveSubView(sub as RecruitmentSubView)}
          />
        )}

        {resolvedSubView === 'requisitions' && (
          <ManpowerRequisitionsView
            onNavigateToVacancies={() => setActiveSubView('vacancies')}
          />
        )}

        {resolvedSubView === 'vacancies' && (
          <VacanciesView
            onNavigateToApplications={() => setActiveSubView('applications')}
            onNavigateToCandidates={() => setActiveSubView('candidates')}
          />
        )}

        {resolvedSubView === 'jobDescriptions' && <JobDescriptionsView />}

        {resolvedSubView === 'advertisements' && <JobAdvertisementsView />}

        {resolvedSubView === 'candidates' && (
          <CandidatesView
            onNavigateToApplications={() => setActiveSubView('applications')}
            onNavigateToPreEmployment={() => setActiveSubView('preEmployment')}
          />
        )}

        {resolvedSubView === 'applications' && (
          <ApplicationsView
            onNavigateToScreening={() => setActiveSubView('screening')}
            onNavigateToInterviews={() => setActiveSubView('interviews')}
            onNavigateToAssessments={() => setActiveSubView('tests')}
            onNavigateToOffers={() => setActiveSubView('offers')}
            onNavigateToPreEmployment={() => setActiveSubView('preEmployment')}
          />
        )}

        {resolvedSubView === 'screening' && (
          <ScreeningView
            onNavigateToInterviews={() => setActiveSubView('interviews')}
            onNavigateToAssessments={() => setActiveSubView('tests')}
          />
        )}

        {resolvedSubView === 'interviews' && <InterviewsView />}

        {resolvedSubView === 'tests' && <AssessmentsView initialTab={assessmentsInitialTab} />}

        {resolvedSubView === 'shortlisting' && (
          <ShortlistingComparisonView
            onNavigateToSelection={() => setActiveSubView('selection')}
          />
        )}

        {resolvedSubView === 'selection' && (
          <SelectionApprovalView
            onNavigateToOffers={() => setActiveSubView('offers')}
          />
        )}

        {resolvedSubView === 'offers' && (
          <OfferLettersView
            onNavigateToPreEmployment={() => setActiveSubView('preEmployment')}
          />
        )}

        {(resolvedSubView === 'preEmployment' || resolvedSubView === 'verification' || resolvedSubView === 'medical') && (
          <PreEmploymentVerificationView
            onNavigateToEmployeeProfile={onNavigateToEmployeeProfile}
          />
        )}

        {resolvedSubView === 'reports' && (
          <RecruitmentReportsView
            onNavigateToAssessmentReports={() => {
              setAssessmentsInitialTab('reports');
              setActiveSubView('tests');
            }}
          />
        )}
      </div>
    </div>
  );
};
