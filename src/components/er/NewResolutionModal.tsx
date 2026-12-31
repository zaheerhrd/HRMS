import React, { useState } from 'react';
import { X, AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { ERResolutionType } from '../../types/er.ts';

interface NewResolutionModalProps {
  caseItem: any | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const NewResolutionModal: React.FC<NewResolutionModalProps> = ({
  caseItem,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { authFetch } = useAuth();
  const [resolutionType, setResolutionType] = useState<ERResolutionType>('FORMAL_DECISION');
  const [decisionSummary, setDecisionSummary] = useState('');
  const [correctiveActions, setCorrectiveActions] = useState('');
  const [preventiveActions, setPreventiveActions] = useState('');
  const [responsiblePerson, setResponsiblePerson] = useState('');
  const [actionDueDate, setActionDueDate] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || !caseItem) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decisionSummary.trim()) {
      setError('Decision summary is required');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const res = await authFetch('/api/er/resolutions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caseId: caseItem.id,
          resolutionType,
          decisionSummary: decisionSummary.trim(),
          correctiveActions: correctiveActions.trim() || null,
          preventiveActions: preventiveActions.trim() || null,
          responsiblePerson: responsiblePerson.trim() || null,
          actionDueDate: actionDueDate || null,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to propose resolution');
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Propose Formal Resolution</h3>
            <p className="text-xs text-slate-500 mt-0.5">Case: {caseItem.caseNumber} - {caseItem.subject}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 text-red-700 text-xs rounded-lg border border-red-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Resolution Category</label>
            <select
              value={resolutionType}
              onChange={(e) => setResolutionType(e.target.value as ERResolutionType)}
              className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800"
            >
              <option value="FORMAL_DECISION">Formal Decision & Finding</option>
              <option value="INFORMAL_SETTLEMENT">Informal Settlement Accord</option>
              <option value="POLICY_CLARIFICATION">Policy Clarification / Recalculation</option>
              <option value="WORKPLACE_ADJUSTMENT">Workplace / Duty Adjustment</option>
              <option value="MEDIATION_ACCORD">Mediation Agreement</option>
              <option value="COUNSELLING_DIRECTIVE">Directive for Counselling</option>
              <option value="APOLOGY">Mutual Apology & Reassurance</option>
              <option value="DISCIPLINARY_REFERRAL">Referral to Disciplinary Panel</option>
              <option value="NO_SUBSTANTIATION">Case Dismissed / Unsubstantiated</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Decision & Findings Summary <span className="text-red-500">*</span>
            </label>
            <textarea
              required
              rows={3}
              value={decisionSummary}
              onChange={(e) => setDecisionSummary(e.target.value)}
              placeholder="State the resolution rationale, conclusions, and decisions reached..."
              className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Corrective Actions (Immediate)</label>
            <textarea
              rows={2}
              value={correctiveActions}
              onChange={(e) => setCorrectiveActions(e.target.value)}
              placeholder="e.g. Disburse arrears, adjust shift timing, exchange formal written apology..."
              className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Preventive Actions (Systemic)</label>
            <textarea
              rows={2}
              value={preventiveActions}
              onChange={(e) => setPreventiveActions(e.target.value)}
              placeholder="e.g. Retrain supervisors on handover protocol, install ergonomic seating..."
              className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Responsible Owner</label>
              <input
                type="text"
                value={responsiblePerson}
                onChange={(e) => setResponsiblePerson(e.target.value)}
                placeholder="e.g. Line Lead, HR Officer"
                className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Implementation Due Date</label>
              <input
                type="date"
                value={actionDueDate}
                onChange={(e) => setActionDueDate(e.target.value)}
                className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
            >
              {isSubmitting ? 'Proposing...' : 'Propose Resolution'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
