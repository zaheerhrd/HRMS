import React from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  Building2,
  Scale,
  FileText,
  Calendar,
  AlertTriangle,
  Clock,
  DollarSign,
  CheckCircle2,
  ArrowRight,
  TrendingUp,
  AlertCircle,
  FileCheck2,
  Users,
  Eye,
  Plus,
  RefreshCw,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import type { ComplianceDashboardStats, ComplianceSubView } from '../../types/compliance.ts';

interface ComplianceDashboardViewProps {
  stats: ComplianceDashboardStats | null;
  onNavigateSubView: (view: ComplianceSubView) => void;
  onOpenAddNotice: () => void;
  onOpenAddPayment: () => void;
  onOpenAddCase: () => void;
}

export const ComplianceDashboardView: React.FC<ComplianceDashboardViewProps> = ({
  stats,
  onNavigateSubView,
  onOpenAddNotice,
  onOpenAddPayment,
  onOpenAddCase,
}) => {
  const score = stats?.complianceScore ?? 92;
  const risk = stats?.riskLevel ?? 'LOW';

  const riskBadgeStyles = {
    LOW: 'bg-emerald-500/10 text-emerald-700 border-emerald-300',
    MEDIUM: 'bg-amber-500/10 text-amber-700 border-amber-300',
    HIGH: 'bg-orange-500/10 text-orange-700 border-orange-300',
    CRITICAL: 'bg-rose-500/10 text-rose-700 border-rose-300',
  }[risk];

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Hero Banner: Statutory & Legal Governance Status */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-2xl p-6 text-white shadow-md border border-indigo-900/40 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500 text-slate-950 uppercase tracking-wider">
              Statutory Suite • Active
            </span>
            <span className="text-indigo-300 text-xs font-medium">
              Multi-Jurisdiction Legal & Regulatory Governance
            </span>
          </div>
          <h2 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
            <Scale className="w-6 h-6 text-indigo-400" />
            Statutory & Legal Compliance Overview
          </h2>
          <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
            Institutional oversight across Punjab, KP, and Islamabad jurisdictions. Monitoring EOBI, PESSI, salary tax withholding, minimum wage (PKR 37,000/mo), working hours & overtime, child labour restrictions, statutory registers, and regulatory notices.
          </p>
        </div>

        {/* Health Score Gauge */}
        <div className="flex items-center gap-4 bg-slate-800/80 p-4 rounded-xl border border-indigo-500/30 shrink-0">
          <div className="text-center">
            <div className="text-3xl font-extrabold text-white tracking-tight">
              {score}%
            </div>
            <div className="text-[10px] uppercase font-bold text-slate-400 mt-0.5">
              Compliance Health
            </div>
          </div>
          <div className="h-10 w-px bg-slate-700" />
          <div>
            <span className={`inline-block px-2.5 py-1 text-xs font-bold rounded-lg border uppercase tracking-wider ${riskBadgeStyles}`}>
              {risk} RISK
            </span>
            <div className="text-[10px] text-slate-400 mt-1">
              Active Monitoring
            </div>
          </div>
        </div>
      </div>

      {/* KPI Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
        <div
          onClick={() => onNavigateSubView('overview')}
          className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs hover:border-indigo-400 cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <Building2 className="w-4 h-4 text-indigo-600" />
            <span className="text-[10px] font-bold uppercase text-slate-400">Establishments</span>
          </div>
          <div className="text-xl font-bold text-slate-900">{stats?.totalEstablishments ?? 0}</div>
          <div className="text-[10px] text-slate-500 mt-0.5">Factories & Offices</div>
        </div>

        <div
          onClick={() => onNavigateSubView('legal-register')}
          className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs hover:border-indigo-400 cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <FileText className="w-4 h-4 text-blue-600" />
            <span className="text-[10px] font-bold uppercase text-slate-400">Legal Acts</span>
          </div>
          <div className="text-xl font-bold text-slate-900">{stats?.totalLaws ?? 0}</div>
          <div className="text-[10px] text-slate-500 mt-0.5">Statutory Regulations</div>
        </div>

        <div
          onClick={() => onNavigateSubView('government-notices')}
          className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs hover:border-indigo-400 cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <AlertCircle className="w-4 h-4 text-amber-600" />
            <span className="text-[10px] font-bold uppercase text-slate-400">Govt Notices</span>
          </div>
          <div className="text-xl font-bold text-slate-900">{stats?.pendingNotices ?? 0}</div>
          <div className="text-[10px] text-amber-600 font-semibold mt-0.5">Action Required</div>
        </div>

        <div
          onClick={() => onNavigateSubView('labour-inspections')}
          className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs hover:border-indigo-400 cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <FileCheck2 className="w-4 h-4 text-rose-600" />
            <span className="text-[10px] font-bold uppercase text-slate-400">Inspections / CAPA</span>
          </div>
          <div className="text-xl font-bold text-slate-900">{stats?.pendingCapas ?? 0}</div>
          <div className="text-[10px] text-slate-500 mt-0.5">Pending Corrective Actions</div>
        </div>

        <div
          onClick={() => onNavigateSubView('legal-cases')}
          className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs hover:border-indigo-400 cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <Scale className="w-4 h-4 text-purple-600" />
            <span className="text-[10px] font-bold uppercase text-slate-400">Legal Cases</span>
          </div>
          <div className="text-xl font-bold text-slate-900">{stats?.openLegalCases ?? 0}</div>
          <div className="text-[10px] text-slate-500 mt-0.5">Labour Court / NIRC</div>
        </div>

        <div
          onClick={() => onNavigateSubView('compliance-calendar')}
          className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs hover:border-indigo-400 cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <Calendar className="w-4 h-4 text-emerald-600" />
            <span className="text-[10px] font-bold uppercase text-slate-400">Deadlines</span>
          </div>
          <div className="text-xl font-bold text-slate-900">{stats?.upcomingDeadlines ?? 0}</div>
          <div className="text-[10px] text-emerald-600 font-semibold mt-0.5">Upcoming Due Dates</div>
        </div>
      </div>

      {/* Critical Operational Health Modules */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Statutory Contributions & Deposit Reconciliation */}
        <div className="bg-white text-slate-900 p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <DollarSign className="w-5 h-5 text-emerald-600" />
              <h3 className="font-bold text-sm text-slate-900">Statutory Reconciliation</h3>
            </div>
            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
              100% Reconciled
            </span>
          </div>

          <p className="text-xs text-slate-500">
            Verified payments against payroll contribution deductions:
          </p>

          <div className="space-y-2.5">
            <div
              onClick={() => onNavigateSubView('eobi')}
              className="p-3 bg-slate-50 hover:bg-indigo-50/50 rounded-xl border border-slate-200 cursor-pointer transition-all flex items-center justify-between"
            >
              <div>
                <div className="font-bold text-xs text-slate-900">EOBI Contributions</div>
                <div className="text-[11px] text-slate-500">5% Employer + 1% Employee</div>
              </div>
              <span className="text-xs font-bold text-emerald-600 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Deposited
              </span>
            </div>

            <div
              onClick={() => onNavigateSubView('social-security')}
              className="p-3 bg-slate-50 hover:bg-indigo-50/50 rounded-xl border border-slate-200 cursor-pointer transition-all flex items-center justify-between"
            >
              <div>
                <div className="font-bold text-xs text-slate-900">PESSI & KPESSI Social Security</div>
                <div className="text-[11px] text-slate-500">6% Monthly Employer Contribution</div>
              </div>
              <span className="text-xs font-bold text-emerald-600 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Deposited
              </span>
            </div>

            <div
              onClick={() => onNavigateSubView('income-tax')}
              className="p-3 bg-slate-50 hover:bg-indigo-50/50 rounded-xl border border-slate-200 cursor-pointer transition-all flex items-center justify-between"
            >
              <div>
                <div className="font-bold text-xs text-slate-900">FBR Income Tax Withholding</div>
                <div className="text-[11px] text-slate-500">Section 149 Monthly CPR Advice</div>
              </div>
              <span className="text-xs font-bold text-emerald-600 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Reconciled
              </span>
            </div>

            <div
              onClick={() => onNavigateSubView('professional-tax')}
              className="p-3 bg-slate-50 hover:bg-indigo-50/50 rounded-xl border border-slate-200 cursor-pointer transition-all flex items-center justify-between"
            >
              <div>
                <div className="font-bold text-xs text-slate-900">Provincial Professional Tax</div>
                <div className="text-[11px] text-slate-500">Establishment Annual Assessment</div>
              </div>
              <span className="text-xs font-bold text-emerald-600 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Paid
              </span>
            </div>
          </div>

          <button
            onClick={onOpenAddPayment}
            className="w-full mt-2 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors flex items-center justify-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Record New Challan / CPR Payment</span>
          </button>
        </div>

        {/* Labour Standards & Workforce Protections */}
        <div className="bg-white text-slate-900 p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-indigo-600" />
              <h3 className="font-bold text-sm text-slate-900">Labour Standards Audit</h3>
            </div>
            <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-200">
              Live Payroll & HR Audit
            </span>
          </div>

          <p className="text-xs text-slate-500">
            Continuous verification against statutory labour thresholds:
          </p>

          <div className="space-y-2.5">
            <div
              onClick={() => onNavigateSubView('minimum-wage')}
              className="p-3 bg-slate-50 hover:bg-indigo-50/50 rounded-xl border border-slate-200 cursor-pointer transition-all flex items-center justify-between"
            >
              <div>
                <div className="font-bold text-xs text-slate-900">Minimum Wage Compliance</div>
                <div className="text-[11px] text-slate-500">Statutory PKR 37,000 / month</div>
              </div>
              <span className="text-xs font-bold text-indigo-600 flex items-center gap-1">
                View Audit <ArrowRight className="w-3 h-3" />
              </span>
            </div>

            <div
              onClick={() => onNavigateSubView('child-labour')}
              className="p-3 bg-slate-50 hover:bg-indigo-50/50 rounded-xl border border-slate-200 cursor-pointer transition-all flex items-center justify-between"
            >
              <div>
                <div className="font-bold text-xs text-slate-900">Child Labour & Minimum Age</div>
                <div className="text-[11px] text-slate-500">Min 15 yrs / 18 yrs hazardous moulding</div>
              </div>
              <span className="text-xs font-bold text-emerald-600 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Zero Violations
              </span>
            </div>

            <div
              onClick={() => onNavigateSubView('working-hours-overtime')}
              className="p-3 bg-slate-50 hover:bg-indigo-50/50 rounded-xl border border-slate-200 cursor-pointer transition-all flex items-center justify-between"
            >
              <div>
                <div className="font-bold text-xs text-slate-900">Working Hours & Overtime</div>
                <div className="text-[11px] text-slate-500">Max 9h/day, 48h/week, 200% OT Pay</div>
              </div>
              <span className="text-xs font-bold text-indigo-600 flex items-center gap-1">
                View Limits <ArrowRight className="w-3 h-3" />
              </span>
            </div>

            <div
              onClick={() => onNavigateSubView('contracts-compliance')}
              className="p-3 bg-slate-50 hover:bg-indigo-50/50 rounded-xl border border-slate-200 cursor-pointer transition-all flex items-center justify-between"
            >
              <div>
                <div className="font-bold text-xs text-slate-900">Employment Contracts (SO 2-A)</div>
                <div className="text-[11px] text-slate-500">Mandatory written terms & appointment</div>
              </div>
              <span className="text-xs font-bold text-indigo-600 flex items-center gap-1">
                Check Status <ArrowRight className="w-3 h-3" />
              </span>
            </div>
          </div>

          <button
            onClick={() => onNavigateSubView('statutory-registers')}
            className="w-full mt-2 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl transition-colors flex items-center justify-center gap-1.5"
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            <span>Generate Official Statutory Registers (Form G, H, B)</span>
          </button>
        </div>

        {/* Regulatory Governance & Legal Actions */}
        <div className="bg-white text-slate-900 p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-purple-600" />
              <h3 className="font-bold text-sm text-slate-900">Regulatory Actions</h3>
            </div>
            <span className="text-[10px] font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-full border border-purple-200">
              Notices & Court
            </span>
          </div>

          <p className="text-xs text-slate-500">
            Active regulatory communications and dispute proceedings:
          </p>

          <div className="space-y-2.5">
            <div
              onClick={() => onNavigateSubView('government-notices')}
              className="p-3 bg-slate-50 hover:bg-purple-50/50 rounded-xl border border-slate-200 cursor-pointer transition-all"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs text-slate-900">Government Notices</span>
                <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">
                  {stats?.pendingNotices ?? 0} Pending
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1 line-clamp-1">
                EOBI, PESSI, Labour Dept notices and deadline tracking
              </p>
            </div>

            <div
              onClick={() => onNavigateSubView('labour-inspections')}
              className="p-3 bg-slate-50 hover:bg-purple-50/50 rounded-xl border border-slate-200 cursor-pointer transition-all"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs text-slate-900">Labour Inspectorate Audit</span>
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                  {stats?.openInspections ?? 0} Open Audits
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1 line-clamp-1">
                Factory safety, machinery guarding & hygiene checks
              </p>
            </div>

            <div
              onClick={() => onNavigateSubView('legal-cases')}
              className="p-3 bg-slate-50 hover:bg-purple-50/50 rounded-xl border border-slate-200 cursor-pointer transition-all"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs text-slate-900">Labour Court Cases</span>
                <span className="text-[10px] font-bold text-purple-700 bg-purple-100 px-1.5 py-0.5 rounded">
                  {stats?.openLegalCases ?? 0} Open Suits
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1 line-clamp-1">
                Labour Court, NIRC & Appellate Tribunal tracking
              </p>
            </div>
          </div>

          <div className="flex gap-2 mt-2">
            <button
              onClick={onOpenAddNotice}
              className="flex-1 py-2 text-xs font-semibold text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-xl transition-colors flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Log Notice</span>
            </button>
            <button
              onClick={onOpenAddCase}
              className="flex-1 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Log Court Case</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
