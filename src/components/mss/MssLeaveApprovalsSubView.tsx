import React, { useState, useEffect } from 'react';
import { useMss } from './MssContext.tsx';
import { DocumentAttachmentViewer } from '../common/DocumentAttachmentField.tsx';
import {
  Calendar,
  CheckCircle2,
  XCircle,
  Clock,
  AlertCircle,
  FileText,
  User,
  Building2,
  RefreshCw,
  MessageSquare,
  ShieldAlert,
} from 'lucide-react';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const MssLeaveApprovalsSubView: React.FC = () => {
  const { mssFetch, activeManagerId, refreshScope } = useMss();
  const [leaves, setLeaves] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionModal, setActionModal] = useState<{
    isOpen: boolean;
    application: any;
    type: 'APPROVE' | 'REJECT';
  }>({ isOpen: false, application: null, type: 'APPROVE' });
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const fetchPendingLeaves = async () => {
    try {
      setLoading(true);
      const res = await mssFetch('/api/mss/leaves/pending');
      if (res.ok) {
        setLeaves(await res.json());
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPendingLeaves();
  }, [activeManagerId]);

  const handleOpenAction = (app: any, type: 'APPROVE' | 'REJECT') => {
    setActionModal({ isOpen: true, application: app, type });
    setRemarks(type === 'APPROVE' ? 'Approved by Manager' : '');
    setActionError(null);
  };

  const handleConfirmAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionModal.application) return;

    if (actionModal.type === 'REJECT' && !remarks.trim()) {
      setActionError('Rejection remarks/reason are required.');
      return;
    }

    try {
      setSubmitting(true);
      setActionError(null);
      const endpoint =
        actionModal.type === 'APPROVE'
          ? `/api/mss/leaves/${actionModal.application.id}/approve`
          : `/api/mss/leaves/${actionModal.application.id}/reject`;

      const res = await mssFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ remarks }),
      });

      if (res.ok) {
        setActionModal({ isOpen: false, application: null, type: 'APPROVE' });
        await fetchPendingLeaves();
        await refreshScope();
      } else {
        const err = await res.json();
        setActionError(err.error || 'Operation failed');
      }
    } catch (err: any) {
      setActionError(err.message || 'An unexpected error occurred');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Calendar className="w-5 h-5 text-indigo-600" />
            <span>Pending Leave Approvals</span>
          </h2>
          <p className="text-xs text-slate-500">
            Review and decide on leave applications submitted by your authorized team members
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="px-3 py-1 text-xs font-bold rounded-lg bg-amber-50 text-amber-700 border border-amber-200">
            {leaves.length} Pending Actions
          </span>
          <button
            type="button"
            onClick={fetchPendingLeaves}
            className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main List */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400 text-xs flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-indigo-600" />
            <span>Loading pending leave applications...</span>
          </div>
        ) : leaves.length === 0 ? (
          <div className="p-12 text-center text-slate-400 text-xs space-y-1">
            <p className="font-semibold text-slate-700">All clear! No pending leave requests.</p>
            <p className="text-[11px]">Any leave submitted by your team will appear here for review.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {leaves.map((app) => (
              <div key={app.id} className="p-5 hover:bg-slate-50/70 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-2 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm text-slate-900">{app.employeeName}</span>
                    <span className="px-2 py-0.5 bg-slate-100 text-slate-600 text-[10px] font-mono rounded-md">
                      {app.employeeCode}
                    </span>
                    <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 text-[10px] font-bold rounded-md border border-indigo-200">
                      {app.leaveTypeName}
                    </span>
                    {app.isHalfDay && (
                      <span className="px-2 py-0.5 bg-amber-50 text-amber-700 text-[10px] font-bold rounded-md border border-amber-200">
                        Half Day ({formatStatusLabel(app.halfDayType)})
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                    <div className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span className="font-semibold text-slate-700">
                        {formatDate(app.fromDate)} to {formatDate(app.toDate)}
                      </span>
                      <span>({app.workingDaysDeducted} day{Number(app.workingDaysDeducted) > 1 ? 's' : ''})</span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-slate-400" />
                      <span>{app.departmentName}</span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>Submitted: {formatDate(app.submittedAt)}</span>
                    </div>
                  </div>

                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs text-slate-700">
                    <span className="font-semibold text-slate-500 block text-[10px] uppercase">Stated Reason:</span>
                    <p className="mt-0.5">{app.reason}</p>
                  </div>

                  {(app.supportingDocumentUrl || app.supportingDocumentName) && (
                    <div className="pt-1">
                      <DocumentAttachmentViewer
                        documents={app.supportingDocumentUrl || []}
                        documentName={app.supportingDocumentName || 'Supporting_Document'}
                        label="Attached Document"
                      />
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="flex items-center gap-2.5 self-end lg:self-center">
                  <button
                    type="button"
                    onClick={() => handleOpenAction(app, 'REJECT')}
                    className="px-3.5 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-colors flex items-center gap-1.5"
                  >
                    <XCircle className="w-3.5 h-3.5 text-rose-600" />
                    <span>Reject</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenAction(app, 'APPROVE')}
                    className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Approve Leave</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Decision Modal */}
      {actionModal.isOpen && actionModal.application && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95">
            <div
              className={`p-5 text-white ${
                actionModal.type === 'APPROVE' ? 'bg-indigo-600' : 'bg-rose-600'
              }`}
            >
              <h3 className="text-base font-bold flex items-center gap-2">
                {actionModal.type === 'APPROVE' ? (
                  <>
                    <CheckCircle2 className="w-5 h-5" />
                    <span>Confirm Leave Approval</span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-5 h-5" />
                    <span>Reject Leave Application</span>
                  </>
                )}
              </h3>
              <p className="text-xs text-white/80 mt-1">
                {actionModal.application.employeeName} • {actionModal.application.leaveTypeName} (
                {actionModal.application.workingDaysDeducted} days)
              </p>
            </div>

            <form onSubmit={handleConfirmAction} className="p-5 space-y-4 text-xs">
              {actionError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{actionError}</span>
                </div>
              )}

              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">
                  {actionModal.type === 'APPROVE' ? 'Manager Approval Remarks' : 'Reason for Rejection *'}
                </label>
                <textarea
                  rows={3}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder={
                    actionModal.type === 'APPROVE'
                      ? 'Add any comments or conditions for approval...'
                      : 'Please provide clear feedback for the employee on why this leave cannot be granted...'
                  }
                  required={actionModal.type === 'REJECT'}
                  className="w-full p-3 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 bg-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setActionModal({ isOpen: false, application: null, type: 'APPROVE' })}
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`px-4 py-2 text-xs font-bold text-white rounded-xl shadow-xs transition-colors flex items-center gap-1.5 ${
                    actionModal.type === 'APPROVE'
                      ? 'bg-indigo-600 hover:bg-indigo-500'
                      : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {submitting ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : actionModal.type === 'APPROVE' ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {submitting
                      ? 'Processing...'
                      : actionModal.type === 'APPROVE'
                      ? 'Confirm Approval'
                      : 'Confirm Rejection'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
