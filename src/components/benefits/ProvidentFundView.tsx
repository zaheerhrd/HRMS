import React, { useState } from 'react';
import {
  PiggyBank,
  Plus,
  Search,
  DollarSign,
  TrendingUp,
  ShieldCheck,
  ArrowUpRight,
  ArrowDownLeft,
  Calendar,
  Layers,
  CheckCircle2,
  Clock,
  AlertCircle,
  FileText,
} from 'lucide-react';
import {
  ProvidentFundEnrolment,
  ProvidentFundLedger,
  ProvidentFundWithdrawalRequest,
} from '../../types/benefit';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface ProvidentFundViewProps {
  enrolments: ProvidentFundEnrolment[];
  ledgers: ProvidentFundLedger[];
  withdrawals: ProvidentFundWithdrawalRequest[];
  loading: boolean;
  onRefresh: () => void;
  onRequestWithdrawal?: () => void;
}

export const ProvidentFundView: React.FC<ProvidentFundViewProps> = ({
  enrolments,
  ledgers,
  withdrawals,
  loading,
  onRefresh,
  onRequestWithdrawal,
}) => {
  const [activeTab, setActiveTab] = useState<'members' | 'ledgers' | 'withdrawals'>('members');
  const [searchTerm, setSearchTerm] = useState('');

  const totalFundBalance = enrolments.reduce((acc, e) => acc + (e.totalPfBalance || 0), 0);
  const totalEmployeeContributed = enrolments.reduce((acc, e) => acc + (e.employeeBalance || 0), 0);
  const totalEmployerContributed = enrolments.reduce((acc, e) => acc + (e.employerBalance || 0), 0);
  const totalProfitAccrued = enrolments.reduce((acc, e) => acc + (e.profitAccrued || 0), 0);

  const filteredMembers = enrolments.filter((e) => {
    return (
      e.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      e.employeeCode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      e.membershipNumber?.toLowerCase().includes(searchTerm.toLowerCase())
    );
  });

  const filteredLedgers = ledgers.filter((l) => {
    return (
      l.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      l.employeeCode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      l.payrollBatchCode?.toLowerCase().includes(searchTerm.toLowerCase())
    );
  });

  return (
    <div className="space-y-6">
      {/* Top Fund KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">CPI PF Trust Total Asset</p>
            <p className="text-xl font-bold text-slate-800 mt-1">
              Rs. {totalFundBalance.toLocaleString()}
            </p>
            <p className="text-2xs text-slate-400 mt-0.5">Matching 8.33% Fund Pool</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
            <PiggyBank className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Employee Total Share</p>
            <p className="text-xl font-bold text-indigo-600 mt-1">
              Rs. {totalEmployeeContributed.toLocaleString()}
            </p>
            <p className="text-2xs text-slate-400 mt-0.5">8.33% Basic Salary Deductions</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
            <ArrowUpRight className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">CPI Matching Share</p>
            <p className="text-xl font-bold text-purple-600 mt-1">
              Rs. {totalEmployerContributed.toLocaleString()}
            </p>
            <p className="text-2xs text-slate-400 mt-0.5">100% Equal Employer Match</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-purple-50 border border-purple-200 flex items-center justify-center text-purple-600">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Accrued Profit / Return</p>
            <p className="text-xl font-bold text-amber-600 mt-1">
              Rs. {totalProfitAccrued.toLocaleString()}
            </p>
            <p className="text-2xs text-slate-400 mt-0.5">Trust Investment Yield</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Tab Header */}
      <div className="flex border-b border-slate-200 bg-white px-4 pt-2 rounded-t-xl">
        <button
          onClick={() => setActiveTab('members')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 -mb-px transition-colors flex items-center gap-2 ${
            activeTab === 'members'
              ? 'border-emerald-600 text-emerald-600'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <PiggyBank className="w-3.5 h-3.5" />
          <span>Member Balances</span>
          <span className="ml-1 px-1.5 py-0.2 rounded-full text-2xs bg-emerald-50 text-emerald-700 font-bold">
            {enrolments.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('ledgers')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 -mb-px transition-colors flex items-center gap-2 ${
            activeTab === 'ledgers'
              ? 'border-emerald-600 text-emerald-600'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Monthly Contribution Ledgers</span>
          <span className="ml-1 px-1.5 py-0.2 rounded-full text-2xs bg-slate-100 text-slate-600 font-bold">
            {ledgers.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('withdrawals')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 -mb-px transition-colors flex items-center gap-2 ${
            activeTab === 'withdrawals'
              ? 'border-emerald-600 text-emerald-600'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <ArrowDownLeft className="w-3.5 h-3.5" />
          <span>Withdrawals & Advances</span>
          <span className="ml-1 px-1.5 py-0.2 rounded-full text-2xs bg-slate-100 text-slate-600 font-bold">
            {withdrawals.length}
          </span>
        </button>
      </div>

      {/* Tab 1: Member Balances */}
      {activeTab === 'members' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
            <div className="relative flex-1 w-full">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search by member, employee code, membership number..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-xs focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div className="text-xs text-slate-500 font-medium">
              Vesting Rule: 100% after 3 years service
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-2xs uppercase tracking-wider font-semibold">
                    <th className="py-3 px-4">Membership #</th>
                    <th className="py-3 px-4">Employee</th>
                    <th className="py-3 px-4 text-right">Employee Share (8.33%)</th>
                    <th className="py-3 px-4 text-right">CPI Share (8.33%)</th>
                    <th className="py-3 px-4 text-right">Profit / Return</th>
                    <th className="py-3 px-4 text-right">Total PF Balance</th>
                    <th className="py-3 px-4 text-center">Vested %</th>
                    <th className="py-3 px-4 text-right">Max Advance Limit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredMembers.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400">
                        No provident fund member records found.
                      </td>
                    </tr>
                  ) : (
                    filteredMembers.map((m) => {
                      const maxAdvance = Math.round((m.employeeBalance || 0) * 0.8);
                      return (
                        <tr key={m.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4 font-mono font-bold text-slate-800">
                            {m.membershipNumber}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-800">{m.employeeName}</div>
                            <div className="text-2xs text-slate-500">
                              {m.employeeCode} • {m.departmentName || 'Plant'}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-medium text-indigo-600">
                            Rs. {(m.employeeBalance || 0).toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-right font-medium text-purple-600">
                            Rs. {(m.employerBalance || 0).toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-right font-medium text-amber-600">
                            Rs. {(m.profitAccrued || 0).toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-emerald-700">
                            Rs. {m.totalPfBalance.toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className="inline-block px-2 py-0.5 rounded text-2xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              {m.vestedPercentage}%
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-medium text-slate-700">
                            Rs. {maxAdvance.toLocaleString()}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Monthly Ledgers */}
      {activeTab === 'ledgers' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-2xs uppercase tracking-wider font-semibold">
                  <th className="py-3 px-4">Date / Month</th>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Payroll Batch</th>
                  <th className="py-3 px-4 text-right">Basic Wages</th>
                  <th className="py-3 px-4 text-right">Employee (8.33%)</th>
                  <th className="py-3 px-4 text-right">Employer (8.33%)</th>
                  <th className="py-3 px-4 text-right">Total Monthly Credit</th>
                  <th className="py-3 px-4 text-right">Balance After</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredLedgers.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400">
                      No monthly ledger entries recorded.
                    </td>
                  </tr>
                ) : (
                  filteredLedgers.map((l) => (
                    <tr key={l.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-medium text-slate-700">
                        {l.transactionDate}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-800">{l.employeeName}</div>
                        <div className="text-2xs text-slate-500">{l.employeeCode}</div>
                      </td>
                      <td className="py-3 px-4 font-mono text-2xs text-slate-600">
                        {l.payrollBatchCode || 'Standard Batch'}
                      </td>
                      <td className="py-3 px-4 text-right font-medium text-slate-700">
                        Rs. {(l.basicSalarySubjectToPf || 0).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-medium text-indigo-600">
                        Rs. {l.employeeContribution.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-medium text-purple-600">
                        Rs. {l.employerContribution.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-emerald-600">
                        Rs. {(l.totalTransactionAmount || 0).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-slate-800">
                        Rs. {(l.cumulativeBalanceAfter || 0).toLocaleString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Withdrawals */}
      {activeTab === 'withdrawals' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
            <div>
              <h4 className="font-bold text-xs text-slate-800">PF Advances & Settlement Claims</h4>
              <p className="text-2xs text-slate-500">
                Refundable loans (max 24 installments) and non-refundable final separation withdrawals
              </p>
            </div>
            {onRequestWithdrawal && (
              <button
                onClick={onRequestWithdrawal}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Request PF Advance</span>
              </button>
            )}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-2xs uppercase tracking-wider font-semibold">
                    <th className="py-3 px-4">Request #</th>
                    <th className="py-3 px-4">Employee</th>
                    <th className="py-3 px-4">Advance Type</th>
                    <th className="py-3 px-4 text-right">Requested Amount</th>
                    <th className="py-3 px-4">Repayment Plan</th>
                    <th className="py-3 px-4">Reason / Purpose</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {withdrawals.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        No pending or past PF advance requests.
                      </td>
                    </tr>
                  ) : (
                    withdrawals.map((w) => (
                      <tr key={w.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-4 font-mono font-semibold text-slate-800">
                          {w.requestNumber}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-800">{w.employeeName}</div>
                          <div className="text-2xs text-slate-500">{w.employeeCode}</div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="inline-block px-2 py-0.5 rounded text-2xs font-semibold bg-slate-100 text-slate-700">
                            {w.withdrawalType}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-slate-800">
                          Rs. {w.requestedAmount.toLocaleString()}
                        </td>
                        <td className="py-3 px-4">
                          {w.repaymentInstallments ? (
                            <span className="text-slate-700 font-medium">
                              {w.repaymentInstallments} mos (Rs. {w.monthlyDeductionAmount?.toLocaleString()}/mo)
                            </span>
                          ) : (
                            <span className="text-slate-400 text-2xs">Non-refundable</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-600 text-2xs line-clamp-1">
                          {w.reason}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-2xs font-semibold border ${
                              w.status === 'APPROVED' || w.status === 'DISBURSED'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : w.status === 'SUBMITTED'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-slate-50 text-slate-700 border-slate-200'
                            }`}
                          >
                            {formatStatusLabel(w.status)}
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
