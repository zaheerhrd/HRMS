import React, { useState, useEffect } from 'react';
import { Building2 } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { CompanyProvider, useCompany } from './context/CompanyContext.tsx';
import { Sidebar, ActiveNavView } from './components/layout/Sidebar.tsx';
import { Header } from './components/layout/Header.tsx';
import { ErrorBoundary } from './components/common/ErrorBoundary.tsx';
import { LoginPage } from './components/auth/LoginPage.tsx';
import { ChangePasswordModal } from './components/auth/ChangePasswordModal.tsx';
import { AccessDeniedView } from './components/common/AccessDeniedView.tsx';
import { GlobalActivityIndicator } from './components/common/Modal.tsx';
import { installGlobalActivityTracking } from './utils/uiLabels.ts';

// Personnel Views (Phase 2)
import { EmployeeMaster } from './components/personnel/EmployeeMaster.tsx';
import { EmploymentTypesMaster } from './components/personnel/EmploymentTypesMaster.tsx';
import { EmployeeOrgChart } from './components/personnel/EmployeeOrgChart.tsx';

// Master Views
import { DashboardView } from './components/org/DashboardView.tsx';

// Employee Relations & Grievances (Phase 13)
import { EmployeeRelationsView } from './components/er/EmployeeRelationsView.tsx';
import type { ERSubView } from './types/er.ts';

// Discipline & Disciplinary Management (Phase 14)
import { DisciplineManagementView } from './components/discipline/DisciplineManagementView.tsx';
import type { DisciplineSubView } from './components/discipline/types.ts';

// Employee Lifecycle & Separation Management (Phase 15)
import { SeparationManagementView } from './components/separation/SeparationManagementView.tsx';
import type { SeparationSubView } from './components/separation/types.ts';

// Statutory & Legal Compliance Management (Phase 16)
import { ComplianceManagementView } from './components/compliance/ComplianceManagementView.tsx';
import type { ComplianceSubView } from './types/compliance.ts';

// Health, Safety & Welfare Management (Phase 17)
import { SafetyManagementView } from './components/safety/SafetyManagementView.tsx';
import type { SafetySubView } from './types/safety.ts';

// Employee Documents & Digital Records (Phase 19)
import { DocumentManagementView } from './components/documents/DocumentManagementView.tsx';
import type { DocumentSubView } from './types/document.ts';

// HR Finance & Benefits Administration (Phase 20)
import { BenefitsManagementView } from './components/benefits/BenefitsManagementView.tsx';
import type { BenefitSubView } from './types/benefit.ts';

import { AnalyticsManagementView } from './components/analytics/AnalyticsManagementView.tsx';
import type { AnalyticsSubView } from './types/analytics.ts';

// Dedicated Reports Center (Phase 22)
import { ReportsHubView } from './components/reports/ReportsHubView.tsx';
import { ReportCenterView } from './components/reports/ReportCenterView.tsx';
import { ReportWindowGate } from './components/reports/ReportWindows.tsx';

// Employee Self-Service (Phase 18)
import { EssView } from './components/ess/EssView.tsx';
import type { EssSubView } from './components/ess/EssContext.tsx';

// Manager / HOD Self-Service (MSS)
import { MssView } from './components/mss/MssView.tsx';
import type { MssSubView } from './components/mss/MssContext.tsx';

// Employee Loans, Advances & Recoveries (Phase 12)
import { LoansView } from './components/loans/LoansView.tsx';
import type { LoanSubView } from './types/loan.ts';

// Employee Assets & Company Property (Phase 11)
import { AssetsView } from './components/assets/AssetsView.tsx';
import type { AssetSubView } from './types/asset.ts';

// Employee Movement & Career Management (Phase 10)
import { MovementView } from './components/movement/MovementView.tsx';
import type { MovementSubView } from './types/movement.ts';

// Training & Development Views (Phase 9)
import { TrainingView, type TrainingSubView } from './components/training/TrainingView.tsx';

// Payroll & Compensation Views (Phase 7)
import { PayrollView, type PayrollSubView } from './components/payroll/PayrollView.tsx';

// Leave Views (Phase 6)
import { LeaveView, LeaveSubView } from './components/leave/LeaveView.tsx';

// Attendance & Time Management Views (Phase 5)
import { AttendanceView, AttendanceSubView } from './components/attendance/AttendanceView.tsx';

// Onboarding Views (Phase 4)
import { OnboardingView, OnboardingSubView } from './components/onboarding/OnboardingView.tsx';

// Recruitment Views (Phase 3)
import { RecruitmentView, RecruitmentSubView } from './components/recruitment/RecruitmentView.tsx';
import { CandidateAssessmentPortal } from './components/recruitment/CandidateAssessmentPortal.tsx';
import { CompanyMaster } from './components/org/CompanyMaster.tsx';
import { LocationMaster } from './components/org/LocationMaster.tsx';
import { DepartmentMaster } from './components/org/DepartmentMaster.tsx';
import { SectionMaster } from './components/org/SectionMaster.tsx';
import { DesignationMaster } from './components/org/DesignationMaster.tsx';
import { PositionMaster } from './components/org/PositionMaster.tsx';
import { GradeMaster } from './components/org/GradeMaster.tsx';
import { ReportingHierarchyMaster } from './components/org/ReportingHierarchyMaster.tsx';
import { CostCentreMaster } from './components/org/CostCentreMaster.tsx';
import { EmployeeCategoryMaster } from './components/org/EmployeeCategoryMaster.tsx';
import { BankMaster } from './components/org/BankMaster.tsx';
import { DemographicsGeoMaster } from './components/org/DemographicsGeoMaster.tsx';
import { ShiftMaster } from './components/org/ShiftMaster.tsx';
import { PolicyMaster } from './components/org/PolicyMaster.tsx';
import { TemplateMaster } from './components/org/TemplateMaster.tsx';
import { CalendarMaster } from './components/org/CalendarMaster.tsx';
import { ApprovalMaster } from './components/org/ApprovalMaster.tsx';
import { RolesPermissionsMaster } from './components/org/RolesPermissionsMaster.tsx';
import { HrmsAdminSecurityView } from './components/admin/HrmsAdminSecurityView.tsx';
import { UserAccountManagementView } from './components/admin/UserAccountManagementView.tsx';
import { AuditLogViewer } from './components/org/AuditLogViewer.tsx';
import { BulkDataImportView } from './components/admin/bulkImport/BulkDataImportView.tsx';
import { FiscalYearPeriodManagementView } from './components/admin/fiscalYear/FiscalYearPeriodManagementView.tsx';
import { PerformanceView, PerformanceSubView } from './components/performance/PerformanceView.tsx';
import { NotificationAdminDashboard } from './components/notifications/NotificationAdminDashboard.tsx';
import { NotificationInboxView } from './components/notifications/NotificationInboxView.tsx';

