import React, { useEffect, useState } from 'react';
import {
  Banknote,
  Layers,
  ShieldCheck,
  FileText,
  Clock,
  CheckCircle2,
  CreditCard,
  Calendar,
  DollarSign,
  Zap,
  RotateCcw,
  PieChart,
  FileCheck,
  History,
  BarChart3,
  Settings,
  LayoutDashboard,
  ArrowRightCircle,
} from 'lucide-react';
import { LoanSubView } from '../../types/loan.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { filterAccessibleTabs } from '../../utils/rbacRules.ts';
import { LoansDashboard } from './LoansDashboard.tsx';
import { LoanTypesView } from './LoanTypesView.tsx';
import { LoanPoliciesView } from './LoanPoliciesView.tsx';
import { LoanApplicationsView } from './LoanApplicationsView.tsx';
import { PendingApprovalsView } from './PendingApprovalsView.tsx';
import { ApprovedLoansView } from './ApprovedLoansView.tsx';
import { LoanDisbursementView } from './LoanDisbursementView.tsx';
import { InstallmentSchedulesView } from './InstallmentSchedulesView.tsx';
import { SalaryDeductionsView } from './SalaryDeductionsView.tsx';
import { SalaryAdvancesView } from './SalaryAdvancesView.tsx';
import { RecoveriesView } from './RecoveriesView.tsx';
import { LoanAdjustmentsView } from './LoanAdjustmentsView.tsx';
import { OutstandingBalancesView } from './OutstandingBalancesView.tsx';
import { LoanOpeningBalancesView } from './LoanOpeningBalancesView.tsx';
import { LoanSettlementView } from './LoanSettlementView.tsx';
import { LoanHistoryView } from './LoanHistoryView.tsx';
import { LoanReportsView } from './LoanReportsView.tsx';
import { LoanSettingsView } from './LoanSettingsView.tsx';

interface LoansViewProps {
  currentSubView?: LoanSubView;
  onNavigateSubView?: (sub: LoanSubView) => void;
}

export const LoansView: React.FC<LoansViewProps> = ({ currentSubView, onNavigateSubView }) => {
  const { currentUser } = useAuth();
  const [internalSubView, setInternalSubView] = useState<LoanSubView>('dashboard');
  const activeSubView = currentSubView || internalSubView;

  const handleSelectSubView = (sub: LoanSubView) => {
    setInternalSubView(sub);
    onNavigateSubView?.(sub);
  };

  const mapToViewKey = (id: LoanSubView) =>
    id === 'openingBalances' ? 'loans-opening-balances' : `loans-${id}`;

  const subNavItems: { id: LoanSubView; label: string; icon: any }[] = [
    { id: 'dashboard', label: 'Loans Dashboard', icon: LayoutDashboard },
    { id: 'types', label: 'Loan Types', icon: Layers },
    { id: 'policies', label: 'Loan Policies', icon: ShieldCheck },
    { id: 'applications', label: 'Loan Applications', icon: FileText },
    { id: 'approvals', label: 'Pending Approvals', icon: Clock },
    { id: 'approved', label: 'Approved Loans', icon: CheckCircle2 },
    { id: 'disbursement', label: 'Loan Disbursement', icon: CreditCard },
    { id: 'schedules', label: 'Installment Schedules', icon: Calendar },
    { id: 'deductions', label: 'Salary Deductions', icon: DollarSign },
    { id: 'advances', label: 'Salary Advances', icon: Zap },
    { id: 'recoveries', label: 'Recoveries', icon: RotateCcw },
    { id: 'adjustments', label: 'Loan Adjustments', icon: RotateCcw },
    { id: 'balances', label: 'Outstanding Balances', icon: PieChart },
    { id: 'openingBalances', label: 'Opening Balances', icon: ArrowRightCircle },
    { id: 'settlement', label: 'Loan Settlement', icon: FileCheck },
    { id: 'history', label: 'Loan History', icon: History },
    { id: 'reports', label: 'Loan Reports', icon: BarChart3 },
    { id: 'settings', label: 'Loan Settings', icon: Settings },
  ];

  const visibleSubNavItems = filterAccessibleTabs(currentUser, subNavItems, (item) =>
    mapToViewKey(item.id)
  );
  const resolvedSubView = visibleSubNavItems.some((item) => item.id === activeSubView)
    ? activeSubView
    : visibleSubNavItems[0]?.id;

  useEffect(() => {
    if (resolvedSubView && resolvedSubView !== activeSubView) {
      handleSelectSubView(resolvedSubView);
    }
  }, [resolvedSubView, activeSubView]);

  return (
    <div className="space-y-6">
      {/* Top Header & Navigation Submenu */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4">
        <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-600 text-white rounded-xl shadow-xs">
              <Banknote className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                  Loans & Advances
                </h1>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Enterprise Employee Loans, Emergency Advances & Salary Recoveries Management
              </p>
            </div>
          </div>
        </div>

        {/* Permitted Submenu Pills */}
        {visibleSubNavItems.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
            {visibleSubNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = resolvedSubView === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleSelectSubView(item.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                    isActive
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                  {item.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Subview Content Rendering */}
      <div>
        {resolvedSubView === 'dashboard' && (
          <LoansDashboard onNavigateSubView={(view) => handleSelectSubView(view)} />
        )}
        {resolvedSubView === 'types' && <LoanTypesView />}
        {resolvedSubView === 'policies' && <LoanPoliciesView />}
        {resolvedSubView === 'applications' && <LoanApplicationsView />}
        {resolvedSubView === 'approvals' && <PendingApprovalsView />}
        {resolvedSubView === 'approved' && (
          <ApprovedLoansView onNavigateSubView={(view) => handleSelectSubView(view)} />
        )}
        {resolvedSubView === 'disbursement' && <LoanDisbursementView />}
        {resolvedSubView === 'schedules' && <InstallmentSchedulesView />}
        {resolvedSubView === 'deductions' && <SalaryDeductionsView />}
        {resolvedSubView === 'advances' && <SalaryAdvancesView />}
        {resolvedSubView === 'recoveries' && <RecoveriesView />}
        {resolvedSubView === 'adjustments' && <LoanAdjustmentsView />}
        {resolvedSubView === 'balances' && <OutstandingBalancesView />}
        {resolvedSubView === 'openingBalances' && <LoanOpeningBalancesView />}
        {resolvedSubView === 'settlement' && <LoanSettlementView />}
        {resolvedSubView === 'history' && <LoanHistoryView />}
        {resolvedSubView === 'reports' && <LoanReportsView />}
        {resolvedSubView === 'settings' && <LoanSettingsView />}
      </div>
    </div>
  );
};
