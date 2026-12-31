import React, { useState } from 'react';
import { X, Send, AlertTriangle, Calendar, FileText } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import type { DisciplineCase } from '../../types/discipline.ts';

interface IssueShowCauseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  disciplineCase: DisciplineCase | null;
}

export const IssueShowCauseModal: React.FC<IssueShowCauseModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  disciplineCase,
}) => {
  const { authFetch } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [noticeDate, setNoticeDate] = useState(new Date().toISOString().split('T')[0]);
  const [responseDueDays, setResponseDueDays] = useState(7);
  const [allegationsSummary, setAllegationsSummary] = useState(disciplineCase?.allegedViolation || '');
  const [detailedParticulars, setDetailedParticulars] = useState(disciplineCase?.description || '');
  const [requiredResponseNotes, setRequiredResponseNotes] = useState(
    'You are required to submit your written explanation within the stipulated days showing cause why disciplinary action should not be taken against you.'
  );
  const [deliveryMethod, setDeliveryMethod] = useState<'IN_HAND' | 'PORTAL' | 'REGISTERED_POST' | 'COURIER' | 'EMAIL'>('PORTAL');

  if (!isOpen || !disciplineCase) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!allegationsSummary.trim() || !detailedParticulars.trim()) {
      setError('Allegations summary and detailed particulars are required');
      return;
    }

    try {
      setSubmitting(true);
      const res = await authFetch('/api/discipline/notices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caseId: disciplineCase.id,
          noticeDate,
          responseDueDays,
          allegationsSummary,
          detailedParticulars,
          requiredResponseNotes,
          deliveryMethod,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to issue show cause notice');
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Error issuing notice');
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
              <span className="text-amber-400">Issue Show Cause Notice</span>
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
              <label className="block text-xs font-semibold text-slate-300 mb-1">Notice Date</label>
              <input
                type="date"
                value={noticeDate}
                onChange={(e) => setNoticeDate(e.target.value)}
                required
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Response Window (Days)</label>
              <input
                type="number"
                min={3}
                max={30}
                value={responseDueDays}
                onChange={(e) => setResponseDueDays(Number(e.target.value))}
                required
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Delivery Channel</label>
              <select
                value={deliveryMethod}
                onChange={(e) => setDeliveryMethod(e.target.value as any)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-amber-500"
              >
                <option value="PORTAL">HRMS Employee Portal</option>
                <option value="IN_HAND">In-Hand Delivery with Receipt</option>
                <option value="REGISTERED_POST">Registered Postal Service</option>
                <option value="COURIER">Courier with Tracking</option>
                <option value="EMAIL">Official Company Email</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Summary of Allegations <span className="text-red-400">*</span>
            </label>
            <input
              type="text"
              value={allegationsSummary}
              onChange={(e) => setAllegationsSummary(e.target.value)}
              required
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-amber-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Detailed Specifics & Charge Particulars <span className="text-red-400">*</span>
            </label>
            <textarea
              rows={4}
              value={detailedParticulars}
              onChange={(e) => setDetailedParticulars(e.target.value)}
              required
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-amber-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">Required Response Instructions</label>
            <textarea
              rows={2}
              value={requiredResponseNotes}
              onChange={(e) => setRequiredResponseNotes(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-amber-500"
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
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-white flex items-center gap-1.5 disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              {submitting ? 'Issuing...' : 'Issue Notice'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
