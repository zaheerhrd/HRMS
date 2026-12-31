import React, { useState } from 'react';
import {
  TrendingUp,
  Award,
  Search,
  Filter,
  Layers,
  CheckCircle2,
  AlertCircle,
  Users,
  Target,
  Factory,
  DollarSign,
  ArrowRight,
} from 'lucide-react';
import { IncentiveScheme, EmployeeIncentiveResult } from '../../types/benefit';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface IncentiveSchemesViewProps {
  schemes: IncentiveScheme[];
  results: EmployeeIncentiveResult[];
  loading: boolean;
  onRefresh: () => void;
}

export const IncentiveSchemesView: React.FC<IncentiveSchemesViewProps> = ({
  schemes,
  results,
  loading,
  onRefresh,
}) => {
  const [activeTab, setActiveTab] = useState<'schemes' | 'results'>('schemes');
  const [searchTerm, setSearchTerm] = useState('');

  const totalIncentivePaid = results.reduce(
    (acc, r) => acc + (r.calculatedIncentiveAmount || 0),
    0
  );

  const filteredResults = results.filter((r) => {
    return (
      r.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.employeeCode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.schemeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.payrollMonth?.toLowerCase().includes(searchTerm.toLowerCase())
    );
  });

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Active Incentive Schemes</p>
            <p className="text-2xl font-bold text-slate-800 mt-1">{schemes.length}</p>
            <p className="text-2xs text-slate-400 mt-0.5">Moulding, Yield & Sales Tiers</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
            <Factory className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Total Incentive Distributed</p>
            <p className="text-xl font-bold text-emerald-600 mt-1">
              Rs. {totalIncentivePaid.toLocaleString()}
            </p>
            <p className="text-2xs text-slate-400 mt-0.5">Credited to monthly salary batches</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
            <DollarSign className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Average Output Achievement</p>
            <p className="text-2xl font-bold text-indigo-600 mt-1">104.2%</p>
            <p className="text-2xs text-slate-400 mt-0.5">Plant-wide performance vs target</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
            <Target className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Tab Switcher */}
      <div className="flex border-b border-slate-200 bg-white px-4 pt-2 rounded-t-xl">
        <button
          onClick={() => setActiveTab('schemes')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 -mb-px transition-colors flex items-center gap-2 ${
            activeTab === 'schemes'
              ? 'border-emerald-600 text-emerald-600'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <Factory className="w-3.5 h-3.5" />
          <span>Incentive Schemes & Rules</span>
          <span className="ml-1 px-1.5 py-0.2 rounded-full text-2xs bg-emerald-50 text-emerald-700 font-bold">
            {schemes.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('results')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 -mb-px transition-colors flex items-center gap-2 ${
            activeTab === 'results'
              ? 'border-emerald-600 text-emerald-600'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <Award className="w-3.5 h-3.5" />
          <span>Monthly Employee Achievements</span>
          <span className="ml-1 px-1.5 py-0.2 rounded-full text-2xs bg-slate-100 text-slate-600 font-bold">
            {results.length}
          </span>
        </button>
      </div>

      {/* Tab 1: Schemes */}
      {activeTab === 'schemes' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {schemes.map((s) => (
            <div
              key={s.id}
              className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between space-y-4 hover:border-emerald-300 transition-colors"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="px-2 py-0.5 rounded text-2xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    {s.schemeType}
                  </span>
                  <span className="px-2 py-0.5 rounded text-2xs font-semibold bg-slate-100 text-slate-700">
                    {s.frequency}
                  </span>
                </div>
                <h4 className="font-bold text-sm text-slate-800 mt-2">{s.schemeName}</h4>
                <p className="text-2xs font-mono text-slate-400">{s.schemeCode}</p>
                <p className="text-xs text-slate-600 mt-2">{s.description}</p>
              </div>

              <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span className="text-2xs text-slate-500">Metric Tracked:</span>
                  <span className="font-semibold text-slate-800">{s.metricName}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span className="text-2xs text-slate-500">Base Target:</span>
                  <span className="font-semibold text-slate-800">
                    {s.baseTargetValue} {s.unitOfMeasure}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span className="text-2xs text-slate-500">Reward Rate:</span>
                  <span className="font-bold text-emerald-600">
                    Rs. {s.rewardRatePerUnit} / {s.unitOfMeasure}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-2xs">
                <span className="text-slate-400">Department: {s.departmentName || 'Plant Operations'}</span>
                <span className="font-semibold text-emerald-600">Active</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tab 2: Monthly Results */}
      {activeTab === 'results' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
            <div className="relative flex-1 w-full max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search by employee, scheme, or month..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-xs focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div className="text-xs text-slate-500 font-medium">
              Incentives post to monthly payroll as Earning Component
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-2xs uppercase tracking-wider font-semibold">
                    <th className="py-3 px-4">Employee</th>
                    <th className="py-3 px-4">Scheme</th>
                    <th className="py-3 px-4">Month</th>
                    <th className="py-3 px-4 text-right">Target</th>
                    <th className="py-3 px-4 text-right">Actual Achieved</th>
                    <th className="py-3 px-4 text-center">Achievement %</th>
                    <th className="py-3 px-4 text-right">Incentive Earned</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredResults.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400">
                        No monthly incentive results recorded.
                      </td>
                    </tr>
                  ) : (
                    filteredResults.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-800">{r.employeeName}</div>
                          <div className="text-2xs text-slate-500">{r.employeeCode}</div>
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-800">
                          {r.schemeName}
                        </td>
                        <td className="py-3 px-4 text-slate-600">{r.payrollMonth}</td>
                        <td className="py-3 px-4 text-right font-medium text-slate-600">
                          {r.targetValue.toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-slate-800">
                          {r.actualValue.toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-2xs font-bold ${
                              (r.achievementPercentage ?? r.achievementPercent ?? 0) >= 100
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}
                          >
                            {r.achievementPercentage ?? r.achievementPercent ?? 0}%
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-emerald-600">
                          Rs. {(r.calculatedIncentiveAmount ?? r.calculatedIncentive ?? 0).toLocaleString()}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-2xs font-semibold border ${
                              r.status === 'POSTED_TO_PAYROLL'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-blue-50 text-blue-700 border-blue-200'
                            }`}
                          >
                            {formatStatusLabel(r.status)}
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
      )}
    </div>
  );
};
