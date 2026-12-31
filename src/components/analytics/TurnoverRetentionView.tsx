import React from 'react';
import {
  TrendingDown,
  Users,
  Building2,
  FileSpreadsheet,
  RefreshCw,
  Info,
  Clock,
  PieChart,
} from 'lucide-react';
import { TurnoverAnalyticsSummary } from '../../types/analytics';

interface TurnoverRetentionViewProps {
  data: TurnoverAnalyticsSummary | null;
  loading: boolean;
  onRefresh: () => void;
  onExport: () => void;
}

export const TurnoverRetentionView: React.FC<TurnoverRetentionViewProps> = ({
  data,
  loading,
  onRefresh,
  onExport,
}) => {
  if (loading || !data) {
    return (
      <div className="flex flex-col items-center justify-center p-16 text-slate-500">
        <RefreshCw className="w-8 h-8 animate-spin text-blue-600 mb-3" />
        <p className="text-sm font-medium">Computing employee turnover from separation ledgers...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Employee Turnover & Retention Analytics</h2>
          <p className="text-xs text-slate-500">
            Separation analytics, voluntary vs involuntary attrition, tenure vulnerability, and exit reasons.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={onRefresh}
            className="p-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 transition-colors"
            title="Refresh"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onExport}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-medium transition-colors shadow-sm"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export Turnover Report
          </button>
        </div>
      </div>

      {/* Formula & Policy Benchmark Banner */}
      <div className="bg-blue-50/70 border border-blue-200/80 p-4 rounded-xl text-xs flex items-start gap-3">
        <Info className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
        <div>
          <span className="font-semibold text-blue-900">Standard Turnover Calculation Methodology:</span>
          <p className="text-blue-800 mt-0.5 font-mono text-[11px]">
            Employee Turnover Rate = (Number of Separations During Period ÷ Average Headcount During Period) × 100
          </p>
          <p className="text-blue-700 text-[11px] mt-1">
            Where Average Headcount = (Opening Headcount + Closing Headcount) ÷ 2. Internal transfers between departments or plants do not count as company separations. Target corporate threshold: &le; 5.00%.
          </p>
        </div>
      </div>

      {/* Key Metric Tiles */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <span className="text-xs font-medium text-slate-500">Opening Headcount</span>
          <div className="text-2xl font-bold text-slate-900 mt-1">{data.openingHeadcount}</div>
          <div className="text-xs text-slate-500 mt-0.5">Start of period</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <span className="text-xs font-medium text-emerald-600">New Joiners</span>
          <div className="text-2xl font-bold text-emerald-700 mt-1">+{data.newJoiners}</div>
          <div className="text-xs text-emerald-600 mt-0.5">Workforce intake</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <span className="text-xs font-medium text-rose-600">Total Separations</span>
          <div className="text-2xl font-bold text-rose-700 mt-1">-{data.totalSeparations}</div>
          <div className="text-xs text-rose-600 mt-0.5">Finalized exits</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <span className="text-xs font-medium text-slate-500">Closing Headcount</span>
          <div className="text-2xl font-bold text-slate-900 mt-1">{data.closingHeadcount}</div>
          <div className="text-xs text-slate-500 mt-0.5">End of period</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <span className="text-xs font-medium text-slate-500">Average Headcount</span>
          <div className="text-2xl font-bold text-slate-900 mt-1">{data.averageHeadcount}</div>
          <div className="text-xs text-slate-500 mt-0.5">(Opening + Closing) / 2</div>
        </div>

        <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-200 shadow-sm">
          <span className="text-xs font-medium text-emerald-800">Turnover Rate</span>
          <div className="text-2xl font-bold text-emerald-900 mt-1">{data.turnoverRate}%</div>
          <div className="text-xs font-semibold text-emerald-700 mt-0.5">
            {data.turnoverRate <= 5.0 ? 'On Target' : 'Exceeds Tolerance'}
          </div>
        </div>
      </div>

      {/* Separation Types Breakdown & Department Turnover Table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Separation Classification */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <h3 className="font-semibold text-sm text-slate-900 pb-3 border-b border-slate-100 mb-3 flex items-center gap-2">
            <PieChart className="w-4 h-4 text-rose-600" />
            Separation Event Classification
          </h3>
          <div className="space-y-3 text-xs">
            <div className="p-3 bg-slate-50 rounded-lg flex items-center justify-between">
              <div>
                <span className="font-semibold text-slate-800">Voluntary Resignations</span>
                <p className="text-[11px] text-slate-500">Self-initiated employee departures</p>
              </div>
              <span className="text-base font-bold text-slate-900">{data.voluntaryResignations}</span>
            </div>

            <div className="p-3 bg-slate-50 rounded-lg flex items-center justify-between">
              <div>
                <span className="font-semibold text-slate-800">Involuntary Terminations & Dismissals</span>
                <p className="text-[11px] text-slate-500">Disciplinary or performance based</p>
              </div>
              <span className="text-base font-bold text-slate-900">{data.terminations}</span>
            </div>

            <div className="p-3 bg-slate-50 rounded-lg flex items-center justify-between">
              <div>
                <span className="font-semibold text-slate-800">Retirements (Superannuation)</span>
                <p className="text-[11px] text-slate-500">Employees reaching 60 years age</p>
              </div>
              <span className="text-base font-bold text-slate-900">{data.retirements}</span>
            </div>

            <div className="p-3 bg-slate-50 rounded-lg flex items-center justify-between">
              <div>
                <span className="font-semibold text-slate-800">Contract Expiries</span>
                <p className="text-[11px] text-slate-500">Fixed-term contract completions</p>
              </div>
              <span className="text-base font-bold text-slate-900">{data.contractExpiries}</span>
            </div>
          </div>
        </div>

        {/* Department Turnover Table */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <h3 className="font-semibold text-sm text-slate-900 pb-3 border-b border-slate-100 mb-3 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-blue-600" />
            Department-wise Turnover Rates
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                  <th className="py-2.5 px-3">Department</th>
                  <th className="py-2.5 px-3 text-right">Headcount</th>
                  <th className="py-2.5 px-3 text-right">Separations</th>
                  <th className="py-2.5 px-3 text-right">Turnover Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.departmentTurnover.map((d, index) => (
                  <tr key={d.departmentId ? `${d.departmentId}-${index}` : `${d.departmentName || 'dept'}-${index}`} className="hover:bg-slate-50/50">
                    <td className="py-2.5 px-3 font-medium text-slate-800">{d.departmentName}</td>
                    <td className="py-2.5 px-3 text-right text-slate-600">{d.headcount}</td>
                    <td className="py-2.5 px-3 text-right font-medium text-rose-700">{d.separations}</td>
                    <td className="py-2.5 px-3 text-right font-bold text-slate-900">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] ${
                          d.turnoverRate > 5.0 ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {d.turnoverRate}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Tenure at Separation & Reasons for Leaving */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100 mb-3">
            <Clock className="w-4 h-4 text-indigo-600" />
            <h4 className="font-semibold text-xs uppercase tracking-wider text-slate-700">Tenure at Separation</h4>
          </div>
          <div className="space-y-3 text-xs">
            {data.tenureBreakdown.map((t, index) => (
              <div key={`${t.tenureBracket || 'tenure'}-${index}`} className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-slate-700 font-medium">{t.tenureBracket}</span>
                  <span className="font-bold text-slate-900">
                    {t.count} ({t.percentage}%)
                  </span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-1.5">
                  <div
                    className="bg-indigo-600 h-1.5 rounded-full"
                    style={{ width: `${t.percentage}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100 mb-3">
            <Info className="w-4 h-4 text-emerald-600" />
            <h4 className="font-semibold text-xs uppercase tracking-wider text-slate-700">Primary Reasons for Leaving</h4>
          </div>
          <div className="space-y-3 text-xs">
            {data.reasonsBreakdown.map((r, index) => (
              <div key={`${r.reason || 'reason'}-${index}`} className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-slate-700 font-medium">{r.reason}</span>
                  <span className="font-bold text-slate-900">
                    {r.count} ({r.percentage}%)
                  </span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-1.5">
                  <div
                    className="bg-emerald-600 h-1.5 rounded-full"
                    style={{ width: `${r.percentage}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
