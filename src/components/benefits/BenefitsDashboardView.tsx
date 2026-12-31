import React from 'react';
import { useCompany } from '../../context/CompanyContext.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import {
  Wallet,
  ShieldCheck,
  HeartPulse,
  PiggyBank,
  Award,
  AlertCircle,
  TrendingUp,
  FileText,
  Clock,
  ArrowRight,
  CheckCircle2,
  DollarSign,
  Briefcase,
  Users,
} from 'lucide-react';
import { BenefitsDashboardStats, BenefitSubView } from '../../types/benefit';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface BenefitsDashboardViewProps {
  stats: BenefitsDashboardStats | null;
  loading: boolean;
  onNavigateSubView: (view: BenefitSubView) => void;
  onOpenNewClaim: () => void;
  onOpenNewPolicy: () => void;
}

export const BenefitsDashboardView: React.FC<BenefitsDashboardViewProps> = ({
  stats,
  loading,
  onNavigateSubView,
  onOpenNewClaim,
  onOpenNewPolicy,
}) => {
  const { selectedCompany } = useCompany();
  if (loading || !stats) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  const kpis = [
    {
      label: 'Active Benefit Policies',
      value: stats.totalActivePolicies ?? 0,
      subtext: 'Across 11 Benefit Categories',
      icon: Briefcase,
      color: 'text-indigo-600',
      bg: 'bg-indigo-50 border-indigo-200',
      action: () => onNavigateSubView('policies'),
    },
    {
      label: 'Provident Fund Liability',
      value: `Rs. ${(stats.totalProvidentFundLiability ?? 0).toLocaleString()}`,
      subtext: 'Matching 8.33% Trust Balance',
      icon: PiggyBank,
      color: 'text-emerald-600',
      bg: 'bg-emerald-50 border-emerald-200',
      action: () => onNavigateSubView('provident-fund'),
    },
    {
      label: 'Accrued Gratuity Liability',
      value: `Rs. ${(stats.totalGratuityAccruedLiability ?? 0).toLocaleString()}`,
      subtext: '30-Day Standing Orders 1968',
      icon: Award,
      color: 'text-purple-600',
      bg: 'bg-purple-50 border-purple-200',
      action: () => onNavigateSubView('gratuity'),
    },
    {
      label: 'Pending Claims & Triage',
      value: stats.pendingClaimsCount ?? 0,
      subtext: `Totaling Rs. ${(stats.pendingClaimsAmount ?? 0).toLocaleString()}`,
      icon: AlertCircle,
      color: (stats.pendingClaimsCount ?? 0) > 0 ? 'text-amber-600' : 'text-slate-600',
      bg: (stats.pendingClaimsCount ?? 0) > 0 ? 'bg-amber-50 border-amber-200' : 'bg-slate-50 border-slate-200',
      action: () => onNavigateSubView('claims'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-linear-to-r from-indigo-900 via-indigo-800 to-slate-900 rounded-xl p-6 text-white shadow-md flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-indigo-300 font-mono">Single Source of Truth: PostgreSQL</span>
          </div>
          <h2 className="text-xl font-bold mt-1 tracking-tight">
            {selectedCompany?.legalName || selectedCompany?.companyName || 'Enterprise'} — HR Finance & Benefits Administration
          </h2>
          <p className="text-xs text-indigo-200/80 mt-1 max-w-3xl">
            Integrated management of Medical Coverage, Health & Life Insurance, Recognized Provident Fund, Statutory Gratuity, Performance Bonuses & Incentives, Fuel Litres, and Travel Claims linked with Payroll.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={onOpenNewClaim}
            className="px-3.5 py-2 bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors flex items-center gap-1.5"
          >
            <DollarSign className="w-3.5 h-3.5" />
            <span>Submit Claim</span>
          </button>
          <button
            onClick={onOpenNewPolicy}
            className="px-3.5 py-2 bg-white hover:bg-slate-100 text-indigo-900 text-xs font-semibold rounded-lg shadow-sm transition-colors flex items-center gap-1.5"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>New Policy</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi, idx) => {
          const Icon = kpi.icon;
          return (
            <div
              key={idx}
              onClick={kpi.action}
              className={`p-4 rounded-xl border ${kpi.bg} shadow-xs cursor-pointer hover:shadow-md transition-all flex flex-col justify-between`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-600">{kpi.label}</span>
                <div className={`p-2 rounded-lg bg-white/80 shadow-xs ${kpi.color}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3">
                <div className="text-xl font-bold text-slate-900 tracking-tight">{kpi.value}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">{kpi.subtext}</div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Category Breakdown & Urgent Approvals */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Category Breakdown */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-xs p-5">
          <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-800">11 CPI Benefits Portfolio Matrix</h3>
              <p className="text-xs text-slate-500">Active policies, enrolled staff, and financial liability</p>
            </div>
            <button
              onClick={() => onNavigateSubView('categories')}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
            >
              <span>View All Categories</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(stats.categorySummary || []).map((cat) => (
              <div
                key={cat.categoryCode}
                onClick={() => {
                  if (cat.categoryCode === 'MEDICAL') onNavigateSubView('medical');
                  else if (cat.categoryCode === 'HEALTH_INSURANCE') onNavigateSubView('insurance');
                  else if (cat.categoryCode === 'LIFE_INSURANCE') onNavigateSubView('life-insurance');
                  else if (cat.categoryCode === 'PROVIDENT_FUND') onNavigateSubView('provident-fund');
                  else if (cat.categoryCode === 'GRATUITY') onNavigateSubView('gratuity');
                  else if (cat.categoryCode === 'BONUS') onNavigateSubView('bonus');
                  else if (cat.categoryCode === 'INCENTIVE') onNavigateSubView('incentives');
                  else if (cat.categoryCode === 'FUEL_ALLOWANCE') onNavigateSubView('fuel');
                  else if (cat.categoryCode === 'MOBILE_ALLOWANCE') onNavigateSubView('mobile');
                  else if (cat.categoryCode === 'TRAVEL_ALLOWANCE') onNavigateSubView('travel');
                  else onNavigateSubView('welfare-other');
                }}
                className="p-3 rounded-lg border border-slate-100 hover:border-indigo-300 hover:bg-indigo-50/30 transition-all cursor-pointer flex items-center justify-between"
              >
                <div>
                  <div className="text-xs font-semibold text-slate-800">{cat.categoryName}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {cat.policyCount} Active {cat.policyCount === 1 ? 'Policy' : 'Policies'} • {cat.enrolmentCount} Enrolled
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-xs font-bold text-slate-700">
                    {(cat.monthlyCost ?? 0) > 0 ? `Rs. ${(cat.monthlyCost ?? 0).toLocaleString()}/mo` : 'Active Scheme'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Urgent Approvals Triage */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-800">Pending Approvals</h3>
                <p className="text-xs text-slate-500">Requires HR/Finance signoff</p>
              </div>
              <span className="text-xs font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                {(stats.urgentApprovals || []).length} Pending
              </span>
            </div>

            {(stats.urgentApprovals || []).length === 0 ? (
              <div className="py-8 text-center text-slate-400 text-xs flex flex-col items-center gap-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-500" />
                <span>All claims and benefit requests are up to date!</span>
              </div>
            ) : (
              <div className="space-y-2.5">
                {(stats.urgentApprovals || []).map((item) => (
                  <div
                    key={item.id}
                    onClick={() => onNavigateSubView('claims')}
                    className="p-2.5 rounded-lg border border-slate-100 hover:border-indigo-200 bg-slate-50/60 hover:bg-indigo-50/20 cursor-pointer transition-all"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-800 truncate">{item.title}</span>
                      <span className="text-xs font-bold text-indigo-700">Rs. {(item.amount ?? 0).toLocaleString()}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1">
                      <span>{item.employeeName}</span>
                      <span className="flex items-center gap-1 font-mono text-[10px]">
                        <Clock className="w-3 h-3" />
                        {formatDate(item.date)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100">
            <button
              onClick={() => onNavigateSubView('approvals')}
              className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium rounded-lg transition-colors flex items-center justify-center gap-1.5"
            >
              <span>Open Approval Triage Center</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Recent Claims Ledger */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5">
        <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-bold text-slate-800">Recent Employee Claims & Reimbursements</h3>
            <p className="text-xs text-slate-500">Live feed across Medical, Travel, Mobile, and Welfare benefits</p>
          </div>
          <button
            onClick={() => onNavigateSubView('claims')}
            className="text-xs font-medium text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
          >
            <span>Full Claims Register</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 font-semibold uppercase text-[10px] tracking-wider border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3">Ref #</th>
                <th className="py-2.5 px-3">Employee</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3">Claim Date</th>
                <th className="py-2.5 px-3 text-right">Claimed Amount</th>
                <th className="py-2.5 px-3 text-right">Approved Amount</th>
                <th className="py-2.5 px-3">Payment Method</th>
                <th className="py-2.5 px-3 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(stats.recentClaims || []).map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-2.5 px-3 font-mono font-medium text-indigo-600">{c.claimReference}</td>
                  <td className="py-2.5 px-3">
                    <div className="font-medium text-slate-800">{c.employeeName}</div>
                    <div className="text-[10px] text-slate-400 font-mono">{c.employeeCode} • {c.departmentName}</div>
                  </td>
                  <td className="py-2.5 px-3">
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[10px]">
                      {c.categoryCode}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600">{formatDate(c.claimDate)}</td>
                  <td className="py-2.5 px-3 text-right font-semibold text-slate-800">
                    Rs. {(c.claimedAmount ?? 0).toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3 text-right font-semibold text-emerald-700">
                    Rs. {(c.approvedAmount ?? 0).toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 text-[11px]">
                    {c.paymentMethod.replace(/_/g, ' ')}
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        c.status === 'APPROVED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : c.status === 'REJECTED'
                          ? 'bg-red-100 text-red-800'
                          : c.status === 'PAYROLL_POSTED'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {formatStatusLabel(c.status)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
