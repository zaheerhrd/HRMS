import React, { useEffect } from 'react';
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
  FileText,
  DollarSign,
  Briefcase,
  Award,
  Layers,
  Users,
  Shield,
  History,
  BarChart3,
  Settings,
  ChevronRight,
} from 'lucide-react';
import type { MovementSubView } from '../../types/movement.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { filterAccessibleTabs } from '../../utils/rbacRules.ts';
import { MovementDashboard } from './MovementDashboard.tsx';
import { MovementRequestsView } from './MovementRequestsView.tsx';
import { TransfersView } from './TransfersView.tsx';
import { PromotionsView } from './PromotionsView.tsx';
import { DemotionsView } from './DemotionsView.tsx';
import { PositionChangesView } from './PositionChangesView.tsx';
import { DesignationChangesView } from './DesignationChangesView.tsx';
import { GradeChangesView } from './GradeChangesView.tsx';
import { ReportingManagerChangesView } from './ReportingManagerChangesView.tsx';
import { TemporaryAssignmentsView } from './TemporaryAssignmentsView.tsx';
import { SalaryRevisionRequestsView } from './SalaryRevisionRequestsView.tsx';
import { CareerHistoryView } from './CareerHistoryView.tsx';
import { SuccessionPlanningView } from './SuccessionPlanningView.tsx';
import { MovementApprovalsView } from './MovementApprovalsView.tsx';
import { MovementReportsView } from './MovementReportsView.tsx';
import { MovementSettingsView } from './MovementSettingsView.tsx';

interface MovementViewProps {
  currentSubView: MovementSubView;
  onNavigateSubView: (subView: MovementSubView) => void;
}

export const MovementView: React.FC<MovementViewProps> = ({
  currentSubView,
  onNavigateSubView,
}) => {
  const { currentUser } = useAuth();
  const navTabs: { id: MovementSubView; label: string; icon: React.ComponentType<any> }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
    { id: 'requests', label: 'Movement Requests', icon: ArrowRightLeft },
    { id: 'transfers', label: 'Transfers', icon: MapPin },
    { id: 'promotions', label: 'Promotions', icon: TrendingUp },
    { id: 'demotions', label: 'Demotions', icon: TrendingDown },
    { id: 'position-changes', label: 'Position Changes', icon: Briefcase },
    { id: 'designation-changes', label: 'Designations', icon: Award },
    { id: 'grade-changes', label: 'Grade Changes', icon: Layers },
    { id: 'reporting-manager-changes', label: 'Manager Changes', icon: Users },
    { id: 'temporary-assignments', label: 'Temporary Duty', icon: Clock },
    { id: 'salary-revisions', label: 'Salary Revisions', icon: DollarSign },
    { id: 'career-history', label: 'Career History', icon: History },
    { id: 'succession-planning', label: 'Succession Planning', icon: Shield },
    { id: 'approvals', label: 'Approvals Queue', icon: CheckCircle2 },
    { id: 'reports', label: 'Reports', icon: FileText },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const visibleNavTabs = filterAccessibleTabs(currentUser, navTabs, (tab) => `movement-${tab.id}`);
  const resolvedSubView = visibleNavTabs.some((tab) => tab.id === currentSubView)
    ? currentSubView
    : visibleNavTabs[0]?.id;

  useEffect(() => {
    if (resolvedSubView && resolvedSubView !== currentSubView) {
      onNavigateSubView(resolvedSubView);
    }
  }, [resolvedSubView, currentSubView]);

  const renderContent = () => {
    switch (resolvedSubView) {
      case 'dashboard':
        return <MovementDashboard onNavigateSubView={onNavigateSubView} />;
      case 'requests':
        return <MovementRequestsView />;
      case 'transfers':
        return <TransfersView />;
      case 'promotions':
        return <PromotionsView />;
      case 'demotions':
        return <DemotionsView />;
      case 'position-changes':
        return <PositionChangesView />;
      case 'designation-changes':
        return <DesignationChangesView />;
      case 'grade-changes':
        return <GradeChangesView />;
      case 'reporting-manager-changes':
        return <ReportingManagerChangesView />;
      case 'temporary-assignments':
        return <TemporaryAssignmentsView />;
      case 'salary-revisions':
        return <SalaryRevisionRequestsView />;
      case 'career-history':
        return <CareerHistoryView />;
      case 'succession-planning':
        return <SuccessionPlanningView />;
      case 'approvals':
        return <MovementApprovalsView />;
      case 'reports':
        return <MovementReportsView />;
      case 'settings':
        return <MovementSettingsView />;
      default:
        return null;
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Module Sub-Navigation Bar */}
      {visibleNavTabs.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-2.5 shadow-2xs">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
            {visibleNavTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = resolvedSubView === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => onNavigateSubView(tab.id)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    isActive
                      ? 'bg-purple-700 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div>{renderContent()}</div>
    </div>
  );
};
export type { MovementSubView };
