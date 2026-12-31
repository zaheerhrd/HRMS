import React, { useEffect, useState } from 'react';
import { LeaveDashboard } from './LeaveDashboard.tsx';
import { LeaveTypesView } from './LeaveTypesView.tsx';
import { LeavePoliciesView } from './LeavePoliciesView.tsx';
import { LeaveEntitlementsView } from './LeaveEntitlementsView.tsx';
import { LeaveAccrualView } from './LeaveAccrualView.tsx';
import { LeaveBalancesView } from './LeaveBalancesView.tsx';
import { LeaveApplicationsView } from './LeaveApplicationsView.tsx';
import { PendingApprovalsView } from './PendingApprovalsView.tsx';
import { LeaveCalendarView } from './LeaveCalendarView.tsx';
import { LeaveAdjustmentsView } from './LeaveAdjustmentsView.tsx';
import { LeaveEncashmentView } from './LeaveEncashmentView.tsx';
import { LeaveWithoutPayView } from './LeaveWithoutPayView.tsx';
import { LeaveReportsView } from './LeaveReportsView.tsx';
import { LeaveSettingsView } from './LeaveSettingsView.tsx';
import {
  Calendar,
  Layers,
  Settings,
  Clock,
  CheckCircle2,
  FileText,
  DollarSign,
  BarChart3,
  SlidersHorizontal,
  RefreshCw,
  AlertCircle,
  CreditCard,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { filterAccessibleTabs } from '../../utils/rbacRules.ts';

export type LeaveSubView =
  | 'dashboard'
  | 'types'
  | 'policies'
  | 'entitlements'
  | 'accrual'
  | 'balances'
  | 'applications'
  | 'approvals'
  | 'calendar'
  | 'adjustments'
  | 'encashment'
  | 'lwp'
  | 'reports'
  | 'settings';

interface LeaveViewProps {
  currentSubView?: LeaveSubView;
  onNavigateSubView?: (subView: LeaveSubView) => void;
  onOpenBulkImport?: () => void;
}

export const LeaveView: React.FC<LeaveViewProps> = ({
  currentSubView = 'dashboard',
  onNavigateSubView,
  onOpenBulkImport,
}) => {
  const { currentUser } = useAuth();
  const [internalSubView, setInternalSubView] = useState<LeaveSubView>(currentSubView);

  const activeSubView = currentSubView || internalSubView;

  const handleSubViewChange = (nextSub: LeaveSubView) => {
    setInternalSubView(nextSub);
    if (onNavigateSubView) {
      onNavigateSubView(nextSub);
    }
  };

  const navItems: Array<{ id: LeaveSubView; label: string; icon: any }> = [
    { id: 'dashboard', label: 'Dashboard', icon: Calendar },
    { id: 'applications', label: 'Applications', icon: FileText },
    { id: 'approvals', label: 'Pending Approvals', icon: Clock },
    { id: 'calendar', label: 'Leave Calendar', icon: Calendar },
    { id: 'balances', label: 'Balances Matrix', icon: CreditCard },
    { id: 'entitlements', label: 'Entitlements', icon: Layers },
    { id: 'types', label: 'Leave Types', icon: Settings },
    { id: 'policies', label: 'Policies', icon: FileText },
    { id: 'accrual', label: 'Accrual Engine', icon: RefreshCw },
    { id: 'adjustments', label: 'Adjustments', icon: SlidersHorizontal },
    { id: 'encashment', label: 'Encashment', icon: DollarSign },
    { id: 'lwp', label: 'Without Pay (LWP)', icon: AlertCircle },
    { id: 'reports', label: 'Ledger Reports', icon: BarChart3 },
    { id: 'settings', label: 'Years & Closing', icon: Settings },
  ];

  const visibleNavItems = filterAccessibleTabs(currentUser, navItems, (item) => `leave-${item.id}`);
  const resolvedSubView = visibleNavItems.some((item) => item.id === activeSubView)
    ? activeSubView
    : visibleNavItems[0]?.id;

  useEffect(() => {
    if (resolvedSubView && resolvedSubView !== activeSubView) {
      handleSubViewChange(resolvedSubView);
    }
  }, [resolvedSubView, activeSubView]);

  return (
    <div className="space-y-6">
      {/* Subview Pill Navigation Tabs */}
      {visibleNavItems.length > 0 && (
        <div className="bg-white p-2 rounded-2xl border border-slate-200 shadow-xs overflow-x-auto">
          <div className="flex items-center gap-1.5 min-w-max">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = resolvedSubView === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleSubViewChange(item.id)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Render Subview Component */}
      <div>
        {resolvedSubView === 'dashboard' && <LeaveDashboard onNavigateSubView={handleSubViewChange} />}
        {resolvedSubView === 'types' && <LeaveTypesView />}
        {resolvedSubView === 'policies' && <LeavePoliciesView />}
        {resolvedSubView === 'entitlements' && <LeaveEntitlementsView />}
        {resolvedSubView === 'accrual' && <LeaveAccrualView />}
        {resolvedSubView === 'balances' && <LeaveBalancesView />}
        {resolvedSubView === 'applications' && <LeaveApplicationsView onOpenBulkImport={onOpenBulkImport} />}
        {resolvedSubView === 'approvals' && <PendingApprovalsView />}
        {resolvedSubView === 'calendar' && <LeaveCalendarView />}
        {resolvedSubView === 'adjustments' && <LeaveAdjustmentsView />}
        {resolvedSubView === 'encashment' && <LeaveEncashmentView />}
        {resolvedSubView === 'lwp' && <LeaveWithoutPayView />}
        {resolvedSubView === 'reports' && <LeaveReportsView />}
        {resolvedSubView === 'settings' && <LeaveSettingsView />}
      </div>
    </div>
  );
};
