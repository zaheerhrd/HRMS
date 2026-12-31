import React, { useState } from 'react';
import { X, Scale, AlertTriangle, FileText, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import type { DisciplineCase, DisciplinaryDecisionType } from '../../types/discipline.ts';

interface RecordDecisionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  disciplineCase: DisciplineCase | null;
}

export const RecordDecisionModal: React.FC<RecordDecisionModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  disciplineCase,
}) => {
  const { authFetch } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [decisionDate, setDecisionDate] = useState(new Date().toISOString().split('T')[0]);
  const [decisionType, setDecisionType] = useState<DisciplinaryDecisionType>('WARNING');
  const [allegationsEstablished, setAllegationsEstablished] = useState('');
  const [findings, setFindings] = useState('');
  const [evidenceConsidered, setEvidenceConsidered] = useState('');
  const [reasoning, setReasoning] = useState('');
  const [prescribedAction, setPrescribedAction] = useState('');
  const [durationMonths, setDurationMonths] = useState(6);
  const [appealAllowed, setAppealAllowed] = useState(true);
  const [appealDeadlineDays, setAppealDeadlineDays] = useState(15);

  if (!isOpen || !disciplineCase) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!allegationsEstablished.trim() || !findings.trim() || !reasoning.trim()) {
      setError('Allegations established, findings, and reasoning are required');
      return;
    }

    try {
      setSubmitting(true);
      const res = await authFetch('/api/discipline/decisions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caseId: disciplineCase.id,
          decisionDate,
          decisionType,
          allegationsEstablished,
          findings,
          evidenceConsidered,
          reasoning,
          prescribedAction,
          durationMonths: Number(durationMonths) || null,
          appealAllowed,
          appealDeadlineDays: Number(appealDeadlineDays) || 15,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to record decision');
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Error recording formal decision');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-3xl w-full p-6 text-slate-200 shadow-2xl relative my-8 max-h-[90vh] overflow-y-auto custom-scrollbar">
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Scale className="w-5 h-5 text-indigo-400" />
              <span>Record Formal Disciplinary Decision</span>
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
              <label className="block text-xs font-semibold text-slate-300 mb-1">Decision Date</label>
              <input
                type="date"
                value={decisionDate}
                onChange={(e) => setDecisionDate(e.target.value)}
                required
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Formal Decision Determination <span className="text-red-400">*</span>
              </label>
              <select
                value={decisionType}
                onChange={(e) => setDecisionType(e.target.value as any)}
                required
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-indigo-500"
              >
                <option value="WARNING">Formal Written Warning</option>
                <option value="FINAL_WARNING">Final Written Warning</option>
                <option value="COUNSELLING">Mandatory Counselling & Coaching</option>
                <option value="PENALTY">Corrective Action Plan</option>
                <option value="SUSPENSION">Disciplinary Suspension</option>
                <option value="RECOVERY">Financial Restitution Recovery</option>
                <option value="NO_VIOLATION_ESTABLISHED">No Violation Established (Exonerated)</option>
                <option value="CASE_CLOSED_NO_ACTION">Case Closed with No Further Action</option>
                <option value="OTHER_APPROVED_ACTION">Other Approved Management Action</option>
                <option value="TERMINATION_RECOMMENDATION">Recommendation for Termination (Requires Management Review)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Observation / Validity Months</label>
              <input
                type="number"
                min={1}
                max={36}
                value={durationMonths}
                onChange={(e) => setDurationMonths(Number(e.target.value))}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Established Findings vs Allegations <span className="text-red-400">*</span>
            </label>
            <textarea
              rows={3}
              placeholder="Explicitly identify which allegations were established and which were unproven or dropped..."
              value={allegationsEstablished}
              onChange={(e) => setAllegationsEstablished(e.target.value)}
              required
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Factual Findings & Summary <span className="text-red-400">*</span>
            </label>
            <textarea
              rows={3}
              placeholder="State the objective findings reached after reviewing notice responses, interview records, and documents..."
              value={findings}
              onChange={(e) => setFindings(e.target.value)}
              required
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Legal & Policy Reasoning for Determination <span className="text-red-400">*</span>
            </label>
            <textarea
              rows={3}
              placeholder="Reference relevant company policy clauses, code of conduct, and justification for proportionality of action..."
              value={reasoning}
              onChange={(e) => setReasoning(e.target.value)}
              required
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Prescribed Corrective Action / Sanction Particulars
            </label>
            <input
              type="text"
              placeholder="e.g. Issue Written Warning + Mandatory Safety Re-training within 14 days"
              value={prescribedAction}
              onChange={(e) => setPrescribedAction(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-indigo-500"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-3 bg-slate-950 border border-slate-800 rounded-lg">
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="appealAllowed"
                checked={appealAllowed}
                onChange={(e) => setAppealAllowed(e.target.checked)}
                className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-700 bg-slate-900"
              />
              <label htmlFor="appealAllowed" className="text-xs font-medium text-slate-300">
                Allow Right of Appeal to Appellate Authority
              </label>
            </div>

            {appealAllowed && (
              <div className="flex items-center gap-2">
                <label className="text-xs font-medium text-slate-400 shrink-0">Appeal Window (Days):</label>
                <input
                  type="number"
                  min={5}
                  max={60}
                  value={appealDeadlineDays}
                  onChange={(e) => setAppealDeadlineDays(Number(e.target.value))}
                  className="w-24 bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-white text-center"
                />
              </div>
            )}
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
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white flex items-center gap-1.5 disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {submitting ? 'Recording...' : 'Record Decision'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
