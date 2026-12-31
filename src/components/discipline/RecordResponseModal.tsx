import React, { useState } from 'react';
import { X, CheckCircle, AlertTriangle, FileText } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import type { DisciplineCase, DisciplineShowCauseNotice } from '../../types/discipline.ts';

interface RecordResponseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  disciplineCase: DisciplineCase | null;
  notices?: DisciplineShowCauseNotice[];
}

export const RecordResponseModal: React.FC<RecordResponseModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  disciplineCase,
  notices = [],
}) => {
  const { authFetch } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [noticeId, setNoticeId] = useState(notices[0]?.id || '');
  const [responseDate, setResponseDate] = useState(new Date().toISOString().split('T')[0]);
  const [responseText, setResponseText] = useState('');
  const [submittedBy, setSubmittedBy] = useState<'EMPLOYEE' | 'REPRESENTATIVE' | 'HR_ASSISTED'>('EMPLOYEE');

  if (!isOpen || !disciplineCase) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!responseText.trim()) {
      setError('Response text is required');
      return;
    }

    try {
      setSubmitting(true);
      const res = await authFetch('/api/discipline/responses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caseId: disciplineCase.id,
          noticeId: noticeId || null,
          responseDate,
          responseText,
          submittedBy,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to record response');
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Error recording employee response');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-2xl w-full p-6 text-slate-200 shadow-2xl relative my-8">
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <span className="text-blue-400">Record Employee Response</span>
              <span className="text-xs bg-slate-800 text-slate-400 px-2 py-0.5 rounded font-mono">
                {disciplineCase.caseNumber}
              </span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Employee: {disciplineCase.employeeName} ({disciplineCase.employeeCode})
            </p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 p-3 bg-red-900/30 border border-red-500/40 rounded-lg text-red-300 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Linked Show Cause Notice</label>
              <select
                value={noticeId}
                onChange={(e) => setNoticeId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-blue-500"
              >
                <option value="">-- Standalone Response --</option>
                {notices.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.noticeNumber} ({n.noticeDate})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Response Date</label>
              <input
                type="date"
                value={responseDate}
                onChange={(e) => setResponseDate(e.target.value)}
                required
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Submitted By</label>
              <select
                value={submittedBy}
                onChange={(e) => setSubmittedBy(e.target.value as any)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-blue-500"
              >
                <option value="EMPLOYEE">Employee (Direct)</option>
                <option value="REPRESENTATIVE">Legal / Employee Representative</option>
                <option value="HR_ASSISTED">HR Assisted Scribe</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Employee Explanation / Written Defense <span className="text-red-400">*</span>
            </label>
            <textarea
              rows={6}
              placeholder="Enter full statement of the employee explaining the circumstances or contesting the allegations..."
              value={responseText}
              onChange={(e) => setResponseText(e.target.value)}
              required
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-blue-500"
            />
          </div>

          <div className="pt-4 border-t border-slate-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-1.5 disabled:opacity-50"
            >
              <CheckCircle className="w-3.5 h-3.5" />
              {submitting ? 'Recording...' : 'Record Response'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
