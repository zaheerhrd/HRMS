import React, { useState } from 'react';
import {
  X,
  MessageSquare,
  Star,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import type { SeparationCase } from '../../types/separation.ts';

interface ExitInterviewModalProps {
  caseItem: SeparationCase | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const ExitInterviewModal: React.FC<ExitInterviewModalProps> = ({
  caseItem,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { authFetch } = useAuth();

  const [roleSatisfactionRating, setRoleSatisfactionRating] = useState(4);
  const [compensationRating, setCompensationRating] = useState(3);
  const [managementRating, setManagementRating] = useState(4);
  const [workCultureRating, setWorkCultureRating] = useState(4);
  const [careerGrowthRating, setCareerGrowthRating] = useState(3);

  const [reasonForLeaving, setReasonForLeaving] = useState('Seeking accelerated leadership opportunities');
  const [whatDidYouLikeMost, setWhatDidYouLikeMost] = useState('Supportive colleagues and great project exposure.');
  const [whatNeedsImprovement, setWhatNeedsImprovement] = useState('Clearer promotion criteria and faster appraisal turnaround.');
  const [wouldRecommendCompany, setWouldRecommendCompany] = useState(true);
  const [generalFeedback, setGeneralFeedback] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || !caseItem) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      setError(null);
      const res = await authFetch('/api/separation/exit-interviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caseId: caseItem.id,
          employeeId: caseItem.employeeId,
          companyId: caseItem.companyId,
          roleSatisfactionRating,
          compensationRating,
          managementRating,
          workCultureRating,
          careerGrowthRating,
          reasonForLeaving,
          whatDidYouLikeMost,
          whatNeedsImprovement,
          wouldRecommendCompany,
          generalFeedback,
        }),
      });

      if (!res.ok) {
        const errJson = await res.json();
        throw new Error(errJson.error || 'Failed to submit exit interview');
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save exit interview');
    } finally {
      setSaving(false);
    }
  };

  const handleDecline = async () => {
    const reason = prompt('Please enter the reason employee declined the exit interview:');
    if (!reason) return;
    try {
      setSaving(true);
      const res = await authFetch('/api/separation/exit-interviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caseId: caseItem.id,
          employeeId: caseItem.employeeId,
          companyId: caseItem.companyId,
          isDeclined: true,
          declineReason: reason,
        }),
      });
      if (res.ok) {
        onSuccess();
        onClose();
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const renderRating = (label: string, val: number, setVal: (v: number) => void) => (
    <div className="flex items-center justify-between text-xs py-1">
      <span className="text-slate-700 font-medium">{label}</span>
      <div className="flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            onClick={() => setVal(star)}
            className={`p-1 rounded transition-colors ${
              star <= val ? 'text-amber-500 fill-amber-500' : 'text-slate-300'
            }`}
          >
            <Star className={`w-4 h-4 ${star <= val ? 'fill-current' : ''}`} />
          </button>
        ))}
        <span className="ml-2 font-mono text-slate-500 text-[11px] w-6">{val}/5</span>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-xl w-full overflow-hidden my-6 animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[92vh]">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-amber-50 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-100 text-amber-800 rounded-xl">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-800 text-base">
                Structured Exit Interview Questionnaire
              </h3>
              <p className="text-xs text-slate-500">
                {caseItem.employeeName} ({caseItem.employeeCode}) • {caseItem.departmentName}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 text-xs flex-1">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Ratings Section */}
          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
            <h4 className="text-[11px] font-bold text-slate-800 uppercase tracking-wider mb-2">
              Core Satisfaction Metrics (1 to 5 Stars)
            </h4>
            {renderRating('Role & Job Satisfaction', roleSatisfactionRating, setRoleSatisfactionRating)}
            {renderRating('Compensation & Benefits', compensationRating, setCompensationRating)}
            {renderRating('Leadership & Management', managementRating, setManagementRating)}
            {renderRating('Company Culture & Environment', workCultureRating, setWorkCultureRating)}
            {renderRating('Career Growth Opportunities', careerGrowthRating, setCareerGrowthRating)}
          </div>

          {/* Feedback details */}
          <div className="space-y-3">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">
                Primary Reason for Leaving
              </label>
              <input
                type="text"
                required
                value={reasonForLeaving}
                onChange={(e) => setReasonForLeaving(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">
                What did you like most about working here?
              </label>
              <textarea
                rows={2}
                value={whatDidYouLikeMost}
                onChange={(e) => setWhatDidYouLikeMost(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">
                What areas could the company improve upon?
              </label>
              <textarea
                rows={2}
                value={whatNeedsImprovement}
                onChange={(e) => setWhatNeedsImprovement(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl"
              />
            </div>

            <div className="flex items-center gap-3 py-1">
              <label className="flex items-center gap-2 text-slate-700 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={wouldRecommendCompany}
                  onChange={(e) => setWouldRecommendCompany(e.target.checked)}
                  className="rounded text-amber-600 focus:ring-amber-500"
                />
                <span>Would you recommend this company as a good place to work?</span>
              </label>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between shrink-0">
            <button
              type="button"
              onClick={handleDecline}
              className="text-xs text-rose-600 hover:text-rose-800 font-semibold underline"
            >
              Record Employee Declined
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-xl"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-xl shadow-xs flex items-center gap-2 cursor-pointer"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                <span>Save Exit Interview</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
