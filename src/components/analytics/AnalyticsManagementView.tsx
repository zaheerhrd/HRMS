import React, { useState, useEffect, useMemo } from 'react';
import {
  BarChart3,
  TrendingUp,
  Users,
  Building2,
  DollarSign,
  Clock,
  Calendar,
  AlertTriangle,
  FileSpreadsheet,
  SlidersHorizontal,
  History,
  Settings,
  Layers,
  ArrowRightLeft,
  ShieldCheck,
  Briefcase,
  GraduationCap,
  Scale,
  RefreshCw,
  Download,
  Filter,
  Award,
} from 'lucide-react';
import {
  AnalyticsSubView,
  ManagementDashboardData,
  HRKpiDefinition,
  HeadcountAnalyticsData,
  DepartmentHeadcountItem,
  ManpowerCostData,
  AttendanceAnalyticsSummary,
  OvertimeAnalyticsSummary,
  LeaveAnalyticsSummary,
  PayrollAnalyticsSummary,
  TurnoverAnalyticsSummary,
  RecruitmentAnalyticsSummary,
  TrainingAnalyticsSummary,
  PerformanceAnalyticsSummary,
  DisciplinaryAnalyticsSummary,
  MovementAnalyticsSummary,
  StatutoryComplianceSummary,
  SavedReportConfig,
  ScheduledReportConfig,
  ReportingExecutionHistoryItem,
} from '../../types/analytics';
import { ManagementDashboardView } from './ManagementDashboardView';
import { HRKpiDashboardView } from './HRKpiDashboardView';
import { HeadcountAnalyticsView } from './HeadcountAnalyticsView';
import { DepartmentHeadcountView } from './DepartmentHeadcountView';
import { ManpowerCostAnalyticsView } from './ManpowerCostAnalyticsView';
import { AttendanceAbsenteeismView } from './AttendanceAbsenteeismView';
import { LeaveAnalyticsView } from './LeaveAnalyticsView';
import { OvertimePayrollAnalyticsView } from './OvertimePayrollAnalyticsView';
import { TurnoverRetentionView } from './TurnoverRetentionView';
import { RecruitmentTrainingPerformanceView } from './RecruitmentTrainingPerformanceView';
import { DisciplineMovementComplianceView } from './DisciplineMovementComplianceView';
import { CustomReportBuilderView } from './CustomReportBuilderView';
import { ScheduledReportsView } from './ScheduledReportsView';
import { ReportHistoryView } from './ReportHistoryView';
import { AnalyticsSettingsView } from './AnalyticsSettingsView';
import { exportAnalyticsToExcel } from '../../utils/analyticsExcelExport';
import { useCompany } from '../../context/CompanyContext.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { filterAccessibleTabs } from '../../utils/rbacRules.ts';

interface AnalyticsManagementViewProps {
  initialSubView?: AnalyticsSubView;
}

const ANALYTICS_VIEW_KEY_MAP: Record<AnalyticsSubView, string> = {
  'management-dashboard': 'analytics-management',
  'kpi-dashboard': 'analytics-kpi',
  'employee-headcount': 'analytics-headcount',
  'dept-headcount': 'analytics-dept-headcount',
  'manpower-cost': 'analytics-manpower-cost',
  attendance: 'analytics-attendance',
  absenteeism: 'analytics-absenteeism',
  overtime: 'analytics-overtime',
  leave: 'analytics-leave',
  payroll: 'analytics-payroll',
  turnover: 'analytics-turnover',
  recruitment: 'analytics-recruitment',
  training: 'analytics-training',
  performance: 'analytics-performance',
  disciplinary: 'analytics-disciplinary',
  movement: 'analytics-movement',
  statutory: 'analytics-statutory',
  'report-builder': 'analytics-report-builder',
  'scheduled-reports': 'analytics-scheduled-reports',
  'report-history': 'analytics-report-history',
  'analytics-settings': 'analytics-settings',
  'hr-analytics': 'analytics-management',
};

