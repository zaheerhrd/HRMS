import React, { useEffect, useState } from 'react';
import { OnboardingDashboard } from './OnboardingDashboard.tsx';
import { JoiningChecklistView } from './JoiningChecklistView.tsx';
import { PendingJoiningsView } from './PendingJoiningsView.tsx';
import { EmployeeRegistrationView } from './EmployeeRegistrationView.tsx';
import { DocumentVerificationView } from './DocumentVerificationView.tsx';
import { DepartmentPositionAllocationView } from './DepartmentPositionAllocationView.tsx';
import { ShiftAllocationView } from './ShiftAllocationView.tsx';
import { AssetsIssuanceView } from './AssetsIssuanceView.tsx';
import { UniformPpeIssuanceView } from './UniformPpeIssuanceView.tsx';
import { SystemAccessView } from './SystemAccessView.tsx';
import { OrientationView } from './OrientationView.tsx';
import { PolicyAcknowledgementView } from './PolicyAcknowledgementView.tsx';
import { ProbationView } from './ProbationView.tsx';
import { CompletedOnboardingView } from './CompletedOnboardingView.tsx';
import { OnboardingReportsView } from './OnboardingReportsView.tsx';
import {
  LayoutDashboard,
  FileCheck2,
  Clock,
  UserCheck,
  ShieldCheck,
  Building2,
  Package,
  HardHat,
  Key,
  GraduationCap,
  Scale,
  CalendarCheck,
  CheckCircle2,
  BarChart3,
  Calendar,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { filterAccessibleTabs } from '../../utils/rbacRules.ts';

export type OnboardingSubView =
  | 'dashboard'
  | 'checklist'
  | 'pendingJoinings'
  | 'registration'
  | 'verification'
  | 'allocation'
  | 'shiftAllocation'
  | 'assets'
  | 'uniformPpe'
  | 'access'
  | 'orientation'
  | 'policies'
  | 'probation'
  | 'completed'
  | 'reports';

interface Props {
  currentSubView?: OnboardingSubView;
  onNavigateSubView?: (sub: OnboardingSubView) => void;
  onNavigateToEmployeeProfile?: (employeeId: string) => void;
}

export const OnboardingView: React.FC<Props> = ({
  currentSubView: externalSubView,
  onNavigateSubView,
  onNavigateToEmployeeProfile,
}) => {
  const { currentUser } = useAuth();
  const [internalSubView, setInternalSubView] = useState<OnboardingSubView>('dashboard');
  const activeSubView = externalSubView || internalSubView;

  const setActiveSubView = (sub: OnboardingSubView) => {
    if (onNavigateSubView) {
      onNavigateSubView(sub);
    } else {
      setInternalSubView(sub);
    }
  };

  const mapToViewKey = (key: OnboardingSubView) => {
    if (key === 'pendingJoinings') return 'onboarding-pending';
    if (key === 'shiftAllocation') return 'onboarding-shift';
    if (key === 'uniformPpe') return 'onboarding-uniform-ppe';
    return `onboarding-${key}`;
  };

  const navTabs = [
    { key: 'dashboard' as OnboardingSubView, label: 'Dashboard', icon: LayoutDashboard },
    { key: 'checklist' as OnboardingSubView, label: 'Joining Checklist', icon: FileCheck2 },
    { key: 'pendingJoinings' as OnboardingSubView, label: 'Pending Joinings', icon: Clock },
    { key: 'registration' as OnboardingSubView, label: 'Employee Registration', icon: UserCheck },
    { key: 'verification' as OnboardingSubView, label: 'Document Verification', icon: ShieldCheck },
    { key: 'allocation' as OnboardingSubView, label: 'Dept & Position', icon: Building2 },
    { key: 'shiftAllocation' as OnboardingSubView, label: 'Shift Allocation', icon: Calendar },
    { key: 'assets' as OnboardingSubView, label: 'Assets Issuance', icon: Package },
    { key: 'uniformPpe' as OnboardingSubView, label: 'Uniform & PPE', icon: HardHat },
    { key: 'access' as OnboardingSubView, label: 'System Access', icon: Key },
    { key: 'orientation' as OnboardingSubView, label: 'Orientation', icon: GraduationCap },
    { key: 'policies' as OnboardingSubView, label: 'Policy Sign-off', icon: Scale },
    { key: 'probation' as OnboardingSubView, label: 'Probation Setup', icon: CalendarCheck },
    { key: 'completed' as OnboardingSubView, label: 'Completed Onboarding', icon: CheckCircle2 },
    { key: 'reports' as OnboardingSubView, label: 'Reports', icon: BarChart3 },
  ];

  const visibleNavTabs = filterAccessibleTabs(currentUser, navTabs, (tab) => mapToViewKey(tab.key));
  const resolvedSubView = visibleNavTabs.some((tab) => tab.key === activeSubView)
    ? activeSubView
    : visibleNavTabs[0]?.key;

  useEffect(() => {
    if (resolvedSubView && resolvedSubView !== activeSubView) {
      setActiveSubView(resolvedSubView);
    }
  }, [resolvedSubView, activeSubView]);

  return (
    <div className="space-y-4">
      {/* Horizontal Sub-Navigation Tab Strip */}
      {visibleNavTabs.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 p-1.5 shadow-2xs overflow-x-auto">
          <div className="flex items-center gap-1 min-w-max">
            {visibleNavTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = resolvedSubView === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveSubView(tab.key)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Subview Container */}
      <div>
        {resolvedSubView === 'dashboard' && (
          <OnboardingDashboard
            onNavigateSubView={setActiveSubView}
            onNavigateToEmployeeProfile={onNavigateToEmployeeProfile}
          />
        )}
        {resolvedSubView === 'checklist' && <JoiningChecklistView />}
        {resolvedSubView === 'pendingJoinings' && (
          <PendingJoiningsView onNavigateToEmployeeProfile={onNavigateToEmployeeProfile} />
        )}
        {resolvedSubView === 'registration' && (
          <EmployeeRegistrationView onNavigateToEmployeeProfile={onNavigateToEmployeeProfile} />
        )}
        {resolvedSubView === 'verification' && <DocumentVerificationView />}
        {resolvedSubView === 'allocation' && <DepartmentPositionAllocationView />}
        {resolvedSubView === 'shiftAllocation' && <ShiftAllocationView />}
        {resolvedSubView === 'assets' && <AssetsIssuanceView />}
        {resolvedSubView === 'uniformPpe' && <UniformPpeIssuanceView />}
        {resolvedSubView === 'access' && <SystemAccessView />}
        {resolvedSubView === 'orientation' && <OrientationView />}
        {resolvedSubView === 'policies' && <PolicyAcknowledgementView />}
        {resolvedSubView === 'probation' && <ProbationView />}
        {resolvedSubView === 'completed' && (
          <CompletedOnboardingView onNavigateToEmployeeProfile={onNavigateToEmployeeProfile} />
        )}
        {resolvedSubView === 'reports' && <OnboardingReportsView />}
      </div>
    </div>
  );
};
