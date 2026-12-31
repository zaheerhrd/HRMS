import React, { useState, useEffect } from 'react';
import {
  DollarSign,
  CheckCircle2,
  Clock,
  CreditCard,
  Building2,
  FileText,
  AlertTriangle,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import type { SeparationFinalSettlement } from '../../types/separation.ts';
import { formatStatusLabel, isTerminalCaseStatus } from '../../utils/uiLabels.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { Modal } from '../common/Modal.tsx';

interface FinalSettlementsViewProps {
  onOpenRecordPayment: (settlement: SeparationFinalSettlement) => void;
  onOpenCase?: (caseId: string) => void;
  refreshKey?: number;
}

export const FinalSettlementsView: React.FC<FinalSettlementsViewProps> = ({
  onOpenRecordPayment,
  onOpenCase,
  refreshKey = 0,
}) => {
  const { authFetch } = useAuth();
  const [settlements, setSettlements] = useState<SeparationFinalSettlement[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [approveTarget, setApproveTarget] = useState<SeparationFinalSettlement | null>(null);
  const [approvalRemarks, setApprovalRemarks] = useState('');
  const [approvalError, setApprovalError] = useState<string | null>(null);

  useEffect(() => {
    fetchSettlements();
  }, [refreshKey]);

  const fetchSettlements = async () => {
    try {
      setLoading(true);
      const res = await authFetch('/api/separation/settlements');
      if (res.ok) {
        const json = await res.json();
        setSettlements(json.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const openApproveModal = (settlement: SeparationFinalSettlement) => {
    setApproveTarget(settlement);
    setApprovalRemarks('');
    setApprovalError(null);
  };

  const handleConfirmApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approveTarget) return;
    const id = approveTarget.id;
    try {
      setActionLoadingId(id);
      setError(null);
      setApprovalError(null);
      const res = await authFetch(`/api/separation/settlements/${id}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ remarks: approvalRemarks.trim() }),
      });
      if (res.ok) {
        setApproveTarget(null);
        setApprovalRemarks('');
        await fetchSettlements();
      } else {
        const errJson = await res.json().catch(() => ({}));
        const msg = errJson.error || 'Failed to approve final settlement';
        setApprovalError(msg);
        setError(msg);
      }
    } catch (err: any) {
      console.error(err);
      const msg = err.message || 'Failed to approve final settlement';
      setApprovalError(msg);
      setError(msg);
    } finally {
      setActionLoadingId(null);
    }
  };

  return (
    <div className="space-y-4 animate-in fade-in duration-150">
      <div className="flex items-center justify-between bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
        <div>
          <h3 className="font-bold text-slate-800 text-sm">Final Settlements Ledger</h3>
          <p className="text-xs text-slate-500">
            Comprehensive final dues statements with payables, deductions, and payment disbursement
          </p>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
            <tr>
              <th className="py-3 px-4">Settlement #</th>
              <th className="py-3 px-4">Total Payables</th>
              <th className="py-3 px-4">Total Deductions</th>
              <th className="py-3 px-4">Net Dues (PKR)</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="py-12 text-center text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto text-amber-600 mb-1" />
                  <span>Loading final settlements...</span>
                </td>
              </tr>
            ) : settlements.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-12 text-center text-slate-400">
                  No final settlements recorded yet.
                </td>
              </tr>
            ) : (
              settlements.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3 px-4">
                    <div className="font-mono font-bold text-slate-900">{s.settlementNumber}</div>
                    {(s.caseNumber || s.employeeName) && (
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {s.caseNumber ? <span className="font-mono">{s.caseNumber}</span> : null}
                        {s.caseNumber && s.employeeName ? ' • ' : null}
                        {s.employeeName || ''}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4 font-semibold text-emerald-700">
                    PKR {Number(s.totalPayablesAmount ?? s.totalPayables ?? 0).toLocaleString()}
                  </td>
                  <td className="py-3 px-4 font-semibold text-rose-600">
                    PKR {Number(s.totalDeductionsAmount ?? s.totalDeductions ?? 0).toLocaleString()}
                  </td>
                  <td className="py-3 px-4 font-bold text-slate-900 text-sm">
                    PKR {Number(s.netSettlementAmount ?? s.netPayable ?? 0).toLocaleString()}
                  </td>
                  <td className="py-3 px-4">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      s.status === 'PAID' || s.status === 'PAYMENT_PROCESSED'
                        ? 'bg-emerald-100 text-emerald-800'
                        : s.status === 'APPROVED'
                        ? 'bg-indigo-100 text-indigo-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}>
                      {formatStatusLabel(s.status)}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    {s.status === 'VERIFIED_BY_HR' || s.status === 'APPROVAL_PENDING' ? (
                      <button
                        type="button"
                        disabled={actionLoadingId === s.id}
                        onClick={() => openApproveModal(s)}
                        className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Approve
                      </button>
                    ) : s.status === 'DRAFT' || s.status === 'REJECTED' ? (
                      <span className="text-amber-700 font-medium text-[11px]">
                        Awaiting HR Verification
                      </span>
                    ) : s.status === 'APPROVED' ? (
                      <button
                        type="button"
                        onClick={() => onOpenRecordPayment(s)}
                        className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        Disburse
                      </button>
                    ) : (
                      <div className="inline-flex items-center justify-end gap-2 flex-wrap">
                        <span className="text-emerald-700 font-semibold text-xs">
                          {s.paymentDate ? `Paid on ${formatDate(s.paymentDate)}` : 'Payment Processed'}
                        </span>
                        {isTerminalCaseStatus(s.caseStatus, s.caseCurrentStage) ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>Case Closed</span>
                          </span>
                        ) : (
                          onOpenCase && s.caseId && (
                            <button
                              type="button"
                              onClick={() => onOpenCase(s.caseId)}
                              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-semibold cursor-pointer"
                            >
                              View / Close Case
                            </button>
                          )
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {approveTarget && (
        <Modal
          isOpen={!!approveTarget}
          onClose={() => {
            if (actionLoadingId) return;
            setApproveTarget(null);
            setApprovalError(null);
          }}
          title={`Approve Final Settlement: ${approveTarget.settlementNumber}`}
          maxWidth="md"
        >
          <form onSubmit={handleConfirmApprove} className="space-y-4 text-xs text-slate-700">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Employee</span>
                <span className="font-semibold text-slate-900">
                  {approveTarget.employeeName || '—'}
                </span>
              </div>
              {approveTarget.caseNumber && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Case #</span>
                  <span className="font-mono font-semibold text-slate-800">{approveTarget.caseNumber}</span>
                </div>
              )}
              <div className="flex justify-between pt-1 border-t border-slate-200">
                <span className="text-slate-500">Net Payable</span>
                <span className="font-bold text-slate-900">
                  PKR {Number(approveTarget.netSettlementAmount ?? approveTarget.netPayable ?? 0).toLocaleString()}
                </span>
              </div>
            </div>

            {approvalError && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-medium flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{approvalError}</span>
              </div>
            )}

            <div>
              <label className="block font-semibold mb-1 text-slate-700">
                Management Approval Remarks
              </label>
              <textarea
                value={approvalRemarks}
                onChange={(e) => setApprovalRemarks(e.target.value)}
                rows={3}
                placeholder="Enter approval remarks (optional)..."
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={!!actionLoadingId}
                onClick={() => {
                  setApproveTarget(null);
                  setApprovalError(null);
                }}
                className="px-4 py-2 bg-slate-100 text-slate-700 rounded-lg font-semibold hover:bg-slate-200 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!!actionLoadingId}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                {actionLoadingId && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{actionLoadingId ? 'Approving...' : 'Approve Settlement'}</span>
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
