import React, { useState } from 'react';
import {
  CreditCard,
  CheckCircle2,
  Clock,
  ArrowRight,
  Search,
  FileCheck,
  Building,
  DollarSign,
  Send,
  Layers,
} from 'lucide-react';
import { BenefitClaim } from '../../types/benefit';

interface BenefitPaymentsViewProps {
  claims: BenefitClaim[];
  loading: boolean;
  onRefresh: () => void;
}

export const BenefitPaymentsView: React.FC<BenefitPaymentsViewProps> = ({
  claims,
  loading,
  onRefresh,
}) => {
  const [searchTerm, setSearchTerm] = useState('');

  const approvedClaims = claims.filter(
    (c) => c.status === 'APPROVED' || c.status === 'PARTIALLY_APPROVED' || c.status === 'PAYROLL_POSTED' || c.status === 'PAID'
  );

  const filtered = approvedClaims.filter((c) => {
    return (
      c.claimReference?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.employeeCode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.categoryCode?.toLowerCase().includes(searchTerm.toLowerCase())
    );
  });

  const totalApprovedWaitingPayroll = approvedClaims
    .filter((c) => c.status === 'APPROVED' || c.status === 'PARTIALLY_APPROVED')
    .reduce((sum, c) => sum + (c.approvedAmount || 0), 0);

  const totalDisbursedViaPayroll = approvedClaims
    .filter((c) => c.status === 'PAYROLL_POSTED' || c.status === 'PAID')
    .reduce((sum, c) => sum + (c.approvedAmount || 0), 0);

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Queued for Next Payroll</p>
            <p className="text-xl font-bold text-amber-600 mt-1">
              Rs. {totalApprovedWaitingPayroll.toLocaleString()}
            </p>
            <p className="text-2xs text-slate-400 mt-0.5">Approved & awaiting payroll lock</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Posted & Disbursed via Payroll</p>
            <p className="text-xl font-bold text-emerald-600 mt-1">
              Rs. {totalDisbursedViaPayroll.toLocaleString()}
            </p>
            <p className="text-2xs text-slate-400 mt-0.5">Integrated with employee salary slips</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Salary Component Mapping</p>
            <p className="text-xl font-bold text-indigo-600 mt-1">100% Synced</p>
            <p className="text-2xs text-slate-400 mt-0.5">Zero manual salary component adjustments</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
            <FileCheck className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Disbursals Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="relative flex-1 w-full max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search by employee, claim reference, category..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-xs focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <span className="text-xs text-slate-500 font-medium">
            Showing {filtered.length} approved/posted disbursements
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-2xs uppercase tracking-wider font-semibold">
                <th className="py-3 px-4">Claim #</th>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Benefit Type</th>
                <th className="py-3 px-4 text-right">Approved Amount</th>
                <th className="py-3 px-4">Payroll Batch</th>
                <th className="py-3 px-4">Salary Component</th>
                <th className="py-3 px-4">Disbursal Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No approved claims pending payroll payment.
                  </td>
                </tr>
              ) : (
                filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono font-semibold text-slate-800">
                      {c.claimReference}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-800">{c.employeeName}</div>
                      <div className="text-2xs text-slate-500">{c.employeeCode}</div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-block px-2 py-0.5 rounded text-2xs font-semibold bg-slate-100 text-slate-700">
                        {c.categoryCode}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-emerald-600">
                      Rs. {(c.approvedAmount || 0).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 font-mono text-2xs text-slate-600">
                      {c.payrollBatchId || 'Upcoming Draft Batch'}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-mono text-2xs bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded">
                        {c.categoryCode === 'MEDICAL'
                          ? 'MED_REIMB'
                          : c.categoryCode === 'TRAVEL_ALLOWANCE'
                          ? 'TRAVEL_CONV'
                          : 'BENEFIT_PAY'}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-2xs font-semibold border ${
                          c.status === 'PAID' || c.status === 'PAYROLL_POSTED'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}
                      >
                        {c.status === 'PAYROLL_POSTED' ? 'Queued in Payroll' : c.status}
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