export const AnalyticsManagementView: React.FC<AnalyticsManagementViewProps> = ({
  initialSubView = 'management-dashboard',
}) => {
  const { currentUser, canAccessView } = useAuth();
  const { selectedCompany } = useCompany();
  const [subView, setSubView] = useState<AnalyticsSubView>(initialSubView);
  const [loading, setLoading] = useState(false);

  // Core Data States
  const [managementData, setManagementData] = useState<ManagementDashboardData | null>(null);
  const [scorecard, setScorecard] = useState<HRKpiDefinition[]>([]);
  const [headcountData, setHeadcountData] = useState<HeadcountAnalyticsData | null>(null);
  const [deptHeadcount, setDeptHeadcount] = useState<DepartmentHeadcountItem[]>([]);
  const [manpowerCost, setManpowerCost] = useState<ManpowerCostData | null>(null);
  const [attendanceData, setAttendanceData] = useState<AttendanceAnalyticsSummary | null>(null);
  const [overtimeData, setOvertimeData] = useState<OvertimeAnalyticsSummary | null>(null);
  const [leaveData, setLeaveData] = useState<LeaveAnalyticsSummary | null>(null);
  const [payrollData, setPayrollData] = useState<PayrollAnalyticsSummary | null>(null);
  const [turnoverData, setTurnoverData] = useState<TurnoverAnalyticsSummary | null>(null);
  const [recruitmentData, setRecruitmentData] = useState<RecruitmentAnalyticsSummary | null>(null);
  const [trainingData, setTrainingData] = useState<TrainingAnalyticsSummary | null>(null);
  const [performanceData, setPerformanceData] = useState<PerformanceAnalyticsSummary | null>(null);
  const [disciplinaryData, setDisciplinaryData] = useState<DisciplinaryAnalyticsSummary | null>(null);
  const [movementData, setMovementData] = useState<MovementAnalyticsSummary | null>(null);
  const [statutoryData, setStatutoryData] = useState<StatutoryComplianceSummary | null>(null);
  const [savedReports, setSavedReports] = useState<SavedReportConfig[]>([]);
  const [schedules, setSchedules] = useState<ScheduledReportConfig[]>([]);
  const [history, setHistory] = useState<ReportingExecutionHistoryItem[]>([]);

  // Synchronize initialSubView when props change
  useEffect(() => {
    if (initialSubView) {
      setSubView(initialSubView);
    }
  }, [initialSubView]);

  // Load Initial Data
  const loadDashboardData = async () => {
    setLoading(true);
    try {
      const companyQuery = selectedCompany?.id ? `?companyId=${selectedCompany.id}` : '';
      const [
        mgmtRes,
        kpiRes,
        hcRes,
        deptRes,
        costRes,
        attRes,
        otRes,
        leaveRes,
        payRes,
        turnRes,
        recRes,
        trainRes,
        perfRes,
        discRes,
        movRes,
        statRes,
        savedRes,
        schedRes,
        histRes,
      ] = await Promise.all([
        fetch(`/api/analytics/management-dashboard${companyQuery}`).then((r) => r.json()),
        fetch(`/api/analytics/kpi-dashboard${companyQuery}`).then((r) => r.json()),
        fetch(`/api/analytics/headcount${companyQuery}`).then((r) => r.json()),
        fetch(`/api/analytics/dept-headcount${companyQuery}`).then((r) => r.json()),
        fetch(`/api/analytics/manpower-cost${companyQuery}`).then((r) => r.json()),
        fetch(`/api/analytics/attendance${companyQuery}`).then((r) => r.json()),
        fetch(`/api/analytics/overtime${companyQuery}`).then((r) => r.json()),
        fetch(`/api/analytics/leave${companyQuery}`).then((r) => r.json()),
        fetch(`/api/analytics/payroll${companyQuery}`).then((r) => r.json()),
        fetch(`/api/analytics/turnover${companyQuery}`).then((r) => r.json()),
        fetch(`/api/analytics/recruitment${companyQuery}`).then((r) => r.json()),
        fetch(`/api/analytics/training${companyQuery}`).then((r) => r.json()),
        fetch(`/api/analytics/performance${companyQuery}`).then((r) => r.json()),
        fetch(`/api/analytics/disciplinary${companyQuery}`).then((r) => r.json()),
        fetch(`/api/analytics/movement${companyQuery}`).then((r) => r.json()),
        fetch(`/api/analytics/statutory${companyQuery}`).then((r) => r.json()),
        fetch('/api/analytics/custom-reports').then((r) => r.json()),
        fetch('/api/analytics/schedules').then((r) => r.json()),
        fetch('/api/analytics/history').then((r) => r.json()),
      ]);

      if (mgmtRes && !mgmtRes.error) setManagementData(mgmtRes);
      if (kpiRes && kpiRes.scorecard) setScorecard(kpiRes.scorecard);
      if (hcRes && !hcRes.error) setHeadcountData(hcRes);
      if (Array.isArray(deptRes)) setDeptHeadcount(deptRes);
      if (costRes && !costRes.error) setManpowerCost(costRes);
      if (attRes && !attRes.error) setAttendanceData(attRes);
      if (otRes && !otRes.error) setOvertimeData(otRes);
      if (leaveRes && !leaveRes.error) setLeaveData(leaveRes);
      if (payRes && !payRes.error) setPayrollData(payRes);
      if (turnRes && !turnRes.error) setTurnoverData(turnRes);
      if (recRes && !recRes.error) setRecruitmentData(recRes);
      if (trainRes && !trainRes.error) setTrainingData(trainRes);
      if (perfRes && !perfRes.error) setPerformanceData(perfRes);
      if (discRes && !discRes.error) setDisciplinaryData(discRes);
      if (movRes && !movRes.error) setMovementData(movRes);
      if (statRes && !statRes.error) setStatutoryData(statRes);
      if (Array.isArray(savedRes)) setSavedReports(savedRes);
      if (Array.isArray(schedRes)) setSchedules(schedRes);
      if (Array.isArray(histRes)) setHistory(histRes);
    } catch (error) {
      console.error('Failed to load analytics data:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, [selectedCompany?.id]);

  // Actions
  const handleSaveKpi = async (kpi: Partial<HRKpiDefinition>) => {
    const res = await fetch('/api/analytics/kpis', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(kpi),
    });
    const json = await res.json();
    if (json.success) {
      loadDashboardData();
    }
  };

  const handleHeadcountRefresh = async (asOfDate?: string) => {
    try {
      const companyParam = selectedCompany?.id ? `companyId=${selectedCompany.id}` : '';
      const dateParam = asOfDate ? `asOfDate=${asOfDate}` : '';
      const params = [companyParam, dateParam].filter(Boolean).join('&');
      const url = params ? `/api/analytics/headcount?${params}` : '/api/analytics/headcount';
      const res = await fetch(url);
      const data = await res.json();
      if (!data.error) setHeadcountData(data);
    } catch (e) {
      console.error(e);
    }
  };

  const handleSaveCustomReport = async (report: Partial<SavedReportConfig>) => {
    const res = await fetch('/api/analytics/custom-reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(report),
    });
    const json = await res.json();
    if (json.success) {
      const list = await fetch('/api/analytics/custom-reports').then((r) => r.json());
      if (Array.isArray(list)) setSavedReports(list);
    }
  };

  const handleRunReportPreview = async (params: any) => {
    const res = await fetch('/api/analytics/custom-reports/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    return res.json();
  };

  const handleCreateSchedule = async (sch: Partial<ScheduledReportConfig>) => {
    const res = await fetch('/api/analytics/schedules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(sch),
    });
    const json = await res.json();
    if (json.success) {
      const list = await fetch('/api/analytics/schedules').then((r) => r.json());
      if (Array.isArray(list)) setSchedules(list);
    }
  };

  const handleTriggerSchedule = async (id: string): Promise<string> => {
    const res = await fetch(`/api/analytics/schedules/${id}/trigger`, {
      method: 'POST',
    });
    const json = await res.json();
    const hist = await fetch('/api/analytics/history').then((r) => r.json());
    if (Array.isArray(hist)) setHistory(hist);
    return json.message || 'Report generated and delivery dispatched.';
  };

  const handleExportData = async (title: string, dataPayload?: any) => {
    try {
      // 1. Export genuine, professionally formatted Excel workbook
      await exportAnalyticsToExcel(title, dataPayload);

      // 2. Compute record count for execution history audit trail
      let count = 1;
      if (Array.isArray(dataPayload)) {
        count = dataPayload.length;
      } else if (dataPayload && typeof dataPayload === 'object') {
        count = (dataPayload as any).totalHeadcount || (dataPayload as any).totalEmployeeCount || (dataPayload as any).totalScheduled || 1;
      }

      // 3. Record audit trail in database
      await fetch('/api/analytics/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reportTitle: `${title.replace(/_/g, ' ')} - Excel Workbook`,
          category: 'ANALYTICS_EXPORT',
          format: 'XLSX',
          recordCount: count,
        }),
      });

      // Refresh history log
      const hist = await fetch('/api/analytics/history').then((r) => r.json());
      if (Array.isArray(hist)) setHistory(hist);
    } catch (e) {
      console.error('Export failed:', e);
    }
  };

  // Submenu items grouped logically
  const navTabs = useMemo<Array<{ id: AnalyticsSubView; label: string; icon: any }>>(() => [
    { id: 'management-dashboard', label: 'Management Dashboard', icon: BarChart3 },
    { id: 'kpi-dashboard', label: 'HR KPI Dashboard', icon: TrendingUp },
    { id: 'employee-headcount', label: 'Employee Headcount', icon: Users },
    { id: 'dept-headcount', label: 'Department Headcount', icon: Building2 },
    { id: 'manpower-cost', label: 'Manpower Cost', icon: DollarSign },
    { id: 'attendance', label: 'Attendance Analytics', icon: Clock },
    { id: 'absenteeism', label: 'Absenteeism Reports', icon: AlertTriangle },
    { id: 'overtime', label: 'Overtime Analytics', icon: Clock },
    { id: 'leave', label: 'Leave Analytics', icon: Calendar },
    { id: 'payroll', label: 'Payroll Analytics', icon: DollarSign },
    { id: 'turnover', label: 'Employee Turnover', icon: Users },
    { id: 'recruitment', label: 'Recruitment Analytics', icon: Briefcase },
    { id: 'training', label: 'Training Analytics', icon: GraduationCap },
    { id: 'performance', label: 'Performance Analytics', icon: Award },
    { id: 'disciplinary', label: 'Disciplinary Analytics', icon: Scale },
    { id: 'movement', label: 'Employee Movement', icon: ArrowRightLeft },
    { id: 'statutory', label: 'Statutory Compliance', icon: ShieldCheck },
    { id: 'report-builder', label: 'Custom Report Builder', icon: SlidersHorizontal },
    { id: 'scheduled-reports', label: 'Scheduled Reports', icon: Calendar },
    { id: 'report-history', label: 'Report History', icon: History },
    { id: 'analytics-settings', label: 'Analytics Settings', icon: Settings },
  ], []);

  const toViewKey = (v: AnalyticsSubView): string =>
    ANALYTICS_VIEW_KEY_MAP[v] || `analytics-${v}`;

  const visibleTabs = useMemo(
    () => filterAccessibleTabs(currentUser, navTabs, (t) => toViewKey(t.id)),
    [currentUser, navTabs]
  );

  const resolvedSubView: AnalyticsSubView = useMemo(() => {
    if (canAccessView(toViewKey(subView))) return subView;
    return visibleTabs[0]?.id || subView;
  }, [subView, visibleTabs, canAccessView]);

  useEffect(() => {
    if (resolvedSubView !== subView && canAccessView(toViewKey(resolvedSubView))) {
      setSubView(resolvedSubView);
    }
  }, [resolvedSubView, subView, canAccessView]);

  return (
    <div className="min-h-screen bg-slate-50/70 p-4 md:p-6 space-y-6">
      {/* Top Navigation Strip for Phase 21 Submenus */}
      {visibleTabs.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
            {visibleTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = resolvedSubView === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setSubView(tab.id)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Subview Container */}
      <div>
        {resolvedSubView === 'management-dashboard' && canAccessView('analytics-management') && (
          <ManagementDashboardView
            data={managementData}
            loading={loading}
            onRefresh={loadDashboardData}
            onNavigateSubView={(v) => setSubView(v)}
          />
        )}

        {resolvedSubView === 'kpi-dashboard' && canAccessView('analytics-kpi') && (
          <HRKpiDashboardView
            scorecard={scorecard}
            loading={loading}
            onRefresh={loadDashboardData}
            onSaveKpi={handleSaveKpi}
          />
        )}

        {resolvedSubView === 'employee-headcount' && canAccessView('analytics-headcount') && (
          <HeadcountAnalyticsView
            data={headcountData}
            loading={loading}
            onRefresh={handleHeadcountRefresh}
            onExport={() => handleExportData('Employee_Headcount_Report', headcountData)}
          />
        )}

        {resolvedSubView === 'dept-headcount' && canAccessView('analytics-dept-headcount') && (
          <DepartmentHeadcountView
            departments={deptHeadcount}
            loading={loading}
            onRefresh={loadDashboardData}
            onExport={(filteredDepts) => handleExportData('Department_Headcount_Report', filteredDepts || deptHeadcount)}
          />
        )}

        {resolvedSubView === 'manpower-cost' && canAccessView('analytics-manpower-cost') && (
          <ManpowerCostAnalyticsView
            data={manpowerCost}
            loading={loading}
            onRefresh={loadDashboardData}
            onExport={() => handleExportData('Manpower_Cost_Statement', manpowerCost)}
          />
        )}

        {(resolvedSubView === 'attendance' || resolvedSubView === 'absenteeism') &&
          canAccessView(toViewKey(resolvedSubView)) && (
          <AttendanceAbsenteeismView
            data={attendanceData}
            loading={loading}
            initialTab={resolvedSubView === 'absenteeism' ? 'absenteeism' : 'attendance'}
            onRefresh={loadDashboardData}
            onExport={() =>
              handleExportData(
                resolvedSubView === 'absenteeism' ? 'Absenteeism_Reports' : 'Attendance_Analytics_Report',
                attendanceData
              )
            }
          />
        )}

        {resolvedSubView === 'leave' && canAccessView('analytics-leave') && (
          <LeaveAnalyticsView
            data={leaveData}
            loading={loading}
            onRefresh={loadDashboardData}
            onExport={() => handleExportData('Leave_Analytics_Report', leaveData)}
          />
        )}

        {(resolvedSubView === 'overtime' || resolvedSubView === 'payroll') &&
          canAccessView(toViewKey(resolvedSubView)) && (
          <OvertimePayrollAnalyticsView
            overtimeData={overtimeData}
            payrollData={payrollData}
            loading={loading}
            initialTab={resolvedSubView === 'payroll' ? 'payroll' : 'overtime'}
            onTabChange={(tab) => setSubView(tab)}
            onRefresh={loadDashboardData}
            onExport={() =>
              handleExportData(
                resolvedSubView === 'payroll' ? 'Payroll_Analytics_Report' : 'Overtime_Analytics_Report',
                resolvedSubView === 'payroll' ? payrollData : overtimeData
              )
            }
          />
        )}

        {resolvedSubView === 'turnover' && canAccessView('analytics-turnover') && (
          <TurnoverRetentionView
            data={turnoverData}
            loading={loading}
            onRefresh={loadDashboardData}
            onExport={() => handleExportData('Employee_Turnover_Report', turnoverData)}
          />
        )}

        {(resolvedSubView === 'recruitment' || resolvedSubView === 'training' || resolvedSubView === 'performance') &&
          canAccessView(toViewKey(resolvedSubView)) && (
          <RecruitmentTrainingPerformanceView
            recruitment={recruitmentData}
            training={trainingData}
            performance={performanceData}
            loading={loading}
            initialSection={
              resolvedSubView === 'performance'
                ? 'performance'
                : resolvedSubView === 'training'
                ? 'training'
                : 'recruitment'
            }
            onSectionChange={(sec) => setSubView(sec)}
            onRefresh={loadDashboardData}
            onExport={() =>
              handleExportData(
                resolvedSubView === 'performance'
                  ? 'Performance_Appraisal_Report'
                  : resolvedSubView === 'training'
                  ? 'Training_Development_Report'
                  : 'Recruitment_Analytics_Report',
                resolvedSubView === 'performance'
                  ? performanceData
                  : resolvedSubView === 'training'
                  ? trainingData
                  : recruitmentData
              )
            }
          />
        )}

        {(resolvedSubView === 'disciplinary' || resolvedSubView === 'movement' || resolvedSubView === 'statutory') &&
          canAccessView(toViewKey(resolvedSubView)) && (
          <DisciplineMovementComplianceView
            disciplinary={disciplinaryData}
            movement={movementData}
            statutory={statutoryData}
            loading={loading}
            initialTab={
              resolvedSubView === 'disciplinary'
                ? 'discipline'
                : resolvedSubView === 'movement'
                ? 'movement'
                : 'statutory'
            }
            onTabChange={(tab) => setSubView(tab === 'discipline' ? 'disciplinary' : tab)}
            onRefresh={loadDashboardData}
            onExport={() =>
              handleExportData(
                resolvedSubView === 'disciplinary'
                  ? 'Disciplinary_Cases_Report'
                  : resolvedSubView === 'movement'
                  ? 'Employee_Mobility_Report'
                  : 'Statutory_Compliance_Report',
                resolvedSubView === 'disciplinary'
                  ? disciplinaryData
                  : resolvedSubView === 'movement'
                  ? movementData
                  : statutoryData
              )
            }
          />
        )}

        {resolvedSubView === 'report-builder' && canAccessView('analytics-report-builder') && (
          <CustomReportBuilderView
            savedReports={savedReports}
            onSaveReport={handleSaveCustomReport}
            onRunPreview={handleRunReportPreview}
            onExport={(title, rows) => handleExportData(title, rows)}
          />
        )}

        {resolvedSubView === 'scheduled-reports' && canAccessView('analytics-scheduled-reports') && (
          <ScheduledReportsView
            schedules={schedules}
            loading={loading}
            onRefresh={loadDashboardData}
            onCreateSchedule={handleCreateSchedule}
            onTriggerSchedule={handleTriggerSchedule}
          />
        )}

        {resolvedSubView === 'report-history' && canAccessView('analytics-report-history') && (
          <ReportHistoryView
            history={history}
            loading={loading}
            onRefresh={loadDashboardData}
          />
        )}

        {resolvedSubView === 'analytics-settings' && canAccessView('analytics-settings') && <AnalyticsSettingsView />}

        {resolvedSubView === 'hr-analytics' && canAccessView('analytics-management') && (
          <ManagementDashboardView
            data={managementData}
            loading={loading}
            onRefresh={loadDashboardData}
            onNavigateSubView={(v) => setSubView(v)}
          />
        )}
      </div>
    </div>
  );
};
