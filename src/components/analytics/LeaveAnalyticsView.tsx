import React from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  XCircle,
  Building2,
  FileSpreadsheet,
  RefreshCw,
  Users,
  Info,
  PieChart,
  TrendingUp,
} from 'lucide-react';
import { LeaveAnalyticsSummary } from '../../types/analytics';

interface LeaveAnalyticsViewProps {
  data: LeaveAnalyticsSummary | null;
  loading: boolean;
  onRefresh: () => void;
  onExport: () => void;
}

export const LeaveAnalyticsView: React.FC<LeaveAnalyticsViewProps> = ({
  data,
  loading,
  onRefresh,
  onExport,
}) => {
  if (loading || !data) {
    return (
      <div className="flex flex-col items-center justify-center p-16 text-slate-500">
        <RefreshCw className="w-8 h-8 animate-spin text-blue-600 mb-3" />
        <p className="text-sm font-medium">Aggregating leave applications and entitlement ledgers...</p>
      </div>
    );
  }

  const maxTrendDays = Math.max(...(data.monthlyTrend || []).map((m) => m.daysTaken), 1);

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Leave & Balance Utilization Analytics</h2>
          <p className="text-xs text-slate-500">
            Leave consumption across types and departments, entitlement utilization, LWP impact, and approval pipeline metrics.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={onRefresh}
            className="p-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
            title="Refresh Leave Analytics"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onExport}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-medium transition-colors shadow-sm cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export Leave Report
          </button>
        </div>
      </div>

      {/* Methodology Banner */}
      <div className="bg-blue-50/70 border border-blue-200/80 p-4 rounded-xl text-xs flex items-start gap-3">
        <Info className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
        <div>
          <span className="font-semibold text-blue-900">Leave Utilization & Entitlement Methodology:</span>
          <p className="text-blue-800 mt-0.5 font-mono text-[11px]">
            Leave Utilization Rate = (Total Approved Leave Days Consumed ÷ Total Entitled Leave Pool) × 100
          </p>
          <p className="text-blue-700 text-[11px] mt-1">
            Calculated live from approved leave applications, working-day deductions, and active employee leave entitlement balances.
          </p>
        </div>
      </div>

      {/* Key Metric Tiles */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total Applications</span>
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{data.totalApplications}</div>
          <div className="text-xs text-amber-600 mt-0.5">{data.pendingLeaves} Pending approval</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-emerald-600">Approved Leaves</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">{data.approvedLeaves}</div>
          <div className="text-xs text-emerald-600 mt-0.5">Sanctioned requests</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-blue-600">Leave Days Taken</span>
            <Clock className="w-3.5 h-3.5 text-blue-500" />
          </div>
          <div className="text-2xl font-bold text-blue-700 mt-1">{data.leaveDaysTaken}</div>
          <div className="text-xs text-slate-500 mt-0.5">{data.averageLeaveDaysPerEmployee} avg days / emp</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-indigo-600">Utilization Rate</span>
            <PieChart className="w-3.5 h-3.5 text-indigo-500" />
          </div>
          <div className="text-2xl font-bold text-indigo-700 mt-1">{data.leaveUtilizationRate}%</div>
          <div className="text-xs text-slate-500 mt-0.5">Of entitled quota</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-rose-600">Leave Without Pay</span>
            <XCircle className="w-3.5 h-3.5 text-rose-500" />
          </div>
          <div className="text-2xl font-bold text-rose-700 mt-1">{data.leaveWithoutPayDays}</div>
          <div className="text-xs text-rose-600 mt-0.5">Unpaid leave days</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Rejected / Cancelled</span>
            <XCircle className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className="text-2xl font-bold text-slate-800 mt-1">
            {data.rejectedLeaves + data.cancelledLeaves}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            {data.rejectedLeaves} Rejected · {data.cancelledLeaves} Cancelled
          </div>
        </div>
      </div>

      {/* Leave Type Distribution & Department Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Leave Type Distribution */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <h3 className="font-semibold text-sm text-slate-900 pb-3 border-b border-slate-100 mb-3 flex items-center gap-2">
            <PieChart className="w-4 h-4 text-blue-600" />
            Consumption by Leave Type
          </h3>
          {data.byLeaveType && data.byLeaveType.length > 0 ? (
            <div className="space-y-3 text-xs">
              {data.byLeaveType.map((lt, idx) => (
                <div key={idx} className="p-3 bg-slate-50 rounded-lg border border-slate-100">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-semibold text-slate-800">{lt.leaveTypeName}</span>
                    <span className="font-bold text-blue-700">
                      {lt.daysTaken} days ({lt.percentage}%)
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-600 rounded-full transition-all"
                      style={{ width: `${Math.min(100, Math.max(0, lt.percentage))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500 py-8 text-center">No leave types or approved leave days recorded yet.</p>
          )}
        </div>

        {/* Department Breakdown */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <h3 className="font-semibold text-sm text-slate-900 pb-3 border-b border-slate-100 mb-3 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-indigo-600" />
            Department Leave Consumption & Utilization
          </h3>
          {data.byDepartment && data.byDepartment.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 font-medium">Department</th>
                    <th className="py-2 font-medium text-right">Days Taken</th>
                    <th className="py-2 font-medium text-right">Utilization Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.byDepartment.map((d, idx) => (
                    <tr key={d.departmentId || idx} className="hover:bg-slate-50">
                      <td className="py-2.5 font-medium text-slate-800">{d.departmentName}</td>
                      <td className="py-2.5 text-right font-semibold text-blue-700">{d.daysTaken}</td>
                      <td className="py-2.5 text-right">
                        <span
                          className={`font-semibold ${
                            d.utilizationRate > 75
                              ? 'text-amber-700'
                              : d.utilizationRate > 0
                              ? 'text-emerald-700'
                              : 'text-slate-500'
                          }`}
                        >
                          {d.utilizationRate}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-slate-500 py-8 text-center">No department leave utilization data recorded yet.</p>
          )}
        </div>
      </div>

      {/* Monthly Trend */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <h3 className="font-semibold text-sm text-slate-900 pb-3 border-b border-slate-100 mb-4 flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-emerald-600" />
          6-Month Leave Consumption Trend
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
          {(data.monthlyTrend || []).map((item, idx) => {
            const barPct = Math.round((item.daysTaken / maxTrendDays) * 100);
            return (
              <div key={idx} className="p-3 rounded-lg bg-slate-50 border border-slate-100 flex flex-col justify-between">
                <span className="text-[11px] font-semibold text-slate-500">{item.month}</span>
                <div className="my-2 h-14 flex items-end">
                  <div
                    className="w-full bg-blue-500/80 rounded-t"
                    style={{ height: `${Math.max(8, barPct)}%` }}
                  />
                </div>
                <span className="text-sm font-bold text-slate-900">{item.daysTaken} days</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* High Utilization Employees Watchlist */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <h3 className="font-semibold text-sm text-slate-900 pb-3 border-b border-slate-100 mb-3 flex items-center gap-2">
          <Users className="w-4 h-4 text-amber-600" />
          Employee Leave Utilization & Remaining Balances
        </h3>
        {data.highUtilizationEmployees && data.highUtilizationEmployees.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 font-medium">Employee</th>
                  <th className="py-2 font-medium">Department</th>
                  <th className="py-2 font-medium text-right">Allocated Days</th>
                  <th className="py-2 font-medium text-right">Used Days</th>
                  <th className="py-2 font-medium text-right">Remaining Balance</th>
                  <th className="py-2 font-medium text-right">Utilization %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.highUtilizationEmployees.map((emp) => (
                  <tr key={emp.employeeId} className="hover:bg-slate-50">
                    <td className="py-2.5">
                      <span className="font-medium text-slate-900">{emp.fullName}</span>
                      <span className="text-[11px] text-slate-500 block">{emp.employeeCode}</span>
                    </td>
                    <td className="py-2.5 text-slate-600">{emp.departmentName}</td>
                    <td className="py-2.5 text-right font-medium text-slate-700">{emp.allocatedDays}</td>
                    <td className="py-2.5 text-right font-bold text-blue-700">{emp.usedDays}</td>
                    <td className="py-2.5 text-right font-semibold text-emerald-700">{emp.remainingDays}</td>
                    <td className="py-2.5 text-right">
                      <span
                        className={`px-2 py-0.5 rounded font-semibold text-[11px] ${
                          emp.utilizationPct >= 80
                            ? 'bg-rose-100 text-rose-800'
                            : emp.utilizationPct >= 50
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {emp.utilizationPct}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-center py-8 text-xs text-slate-500">
            No employee leave consumption or entitlement utilization records found for this period.
          </div>
        )}
      </div>
    </div>
  );
};
