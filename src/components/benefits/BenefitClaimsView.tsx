import React, { useState } from 'react';
import {
  FileText,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  XCircle,
  Eye,
  Tag,
  DollarSign,
  Building,
  Calendar,
  AlertCircle,
} from 'lucide-react';
import { BenefitClaim, BenefitCategoryCode } from '../../types/benefit';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface BenefitClaimsViewProps {
  claims: BenefitClaim[];
  loading: boolean;
  onOpenNewClaim: () => void;
  onSelectClaim: (claim: BenefitClaim) => void;
}

export const BenefitClaimsView: React.FC<BenefitClaimsViewProps> = ({
  claims,
  loading,
  onOpenNewClaim,
  onSelectClaim,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const filtered = claims.filter((claim) => {
    const matchesSearch =
      claim.claimReference?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      claim.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      claim.employeeCode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      claim.diagnosisOrReason?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      claim.serviceProvider?.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesCategory = categoryFilter === 'ALL' || claim.categoryCode === categoryFilter;
    const matchesStatus = statusFilter === 'ALL' || claim.status === statusFilter;

    return matchesSearch && matchesCategory && matchesStatus;
  });

  const totalClaimed = claims.reduce((acc, c) => acc + (c.claimedAmount || 0), 0);
  const totalApproved = claims.reduce((acc, c) => acc + (c.approvedAmount || 0), 0);
  const pendingCount = claims.filter((c) => c.status === 'SUBMITTED' || c.status === 'VERIFIED').length;

  return (
    <div className="space-y-6">
      {/* Top Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Total Universal Claims</p>
          <p className="text-2xl font-bold text-slate-800 mt-1">{claims.length}</p>
          <p className="text-2xs text-slate-400 mt-0.5">Medical, Travel, Mobile & Welfare</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Pending Review</p>
          <p className="text-2xl font-bold text-amber-600 mt-1">{pendingCount}</p>
          <p className="text-2xs text-slate-400 mt-0.5">Awaiting HR / Manager Triage</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Total Claimed Value</p>
          <p className="text-xl font-bold text-slate-800 mt-1">
            Rs. {totalClaimed.toLocaleString()}
          </p>
          <p className="text-2xs text-slate-400 mt-0.5">Submitted reimbursement amount</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Approved for Disbursal</p>
          <p className="text-xl font-bold text-emerald-600 mt-1">
            Rs. {totalApproved.toLocaleString()}
          </p>
          <p className="text-2xs text-slate-400 mt-0.5">Disbursed or queued in payroll</p>
        </div>
      </div>

      {/* Control Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div className="flex flex-1 w-full flex-col sm:flex-row items-center gap-3">
          <div className="relative flex-1 w-full">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search by claim #, employee, hospital, reason..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-xs focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            >
              <option value="ALL">All Categories</option>
              <option value="MEDICAL">Medical OPD</option>
              <option value="HEALTH_INSURANCE">Health Insurance IPD</option>
              <option value="TRAVEL_ALLOWANCE">Travel & Conveyance</option>
              <option value="MOBILE_ALLOWANCE">Mobile Allowance</option>
              <option value="WELFARE_OTHER">Welfare & Grants</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            >
              <option value="ALL">All Statuses</option>
              <option value="SUBMITTED">Submitted</option>
              <option value="VERIFIED">Verified</option>
              <option value="APPROVED">Approved</option>
              <option value="PARTIALLY_APPROVED">Partially Approved</option>
              <option value="REJECTED">Rejected</option>
              <option value="PAYROLL_POSTED">Payroll Posted</option>
              <option value="PAID">Paid</option>
            </select>
          </div>
        </div>

        <button
          onClick={onOpenNewClaim}
          className="w-full sm:w-auto px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-2 shadow-sm transition-colors whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Submit Benefit Claim</span>
        </button>
      </div>

      {/* Claims Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-2xs uppercase tracking-wider font-semibold">
                <th className="py-3 px-4">Claim #</th>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Claim Date</th>
                <th className="py-3 px-4">Provider / Description</th>
                <th className="py-3 px-4 text-right">Claimed</th>
                <th className="py-3 px-4 text-right">Approved</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400">
                    No benefit claims matching filters found.
                  </td>
                </tr>
              ) : (
                filtered.map((c) => (
                  <tr
                    key={c.id}
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    <td className="py-3 px-4 font-mono font-bold text-slate-800">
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
                    <td className="py-3 px-4 text-slate-600">{c.claimDate}</td>
                    <td className="py-3 px-4">
                      <div className="text-slate-800 font-medium">
                        {c.serviceProvider || 'Direct Reimbursement'}
                      </div>
                      <div className="text-2xs text-slate-500 line-clamp-1 max-w-xs">
                        {c.diagnosisOrReason || 'Benefit claim'}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-slate-800">
                      Rs. {c.claimedAmount.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-emerald-600">
                      {c.approvedAmount ? `Rs. ${c.approvedAmount.toLocaleString()}` : '—'}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-2xs font-semibold border ${
                          c.status === 'APPROVED' || c.status === 'PAID'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : c.status === 'SUBMITTED'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : c.status === 'REJECTED'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-blue-50 text-blue-700 border-blue-200'
                        }`}
                      >
                        {formatStatusLabel(c.status)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => onSelectClaim(c)}
                        className="px-2.5 py-1 text-2xs bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded font-semibold transition-colors inline-flex items-center gap-1"
                      >
                        <Eye className="w-3 h-3" />
                        <span>Inspect</span>
                      </button>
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