function MainApp() {
  const { authFetch, currentUser, canAccessView, getDefaultView } = useAuth();
  const { refreshCompanies } = useCompany();

  const [activeView, setActiveView] = useState<ActiveNavView>(() => {
    return (getDefaultView() as ActiveNavView) || 'dashboard';
  });
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const handleSelectView = (view: ActiveNavView, reportId?: string) => {
    setActiveView(view);
    setSelectedReportId(reportId || null);
  };

  // When currentUser changes or on initial mount, if user lacks permission to activeView, redirect to their default accessible view
  useEffect(() => {
    if (currentUser && !canAccessView(activeView)) {
      const fallback = (getDefaultView() as ActiveNavView) || 'dashboard';
      setActiveView(fallback);
    }
  }, [currentUser, activeView, canAccessView, getDefaultView]);

  const renderActiveView = () => {
    // RBAC Security Check: If the authenticated user does not have permission for activeView,
    // prevent confidential rendering and display the professional Access Denied screen.
    if (!canAccessView(activeView)) {
      return (
        <AccessDeniedView
          attemptedView={activeView}
          onNavigate={(target) => setActiveView(target)}
        />
      );
    }

    if (activeView.startsWith('ess')) {
      let subView: EssSubView = 'dashboard';
      if (activeView === 'ess-profile') subView = 'profile';
      else if (activeView === 'ess-attendance') subView = 'attendance';
      else if (activeView === 'ess-leave') subView = 'leave';
      else if (activeView === 'ess-regularization') subView = 'regularization';
      else if (activeView === 'ess-overtime') subView = 'overtime';
      else if (activeView === 'ess-salary-slips') subView = 'salary-slips';
      else if (activeView === 'ess-documents') subView = 'documents';
      else if (activeView === 'ess-profile-change') subView = 'profile-change';
      else if (activeView === 'ess-loans') subView = 'loans';
      else if (activeView === 'ess-claims') subView = 'claims';
      else if (activeView === 'ess-grievances') subView = 'grievances';
      else if (activeView === 'ess-training') subView = 'training';
      else if (activeView === 'ess-hr-requests') subView = 'hr-requests';
      else if (activeView === 'ess-all-requests') subView = 'all-requests';
      else if (activeView === 'ess-manager') subView = 'manager';
      else if (activeView === 'ess-admin-dashboard') subView = 'admin-dashboard';

      return (
        <EssView
          currentSubView={subView}
          onNavigateSubView={(nextSub) => {
            const keyMap: Record<EssSubView, ActiveNavView> = {
              dashboard: 'ess-dashboard',
              profile: 'ess-profile',
              attendance: 'ess-attendance',
              leave: 'ess-leave',
              regularization: 'ess-regularization',
              overtime: 'ess-overtime',
              'salary-slips': 'ess-salary-slips',
              documents: 'ess-documents',
              'profile-change': 'ess-profile-change',
              loans: 'ess-loans',
              claims: 'ess-claims',
              grievances: 'ess-grievances',
              training: 'ess-training',
              'hr-requests': 'ess-hr-requests',
              'all-requests': 'ess-all-requests',
              manager: 'ess-manager',
              'admin-dashboard': 'ess-admin-dashboard',
            };
            setActiveView(keyMap[nextSub] || 'ess-dashboard');
          }}
        />
      );
    }

    if (activeView.startsWith('mss')) {
      let subView: MssSubView = 'dashboard';
      if (activeView === 'mss-availability-calendar') subView = 'availability-calendar';
      else if (activeView === 'mss-team') subView = 'team';
      else if (activeView === 'mss-attendance') subView = 'attendance';
      else if (activeView === 'mss-leaves') subView = 'leaves';
      else if (activeView === 'mss-regularizations') subView = 'regularizations';
      else if (activeView === 'mss-overtimes') subView = 'overtimes';
      else if (activeView === 'mss-requests') subView = 'requests';
      else if (activeView === 'mss-performance') subView = 'performance';
      else if (activeView === 'mss-requisitions') subView = 'requisitions';
      else if (activeView === 'mss-training') subView = 'training';
      else if (activeView === 'mss-discipline') subView = 'discipline';
      else if (activeView === 'mss-reports') subView = 'reports';
      else if (activeView === 'mss-history') subView = 'history';
      else if (activeView === 'mss-delegations') subView = 'delegations';

      return (
        <MssView
          initialSubView={subView}
          onNavigateSubView={(nextSub) => {
            const keyMap: Record<MssSubView, ActiveNavView> = {
              dashboard: 'mss-dashboard',
              'availability-calendar': 'mss-availability-calendar',
              team: 'mss-team',
              attendance: 'mss-attendance',
              leaves: 'mss-leaves',
              regularizations: 'mss-regularizations',
              overtimes: 'mss-overtimes',
              requests: 'mss-requests',
              performance: 'mss-performance',
              requisitions: 'mss-requisitions',
              training: 'mss-training',
              discipline: 'mss-discipline',
              reports: 'mss-reports',
              history: 'mss-history',
              delegations: 'mss-delegations',
            };
            setActiveView(keyMap[nextSub] || 'mss-dashboard');
          }}
        />
      );
    }

    if (activeView.startsWith('movement')) {
      let subView: MovementSubView = 'dashboard';
      if (activeView === 'movement-requests') subView = 'requests';
      else if (activeView === 'movement-transfers') subView = 'transfers';
      else if (activeView === 'movement-promotions') subView = 'promotions';
      else if (activeView === 'movement-demotions') subView = 'demotions';
      else if (activeView === 'movement-position-changes') subView = 'position-changes';
      else if (activeView === 'movement-designation-changes') subView = 'designation-changes';
      else if (activeView === 'movement-grade-changes') subView = 'grade-changes';
      else if (activeView === 'movement-reporting-manager-changes') subView = 'reporting-manager-changes';
      else if (activeView === 'movement-temporary-assignments') subView = 'temporary-assignments';
      else if (activeView === 'movement-salary-revisions') subView = 'salary-revisions';
      else if (activeView === 'movement-career-history') subView = 'career-history';
      else if (activeView === 'movement-succession-planning') subView = 'succession-planning';
      else if (activeView === 'movement-approvals') subView = 'approvals';
      else if (activeView === 'movement-reports') subView = 'reports';
      else if (activeView === 'movement-settings') subView = 'settings';

      return (
        <MovementView
          currentSubView={subView}
          onNavigateSubView={(nextSub) => {
            const keyMap: Record<MovementSubView, ActiveNavView> = {
              dashboard: 'movement-dashboard',
              requests: 'movement-requests',
              transfers: 'movement-transfers',
              promotions: 'movement-promotions',
              demotions: 'movement-demotions',
              'position-changes': 'movement-position-changes',
              'designation-changes': 'movement-designation-changes',
              'grade-changes': 'movement-grade-changes',
              'reporting-manager-changes': 'movement-reporting-manager-changes',
              'temporary-assignments': 'movement-temporary-assignments',
              'salary-revisions': 'movement-salary-revisions',
              'career-history': 'movement-career-history',
              'succession-planning': 'movement-succession-planning',
              approvals: 'movement-approvals',
              reports: 'movement-reports',
              settings: 'movement-settings',
            };
            setActiveView(keyMap[nextSub] || 'movement-dashboard');
          }}
        />
      );
    }

    if (activeView.startsWith('assets')) {
      let subView: AssetSubView = 'dashboard';
      if (activeView === 'assets-register') subView = 'register';
      else if (activeView === 'assets-categories') subView = 'categories';
      else if (activeView === 'assets-assignments') subView = 'assignments';
      else if (activeView === 'assets-transfers') subView = 'transfers';
      else if (activeView === 'assets-returns') subView = 'returns';
      else if (activeView === 'assets-damage-loss') subView = 'damage-loss';
      else if (activeView === 'assets-repairs') subView = 'repairs';
      else if (activeView === 'assets-clearance') subView = 'clearance';
      else if (activeView === 'assets-history') subView = 'history';
      else if (activeView === 'assets-reports') subView = 'reports';
      else if (activeView === 'assets-settings') subView = 'settings';

      return (
        <AssetsView
          currentSubView={subView}
          onNavigateSubView={(nextSub) => {
            const keyMap: Record<AssetSubView, ActiveNavView> = {
              dashboard: 'assets-dashboard',
              register: 'assets-register',
              categories: 'assets-categories',
              assignments: 'assets-assignments',
              transfers: 'assets-transfers',
              returns: 'assets-returns',
              'damage-loss': 'assets-damage-loss',
              repairs: 'assets-repairs',
              clearance: 'assets-clearance',
              history: 'assets-history',
              reports: 'assets-reports',
              settings: 'assets-settings',
            };
            setActiveView(keyMap[nextSub] || 'assets-dashboard');
          }}
        />
      );
    }

    if (activeView.startsWith('loans')) {
      let subView: LoanSubView = 'dashboard';
      if (activeView === 'loans-types') subView = 'types';
      else if (activeView === 'loans-policies') subView = 'policies';
      else if (activeView === 'loans-applications') subView = 'applications';
      else if (activeView === 'loans-approvals') subView = 'approvals';
      else if (activeView === 'loans-approved') subView = 'approved';
      else if (activeView === 'loans-disbursement') subView = 'disbursement';
      else if (activeView === 'loans-schedules') subView = 'schedules';
      else if (activeView === 'loans-deductions') subView = 'deductions';
      else if (activeView === 'loans-advances') subView = 'advances';
      else if (activeView === 'loans-recoveries') subView = 'recoveries';
      else if (activeView === 'loans-adjustments') subView = 'adjustments';
      else if (activeView === 'loans-balances') subView = 'balances';
      else if (activeView === 'loans-opening-balances') subView = 'openingBalances';
      else if (activeView === 'loans-settlement') subView = 'settlement';
      else if (activeView === 'loans-history') subView = 'history';
      else if (activeView === 'loans-reports') subView = 'reports';
      else if (activeView === 'loans-settings') subView = 'settings';

      return (
        <LoansView
          currentSubView={subView}
          onNavigateSubView={(nextSub) => {
            const keyMap: Record<LoanSubView, ActiveNavView> = {
              dashboard: 'loans-dashboard',
              types: 'loans-types',
              policies: 'loans-policies',
              applications: 'loans-applications',
              approvals: 'loans-approvals',
              approved: 'loans-approved',
              disbursement: 'loans-disbursement',
              schedules: 'loans-schedules',
              deductions: 'loans-deductions',
              advances: 'loans-advances',
              recoveries: 'loans-recoveries',
              adjustments: 'loans-adjustments',
              balances: 'loans-balances',
              openingBalances: 'loans-opening-balances',
              settlement: 'loans-settlement',
              history: 'loans-history',
              reports: 'loans-reports',
              settings: 'loans-settings',
            };
            setActiveView(keyMap[nextSub] || 'loans-dashboard');
          }}
        />
      );
    }

    if (activeView.startsWith('er')) {
      let subView: ERSubView = 'dashboard';
      if (activeView === 'er-complaints') subView = 'complaints';
      else if (activeView === 'er-grievances') subView = 'grievances';
      else if (activeView === 'er-my-cases') subView = 'my-cases';
      else if (activeView === 'er-pending-actions') subView = 'pending-actions';
      else if (activeView === 'er-investigations') subView = 'investigations';
      else if (activeView === 'er-counselling') subView = 'counselling';
      else if (activeView === 'er-conflicts') subView = 'conflicts';
      else if (activeView === 'er-meetings') subView = 'meetings';
      else if (activeView === 'er-feedback') subView = 'feedback';
      else if (activeView === 'er-resolutions') subView = 'resolutions';
      else if (activeView === 'er-history') subView = 'history';
      else if (activeView === 'er-reports') subView = 'reports';
      else if (activeView === 'er-settings') subView = 'settings';

      return (
        <EmployeeRelationsView
          currentSubView={subView}
          onNavigateSubView={(nextSub) => {
            const keyMap: Record<ERSubView, ActiveNavView> = {
              dashboard: 'er-dashboard',
              complaints: 'er-complaints',
              grievances: 'er-grievances',
              'my-cases': 'er-my-cases',
              'pending-actions': 'er-pending-actions',
              investigations: 'er-investigations',
              counselling: 'er-counselling',
              conflicts: 'er-conflicts',
              meetings: 'er-meetings',
              feedback: 'er-feedback',
              resolutions: 'er-resolutions',
              history: 'er-history',
              reports: 'er-reports',
              settings: 'er-settings',
            };
            setActiveView(keyMap[nextSub] || 'er-dashboard');
          }}
        />
      );
    }

    if (activeView.startsWith('discipline')) {
      let subView: DisciplineSubView = 'dashboard';
      if (activeView === 'discipline-cases') subView = 'cases';
      else if (activeView === 'discipline-violations') subView = 'violations';
      else if (activeView === 'discipline-notices') subView = 'notices';
      else if (activeView === 'discipline-responses') subView = 'responses';
      else if (activeView === 'discipline-investigations') subView = 'investigations';
      else if (activeView === 'discipline-hearings') subView = 'hearings';
      else if (activeView === 'discipline-decisions') subView = 'decisions';
      else if (activeView === 'discipline-warnings') subView = 'warnings';
      else if (activeView === 'discipline-penalties') subView = 'penalties';
      else if (activeView === 'discipline-appeals') subView = 'appeals';
      else if (activeView === 'discipline-history') subView = 'history';
      else if (activeView === 'discipline-reports') subView = 'reports';
      else if (activeView === 'discipline-settings') subView = 'settings';

      return (
        <DisciplineManagementView
          currentSubView={subView}
          onNavigateSubView={(nextSub) => {
            const keyMap: Record<DisciplineSubView, ActiveNavView> = {
              dashboard: 'discipline-dashboard',
              cases: 'discipline-cases',
              violations: 'discipline-violations',
              notices: 'discipline-notices',
              responses: 'discipline-responses',
              investigations: 'discipline-investigations',
              hearings: 'discipline-hearings',
              decisions: 'discipline-decisions',
              warnings: 'discipline-warnings',
              penalties: 'discipline-penalties',
              appeals: 'discipline-appeals',
              history: 'discipline-history',
              reports: 'discipline-reports',
              settings: 'discipline-settings',
            };
            setActiveView(keyMap[nextSub] || 'discipline-dashboard');
          }}
        />
      );
    }

    if (activeView.startsWith('separation')) {
      let subView: SeparationSubView = 'dashboard';
      if (activeView === 'separation-cases') subView = 'cases';
      else if (activeView === 'separation-resignations') subView = 'resignations';
      else if (activeView === 'separation-notice-period') subView = 'notice-period';
      else if (activeView === 'separation-early-release') subView = 'early-release';
      else if (activeView === 'separation-in-lieu') subView = 'in-lieu';
      else if (activeView === 'separation-terminations') subView = 'terminations';
      else if (activeView === 'separation-dismissals') subView = 'dismissals';
      else if (activeView === 'separation-retirements') subView = 'retirements';
      else if (activeView === 'separation-contract-expiry') subView = 'contract-expiry';
      else if (activeView === 'separation-position-abolition') subView = 'position-abolition';
      else if (activeView === 'separation-exit-interviews') subView = 'exit-interviews';
      else if (activeView === 'separation-clearance') subView = 'clearance';
      else if (activeView === 'separation-asset-recovery') subView = 'asset-recovery';
      else if (activeView === 'separation-settlements') subView = 'settlements';
      else if (activeView === 'separation-settlement-payments') subView = 'settlement-payments';
      else if (activeView === 'separation-certificates') subView = 'certificates';
      else if (activeView === 'separation-history') subView = 'history';
      else if (activeView === 'separation-reports') subView = 'reports';
      else if (activeView === 'separation-settings') subView = 'settings';

      return (
        <SeparationManagementView
          currentSubView={subView}
          onNavigateSubView={(nextSub) => {
            const keyMap: Record<SeparationSubView, ActiveNavView> = {
              dashboard: 'separation-dashboard',
              cases: 'separation-cases',
              resignations: 'separation-resignations',
              'notice-period': 'separation-notice-period',
              'early-release': 'separation-early-release',
              'in-lieu': 'separation-in-lieu',
              terminations: 'separation-terminations',
              dismissals: 'separation-dismissals',
              retirements: 'separation-retirements',
              'contract-expiry': 'separation-contract-expiry',
              'position-abolition': 'separation-position-abolition',
              'exit-interviews': 'separation-exit-interviews',
              clearance: 'separation-clearance',
              'asset-recovery': 'separation-asset-recovery',
              settlements: 'separation-settlements',
              'settlement-payments': 'separation-settlement-payments',
              certificates: 'separation-certificates',
              history: 'separation-history',
              reports: 'separation-reports',
              settings: 'separation-settings',
            };
            setActiveView(keyMap[nextSub] || 'separation-dashboard');
          }}
        />
      );
    }

    if (activeView.startsWith('compliance')) {
      let subView: ComplianceSubView = 'dashboard';
      if (activeView === 'compliance-overview') subView = 'overview';
      else if (activeView === 'compliance-legal-register') subView = 'legal-register';
      else if (activeView === 'compliance-applicability-matrix') subView = 'applicability-matrix';
      else if (activeView === 'compliance-eobi') subView = 'eobi';
      else if (activeView === 'compliance-social-security') subView = 'social-security';
      else if (activeView === 'compliance-income-tax') subView = 'income-tax';
      else if (activeView === 'compliance-professional-tax') subView = 'professional-tax';
      else if (activeView === 'compliance-labour-laws') subView = 'labour-laws';
      else if (activeView === 'compliance-minimum-wage') subView = 'minimum-wage';
      else if (activeView === 'compliance-working-hours') subView = 'working-hours-overtime';
      else if (activeView === 'compliance-overtime') subView = 'working-hours-overtime';
      else if (activeView === 'compliance-leave') subView = 'leave-compliance';
      else if (activeView === 'compliance-child-labour') subView = 'child-labour';
      else if (activeView === 'compliance-contracts') subView = 'contracts-compliance';
      else if (activeView === 'compliance-statutory-registers') subView = 'statutory-registers';
      else if (activeView === 'compliance-notices') subView = 'government-notices';
      else if (activeView === 'compliance-inspections') subView = 'labour-inspections';
      else if (activeView === 'compliance-legal-cases') subView = 'legal-cases';
      else if (activeView === 'compliance-calendar') subView = 'compliance-calendar';
      else if (activeView === 'compliance-reports') subView = 'reports';
      else if (activeView === 'compliance-settings') subView = 'settings';

      return (
        <ComplianceManagementView
          initialSubView={subView}
        />
      );
    }

    if (activeView.startsWith('safety')) {
      let subView: SafetySubView = 'dashboard';
      if (activeView === 'safety-medical-records') subView = 'medical-records';
      else if (activeView === 'safety-medical-fitness') subView = 'medical-fitness';
      else if (activeView === 'safety-incidents') subView = 'incidents';
      else if (activeView === 'safety-investigations') subView = 'investigations';
      else if (activeView === 'safety-capa') subView = 'capa';
      else if (activeView === 'safety-first-aid') subView = 'first-aid';
      else if (activeView === 'safety-claims') subView = 'claims';
      else if (activeView === 'safety-providers') subView = 'providers';
      else if (activeView === 'safety-training') subView = 'safety-training';
      else if (activeView === 'safety-ppe') subView = 'ppe';
      else if (activeView === 'safety-welfare-facilities') subView = 'welfare-facilities';
      else if (activeView === 'safety-welfare-requests') subView = 'welfare-requests';
      else if (activeView === 'safety-inspections') subView = 'inspections';
      else if (activeView === 'safety-hazards') subView = 'hazards';
      else if (activeView === 'safety-reports') subView = 'reports';
      else if (activeView === 'safety-settings') subView = 'settings';

      return (
        <SafetyManagementView
          initialSubView={subView}
        />
      );
    }

    if (activeView.startsWith('documents')) {
      let subView: DocumentSubView = 'dashboard';
      if (activeView === 'documents-register') subView = 'register';
      else if (activeView === 'documents-cnic') subView = 'cnic';
      else if (activeView === 'documents-contracts') subView = 'contracts';
      else if (activeView === 'documents-letters') subView = 'letters';
      else if (activeView === 'documents-verification') subView = 'verification';
      else if (activeView === 'documents-expiry') subView = 'expiry';
      else if (activeView === 'documents-categories') subView = 'categories';
      else if (activeView === 'documents-search') subView = 'search';
      else if (activeView === 'documents-reports') subView = 'reports';
      else if (activeView === 'documents-settings') subView = 'settings';

      return (
        <DocumentManagementView
          initialSubView={subView}
        />
      );
    }

    if (activeView.startsWith('benefits')) {
      let subView: BenefitSubView = 'dashboard';
      if (activeView === 'benefits-policies') subView = 'policies';
      else if (activeView === 'benefits-eligibility') subView = 'eligibility';
      else if (activeView === 'benefits-enrolments') subView = 'enrolments';
      else if (activeView === 'benefits-medical') subView = 'medical';
      else if (activeView === 'benefits-insurance') subView = 'insurance';
      else if (activeView === 'benefits-life-insurance') subView = 'life-insurance';
      else if (activeView === 'benefits-provident-fund') subView = 'provident-fund';
      else if (activeView === 'benefits-gratuity') subView = 'gratuity';
      else if (activeView === 'benefits-bonus') subView = 'bonus';
      else if (activeView === 'benefits-incentives') subView = 'incentives';
      else if (activeView === 'benefits-fuel') subView = 'fuel';
      else if (activeView === 'benefits-mobile') subView = 'mobile';
      else if (activeView === 'benefits-travel') subView = 'travel';
      else if (activeView === 'benefits-welfare-other') subView = 'welfare-other';
      else if (activeView === 'benefits-claims') subView = 'claims';
      else if (activeView === 'benefits-approvals') subView = 'approvals';
      else if (activeView === 'benefits-payments') subView = 'payments';
      else if (activeView === 'benefits-history') subView = 'history';
      else if (activeView === 'benefits-reports') subView = 'reports';
      else if (activeView === 'benefits-settings') subView = 'settings';

      return (
        <BenefitsManagementView
          initialSubView={subView}
        />
      );
    }

    if (activeView.startsWith('analytics')) {
      let subView: AnalyticsSubView = 'management-dashboard';
      if (activeView === 'analytics-dashboard') subView = 'management-dashboard';
      else if (activeView === 'analytics-management') subView = 'management-dashboard';
      else if (activeView === 'analytics-kpi') subView = 'kpi-dashboard';
      else if (activeView === 'analytics-headcount') subView = 'employee-headcount';
      else if (activeView === 'analytics-dept-headcount') subView = 'dept-headcount';
      else if (activeView === 'analytics-manpower-cost') subView = 'manpower-cost';
      else if (activeView === 'analytics-attendance') subView = 'attendance';
      else if (activeView === 'analytics-absenteeism') subView = 'absenteeism';
      else if (activeView === 'analytics-overtime') subView = 'overtime';
      else if (activeView === 'analytics-leave') subView = 'leave';
      else if (activeView === 'analytics-payroll') subView = 'payroll';
      else if (activeView === 'analytics-turnover') subView = 'turnover';
      else if (activeView === 'analytics-recruitment') subView = 'recruitment';
      else if (activeView === 'analytics-training') subView = 'training';
      else if (activeView === 'analytics-performance') subView = 'performance';
      else if (activeView === 'analytics-disciplinary') subView = 'disciplinary';
      else if (activeView === 'analytics-movement') subView = 'movement';
      else if (activeView === 'analytics-statutory') subView = 'statutory';
      else if (activeView === 'analytics-report-builder') subView = 'report-builder';
      else if (activeView === 'analytics-scheduled-reports') subView = 'scheduled-reports';
      else if (activeView === 'analytics-report-history') subView = 'report-history';
      else if (activeView === 'analytics-settings') subView = 'analytics-settings';

      return (
        <AnalyticsManagementView
          initialSubView={subView}
        />
      );
    }

    if (activeView === 'reports-center') {
      return <ReportCenterView />;
    }

    if (activeView.startsWith('reports')) {
      return (
        <ReportsHubView
          activeNavView={activeView}
          selectedReportId={selectedReportId}
          onNavigateView={(view) => {
            if (view.startsWith('reports') || view.startsWith('analytics')) {
              setActiveView(view as ActiveNavView);
            }
          }}
        />
      );
    }

    if (activeView.startsWith('training')) {
      let subView: TrainingSubView = 'dashboard';
      if (activeView === 'training-programs') subView = 'programs';
      else if (activeView === 'training-quizzes') subView = 'quizzes';
      else if (activeView === 'training-providers') subView = 'providers';
      else if (activeView === 'training-trainers') subView = 'trainers';
      else if (activeView === 'training-sessions') subView = 'sessions';
      else if (activeView === 'training-calendar') subView = 'calendar';
      else if (activeView === 'training-enrollment') subView = 'enrollment';
      else if (activeView === 'training-attendance') subView = 'attendance';
      else if (activeView === 'training-costs') subView = 'costs';
      else if (activeView === 'training-evaluations') subView = 'evaluations';
      else if (activeView === 'training-certifications') subView = 'certifications';
      else if (activeView === 'training-needs') subView = 'needs';
      else if (activeView === 'training-requests') subView = 'requests';
      else if (activeView === 'training-skills') subView = 'skills';
      else if (activeView === 'training-idp') subView = 'idp';
      else if (activeView === 'training-reports') subView = 'reports';
      else if (activeView === 'training-settings') subView = 'settings';

      return (
        <TrainingView
          currentSubView={subView}
          onNavigateSubView={(nextSub) => {
            const keyMap: Record<TrainingSubView, ActiveNavView> = {
              dashboard: 'training-dashboard',
              programs: 'training-programs',
              quizzes: 'training-quizzes',
              providers: 'training-providers',
              trainers: 'training-trainers',
              sessions: 'training-sessions',
              calendar: 'training-calendar',
              enrollment: 'training-enrollment',
              attendance: 'training-attendance',
              costs: 'training-costs',
              evaluations: 'training-evaluations',
              certifications: 'training-certifications',
              needs: 'training-needs',
              requests: 'training-requests',
              skills: 'training-skills',
              idp: 'training-idp',
              reports: 'training-reports',
              settings: 'training-settings',
            };
            setActiveView(keyMap[nextSub] || 'training-dashboard');
          }}
        />
      );
    }

    if (activeView.startsWith('performance')) {
      let subView: PerformanceSubView = 'dashboard';
      if (activeView === 'performance-cycles') subView = 'cycles';
      else if (activeView === 'performance-kpi-library') subView = 'kpiLibrary';
      else if (activeView === 'performance-employee-kras') subView = 'employeeKras';
      else if (activeView === 'performance-goals') subView = 'goals';
      else if (activeView === 'performance-competencies') subView = 'competencies';
      else if (activeView === 'performance-templates') subView = 'templates';
      else if (activeView === 'performance-reviews') subView = 'reviews';
      else if (activeView === 'performance-matrix') subView = 'matrix';
      else if (activeView === 'performance-pip') subView = 'pip';
      else if (activeView === 'performance-increments') subView = 'increments';
      else if (activeView === 'performance-reports') subView = 'reports';
      else if (activeView === 'performance-settings') subView = 'settings';

      return (
        <PerformanceView
          currentSubView={subView}
          onNavigateSubView={(nextSub) => {
            const keyMap: Record<PerformanceSubView, ActiveNavView> = {
              dashboard: 'performance-dashboard',
              cycles: 'performance-cycles',
              kpiLibrary: 'performance-kpi-library',
              employeeKras: 'performance-employee-kras',
              goals: 'performance-goals',
              competencies: 'performance-competencies',
              templates: 'performance-templates',
              reviews: 'performance-reviews',
              matrix: 'performance-matrix',
              pip: 'performance-pip',
              increments: 'performance-increments',
              reports: 'performance-reports',
              settings: 'performance-settings',
            };
            setActiveView(keyMap[nextSub] || 'performance-dashboard');
          }}
        />
      );
    }

    if (activeView.startsWith('payroll')) {
      if (activeView === 'payroll-fuel-allowance') {
        setTimeout(() => setActiveView('benefits-fuel'), 0);
        return <BenefitsManagementView initialSubView="fuel" />;
      }
      let subView: PayrollSubView = 'dashboard';
      if (activeView === 'payroll-structures') subView = 'structures';
      else if (activeView === 'payroll-components') subView = 'components';
      else if (activeView === 'payroll-salaries') subView = 'salaries';
      else if (activeView === 'payroll-fuel-allowance') subView = 'fuelAllowance';
      else if (activeView === 'payroll-revisions') subView = 'revisions';
      else if (activeView === 'payroll-increments') subView = 'increments';
      else if (activeView === 'payroll-arrears') subView = 'arrears';
      else if (activeView === 'payroll-overtime') subView = 'overtime';
      else if (activeView === 'payroll-attendance-deductions') subView = 'attendanceDeductions';
      else if (activeView === 'payroll-lwp') subView = 'lwp';
      else if (activeView === 'payroll-loans') subView = 'loans';
      else if (activeView === 'payroll-bonuses') subView = 'bonuses';
      else if (activeView === 'payroll-incentives') subView = 'incentives';
      else if (activeView === 'payroll-commissions') subView = 'commissions';
      else if (activeView === 'payroll-tax') subView = 'tax';
      else if (activeView === 'payroll-eobi') subView = 'eobi';
      else if (activeView === 'payroll-pessi') subView = 'pessi';
      else if (activeView === 'payroll-periods') subView = 'periods';
      else if (activeView === 'payroll-processing') subView = 'processing';
      else if (activeView === 'payroll-review') subView = 'review';
      else if (activeView === 'payroll-approval') subView = 'approval';
      else if (activeView === 'payroll-final') subView = 'final';
      else if (activeView === 'payroll-slips') subView = 'slips';
      else if (activeView === 'payroll-bank') subView = 'bank';
      else if (activeView === 'payroll-adjustments') subView = 'adjustments';
      else if (activeView === 'payroll-reports') subView = 'reports';
      else if (activeView === 'payroll-settings') subView = 'settings';
      else if (activeView === 'payroll-accounting') subView = 'accounting';

      return (
        <PayrollView
          currentSubView={subView}
          onNavigateSubView={(nextSub) => {
            const keyMap: Record<PayrollSubView, ActiveNavView> = {
              dashboard: 'payroll-dashboard',
              structures: 'payroll-structures',
              components: 'payroll-components',
              salaries: 'payroll-salaries',
              fuelAllowance: 'payroll-fuel-allowance',
              revisions: 'payroll-revisions',
              increments: 'payroll-increments',
              arrears: 'payroll-arrears',
              overtime: 'payroll-overtime',
              attendanceDeductions: 'payroll-attendance-deductions',
              lwp: 'payroll-lwp',
              loans: 'payroll-loans',
              bonuses: 'payroll-bonuses',
              incentives: 'payroll-incentives',
              commissions: 'payroll-commissions',
              tax: 'payroll-tax',
              eobi: 'payroll-eobi',
              pessi: 'payroll-pessi',
              periods: 'payroll-periods',
              draftPayroll: 'payroll-processing',
              processing: 'payroll-processing',
              review: 'payroll-review',
              approval: 'payroll-approval',
              final: 'payroll-final',
              slips: 'payroll-slips',
              bank: 'payroll-bank',
              cashDisbursement: 'payroll-bank',
              adjustments: 'payroll-adjustments',
              accounting: 'payroll-accounting',
              reports: 'payroll-reports',
              settings: 'payroll-settings',
            };
            setActiveView(keyMap[nextSub] || 'payroll-dashboard');
          }}
          onNavigateView={(view) => setActiveView(view as ActiveNavView)}
        />
      );
    }

    if (activeView.startsWith('attendance')) {
      let subView: AttendanceSubView = 'dashboard';
      if (activeView === 'attendance-daily') subView = 'daily';
      else if (activeView === 'attendance-calendar') subView = 'calendar';
      else if (activeView === 'attendance-transactions') subView = 'transactions';
      else if (activeView === 'attendance-punches') subView = 'punches';
      else if (activeView === 'attendance-devices') subView = 'devices';
      else if (activeView === 'attendance-shifts') subView = 'shifts';
      else if (activeView === 'attendance-roster') subView = 'roster';
      else if (activeView === 'attendance-off-swaps') subView = 'offSwaps';
      else if (activeView === 'attendance-late-early') subView = 'lateEarly';
      else if (activeView === 'attendance-missing') subView = 'missing';
      else if (activeView === 'attendance-overtime') subView = 'overtime';
      else if (activeView === 'attendance-regularization') subView = 'regularization';
      else if (activeView === 'attendance-approvals') subView = 'approvals';
      else if (activeView === 'attendance-processing') subView = 'processing';
      else if (activeView === 'attendance-closing') subView = 'closing';
      else if (activeView === 'attendance-reports') subView = 'reports';

      return (
        <AttendanceView
          currentSubView={subView}
          onNavigateSubView={(nextSub) => {
            const keyMap: Record<AttendanceSubView, ActiveNavView> = {
              dashboard: 'attendance-dashboard',
              daily: 'attendance-daily',
              calendar: 'attendance-calendar',
              transactions: 'attendance-transactions',
              punches: 'attendance-punches',
              devices: 'attendance-devices',
              shifts: 'attendance-shifts',
              roster: 'attendance-roster',
              offSwaps: 'attendance-off-swaps',
              lateEarly: 'attendance-late-early',
              missing: 'attendance-missing',
              overtime: 'attendance-overtime',
              regularization: 'attendance-regularization',
              approvals: 'attendance-approvals',
              processing: 'attendance-processing',
              closing: 'attendance-closing',
              reports: 'attendance-reports',
            };
            setActiveView(keyMap[nextSub] || 'attendance-dashboard');
          }}
        />
      );
    }

    if (activeView.startsWith('leave')) {
      let subView: LeaveSubView = 'dashboard';
      if (activeView === 'leave-types') subView = 'types';
      else if (activeView === 'leave-policies') subView = 'policies';
      else if (activeView === 'leave-entitlements') subView = 'entitlements';
      else if (activeView === 'leave-accrual') subView = 'accrual';
      else if (activeView === 'leave-balances') subView = 'balances';
      else if (activeView === 'leave-applications') subView = 'applications';
      else if (activeView === 'leave-approvals') subView = 'approvals';
      else if (activeView === 'leave-calendar') subView = 'calendar';
      else if (activeView === 'leave-adjustments') subView = 'adjustments';
      else if (activeView === 'leave-encashment') subView = 'encashment';
      else if (activeView === 'leave-lwp') subView = 'lwp';
      else if (activeView === 'leave-reports') subView = 'reports';
      else if (activeView === 'leave-settings') subView = 'settings';

      return (
        <LeaveView
          currentSubView={subView}
          onNavigateSubView={(nextSub) => {
            const keyMap: Record<LeaveSubView, ActiveNavView> = {
              dashboard: 'leave-dashboard',
              types: 'leave-types',
              policies: 'leave-policies',
              entitlements: 'leave-entitlements',
              accrual: 'leave-accrual',
              balances: 'leave-balances',
              applications: 'leave-applications',
              approvals: 'leave-approvals',
              calendar: 'leave-calendar',
              adjustments: 'leave-adjustments',
              encashment: 'leave-encashment',
              lwp: 'leave-lwp',
              reports: 'leave-reports',
              settings: 'leave-settings',
            };
            setActiveView(keyMap[nextSub] || 'leave-dashboard');
          }}
          onOpenBulkImport={() => setActiveView('bulk-import')}
        />
      );
    }

    if (activeView.startsWith('onboarding')) {
      let subView: OnboardingSubView = 'dashboard';
      if (activeView === 'onboarding-checklist') subView = 'checklist';
      else if (activeView === 'onboarding-pending') subView = 'pendingJoinings';
      else if (activeView === 'onboarding-registration') subView = 'registration';
      else if (activeView === 'onboarding-verification') subView = 'verification';
      else if (activeView === 'onboarding-allocation') subView = 'allocation';
      else if (activeView === 'onboarding-shift') subView = 'shiftAllocation';
      else if (activeView === 'onboarding-assets') subView = 'assets';
      else if (activeView === 'onboarding-uniform-ppe') subView = 'uniformPpe';
      else if (activeView === 'onboarding-access') subView = 'access';
      else if (activeView === 'onboarding-orientation') subView = 'orientation';
      else if (activeView === 'onboarding-policies') subView = 'policies';
      else if (activeView === 'onboarding-probation') subView = 'probation';
      else if (activeView === 'onboarding-completed') subView = 'completed';
      else if (activeView === 'onboarding-reports') subView = 'reports';

      return (
        <OnboardingView
          currentSubView={subView}
          onNavigateSubView={(nextSub) => {
            const keyMap: Record<OnboardingSubView, ActiveNavView> = {
              dashboard: 'onboarding-dashboard',
              checklist: 'onboarding-checklist',
              pendingJoinings: 'onboarding-pending',
              registration: 'onboarding-registration',
              verification: 'onboarding-verification',
              allocation: 'onboarding-allocation',
              shiftAllocation: 'onboarding-shift',
              assets: 'onboarding-assets',
              uniformPpe: 'onboarding-uniform-ppe',
              access: 'onboarding-access',
              orientation: 'onboarding-orientation',
              policies: 'onboarding-policies',
              probation: 'onboarding-probation',
              completed: 'onboarding-completed',
              reports: 'onboarding-reports',
            };
            setActiveView(keyMap[nextSub] || 'onboarding-dashboard');
          }}
          onNavigateToEmployeeProfile={(empId) => {
            setActiveView('employees');
          }}
        />
      );
    }

    if (activeView.startsWith('recruitment')) {
      let subView: RecruitmentSubView = 'dashboard';
      if (activeView === 'recruitment-requisitions') subView = 'requisitions';
      else if (activeView === 'recruitment-vacancies') subView = 'vacancies';
      else if (activeView === 'recruitment-job-descriptions') subView = 'jobDescriptions';
      else if (activeView === 'recruitment-advertisements') subView = 'advertisements';
      else if (activeView === 'recruitment-candidates') subView = 'candidates';
      else if (activeView === 'recruitment-applications') subView = 'applications';
      else if (activeView === 'recruitment-screening') subView = 'screening';
      else if (activeView === 'recruitment-interviews') subView = 'interviews';
      else if (activeView === 'recruitment-tests') subView = 'tests';
      else if (activeView === 'recruitment-shortlisting') subView = 'shortlisting';
      else if (activeView === 'recruitment-selection') subView = 'selection';
      else if (activeView === 'recruitment-offers') subView = 'offers';
      else if (activeView === 'recruitment-pre-employment') subView = 'preEmployment';
      else if (activeView === 'recruitment-verification') subView = 'verification';
      else if (activeView === 'recruitment-medical') subView = 'medical';
      else if (activeView === 'recruitment-reports') subView = 'reports';

      return (
        <RecruitmentView
          currentSubView={subView}
          onNavigateSubView={(nextSub) => {
            const keyMap: Record<RecruitmentSubView, ActiveNavView> = {
              dashboard: 'recruitment-dashboard',
              requisitions: 'recruitment-requisitions',
              vacancies: 'recruitment-vacancies',
              jobDescriptions: 'recruitment-job-descriptions',
              advertisements: 'recruitment-advertisements',
              candidates: 'recruitment-candidates',
              applications: 'recruitment-applications',
              screening: 'recruitment-screening',
              interviews: 'recruitment-interviews',
              tests: 'recruitment-tests',
              shortlisting: 'recruitment-shortlisting',
              selection: 'recruitment-selection',
              offers: 'recruitment-offers',
              preEmployment: 'recruitment-pre-employment',
              verification: 'recruitment-verification',
              medical: 'recruitment-medical',
              reports: 'recruitment-reports',
            };
            setActiveView(keyMap[nextSub] || 'recruitment-dashboard');
          }}
          onNavigateToEmployeeProfile={(empId) => {
            setActiveView('employees');
          }}
        />
      );
    }

    switch (activeView) {
      case 'dashboard':
        return <DashboardView onNavigate={setActiveView} />;
      case 'employees':
        return (
          <EmployeeMaster
            onNavigateToOrgChart={() => setActiveView('orgChart')}
            onNavigateToEmploymentTypes={
              canAccessView('employmentTypes') ? () => setActiveView('employmentTypes') : undefined
            }
          />
        );
      case 'employmentTypes':
        return <EmploymentTypesMaster />;
      case 'orgChart':
        return <EmployeeOrgChart onSelectEmployee={() => setActiveView('employees')} />;
      case 'companies':
        return <CompanyMaster />;
      case 'locations':
        return <LocationMaster />;
      case 'departments':
        return <DepartmentMaster />;
      case 'sections':
        return <SectionMaster />;
      case 'designations':
        return <DesignationMaster />;
      case 'positions':
        return <PositionMaster />;
      case 'grades':
        return <GradeMaster />;
      case 'reporting':
        return <ReportingHierarchyMaster />;
      case 'costCentres':
        return <CostCentreMaster />;
      case 'categories':
        return <EmployeeCategoryMaster />;
      case 'banks':
        return <BankMaster />;
      case 'demographics':
        return <DemographicsGeoMaster />;
      case 'shifts':
        return <ShiftMaster />;
      case 'policies':
        return <PolicyMaster />;
      case 'templates':
        return <TemplateMaster />;
      case 'calendar':
        return <CalendarMaster />;
      case 'approvals':
        return <ApprovalMaster />;
      case 'notifications-dashboard':
        return <NotificationAdminDashboard />;
      case 'notifications-inbox':
        return <NotificationInboxView onNavigate={setActiveView} />;
      case 'notifications-announcements':
        return <NotificationInboxView onNavigate={setActiveView} initialTab="announcements" />;
      case 'notifications-polls':
        return <NotificationInboxView onNavigate={setActiveView} initialTab="polls" />;
      case 'notifications-surveys':
        return <NotificationInboxView onNavigate={setActiveView} initialTab="surveys" />;
      case 'notifications-suggestions':
        return <NotificationInboxView onNavigate={setActiveView} initialTab="suggestions" />;
      case 'notifications-events':
        return <NotificationInboxView onNavigate={setActiveView} initialTab="events" />;
      case 'admin-security':
        return <HrmsAdminSecurityView onNavigateToView={setActiveView} />;
      case 'user-accounts':
        return <UserAccountManagementView />;
      case 'rolesPermissions':
        return <RolesPermissionsMaster />;

      case 'auditLogs':
        return <AuditLogViewer />;
      case 'bulk-import':
        return <BulkDataImportView />;
      case 'fiscal-years':
        return <FiscalYearPeriodManagementView onNavigateToPayroll={() => setActiveView('payroll-periods')} />;
      default:
        return <DashboardView onNavigate={setActiveView} />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Sidebar Navigation */}
      <Sidebar
        activeView={activeView}
        onSelectView={handleSelectView}
        isMobileOpen={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-72 flex flex-col min-w-0">
        <Header
          onToggleMobileMenu={() => setIsMobileMenuOpen((prev) => !prev)}
          onNavigate={(view) => setActiveView(view)}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <ErrorBoundary fallbackTitle="Unable to load module view">
            {renderActiveView()}
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}

function AppContent() {
  const { isAuthenticated, isLoading, currentUser, refreshUser } = useAuth();

  // Loading state while verifying server-side session cookie
  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center p-4">
        <div className="w-14 h-14 rounded-2xl bg-indigo-600 flex items-center justify-center mb-4 shadow-xl shadow-indigo-500/20 animate-pulse">
          <Building2 className="w-8 h-8 text-white" />
        </div>
        <div className="flex items-center gap-2.5 text-slate-300 text-xs font-semibold">
          <div className="w-4 h-4 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" />
          <span>Verifying secure enterprise session...</span>
        </div>
      </div>
    );
  }

  // Not authenticated: Show Login Page
  if (!isAuthenticated) {
    return <LoginPage />;
  }

  // Authenticated but password change is mandatory (temporary password issued)
  if (currentUser?.forcePasswordChange) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
        <ChangePasswordModal
          isOpen={true}
          onSuccess={async () => {
            await refreshUser();
          }}
        />
      </div>
    );
  }

  // Authenticated & Active: Render full HRMS Application
  return (
    <CompanyProvider>
      <MainApp />
    </CompanyProvider>
  );
}

