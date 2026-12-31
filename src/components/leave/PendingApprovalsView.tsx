import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { LeaveApplication } from '../../types/leave.ts';
import { LeaveDetailModal } from './LeaveDetailModal.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import {
  Clock,
  CheckCircle,
  XCircle,
  RotateCcw,
  AlertTriangle,
  User,
  Calendar,
  FileText,
  Search,
} from 'lucide-react';

export const PendingApprovalsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [applications, setApplications] = useState<LeaveApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);

  // Quick Action Modal
  const [actionTargetApp, setActionTargetApp] = useState<LeaveApplication | null>(null);
  const [actionType, setActionType] = useState<'APPROVE' | 'REJECT' | 'APPROVE_CANCELLATION' | null>(null);
  const [actionRemarks, setActionRemarks] = useState('');
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchPending = async () => {
    setLoading(true);
    try {
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const res = await authFetch(`/api/leave/applications${compParam}`);
      if (res.ok) {
        const data = await res.json();
        const pendingList = (data.applications || []).filter(
          (a: LeaveApplication) =>
            a.status === 'PENDING_APPROVAL' || a.cancellationStatus === 'REQUESTED'
        );
        setApplications(pendingList);
      }
    } catch (err) {
      console.error('Error loading pending approvals:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPending();
  }, [selectedCompany]);

  const handleConfirmAction = async () => {
    if (!actionTargetApp || !actionType) return;
    if (actionType === 'REJECT' && !actionRemarks.trim()) {
      setErrorMsg('Rejection reason is mandatory');
      return;
    }

    setProcessing(true);
    setErrorMsg(null);

    try {
      let url = '';
      let method = 'POST';
      let payload: any = {};

      if (actionType === 'APPROVE') {
        url = `/api/leave/approvals/${actionTargetApp.id}/approve`;
        payload = { comments: actionRemarks };
      } else if (actionType === 'REJECT') {
        url = `/api/leave/approvals/${actionTargetApp.id}/reject`;
        payload = { reason: actionRemarks };
      } else if (actionType === 'APPROVE_CANCELLATION') {
        url = `/api/leave/approvals/${actionTargetApp.id}/cancellation-approve`;
        payload = { comments: actionRemarks };
      }

      const res = await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setActionTargetApp(null);
        setActionType(null);
        setActionRemarks('');
        await fetchPending();
      } else {
        const err = await res.json();
        setErrorMsg(err.error || 'Failed to process approval action');
      }
    } catch (err: any) {
      console.error('Action error:', err);
      setErrorMsg('Error processing request');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Pending Leave Approvals Inbox</h2>
        <p className="text-xs text-slate-500">
          Review, approve, or reject employee leave requests and cancellation reversals. Enforces database locking & balance protection.
        </p>
      </div>

      {/* List */}
      {loading ? (
        <div className="py-16 text-center text-slate-400 text-sm">Loading pending approvals...</div>
      ) : applications.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-sm">
          <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-3">
            <CheckCircle className="w-6 h-6" />
          </div>
          <h3 className="font-bold text-slate-800 text-sm">All Clear! No Pending Approvals</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            There are currently no leave applications or cancellation requests awaiting your approval.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {applications.map((app) => (
            <div
              key={app.id}
              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4 hover:border-blue-300 transition-colors"
            >
              {/* Card Header */}
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold text-xs shadow-sm"
                    style={{ backgroundColor: app.colorCode || '#2563EB' }}
                  >
                    {app.leaveTypeCode}
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm">{app.employeeName}</h4>
                    <div className="text-[11px] text-slate-400 font-mono">
                      {app.employeeCode} • {app.departmentName}
                    </div>
                  </div>
                </div>

                <div className="text-right">
                  {app.cancellationStatus === 'REQUESTED' ? (
                    <span className="px-2.5 py-1 text-[10px] font-bold bg-amber-100 text-amber-800 rounded-full flex items-center gap-1">
                      <RotateCcw className="w-3 h-3" /> Cancellation Requested
                    </span>
                  ) : (
                    <span className="px-2.5 py-1 text-[10px] font-bold bg-blue-100 text-blue-800 rounded-full flex items-center gap-1">
                      <Clock className="w-3 h-3" /> Awaiting Approval
                    </span>
                  )}
                  <span className="text-[10px] font-mono text-slate-400 block mt-1">{app.applicationNumber}</span>
                </div>
              </div>

              {/* Leave Info */}
              <div className="grid grid-cols-3 gap-2 p-3 bg-slate-50 rounded-xl text-center text-xs">
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase">Leave Type</span>
                  <span className="font-bold text-slate-800">{app.leaveTypeName}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase">Dates</span>
                  <span className="font-bold text-slate-800">
                    {formatDate(app.fromDate)} → {formatDate(app.toDate)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase">Working Days</span>
                  <span className="font-bold text-blue-700">{app.workingDaysDeducted} d</span>
                </div>
              </div>

              {/* Reason */}
              <div className="text-xs">
                <span className="font-semibold text-slate-500 block mb-0.5">Reason:</span>
                <p className="text-slate-700 bg-slate-50 p-2 rounded-lg border border-slate-100 italic">
                  "{app.reason}"
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <button
                  onClick={() => setSelectedAppId(app.id)}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                >
                  Full Breakdown
                </button>

                <div className="flex items-center gap-2">
                  {app.cancellationStatus === 'REQUESTED' ? (
                    <button
                      onClick={() => {
                        setActionTargetApp(app);
                        setActionType('APPROVE_CANCELLATION');
                        setActionRemarks('Cancellation approved, leave restored');
                      }}
                      className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Approve Cancellation
                    </button>
                  ) : (
                    <>
                      <button
                        onClick={() => {
                          setActionTargetApp(app);
                          setActionType('REJECT');
                          setActionRemarks('');
                        }}
                        className="px-3 py-1.5 border border-rose-300 text-rose-700 hover:bg-rose-50 rounded-lg text-xs font-semibold flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                      <button
                        onClick={() => {
                          setActionTargetApp(app);
                          setActionType('APPROVE');
                          setActionRemarks('Approved');
                        }}
                        className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1"
                      >
                        <CheckCircle className="w-3.5 h-3.5" /> Approve
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Quick Action Confirmation Modal */}
      {actionTargetApp && actionType && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-5 max-w-md w-full shadow-2xl border border-slate-200 space-y-4 text-xs">
            <div className="flex items-center gap-3">
              <div
                className={`p-2 rounded-xl text-white ${
                  actionType === 'APPROVE'
                    ? 'bg-emerald-600'
                    : actionType === 'REJECT'
                    ? 'bg-rose-600'
                    : 'bg-amber-600'
                }`}
              >
                {actionType === 'APPROVE' ? (
                  <CheckCircle className="w-5 h-5" />
                ) : actionType === 'REJECT' ? (
                  <XCircle className="w-5 h-5" />
                ) : (
                  <RotateCcw className="w-5 h-5" />
                )}
              </div>
              <div>
                <h3 className="font-bold text-sm text-slate-900">
                  {actionType === 'APPROVE' && 'Approve Leave Request'}
                  {actionType === 'REJECT' && 'Reject Leave Request'}
                  {actionType === 'APPROVE_CANCELLATION' && 'Confirm Leave Cancellation'}
                </h3>
                <p className="text-slate-500 text-[11px]">
                  {actionTargetApp.employeeName} ({actionTargetApp.workingDaysDeducted} days)
                </p>
              </div>
            </div>

            {errorMsg && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs">
                {errorMsg}
              </div>
            )}

            <div>
              <label className="block font-semibold mb-1">
                {actionType === 'REJECT' ? 'Mandatory Rejection Reason *' : 'Approval Remarks (Optional)'}
              </label>
              <textarea
                value={actionRemarks}
                onChange={(e) => setActionRemarks(e.target.value)}
                rows={3}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500"
                placeholder={actionType === 'REJECT' ? 'State justification for rejection...' : 'Add remarks...'}
                required={actionType === 'REJECT'}
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                onClick={() => {
                  setActionTargetApp(null);
                  setActionType(null);
                }}
                className="px-4 py-2 border border-slate-300 text-slate-700 rounded-xl font-medium"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmAction}
                disabled={processing || (actionType === 'REJECT' && !actionRemarks.trim())}
                className={`px-5 py-2 text-white font-semibold rounded-xl shadow-sm ${
                  actionType === 'APPROVE'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : actionType === 'REJECT'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-amber-600 hover:bg-amber-700'
                }`}
              >
                {processing ? 'Processing...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {selectedAppId && (
        <LeaveDetailModal
          isOpen={Boolean(selectedAppId)}
          applicationId={selectedAppId}
          onClose={() => setSelectedAppId(null)}
          onActionComplete={() => fetchPending()}
        />
      )}
    </div>
  );
};
