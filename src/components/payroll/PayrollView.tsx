import React, { useEffect, useRef } from 'react';
import {
  CreditCard,
  Layers,
  Sliders,
  Users,
  TrendingUp,
  Clock,
  DollarSign,
  Gift,
  ShieldCheck,
  Calendar,
  Play,
  CheckCircle2,
  FileText,
  Building,
  SlidersHorizontal,
  BarChart3,
  Settings,
  ChevronRight,
  ShieldAlert,
} from 'lucide-react';
import type { PayrollSubView } from '../../types/payroll.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { filterAccessibleTabs } from '../../utils/rbacRules.ts';
import { ErrorBoundary } from '../common/ErrorBoundary.tsx';
import { PayrollDashboard } from './PayrollDashboard.tsx';
import { SalaryStructuresView } from './SalaryStructuresView.tsx';
import { SalaryComponentsView } from './SalaryComponentsView.tsx';
import { EmployeeSalariesView } from './EmployeeSalariesView.tsx';
import { FuelAllowanceManagementView } from './FuelAllowanceManagementView.tsx';
import { SalaryRevisionsView } from './SalaryRevisionsView.tsx';
import { AttendancePayrollView } from './AttendancePayrollView.tsx';
import { LoansAdvancesView } from './LoansAdvancesView.tsx';
import { BonusesIncentivesView } from './BonusesIncentivesView.tsx';
import { StatutoryComplianceView } from './StatutoryComplianceView.tsx';
import { PayrollProcessingCycleView } from './PayrollProcessingCycleView.tsx';
import { SalarySlipsView } from './SalarySlipsView.tsx';
import { BankSalarySheetView } from './BankSalarySheetView.tsx';
import { CashDisbursementRegisterView } from './CashDisbursementRegisterView.tsx';
import { PayrollAdjustmentsView } from './PayrollAdjustmentsView.tsx';
import { PayrollReportsView } from './PayrollReportsView.tsx';
import { PayrollSettingsView } from './PayrollSettingsView.tsx';
import { DraftPayrollView } from './DraftPayrollView.tsx';
import { AccountingIntegrationView } from './AccountingIntegrationView.tsx';

export type { PayrollSubView };

interface PayrollViewProps {
  currentSubView: PayrollSubView;
  onNavigateSubView: (subView: PayrollSubView) => void;
  onNavigateView?: (view: string) => void;
}

