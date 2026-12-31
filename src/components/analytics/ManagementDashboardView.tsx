import React from 'react';
import { useCompany } from '../../context/CompanyContext.tsx';
import {
  Users,
  Clock,
  DollarSign,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  Briefcase,
  GraduationCap,
  Scale,
  ShieldCheck,
  Calendar,
  ArrowUpRight,
  ArrowDownRight,
  FileSpreadsheet,
  RefreshCw,
} from 'lucide-react';
import { ManagementDashboardData } from '../../types/analytics';
import { formatModuleLabel } from '../../utils/uiLabels.ts';

interface ManagementDashboardViewProps {
  data: ManagementDashboardData | null;
  loading: boolean;
  onRefresh: () => void;
  onNavigateSubView: (viewId: any) => void;
}

export const ManagementDashboardView: React.FC<ManagementDashboardViewProps> = ({
  data,
  loading,
  onRefresh,
  onNavigateSubView,
}) => {
  const { selectedCompany } = useCompany();

  if (loading || !data) {
    return (
      <div className="flex flex-col items-center justify-center p-16 text-slate-500">
        <RefreshCw className="w-8 h-8 animate-spin text-blue-600 mb-3" />
        <p className="text-sm font-medium">Aggregating executive HR analytics from Cloud SQL...</p>
      </div>
    );
  }

  const { workforce, attendance, financial, recruitment, development, erAndDiscipline, compliance, alerts } = data;

  return (
    <div className="space-y-6">
      {/* Executive Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-900 rounded-xl p-6 text-white shadow-md flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-500/30 text-blue-200 border border-blue-400/30">
              EXECUTIVE COMMAND CENTER
            </span>
            <span className="text-xs text-slate-300">{selectedCompany?.legalName || selectedCompany?.companyName || 'Enterprise Organization'}</span>
          </div>
          <h2 className="text-2xl font-bold tracking-tight">Executive Management HR Overview</h2>
          <p className="text-slate-300 text-sm mt-0.5">
            Real-time workforce governance, attendance dynamics, payroll exposure, and statutory compliance status.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={onRefresh}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg text-xs font-medium backdrop-blur transition-colors border border-white/15"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh Data
          </button>
          <button
            onClick={() => onNavigateSubView('hr-kpi')}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-medium shadow-sm transition-colors"
          >
            <TrendingUp className="w-3.5 h-3.5" />
            View KPI Scorecard
          </button>
        </div>
      </div>

      {/* Critical Management Alerts Banner */}
      {alerts && alerts.length > 0 && (
        <div className="space-y-2">
          {alerts.map((alert, index) => (
            <div
              key={alert.id || `alert-${index}`}
              className={`p-4 rounded-xl border flex items-start justify-between gap-3 text-sm transition-all ${
                alert.level === 'CRITICAL'
                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                  : alert.level === 'WARNING'
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-blue-50 border-blue-200 text-blue-900'
              }`}
            >
              <div className="flex items-start gap-3">
                <AlertTriangle
                  className={`w-5 h-5 mt-0.5 flex-shrink-0 ${
                    alert.level === 'CRITICAL' ? 'text-rose-600' : alert.level === 'WARNING' ? 'text-amber-600' : 'text-blue-600'
                  }`}
                />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">{alert.title}</span>
                    <span className="text-xs px-2 py-0.5 rounded-full font-medium bg-white/80 border">
                      {formatModuleLabel(alert.module)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs opacity-90">{alert.message}</p>
                </div>
              </div>
              <span className="text-[11px] opacity-75 whitespace-nowrap">Active Alert</span>
            </div>
          ))}
        </div>
      )}

      {/* SECTION 1: WORKFORCE STRENGTH & DYNAMICS */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-indigo-600" />
            <h3 className="font-semibold text-slate-900">Workforce Strength & Dynamics</h3>
          </div>
          <button
            onClick={() => onNavigateSubView('employee-headcount')}
            className="text-xs font-medium text-blue-600 hover:text-blue-700 flex items-center gap-1"
          >
            Detailed Headcount <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm hover:border-blue-300 transition-colors">
            <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">Total Headcount</span>
            <div className="text-2xl font-bold text-slate-900 mt-1">{workforce.totalEmployees}</div>
            <div className="text-xs text-slate-500 mt-1">Across all plants & HO</div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm hover:border-blue-300 transition-colors">
            <span className="text-xs font-medium text-emerald-600 uppercase tracking-wider">Active Employees</span>
            <div className="text-2xl font-bold text-emerald-700 mt-1">{workforce.activeEmployees || workforce.totalEmployees}</div>
            <div className="text-xs text-emerald-600 mt-1">On regular roster</div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm hover:border-blue-300 transition-colors">
            <span className="text-xs font-medium text-amber-600 uppercase tracking-wider">On Probation</span>
            <div className="text-2xl font-bold text-amber-700 mt-1">{workforce.probationEmployees}</div>
            <div className="text-xs text-slate-500 mt-1">Evaluation in progress</div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm hover:border-blue-300 transition-colors">
            <span className="text-xs font-medium text-blue-600 uppercase tracking-wider">Confirmed</span>
            <div className="text-2xl font-bold text-blue-700 mt-1">{workforce.confirmedEmployees}</div>
            <div className="text-xs text-slate-500 mt-1">Permanent workforce</div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm hover:border-blue-300 transition-colors">
            <span className="text-xs font-medium text-indigo-600 uppercase tracking-wider">New Joiners</span>
            <div className="text-2xl font-bold text-indigo-700 mt-1">+{workforce.newJoiners}</div>
            <div className="text-xs text-slate-500 mt-1">Last 30 days</div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm hover:border-blue-300 transition-colors">
            <span className="text-xs font-medium text-rose-600 uppercase tracking-wider">Separations</span>
            <div className="text-2xl font-bold text-rose-700 mt-1">-{workforce.totalSeparations}</div>
            <div className="text-xs text-slate-500 mt-1">Turnover events</div>
          </div>
        </div>
      </div>

      {/* SECTION 2: ATTENDANCE & PRODUCTIVITY + FINANCIAL OVERVIEW */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Attendance & Productivity */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5 text-blue-600" />
              <h3 className="font-semibold text-slate-900">Attendance & Operational Hours</h3>
            </div>
            <button
              onClick={() => onNavigateSubView('attendance')}
              className="text-xs font-medium text-blue-600 hover:text-blue-700 flex items-center gap-1"
            >
              Analytics <ArrowUpRight className="w-3 h-3" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 mb-4">
            <div className="p-3 bg-slate-50 rounded-lg">
              <span className="text-xs text-slate-500">Today's Attendance Rate</span>
              <div className="text-xl font-bold text-slate-900 mt-0.5">{attendance.attendanceRate}%</div>
              <div className="text-xs text-slate-500 mt-1">
                {attendance.presentToday} Present / {attendance.scheduledToday} Scheduled
              </div>
            </div>

            <div className="p-3 bg-amber-50 rounded-lg border border-amber-100">
              <span className="text-xs text-amber-700 font-medium">Unplanned Absenteeism</span>
              <div className="text-xl font-bold text-amber-800 mt-0.5">{attendance.unplannedAbsenceRate}%</div>
              <div className="text-xs text-amber-700 mt-1">{attendance.absentToday} Unapproved Absences</div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="p-2 border rounded-lg">
              <span className="text-slate-500 block">Late Arrivals</span>
              <span className="font-bold text-slate-800 text-sm">{attendance.lateToday}</span>
            </div>
            <div className="p-2 border rounded-lg">
              <span className="text-slate-500 block">Approved Leave</span>
              <span className="font-bold text-blue-700 text-sm">{attendance.onLeaveToday}</span>
            </div>
            <div className="p-2 border rounded-lg">
              <span className="text-slate-500 block">Weekly Off / Rest</span>
              <span className="font-bold text-slate-700 text-sm">{attendance.weeklyOffToday}</span>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Monthly Plant Overtime:</span>
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-800">{attendance.monthlyOTHours} hrs</span>
              <span className="text-slate-400">|</span>
              <span className="font-semibold text-emerald-700">PKR {attendance.monthlyOTCost.toLocaleString()}</span>
            </div>
          </div>
        </div>

        {/* Financial & Manpower Cost */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
            <div className="flex items-center gap-2">
              <DollarSign className="w-5 h-5 text-emerald-600" />
              <h3 className="font-semibold text-slate-900">Financial Overview & Manpower Cost</h3>
            </div>
            <button
              onClick={() => onNavigateSubView('manpower-cost')}
              className="text-xs font-medium text-emerald-600 hover:text-emerald-700 flex items-center gap-1"
            >
              Cost Breakdown <ArrowUpRight className="w-3 h-3" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 mb-4">
            <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-100">
              <span className="text-xs text-emerald-700 font-medium">Total Employer Manpower Cost</span>
              <div className="text-xl font-bold text-emerald-900 mt-0.5">
                PKR {financial.employerManpowerCost.toLocaleString()}
              </div>
              <div className="text-xs text-emerald-700 mt-1">
                {(financial as any).payrollStatus === 'NOT_FINALIZED'
                  ? 'No payroll finalized or calculated yet'
                  : (financial as any).payrollPeriodLabel || 'Calculated payroll + Statutory cost'}
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-lg">
              <span className="text-xs text-slate-500">Average Cost Per Employee</span>
              <div className="text-xl font-bold text-slate-900 mt-0.5">
                PKR {financial.averageCostPerEmployee.toLocaleString()}
              </div>
              <div className="text-xs text-slate-500 mt-1">Monthly cost per head</div>
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between py-1 border-b border-slate-100">
              <span className="text-slate-600">Total Gross Salary Payroll</span>
              <span className="font-medium text-slate-900">PKR {financial.grossPayroll.toLocaleString()}</span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-slate-100">
              <span className="text-slate-600">Net Salary Disbursed / Payable</span>
              <span className="font-medium text-slate-900">PKR {financial.netPayroll.toLocaleString()}</span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-slate-100">
              <span className="text-slate-600">Fuel & Mobile Allowance</span>
              <span className="font-medium text-slate-900">PKR {financial.fuelAllowanceCost.toLocaleString()}</span>
            </div>
            <div className="flex items-center justify-between py-1">
              <span className="text-slate-600">Employer Contributions (EOBI, PESSI, PF)</span>
              <span className="font-semibold text-emerald-700">
                +PKR {financial.employerContributions.toLocaleString()}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 3: RECRUITMENT, TRAINING & DISCIPLINE, STATUTORY COMPLIANCE */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Recruitment Pipeline */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
            <div className="flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-purple-600" />
              <h4 className="font-semibold text-sm text-slate-900">Recruitment Pipeline</h4>
            </div>
            <button
              onClick={() => onNavigateSubView('recruitment')}
              className="text-xs text-purple-600 hover:text-purple-700"
            >
              View
            </button>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Open Vacancies</span>
              <span className="font-bold text-slate-900">{recruitment.openVacancies} positions</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Pending Requisitions</span>
              <span className="font-medium text-amber-700">{recruitment.pendingRequisitions} awaiting approval</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Offers Issued</span>
              <span className="font-medium text-slate-800">{recruitment.offersIssued}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Offer Acceptance Rate</span>
              <span className="font-semibold text-emerald-700">{recruitment.offerAcceptanceRate}%</span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <span className="text-slate-500">Avg Time to Fill</span>
              <span className="font-medium text-slate-900">{recruitment.avgTimeToFillDays} Days</span>
            </div>
          </div>
        </div>

        {/* Talent Development & Discipline */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
            <div className="flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-indigo-600" />
              <h4 className="font-semibold text-sm text-slate-900">Appraisal & Discipline</h4>
            </div>
            <button
              onClick={() => onNavigateSubView('performance')}
              className="text-xs text-indigo-600 hover:text-indigo-700"
            >
              View
            </button>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Appraisal Completion</span>
              <span className="font-bold text-emerald-700">{development.appraisalCompletionRate}%</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Active PIPs</span>
              <span className={`font-medium ${development.openPIPs > 0 ? 'text-amber-700' : 'text-slate-700'}`}>
                {development.openPIPs} employees
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Mandatory Training Rate</span>
              <span className="font-semibold text-slate-900">{development.mandatoryTrainingCompletionRate}%</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Open Disciplinary Cases</span>
              <span className={`font-medium ${erAndDiscipline.openDisciplinaryCases > 0 ? 'text-rose-700' : 'text-slate-700'}`}>
                {erAndDiscipline.openDisciplinaryCases} active
              </span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <span className="text-slate-500">Warning Letters Issued</span>
              <span className="font-medium text-slate-800">{erAndDiscipline.warningLettersIssued}</span>
            </div>
          </div>
        </div>

        {/* Statutory Compliance Health */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <h4 className="font-semibold text-sm text-slate-900">Statutory Compliance</h4>
            </div>
            <button
              onClick={() => onNavigateSubView('statutory')}
              className="text-xs text-emerald-600 hover:text-emerald-700"
            >
              View
            </button>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Institutional Rating</span>
              <span className="px-2 py-0.5 rounded font-semibold bg-emerald-100 text-emerald-800 text-[11px]">
                {compliance.overallStatus}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Compliance Score</span>
              <span className="font-bold text-emerald-700 text-sm">{compliance.compliancePercentage}%</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Tracked Legal Register</span>
              <span className="font-medium text-slate-900">{compliance.activeObligationsCount} laws & rules</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Overdue Filings</span>
              <span className={`font-semibold ${compliance.overdueObligationsCount > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                {compliance.overdueObligationsCount} items
              </span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <span className="text-slate-500">Upcoming Deadlines (30d)</span>
              <span className="font-medium text-blue-700">{compliance.upcomingDeadlinesCount} milestones</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
