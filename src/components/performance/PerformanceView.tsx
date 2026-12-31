import React, { useEffect } from 'react';
import {
  TrendingUp,
  Calendar,
  Target,
  Award,
  Compass,
  FileText,
  Users,
  Grid,
  AlertTriangle,
  CreditCard,
  BarChart3,
  Settings,
  ChevronRight,
  Sliders,
} from 'lucide-react';
import type { PerformanceSubView } from '../../types/performance.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { filterAccessibleTabs } from '../../utils/rbacRules.ts';
import { PerformanceDashboard } from './PerformanceDashboard.tsx';
import { PerformanceCyclesView } from './PerformanceCyclesView.tsx';
import { KpiKraLibraryView } from './KpiKraLibraryView.tsx';
import { EmployeeKrasView } from './EmployeeKrasView.tsx';
import { PerformanceGoalsView } from './PerformanceGoalsView.tsx';
import { CompetenciesRatingScalesView } from './CompetenciesRatingScalesView.tsx';
import { PerformanceTemplatesView } from './PerformanceTemplatesView.tsx';
import { PerformanceReviewsView } from './PerformanceReviewsView.tsx';
import { TalentMatrixCalibrationView } from './TalentMatrixCalibrationView.tsx';
import { PerformanceImprovementPlansView } from './PerformanceImprovementPlansView.tsx';
import { IncrementPromotionPipelineView } from './IncrementPromotionPipelineView.tsx';
import { PerformanceReportsView } from './PerformanceReportsView.tsx';
import { PerformanceSettingsView } from './PerformanceSettingsView.tsx';

export type { PerformanceSubView };

interface PerformanceViewProps {
  currentSubView: PerformanceSubView;
  onNavigateSubView: (subView: PerformanceSubView) => void;
}

export const PerformanceView: React.FC<PerformanceViewProps> = ({
  currentSubView,
  onNavigateSubView,
}) => {
  const { currentUser } = useAuth();

  const mapToViewKey = (key: PerformanceSubView) => {
    if (key === 'kpiLibrary') return 'performance-kpi-library';
    if (key === 'employeeKras') return 'performance-employee-kras';
    return `performance-${key}`;
  };

  const subViewGroups: Array<{
    groupName: string;
    items: Array<{ key: PerformanceSubView; label: string; icon: any }>;
  }> = [
    {
      groupName: 'Appraisal Overview & Strategy',
      items: [
        { key: 'dashboard', label: 'Performance Dashboard', icon: TrendingUp },
        { key: 'cycles', label: 'Appraisal Cycle Engine', icon: Calendar },
        { key: 'matrix', label: '9-Box Talent Matrix & Calibration', icon: Grid },
      ],
    },
    {
      groupName: 'Benchmarks, KRAs & Goals',
      items: [
        { key: 'kpiLibrary', label: 'KPI & KRA Master Library', icon: Target },
        { key: 'employeeKras', label: 'Employee KRA Assignments', icon: Award },
        { key: 'goals', label: 'OKRs & Cascading Goals', icon: Compass },
      ],
    },
    {
      groupName: 'Rubrics, Evaluations & Reviews',
      items: [
        { key: 'competencies', label: 'Competencies & Rating Scales', icon: Sliders },
        { key: 'templates', label: 'Appraisal Templates', icon: FileText },
        { key: 'reviews', label: 'Self & Manager Evaluations', icon: Users },
      ],
    },
    {
      groupName: 'Cross-Module Pipelines & Governance',
      items: [
        { key: 'increments', label: 'Merit Increments & Promotions', icon: CreditCard },
        { key: 'pip', label: 'Improvement Plans (PIP)', icon: AlertTriangle },
        { key: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
        { key: 'settings', label: 'Performance Settings', icon: Settings },
      ],
    },
  ];

  const visibleSubViewGroups = subViewGroups
    .map((group) => ({
      ...group,
      items: filterAccessibleTabs(currentUser, group.items, (item) => mapToViewKey(item.key)),
    }))
    .filter((group) => group.items.length > 0);

  const visibleItems = visibleSubViewGroups.flatMap((g) => g.items);
  const resolvedSubView = visibleItems.some((item) => item.key === currentSubView)
    ? currentSubView
    : visibleItems[0]?.key;

  useEffect(() => {
    if (resolvedSubView && resolvedSubView !== currentSubView) {
      onNavigateSubView(resolvedSubView);
    }
  }, [resolvedSubView, currentSubView]);

  // Find active group and item
  const activeItem = visibleItems.find((item) => item.key === resolvedSubView);

  const activeGroup = visibleSubViewGroups.find((g) =>
    g.items.some((item) => item.key === resolvedSubView)
  );

  const renderContent = () => {
    switch (resolvedSubView) {
      case 'dashboard':
        return <PerformanceDashboard onNavigateSubView={onNavigateSubView} />;
      case 'cycles':
        return <PerformanceCyclesView />;
      case 'kpiLibrary':
        return <KpiKraLibraryView />;
      case 'employeeKras':
        return <EmployeeKrasView />;
      case 'goals':
        return <PerformanceGoalsView />;
      case 'competencies':
        return <CompetenciesRatingScalesView />;
      case 'templates':
        return <PerformanceTemplatesView />;
      case 'reviews':
        return <PerformanceReviewsView />;
      case 'matrix':
        return <TalentMatrixCalibrationView onNavigateSubView={onNavigateSubView} />;
      case 'pip':
        return <PerformanceImprovementPlansView />;
      case 'increments':
        return <IncrementPromotionPipelineView />;
      case 'reports':
        return <PerformanceReportsView />;
      case 'settings':
        return <PerformanceSettingsView />;
      default:
        return null;
    }
  };

  return (
    <div className="space-y-6">
      {/* Module Sub-Header & Breadcrumb Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-bold text-purple-900 bg-purple-50 border border-purple-200 px-2.5 py-1 rounded-lg flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-purple-600" />
              Performance & Appraisals
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-slate-500">{activeGroup?.groupName || 'Appraisal Overview'}</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <span className="font-bold text-slate-900">{activeItem?.label || 'Restricted'}</span>
          </div>

          {/* Quick Subview Switcher */}
          {visibleSubViewGroups.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0 custom-scrollbar">
              <select
                value={resolvedSubView || ''}
                onChange={(e) => onNavigateSubView(e.target.value as PerformanceSubView)}
                className="text-xs border border-slate-200 rounded-lg px-3 py-1.5 bg-slate-50 text-slate-800 font-semibold focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
              >
                {visibleSubViewGroups.map((group) => (
                  <optgroup key={group.groupName} label={group.groupName}>
                    {group.items.map((item) => (
                      <option key={item.key} value={item.key}>
                        {item.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Quick Nav Chips */}
        {visibleItems.length > 0 && (
          <div className="flex items-center gap-1.5 mt-3 pt-3 border-t border-slate-100 overflow-x-auto custom-scrollbar">
            {visibleItems.map((item) => {
              const Icon = item.icon;
              const isActive = item.key === resolvedSubView;
              return (
                <button
                  key={item.key}
                  onClick={() => onNavigateSubView(item.key)}
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                    isActive
                      ? 'bg-purple-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                  <span>{item.label.split(' ')[0]} {item.label.split(' ')[1] || ''}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Subview Content */}
      <div className="animate-in fade-in duration-150">
        {renderContent()}
      </div>
    </div>
  );
};
