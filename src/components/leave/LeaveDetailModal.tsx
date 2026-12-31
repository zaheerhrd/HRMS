import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { Modal } from '../common/Modal.tsx';
import { LeaveApplication } from '../../types/leave.ts';
import { DocumentAttachmentViewer } from '../common/DocumentAttachmentField.tsx';
import { formatDate, formatDateTime } from '../../utils/dateUtils.ts';
import { formatActionLabel, formatStatusLabel } from '../../utils/uiLabels.ts';
import {
  Calendar,
  Clock,
  User,
  Building2,
  FileText,
  CheckCircle,
  XCircle,
  AlertTriangle,
  RotateCcw,
  ShieldCheck,
  Send,
} from 'lucide-react';

interface LeaveDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  applicationId: string;
  onActionComplete: () => void;
}

export const LeaveDetailModal: React.FC<LeaveDetailModalProps> = ({
  isOpen,
  onClose,
  applicationId,
  onActionComplete,
}) => {
  const { authFetch } = useAuth();
  const [app, setApp] = useState<LeaveApplication | null>(null);
  const [loading, setLoading] = useState(false);
  const [actionComments, setActionComments] = useState('');
  const [actionType, setActionType] = useState<'APPROVE' | 'REJECT' | 'CANCEL' | null>(null);
  const [submittingAction, setSubmittingAction] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !applicationId) return;

    const fetchDetail = async () => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await authFetch(`/api/leave/applications/${applicationId}`);
        if (res.ok) {
          const data = await res.json();
          setApp(data.application);
        } else {
          setErrorMsg('Failed to load application details');
        }
      } catch (err) {
        console.error('Error fetching application detail:', err);
        setErrorMsg('Network error loading application');
      } finally {
        setLoading(false);
      }
    };

    fetchDetail();
    setActionType(null);
    setActionComments('');
  }, [isOpen, applicationId]);

  const handleAction = async () => {
    if (!app || !actionType) return;
    if (actionType === 'REJECT' && !actionComments.trim()) {
      setErrorMsg('Rejection reason is mandatory');
      return;
    }

    setSubmittingAction(true);
    setErrorMsg(null);

    try {
      let endpoint = '';
      let method = 'POST';
      let payload: any = {};

      if (actionType === 'APPROVE') {
        endpoint = `/api/leave/approvals/${app.id}/approve`;
        payload = { comments: actionComments };
      } else if (actionType === 'REJECT') {
        endpoint = `/api/leave/approvals/${app.id}/reject`;
        payload = { reason: actionComments };
      } else if (actionType === 'CANCEL') {
        endpoint = `/api/leave/applications/${app.id}/cancel`;
        method = 'PATCH';
        payload = { reason: actionComments || 'Cancellation requested' };
      }

      const res = await authFetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        onActionComplete();
        onClose();
      } else {
        const err = await res.json();
        setErrorMsg(err.error || `Failed to ${actionType.toLowerCase()} application`);
      }
    } catch (err: any) {
      console.error('Action error:', err);
      setErrorMsg('Error processing action');
    } finally {
      setSubmittingAction(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'APPROVED':
        return <span className="px-2.5 py-1 text-xs font-semibold text-emerald-700 bg-emerald-100 rounded-full">Approved</span>;
      case 'PENDING_APPROVAL':
        return <span className="px-2.5 py-1 text-xs font-semibold text-amber-700 bg-amber-100 rounded-full">Pending Approval</span>;
      case 'REJECTED':
        return <span className="px-2.5 py-1 text-xs font-semibold text-rose-700 bg-rose-100 rounded-full">Rejected</span>;
      case 'CANCELLED':
        return <span className="px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-200 rounded-full">Cancelled</span>;
      case 'WITHDRAWN':
        return <span className="px-2.5 py-1 text-xs font-semibold text-slate-500 bg-slate-100 rounded-full">Withdrawn</span>;
      default:
        return <span className="px-2.5 py-1 text-xs font-semibold text-slate-600 bg-slate-100 rounded-full">{formatStatusLabel(status)}</span>;
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={app ? `Leave Application #${app.applicationNumber}` : 'Application Details'}
      maxWidth="3xl"
    >
      {loading ? (
        <div className="py-12 text-center text-slate-400 text-sm">Loading application...</div>
      ) : !app ? (
        <div className="py-8 text-center text-rose-500 text-sm">Application record not found.</div>
      ) : (
        <div className="space-y-5 text-sm text-slate-700">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Header Summary */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold"
                style={{ backgroundColor: app.colorCode || '#2563EB' }}
              >
                {app.leaveTypeName ? app.leaveTypeName.charAt(0).toUpperCase() : <Calendar className="w-5 h-5" />}
              </div>
              <div>
                <h4 className="font-bold text-slate-900">{app.employeeName}</h4>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="font-mono">{app.employeeCode}</span>
                  <span>•</span>
                  <span>{app.departmentName}</span>
                </div>
              </div>
            </div>

            <div className="text-right">
              {getStatusBadge(app.status)}
              <div className="text-xs text-slate-500 mt-1">
                Requested on {app.submittedAt ? formatDate(app.submittedAt) : '—'}
              </div>
            </div>
          </div>

          {/* Details Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-3 bg-white border border-slate-200 rounded-xl text-xs">
            <div>
              <span className="text-slate-400 block mb-0.5">Leave Type</span>
              <span className="font-bold text-slate-800">{app.leaveTypeName}</span>
            </div>
            <div>
              <span className="text-slate-400 block mb-0.5">Duration</span>
              <span className="font-bold text-blue-700">{app.workingDaysDeducted} Working Days</span>
              <span className="text-slate-400 block text-[11px]">({app.totalCalendarDays} calendar days)</span>
            </div>
            <div>
              <span className="text-slate-400 block mb-0.5">From Date</span>
              <span className="font-bold text-slate-800">{formatDate(app.fromDate)}</span>
            </div>
            <div>
              <span className="text-slate-400 block mb-0.5">To Date</span>
              <span className="font-bold text-slate-800">{formatDate(app.toDate)}</span>
            </div>
          </div>

          {/* Reason & Emergency Info */}
          <div className="space-y-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs">
            <div>
              <span className="font-semibold text-slate-600 block mb-1">Reason for Leave:</span>
              <p className="text-slate-800 bg-white p-2.5 rounded border border-slate-200">{app.reason}</p>
            </div>

            {(app.contactDuringLeave || app.addressDuringLeave) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                {app.contactDuringLeave && (
                  <div>
                    <span className="font-semibold text-slate-600 block">Contact Phone:</span>
                    <span className="text-slate-800">{app.contactDuringLeave}</span>
                  </div>
                )}
                {app.addressDuringLeave && (
                  <div>
                    <span className="font-semibold text-slate-600 block">Station / Address:</span>
                    <span className="text-slate-800">{app.addressDuringLeave}</span>
                  </div>
                )}
              </div>
            )}

            {(app.supportingDocumentUrl || app.supportingDocumentName) && (
              <div className="pt-2 border-t border-slate-200">
                <DocumentAttachmentViewer
                  documents={app.supportingDocumentUrl || []}
                  documentName={app.supportingDocumentName || 'Supporting_Document'}
                  label="Attached Supporting Document"
                />
              </div>
            )}
          </div>

          {/* Itemized Days */}
          {app.days && app.days.length > 0 && (
            <div>
              <h5 className="font-semibold text-xs text-slate-700 mb-2">Itemized Dates Breakdown</h5>
              <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs">
                {app.days.map((d, i) => (
                  <div key={i} className="px-3 py-1.5 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-slate-700">{formatDate(d.leaveDate)}</span>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                          d.dayType === 'HOLIDAY'
                            ? 'bg-purple-100 text-purple-700'
                            : d.dayType === 'WEEKLY_OFF'
                            ? 'bg-amber-100 text-amber-800'
                            : d.dayType === 'SANDWICH_HOLIDAY' || d.dayType === 'SANDWICH_WEEKLY_OFF'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {formatStatusLabel(d.dayType)} {d.holidayOrOffReason && `(${d.holidayOrOffReason})`}
                      </span>
                    </div>
                    <span className={`font-semibold ${d.isCounted ? 'text-slate-800' : 'text-slate-400 line-through'}`}>
                      {d.leaveUnits} day
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Approval History Timeline */}
          {app.history && app.history.length > 0 && (
            <div>
              <h5 className="font-semibold text-xs text-slate-700 mb-2">Approval Trail & Audit History</h5>
              <div className="space-y-2 border border-slate-200 rounded-lg p-3 bg-white text-xs">
                {app.history.map((h, i) => (
                  <div key={i} className="flex items-start gap-3">
                    <div className="w-2 h-2 rounded-full bg-blue-500 mt-1.5 shrink-0" />
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-800">{h.levelName}</span>
                        <span className="text-[11px] text-slate-400">
                          {h.actionDate ? formatDateTime(h.actionDate) : '—'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span
                          className={`font-semibold text-[10px] px-1.5 py-0.5 rounded ${
                            h.action === 'APPROVED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : h.action === 'REJECTED'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {formatActionLabel(h.action)}
                        </span>
                        <span className="text-slate-600">by {h.approverName}</span>
                      </div>
                      {h.comments && <p className="text-slate-500 italic mt-1">"{h.comments}"</p>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Action Trigger Panels */}
          {actionType && (
            <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl space-y-2">
              <label className="block text-xs font-semibold text-slate-800">
                {actionType === 'APPROVE' && 'Approval Remarks (Optional)'}
                {actionType === 'REJECT' && 'Mandatory Reason for Rejection *'}
                {actionType === 'CANCEL' && 'Reason for Cancellation *'}
              </label>
              <textarea
                value={actionComments}
                onChange={(e) => setActionComments(e.target.value)}
                rows={2}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-blue-500"
                placeholder={actionType === 'REJECT' ? 'Specify reasons why leave is denied...' : 'Enter comments...'}
                required={actionType === 'REJECT'}
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActionType(null)}
                  className="px-3 py-1.5 border border-slate-300 bg-white rounded-lg text-xs font-medium text-slate-700"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={handleAction}
                  disabled={submittingAction || (actionType === 'REJECT' && !actionComments.trim())}
                  className={`px-4 py-1.5 rounded-lg text-xs font-medium text-white shadow-sm transition-colors ${
                    actionType === 'APPROVE'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : actionType === 'REJECT'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-amber-600 hover:bg-amber-700'
                  }`}
                >
                  {submittingAction ? 'Processing...' : `Confirm ${formatActionLabel(actionType)}`}
                </button>
              </div>
            </div>
          )}

          {/* Bottom Action Buttons */}
          {!actionType && (
            <div className="flex items-center justify-between pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 border border-slate-300 text-slate-700 hover:bg-slate-100 rounded-lg text-xs font-medium"
              >
                Close
              </button>

              <div className="flex items-center gap-2">
                {app.status === 'PENDING_APPROVAL' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setActionType('REJECT')}
                      className="px-3.5 py-2 border border-rose-300 text-rose-700 hover:bg-rose-50 rounded-lg text-xs font-medium flex items-center gap-1.5"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => setActionType('APPROVE')}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-medium shadow-sm flex items-center gap-1.5"
                    >
                      <CheckCircle className="w-3.5 h-3.5" /> Approve
                    </button>
                  </>
                )}

                {app.status === 'APPROVED' && app.cancellationStatus === 'NONE' && (
                  <button
                    type="button"
                    onClick={() => setActionType('CANCEL')}
                    className="px-3.5 py-2 border border-amber-300 text-amber-800 hover:bg-amber-50 rounded-lg text-xs font-medium flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Request Cancellation
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
};
