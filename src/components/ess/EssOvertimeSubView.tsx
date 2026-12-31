import React, { useState, useEffect } from 'react';
import {
  Clock,
  Plus,
  CheckCircle2,
  AlertCircle,
  X,
  Send,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useEss } from './EssContext.tsx';
import { formatDate } from '../../utils/dateUtils.ts';

export const EssOvertimeSubView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedEmployeeId, language } = useEss();

  const [records, setRecords] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);

  // Form
  const [requestedDate, setRequestedDate] = useState(new Date().toISOString().split('T')[0]);
  const [expectedHours, setExpectedHours] = useState('2');
  const [reason, setReason] = useState('');
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const isUrdu = language === 'ur';

  const fetchOvertime = async () => {
    try {
      setLoading(true);
      const url = selectedEmployeeId
        ? `/api/ess/overtime?asEmployeeId=${selectedEmployeeId}`
        : '/api/ess/overtime';
      const res = await authFetch(url);
      if (res.ok) {
        const json = await res.json();
        setRecords(json.records || []);
        setSummary(json.summary || null);
      }
    } catch (err) {
      console.error('Failed to load overtime:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOvertime();
  }, [selectedEmployeeId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requestedDate || !expectedHours || !reason.trim()) {
      setFeedback({ type: 'error', message: 'Date, expected hours, and justification are required.' });
      return;
    }

    try {
      setSubmitting(true);
      setFeedback(null);

      const res = await authFetch('/api/ess/overtime/request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(selectedEmployeeId ? { 'x-ess-employee-id': selectedEmployeeId } : {}),
        },
        body: JSON.stringify({
          requestedDate,
          expectedHours,
          reason,
          remarks,
        }),
      });

      if (res.ok) {
        setFeedback({
          type: 'success',
          message: 'Prior overtime authorization request submitted for supervisor approval!',
        });
        await fetchOvertime();
        setTimeout(() => {
          setIsApplyModalOpen(false);
          setFeedback(null);
          setReason('');
          setRemarks('');
        }, 2000);
      } else {
        const err = await res.json();
        setFeedback({ type: 'error', message: err.error || 'Failed to submit overtime request.' });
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
            {isUrdu ? 'اوور ٹائم اور پیشگی منظوری' : 'My Overtime & Authorization Requests'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Overtime is calculated against actual biometric punches and requires prior supervisor authorization.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsApplyModalOpen(true)}
          className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center justify-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{isUrdu ? 'اوور ٹائم کی پیشگی اجازت' : 'Request Prior Overtime'}</span>
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <span className="text-xs font-semibold text-slate-500">Total Approved Overtime</span>
          <div className="text-2xl font-bold text-indigo-700 mt-2">
            {summary?.totalOtHours || 0} <span className="text-sm font-normal text-slate-500">hours</span>
          </div>
          <p className="text-xs text-slate-500 mt-1">Processed towards monthly payroll registers</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <span className="text-xs font-semibold text-slate-500">Logged Shifts / Sessions</span>
          <div className="text-2xl font-bold text-slate-900 mt-2">
            {summary?.recordsCount || 0} <span className="text-sm font-normal text-slate-500">shifts</span>
          </div>
          <p className="text-xs text-slate-500 mt-1">Overtime shifts on normal, weekly off, or holidays</p>
        </div>
      </div>

      {/* Overtime Ledger */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Clock className="w-4 h-4 text-indigo-600" />
            <span>Overtime Shift Ledger</span>
          </h3>
          <span className="text-xs text-slate-500">{records.length} shifts</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Raw OT Mins</th>
                <th className="py-3 px-4">Approved OT Mins</th>
                <th className="py-3 px-4">Rate Multiplier</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Remarks / Purpose</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-600" />
                    <span>Loading overtime records...</span>
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No overtime records found for this period.
                  </td>
                </tr>
              ) : (
                records.map((r: any) => {
                  const statusColors: Record<string, string> = {
                    PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
                    APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                    REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
                  };

                  return (
                    <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {formatDate(r.overtimeDate)}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {r.rawOtMinutes} mins ({(Number(r.rawOtMinutes || 0) / 60).toFixed(1)} hrs)
                      </td>
                      <td className="py-3 px-4 font-bold text-indigo-700">
                        {r.approvedOtMinutes > 0 ? `${r.approvedOtMinutes} mins (${(Number(r.approvedOtMinutes) / 60).toFixed(1)} hrs)` : 'Pending'}
                      </td>
                      <td className="py-3 px-4 text-slate-700 font-medium">
                        {r.otRateMultiplier ? `${r.otRateMultiplier}x (Statutory Double Rate)` : '1.5x'}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${statusColors[r.approvalStatus] || 'bg-slate-50 text-slate-700'}`}>
                          {r.approvalStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600 max-w-xs truncate" title={r.remarks}>
                        {r.remarks || 'Standard production overtime'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Request Prior OT */}
      {isApplyModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Clock className="w-4 h-4 text-indigo-600" />
                <span>Request Prior Overtime Authorization</span>
              </h3>
              <button
                onClick={() => setIsApplyModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 mt-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Overtime Date *</label>
                  <input
                    type="date"
                    required
                    value={requestedDate}
                    onChange={(e) => setRequestedDate(e.target.value)}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Expected Hours *</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="12"
                    required
                    value={expectedHours}
                    onChange={(e) => setExpectedHours(e.target.value)}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Production / Job Reason *</label>
                <input
                  type="text"
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Urgent machine batch run or month-end inventory closing"
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Remarks & Details</label>
                <textarea
                  rows={2}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Additional supervisor notes or project reference..."
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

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
                  <span>{submitting ? 'Submitting...' : 'Submit Request'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
