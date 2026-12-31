import React, { useState, useEffect } from 'react';
import {
  CreditCard,
  TrendingUp,
  DollarSign,
  AlertTriangle,
  Clock,
  Play,
  CheckCircle2,
  Calendar,
  Layers,
  ArrowRight,
  ShieldAlert,
  Percent,
  Lock,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { PayrollSubView } from '../../types/payroll.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface PayrollDashboardProps {
  onNavigateSubView: (subView: PayrollSubView) => void;
}

export const PayrollDashboard: React.FC<PayrollDashboardProps> = ({ onNavigateSubView }) => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [processing, setProcessing] = useState(false);
  const [processResult, setProcessResult] = useState<string | null>(null);

  const fetchStats = async () => {
    try {
      setLoading(true);
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const res = await authFetch(`/api/payroll/dashboard-stats${compParam}`);
      if (res.ok) {
        setData(await res.json());
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, [selectedCompany]);

  const handleQuickRun = async () => {
    if (!data?.period?.id) return;
    try {
      setProcessing(true);
      setProcessResult(null);
      const res = await authFetch('/api/payroll/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payrollPeriodId: data.period.id }),
      });
      if (res.ok) {
        const json = await res.json();
        setProcessResult(json.message);
        fetchStats();
      } else {
        const err = await res.json();
        setProcessResult(`Error: ${err.error || 'Failed to process'}`);
      }
    } catch (err: any) {
      setProcessResult(`Error: ${err.message}`);
    } finally {
      setProcessing(false);
    }
  };

  const metrics = data?.metrics || {
    employeeCount: 0,
    grossPayroll: 0,
    totalDeductions: 0,
    netPayroll: 0,
    overtimeCost: 0,
    lwpDeductions: 0,
    taxDeductions: 0,
    eobiTotal: 0,
    pessiTotal: 0,
    pendingApprovals: 0,
    exceptionsCount: 0,
  };

  const period = data?.period;

  return (
    <div className="space-y-6">
      {/* Active Period Header Banner */}
      <div className="bg-linear-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-2xl p-6 text-white shadow-md relative overflow-hidden border border-slate-800">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-[10px] uppercase tracking-wider bg-indigo-500/20 text-indigo-300 font-bold px-2 py-0.5 rounded border border-indigo-500/30">
                Core Payroll Engine
              </span>
              {period && (
                <span
                  className={`text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded border ${
                    period.status === 'FINALIZED'
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                      : period.status === 'APPROVED'
                      ? 'bg-blue-500/20 text-blue-300 border-blue-500/30'
                      : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                  }`}
                >
                  Status: {formatStatusLabel(period.status)}
                </span>
              )}
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
              <CreditCard className="w-6 h-6 text-indigo-400" />
              <span>{period ? period.periodName : 'No Active Payroll Period'}</span>
            </h2>
            <p className="mt-1 text-xs text-slate-300 max-w-xl">
              {period
                ? `Payroll cycle for ${period.salaryMonth} (Dates: ${formatDate(period.startDate)} to ${formatDate(period.endDate)}). Integrated with Attendance and Leave records.`
                : 'Create a new monthly payroll period to begin batch compensation calculations.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {period && period.status !== 'FINALIZED' && period.status !== 'PAID' && (
              <button
                onClick={handleQuickRun}
                disabled={processing}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center gap-2 transition-all cursor-pointer"
              >
                <Play className={`w-3.5 h-3.5 ${processing ? 'animate-spin' : ''}`} />
                <span>{processing ? 'Calculating...' : 'Run Payroll Engine'}</span>
              </button>
            )}

            <button
              onClick={() => onNavigateSubView('review')}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold border border-slate-700 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <span>Review Breakdown</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {processResult && (
          <div className="mt-4 p-3 bg-indigo-900/60 border border-indigo-700 rounded-xl text-xs text-indigo-200">
            {processResult}
          </div>
        )}
      </div>

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Gross Payroll */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:border-indigo-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Gross Payroll</span>
            <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold font-mono text-slate-900">
              Rs. {Number(metrics.grossPayroll).toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </span>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {metrics.employeeCount} employee(s) calculated
            </p>
          </div>
        </div>

        {/* Total Deductions */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:border-rose-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Total Deductions</span>
            <div className="p-2 bg-rose-50 text-rose-600 rounded-xl">
              <Percent className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold font-mono text-rose-600">
              Rs. {Number(metrics.totalDeductions).toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </span>
            <p className="text-[11px] text-slate-400 mt-0.5">Taxes, statutory & attendance</p>
          </div>
        </div>

        {/* Net Payroll Disbursable */}
        <div className="bg-white p-5 rounded-2xl border border-emerald-200 shadow-2xs bg-emerald-50/20 hover:border-emerald-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-800">Net Disbursable Pay</span>
            <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold font-mono text-emerald-700">
              Rs. {Number(metrics.netPayroll).toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </span>
            <p className="text-[11px] text-emerald-600/80 mt-0.5">Bank transfer total payable</p>
          </div>
        </div>

        {/* Exceptions & Alerts */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:border-amber-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Exceptions / Variances</span>
            <div className={`p-2 rounded-xl ${metrics.exceptionsCount > 0 ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-500'}`}>
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <span className={`text-2xl font-bold font-mono ${metrics.exceptionsCount > 0 ? 'text-amber-600' : 'text-slate-900'}`}>
              {metrics.exceptionsCount}
            </span>
            <p className="text-[11px] text-slate-400 mt-0.5">Flags requiring manual review</p>
          </div>
        </div>
      </div>

      {/* Secondary Cost Breakdown Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Attendance & Leave Impact */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-blue-50 text-blue-600 rounded-lg">
              <Clock className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">Attendance & Leave Impact</h3>
          </div>
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between py-2 border-b border-slate-100">
              <span className="text-slate-600">Overtime Expense</span>
              <span className="font-mono font-bold text-slate-900">
                Rs. {Number(metrics.overtimeCost).toLocaleString()}
              </span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-slate-100">
              <span className="text-slate-600">Leave Without Pay (LWP)</span>
              <span className="font-mono font-bold text-rose-600">
                - Rs. {Number(metrics.lwpDeductions).toLocaleString()}
              </span>
            </div>
            <div className="flex items-center justify-between py-2">
              <span className="text-slate-600">Attendance / Late Penalties</span>
              <span className="font-mono font-bold text-slate-900">Configured Rules</span>
            </div>
          </div>
          <button
            onClick={() => onNavigateSubView('overtime')}
            className="w-full py-2 bg-slate-50 hover:bg-slate-100 text-indigo-600 rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-1 cursor-pointer"
          >
            <span>View Overtime & Deductions</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Statutory Contributions */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-purple-50 text-purple-600 rounded-lg">
              <ShieldAlert className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">Statutory & Tax Withholding</h3>
          </div>
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between py-2 border-b border-slate-100">
              <span className="text-slate-600">Income Tax (FBR Salaried)</span>
              <span className="font-mono font-bold text-slate-900">
                Rs. {Number(metrics.taxDeductions).toLocaleString()}
              </span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-slate-100">
              <span className="text-slate-600">EOBI (Emp + Employer)</span>
              <span className="font-mono font-bold text-slate-900">
                Rs. {Number(metrics.eobiTotal).toLocaleString()}
              </span>
            </div>
            <div className="flex items-center justify-between py-2">
              <span className="text-slate-600">Social Security (PESSI 6%)</span>
              <span className="font-mono font-bold text-slate-900">
                Rs. {Number(metrics.pessiTotal).toLocaleString()}
              </span>
            </div>
          </div>
          <button
            onClick={() => onNavigateSubView('tax')}
            className="w-full py-2 bg-slate-50 hover:bg-slate-100 text-purple-600 rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-1 cursor-pointer"
          >
            <span>Configure Tax Slabs</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Workflow & Finalization */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-emerald-50 text-emerald-700 rounded-lg">
              <Lock className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">Workflow & Finalization</h3>
          </div>
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between py-2 border-b border-slate-100">
              <span className="text-slate-600">Pending Workflow Inputs</span>
              <span className="font-mono font-bold text-slate-900">
                {metrics.pendingApprovals} item(s)
              </span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-slate-100">
              <span className="text-slate-600">Salary Slips Generated</span>
              <span className="font-mono font-bold text-slate-900">
                {period?.status === 'FINALIZED' ? `${metrics.employeeCount} Slips Ready` : 'Pending Finalization'}
              </span>
            </div>
            <div className="flex items-center justify-between py-2">
              <span className="text-slate-600">Bank Transfer Advice</span>
              <span className="font-mono font-bold text-slate-900">Available</span>
            </div>
          </div>
          <button
            onClick={() => onNavigateSubView('final')}
            className="w-full py-2 bg-slate-50 hover:bg-slate-100 text-emerald-700 rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-1 cursor-pointer"
          >
            <span>Finalize / Disburse Cycle</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
