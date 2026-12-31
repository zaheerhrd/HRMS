import React, { useState, useEffect } from 'react';
import {
  Banknote,
  DollarSign,
  TrendingUp,
  Clock,
  CheckCircle2,
  AlertCircle,
  FileText,
  CreditCard,
  Building2,
  Users,
  ShieldCheck,
  ChevronRight,
  Plus,
  ArrowRightLeft,
  Calendar,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { LoanDashboardStats, LoanSubView } from '../../types/loan.ts';

interface LoansDashboardProps {
  onNavigateSubView: (view: LoanSubView) => void;
}

export const LoansDashboard: React.FC<LoansDashboardProps> = ({ onNavigateSubView }) => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [stats, setStats] = useState<LoanDashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchStats = async () => {
    if (!selectedCompany) return;
    try {
      setLoading(true);
      const res = await authFetch(`/api/loans/stats?companyId=${selectedCompany.id}`);
      if (res.ok) {
        const data = await res.json();
        setStats(data);
      }
    } catch (err) {
      console.error('Error fetching loan dashboard stats:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, [selectedCompany]);

  return (
    <div className="space-y-6">
      {/* Top Banner / Summary */}
      <div className="bg-linear-to-r from-emerald-900 via-teal-900 to-slate-900 rounded-3xl p-6 sm:p-8 text-white relative overflow-hidden shadow-lg border border-emerald-800/40">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="max-w-2xl space-y-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Employee Loans & Advance Recoveries
            </h1>
            <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
              Centrally governed corporate welfare financing, salary advances, automated payroll deduction schedules, and HR separation exit locks.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              onClick={() => onNavigateSubView('applications')}
              className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl shadow-md transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              New Application
            </button>
            <button
              onClick={() => onNavigateSubView('advances')}
              className="flex items-center gap-2 px-4 py-2.5 bg-slate-800/80 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold rounded-xl transition-all cursor-pointer"
            >
              <CreditCard className="w-4 h-4" />
              Salary Advance
            </button>
          </div>
        </div>
      </div>

      {/* Main KPI Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Active Loans</span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600">
              <Banknote className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-3xl font-extrabold text-slate-900">
              {stats?.totalActiveLoans ?? 0}
            </span>
            <p className="text-[11px] text-emerald-600 font-semibold mt-1">
              PKR {(stats?.totalOutstandingAmount ?? 0).toLocaleString()} outstanding
            </p>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Disbursed</span>
            <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600">
              <DollarSign className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-extrabold text-slate-900">
              PKR {(stats?.totalDisbursedAmount ?? 0).toLocaleString()}
            </span>
            <p className="text-[11px] text-slate-500 mt-1">
              Recovered: PKR {(stats?.totalRecoveredAmount ?? 0).toLocaleString()}
            </p>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Pending Approvals</span>
            <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600">
              <Clock className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-3xl font-extrabold text-slate-900">
              {stats?.pendingApprovalsCount ?? 0}
            </span>
            <p className="text-[11px] text-amber-600 font-medium mt-1">
              Multi-tier workflow queue
            </p>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Salary Advances</span>
            <div className="w-9 h-9 rounded-xl bg-purple-50 border border-purple-100 flex items-center justify-center text-purple-600">
              <CreditCard className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-3xl font-extrabold text-slate-900">
              {stats?.activeSalaryAdvancesCount ?? 0}
            </span>
            <p className="text-[11px] text-purple-600 font-semibold mt-1">
              PKR {(stats?.advancesOutstandingAmount ?? 0).toLocaleString()} due for recovery
            </p>
          </div>
        </div>
      </div>

      {/* Breakdown by Loan Type & Operational Shortcuts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Portfolio by Loan Type */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-6 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Active Portfolio by Loan Scheme</h2>
              <p className="text-xs text-slate-500">Capital exposure by corporate loan category</p>
            </div>
            <button
              onClick={() => onNavigateSubView('types')}
              className="text-xs text-emerald-700 hover:text-emerald-800 font-bold flex items-center gap-1 cursor-pointer"
            >
              Configure Types <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-3">
            {stats?.byLoanType && stats.byLoanType.length > 0 ? (
              stats.byLoanType.map((t) => (
                <div
                  key={t.typeId}
                  className="p-3.5 bg-slate-50 border border-slate-100 rounded-xl flex items-center justify-between"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-emerald-100/60 text-emerald-800 flex items-center justify-center font-bold text-xs">
                      {t.typeName.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <h3 className="text-xs font-bold text-slate-800">{t.typeName}</h3>
                      <span className="text-[11px] text-slate-400">
                        {t.count} active borrower{t.count === 1 ? '' : 's'}
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-mono font-bold text-slate-900">
                      PKR {t.outstanding.toLocaleString()}
                    </div>
                    <span className="text-[10px] text-emerald-600 font-semibold">Active Balance</span>
                  </div>
                </div>
              ))
            ) : (
              <div className="p-8 text-center text-xs text-slate-400">No active schemes recorded.</div>
            )}
          </div>
        </div>

        {/* Quick Actions & Policy Shortcuts */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-2xs space-y-4">
          <h2 className="text-sm font-bold text-slate-900">Operational Gateways</h2>

          <div className="space-y-2">
            {[
              { label: 'Pending Approvals Queue', subView: 'approvals' as LoanSubView, icon: CheckCircle2, color: 'text-amber-600 bg-amber-50' },
              { label: 'Loan Adjustments & Repayments', subView: 'adjustments' as LoanSubView, icon: ArrowRightLeft, color: 'text-teal-600 bg-teal-50' },
              { label: 'Loan Disbursements & Bank Vouchers', subView: 'disbursement' as LoanSubView, icon: DollarSign, color: 'text-blue-600 bg-blue-50' },
              { label: 'Upcoming Payroll Deductions', subView: 'deductions' as LoanSubView, icon: CreditCard, color: 'text-emerald-600 bg-emerald-50' },
              { label: 'Installment Schedules Ledger', subView: 'schedules' as LoanSubView, icon: Calendar, color: 'text-indigo-600 bg-indigo-50' },
              { label: 'Early Settlement & Separation Check', subView: 'settlement' as LoanSubView, icon: ShieldCheck, color: 'text-rose-600 bg-rose-50' },
              { label: 'Corporate Loan Policies', subView: 'policies' as LoanSubView, icon: FileText, color: 'text-slate-600 bg-slate-50' },
            ].map((action, idx) => {
              const Icon = action.icon;
              return (
                <button
                  key={idx}
                  onClick={() => onNavigateSubView(action.subView)}
                  className="w-full flex items-center justify-between p-3 rounded-xl border border-slate-100 hover:border-slate-200 hover:bg-slate-50/80 transition-all text-left cursor-pointer group"
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${action.color}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="text-xs font-semibold text-slate-700 group-hover:text-slate-900">
                      {action.label}
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-600" />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
