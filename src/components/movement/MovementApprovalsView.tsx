import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  XCircle,
  Clock,
  ArrowRight,
  Shield,
  Search,
  MessageSquare,
  AlertCircle,
  Play,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { EmployeeMovementRequest } from '../../types/movement.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const MovementApprovalsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [pendingRequests, setPendingRequests] = useState<EmployeeMovementRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionComments, setActionComments] = useState('');
  const [selectedReq, setSelectedReq] = useState<EmployeeMovementRequest | null>(null);
  const [actionType, setActionType] = useState<'APPROVE' | 'REJECT' | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const fetchPending = async () => {
    if (!selectedCompanyId) return;
    try {
      setLoading(true);
      const res = await authFetch(`/api/movement/requests?companyId=${selectedCompanyId}`);
      if (res.ok) {
        const data: EmployeeMovementRequest[] = await res.json();
        // Show those pending approval or submitted
        const pending = data.filter(
          (r) => r.status === 'SUBMITTED' || r.status === 'APPROVAL_PENDING' || r.status === 'UNDER_REVIEW'
        );
        setPendingRequests(pending);
      }
    } catch (err) {
      console.error('Error fetching pending approvals:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPending();
  }, [selectedCompanyId]);

  const handleAction = async () => {
    if (!selectedReq || !actionType) return;
    try {
      setIsProcessing(true);
      const endpoint =
        actionType === 'APPROVE'
          ? `/api/movement/requests/${selectedReq.id}/approve`
          : `/api/movement/requests/${selectedReq.id}/reject`;

      const res = await authFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ comments: actionComments }),
      });

      if (res.ok) {
        setSelectedReq(null);
        setActionType(null);
        setActionComments('');
        await fetchPending();
      } else {
        const err = await res.json();
        alert(err.error || 'Action failed');
      }
    } catch (err) {
      console.error(err);
      alert('Error processing movement approval action');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Movement Approval Queue</h2>
        <p className="text-xs text-slate-500">
          Review, endorse, or return pending transfers, promotions, demotions, and salary revision requests
        </p>
      </div>

      {loading ? (
        <div className="p-12 text-center text-slate-400 text-xs">Loading pending approvals...</div>
      ) : pendingRequests.length === 0 ? (
        <div className="p-12 text-center text-slate-500 bg-white border border-slate-200 rounded-2xl">
          <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
          <p className="font-bold text-sm">All clear! No pending movements awaiting your sign-off.</p>
          <p className="text-xs text-slate-400 mt-1">New requests submitted by managers will appear in this queue.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {pendingRequests.map((req) => (
            <div
              key={req.id}
              className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs hover:border-indigo-300 transition-all"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-2 mb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-indigo-600">{req.requestNumber}</span>
                    <span className="text-[10px] font-extrabold uppercase bg-purple-100 text-purple-800 px-2 py-0.5 rounded">
                      {formatStatusLabel(req.movementType)}
                    </span>
                    <span className="text-[10px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded">
                      Tier Level {req.currentApproverLevel}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 mt-1">
                    {req.employeeName} ({req.employeeCode})
                  </h3>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      setSelectedReq(req);
                      setActionType('APPROVE');
                      setActionComments('');
                    }}
                    className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-2xs cursor-pointer flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Approve Step</span>
                  </button>

                  <button
                    onClick={() => {
                      setSelectedReq(req);
                      setActionType('REJECT');
                      setActionComments('');
                    }}
                    className="px-3.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs rounded-xl cursor-pointer flex items-center gap-1.5"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>Reject</span>
                  </button>
                </div>
              </div>

              {/* Snapshot Comparison */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-3.5 bg-slate-50 rounded-xl text-xs mb-3">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide block">
                    Current Assignment
                  </span>
                  <div className="font-semibold text-slate-800 mt-1">
                    {req.currentDepartmentName || 'Department'} • {req.currentDesignationName || 'Designation'}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {req.currentLocationName || 'Location'} • Grade: {req.currentGradeName || 'Current'}
                  </div>
                </div>

                <div className="border-t md:border-t-0 md:border-l border-slate-200 pt-2 md:pt-0 md:pl-4">
                  <span className="text-[10px] font-bold text-indigo-700 uppercase tracking-wide block">
                    Proposed Assignment
                  </span>
                  <div className="font-bold text-indigo-950 mt-1">
                    {req.proposedDepartmentName || 'Department'} • {req.proposedDesignationName || 'Designation'}
                  </div>
                  <div className="text-[11px] text-indigo-700 font-medium">
                    {req.proposedLocationName || 'Location'} • Grade: {req.proposedGradeName || 'Proposed'}
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between text-[11px] text-slate-500 gap-2">
                <span>
                  Effective Implementation Date: <strong className="text-slate-800">{formatDate(req.effectiveDate)}</strong>
                </span>
                <span>
                  Reason: <strong className="text-slate-700">{req.reason}</strong>
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Confirmation Modal */}
      {selectedReq && actionType && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-6 text-xs">
            <h3 className="font-bold text-slate-900 text-sm mb-2">
              {actionType === 'APPROVE' ? 'Confirm Movement Approval' : 'Confirm Movement Rejection'}
            </h3>
            <p className="text-slate-500 mb-4">
              {actionType === 'APPROVE'
                ? `You are endorsing ${selectedReq.movementType.replace(/_/g, ' ')} for ${selectedReq.employeeName}.`
                : `You are rejecting ${selectedReq.requestNumber}. Please state the formal reason below.`}
            </p>

            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              Approver Remarks & Endorsement Comments
            </label>
            <textarea
              rows={3}
              value={actionComments}
              onChange={(e) => setActionComments(e.target.value)}
              placeholder="Add comments or instructions..."
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs mb-4"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedReq(null);
                  setActionType(null);
                }}
                className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAction}
                disabled={isProcessing}
                className={`px-5 py-2 font-bold rounded-xl text-xs text-white shadow-xs cursor-pointer ${
                  actionType === 'APPROVE' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {isProcessing ? 'Processing...' : actionType === 'APPROVE' ? 'Confirm Approval' : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
