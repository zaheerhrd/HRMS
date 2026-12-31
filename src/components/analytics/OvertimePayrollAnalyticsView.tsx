import React, { useState, useEffect } from 'react';
import {
  Clock,
  DollarSign,
  AlertTriangle,
  Building2,
  FileSpreadsheet,
  RefreshCw,
  CreditCard,
  Banknote,
  ShieldAlert,
} from 'lucide-react';
import { OvertimeAnalyticsSummary, PayrollAnalyticsSummary } from '../../types/analytics';

interface OvertimePayrollAnalyticsViewProps {
  overtimeData: OvertimeAnalyticsSummary | null;
  payrollData: PayrollAnalyticsSummary | null;
  loading: boolean;
  onRefresh: () => void;
  onExport: () => void;
  initialTab?: 'overtime' | 'payroll';
  onTabChange?: (tab: 'overtime' | 'payroll') => void;
}

export const OvertimePayrollAnalyticsView: React.FC<OvertimePayrollAnalyticsViewProps> = ({
  overtimeData,
  payrollData,
  loading,
  onRefresh,
  onExport,
  initialTab = 'overtime',
  onTabChange,
}) => {
  const [activeTab, setActiveTab] = useState<'overtime' | 'payroll'>(initialTab);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  const handleTabSwitch = (tab: 'overtime' | 'payroll') => {
    setActiveTab(tab);
    onTabChange?.(tab);
  };

  if (loading || !overtimeData || !payrollData) {
    return (
      <div className="flex flex-col items-center justify-center p-16 text-slate-500">
        <RefreshCw className="w-8 h-8 animate-spin text-blue-600 mb-3" />
        <p className="text-sm font-medium">Aggregating overtime and payroll ledgers...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Overtime & Payroll Analytics</h2>
          <p className="text-xs text-slate-500">
            Plant overtime expenditure, statutory salary deductions, and banking disbursement reconciliations.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200">
            <button
              onClick={() => handleTabSwitch('overtime')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'overtime' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Overtime Analytics
            </button>
            <button
              onClick={() => handleTabSwitch('payroll')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'payroll' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Payroll Analytics
            </button>
          </div>

          <button
            onClick={onRefresh}
            className="p-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 transition-colors shrink-0"
            title="Refresh"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onExport}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-medium transition-colors shadow-sm whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export Data
          </button>
        </div>
      </div>

      {activeTab === 'overtime' ? (
        <div className="space-y-6">
          {/* Overtime KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-medium text-slate-500">Total Plant Overtime</span>
              <div className="text-2xl font-bold text-slate-900 mt-1">{overtimeData.totalOTHours} hrs</div>
              <div className="text-xs text-slate-500 mt-0.5">Approved: {overtimeData.approvedOTHours} hrs</div>
            </div>

            <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-200 shadow-sm">
              <span className="text-xs font-medium text-emerald-800">Total Overtime Cost</span>
              <div className="text-2xl font-bold text-emerald-900 mt-1">
                PKR {overtimeData.totalOTCost.toLocaleString()}
              </div>
              <div className="text-xs text-emerald-700 mt-0.5">Approved payroll payments</div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-medium text-slate-500">Employees with OT</span>
              <div className="text-2xl font-bold text-slate-900 mt-1">{overtimeData.employeesWithOTCount}</div>
              <div className="text-xs text-slate-500 mt-0.5">Eligible workers</div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-medium text-slate-500">Avg OT / Employee</span>
              <div className="text-2xl font-bold text-slate-900 mt-1">{overtimeData.averageOTPerEmployee} hrs</div>
              <div className="text-xs text-slate-500 mt-0.5">Monthly per capita</div>
            </div>
          </div>

          {/* Overtime Type Breakdown & Repeated High OT Workers */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* OT Hours by Type */}
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <h3 className="font-semibold text-sm text-slate-900 pb-3 border-b border-slate-100 mb-3 flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-600" />
                Overtime Distribution by Day Type
              </h3>
              <div className="space-y-3 text-xs">
                <div className="p-3 bg-slate-50 rounded-lg">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-800">Normal Working Day OT (1.5x / Standard Rate)</span>
                    <span className="font-bold text-slate-900">{overtimeData.normalDayOTHours} hrs</span>
                  </div>
                  <div className="w-full bg-slate-200 rounded-full h-1.5 mt-2">
                    <div
                      className="bg-blue-600 h-1.5 rounded-full"
                      style={{
                        width: `${(overtimeData.normalDayOTHours / (overtimeData.totalOTHours || 1)) * 100}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="p-3 bg-amber-50 rounded-lg border border-amber-100">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-amber-900">Weekly-Off Day Working (2.0x Rest Day Rate)</span>
                    <span className="font-bold text-amber-900">{overtimeData.weeklyOffOTHours} hrs</span>
                  </div>
                  <div className="w-full bg-amber-200 rounded-full h-1.5 mt-2">
                    <div
                      className="bg-amber-600 h-1.5 rounded-full"
                      style={{
                        width: `${(overtimeData.weeklyOffOTHours / (overtimeData.totalOTHours || 1)) * 100}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="p-3 bg-rose-50 rounded-lg border border-rose-100">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-rose-900">Public Holiday Working (Gazetted Holiday Rate)</span>
                    <span className="font-bold text-rose-900">{overtimeData.holidayOTHours} hrs</span>
                  </div>
                  <div className="w-full bg-rose-200 rounded-full h-1.5 mt-2">
                    <div
                      className="bg-rose-600 h-1.5 rounded-full"
                      style={{
                        width: `${(overtimeData.holidayOTHours / (overtimeData.totalOTHours || 1)) * 100}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Department OT Summary */}
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <h3 className="font-semibold text-sm text-slate-900 pb-3 border-b border-slate-100 mb-3 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-emerald-600" />
                Department Overtime Cost Comparison
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                      <th className="py-2 px-3">Department</th>
                      <th className="py-2 px-2 text-right">Hours</th>
                      <th className="py-2 px-3 text-right">Cost (PKR)</th>
                      <th className="py-2 px-2 text-right">Avg Hrs/Emp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {overtimeData.departmentOT.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-6 px-3 text-center text-slate-400">
                          No overtime hours recorded for this period.
                        </td>
                      </tr>
                    ) : (
                      overtimeData.departmentOT.map((d, index) => (
                        <tr key={d.departmentId ? `${d.departmentId}-${index}` : `${d.departmentName || 'dept'}-${index}`} className="hover:bg-slate-50/50">
                          <td className="py-2 px-3 font-medium text-slate-800 line-clamp-1">{d.departmentName}</td>
                          <td className="py-2 px-2 text-right text-slate-700">{d.otHours}</td>
                          <td className="py-2 px-3 text-right font-bold text-slate-900">
                            {d.otCost.toLocaleString()}
                          </td>
                          <td className="py-2 px-2 text-right text-blue-600 font-medium">{d.avgHoursPerPerson}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* High OT Workers Tracker (Cap monitoring) */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-600" />
                <h3 className="font-semibold text-sm text-slate-900">High Overtime Earners & Monthly Cap Audit</h3>
              </div>
              <span className="text-xs text-slate-500">Statutory threshold: 40 hrs / month</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                    <th className="py-2.5 px-3">Emp Code</th>
                    <th className="py-2.5 px-3">Full Name</th>
                    <th className="py-2.5 px-3">Department</th>
                    <th className="py-2.5 px-2 text-right">Total Hours</th>
                    <th className="py-2.5 px-3 text-right">Payout Amount</th>
                    <th className="py-2.5 px-3 text-center">Cap Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {overtimeData.repeatedHighOTEmployees.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 px-3 text-center text-slate-400">
                        No employees with recorded overtime hours yet.
                      </td>
                    </tr>
                  ) : (
                    overtimeData.repeatedHighOTEmployees.map((emp, index) => (
                      <tr key={`${emp.employeeId || emp.employeeCode || 'high-ot'}-${index}`} className="hover:bg-slate-50/50">
                        <td className="py-2.5 px-3 font-semibold text-slate-900">{emp.employeeCode}</td>
                        <td className="py-2.5 px-3 font-medium text-slate-800">{emp.fullName}</td>
                        <td className="py-2.5 px-3 text-slate-600">{emp.departmentName}</td>
                        <td className="py-2.5 px-2 text-right font-bold text-slate-900">{emp.otHours} hrs</td>
                        <td className="py-2.5 px-3 text-right font-bold text-emerald-700">
                          PKR {emp.otCost.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          {emp.exceedsCap ? (
                            <span className="px-2 py-0.5 rounded font-semibold bg-rose-100 text-rose-800 text-[10px]">
                              Cap Exceeded (&gt;40h)
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded font-semibold bg-emerald-100 text-emerald-800 text-[10px]">
                              Within Policy
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {payrollData.status !== 'FINALIZED' && (
            <div
              className={`p-3.5 rounded-xl border flex items-center gap-2.5 text-xs ${
                payrollData.status === 'DRAFT_CALCULATED'
                  ? 'bg-blue-50 border-blue-200 text-blue-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
              <span>
                {payrollData.status === 'DRAFT_CALCULATED'
                  ? `Showing live calculated figures from active draft payroll for ${payrollData.payrollPeriodLabel}. Figures will lock once payroll is finalized.`
                  : 'Salary has not been calculated or finalized yet for any payroll period. Run or calculate payroll to populate live figures.'}
              </span>
            </div>
          )}

          {/* Payroll KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-medium text-slate-500">Gross Payroll</span>
              <div className="text-2xl font-bold text-slate-900 mt-1">
                PKR {payrollData.totalGrossSalary.toLocaleString()}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">{payrollData.payrollPeriodLabel}</div>
            </div>

            <div className="bg-blue-50 p-4 rounded-xl border border-blue-200 shadow-sm">
              <span className="text-xs font-medium text-blue-800">Net Payroll Disbursed</span>
              <div className="text-2xl font-bold text-blue-900 mt-1">
                PKR {payrollData.totalNetSalary.toLocaleString()}
              </div>
              <div className="text-xs text-blue-700 mt-0.5">Final take-home amount</div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-medium text-slate-500">Income Tax Withheld</span>
              <div className="text-2xl font-bold text-slate-900 mt-1">
                PKR {payrollData.totalIncomeTax.toLocaleString()}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">FBR statutory withholding</div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-medium text-slate-500">Loan & Advance Recoveries</span>
              <div className="text-2xl font-bold text-slate-900 mt-1">
                PKR {payrollData.totalLoanRecoveries.toLocaleString()}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">Recovered from salary</div>
            </div>
          </div>

          {/* Payment Mode Disbursement Breakdown */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <h3 className="font-semibold text-sm text-slate-900 pb-3 border-b border-slate-100 mb-3 flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-blue-600" />
              Salary Payment Method Breakdown
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-100">
                <span className="text-emerald-800 font-semibold block">Bank Direct Transfer / Advice</span>
                <span className="text-xl font-bold text-emerald-900 mt-1 block">
                  PKR {payrollData.paymentModeBreakdown.bankTransfer.toLocaleString()}
                </span>
                <span className="text-[11px] text-emerald-700">Disbursed via official corporate accounts</span>
              </div>

              <div className="p-4 bg-amber-50 rounded-xl border border-amber-100">
                <span className="text-amber-800 font-semibold block">Cash Disbursement</span>
                <span className="text-xl font-bold text-amber-900 mt-1 block">
                  PKR {payrollData.paymentModeBreakdown.cash.toLocaleString()}
                </span>
                <span className="text-[11px] text-amber-700">Signed payment vouchers on file</span>
              </div>

              <div className="p-4 bg-blue-50 rounded-xl border border-blue-100">
                <span className="text-blue-800 font-semibold block">Cross-Cheque Payments</span>
                <span className="text-xl font-bold text-blue-900 mt-1 block">
                  PKR {payrollData.paymentModeBreakdown.crossCheque.toLocaleString()}
                </span>
                <span className="text-[11px] text-blue-700">Account payee instruments issued</span>
              </div>
            </div>
          </div>

          {/* Month on Month Payroll Trend */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <h3 className="font-semibold text-sm text-slate-900 pb-3 border-b border-slate-100 mb-3">
              Month-on-Month Payroll Cost Evolution
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                    <th className="py-2.5 px-3">Payroll Month</th>
                    <th className="py-2.5 px-3 text-right">Headcount</th>
                    <th className="py-2.5 px-3 text-right">Gross Payroll</th>
                    <th className="py-2.5 px-3 text-right">Net Disbursed</th>
                    <th className="py-2.5 px-3 text-right">Tax Withheld</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payrollData.monthOnMonthComparison.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 px-3 text-center text-slate-400">
                        No calculated or finalized payroll periods available yet.
                      </td>
                    </tr>
                  ) : (
                    payrollData.monthOnMonthComparison.map((m, index) => (
                      <tr key={`${m.periodName || 'mom'}-${index}`} className="hover:bg-slate-50/50">
                        <td className="py-2.5 px-3 font-semibold text-slate-900">{m.periodName}</td>
                        <td className="py-2.5 px-3 text-right text-slate-600">{m.headcount}</td>
                        <td className="py-2.5 px-3 text-right text-slate-800">PKR {m.grossPayroll.toLocaleString()}</td>
                        <td className="py-2.5 px-3 text-right font-bold text-slate-900">
                          PKR {m.netPayroll.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 text-right text-emerald-700">PKR {m.taxWithheld.toLocaleString()}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Department Payroll Breakdown */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <h3 className="font-semibold text-sm text-slate-900 pb-3 border-b border-slate-100 mb-3">
              Department-Wise Payroll Allocation
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                    <th className="py-2.5 px-3">Department</th>
                    <th className="py-2.5 px-3 text-right">Employees</th>
                    <th className="py-2.5 px-3 text-right">Gross Payroll</th>
                    <th className="py-2.5 px-3 text-right">Net Payable</th>
                    <th className="py-2.5 px-3 text-right">Tax Withheld</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payrollData.byDepartmentPayroll.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 px-3 text-center text-slate-400">
                        No department payroll allocation calculated yet.
                      </td>
                    </tr>
                  ) : (
                    payrollData.byDepartmentPayroll.map((dept, index) => (
                      <tr key={dept.departmentId ? `${dept.departmentId}-${index}` : `${dept.departmentName}-${index}`} className="hover:bg-slate-50/50">
                        <td className="py-2.5 px-3 font-semibold text-slate-900">{dept.departmentName}</td>
                        <td className="py-2.5 px-3 text-right text-slate-600">{dept.employeeCount}</td>
                        <td className="py-2.5 px-3 text-right text-slate-800">PKR {dept.grossSalary.toLocaleString()}</td>
                        <td className="py-2.5 px-3 text-right font-bold text-slate-900">PKR {dept.netSalary.toLocaleString()}</td>
                        <td className="py-2.5 px-3 text-right text-emerald-700">PKR {dept.taxWithheld.toLocaleString()}</td>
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