export const PayrollView: React.FC<PayrollViewProps> = ({
  currentSubView,
  onNavigateSubView,
  onNavigateView,
}) => {
  const { currentUser, canAccessView } = useAuth();
  const quickViewsRef = useRef<HTMLDivElement | null>(null);

  const mapToViewKey = (key: PayrollSubView): string => {
    switch (key) {
      case 'draftPayroll':
        return 'payroll-processing';
      case 'fuelAllowance':
        return 'payroll-fuel-allowance';
      case 'attendanceDeductions':
        return 'payroll-attendance-deductions';
      case 'cashDisbursement':
        return 'payroll-bank';
      default:
        return `payroll-${key}`;
    }
  };

  // Navigation categories for breadcrumbs/quick switcher
  const subViewGroups: Array<{
    groupName: string;
    items: Array<{ key: PayrollSubView; label: string }>;
  }> = [
    {
      groupName: 'Core Dashboard & Structures',
      items: [
        { key: 'dashboard', label: 'Payroll Dashboard' },
        { key: 'structures', label: 'Salary Structures' },
        { key: 'components', label: 'Salary Components' },
        { key: 'salaries', label: 'Employee Salaries' },
      ],
    },
    {
      groupName: 'Revisions & Increments',
      items: [
        { key: 'revisions', label: 'Salary Revisions' },
        { key: 'increments', label: 'Increments' },
        { key: 'arrears', label: 'Arrears' },
      ],
    },
    {
      groupName: 'Time & Attendance Inputs',
      items: [
        { key: 'overtime', label: 'Overtime Payment' },
        { key: 'attendanceDeductions', label: 'Attendance Deductions' },
        { key: 'lwp', label: 'Leave Without Pay' },
      ],
    },
    {
      groupName: 'Loans & Variable Pay',
      items: [
        { key: 'loans', label: 'Loans / Advances' },
        { key: 'bonuses', label: 'Bonuses' },
        { key: 'incentives', label: 'Incentives' },
        { key: 'commissions', label: 'Commissions' },
      ],
    },
    {
      groupName: 'Statutory Taxes',
      items: [
        { key: 'tax', label: 'Tax Calculation' },
        { key: 'eobi', label: 'EOBI' },
        { key: 'pessi', label: 'Social Security / PESSI' },
      ],
    },
    {
      groupName: 'Processing & Approval',
      items: [
        { key: 'periods', label: 'Payroll Periods' },
        { key: 'draftPayroll', label: 'Payroll Processing' },
        { key: 'processing', label: 'Payroll Processing' },
        { key: 'review', label: 'Payroll Review' },
        { key: 'approval', label: 'Payroll Approval' },
        { key: 'final', label: 'Final Payroll' },
      ],
    },
    {
      groupName: 'Disbursement & Analytics',
      items: [
        { key: 'slips', label: 'Salary Slips' },
        { key: 'bank', label: 'Bank Salary Sheet' },
        { key: 'cashDisbursement', label: 'Cash Payment Register' },
        { key: 'adjustments', label: 'Payroll Adjustments' },
        { key: 'reports', label: 'Payroll Reports' },
        { key: 'settings', label: 'Payroll Settings' },
        { key: 'accounting', label: 'Financial Accounting & ERP' },
      ],
    },
  ];

  type QuickViewPill =
    | { kind: 'subView'; key: PayrollSubView; label: string; viewKey?: string }
    | { kind: 'navView'; key: string; label: string; viewKey: string };

  const quickViewPills: QuickViewPill[] = [
    { kind: 'subView', key: 'dashboard', label: 'Dashboard' },
    { kind: 'subView', key: 'structures', label: 'Structures' },
    { kind: 'subView', key: 'components', label: 'Components' },
    { kind: 'subView', key: 'salaries', label: 'Salaries' },
    { kind: 'subView', key: 'revisions', label: 'Revisions' },
    { kind: 'subView', key: 'increments', label: 'Increments' },
    { kind: 'subView', key: 'arrears', label: 'Arrears' },
    { kind: 'subView', key: 'overtime', label: 'Overtime' },
    { kind: 'subView', key: 'attendanceDeductions', label: 'Attendance Deductions' },
    { kind: 'subView', key: 'lwp', label: 'LWP' },
    { kind: 'subView', key: 'loans', label: 'Loans / Advances' },
    { kind: 'subView', key: 'bonuses', label: 'Bonuses' },
    { kind: 'subView', key: 'incentives', label: 'Incentives' },
    { kind: 'subView', key: 'commissions', label: 'Commissions' },
    { kind: 'subView', key: 'tax', label: 'Tax Calculation' },
    { kind: 'subView', key: 'eobi', label: 'EOBI' },
    { kind: 'subView', key: 'pessi', label: 'Social Security / PESSI' },
    { kind: 'subView', key: 'periods', label: 'Payroll Periods' },
    ...(onNavigateView
      ? [{ kind: 'navView' as const, key: 'fiscal-years', label: 'Fiscal Year & Closing', viewKey: 'fiscal-years' }]
      : []),
    { kind: 'subView', key: 'processing', label: 'Payroll Processing' },
    { kind: 'subView', key: 'review', label: 'Payroll Review' },
    { kind: 'subView', key: 'approval', label: 'Payroll Approval' },
    { kind: 'subView', key: 'final', label: 'Final Payroll' },
    { kind: 'subView', key: 'slips', label: 'Salary Slips' },
    { kind: 'subView', key: 'bank', label: 'Bank Salary Sheet' },
    { kind: 'subView', key: 'adjustments', label: 'Adjustments' },
    { kind: 'subView', key: 'reports', label: 'Reports' },
    { kind: 'subView', key: 'settings', label: 'Settings' },
    { kind: 'subView', key: 'accounting', label: 'Accounting / ERP' },
  ];

  const visibleQuickViewPills = filterAccessibleTabs(currentUser, quickViewPills, (pill) =>
    pill.kind === 'navView' ? pill.viewKey : mapToViewKey(pill.key)
  );
  const allSubViewItems = subViewGroups.flatMap((g) => g.items);
  const visibleAllSubViewItems = filterAccessibleTabs(currentUser, allSubViewItems, (item) =>
    mapToViewKey(item.key)
  );
  const isCurrentSubViewAllowed = canAccessView(mapToViewKey(currentSubView));
  const firstSubViewPill = visibleQuickViewPills.find(
    (pill): pill is Extract<QuickViewPill, { kind: 'subView' }> => pill.kind === 'subView'
  );
  const resolvedSubView: PayrollSubView | undefined = isCurrentSubViewAllowed
    ? currentSubView
    : firstSubViewPill?.key || visibleAllSubViewItems[0]?.key;

  useEffect(() => {
    if (resolvedSubView && resolvedSubView !== currentSubView) {
      onNavigateSubView(resolvedSubView);
    }
  }, [resolvedSubView, currentSubView]);

  // Keep the active quick-view pill scrolled into view horizontally when navigating from the sidebar
  useEffect(() => {
    const container = quickViewsRef.current;
    if (!container || !resolvedSubView) return;
    const frameId = requestAnimationFrame(() => {
      const activePill = container.querySelector<HTMLElement>('[data-quick-view-active="true"]');
      if (!activePill) return;
      const pillRect = activePill.getBoundingClientRect();
      const containerRect = container.getBoundingClientRect();
      if (pillRect.left < containerRect.left + 16 || pillRect.right > containerRect.right - 16) {
        const desiredLeft = Math.max(
          0,
          Math.min(
            container.scrollWidth - container.clientWidth,
            container.scrollLeft +
              (pillRect.left - containerRect.left) -
              container.clientWidth / 2 +
              pillRect.width / 2
          )
        );
        container.scrollTo({ left: desiredLeft, behavior: 'smooth' });
      }
    });
    return () => cancelAnimationFrame(frameId);
  }, [resolvedSubView, visibleQuickViewPills.length]);

  // Find active group and item label
  const activeItem = allSubViewItems.find((item) => item.key === resolvedSubView);

  const activeGroup = subViewGroups.find((g) =>
    g.items.some((item) => item.key === resolvedSubView)
  );

  const renderContent = () => {
    switch (resolvedSubView) {
      case 'dashboard':
        return <PayrollDashboard onNavigateSubView={onNavigateSubView} />;
      case 'structures':
        return <SalaryStructuresView />;
      case 'components':
        return <SalaryComponentsView />;
      case 'salaries':
        return <EmployeeSalariesView />;
      case 'fuelAllowance':
        return <FuelAllowanceManagementView />;
      case 'revisions':
        return <SalaryRevisionsView initialTab="revisions" />;
      case 'increments':
        return <SalaryRevisionsView initialTab="increments" />;
      case 'arrears':
        return <SalaryRevisionsView initialTab="arrears" />;
      case 'overtime':
        return <AttendancePayrollView initialTab="overtime" />;
      case 'attendanceDeductions':
        return <AttendancePayrollView initialTab="attendanceDeductions" />;
      case 'lwp':
        return <AttendancePayrollView initialTab="lwp" />;
      case 'loans':
        return <LoansAdvancesView />;
      case 'bonuses':
        return <BonusesIncentivesView initialTab="bonuses" />;
      case 'incentives':
        return <BonusesIncentivesView initialTab="incentives" />;
      case 'commissions':
        return <BonusesIncentivesView initialTab="commissions" />;
      case 'tax':
        return <StatutoryComplianceView />;
      case 'eobi':
      case 'pessi':
        return <SalaryComponentsView />;
      case 'periods':
        return <PayrollProcessingCycleView initialTab="periods" />;
      case 'draftPayroll':
        return (
          <DraftPayrollView
            onNavigateToOfficialReview={(periodId) => onNavigateSubView('review')}
          />
        );
      case 'processing':
        return (
          <DraftPayrollView
            onNavigateToOfficialReview={(periodId) => onNavigateSubView('review')}
          />
        );
      case 'review':
        return <PayrollProcessingCycleView initialTab="review" />;
      case 'approval':
        return <PayrollProcessingCycleView initialTab="approval" />;
      case 'final':
        return <PayrollProcessingCycleView initialTab="final" />;
      case 'slips':
        return <SalarySlipsView />;
      case 'bank':
        return <BankSalarySheetView />;
      case 'cashDisbursement':
        return <CashDisbursementRegisterView />;
      case 'adjustments':
        return <PayrollAdjustmentsView />;
      case 'accounting':
        return <AccountingIntegrationView />;
      case 'reports':
        return <PayrollReportsView />;
      case 'settings':
        return <PayrollSettingsView />;
      default:
        return null;
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner with Module Identity & Active Breadcrumbs */}
      <div className="bg-linear-to-r from-emerald-900 via-slate-900 to-slate-900 text-white rounded-2xl p-6 shadow-sm border border-emerald-800/40">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-xs text-slate-400">Enterprise HRMS Core Suite</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2.5">
              <CreditCard className="w-6 h-6 text-emerald-400" />
              Payroll & Compensation Management
            </h1>
            <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
              Fully integrated enterprise payroll engine calculating wages, overtime, attendance deductions,
              statutory tax slabs, EOBI, and PESSI without duplicate data.
            </p>
          </div>

          <div className="flex items-center gap-2 bg-slate-800/80 px-3.5 py-2 rounded-xl border border-slate-700/80 text-xs">
            <span className="text-slate-400">{activeGroup?.groupName || 'Module'}</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
            <span className="font-semibold text-emerald-400">{activeItem?.label || 'Restricted'}</span>
          </div>
        </div>

        {/* Quick Horizontal Jump Pills for All Payroll Sections */}
        {visibleQuickViewPills.length > 0 && (
          <div className="mt-5 pt-4 border-t border-slate-800 flex items-center gap-2.5 text-xs">
            <span className="text-[11px] uppercase font-bold text-slate-400 shrink-0">Quick Views:</span>
            <div
              ref={quickViewsRef}
              className="flex items-center gap-2 overflow-x-auto pb-1.5 min-w-0 flex-1 custom-scrollbar"
            >
              {visibleQuickViewPills.map((pill) => {
                const isActive =
                  pill.kind === 'subView' &&
                  (resolvedSubView === pill.key ||
                    (pill.key === 'processing' && resolvedSubView === 'draftPayroll') ||
                    (pill.key === 'bank' && resolvedSubView === 'cashDisbursement'));
                return (
                  <button
                    key={pill.key}
                    data-quick-view={pill.key}
                    data-quick-view-active={isActive ? 'true' : undefined}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => {
                      if (pill.kind === 'navView') {
                        onNavigateView?.(pill.viewKey);
                      } else {
                        onNavigateSubView(pill.key);
                      }
                    }}
                    className={`px-3 py-1 rounded-lg shrink-0 font-medium transition-all ${
                      isActive
                        ? 'bg-emerald-500 text-white font-semibold shadow-xs'
                        : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700/80 hover:text-white'
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Main Subview Content */}
      <div className="min-h-[500px]">
        <ErrorBoundary fallbackTitle={`Error loading ${activeItem?.label || 'payroll view'}`}>
          {renderContent()}
        </ErrorBoundary>
      </div>
    </div>
  );
};
