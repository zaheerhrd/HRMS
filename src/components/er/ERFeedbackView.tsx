import React, { useState, useEffect } from 'react';
import { Plus, MessageSquare, CheckCircle2, Clock, Send, Eye, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { ERFeedback } from '../../types/er.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const ERFeedbackView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [feedbackList, setFeedbackList] = useState<ERFeedback[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // New Feedback Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [subject, setSubject] = useState('');
  const [feedbackText, setFeedbackText] = useState('');
  const [suggestedImprovement, setSuggestedImprovement] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Response Modal
  const [selectedFeedback, setSelectedFeedback] = useState<ERFeedback | null>(null);
  const [replyText, setReplyText] = useState('');
  const [isReplying, setIsReplying] = useState(false);

  useEffect(() => {
    loadFeedback();
  }, [selectedCompanyId]);

  const loadFeedback = async () => {
    setLoading(true);
    setError(null);
    try {
      const compParam = selectedCompanyId ? `?companyId=${selectedCompanyId}` : '';
      const res = await authFetch(`/api/er/feedback${compParam}`);
      if (!res.ok) throw new Error('Failed to load feedback');
      const data = await res.json();
      setFeedbackList(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompanyId) return;

    setIsSubmitting(true);
    try {
      const res = await authFetch('/api/er/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompanyId,
          subject,
          feedbackText,
          suggestedImprovement: suggestedImprovement || null,
          isAnonymous,
        }),
      });

      if (!res.ok) throw new Error('Failed to submit feedback');

      setIsModalOpen(false);
      setSubject('');
      setFeedbackText('');
      setSuggestedImprovement('');
      loadFeedback();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFeedback) return;

    setIsReplying(true);
    try {
      const res = await authFetch(`/api/er/feedback/${selectedFeedback.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          managementResponse: replyText,
          status: 'ACTIONED',
        }),
      });

      if (!res.ok) throw new Error('Failed to post response');

      setSelectedFeedback(null);
      setReplyText('');
      loadFeedback();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setIsReplying(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Employee Feedback & Workplace Suggestions</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Open channel for culture enhancement, policy suggestions, and constructive feedback
          </p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="px-3.5 py-1.5 text-xs font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors flex items-center gap-1.5 shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Submit Feedback</span>
        </button>
      </div>

      {/* Grid */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-slate-400 text-xs">Loading feedback entries...</div>
        ) : error ? (
          <div className="p-4 bg-red-50 text-red-700 text-xs rounded-lg m-4">{error}</div>
        ) : feedbackList.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-xs">
            No employee suggestions or feedback logged yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {feedbackList.map((fb) => (
              <div key={fb.id} className="p-4 space-y-2 hover:bg-slate-50/60 transition-colors">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded">
                      {fb.feedbackNumber}
                    </span>
                    <span className="text-xs font-semibold text-slate-700">{fb.feedbackType}</span>
                    <span className="text-xs text-slate-400">
                      by {fb.employeeName || 'Anonymous Employee'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-xs text-indigo-600">{formatStatusLabel(fb.status)}</span>
                    <button
                      onClick={() => {
                        setSelectedFeedback(fb);
                        setReplyText(fb.managementResponse || '');
                      }}
                      className="text-xs text-slate-600 hover:text-slate-900 border border-slate-200 px-2.5 py-1 rounded-md bg-white hover:bg-slate-50"
                    >
                      {fb.managementResponse ? 'Edit Response' : 'Reply'}
                    </button>
                  </div>
                </div>

                <h4 className="text-sm font-semibold text-slate-900">{fb.subject}</h4>
                <p className="text-xs text-slate-700">{fb.feedbackText}</p>

                {fb.suggestedImprovement && (
                  <div className="text-xs text-slate-600 bg-slate-50 p-2 rounded border border-slate-100">
                    <strong>Suggested Action:</strong> {fb.suggestedImprovement}
                  </div>
                )}

                {fb.managementResponse && (
                  <div className="text-xs text-emerald-800 bg-emerald-50/60 p-2.5 rounded border border-emerald-200">
                    <strong>Management Response:</strong> {fb.managementResponse}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* New Feedback Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
              <h3 className="text-base font-semibold text-slate-900">Submit Workplace Feedback</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold text-slate-800 block">Submit Anonymously</span>
                  <span className="text-[11px] text-slate-500">Hide your employee ID and name from the submission</span>
                </div>
                <input
                  type="checkbox"
                  checked={isAnonymous}
                  onChange={(e) => setIsAnonymous(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-0"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Subject</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Ergonomic improvement in Quality Lab"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Feedback & Observations</label>
                <textarea
                  required
                  rows={4}
                  placeholder="Share details, context, and impact..."
                  value={feedbackText}
                  onChange={(e) => setFeedbackText(e.target.value)}
                  className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Suggested Improvement (Optional)</label>
                <textarea
                  rows={2}
                  placeholder="What solution or process change do you recommend?"
                  value={suggestedImprovement}
                  onChange={(e) => setSuggestedImprovement(e.target.value)}
                  className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 text-xs font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
                >
                  {isSubmitting ? 'Submitting...' : 'Submit Feedback'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Response Modal */}
      {selectedFeedback && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
              <h3 className="text-base font-semibold text-slate-900">Provide Management Response</h3>
              <button onClick={() => setSelectedFeedback(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSendReply} className="p-6 space-y-4">
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <span className="text-xs font-bold text-slate-800">{selectedFeedback.subject}</span>
                <p className="text-xs text-slate-600 mt-1">{selectedFeedback.feedbackText}</p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Management Response & Action Statement
                </label>
                <textarea
                  required
                  rows={4}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Acknowledge feedback and specify planned actions or rationale..."
                  className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedFeedback(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isReplying}
                  className="px-4 py-2 text-xs font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
                >
                  {isReplying ? 'Saving...' : 'Post Response'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