export default function App() {
  useEffect(() => {
    installGlobalActivityTracking();
    const handleWheel = () => {
      const activeEl = document.activeElement;
      if (activeEl instanceof HTMLInputElement && activeEl.type === 'number') {
        activeEl.blur();
      }
    };
    document.addEventListener('wheel', handleWheel, { capture: true, passive: true });
    return () => document.removeEventListener('wheel', handleWheel, { capture: true });
  }, []);

  // External Candidate Assessment Portal (?assessmentToken=... or /candidate-assessment/:token)
  const searchParams = new URLSearchParams(window.location.search);
  const queryToken = searchParams.get('assessmentToken');
  const pathMatch = window.location.pathname.match(/^\/candidate-assessment\/([^/]+)/);
  const assessmentToken = queryToken || (pathMatch ? decodeURIComponent(pathMatch[1]) : null);

  if (assessmentToken) {
    return (
      <>
        <GlobalActivityIndicator />
        <CandidateAssessmentPortal token={assessmentToken} />
      </>
    );
  }

  // Report filter / report windows are opened by the Report Center as separate browser windows (?rw=filter|view)
  const isReportWindow = searchParams.has('rw');
  return (
    <AuthProvider>
      <GlobalActivityIndicator />
      {isReportWindow ? <ReportWindowGate /> : <AppContent />}
    </AuthProvider>
  );
}
