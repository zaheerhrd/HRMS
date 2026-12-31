import React, { useState } from 'react';
import {
  X,
  CheckCircle2,
  XCircle,
  FileText,
  AlertCircle,
  DollarSign,
  Calendar,
  Building,
  User,
  ExternalLink,
} from 'lucide-react';
import { BenefitClaim } from '../../types/benefit';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface ClaimDetailsModalProps {
  claim: BenefitClaim | null;
  isOpen: boolean;
  onClose: () => void;
  onTriage: (
    claim: BenefitClaim,
    action: 'APPROVE' | 'PARTIALLY_APPROVE' | 'REJECT',
    approvedAmount?: number,
    remarks?: string
  ) => Promise<void>;
}

export const ClaimDetailsModal: React.FC<ClaimDetailsModalProps> = ({
  claim,
  isOpen,
  onClose,
  onTriage,
}) => {
  const [approvedAmount, setApprovedAmount] = useState<number>(claim?.claimedAmount || 0);
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);

  if (!isOpen || !claim) return null;

  const handleAction = async (action: 'APPROVE' | 'PARTIALLY_APPROVE' | 'REJECT') => {
    setSaving(true);
    try {
      const finalAmount = action === 'REJECT' ? 0 : approvedAmount || claim.claimedAmount;
      await onTriage(claim, action, finalAmount, remarks);
      onClose();
    } catch (err: any) {
      alert(err.message || 'Failed to triage claim');
    } finally {
      setSaving(false);
    }
  };

  const isPending = claim.status === 'SUBMITTED' || claim.status === 'VERIFIED';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden my-8 border border-slate-200">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono font-bold text-sm text-slate-800">
                {claim.claimReference}
              </span>
              <span className="px-2 py-0.5 rounded text-2xs font-semibold bg-indigo-50 text-indigo-700">
                {claim.categoryCode}
              </span>
            </div>
            <p className="text-2xs text-slate-500 mt-0.5">Submitted on {claim.claimDate}</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-xs">
          {/* Employee & Provider Details */}
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
            <div className="flex justify-between">
              <span className="text-slate-500 font-medium">Employee:</span>
              <span className="font-bold text-slate-800">
                {claim.employeeName} ({claim.employeeCode})
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 font-medium">Provider / Vendor:</span>
              <span className="font-semibold text-slate-700">
                {claim.serviceProvider || 'Direct Reimbursement'}
              </span>
            </div>
            {claim.invoiceNumber && (
              <div className="flex justify-between">
                <span className="text-slate-500 font-medium">Bill / Invoice #:</span>
                <span className="font-mono text-slate-700">{claim.invoiceNumber}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-slate-500 font-medium">Current Status:</span>
              <span className="font-bold text-indigo-600">{formatStatusLabel(claim.status)}</span>
            </div>
          </div>

          {/* Description */}
          <div>
            <p className="font-semibold text-slate-700 mb-1">Reason / Diagnosis / Itinerary</p>
            <p className="text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-200 leading-relaxed">
              {claim.diagnosisOrReason || 'No detailed reason provided.'}
            </p>
          </div>

          {/* Financials */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
              <span className="text-2xs text-slate-500">Claimed Amount</span>
              <p className="text-base font-bold text-slate-800 mt-0.5">
                Rs. {claim.claimedAmount.toLocaleString()}
              </p>
            </div>
            <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-200">
              <span className="text-2xs text-emerald-700 font-medium">Approved Amount</span>
              <p className="text-base font-bold text-emerald-800 mt-0.5">
                Rs. {(claim.approvedAmount || claim.claimedAmount).toLocaleString()}
              </p>
            </div>
          </div>

          {/* Triage Inputs (If Pending) */}
          {isPending && (
            <div className="pt-2 border-t border-slate-200 space-y-3">
              <h5 className="font-bold text-xs text-slate-800">Triage & Decision</h5>

              <div>
                <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
                  Adjust Approved Amount (PKR)
                </label>
                <input
                  type="number"
                  value={approvedAmount}
                  onChange={(e) => setApprovedAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-2xs font-semibold text-slate-700 uppercase mb-1">
                  Triage Remarks / Feedback
                </label>
                <input
                  type="text"
                  placeholder="e.g. Verified against pharmacy bill; approved for payroll batch"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleAction('REJECT')}
                  className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-semibold transition-colors"
                >
                  Reject Claim
                </button>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleAction('PARTIALLY_APPROVE')}
                  className="px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-xs font-semibold transition-colors"
                >
                  Partial Approve
                </button>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleAction('APPROVE')}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-colors shadow-sm"
                >
                  Approve Full
                </button>
              </div>
            </div>
          )}

          {!isPending && (
            <div className="flex justify-end pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-colors"
              >
                Close
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
