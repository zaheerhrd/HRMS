import React, { useState, useEffect } from 'react';
import {
  FileText,
  Plus,
  CheckCircle2,
  AlertCircle,
  X,
  Send,
  RefreshCw,
  Download,
  Calendar,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useEss } from './EssContext.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const EssHrRequestsSubView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedEmployeeId, language } = useEss();

  const [requests, setRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);

  // Form
  const [requestType, setRequestType] = useState('SALARY_CERTIFICATE');
  const [priority, setPriority] = useState('MEDIUM');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [requiredByDate, setRequiredByDate] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const isUrdu = language === 'ur';

  const fetchHrRequests = async () => {
    try {
      setLoading(true);
      const url = selectedEmployeeId
        ? `/api/ess/hr-requests?asEmployeeId=${selectedEmployeeId}`
        : '/api/ess/hr-requests';
      const res = await authFetch(url);
      if (res.ok) {
        const json = await res.json();
        setRequests(json.requests || []);
      }
    } catch (err) {
      console.error('Failed to load HR requests:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHrRequests();
  }, [selectedEmployeeId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) {
      setFeedback({ type: 'error', message: 'Subject and description are required.' });
      return;
    }

    try {
      setSubmitting(true);
      setFeedback(null);

      const res = await authFetch('/api/ess/hr-requests', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(selectedEmployeeId ? { 'x-ess-employee-id': selectedEmployeeId } : {}),
        },
        body: JSON.stringify({
          requestType,
          priority,
          subject,
          description,
          requiredByDate: requiredByDate || null,
        }),
      });

      if (res.ok) {
        setFeedback({
          type: 'success',
          message: 'HR Service Request submitted successfully to HR Operations!',
        });
        await fetchHrRequests();
        setTimeout(() => {
          setIsApplyModalOpen(false);
          setFeedback(null);
          setSubject('');
          setDescription('');
          setRequiredByDate('');
        }, 2000);
      } else {
        const err = await res.json();
        setFeedback({ type: 'error', message: err.error || 'Failed to submit HR request.' });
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
            {isUrdu ? 'ایچ آر سروس کی درخواستیں' : 'HR Letters & Certificate Service Requests'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Request salary certificates, employment verifications, experience letters, and visa NOCs.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsApplyModalOpen(true)}
          className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center justify-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{isUrdu ? 'نئی سروس کی درخواست' : 'Request HR Document'}</span>
        </button>
      </div>

      {/* Requests Ledger */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <FileText className="w-4 h-4 text-indigo-600" />
            <span>Service Requests Log</span>
          </h3>
          <span className="text-xs text-slate-500">{requests.length} requests</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Request #</th>
                <th className="py-3 px-4">Service Type</th>
                <th className="py-3 px-4">Subject</th>
                <th className="py-3 px-4">Priority</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">HR Remarks / Issued Doc</th>
                <th className="py-3 px-4">Submission Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-600" />
                    <span>Loading requests...</span>
                  </td>
                </tr>
              ) : requests.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No HR service requests submitted yet.
                  </td>
                </tr>
              ) : (
                requests.map((r: any) => {
                  const statusColors: Record<string, string> = {
                    PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
                    IN_PROGRESS: 'bg-sky-50 text-sky-700 border-sky-200',
                    COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                    REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
                  };

                  return (
                    <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {r.requestNumber}
                      </td>
                      <td className="py-3 px-4 text-slate-700 font-medium">
                        {r.requestType}
                      </td>
                      <td className="py-3 px-4 text-slate-800 font-semibold">
                        {r.subject}
                      </td>
                      <td className="py-3 px-4">
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                          {r.priority}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${statusColors[r.status] || 'bg-slate-50 text-slate-700'}`}>
                          {formatStatusLabel(r.status)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {r.issuedDocUrl ? (
                          <a
                            href={r.issuedDocUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-indigo-600 hover:text-indigo-800 font-semibold inline-flex items-center gap-1"
                          >
                            <Download className="w-3 h-3" />
                            <span>Download Issued Letter</span>
                          </a>
                        ) : (
                          <span>{r.hrResponse || 'In processing by HR'}</span>
                        )}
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

      {/* Modal: Request HR Service */}
      {isApplyModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <FileText className="w-4 h-4 text-indigo-600" />
                <span>Submit HR Service Request</span>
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
                <label className="text-xs font-semibold text-slate-700 block mb-1">Service / Letter Type *</label>
                <select
                  value={requestType}
                  onChange={(e) => setRequestType(e.target.value)}
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 bg-white"
                >
                  <option value="SALARY_CERTIFICATE">Salary Certificate (For Bank / Embassy)</option>
                  <option value="EMPLOYMENT_VERIFICATION">Employment Verification Letter</option>
                  <option value="EXPERIENCE_CERTIFICATE">Service / Experience Certificate</option>
                  <option value="VISA_NOC">Visa No Objection Certificate (NOC)</option>
                  <option value="BANK_ACCOUNT_LETTER">Bank Account Opening Letter</option>
                  <option value="DUPLICATE_ID_CARD">Duplicate Employee ID Card Issuance</option>
                  <option value="OTHER">Other Configured HR Service</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Urgency / Priority *</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 bg-white"
                  >
                    <option value="LOW">Low (Standard 3-5 days)</option>
                    <option value="MEDIUM">Medium (2-3 business days)</option>
                    <option value="HIGH">High (Urgent / 24 hours)</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Required By Date</label>
                  <input
                    type="date"
                    value={requiredByDate}
                    onChange={(e) => setRequiredByDate(e.target.value)}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Subject / Addressed To *</label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. Salary Certificate addressed 'To Whom It May Concern' for Visa"
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Detailed Requirements & Notes *</label>
                <textarea
                  required
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Specify any special details (e.g. Include gross salary figure, mention plant designation, etc.)..."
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
