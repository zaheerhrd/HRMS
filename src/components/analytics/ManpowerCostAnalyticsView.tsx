import React from 'react';
import {
  DollarSign,
  TrendingUp,
  FileSpreadsheet,
  RefreshCw,
  Building2,
  PieChart,
  CheckCircle2,
  Shield,
  Layers,
} from 'lucide-react';
import { ManpowerCostData } from '../../types/analytics';

interface ManpowerCostAnalyticsViewProps {
  data: ManpowerCostData | null;
  loading: boolean;
  onRefresh: () => void;
  onExport: () => void;
}

export const ManpowerCostAnalyticsView: React.FC<ManpowerCostAnalyticsViewProps> = ({
  data,
  loading,
  onRefresh,
  onExport,
}) => {
  if (loading || !data) {
    return (
      <div className="flex flex-col items-center justify-center p-16 text-slate-500">
        <RefreshCw className="w-8 h-8 animate-spin text-blue-600 mb-3" />
        <p className="text-sm font-medium">Computing manpower cost figures from payroll records...</p>
      </div>
    );
  }

  const isUnfinalized = /not calculated|no payroll/i.test(data.periodLabel || '');
  const isDraft = /draft/i.test(data.periodLabel || '');

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Comprehensive Manpower Cost Dashboard</h2>
          <p className="text-xs text-slate-500">
            Authoritative financial cost analysis combining calculated payroll compensation and employer-funded benefits.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span
            className={`text-xs px-2.5 py-1 rounded font-medium border whitespace-nowrap ${
              isUnfinalized
                ? 'bg-amber-50 text-amber-800 border-amber-200'
                : isDraft
                ? 'bg-blue-50 text-blue-800 border-blue-200'
                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
            }`}
          >
            {data.periodLabel}
          </span>
          <button
            onClick={onRefresh}
            className="p-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 transition-colors shrink-0"
            title="Recalculate Cost"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onExport}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-medium transition-colors shadow-sm whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export Cost Statement
          </button>
        </div>
      </div>

      {/* Top Level Financial Summary */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">Gross Salary Payroll</span>
          <div className="text-2xl font-bold text-slate-900 mt-1">
            PKR {data.totalGrossSalary.toLocaleString()}
          </div>
          <div className="text-xs text-slate-500 mt-1">Contractual gross earnings</div>
        </div>

        <div className="bg-emerald-50 p-5 rounded-xl border border-emerald-200 shadow-sm">
          <span className="text-xs font-medium text-emerald-800 uppercase tracking-wider">Total Manpower Cost</span>
          <div className="text-2xl font-bold text-emerald-900 mt-1">
            PKR {data.totalEmployerManpowerCost.toLocaleString()}
          </div>
          <div className="text-xs text-emerald-700 mt-1">Gross + Statutory + Benefits</div>
        </div>

        <div className="bg-blue-50 p-5 rounded-xl border border-blue-200 shadow-sm">
          <span className="text-xs font-medium text-blue-800 uppercase tracking-wider">Net Salary Disbursed</span>
          <div className="text-2xl font-bold text-blue-900 mt-1">
            PKR {data.totalNetSalaryPayable.toLocaleString()}
          </div>
          <div className="text-xs text-blue-700 mt-1">After tax & loan deductions</div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">Cost Per Employee</span>
          <div className="text-2xl font-bold text-slate-900 mt-1">
            PKR {data.averageCostPerEmployee.toLocaleString()}
          </div>
          <div className="text-xs text-slate-500 mt-1">Across {data.totalEmployeeCount} employees</div>
        </div>
      </div>

      {/* Reconciliation Statement */}
      <div className="bg-gradient-to-r from-slate-900 to-slate-800 text-white p-5 rounded-xl shadow-sm">
        <h3 className="font-bold text-sm mb-3 flex items-center gap-2">
          <Layers className="w-4 h-4 text-emerald-400" />
          Authoritative Manpower Cost Reconciliation Statement
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
          <div className="p-3 bg-white/5 rounded-lg border border-white/10">
            <span className="text-slate-400 block">1. Gross Salary Earnings</span>
            <span className="text-base font-bold text-white mt-1 block">
              PKR {data.reconciliation.grossPayroll.toLocaleString()}
            </span>
            <span className="text-[11px] text-slate-400">Authoritative payroll result</span>
          </div>

          <div className="p-3 bg-white/5 rounded-lg border border-white/10">
            <span className="text-slate-400 block">2. Employer Contributions</span>
            <span className="text-base font-bold text-emerald-300 mt-1 block">
              + PKR {data.totalEmployerContributions.toLocaleString()}
            </span>
            <span className="text-[11px] text-slate-400">EOBI, PESSI, PF & Insurance</span>
          </div>

          <div className="p-3 bg-white/5 rounded-lg border border-white/10">
            <span className="text-slate-400 block">3. Fuel & Travel Allocations</span>
            <span className="text-base font-bold text-blue-300 mt-1 block">
              + PKR {data.totalFuelAllowance.toLocaleString()}
            </span>
            <span className="text-[11px] text-slate-400">Approved fuel calculations</span>
          </div>

          <div className="p-3 bg-emerald-500/20 rounded-lg border border-emerald-500/30">
            <span className="text-emerald-300 block font-semibold">Total Company Cost</span>
            <span className="text-lg font-bold text-emerald-200 mt-1 block">
              = PKR {data.reconciliation.equalsTotalManpowerCost.toLocaleString()}
            </span>
            <span className="text-[11px] text-emerald-300">Complete institutional exposure</span>
          </div>
        </div>
      </div>

      {/* Breakdown of Key Cost Components & Department Wise Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Cost Components Breakdown */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <h3 className="font-semibold text-sm text-slate-900 pb-3 border-b border-slate-100 mb-3 flex items-center gap-2">
            <PieChart className="w-4 h-4 text-blue-600" />
            Detailed Manpower Cost Components
          </h3>
          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between py-1 border-b border-slate-50">
              <span className="text-slate-600">Basic Salary</span>
              <span className="font-medium text-slate-900">PKR {data.totalBasicSalary.toLocaleString()}</span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-slate-50">
              <span className="text-slate-600">House Rent & Utility Allowances</span>
              <span className="font-medium text-slate-900">PKR {data.totalAllowances.toLocaleString()}</span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-slate-50">
              <span className="text-slate-600">Fuel Allowance (Calculated & Approved)</span>
              <span className="font-medium text-slate-900">PKR {data.totalFuelAllowance.toLocaleString()}</span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-slate-50">
              <span className="text-slate-600">Plant Overtime Compensation</span>
              <span className="font-medium text-slate-900">PKR {data.totalOvertimePayment.toLocaleString()}</span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-slate-50">
              <span className="text-slate-600">Employer EOBI Monthly Contribution (5%)</span>
              <span className="font-medium text-emerald-700">PKR {data.totalEmployerEOBI.toLocaleString()}</span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-slate-50">
              <span className="text-slate-600">Employer Social Security / PESSI (6%)</span>
              <span className="font-medium text-emerald-700">PKR {data.totalEmployerSocialSecurity.toLocaleString()}</span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-slate-50">
              <span className="text-slate-600">Employer Provident Fund Matching</span>
              <span className="font-medium text-emerald-700">PKR {data.totalEmployerProvidentFund.toLocaleString()}</span>
            </div>
            <div className="flex items-center justify-between py-1">
              <span className="text-slate-600">Group Health & Life Insurance Premium</span>
              <span className="font-medium text-emerald-700">PKR {data.totalInsuranceCost.toLocaleString()}</span>
            </div>
          </div>
        </div>

        {/* Department-wise Cost Breakdown Table */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <h3 className="font-semibold text-sm text-slate-900 pb-3 border-b border-slate-100 mb-3 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-emerald-600" />
            Department Manpower Cost Allocation
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                  <th className="py-2.5 px-3 whitespace-nowrap">Department</th>
                  <th className="py-2.5 px-2 text-right whitespace-nowrap">Headcount</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Gross Cost</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Total Cost</th>
                  <th className="py-2.5 px-2 text-right whitespace-nowrap">Share %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.byDepartmentCost.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 px-3 text-center text-slate-400">
                      No payroll has been calculated or finalized yet.
                    </td>
                  </tr>
                ) : (
                  data.byDepartmentCost.map((dept, index) => (
                    <tr key={dept.departmentId ? `${dept.departmentId}-${index}` : `${dept.departmentName || 'dept'}-${index}`} className="hover:bg-slate-50/50">
                      <td className="py-2.5 px-3 font-medium text-slate-800 whitespace-nowrap">{dept.departmentName}</td>
                      <td className="py-2.5 px-2 text-right text-slate-600 tabular-nums whitespace-nowrap">{dept.employeeCount}</td>
                      <td className="py-2.5 px-3 text-right text-slate-700 tabular-nums whitespace-nowrap">{dept.grossSalary.toLocaleString()}</td>
                      <td className="py-2.5 px-3 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                        {dept.employerCost.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-2 text-right font-semibold text-blue-600 tabular-nums whitespace-nowrap">{dept.costSharePercentage}%</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
