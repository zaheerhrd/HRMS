import React, { useState } from 'react';
import {
  Award,
  Calculator,
  Search,
  Plus,
  DollarSign,
  Calendar,
  AlertCircle,
  FileText,
  ShieldCheck,
  TrendingUp,
  Download,
  Info,
} from 'lucide-react';
import { GratuityCalculation, GratuityPolicy } from '../../types/benefit';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface GratuityManagementViewProps {
  policies: GratuityPolicy[];
  calculations: GratuityCalculation[];
  loading: boolean;
  onOpenCalculator: () => void;
  onRefresh: () => void;
}

export const GratuityManagementView: React.FC<GratuityManagementViewProps> = ({
  policies,
  calculations,
  loading,
  onOpenCalculator,
  onRefresh,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const filtered = calculations.filter((c) => {
    const matchesSearch =
      c.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.employeeCode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.departmentName?.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus = statusFilter === 'ALL' || c.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const totalAccruedLiability = calculations.reduce(
    (acc, c) => acc + (c.estimatedGratuityAmount || 0),
    0
  );
  const totalEmployeesWithAccrual = calculations.length;
  const activePolicy = policies[0];

  return (
    <div className="space-y-6">
      {/* Top Legal Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-purple-950 to-indigo-950 text-white p-6 rounded-2xl shadow-md flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-2xs font-semibold bg-purple-500/30 text-purple-200 border border-purple-400/30">
            <Award className="w-3.5 h-3.5 text-purple-300" />
            <span>Standing Orders Ordinance 1968 Statutory Gratuity</span>
          </div>
          <h2 className="text-xl font-bold tracking-tight">
            Statutory Gratuity & Separation Settlement Liability
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            Pakistan labor law mandates 30 days basic wages for each completed year of service (minimum 1 year requirement) for non-PF workers or approved supplementary gratuity schemes. Actuarial balance liability is calculated monthly and accrued in financial reserves.
          </p>
        </div>

        <button
          onClick={onOpenCalculator}
          className="px-4 py-2.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold rounded-xl shadow-sm transition-all flex items-center gap-2 whitespace-nowrap"
        >
          <Calculator className="w-4 h-4" />
          <span>Gratuity Simulator & Calculator</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Total Accrued Gratuity Liability</p>
            <p className="text-2xl font-bold text-purple-700 mt-1">
              Rs. {totalAccruedLiability.toLocaleString()}
            </p>
            <p className="text-2xs text-slate-400 mt-0.5">30-Day Basic Wage Actuarial Pool</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-purple-50 border border-purple-200 flex items-center justify-center text-purple-600">
            <Award className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Vested Employees</p>
            <p className="text-2xl font-bold text-slate-800 mt-1">{totalEmployeesWithAccrual}</p>
            <p className="text-2xs text-slate-400 mt-0.5">With service &gt; 12 months</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Statutory Tax Exemption</p>
            <p className="text-xl font-bold text-emerald-600 mt-1">Rs. 200,000 / Cap</p>
            <p className="text-2xs text-slate-400 mt-0.5">Clause 13, 2nd Sched. ITO 2001</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
            <Info className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Control Bar & Filter */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search employee, department, code..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-xs focus:outline-hidden focus:ring-2 focus:ring-purple-500"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-purple-500"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACCRUED_LIABILITY">Accrued Liability</option>
            <option value="APPROVED_ENTITLEMENT">Approved Entitlement</option>
            <option value="SETTLED">Settled in Final Payment</option>
          </select>
        </div>
      </div>

      {/* Accruals Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-2xs uppercase tracking-wider font-semibold">
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Joining Date</th>
                <th className="py-3 px-4">Tenure (Service)</th>
                <th className="py-3 px-4 text-right">Last Drawn Basic</th>
                <th className="py-3 px-4 text-center">Days / Year</th>
                <th className="py-3 px-4 text-right">Accrued Liability</th>
                <th className="py-3 px-4 text-right">Tax Exempt Portion</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No gratuity calculation records found.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-800">{item.employeeName}</div>
                      <div className="text-2xs text-slate-500">
                        {item.employeeCode} • {item.departmentName || 'General'}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{formatDate(item.joiningDate)}</td>
                    <td className="py-3 px-4">
                      <span className="font-semibold text-slate-800">
                        {item.completedYears} yrs, {item.fractionalMonths} mos
                      </span>
                      <div className="text-2xs text-slate-400">
                        Total Days: {item.totalServiceDays}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-medium text-slate-700">
                      Rs. {item.lastDrawnBasicSalary.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="inline-block px-2 py-0.5 rounded text-2xs font-semibold bg-purple-50 text-purple-700 border border-purple-200">
                        30 Days
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-purple-700">
                      Rs. {item.estimatedGratuityAmount.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right font-medium text-emerald-600">
                      Rs. {(item.taxExemptPortion || 0).toLocaleString()}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-2xs font-semibold border ${
                          item.status === 'SETTLED'
                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : 'bg-purple-50 text-purple-700 border-purple-200'
                        }`}
                      >
                        {formatStatusLabel(item.status)}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
