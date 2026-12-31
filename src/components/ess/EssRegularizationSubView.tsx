import React, { useState, useEffect } from 'react';
import {
  Clock,
  Plus,
  AlertCircle,
  CheckCircle2,
  X,
  Send,
  RefreshCw,
  FileCheck2,
  Paperclip,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useEss } from './EssContext.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { DocumentAttachmentField } from '../common/DocumentAttachmentField.tsx';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const EssRegularizationSubView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedEmployeeId, language } = useEss();

  const [requests, setRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);

  // Form state
  const [attendanceDate, setAttendanceDate] = useState('');
  const [regularizationType, setRegularizationType] = useState('MISSING_IN');
  const [proposedInTime, setProposedInTime] = useState('');
  const [proposedOutTime, setProposedOutTime] = useState('');
  const [reason, setReason] = useState('');
  const [supportingDocUrl, setSupportingDocUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const isUrdu = language === 'ur';

  const fetchRegularizations = async () => {
    try {
      setLoading(true);
      const url = selectedEmployeeId
        ? `/api/ess/regularization?asEmployeeId=${selectedEmployeeId}`
        : '/api/ess/regularization';
      const res = await authFetch(url);
      if (res.ok) {
        const json = await res.json();
        setRequests(json.requests || []);
      }
    } catch (err) {
      console.error('Failed to load regularizations:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRegularizations();
  }, [selectedEmployeeId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!attendanceDate || !reason.trim()) {
      setFeedback({ type: 'error', message: 'Please provide attendance date and reason.' });
      return;
    }

    try {
      setSubmitting(true);
      setFeedback(null);

      const res = await authFetch('/api/ess/regularization/apply', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(selectedEmployeeId ? { 'x-ess-employee-id': selectedEmployeeId } : {}),
        },
        body: JSON.stringify({
          attendanceDate,
          regularizationType,
          proposedInTime: proposedInTime ? `${attendanceDate}T${proposedInTime}:00` : null,
          proposedOutTime: proposedOutTime ? `${attendanceDate}T${proposedOutTime}:00` : null,
          reason,
          supportingDocumentUrl: supportingDocUrl || null,
        }),
      });

      if (res.ok) {
        setFeedback({
          type: 'success',
          message: 'Attendance regularization submitted successfully for supervisor approval!',
        });
        await fetchRegularizations();
        setTimeout(() => {
          setIsApplyModalOpen(false);
          setFeedback(null);
          setReason('');
          setSupportingDocUrl('');
        }, 2000);
      } else {
        const err = await res.json();
        setFeedback({ type: 'error', message: err.error || 'Failed to submit regularization.' });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Network error' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            {isUrdu ? 'حاضری کی درستگی کی درخواست' : 'Attendance Regularization'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Submit corrections for missing punch in, missing punch out, or attendance exceptions.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsApplyModalOpen(true)}
          className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center justify-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{isUrdu ? 'درستگی کی نئی درخواست' : 'Apply for Regularization'}</span>
        </button>
      </div>

      {/* Ledger Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Clock className="w-4 h-4 text-indigo-600" />
            <span>Regularization Requests</span>
          </h3>
          <span className="text-xs text-slate-500">{requests.length} total requests</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Attendance Date</th>
                <th className="py-3 px-4">Correction Type</th>
                <th className="py-3 px-4">Proposed Times</th>
                <th className="py-3 px-4">Reason</th>
                <th className="py-3 px-4">Document</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Submitted At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-600" />
                    <span>Loading regularizations...</span>
                  </td>
                </tr>
              ) : requests.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No regularization requests submitted yet.
                  </td>
                </tr>
              ) : (
                requests.map((r: any) => {
                  const statusColors: Record<string, string> = {
                    PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
                    APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                    REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
                  };

                  return (
                    <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-semibold text-slate-900">
                        {formatDate(r.attendanceDate)}
                      </td>
                      <td className="py-3 px-4 text-slate-700 font-medium">
                        {formatStatusLabel(r.regularizationType)}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {r.proposedInTime ? `IN: ${new Date(r.proposedInTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}
                        {r.proposedOutTime ? ` OUT: ${new Date(r.proposedOutTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}
                        {!r.proposedInTime && !r.proposedOutTime && 'Exception Waiver'}
                      </td>
                      <td className="py-3 px-4 text-slate-600 max-w-xs truncate" title={r.reason}>
                        {r.reason}
                      </td>
                      <td className="py-3 px-4">
                        {r.supportingDocumentUrl ? (
                          <a
                            href={r.supportingDocumentUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[10px] font-medium border border-indigo-200 transition-colors"
                            title="View Attached Slip"
                          >
                            <Paperclip className="w-2.5 h-2.5" />
                            <span>Slip</span>
                          </a>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${statusColors[r.status] || 'bg-slate-50 text-slate-700'}`}>
                          {formatStatusLabel(r.status)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-400">
                        {formatDate(r.createdAt)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal */}
      {isApplyModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Clock className="w-4 h-4 text-indigo-600" />
                <span>Submit Regularization Request</span>
              </h3>
              <button
                onClick={() => setIsApplyModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 mt-4">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Attendance Date *</label>
                <input
                  type="date"
                  required
                  value={attendanceDate}
                  onChange={(e) => setAttendanceDate(e.target.value)}
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Reason / Type *</label>
                <select
                  value={regularizationType}
                  onChange={(e) => setRegularizationType(e.target.value)}
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 bg-white"
                >
                  <option value="MISSING_IN">Missing IN Punch (Forgot to punch in / device failed)</option>
                  <option value="MISSING_OUT">Missing OUT Punch (Forgot to punch out)</option>
                  <option value="MISSED_BOTH">Missing Both IN & OUT Punches</option>
                  <option value="ON_OFFICIAL_DUTY">On Official Duty / Field Client Visit</option>
                  <option value="MACHINE_MALFUNCTION">Biometric Machine Not Working</option>
                  <option value="OTHER">Other Configured Attendance Exception</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Proposed IN Time</label>
                  <input
                    type="time"
                    value={proposedInTime}
                    onChange={(e) => setProposedInTime(e.target.value)}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Proposed OUT Time</label>
                  <input
                    type="time"
                    value={proposedOutTime}
                    onChange={(e) => setProposedOutTime(e.target.value)}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Detailed Explanation & Reason *</label>
                <textarea
                  required
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Explain why punch was missed or exception occurred..."
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Document Attachment */}
              <DocumentAttachmentField
                label={isUrdu ? 'متعلقہ گیٹ پاس / ڈیوٹی سلپ' : 'Supporting Slip / Gate Pass (Optional)'}
                helperText={
                  isUrdu
                    ? 'گیٹ پاس، آفیشل وزٹ سلپ، یا میڈیکل پرچی منسلک کریں (PDF, JPG, PNG)'
                    : 'Attach official gate pass, field visit duty slip, or doctor note (PDF, JPG, PNG, DOCX)'
                }
                moduleName="attendance"
                value={supportingDocUrl}
                onChange={(doc) => setSupportingDocUrl(doc ? doc.url : '')}
              />

              {feedback && (
                <div
                  className={`p-3 rounded-lg text-xs font-medium flex items-center gap-2 ${
                    feedback.type === 'success'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-rose-50 text-rose-800 border border-rose-200'
                  }`}
                >
                  {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                  <span>{feedback.message}</span>
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsApplyModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Submitting...' : 'Submit Regularization'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
