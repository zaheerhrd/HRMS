import React, { useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  AlertCircle,
  Clock,
  Eye,
  Search,
  DollarSign,
  ShieldCheck,
  Check,
  X,
} from 'lucide-react';
import { BenefitClaim } from '../../types/benefit';

interface BenefitApprovalsViewProps {
  claims: BenefitClaim[];
  loading: boolean;
  onTriageClaim: (claim: BenefitClaim, action: 'APPROVE' | 'REJECT', amount?: number, remarks?: string) => Promise<void>;
  onSelectClaim: (claim: BenefitClaim) => void;
}

export const BenefitApprovalsView: React.FC<BenefitApprovalsViewProps> = ({
  claims,
  loading,
  onTriageClaim,
  onSelectClaim,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [processingId, setProcessingId] = useState<string | null>(null);

  const pendingClaims = claims.filter(
    (c) => c.status === 'SUBMITTED' || c.status === 'VERIFIED'
  );

  const filtered = pendingClaims.filter((c) => {
    return (
      c.claimReference?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.categoryCode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.diagnosisOrReason?.toLowerCase().includes(searchTerm.toLowerCase())
    );
  });

  const totalPendingAmount = pendingClaims.reduce((sum, c) => sum + (c.claimedAmount || 0), 0);

  const handleQuickApprove = async (claim: BenefitClaim) => {
    setProcessingId(claim.id);
    try {
      await onTriageClaim(claim, 'APPROVE', claim.claimedAmount, 'Approved via HR & Finance Quick Triage');
    } finally {
      setProcessingId(null);
    }
  };

  const handleQuickReject = async (claim: BenefitClaim) => {
    const reason = window.prompt('Please enter the reason for rejection (mandatory):');
    if (!reason) return;
    setProcessingId(claim.id);
    try {
      await onTriageClaim(claim, 'REJECT', 0, reason);
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Alert Header */}
      <div className="bg-amber-500/10 border border-amber-500/20 p-5 rounded-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-700 flex items-center justify-center font-bold">
            <AlertCircle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-sm text-slate-800">
              {pendingClaims.length} Benefit Claims Awaiting Financial & HR Approval
            </h3>
            <p className="text-xs text-slate-500">
              Total pending liability: <span className="font-bold text-amber-700">Rs. {totalPendingAmount.toLocaleString()}</span>. Verify receipt attachments before authorizing payroll disbursals.
            </p>
          </div>
        </div>
      </div>

      {/* Control Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
        <div className="relative flex-1 w-full max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search pending claims by employee, claim #, category..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-xs focus:outline-hidden focus:ring-2 focus:ring-amber-500"
          />
        </div>
        <span className="text-xs text-slate-500 font-medium">
          Showing {filtered.length} pending items
        </span>
      </div>

      {/* Approvals Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-2xs uppercase tracking-wider font-semibold">
                <th className="py-3 px-4">Claim #</th>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Details / Provider</th>
                <th className="py-3 px-4 text-right">Claimed Amount</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4 text-right">Triage Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    All benefit claims have been reviewed! Inbox is clear.
                  </td>
                </tr>
              ) : (
                filtered.map((claim) => {
                  const isBusy = processingId === claim.id;
                  return (
                    <tr key={claim.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-slate-800">
                        {claim.claimReference}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-800">{claim.employeeName}</div>
                        <div className="text-2xs text-slate-500">{claim.employeeCode}</div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-block px-2 py-0.5 rounded text-2xs font-semibold bg-indigo-50 text-indigo-700">
                          {claim.categoryCode}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-800">
                          {claim.serviceProvider || 'Direct Reimbursement'}
                        </div>
                        <div className="text-2xs text-slate-500 line-clamp-1 max-w-xs">
                          {claim.diagnosisOrReason || 'Benefit Claim'}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-slate-800">
                        Rs. {claim.claimedAmount.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-slate-600">{claim.claimDate}</td>
                      <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          onClick={() => onSelectClaim(claim)}
                          className="px-2.5 py-1 text-2xs bg-slate-100 hover:bg-slate-200 text-slate-700 rounded font-medium transition-colors"
                        >
                          Inspect
                        </button>

                        <button
                          disabled={isBusy}
                          onClick={() => handleQuickApprove(claim)}
                          className="px-2.5 py-1 text-2xs bg-emerald-600 hover:bg-emerald-700 text-white rounded font-semibold transition-colors inline-flex items-center gap-1 shadow-2xs"
                        >
                          <Check className="w-3 h-3" />
                          <span>Approve</span>
                        </button>

                        <button
                          disabled={isBusy}
                          onClick={() => handleQuickReject(claim)}
                          className="px-2.5 py-1 text-2xs bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded font-semibold transition-colors inline-flex items-center gap-1"
                        >
                          <X className="w-3 h-3" />
                          <span>Reject</span>
                        </button>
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
  );
};
