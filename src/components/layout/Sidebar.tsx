import React, { useState, useEffect, useRef } from 'react';
import {
  LayoutDashboard,
  Building2,
  Users,
  Briefcase,
  Clock,
  CalendarCheck,
  CreditCard,
  FileSpreadsheet,
  TrendingUp,
  GraduationCap,
  HeartHandshake,
  DollarSign,
  Package,
  ShieldCheck,
  Scale,
  LogOut,
  BarChart3,
  UserCheck,
  Settings,
  Bell,
  ChevronDown,

  ChevronRight,
  MapPin,
  GitBranch,
  Layers,
  Award,
  Compass,
  FileText,
  Sliders,
  Calendar,
  Lock,
  Key,
  FileCheck2,
  HeartPulse,
  CheckCircle2,
  Globe,
  AlertCircle,
  RefreshCw,
  Megaphone,
  Lightbulb,
  Fingerprint,
  CalendarDays,
  AlertTriangle,
  Sparkles,
  SlidersHorizontal,
  Play,
  Percent,
  Target,
  ArrowRightLeft,
  TrendingDown,
  Shield,
  History,
  Grid,
  RotateCcw,
  Wrench,
  Banknote,
  FileCheck,
  User,
  Edit3,
  Receipt,
  PieChart,
  Zap,
  UploadCloud,
  ArrowRightCircle,
  Fuel,
  Cpu,
  MessageSquare,
  Send,
  HelpCircle,
  ShieldAlert,
  UserMinus,
  Landmark,
  XCircle,
  Flame,
  Stethoscope,
  HardHat,
  Droplet,
  Heart,
  ClipboardCheck,
  FolderGit2,
  Wallet,
  PiggyBank,
  Gift,
  Smartphone,
  Vote,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';

export type ActiveNavView =
  | 'dashboard'
  | 'analytics'
  | 'analytics-dashboard'
  | 'analytics-management'
  | 'analytics-kpi'
  | 'analytics-headcount'
  | 'analytics-dept-headcount'
  | 'analytics-manpower-cost'
  | 'analytics-attendance'
  | 'analytics-absenteeism'
  | 'analytics-overtime'
  | 'analytics-leave'
  | 'analytics-payroll'
  | 'analytics-turnover'
  | 'analytics-recruitment'
  | 'analytics-training'
  | 'analytics-performance'
  | 'analytics-disciplinary'
  | 'analytics-movement'
  | 'analytics-statutory'
  | 'analytics-report-builder'
  | 'analytics-scheduled-reports'
  | 'analytics-report-history'
  | 'analytics-settings'
  | 'benefits'
  | 'benefits-dashboard'
  | 'benefits-policies'
  | 'benefits-eligibility'
  | 'benefits-enrolments'
  | 'benefits-medical'
  | 'benefits-insurance'
  | 'benefits-life-insurance'
  | 'benefits-provident-fund'
  | 'benefits-gratuity'
  | 'benefits-bonus'
  | 'benefits-incentives'
  | 'benefits-fuel'
  | 'benefits-mobile'
  | 'benefits-travel'
  | 'benefits-welfare-other'
  | 'benefits-claims'
  | 'benefits-approvals'
  | 'benefits-payments'
  | 'benefits-history'
  | 'benefits-reports'
  | 'benefits-settings'
  | 'documents'
  | 'documents-dashboard'
  | 'documents-register'
  | 'documents-cnic'
  | 'documents-contracts'
  | 'documents-letters'
  | 'documents-verification'
  | 'documents-expiry'
  | 'documents-categories'
  | 'documents-search'
  | 'documents-reports'
  | 'documents-settings'
  | 'er'
  | 'er-dashboard'
  | 'er-complaints'
  | 'er-grievances'
  | 'er-my-cases'
  | 'er-pending-actions'
  | 'er-investigations'
  | 'er-counselling'
  | 'er-conflicts'
  | 'er-meetings'
  | 'er-feedback'
  | 'er-resolutions'
  | 'er-history'
  | 'er-reports'
  | 'er-settings'
  | 'discipline'
  | 'discipline-dashboard'
  | 'discipline-cases'
  | 'discipline-violations'
  | 'discipline-notices'
  | 'discipline-responses'
  | 'discipline-investigations'
  | 'discipline-hearings'
  | 'discipline-decisions'
  | 'discipline-warnings'
  | 'discipline-penalties'
  | 'discipline-appeals'
  | 'discipline-history'
  | 'discipline-reports'
  | 'discipline-settings'
  | 'separation'
  | 'separation-dashboard'
  | 'separation-cases'
  | 'separation-resignations'
  | 'separation-notice-period'
  | 'separation-early-release'
  | 'separation-in-lieu'
  | 'separation-terminations'
  | 'separation-dismissals'
  | 'separation-retirements'
  | 'separation-contract-expiry'
  | 'separation-position-abolition'
  | 'separation-exit-interviews'
  | 'separation-clearance'
  | 'separation-asset-recovery'
  | 'separation-settlements'
  | 'separation-settlement-payments'
  | 'separation-certificates'
  | 'separation-history'
  | 'separation-reports'
  | 'separation-settings'
  | 'compliance'
  | 'compliance-dashboard'
  | 'compliance-overview'
  | 'compliance-legal-register'
  | 'compliance-applicability-matrix'
  | 'compliance-eobi'
  | 'compliance-social-security'
  | 'compliance-income-tax'
  | 'compliance-professional-tax'
  | 'compliance-labour-laws'
  | 'compliance-minimum-wage'
  | 'compliance-working-hours'
  | 'compliance-overtime'
  | 'compliance-leave'
  | 'compliance-child-labour'
  | 'compliance-contracts'
  | 'compliance-statutory-registers'
  | 'compliance-notices'
  | 'compliance-inspections'
  | 'compliance-legal-cases'
  | 'compliance-calendar'
  | 'compliance-reports'
  | 'compliance-settings'
  | 'safety'
  | 'safety-dashboard'
  | 'safety-medical-records'
  | 'safety-medical-fitness'
  | 'safety-incidents'
  | 'safety-investigations'
  | 'safety-capa'
  | 'safety-first-aid'
  | 'safety-claims'
  | 'safety-providers'
  | 'safety-training'
  | 'safety-ppe'
  | 'safety-welfare-facilities'
  | 'safety-welfare-requests'
  | 'safety-inspections'
  | 'safety-hazards'
  | 'safety-reports'
  | 'safety-settings'
  | 'performance'
  | 'performance-dashboard'
  | 'performance-cycles'
  | 'performance-kpi-library'
  | 'performance-employee-kras'
  | 'performance-goals'
  | 'performance-competencies'
  | 'performance-templates'
  | 'performance-reviews'
  | 'performance-matrix'
  | 'performance-pip'
  | 'performance-increments'
  | 'performance-reports'
  | 'performance-settings'
  | 'movement'
  | 'movement-dashboard'
  | 'movement-requests'
  | 'movement-transfers'
  | 'movement-promotions'
  | 'movement-demotions'
  | 'movement-position-changes'
  | 'movement-designation-changes'
  | 'movement-grade-changes'
  | 'movement-reporting-manager-changes'
  | 'movement-temporary-assignments'
  | 'movement-salary-revisions'
  | 'movement-career-history'
  | 'movement-succession-planning'
  | 'movement-approvals'
  | 'movement-reports'
  | 'movement-settings'
  | 'assets'
  | 'assets-dashboard'
  | 'assets-register'
  | 'assets-categories'
  | 'assets-assignments'
  | 'assets-transfers'
  | 'assets-returns'
  | 'assets-damage-loss'
  | 'assets-repairs'
  | 'assets-clearance'
  | 'assets-history'
  | 'assets-reports'
  | 'assets-settings'
  | 'loans'
  | 'loans-dashboard'
  | 'loans-types'
  | 'loans-policies'
  | 'loans-applications'
  | 'loans-approvals'
  | 'loans-approved'
  | 'loans-disbursement'
  | 'loans-schedules'
  | 'loans-deductions'
  | 'loans-advances'
  | 'loans-recoveries'
  | 'loans-adjustments'
  | 'loans-balances'
  | 'loans-opening-balances'
  | 'loans-settlement'
  | 'loans-history'
  | 'loans-reports'
  | 'loans-settings'
  | 'training'
  | 'training-dashboard'
  | 'training-programs'
  | 'training-quizzes'
  | 'training-providers'
  | 'training-trainers'
  | 'training-sessions'
  | 'training-calendar'
  | 'training-enrollment'
  | 'training-attendance'
  | 'training-costs'
  | 'training-evaluations'
  | 'training-certifications'
  | 'training-needs'
  | 'training-requests'
  | 'training-skills'
  | 'training-idp'
  | 'training-reports'
  | 'training-settings'
  | 'payroll'
  | 'payroll-dashboard'
  | 'payroll-structures'
  | 'payroll-components'
  | 'payroll-salaries'
  | 'payroll-fuel-allowance'
  | 'payroll-revisions'
  | 'payroll-increments'
  | 'payroll-arrears'
  | 'payroll-overtime'
  | 'payroll-attendance-deductions'
  | 'payroll-lwp'
  | 'payroll-loans'
  | 'payroll-bonuses'
  | 'payroll-incentives'
  | 'payroll-commissions'
  | 'payroll-tax'
  | 'payroll-eobi'
  | 'payroll-pessi'
  | 'payroll-periods'
  | 'payroll-processing'
  | 'payroll-review'
  | 'payroll-approval'
  | 'payroll-final'
  | 'payroll-slips'
  | 'payroll-bank'
  | 'payroll-adjustments'
  | 'payroll-reports'
  | 'payroll-settings'
  | 'payroll-accounting'
  | 'attendance'
  | 'attendance-dashboard'
  | 'attendance-daily'
  | 'attendance-calendar'
  | 'attendance-transactions'
  | 'attendance-punches'
  | 'attendance-devices'
  | 'attendance-shifts'
  | 'attendance-roster'
  | 'attendance-off-swaps'
  | 'attendance-late-early'
  | 'attendance-missing'
  | 'attendance-overtime'
  | 'attendance-regularization'
  | 'attendance-approvals'
  | 'attendance-processing'
  | 'attendance-closing'
  | 'attendance-reports'
  | 'leave'
  | 'leave-dashboard'
  | 'leave-types'
  | 'leave-policies'
  | 'leave-entitlements'
  | 'leave-accrual'
  | 'leave-balances'
  | 'leave-applications'
  | 'leave-approvals'
  | 'leave-calendar'
  | 'leave-adjustments'
  | 'leave-encashment'
  | 'leave-lwp'
  | 'leave-reports'
  | 'leave-settings'
  | 'onboarding'
  | 'onboarding-dashboard'
  | 'onboarding-checklist'
  | 'onboarding-pending'
  | 'onboarding-registration'
  | 'onboarding-verification'
  | 'onboarding-allocation'
  | 'onboarding-shift'
  | 'onboarding-assets'
  | 'onboarding-uniform-ppe'
  | 'onboarding-access'
  | 'onboarding-orientation'
  | 'onboarding-policies'
  | 'onboarding-probation'
  | 'onboarding-completed'
  | 'onboarding-reports'
  | 'recruitment'
  | 'recruitment-dashboard'
  | 'recruitment-requisitions'
  | 'recruitment-vacancies'
  | 'recruitment-job-descriptions'
  | 'recruitment-advertisements'
  | 'recruitment-candidates'
  | 'recruitment-applications'
  | 'recruitment-screening'
  | 'recruitment-interviews'
  | 'recruitment-tests'
  | 'recruitment-shortlisting'
  | 'recruitment-selection'
  | 'recruitment-offers'
  | 'recruitment-pre-employment'
  | 'recruitment-verification'
  | 'recruitment-medical'
  | 'recruitment-reports'
  | 'employees'
  | 'employmentTypes'
  | 'orgChart'
  | 'companies'
  | 'locations'
  | 'departments'
  | 'sections'
  | 'designations'
  | 'positions'
  | 'grades'
  | 'reporting'
  | 'costCentres'
  | 'categories'
  | 'banks'
  | 'demographics'
  | 'shifts'
  | 'policies'
  | 'templates'
  | 'calendar'
  | 'approvals'
  | 'admin-security'
  | 'user-accounts'
  | 'rolesPermissions'
  | 'auditLogs'
  | 'bulk-import'
  | 'fiscal-years'
  | 'ess'
  | 'ess-dashboard'
  | 'ess-profile'
  | 'ess-attendance'
  | 'ess-leave'
  | 'ess-regularization'
  | 'ess-overtime'
  | 'ess-salary-slips'
  | 'ess-documents'
  | 'ess-profile-change'
  | 'ess-loans'
  | 'ess-claims'
  | 'ess-grievances'
  | 'ess-training'
  | 'ess-hr-requests'
  | 'ess-all-requests'
  | 'ess-manager'
  | 'ess-admin-dashboard'
  | 'mss'
  | 'mss-dashboard'
  | 'mss-availability-calendar'
  | 'mss-team'
  | 'mss-attendance'
  | 'mss-leaves'
  | 'mss-regularizations'
  | 'mss-overtimes'
  | 'mss-requests'
  | 'mss-performance'
  | 'mss-requisitions'
  | 'mss-training'
  | 'mss-discipline'
  | 'mss-reports'
  | 'mss-history'
  | 'mss-delegations'
  | 'notifications-dashboard'
  | 'notifications-inbox'
  | 'notifications-announcements'
  | 'notifications-polls'
  | 'notifications-surveys'
  | 'notifications-suggestions'
  | 'notifications-events'
  | 'reports'
  | 'reports-center'
  | 'reports-custom'
  | 'reports-crystal-daily'
  | 'reports-crystal-monthly'
  | 'reports-crystal-dossier'
  | 'reports-crystal-roles'
  | 'reports-crystal-loans'
  | 'reports-crystal-employee-loan-ledger'
  | 'reports-crystal-salary-advance-register'
  | 'reports-crystal-salary-advance-recovery'
  | 'reports-crystal-loan-settlement'
  | 'reports-crystal-loan-adjustment'
  | 'reports-crystal-skipped-instalment'
  | 'reports-crystal-loan-closure-register'
  | 'reports-crystal-salary-slips'
  | 'reports-crystal-yearly-tax'
  | 'reports-crystal-monthly-eobi'
  | 'reports-crystal-monthly-pessi'
  | 'reports-crystal-eobi-pessi-history'
  | 'reports-crystal-monthly-salary-summary'
  | 'reports-crystal-monthly-salary-report'
  | 'reports-crystal-salary-structure'
  | 'reports-crystal-monthly-fuel-allowance'
  | 'reports-crystal-fuel-allocation'
  | 'reports-crystal-annual-salary-certificate'
  | 'reports-crystal-employee-annual-salary'
  | 'reports-crystal-salary-certificate'
  | 'reports-crystal-salary-verification-letter'
  | 'reports-crystal-experience-certificate'
  | 'reports-crystal-service-certificate'
  | 'reports-crystal-employment-certificate'
  | 'reports-crystal-appointment-letter'
  | 'reports-crystal-confirmation-letter'
  | 'reports-crystal-promotion-letter'
  | 'reports-crystal-increment-letter'
  | 'reports-crystal-transfer-letter'
  | 'reports-crystal-new-joiners'
  | 'reports-crystal-cnic-expiry'
  | 'reports-crystal-blood-group'
  | 'reports-crystal-department-employee-list'
  | 'reports-crystal-designation-employee-list'
  | 'reports-crystal-location-employee-list'
  | 'reports-crystal-company-employee-list'
  | 'reports-crystal-employee-attendance-statement'
  | 'reports-crystal-late-coming'
  | 'reports-crystal-early-leaving'
  | 'reports-crystal-missing-punch'
  | 'reports-crystal-employee-leave-history'
  | 'reports-crystal-monthly-leave-summary'
  | 'reports-crystal-department-leave-summary'
  | 'reports-crystal-leave-type-summary'
  | 'reports-crystal-leave-balance'
  | 'reports-crystal-attendance-machine-sync'
  | 'reports-crystal-shift-change-history'
  | 'reports-crystal-shift-assignment-register'
  | 'reports-crystal-half-day-leave'
  | 'reports-crystal-consecutive-leave'
  | 'reports-crystal-leave-calendar'
  | 'reports-crystal-allowances-register'
  | 'reports-crystal-deduction-register'
  | 'reports-crystal-logins'
  | 'reports-workforce'
  | 'reports-attendance'
  | 'reports-payroll'
  | 'reports-leaves'
  | 'reports-loans'
  | 'reports-training';


interface SidebarProps {
  activeView: ActiveNavView;
  onSelectView: (view: ActiveNavView, reportId?: string) => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  onSelectView,
  isMobileOpen,
  onCloseMobile,
}) => {
  const [analyticsOpen, setAnalyticsOpen] = useState(activeView.startsWith('analytics'));
  const [benefitsOpen, setBenefitsOpen] = useState(activeView.startsWith('benefits'));
  const [documentsOpen, setDocumentsOpen] = useState(activeView.startsWith('documents'));
  const [movementOpen, setMovementOpen] = useState(activeView.startsWith('movement'));
  const [erOpen, setErOpen] = useState(activeView.startsWith('er'));
  const [disciplineOpen, setDisciplineOpen] = useState(activeView.startsWith('discipline'));
  const [separationOpen, setSeparationOpen] = useState(activeView.startsWith('separation'));
  const [complianceOpen, setComplianceOpen] = useState(activeView.startsWith('compliance'));
  const [safetyOpen, setSafetyOpen] = useState(activeView.startsWith('safety'));
  const [loansOpen, setLoansOpen] = useState(activeView.startsWith('loans'));
  const [assetsOpen, setAssetsOpen] = useState(activeView.startsWith('assets'));
  const [performanceOpen, setPerformanceOpen] = useState(activeView.startsWith('performance'));
  const [trainingOpen, setTrainingOpen] = useState(activeView.startsWith('training'));
  const [payrollOpen, setPayrollOpen] = useState(activeView.startsWith('payroll'));
  const [leaveOpen, setLeaveOpen] = useState(activeView.startsWith('leave'));
  const [attendanceOpen, setAttendanceOpen] = useState(activeView.startsWith('attendance'));
  const [onboardingOpen, setOnboardingOpen] = useState(activeView.startsWith('onboarding'));
  const [recruitmentOpen, setRecruitmentOpen] = useState(activeView.startsWith('recruitment'));
  const [personnelOpen, setPersonnelOpen] = useState(
    ['employees', 'employmentTypes', 'orgChart', 'employeeProfile', 'employee-bulk-upload'].includes(activeView)
  );
  const [orgOpen, setOrgOpen] = useState(false);
  const [reportsOpen, setReportsOpen] = useState(activeView.startsWith('reports'));
  const [essOpen, setEssOpen] = useState(activeView.startsWith('ess'));
  const [mssOpen, setMssOpen] = useState(activeView.startsWith('mss'));
  const [savedReportsList, setSavedReportsList] = useState<{ id: string; reportName: string; dataset: string }[]>([]);
  const sidebarScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (activeView.startsWith('reports')) setReportsOpen(true);
    else if (activeView.startsWith('documents')) setDocumentsOpen(true);
    else if (activeView.startsWith('payroll')) setPayrollOpen(true);
    else if (activeView.startsWith('attendance')) setAttendanceOpen(true);
    else if (activeView.startsWith('leave')) setLeaveOpen(true);
    else if (activeView.startsWith('onboarding')) setOnboardingOpen(true);
    else if (activeView.startsWith('recruitment')) setRecruitmentOpen(true);
    else if (activeView.startsWith('performance')) setPerformanceOpen(true);
    else if (activeView.startsWith('training')) setTrainingOpen(true);
    else if (activeView.startsWith('movement')) setMovementOpen(true);
    else if (activeView.startsWith('benefits')) setBenefitsOpen(true);
    else if (activeView.startsWith('analytics')) setAnalyticsOpen(true);
    else if (activeView.startsWith('compliance')) setComplianceOpen(true);
    else if (activeView.startsWith('safety')) setSafetyOpen(true);
    else if (activeView.startsWith('separation')) setSeparationOpen(true);
    else if (activeView.startsWith('er')) setErOpen(true);
    else if (activeView.startsWith('discipline')) setDisciplineOpen(true);
    else if (activeView.startsWith('loans')) setLoansOpen(true);
    else if (activeView.startsWith('assets')) setAssetsOpen(true);
    else if (activeView.startsWith('ess')) setEssOpen(true);
    else if (activeView.startsWith('mss')) setMssOpen(true);
    else if (['employees', 'employmentTypes', 'orgChart', 'employeeProfile', 'employee-bulk-upload'].includes(activeView)) {
      setPersonnelOpen(true);
    } else if (['companies', 'locations', 'departments', 'sections', 'designations', 'positions', 'grades', 'reporting', 'costCentres', 'categories', 'banks', 'demographics', 'shifts', 'policies', 'templates', 'calendar', 'approvals', 'fiscal-years', 'bulk-import'].includes(activeView)) {
      setOrgOpen(true);
    }

    const timerId = window.setTimeout(() => {
      const container = sidebarScrollRef.current;
      if (!container) return;
      const activeEl = container.querySelector<HTMLElement>('[data-nav-active="true"]');
      if (!activeEl) return;

      // Scroll nested module sub-list first if the active item lives inside one
      let parent = activeEl.parentElement;
      while (parent && parent !== container) {
        const style = window.getComputedStyle(parent);
        if (
          (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
          parent.scrollHeight > parent.clientHeight
        ) {
          const elRect = activeEl.getBoundingClientRect();
          const parentRect = parent.getBoundingClientRect();
          if (elRect.top < parentRect.top + 8 || elRect.bottom > parentRect.bottom - 8) {
            const desiredInnerTop = Math.max(
              0,
              Math.min(
                parent.scrollHeight - parent.clientHeight,
                parent.scrollTop + (elRect.top - parentRect.top) - parent.clientHeight / 2 + elRect.height / 2
              )
            );
            parent.scrollTo({ top: desiredInnerTop, behavior: 'smooth' });
          }

          // Ensure the sub-list itself is visible within the outer sidebar scroll area
          const outerRect = container.getBoundingClientRect();
          if (parentRect.top < outerRect.top + 48 || parentRect.bottom > outerRect.bottom - 16) {
            const desiredOuterTop = Math.max(
              0,
              Math.min(
                container.scrollHeight - container.clientHeight,
                container.scrollTop + (parentRect.top - outerRect.top) - 56
              )
            );
            container.scrollTo({ top: desiredOuterTop, behavior: 'smooth' });
          }
          return;
        }
        parent = parent.parentElement;
      }

      const elRect = activeEl.getBoundingClientRect();
      const outerRect = container.getBoundingClientRect();
      if (elRect.top < outerRect.top + 16 || elRect.bottom > outerRect.bottom - 16) {
        const desiredOuterTop = Math.max(
          0,
          Math.min(
            container.scrollHeight - container.clientHeight,
            container.scrollTop + (elRect.top - outerRect.top) - outerRect.height / 2 + elRect.height / 2
          )
        );
        container.scrollTo({ top: desiredOuterTop, behavior: 'smooth' });
      }
    }, 60);

    return () => window.clearTimeout(timerId);
  }, [activeView]);

  const mssSubItems = [
    { key: 'mss-dashboard' as ActiveNavView, label: '1. My Team Dashboard', icon: LayoutDashboard },
    { key: 'mss-availability-calendar' as ActiveNavView, label: '2. Team Availability Calendar', icon: CalendarDays },
    { key: 'mss-team' as ActiveNavView, label: '3. Team Directory', icon: Users },
    { key: 'mss-attendance' as ActiveNavView, label: '4. Team Attendance', icon: CalendarCheck },
    { key: 'mss-leaves' as ActiveNavView, label: '5. Leave Approvals', icon: CalendarDays },
    { key: 'mss-regularizations' as ActiveNavView, label: '6. Regularizations', icon: Clock },
    { key: 'mss-overtimes' as ActiveNavView, label: '7. Overtime Approvals', icon: Clock },
    { key: 'mss-requests' as ActiveNavView, label: '8. All Team Requests', icon: Layers },
    { key: 'mss-performance' as ActiveNavView, label: '9. Performance Reviews', icon: Award },
    { key: 'mss-requisitions' as ActiveNavView, label: '10. Manpower Requisitions', icon: Users },
    { key: 'mss-training' as ActiveNavView, label: '11. Training Requests', icon: GraduationCap },
    { key: 'mss-discipline' as ActiveNavView, label: '12. Disciplinary Reports', icon: AlertTriangle },
    { key: 'mss-reports' as ActiveNavView, label: '13. Team Reports & CSV', icon: FileText },
    { key: 'mss-history' as ActiveNavView, label: '14. Decision History', icon: History },
    { key: 'mss-delegations' as ActiveNavView, label: '15. Delegated Approvals', icon: UserCheck },
  ];

  const essSubItems = [
    { key: 'ess-dashboard' as ActiveNavView, label: '1. My Dashboard', icon: LayoutDashboard },
    { key: 'ess-profile' as ActiveNavView, label: '2. My Profile', icon: User },
    { key: 'ess-attendance' as ActiveNavView, label: '3. Attendance & GPS Punch', icon: Clock },
    { key: 'ess-leave' as ActiveNavView, label: '4. Leave & Balances', icon: Calendar },
    { key: 'ess-regularization' as ActiveNavView, label: '5. Attendance Regularization', icon: FileCheck },
    { key: 'ess-overtime' as ActiveNavView, label: '6. Overtime & Prior Approval', icon: TrendingUp },
    { key: 'ess-salary-slips' as ActiveNavView, label: '7. My Salary Slips', icon: DollarSign },
    { key: 'ess-documents' as ActiveNavView, label: '8. My Documents & Records', icon: FileText },
    { key: 'ess-profile-change' as ActiveNavView, label: '9. Profile Update Requests', icon: Edit3 },
    { key: 'ess-loans' as ActiveNavView, label: '10. Loans & Salary Advances', icon: CreditCard },
    { key: 'ess-claims' as ActiveNavView, label: '11. Expenses & Claims', icon: Receipt },
    { key: 'ess-grievances' as ActiveNavView, label: '12. Grievances / Complaints', icon: ShieldAlert },
    { key: 'ess-training' as ActiveNavView, label: '13. Training & Certifications', icon: GraduationCap },
    { key: 'ess-hr-requests' as ActiveNavView, label: '14. HR Letters & Certificates', icon: FileText },
    { key: 'ess-all-requests' as ActiveNavView, label: '15. My Requests Tracker', icon: Layers },
    { key: 'ess-manager' as ActiveNavView, label: '16. Manager Portal (Team Approvals)', icon: Users },
    { key: 'ess-admin-dashboard' as ActiveNavView, label: '17. ESS Operations & HR Queue', icon: ShieldCheck },
  ];

  const analyticsSubItems = [
    { key: 'analytics-management' as ActiveNavView, label: '1. Management Dashboard', icon: LayoutDashboard },
    { key: 'analytics-kpi' as ActiveNavView, label: '2. HR KPI Dashboard', icon: TrendingUp },
    { key: 'analytics-headcount' as ActiveNavView, label: '3. Employee Headcount', icon: Users },
    { key: 'analytics-dept-headcount' as ActiveNavView, label: '4. Department Headcount', icon: Building2 },
    { key: 'analytics-manpower-cost' as ActiveNavView, label: '5. Manpower Cost', icon: DollarSign },
    { key: 'analytics-attendance' as ActiveNavView, label: '6. Attendance Analytics', icon: Clock },
    { key: 'analytics-absenteeism' as ActiveNavView, label: '7. Absenteeism Reports', icon: AlertTriangle },
    { key: 'analytics-overtime' as ActiveNavView, label: '8. Overtime Analytics', icon: Clock },
    { key: 'analytics-leave' as ActiveNavView, label: '9. Leave Analytics', icon: Calendar },
    { key: 'analytics-payroll' as ActiveNavView, label: '10. Payroll Analytics', icon: DollarSign },
    { key: 'analytics-turnover' as ActiveNavView, label: '11. Employee Turnover', icon: Users },
    { key: 'analytics-recruitment' as ActiveNavView, label: '12. Recruitment Analytics', icon: Briefcase },
    { key: 'analytics-training' as ActiveNavView, label: '13. Training Analytics', icon: GraduationCap },
    { key: 'analytics-performance' as ActiveNavView, label: '14. Performance Analytics', icon: Award },
    { key: 'analytics-disciplinary' as ActiveNavView, label: '15. Disciplinary Analytics', icon: Scale },
    { key: 'analytics-movement' as ActiveNavView, label: '16. Employee Movement', icon: ArrowRightLeft },
    { key: 'analytics-statutory' as ActiveNavView, label: '17. Statutory Compliance', icon: ShieldCheck },
    { key: 'analytics-report-builder' as ActiveNavView, label: '18. Custom Report Builder', icon: SlidersHorizontal },
    { key: 'analytics-scheduled-reports' as ActiveNavView, label: '19. Scheduled Reports', icon: Calendar },
    { key: 'analytics-report-history' as ActiveNavView, label: '20. Report History', icon: History },
    { key: 'analytics-settings' as ActiveNavView, label: '21. Analytics Settings', icon: Settings },
  ];

  const benefitsSubItems = [
    { key: 'benefits-dashboard' as ActiveNavView, label: '1. Executive Benefits Hub', icon: LayoutDashboard },
    { key: 'benefits-policies' as ActiveNavView, label: '2. Policy & Entitlements Catalogue', icon: FileText },
    { key: 'benefits-eligibility' as ActiveNavView, label: '3. Eligibility Matrix & Rules', icon: ShieldCheck },
    { key: 'benefits-enrolments' as ActiveNavView, label: '4. Member Enrolment Contracts', icon: Users },
    { key: 'benefits-medical' as ActiveNavView, label: '5. Medical & Panel Hospitals', icon: HeartPulse },
    { key: 'benefits-insurance' as ActiveNavView, label: '6. Group Health Insurance', icon: ShieldCheck },
    { key: 'benefits-life-insurance' as ActiveNavView, label: '7. Group Life & Nominees', icon: Award },
    { key: 'benefits-provident-fund' as ActiveNavView, label: '8. Provident Fund (8.33% Match)', icon: PiggyBank },
    { key: 'benefits-gratuity' as ActiveNavView, label: '9. Gratuity (Standing Orders 1968)', icon: Award },
    { key: 'benefits-bonus' as ActiveNavView, label: '10. Bonus Management (Eid & Annual)', icon: Gift },
    { key: 'benefits-incentives' as ActiveNavView, label: '11. Moulding & Yield Incentives', icon: TrendingUp },
    { key: 'benefits-fuel' as ActiveNavView, label: '12. Fuel Allowance Management', icon: Fuel },
    { key: 'benefits-mobile' as ActiveNavView, label: '13. Mobile & Travel Conveyance', icon: Smartphone },
    { key: 'benefits-welfare-other' as ActiveNavView, label: '14. Worker Welfare Grants & Aid', icon: HeartHandshake },
    { key: 'benefits-claims' as ActiveNavView, label: '15. Universal Claims Processing', icon: Layers },
    { key: 'benefits-approvals' as ActiveNavView, label: '16. Approvals & Triage Queue', icon: AlertCircle },
    { key: 'benefits-payments' as ActiveNavView, label: '17. Payroll Integration & Posting', icon: CreditCard },
    { key: 'benefits-history' as ActiveNavView, label: '18. Employee Career Benefits Log', icon: History },
    { key: 'benefits-reports' as ActiveNavView, label: '19. Cost & Tax Liability Reports', icon: BarChart3 },
    { key: 'benefits-settings' as ActiveNavView, label: '20. Category Taxonomy & Settings', icon: Settings },
  ];

  const documentsSubItems = [
    { key: 'documents-dashboard' as ActiveNavView, label: '1. Records Dashboard', icon: LayoutDashboard },
    { key: 'documents-register' as ActiveNavView, label: '2. Central Document Register', icon: FileText },
    { key: 'documents-cnic' as ActiveNavView, label: '3. CNIC & National Identity', icon: Fingerprint },
    { key: 'documents-contracts' as ActiveNavView, label: '4. Contracts & Agreements', icon: FileCheck },
    { key: 'documents-letters' as ActiveNavView, label: '5. Official Letters Studio', icon: Send },
    { key: 'documents-verification' as ActiveNavView, label: '6. Verification Queue', icon: ShieldCheck },
    { key: 'documents-expiry' as ActiveNavView, label: '7. Expiry & Alert Monitor', icon: Clock },
    { key: 'documents-categories' as ActiveNavView, label: '8. Category Taxonomy Master', icon: Layers },
    { key: 'documents-search' as ActiveNavView, label: '9. Deep Parametric Search', icon: SlidersHorizontal },
    { key: 'documents-reports' as ActiveNavView, label: '10. Completeness Audit', icon: BarChart3 },
    { key: 'documents-settings' as ActiveNavView, label: '11. Retention & Policies', icon: Settings },
  ];

  const erSubItems = [
    { key: 'er-dashboard' as ActiveNavView, label: '1. ER Dashboard', icon: LayoutDashboard },
    { key: 'er-complaints' as ActiveNavView, label: '2. Employee Complaints', icon: AlertCircle },
    { key: 'er-grievances' as ActiveNavView, label: '3. Grievances', icon: FileText },
    { key: 'er-my-cases' as ActiveNavView, label: '4. My Cases (Self-Service)', icon: UserCheck },
    { key: 'er-pending-actions' as ActiveNavView, label: '5. Pending Actions', icon: Clock },
    { key: 'er-investigations' as ActiveNavView, label: '6. Investigations', icon: Shield },
    { key: 'er-counselling' as ActiveNavView, label: '7. Counselling', icon: HeartHandshake },
    { key: 'er-conflicts' as ActiveNavView, label: '8. Conflict Management', icon: Users },
    { key: 'er-meetings' as ActiveNavView, label: '9. Hearings & Meetings', icon: Calendar },
    { key: 'er-feedback' as ActiveNavView, label: '10. Employee Feedback', icon: MessageSquare },
    { key: 'er-resolutions' as ActiveNavView, label: '11. Resolutions', icon: CheckCircle2 },
    { key: 'er-history' as ActiveNavView, label: '12. ER History', icon: History },
    { key: 'er-reports' as ActiveNavView, label: '13. ER Reports', icon: BarChart3 },
    { key: 'er-settings' as ActiveNavView, label: '14. ER Settings', icon: Settings },
  ];

  const disciplineSubItems = [
    { key: 'discipline-dashboard' as ActiveNavView, label: '1. Discipline Dashboard', icon: LayoutDashboard },
    { key: 'discipline-cases' as ActiveNavView, label: '2. Disciplinary Cases', icon: Scale },
    { key: 'discipline-violations' as ActiveNavView, label: '3. Misconduct Standards', icon: Layers },
    { key: 'discipline-notices' as ActiveNavView, label: '4. Show Cause Notices', icon: Send },
    { key: 'discipline-responses' as ActiveNavView, label: '5. Employee Responses', icon: FileText },
    { key: 'discipline-investigations' as ActiveNavView, label: '6. Investigations', icon: Shield },
    { key: 'discipline-hearings' as ActiveNavView, label: '7. Formal Hearings', icon: Calendar },
    { key: 'discipline-decisions' as ActiveNavView, label: '8. Disciplinary Decisions', icon: Scale },
    { key: 'discipline-warnings' as ActiveNavView, label: '9. Warnings Register', icon: AlertTriangle },
    { key: 'discipline-penalties' as ActiveNavView, label: '10. Penalties & Actions', icon: ShieldAlert },
    { key: 'discipline-appeals' as ActiveNavView, label: '11. Disciplinary Appeals', icon: Scale },
    { key: 'discipline-history' as ActiveNavView, label: '12. Disciplinary History', icon: History },
    { key: 'discipline-reports' as ActiveNavView, label: '13. Discipline Reports', icon: BarChart3 },
    { key: 'discipline-settings' as ActiveNavView, label: '14. Discipline Settings', icon: Settings },
  ];

  const separationSubItems = [
    { key: 'separation-dashboard' as ActiveNavView, label: '1. Separation Dashboard', icon: LayoutDashboard },
    { key: 'separation-resignations' as ActiveNavView, label: '2. Resignation Requests', icon: FileText },
    { key: 'separation-cases' as ActiveNavView, label: '3. All Separation Cases', icon: UserMinus },
    { key: 'separation-notice-period' as ActiveNavView, label: '4. Notice Period Tracker', icon: Clock },
    { key: 'separation-early-release' as ActiveNavView, label: '5. Early Release Requests', icon: Send },
    { key: 'separation-in-lieu' as ActiveNavView, label: '6. Salary in Lieu of Notice', icon: DollarSign },
    { key: 'separation-terminations' as ActiveNavView, label: '7. Termination Cases', icon: XCircle },
    { key: 'separation-dismissals' as ActiveNavView, label: '8. Dismissal Cases', icon: AlertTriangle },
    { key: 'separation-retirements' as ActiveNavView, label: '9. Retirement Records', icon: Calendar },
    { key: 'separation-contract-expiry' as ActiveNavView, label: '10. Contract Expiry', icon: FileCheck2 },
    { key: 'separation-position-abolition' as ActiveNavView, label: '11. Position Abolition', icon: Layers },
    { key: 'separation-exit-interviews' as ActiveNavView, label: '12. Exit Interviews', icon: MessageSquare },
    { key: 'separation-clearance' as ActiveNavView, label: '13. Dept Clearance Tasks', icon: ShieldCheck },
    { key: 'separation-asset-recovery' as ActiveNavView, label: '14. Asset Recovery & Return', icon: RotateCcw },
    { key: 'separation-settlements' as ActiveNavView, label: '15. Final Settlements (F&F)', icon: DollarSign },
    { key: 'separation-settlement-payments' as ActiveNavView, label: '16. Settlement Payments', icon: CreditCard },
    { key: 'separation-certificates' as ActiveNavView, label: '17. Experience Certificates', icon: Award },
    { key: 'separation-history' as ActiveNavView, label: '18. Employee Exit History', icon: CheckCircle2 },
    { key: 'separation-reports' as ActiveNavView, label: '19. Separation Reports', icon: BarChart3 },
    { key: 'separation-settings' as ActiveNavView, label: '20. Separation Settings', icon: Settings },
  ];

  const complianceSubItems = [
    { key: 'compliance-dashboard' as ActiveNavView, label: '1. Compliance Dashboard', icon: LayoutDashboard },
    { key: 'compliance-overview' as ActiveNavView, label: '2. Establishments & Plants', icon: Building2 },
    { key: 'compliance-legal-register' as ActiveNavView, label: '3. Legal & Regulatory Register', icon: FileCheck },
    { key: 'compliance-calendar' as ActiveNavView, label: '4. Compliance Calendar', icon: Calendar },
    { key: 'compliance-eobi' as ActiveNavView, label: '5. EOBI Compliance (5%+1%)', icon: ShieldCheck },
    { key: 'compliance-social-security' as ActiveNavView, label: '6. PESSI / Social Security (6%)', icon: HeartPulse },
    { key: 'compliance-income-tax' as ActiveNavView, label: '7. FBR Income Tax (Sec 149)', icon: DollarSign },
    { key: 'compliance-professional-tax' as ActiveNavView, label: '8. Provincial Professional Tax', icon: Layers },
    { key: 'compliance-minimum-wage' as ActiveNavView, label: '9. Minimum Wage Audit (PKR 37k)', icon: Banknote },
    { key: 'compliance-working-hours' as ActiveNavView, label: '10. Working Hours & Form G OT', icon: Clock },
    { key: 'compliance-leave' as ActiveNavView, label: '11. Leave Compliance (Form H)', icon: CalendarDays },
    { key: 'compliance-child-labour' as ActiveNavView, label: '12. Child Labour Zero-Tolerance', icon: ShieldAlert },
    { key: 'compliance-contracts' as ActiveNavView, label: '13. Employment Contracts (SO 2-A)', icon: FileText },
    { key: 'compliance-statutory-registers' as ActiveNavView, label: '14. Statutory Registers (B, G, H)', icon: FileText },
    { key: 'compliance-notices' as ActiveNavView, label: '15. Government Notices', icon: AlertTriangle },
    { key: 'compliance-inspections' as ActiveNavView, label: '16. Labour Inspections & CAPA', icon: ShieldCheck },
    { key: 'compliance-legal-cases' as ActiveNavView, label: '17. Labour Court & Legal Cases', icon: Scale },
    { key: 'compliance-reports' as ActiveNavView, label: '18. Statutory Reports & Returns', icon: BarChart3 },
    { key: 'compliance-settings' as ActiveNavView, label: '19. Compliance Settings', icon: Settings },
  ];

  const safetySubItems = [
    { key: 'safety-dashboard' as ActiveNavView, label: '1. Safety Dashboard', icon: LayoutDashboard },
    { key: 'safety-medical-records' as ActiveNavView, label: '2. Medical Records', icon: Stethoscope },
    { key: 'safety-medical-fitness' as ActiveNavView, label: '3. Fitness & Restrictions', icon: ShieldCheck },
    { key: 'safety-incidents' as ActiveNavView, label: '4. Workplace Incidents', icon: Flame },
    { key: 'safety-first-aid' as ActiveNavView, label: '5. First Aid & Stations', icon: HeartPulse },
    { key: 'safety-claims' as ActiveNavView, label: '6. Medical Reimbursements', icon: DollarSign },
    { key: 'safety-providers' as ActiveNavView, label: '7. Panel Hospitals', icon: Building2 },
    { key: 'safety-training' as ActiveNavView, label: '8. Safety Training Drills', icon: GraduationCap },
    { key: 'safety-ppe' as ActiveNavView, label: '9. PPE Safety Gear', icon: HardHat },
    { key: 'safety-welfare-facilities' as ActiveNavView, label: '10. Welfare & RO Water', icon: Droplet },
    { key: 'safety-welfare-requests' as ActiveNavView, label: '11. Welfare Requests', icon: Heart },
    { key: 'safety-inspections' as ActiveNavView, label: '12. Safety Walkthroughs', icon: ClipboardCheck },
    { key: 'safety-hazards' as ActiveNavView, label: '13. Hazards & Near-Misses', icon: ShieldAlert },
    { key: 'safety-reports' as ActiveNavView, label: '14. Statutory Reports (Form 24)', icon: BarChart3 },
    { key: 'safety-settings' as ActiveNavView, label: '15. Safety Settings', icon: Settings },
  ];

  const performanceSubItems = [
    { key: 'performance-dashboard' as ActiveNavView, label: '1. Performance Dashboard', icon: LayoutDashboard },
    { key: 'performance-cycles' as ActiveNavView, label: '2. Appraisal Cycles', icon: Calendar },
    { key: 'performance-kpi-library' as ActiveNavView, label: '3. KPI & KRA Library', icon: Target },
    { key: 'performance-employee-kras' as ActiveNavView, label: '4. Employee KRAs', icon: Award },
    { key: 'performance-goals' as ActiveNavView, label: '5. OKRs & Goals', icon: Compass },
    { key: 'performance-competencies' as ActiveNavView, label: '6. Competencies & Scales', icon: Sliders },
    { key: 'performance-templates' as ActiveNavView, label: '7. Appraisal Templates', icon: FileText },
    { key: 'performance-reviews' as ActiveNavView, label: '8. Reviews & Evaluations', icon: Users },
    { key: 'performance-matrix' as ActiveNavView, label: '9. 9-Box Matrix & Calibration', icon: Grid },
    { key: 'performance-increments' as ActiveNavView, label: '10. Merit Increments Pipeline', icon: DollarSign },
    { key: 'performance-pip' as ActiveNavView, label: '11. Improvement Plans (PIP)', icon: AlertTriangle },
    { key: 'performance-reports' as ActiveNavView, label: '12. Reports & Analytics', icon: BarChart3 },
    { key: 'performance-settings' as ActiveNavView, label: '13. Performance Settings', icon: Settings },
  ];

  const movementSubItems = [
    { key: 'movement-dashboard' as ActiveNavView, label: '1. Movement Dashboard', icon: LayoutDashboard },
    { key: 'movement-requests' as ActiveNavView, label: '2. Movement Requests', icon: ArrowRightLeft },
    { key: 'movement-transfers' as ActiveNavView, label: '3. Transfers (Dept & Plant)', icon: MapPin },
    { key: 'movement-promotions' as ActiveNavView, label: '4. Promotions (Appraisal/Merit)', icon: TrendingUp },
    { key: 'movement-demotions' as ActiveNavView, label: '5. Demotions & Reassignments', icon: TrendingDown },
    { key: 'movement-position-changes' as ActiveNavView, label: '6. Position Changes', icon: Briefcase },
    { key: 'movement-designation-changes' as ActiveNavView, label: '7. Designation Changes', icon: Award },
    { key: 'movement-grade-changes' as ActiveNavView, label: '8. Grade & Scale Changes', icon: Layers },
    { key: 'movement-reporting-manager-changes' as ActiveNavView, label: '9. Manager & Hierarchy Changes', icon: Users },
    { key: 'movement-temporary-assignments' as ActiveNavView, label: '10. Temporary & Acting Duty', icon: Clock },
    { key: 'movement-salary-revisions' as ActiveNavView, label: '11. Salary Revision Requests', icon: DollarSign },
    { key: 'movement-career-history' as ActiveNavView, label: '12. Employee Career History', icon: History },
    { key: 'movement-succession-planning' as ActiveNavView, label: '13. Succession Planning', icon: Shield },
    { key: 'movement-approvals' as ActiveNavView, label: '14. Movement Approvals Queue', icon: CheckCircle2 },
    { key: 'movement-reports' as ActiveNavView, label: '15. Movement Reports', icon: BarChart3 },
    { key: 'movement-settings' as ActiveNavView, label: '16. Movement Settings', icon: Settings },
  ];

  const loanSubItems = [
    { key: 'loans-dashboard' as ActiveNavView, label: '1. Loans Dashboard', icon: LayoutDashboard },
    { key: 'loans-types' as ActiveNavView, label: '2. Loan Types', icon: Layers },
    { key: 'loans-policies' as ActiveNavView, label: '3. Loan Policies', icon: ShieldCheck },
    { key: 'loans-applications' as ActiveNavView, label: '4. Loan Applications', icon: FileText },
    { key: 'loans-approvals' as ActiveNavView, label: '5. Pending Approvals', icon: Clock },
    { key: 'loans-approved' as ActiveNavView, label: '6. Approved Loans', icon: CheckCircle2 },
    { key: 'loans-disbursement' as ActiveNavView, label: '7. Loan Disbursement', icon: CreditCard },
    { key: 'loans-schedules' as ActiveNavView, label: '8. Installment Schedules', icon: Calendar },
    { key: 'loans-deductions' as ActiveNavView, label: '9. Salary Deductions', icon: DollarSign },
    { key: 'loans-advances' as ActiveNavView, label: '10. Salary Advances', icon: Zap },
    { key: 'loans-recoveries' as ActiveNavView, label: '11. Recoveries', icon: RotateCcw },
    { key: 'loans-adjustments' as ActiveNavView, label: '12. Loan Adjustments', icon: ArrowRightLeft },
    { key: 'loans-balances' as ActiveNavView, label: '13. Outstanding Balances', icon: PieChart },
    { key: 'loans-opening-balances' as ActiveNavView, label: '14. Opening Balances', icon: ArrowRightCircle },
    { key: 'loans-settlement' as ActiveNavView, label: '15. Loan Settlement', icon: FileCheck },
    { key: 'loans-history' as ActiveNavView, label: '16. Loan History', icon: History },
    { key: 'loans-reports' as ActiveNavView, label: '17. Loan Reports', icon: BarChart3 },
    { key: 'loans-settings' as ActiveNavView, label: '18. Loan Settings', icon: Settings },
  ];

  const assetSubItems = [
    { key: 'assets-dashboard' as ActiveNavView, label: '1. Asset Dashboard', icon: LayoutDashboard },
    { key: 'assets-register' as ActiveNavView, label: '2. Asset Register', icon: Package },
    { key: 'assets-categories' as ActiveNavView, label: '3. Categories & Codes', icon: Layers },
    { key: 'assets-assignments' as ActiveNavView, label: '4. Issuance & Custody', icon: Users },
    { key: 'assets-transfers' as ActiveNavView, label: '5. Asset Transfers', icon: ArrowRightLeft },
    { key: 'assets-returns' as ActiveNavView, label: '6. Asset Returns', icon: RotateCcw },
    { key: 'assets-damage-loss' as ActiveNavView, label: '7. Damage & Loss', icon: AlertTriangle },
    { key: 'assets-repairs' as ActiveNavView, label: '8. Repairs & Maintenance', icon: Wrench },
    { key: 'assets-clearance' as ActiveNavView, label: '9. Exit Clearance', icon: ShieldCheck },
    { key: 'assets-history' as ActiveNavView, label: '10. Custody Audit History', icon: History },
    { key: 'assets-reports' as ActiveNavView, label: '11. Asset Reports', icon: FileText },
    { key: 'assets-settings' as ActiveNavView, label: '12. Asset Settings', icon: Settings },
  ];

  const payrollSubItems = [
    { key: 'payroll-dashboard' as ActiveNavView, label: '1. Payroll Dashboard', icon: LayoutDashboard },
    { key: 'payroll-structures' as ActiveNavView, label: '2. Salary Structures', icon: Layers },
    { key: 'payroll-components' as ActiveNavView, label: '3. Salary Components', icon: Sliders },
    { key: 'payroll-salaries' as ActiveNavView, label: '4. Employee Salaries', icon: Users },
    { key: 'payroll-revisions' as ActiveNavView, label: '5. Salary Revisions', icon: TrendingUp },
    { key: 'payroll-increments' as ActiveNavView, label: '6. Increments', icon: TrendingUp },
    { key: 'payroll-arrears' as ActiveNavView, label: '7. Arrears', icon: Clock },
    { key: 'payroll-overtime' as ActiveNavView, label: '8. Overtime Payment', icon: Clock },
    { key: 'payroll-attendance-deductions' as ActiveNavView, label: '9. Attendance Deductions', icon: AlertTriangle },
    { key: 'payroll-lwp' as ActiveNavView, label: '10. Leave Without Pay', icon: CalendarDays },
    { key: 'payroll-loans' as ActiveNavView, label: '11. Loans / Advances', icon: DollarSign },
    { key: 'payroll-bonuses' as ActiveNavView, label: '12. Bonuses', icon: Award },
    { key: 'payroll-incentives' as ActiveNavView, label: '13. Incentives', icon: Sparkles },
    { key: 'payroll-commissions' as ActiveNavView, label: '14. Commissions', icon: Percent },
    { key: 'payroll-tax' as ActiveNavView, label: '15. Tax Calculation', icon: Scale },
    { key: 'payroll-eobi' as ActiveNavView, label: '16. EOBI', icon: ShieldCheck },
    { key: 'payroll-pessi' as ActiveNavView, label: '17. Social Security / PESSI', icon: HeartPulse },
    { key: 'payroll-periods' as ActiveNavView, label: '18. Payroll Periods', icon: Calendar },
    { key: 'fiscal-years' as ActiveNavView, label: '18B. Fiscal Year & Closing', icon: CalendarDays },
    { key: 'payroll-processing' as ActiveNavView, label: '19. Payroll Processing', icon: Play },
    { key: 'payroll-review' as ActiveNavView, label: '20. Payroll Review', icon: FileText },
    { key: 'payroll-approval' as ActiveNavView, label: '21. Payroll Approval', icon: UserCheck },
    { key: 'payroll-final' as ActiveNavView, label: '22. Final Payroll', icon: Lock },
    { key: 'payroll-slips' as ActiveNavView, label: '23. Salary Slips', icon: FileCheck2 },
    { key: 'payroll-bank' as ActiveNavView, label: '24. Bank Salary Sheet', icon: Building2 },
    { key: 'payroll-adjustments' as ActiveNavView, label: '25. Payroll Adjustments', icon: SlidersHorizontal },
    { key: 'payroll-reports' as ActiveNavView, label: '26. Payroll Reports', icon: BarChart3 },
    { key: 'payroll-settings' as ActiveNavView, label: '27. Payroll Settings', icon: Settings },
    { key: 'payroll-accounting' as ActiveNavView, label: '28. Financial Accounting & ERP', icon: ArrowRightLeft },
  ];

  const trainingSubItems = [
    { key: 'training-dashboard' as ActiveNavView, label: '1. Training Dashboard', icon: LayoutDashboard },
    { key: 'training-programs' as ActiveNavView, label: '2. Training Programs', icon: GraduationCap },
    { key: 'training-quizzes' as ActiveNavView, label: '3. Training Quizzes', icon: HelpCircle },
    { key: 'training-providers' as ActiveNavView, label: '4. Training Providers', icon: Building2 },
    { key: 'training-trainers' as ActiveNavView, label: '5. Trainers Master', icon: Users },
    { key: 'training-sessions' as ActiveNavView, label: '6. Sessions & Batches', icon: Calendar },
    { key: 'training-calendar' as ActiveNavView, label: '7. Training Calendar', icon: CalendarDays },
    { key: 'training-enrollment' as ActiveNavView, label: '8. Participant Enrollment', icon: UserCheck },
    { key: 'training-attendance' as ActiveNavView, label: '9. Attendance & Log', icon: Clock },
    { key: 'training-costs' as ActiveNavView, label: '10. Costs & Budget', icon: DollarSign },
    { key: 'training-evaluations' as ActiveNavView, label: '11. Evaluations & Feedback', icon: Award },
    { key: 'training-certifications' as ActiveNavView, label: '12. Certifications & Expiry', icon: Award },
    { key: 'training-needs' as ActiveNavView, label: '13. Training Needs (TNA)', icon: Target },
    { key: 'training-requests' as ActiveNavView, label: '14. Training Requests', icon: FileText },
    { key: 'training-skills' as ActiveNavView, label: '15. Skills Matrix & Gaps', icon: Layers },
    { key: 'training-idp' as ActiveNavView, label: '16. Development Plans (IDP)', icon: Compass },
    { key: 'training-reports' as ActiveNavView, label: '17. Reports & Analytics', icon: BarChart3 },
    { key: 'training-settings' as ActiveNavView, label: '18. Training Settings', icon: Settings },
  ];

  const attendanceSubItems = [
    { key: 'attendance-dashboard' as ActiveNavView, label: 'Attendance Dashboard', icon: LayoutDashboard },
    { key: 'attendance-daily' as ActiveNavView, label: 'Daily Attendance', icon: Calendar },
    { key: 'attendance-calendar' as ActiveNavView, label: 'Attendance Calendar', icon: CalendarDays },
    { key: 'attendance-transactions' as ActiveNavView, label: 'Transactions & Pairing', icon: Layers },
    { key: 'attendance-punches' as ActiveNavView, label: 'Raw Punches (Layer 1)', icon: Fingerprint },
    { key: 'attendance-devices' as ActiveNavView, label: 'Device Integration (ZKTeco)', icon: Cpu },
    { key: 'attendance-shifts' as ActiveNavView, label: 'Shift Rules & Config', icon: Sliders },
    { key: 'attendance-roster' as ActiveNavView, label: 'Shift Roster & Scheduling', icon: CalendarDays },
    { key: 'attendance-off-swaps' as ActiveNavView, label: 'Weekly Off Swap', icon: ArrowRightLeft },
    { key: 'attendance-late-early' as ActiveNavView, label: 'Late / Early Departures', icon: AlertTriangle },
    { key: 'attendance-missing' as ActiveNavView, label: 'Missing Attendance & Punches', icon: AlertCircle },
    { key: 'attendance-overtime' as ActiveNavView, label: 'Overtime Ledger & Claims', icon: TrendingUp },
    { key: 'attendance-regularization' as ActiveNavView, label: 'Attendance Regularization', icon: SlidersHorizontal },
    { key: 'attendance-approvals' as ActiveNavView, label: 'Approval Queue', icon: CheckCircle2 },
    { key: 'attendance-processing' as ActiveNavView, label: 'Batch Attendance Engine', icon: Play },
    { key: 'attendance-closing' as ActiveNavView, label: 'Period Attendance Closing', icon: Lock },
    { key: 'attendance-reports' as ActiveNavView, label: 'Attendance Reports & Analytics', icon: BarChart3 },
  ];

  const leaveSubItems = [
    { key: 'leave-dashboard' as ActiveNavView, label: 'Leave Dashboard', icon: LayoutDashboard },
    { key: 'leave-applications' as ActiveNavView, label: 'Leave Applications', icon: FileText },
    { key: 'leave-approvals' as ActiveNavView, label: 'Pending Approvals', icon: Clock },
    { key: 'leave-calendar' as ActiveNavView, label: 'Leave Calendar', icon: Calendar },
    { key: 'leave-balances' as ActiveNavView, label: 'Leave Balances Matrix', icon: CreditCard },
    { key: 'leave-entitlements' as ActiveNavView, label: 'Leave Entitlements', icon: Layers },
    { key: 'leave-types' as ActiveNavView, label: 'Leave Types', icon: Settings },
    { key: 'leave-policies' as ActiveNavView, label: 'Leave Policies', icon: FileCheck2 },
    { key: 'leave-accrual' as ActiveNavView, label: 'Leave Accrual', icon: RefreshCw },
    { key: 'leave-adjustments' as ActiveNavView, label: 'Leave Adjustments', icon: Sliders },
    { key: 'leave-encashment' as ActiveNavView, label: 'Leave Encashment', icon: DollarSign },
    { key: 'leave-lwp' as ActiveNavView, label: 'Leave Without Pay', icon: AlertCircle },
    { key: 'leave-reports' as ActiveNavView, label: 'Leave Reports', icon: BarChart3 },
    { key: 'leave-settings' as ActiveNavView, label: 'Leave Settings & Closing', icon: CalendarCheck },
  ];

  const onboardingSubItems = [
    { key: 'onboarding-dashboard' as ActiveNavView, label: 'Onboarding Dashboard', icon: LayoutDashboard },
    { key: 'onboarding-checklist' as ActiveNavView, label: 'Joining Checklist', icon: FileCheck2 },
    { key: 'onboarding-pending' as ActiveNavView, label: 'Pending Joinings', icon: Clock },
    { key: 'onboarding-registration' as ActiveNavView, label: 'Employee Registration', icon: UserCheck },
    { key: 'onboarding-verification' as ActiveNavView, label: 'Document Verification', icon: ShieldCheck },
    { key: 'onboarding-allocation' as ActiveNavView, label: 'Department & Position Allocation', icon: Building2 },
    { key: 'onboarding-shift' as ActiveNavView, label: 'Shift Allocation', icon: Calendar },
    { key: 'onboarding-assets' as ActiveNavView, label: 'Assets Issuance', icon: Package },
    { key: 'onboarding-uniform-ppe' as ActiveNavView, label: 'Uniform / PPE Issuance', icon: ShieldCheck },
    { key: 'onboarding-access' as ActiveNavView, label: 'System / Email Access', icon: Lock },
    { key: 'onboarding-orientation' as ActiveNavView, label: 'Orientation', icon: GraduationCap },
    { key: 'onboarding-policies' as ActiveNavView, label: 'Policy Acknowledgement', icon: Scale },
    { key: 'onboarding-probation' as ActiveNavView, label: 'Probation', icon: CalendarCheck },
    { key: 'onboarding-completed' as ActiveNavView, label: 'Completed Onboarding', icon: CheckCircle2 },
    { key: 'onboarding-reports' as ActiveNavView, label: 'Onboarding Reports', icon: BarChart3 },
  ];

  const recruitmentSubItems = [
    { key: 'recruitment-dashboard' as ActiveNavView, label: 'Recruitment Dashboard', icon: LayoutDashboard },
    { key: 'recruitment-requisitions' as ActiveNavView, label: 'Manpower Requisitions', icon: FileText },
    { key: 'recruitment-vacancies' as ActiveNavView, label: 'Vacancies', icon: Briefcase },
    { key: 'recruitment-job-descriptions' as ActiveNavView, label: 'Job Descriptions', icon: FileCheck2 },
    { key: 'recruitment-advertisements' as ActiveNavView, label: 'Job Advertisements', icon: Globe },
    { key: 'recruitment-candidates' as ActiveNavView, label: 'Candidates', icon: Users },
    { key: 'recruitment-applications' as ActiveNavView, label: 'Applications', icon: TrendingUp },
    { key: 'recruitment-screening' as ActiveNavView, label: 'Screening', icon: ShieldCheck },
    { key: 'recruitment-interviews' as ActiveNavView, label: 'Interviews', icon: Calendar },
    { key: 'recruitment-tests' as ActiveNavView, label: 'Tests & Assessments', icon: Award },
    { key: 'recruitment-shortlisting' as ActiveNavView, label: 'Shortlisting & Comparison', icon: Layers },
    { key: 'recruitment-selection' as ActiveNavView, label: 'Selection & Approval', icon: UserCheck },
    { key: 'recruitment-offers' as ActiveNavView, label: 'Offer Letters', icon: CheckCircle2 },
    { key: 'recruitment-pre-employment' as ActiveNavView, label: 'Pre-Employment', icon: ShieldCheck },
    { key: 'recruitment-verification' as ActiveNavView, label: 'Verification', icon: FileText },
    { key: 'recruitment-medical' as ActiveNavView, label: 'Medical', icon: HeartPulse },
    { key: 'recruitment-reports' as ActiveNavView, label: 'Recruitment Reports', icon: BarChart3 },
  ];

  const personnelSubItems = [
    { key: 'employees' as ActiveNavView, label: 'Employee Master & Directory', icon: Users },
    { key: 'employmentTypes' as ActiveNavView, label: 'Employment Types', icon: Briefcase },
    { key: 'orgChart' as ActiveNavView, label: 'Organization Chart', icon: Compass },
  ];

  const orgSubItems = [
    { key: 'companies' as ActiveNavView, label: 'Companies', icon: Building2 },
    { key: 'locations' as ActiveNavView, label: 'Locations & Plants', icon: MapPin },
    { key: 'departments' as ActiveNavView, label: 'Departments', icon: GitBranch },
    { key: 'sections' as ActiveNavView, label: 'Sections', icon: Layers },
    { key: 'designations' as ActiveNavView, label: 'Designations', icon: Award },
    { key: 'positions' as ActiveNavView, label: 'Job Positions', icon: Briefcase },
    { key: 'grades' as ActiveNavView, label: 'Grades & Levels', icon: Sliders },
    { key: 'reporting' as ActiveNavView, label: 'Reporting Hierarchy', icon: Compass },
    { key: 'costCentres' as ActiveNavView, label: 'Cost Centres', icon: DollarSign },
    { key: 'categories' as ActiveNavView, label: 'Employee Categories', icon: Users },
    { key: 'employmentTypes' as ActiveNavView, label: 'Employment Types', icon: Briefcase },
    { key: 'banks' as ActiveNavView, label: 'Bank Master', icon: Landmark },
    { key: 'demographics' as ActiveNavView, label: 'Demographics & Geo Master', icon: Globe },
    { key: 'shifts' as ActiveNavView, label: 'Shifts & Rules', icon: Clock },
    { key: 'policies' as ActiveNavView, label: 'HR Policies', icon: FileCheck2 },
    { key: 'templates' as ActiveNavView, label: 'Document Templates', icon: FileText },
    { key: 'calendar' as ActiveNavView, label: 'HR Calendar & Holidays', icon: Calendar },
    { key: 'approvals' as ActiveNavView, label: 'Approval Hierarchy', icon: UserCheck },
    { key: 'notifications-dashboard' as ActiveNavView, label: 'Notifications & Alerts', icon: Bell },
    { key: 'notifications-inbox' as ActiveNavView, label: 'Notification Inbox', icon: MessageSquare },
    { key: 'notifications-announcements' as ActiveNavView, label: 'Announcements & Notices', icon: Megaphone },
    { key: 'notifications-polls' as ActiveNavView, label: 'Polls & Voting', icon: Vote },
    { key: 'notifications-surveys' as ActiveNavView, label: 'Employee Surveys', icon: ClipboardCheck },
    { key: 'notifications-suggestions' as ActiveNavView, label: 'Suggestion Box', icon: Lightbulb },
    { key: 'notifications-events' as ActiveNavView, label: 'Events & Invitations', icon: CalendarCheck },
    { key: 'admin-security' as ActiveNavView, label: 'HRMS Admin & Security Hub', icon: ShieldCheck },
    { key: 'fiscal-years' as ActiveNavView, label: 'Fiscal Year & Periods', icon: CalendarDays },
    { key: 'bulk-import' as ActiveNavView, label: 'Data Import / Bulk Upload', icon: UploadCloud },
  ];

  const reportsSubItems = [
    { key: 'reports-center' as ActiveNavView, label: 'Report Center', icon: BarChart3, dataset: 'center' },
    { key: 'reports-custom' as ActiveNavView, label: 'Custom Reports', icon: FileSpreadsheet, dataset: 'all' },
  ];

  const { currentUser, canAccessModule, canAccessView, hasRole, authFetch } = useAuth();

  useEffect(() => {
    let isMounted = true;
    const fetchReports = async () => {
      try {
        const res = await (authFetch ? authFetch('/api/analytics/custom-reports') : fetch('/api/analytics/custom-reports'));
        if (res.ok && isMounted) {
          const data = await res.json();
          if (Array.isArray(data)) {
            setSavedReportsList(
              data.map((r: any) => ({
                id: r.id,
                reportName: r.reportName || r.name || 'Untitled Report',
                dataset: r.dataset || 'employees',
              }))
            );
          }
        }
      } catch {
        // ignore
      }
    };
    fetchReports();
    return () => {
      isMounted = false;
    };
  }, [authFetch]);

  const visibleReportsItems = reportsSubItems.filter((i) => canAccessView(i.key));
  const visibleMssItems = mssSubItems.filter((i) => canAccessView(i.key));
  const visibleEssItems = essSubItems.filter((i) => canAccessView(i.key));
  const visibleAnalyticsItems = analyticsSubItems.filter((i) => canAccessView(i.key));
  const visibleBenefitsItems = benefitsSubItems.filter((i) => canAccessView(i.key));
  const visibleDocumentsItems = documentsSubItems.filter((i) => canAccessView(i.key));
  const visibleErItems = erSubItems.filter((i) => canAccessView(i.key));
  const visibleDisciplineItems = disciplineSubItems.filter((i) => canAccessView(i.key));
  const visibleSeparationItems = separationSubItems.filter((i) => canAccessView(i.key));
  const visibleComplianceItems = complianceSubItems.filter((i) => canAccessView(i.key));
  const visibleSafetyItems = safetySubItems.filter((i) => canAccessView(i.key));
  const visibleLoansItems = loanSubItems.filter((i) => canAccessView(i.key));
  const visibleAssetsItems = assetSubItems.filter((i) => canAccessView(i.key));
  const visiblePerformanceItems = performanceSubItems.filter((i) => canAccessView(i.key));
  const visibleMovementItems = movementSubItems.filter((i) => canAccessView(i.key));
  const visiblePayrollItems = payrollSubItems.filter((i) => canAccessView(i.key));
  const visibleTrainingItems = trainingSubItems.filter((i) => canAccessView(i.key));
  const visibleAttendanceItems = attendanceSubItems.filter((i) => canAccessView(i.key));
  const visibleLeaveItems = leaveSubItems.filter((i) => canAccessView(i.key));
  const visibleOnboardingItems = onboardingSubItems.filter((i) => canAccessView(i.key));
  const visibleRecruitmentItems = recruitmentSubItems.filter((i) => canAccessView(i.key));
  const visiblePersonnelItems = personnelSubItems.filter((i) => canAccessView(i.key));
  const visibleOrgItems = orgSubItems.filter((i) => canAccessView(i.key));

  const plannedModules: { label: string; icon: any; phase: string }[] = [];

  const handleNavClick = (view: ActiveNavView) => {
    onSelectView(view);
    onCloseMobile();
  };

  return (
    <>
      {/* Mobile overlay */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/60 lg:hidden backdrop-blur-xs"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`fixed top-0 left-0 bottom-0 z-40 w-72 bg-slate-900 text-slate-200 flex flex-col transition-transform duration-200 ease-in-out border-r border-slate-800 ${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand / Logo */}
        <div className="h-16 flex items-center px-6 border-b border-slate-800/80 gap-3">
          <div className="w-9 h-9 rounded-full bg-linear-to-tr from-indigo-600 to-indigo-400 flex items-center justify-center text-white shadow-sm font-bold text-lg ring-2 ring-indigo-500/30">
            HR
          </div>
          <div>
            <h1 className="text-base font-bold text-white tracking-tight leading-none">Enterprise HRMS</h1>
            <span className="text-[10px] uppercase tracking-wider text-indigo-400 font-semibold mt-1 inline-block">
              Core Master Foundation
            </span>
          </div>
        </div>

        {/* Scrollable Navigation List */}
        <div
          ref={sidebarScrollRef}
          className="flex-1 overflow-y-auto px-3 py-4 space-y-1 text-sm custom-scrollbar"
        >
          {/* Dashboard */}
          {canAccessModule('dashboard') && (
            <button
              onClick={() => handleNavClick('dashboard')}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg font-medium transition-colors text-white ${
                activeView === 'dashboard'
                  ? 'bg-indigo-600'
                  : 'hover:bg-slate-800/60'
              }`}
            >
              <LayoutDashboard className="w-4 h-4 text-slate-400" />
              <span>Dashboard</span>
            </button>
          )}

          {/* HRMS Administration, Security & System Management Hub (Direct Top Access) */}
          {canAccessView('admin-security') && (
            <button
              onClick={() => handleNavClick('admin-security')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg font-medium transition-all text-white ${
                activeView === 'admin-security'
                  ? 'bg-linear-to-r from-emerald-600 to-teal-600 shadow-md'
                  : 'bg-emerald-950/40 hover:bg-emerald-900/50 border border-emerald-800/50'
              }`}
            >
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span className="font-semibold text-xs tracking-wide">Admin & Security Hub</span>
            </button>
          )}

          {/* ACTIVE PRIMARY MODULE: Employee Self-Service (ESS) (Phase 18) */}
          {canAccessModule('ess') && visibleEssItems.length > 0 && (
            <div className="pt-2">
              <button
                onClick={() => setEssOpen(!essOpen)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider text-white hover:bg-slate-800/50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-indigo-400" />
                  <span className="text-white">Employee Self-Service (ESS)</span>
                </div>
                {essOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-white" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-white" />
                )}
              </button>

              {essOpen && (
                <div className="mt-1 pl-2 space-y-0.5 border-l border-indigo-800/60 ml-4 max-h-[380px] overflow-y-auto custom-scrollbar">
                  {visibleEssItems.map((item) => {
                    const Icon = item.icon;
                    const isActive =
                      activeView === item.key || (activeView === 'ess' && item.key === 'ess-dashboard');
                    return (
                      <button
                        key={item.key}
                        onClick={() => handleNavClick(item.key)}
                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors text-left text-white ${
                          isActive
                            ? 'bg-indigo-600/30 font-semibold border-l-2 border-indigo-500'
                            : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-indigo-400' : 'text-slate-500'}`} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ACTIVE PRIMARY MODULE: Manager / HOD Self-Service (MSS) */}
          {canAccessModule('mss') && visibleMssItems.length > 0 && (
            <div className="pt-2">
              <button
                onClick={() => setMssOpen(!mssOpen)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider text-white hover:bg-slate-800/50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-teal-400" />
                  <span className="text-white">Manager / HOD Portal (MSS)</span>
                </div>
                {mssOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-white" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-white" />
                )}
              </button>

              {mssOpen && (
                <div className="mt-1 pl-2 space-y-0.5 border-l border-teal-800/60 ml-4 max-h-[380px] overflow-y-auto custom-scrollbar">
                  {visibleMssItems.map((item) => {
                    const Icon = item.icon;
                    const isActive =
                      activeView === item.key || (activeView === 'mss' && item.key === 'mss-dashboard');
                    return (
                      <button
                        key={item.key}
                        onClick={() => handleNavClick(item.key)}
                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors text-left text-white ${
                          isActive
                            ? 'bg-teal-600/30 font-semibold border-l-2 border-teal-500'
                            : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-teal-400' : 'text-slate-500'}`} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ACTIVE PRIMARY MODULE: Employee Documents & Digital Records (Phase 19) */}
          {canAccessModule('documents') && visibleDocumentsItems.length > 0 && (
            <div className="pt-2">
              <button
                onClick={() => setDocumentsOpen(!documentsOpen)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider text-white hover:bg-slate-800/50 transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <FolderGit2 className="w-4 h-4 text-sky-400 shrink-0" />
                  <span className="truncate text-white">Employee Documents & Records</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 text-white">
                  {documentsOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </div>
              </button>

              {documentsOpen && (
                <div className="mt-1 pl-2 space-y-0.5 border-l border-sky-800/60 ml-4 max-h-[380px] overflow-y-auto custom-scrollbar">
                  {visibleDocumentsItems.map((item) => {
                    const Icon = item.icon;
                    const isActive =
                      activeView === item.key || (activeView === 'documents' && item.key === 'documents-dashboard');
                    return (
                      <button
                        key={item.key}
                        onClick={() => handleNavClick(item.key)}
                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors text-left text-white ${
                          isActive
                            ? 'bg-sky-600/30 font-semibold border-l-2 border-sky-500'
                            : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-sky-400' : 'text-slate-500'}`} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ACTIVE PRIMARY MODULE: Performance Management (Phase 8) */}
          {canAccessModule('performance') && visiblePerformanceItems.length > 0 && (
            <div className="pt-2">
              <button
                onClick={() => setPerformanceOpen(!performanceOpen)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider text-white hover:bg-slate-800/50 transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <TrendingUp className="w-4 h-4 text-purple-400 shrink-0" />
                  <span className="truncate text-white">Performance & Appraisals</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 text-white">
                  {performanceOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </div>
              </button>

              {performanceOpen && (
                <div className="mt-1 pl-2 space-y-0.5 border-l border-purple-800/60 ml-4 max-h-[380px] overflow-y-auto custom-scrollbar">
                  {visiblePerformanceItems.map((item) => {
                    const Icon = item.icon;
                    const isActive =
                      activeView === item.key || (activeView === 'performance' && item.key === 'performance-dashboard');
                    return (
                      <button
                        key={item.key}
                        onClick={() => handleNavClick(item.key)}
                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors text-left text-white ${
                          isActive
                            ? 'bg-purple-600/30 font-semibold border-l-2 border-purple-500'
                            : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-purple-400' : 'text-slate-500'}`} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ACTIVE PRIMARY MODULE: Training & Development (Phase 9) */}
          {canAccessModule('training') && visibleTrainingItems.length > 0 && (
            <div className="pt-2">
              <button
                onClick={() => setTrainingOpen(!trainingOpen)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider text-white hover:bg-slate-800/50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 text-indigo-400" />
                  <span className="text-white">Training & Development</span>
                </div>
                <div className="flex items-center gap-1.5 text-white">
                  {trainingOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </div>
              </button>

              {trainingOpen && (
                <div className="mt-1 pl-2 space-y-0.5 border-l border-indigo-800/60 ml-4 max-h-[380px] overflow-y-auto custom-scrollbar">
                  {visibleTrainingItems.map((item) => {
                    const Icon = item.icon;
                    const isActive =
                      activeView === item.key || (activeView === 'training' && item.key === 'training-dashboard');
                    return (
                      <button
                        key={item.key}
                        onClick={() => handleNavClick(item.key)}
                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors text-left text-white ${
                          isActive
                            ? 'bg-indigo-600/30 font-semibold border-l-2 border-indigo-500'
                            : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-indigo-400' : 'text-slate-500'}`} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ACTIVE PRIMARY MODULE: Employee Movement & Career (Phase 10) */}
          {canAccessModule('movement') && visibleMovementItems.length > 0 && (
            <div className="pt-2">
              <button
                onClick={() => setMovementOpen(!movementOpen)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider text-white hover:bg-slate-800/50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <ArrowRightLeft className="w-4 h-4 text-cyan-400" />
                  <span className="text-white">Employee Movement</span>
                </div>
                <div className="flex items-center gap-1.5 text-white">
                  {movementOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </div>
              </button>

              {movementOpen && (
                <div className="mt-1 pl-2 space-y-0.5 border-l border-cyan-800/60 ml-4 max-h-[380px] overflow-y-auto custom-scrollbar">
                  {visibleMovementItems.map((item) => {
                    const Icon = item.icon;
                    const isActive =
                      activeView === item.key || (activeView === 'movement' && item.key === 'movement-dashboard');
                    return (
                      <button
                        key={item.key}
                        onClick={() => handleNavClick(item.key)}
                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors text-left text-white ${
                          isActive
                            ? 'bg-cyan-600/30 font-semibold border-l-2 border-cyan-500'
                            : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-cyan-400' : 'text-slate-500'}`} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ACTIVE PRIMARY MODULE: Employee Assets & Company Property (Phase 11) */}
          {canAccessModule('assets') && visibleAssetsItems.length > 0 && (
            <div className="pt-2">
              <button
                onClick={() => setAssetsOpen(!assetsOpen)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider text-white hover:bg-slate-800/50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <Package className="w-4 h-4 text-blue-400" />
                  <span className="text-white">Employee Assets</span>
                </div>
                <div className="flex items-center gap-1.5 text-white">
                  {assetsOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </div>
              </button>

              {assetsOpen && (
                <div className="mt-1 pl-2 space-y-0.5 border-l border-blue-800/60 ml-4 max-h-[380px] overflow-y-auto custom-scrollbar">
                  {visibleAssetsItems.map((item) => {
                    const Icon = item.icon;
                    const isActive =
                      activeView === item.key || (activeView === 'assets' && item.key === 'assets-dashboard');
                    return (
                      <button
                        key={item.key}
                        onClick={() => handleNavClick(item.key)}
                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors text-left text-white ${
                          isActive
                            ? 'bg-blue-600/30 font-semibold border-l-2 border-blue-500'
                            : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-blue-400' : 'text-slate-500'}`} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ACTIVE PRIMARY MODULE: Loans & Advances (Phase 12) */}
          {canAccessModule('loans') && visibleLoansItems.length > 0 && (
            <div className="pt-2">
              <button
                onClick={() => setLoansOpen(!loansOpen)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider text-white hover:bg-slate-800/50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <Banknote className="w-4 h-4 text-emerald-400" />
                  <span className="text-white">Loans & Advances</span>
                </div>
                <div className="flex items-center gap-1.5 text-white">
                  {loansOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </div>
              </button>

              {loansOpen && (
                <div className="mt-1 pl-2 space-y-0.5 border-l border-emerald-800/60 ml-4 max-h-[380px] overflow-y-auto custom-scrollbar">
                  {visibleLoansItems.map((item) => {
                    const Icon = item.icon;
                    const isActive =
                      activeView === item.key || (activeView === 'loans' && item.key === 'loans-dashboard');
                    return (
                      <button
                        key={item.key}
                        onClick={() => handleNavClick(item.key)}
                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors text-left text-white ${
                          isActive
                            ? 'bg-emerald-600/30 font-semibold border-l-2 border-emerald-500'
                            : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-emerald-400' : 'text-slate-500'}`} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ACTIVE PRIMARY MODULE: Employee Relations & Grievances (Phase 13) */}
          {canAccessModule('er') && visibleErItems.length > 0 && (
            <div className="pt-2">
              <button
                onClick={() => setErOpen(!erOpen)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider text-white hover:bg-slate-800/50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <HeartHandshake className="w-4 h-4 text-rose-400" />
                  <span className="text-white">Employee Relations</span>
                </div>
                <div className="flex items-center gap-1.5 text-white">
                  {erOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </div>
              </button>

              {erOpen && (
                <div className="mt-1 pl-2 space-y-0.5 border-l border-rose-800/60 ml-4 max-h-[380px] overflow-y-auto custom-scrollbar">
                  {visibleErItems.map((item) => {
                    const Icon = item.icon;
                    const isActive =
                      activeView === item.key || (activeView === 'er' && item.key === 'er-dashboard');
                    return (
                      <button
                        key={item.key}
                        onClick={() => handleNavClick(item.key)}
                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors text-left text-white ${
                          isActive
                            ? 'bg-rose-600/30 font-semibold border-l-2 border-rose-500'
                            : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-rose-400' : 'text-slate-500'}`} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ACTIVE PRIMARY MODULE: Discipline & Disciplinary Management (Phase 14) */}
          {canAccessModule('discipline') && visibleDisciplineItems.length > 0 && (
            <div className="pt-2">
              <button
                onClick={() => setDisciplineOpen(!disciplineOpen)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider text-white hover:bg-slate-800/50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <Scale className="w-4 h-4 text-red-400" />
                  <span className="text-white">Discipline Management</span>
                </div>
                <div className="flex items-center gap-1.5 text-white">
                  {disciplineOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </div>
              </button>

              {disciplineOpen && (
                <div className="mt-1 pl-2 space-y-0.5 border-l border-red-800/60 ml-4 max-h-[380px] overflow-y-auto custom-scrollbar">
                  {visibleDisciplineItems.map((item) => {
                    const Icon = item.icon;
                    const isActive =
                      activeView === item.key || (activeView === 'discipline' && item.key === 'discipline-dashboard');
                    return (
                      <button
                        key={item.key}
                        onClick={() => handleNavClick(item.key)}
                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors text-left text-white ${
                          isActive
                            ? 'bg-red-600/30 font-semibold border-l-2 border-red-500'
                            : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-red-400' : 'text-slate-500'}`} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ACTIVE PRIMARY MODULE: Employee Lifecycle & Separation Management (Phase 15) */}
          {canAccessModule('separation') && visibleSeparationItems.length > 0 && (
            <div className="pt-2">
              <button
                onClick={() => setSeparationOpen(!separationOpen)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider text-white hover:bg-slate-800/50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <UserMinus className="w-4 h-4 text-amber-400" />
                  <span className="text-white">Separation Management</span>
                </div>
                <div className="flex items-center gap-1.5 text-white">
                  {separationOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </div>
              </button>

              {separationOpen && (
                <div className="mt-1 pl-2 space-y-0.5 border-l border-amber-800/60 ml-4 max-h-[380px] overflow-y-auto custom-scrollbar">
                  {visibleSeparationItems.map((item) => {
                    const Icon = item.icon;
                    const isActive =
                      activeView === item.key || (activeView === 'separation' && item.key === 'separation-dashboard');
                    return (
                      <button
                        key={item.key}
                        onClick={() => handleNavClick(item.key)}
                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors text-left text-white ${
                          isActive
                            ? 'bg-amber-600/30 font-semibold border-l-2 border-amber-500'
                            : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-amber-400' : 'text-slate-500'}`} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ACTIVE PRIMARY MODULE: Statutory & Legal Compliance (Phase 16) */}
          {canAccessModule('compliance') && visibleComplianceItems.length > 0 && (
            <div className="pt-2">
              <button
                onClick={() => setComplianceOpen(!complianceOpen)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider text-white hover:bg-slate-800/50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <Scale className="w-4 h-4 text-indigo-400" />
                  <span className="text-white">Statutory Compliance</span>
                </div>
                <div className="flex items-center gap-1.5 text-white">
                  {complianceOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </div>
              </button>

              {complianceOpen && (
                <div className="mt-1 pl-2 space-y-0.5 border-l border-indigo-800/60 ml-4 max-h-[380px] overflow-y-auto custom-scrollbar">
                  {visibleComplianceItems.map((item) => {
                    const Icon = item.icon;
                    const isActive =
                      activeView === item.key || (activeView === 'compliance' && item.key === 'compliance-dashboard');
                    return (
                      <button
                        key={item.key}
                        onClick={() => handleNavClick(item.key)}
                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors text-left text-white ${
                          isActive
                            ? 'bg-indigo-600/30 font-semibold border-l-2 border-indigo-500'
                            : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-indigo-400' : 'text-slate-500'}`} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ACTIVE PRIMARY MODULE: Health, Safety & Welfare (Phase 17) */}
          {canAccessModule('safety') && visibleSafetyItems.length > 0 && (
            <div className="pt-2">
              <button
                onClick={() => setSafetyOpen(!safetyOpen)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider text-white hover:bg-slate-800/50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <HeartPulse className="w-4 h-4 text-teal-400" />
                  <span className="text-white">Health, Safety & Welfare</span>
                </div>
                <div className="flex items-center gap-1.5 text-white">
                  {safetyOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </div>
              </button>

              {safetyOpen && (
                <div className="mt-1 pl-2 space-y-0.5 border-l border-teal-800/60 ml-4 max-h-[380px] overflow-y-auto custom-scrollbar">
                  {visibleSafetyItems.map((item) => {
                    const Icon = item.icon;
                    const isActive =
                      activeView === item.key || (activeView === 'safety' && item.key === 'safety-dashboard');
                    return (
                      <button
                        key={item.key}
                        onClick={() => handleNavClick(item.key)}
                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors text-left text-white ${
                          isActive
                            ? 'bg-teal-600/30 font-semibold border-l-2 border-teal-500'
                            : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-teal-400' : 'text-slate-500'}`} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ACTIVE PRIMARY MODULE: HR Finance & Benefits Administration (Phase 20) */}
          {canAccessModule('benefits') && visibleBenefitsItems.length > 0 && (
            <div className="pt-2">
              <button
                onClick={() => setBenefitsOpen(!benefitsOpen)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider text-white hover:bg-slate-800/50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-indigo-400" />
                  <span className="text-white">Benefits Administration</span>
                </div>
                <div className="flex items-center gap-1.5 text-white">
                  {benefitsOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </div>
              </button>

              {benefitsOpen && (
                <div className="mt-1 pl-2 space-y-0.5 border-l border-indigo-800/60 ml-4 max-h-[380px] overflow-y-auto custom-scrollbar">
                  {visibleBenefitsItems.map((item) => {
                    const Icon = item.icon;
                    const isActive =
                      activeView === item.key || (activeView === 'benefits' && item.key === 'benefits-dashboard');
                    return (
                      <button
                        key={item.key}
                        onClick={() => handleNavClick(item.key)}
                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors text-left text-white ${
                          isActive
                            ? 'bg-indigo-600/30 font-semibold border-l-2 border-indigo-500'
                            : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-indigo-400' : 'text-slate-500'}`} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ACTIVE PRIMARY MODULE: HR Reporting & Analytics (Phase 21) */}
          {canAccessModule('analytics') && visibleAnalyticsItems.length > 0 && (
            <div className="pt-2">
              <button
                onClick={() => setAnalyticsOpen(!analyticsOpen)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider text-white hover:bg-slate-800/50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-blue-400" />
                  <span className="text-white">HR Reporting & Analytics</span>
                </div>
                <div className="flex items-center gap-1.5 text-white">
                  {analyticsOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </div>
              </button>

              {analyticsOpen && (
                <div className="mt-1 pl-2 space-y-0.5 border-l border-blue-800/60 ml-4 max-h-[380px] overflow-y-auto custom-scrollbar">
                  {visibleAnalyticsItems.map((item) => {
                    const Icon = item.icon;
                    const isActive =
                      activeView === item.key || (activeView === 'analytics' && item.key === 'analytics-management');
                    return (
                      <button
                        key={item.key}
                        onClick={() => handleNavClick(item.key)}
                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors text-left text-white ${
                          isActive
                            ? 'bg-blue-600/30 font-semibold border-l-2 border-blue-500'
                            : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-blue-400' : 'text-slate-500'}`} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ACTIVE PRIMARY MODULE: Payroll & Compensation (Phase 7) */}
          {canAccessModule('payroll') && visiblePayrollItems.length > 0 && (
            <div className="pt-2">
              <button
                onClick={() => setPayrollOpen(!payrollOpen)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider text-white hover:bg-slate-800/50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-emerald-400" />
                  <span className="text-white">Payroll & Compensation</span>
                </div>
                <div className="flex items-center gap-1.5 text-white">
                  {payrollOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </div>
              </button>

              {payrollOpen && (
                <div className="mt-1 pl-2 space-y-0.5 border-l border-emerald-800/60 ml-4 max-h-[380px] overflow-y-auto custom-scrollbar">
                  {visiblePayrollItems.map((item) => {
                    const Icon = item.icon;
                    const isActive =
                      activeView === item.key || (activeView === 'payroll' && item.key === 'payroll-dashboard');
                    return (
                      <button
                        key={item.key}
                        data-nav-key={item.key}
                        data-nav-active={isActive ? 'true' : undefined}
                        aria-current={isActive ? 'page' : undefined}
                        onClick={() => handleNavClick(item.key)}
                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors text-left text-white ${
                          isActive
                            ? 'bg-emerald-600/30 font-semibold border-l-2 border-emerald-500'
                            : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-emerald-400' : 'text-slate-500'}`} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ACTIVE PRIMARY MODULE: Leave Management (Phase 6) */}
          {canAccessModule('leave') && visibleLeaveItems.length > 0 && (
            <div className="pt-2">
              <button
                onClick={() => setLeaveOpen(!leaveOpen)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider text-white hover:bg-slate-800/50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-blue-400" />
                  <span className="text-white">Leave Management</span>
                </div>
                <div className="flex items-center gap-1.5 text-white">
                  {leaveOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </div>
              </button>

              {leaveOpen && (
                <div className="mt-1 pl-2 space-y-0.5 border-l border-blue-800/60 ml-4 max-h-[360px] overflow-y-auto custom-scrollbar">
                  {visibleLeaveItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeView === item.key || (activeView === 'leave' && item.key === 'leave-dashboard');
                    return (
                      <button
                        key={item.key}
                        onClick={() => handleNavClick(item.key)}
                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors text-left text-white ${
                          isActive
                            ? 'bg-blue-600/30 font-semibold border-l-2 border-blue-500'
                            : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-blue-400' : 'text-slate-500'}`} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ACTIVE PRIMARY MODULE: Attendance & Time Management (Phase 5) */}
          {canAccessModule('attendance') && visibleAttendanceItems.length > 0 && (
            <div className="pt-2">
              <button
                onClick={() => setAttendanceOpen(!attendanceOpen)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider text-white hover:bg-slate-800/50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-400" />
                  <span className="text-white">Attendance & Time</span>
                </div>
                <div className="flex items-center gap-1.5 text-white">
                  {attendanceOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </div>
              </button>

              {attendanceOpen && (
                <div className="mt-1 pl-2 space-y-0.5 border-l border-amber-800/60 ml-4 max-h-[360px] overflow-y-auto custom-scrollbar">
                  {visibleAttendanceItems.map((item) => {
                    const Icon = item.icon;
                    const isActive =
                      activeView === item.key || (activeView === 'attendance' && item.key === 'attendance-dashboard');
                    return (
                      <button
                        key={item.key}
                        onClick={() => handleNavClick(item.key)}
                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors text-left text-white ${
                          isActive
                            ? 'bg-amber-600/30 font-semibold border-l-2 border-amber-500'
                            : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-amber-400' : 'text-slate-500'}`} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ACTIVE PRIMARY MODULE: Employee Onboarding & Joining (Phase 4) */}
          {canAccessModule('onboarding') && visibleOnboardingItems.length > 0 && (
            <div className="pt-2">
              <button
                onClick={() => setOnboardingOpen(!onboardingOpen)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider text-white hover:bg-slate-800/50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-teal-400" />
                  <span className="text-white">Onboarding & Joining</span>
                </div>
                <div className="flex items-center gap-1.5 text-white">
                  {onboardingOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </div>
              </button>

              {onboardingOpen && (
                <div className="mt-1 pl-2 space-y-0.5 border-l border-teal-800/60 ml-4 max-h-[360px] overflow-y-auto custom-scrollbar">
                  {visibleOnboardingItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeView === item.key || (activeView === 'onboarding' && item.key === 'onboarding-dashboard');
                    return (
                      <button
                        key={item.key}
                        onClick={() => handleNavClick(item.key)}
                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors text-left text-white ${
                          isActive
                            ? 'bg-teal-600/30 font-semibold border-l-2 border-teal-500'
                            : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-teal-400' : 'text-slate-500'}`} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ACTIVE PRIMARY MODULE: Recruitment & Hiring (Phase 3) */}
          {canAccessModule('recruitment') && visibleRecruitmentItems.length > 0 && (
            <div className="pt-2">
              <button
                onClick={() => setRecruitmentOpen(!recruitmentOpen)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider text-white hover:bg-slate-800/50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-indigo-400" />
                  <span className="text-white">Recruitment</span>
                </div>
                <div className="flex items-center gap-1.5 text-white">
                  {recruitmentOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </div>
              </button>

              {recruitmentOpen && (
                <div className="mt-1 pl-2 space-y-0.5 border-l border-indigo-800/60 ml-4 max-h-[360px] overflow-y-auto custom-scrollbar">
                  {visibleRecruitmentItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeView === item.key || (activeView === 'recruitment' && item.key === 'recruitment-dashboard');
                    return (
                      <button
                        key={item.key}
                        onClick={() => handleNavClick(item.key)}
                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors text-left text-white ${
                          isActive
                            ? 'bg-indigo-600/30 font-semibold border-l-2 border-indigo-500'
                            : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-indigo-400' : 'text-slate-500'}`} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ACTIVE PRIMARY MODULE: Personnel & Employee Master (Phase 2) */}
          {canAccessModule('personnel') && visiblePersonnelItems.length > 0 && (
            <div className="pt-2">
              <button
                onClick={() => setPersonnelOpen(!personnelOpen)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider text-white hover:bg-slate-800/50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-emerald-400" />
                  <span className="text-white">Personnel Management</span>
                </div>
                <div className="flex items-center gap-1.5 text-white">
                  {personnelOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </div>
              </button>

              {personnelOpen && (
                <div className="mt-1 pl-2 space-y-0.5 border-l border-emerald-800/60 ml-4">
                  {visiblePersonnelItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeView === item.key;
                    return (
                      <button
                        key={item.key}
                        onClick={() => handleNavClick(item.key)}
                        className={`w-full flex items-center gap-2.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors text-white ${
                          isActive
                            ? 'bg-emerald-600/30 font-semibold border-l-2 border-emerald-500'
                            : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-emerald-400' : 'text-slate-500'}`} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ACTIVE PRIMARY MODULE: Dedicated Reports Center (Phase 22) */}
          {canAccessModule('reports') && visibleReportsItems.length > 0 && (
            <div className="pt-2">
              <button
                onClick={() => setReportsOpen(!reportsOpen)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider text-white hover:bg-slate-800/50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                  <span className="text-white">REPORTS</span>
                </div>
                <div className="flex items-center gap-1.5 text-white">
                  {reportsOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </div>
              </button>

              {reportsOpen && (
                <div className="mt-1 pl-2 space-y-0.5 border-l border-emerald-800/60 ml-4 max-h-[420px] overflow-y-auto custom-scrollbar">
                  {visibleReportsItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeView === item.key;
                    const categoryReports =
                      item.dataset === 'all'
                        ? savedReportsList
                        : savedReportsList.filter(
                            (r) =>
                              r.dataset === item.dataset ||
                              (item.dataset === 'employees' && (r.dataset === 'workforce' || r.dataset === 'employees'))
                          );

                    return (
                      <div key={item.key} className="space-y-0.5">
                        <button
                          onClick={() => handleNavClick(item.key)}
                          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors text-left group text-white ${
                            isActive
                              ? 'bg-emerald-600/30 font-semibold border-l-2 border-emerald-500'
                              : 'hover:bg-slate-800/40'
                          }`}
                        >
                          <div className="flex items-center gap-2 truncate">
                            <Icon
                              className={`w-3.5 h-3.5 shrink-0 ${
                                isActive ? 'text-emerald-400' : 'text-slate-500 group-hover:text-slate-300'
                              }`}
                            />
                            <span className="truncate">{item.label}</span>
                          </div>
                          {categoryReports.length > 0 && (
                            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-800 text-slate-400 group-hover:text-emerald-300 group-hover:bg-emerald-950/60 border border-slate-700/60 font-mono">
                              {categoryReports.length}
                            </span>
                          )}
                        </button>

                        {/* Nested Saved Reports under this Category */}
                        {categoryReports.length > 0 && item.dataset !== 'all' && (
                          <div className="ml-4 pl-2 space-y-0.5 border-l border-slate-800 my-0.5">
                            {categoryReports.map((report) => (
                              <button
                                key={report.id}
                                onClick={() => {
                                  onSelectView(item.key, report.id);
                                  onCloseMobile();
                                }}
                                title={report.reportName}
                                className="w-full flex items-center gap-1.5 px-2 py-1 rounded text-[11px] text-white hover:bg-emerald-950/30 transition-colors text-left truncate group"
                              >
                                <ChevronRight className="w-2.5 h-2.5 text-white shrink-0" />
                                <span className="truncate">{report.reportName}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ACTIVE PRIMARY MODULE: Organization & HR Administration */}
          {canAccessModule('org') && visibleOrgItems.length > 0 && (
            <div className="pt-2">
              <button
                onClick={() => setOrgOpen(!orgOpen)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider text-white hover:bg-slate-800/50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-indigo-400" />
                  <span className="text-white">Organization & HR Admin</span>
                </div>
                {orgOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-white" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-white" />
                )}
              </button>

              {orgOpen && (
                <div className="mt-1 pl-2 space-y-0.5 border-l border-slate-800 ml-4">
                  {visibleOrgItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeView === item.key;
                    return (
                      <button
                        key={item.key}
                        onClick={() => handleNavClick(item.key)}
                        className={`w-full flex items-center gap-2.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors text-white ${
                          isActive
                            ? 'bg-indigo-600/30 font-semibold border-l-2 border-indigo-500'
                            : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-indigo-400' : 'text-slate-500'}`} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ADMINISTRATION & SECURITY */}
          {(canAccessView('user-accounts') || canAccessView('rolesPermissions') || canAccessView('auditLogs')) && (
            <div className="pt-3">
              <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-white">
                <span>System Administration</span>
              </div>
              <div className="space-y-1 mt-1">
                {canAccessView('user-accounts') && (
                  <button
                    onClick={() => handleNavClick('user-accounts')}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-all text-white ${
                      activeView === 'user-accounts'
                        ? 'bg-amber-600 font-semibold shadow-xs'
                        : 'hover:bg-slate-800/70'
                    }`}
                  >
                    <Key className="w-4 h-4 text-amber-400" />
                    <span>User Account Security</span>
                  </button>
                )}

                {canAccessView('rolesPermissions') && (
                  <button
                    onClick={() => handleNavClick('rolesPermissions')}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors text-white ${
                      activeView === 'rolesPermissions'
                        ? 'bg-indigo-600 font-semibold'
                        : 'hover:bg-slate-800/60'
                    }`}
                  >
                    <Lock className="w-4 h-4 text-slate-400" />
                    <span>Roles & Permissions</span>
                  </button>
                )}

                {canAccessView('auditLogs') && (
                  <button
                    onClick={() => handleNavClick('auditLogs')}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors text-white ${
                      activeView === 'auditLogs'
                        ? 'bg-indigo-600 font-semibold'
                        : 'hover:bg-slate-800/60'
                    }`}
                  >
                    <History className="w-4 h-4 text-slate-400" />
                    <span>Audit Logs & Ledger</span>
                  </button>
                )}
              </div>
            </div>
          )}

        </div>

        {/* Footer info */}
        <div className="p-3 border-t border-slate-800 bg-slate-950/40 text-[11px] text-slate-500 flex items-center justify-between">
          <span>Enterprise Edition</span>
          <span className="font-mono text-[10px] text-emerald-400">PostgreSQL</span>
        </div>
      </aside>
    </>
  );
};
