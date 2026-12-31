import React, { useState } from 'react';
import {
  X,
  Lightbulb,
  Send,
  Shield,
  Lock,
  Paperclip,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  Building,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { SuggestionCategory, SuggestionItem } from '../../types/suggestion.ts';

interface SuggestionSubmitModalProps {
  onClose: () => void;
  onSubmitSuccess: () => void;
  departments: any[];
}

export const SuggestionSubmitModal: React.FC<SuggestionSubmitModalProps> = ({
  onClose,
  onSubmitSuccess,
  departments,
}) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<SuggestionCategory>('PRODUCTION_IMPROVEMENT');
  const [description, setDescription] = useState('');
  const [problemIdentified, setProblemIdentified] = useState('');
  const [proposedSolution, setProposedSolution] = useState('');
  const [expectedBenefits, setExpectedBenefits] = useState('');
  const [targetDepartmentId, setTargetDepartmentId] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [attachments, setAttachments] = useState<{ name: string; url: string }[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submittedSuggestion, setSubmittedSuggestion] = useState<SuggestionItem | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMessage('Suggestion title is required.');
      return;
    }
    if (!description.trim()) {
      setErrorMessage('Detailed suggestion description is required.');
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMessage(null);

      const payload = {
        companyId: selectedCompanyId || null,
        title: title.trim(),
        category,
        description: description.trim(),
        problemIdentified: problemIdentified.trim() || null,
        proposedSolution: proposedSolution.trim() || null,
        expectedBenefits: expectedBenefits.trim() || null,
        targetDepartmentId: targetDepartmentId || null,
        isAnonymous,
        attachments: attachments.length > 0 ? attachments : undefined,
      };

      const res = await authFetch('/api/suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to submit suggestion');
      }

      const data = await res.json();
      setSubmittedSuggestion(data.suggestion);
      onSubmitSuccess();
    } catch (err: any) {
      setErrorMessage(err.message || 'Error submitting suggestion');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyCredentials = () => {
    if (!submittedSuggestion) return;
    const textToCopy = `Reference Number: ${submittedSuggestion.refNumber}\nTracking Token: ${submittedSuggestion.trackingToken}`;
    navigator.clipboard.writeText(textToCopy);
    setCopiedToken(true);
    setTimeout(() => setCopiedToken(false), 3000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 md:p-6 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[92vh] flex flex-col border border-slate-200 animate-in fade-in duration-200 my-auto">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/80 rounded-t-2xl">
          <div className="flex items-center gap-2">
            <Lightbulb className="w-5 h-5 text-amber-500" />
            <h3 className="font-bold text-slate-900 text-base">Submit Workplace Suggestion</h3>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-slate-200/60 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Confirmation Screen */}
        {submittedSuggestion ? (
          <div className="p-8 space-y-6 text-center">
            <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-inner">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div className="space-y-1">
              <h4 className="text-xl font-bold text-slate-900">Suggestion Submitted Successfully!</h4>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Thank you for contributing your idea to improve our organization. Your proposal has been received and queued for review.
              </p>
            </div>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl max-w-md mx-auto text-left space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Reference Number:</span>
                <span className="font-mono text-sm font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                  {submittedSuggestion.refNumber}
                </span>
              </div>

              {submittedSuggestion.isAnonymous && submittedSuggestion.trackingToken && (
                <>
                  <div className="flex items-center justify-between border-t border-slate-200 pt-2">
                    <span className="text-xs font-semibold text-slate-500">Anonymous Tracking Token:</span>
                    <span className="font-mono text-xs font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                      {submittedSuggestion.trackingToken}
                    </span>
                  </div>
                  <div className="text-[11px] text-amber-800 bg-amber-50/80 p-2 rounded-lg border border-amber-100 flex items-start gap-1.5">
                    <Shield className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                    <span>
                      <strong>Important:</strong> Please save your Reference Number and Tracking Token. You will need them to check progress and view HR feedback without disclosing your identity.
                    </span>
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center justify-center gap-3">
              {submittedSuggestion.isAnonymous && (
                <button
                  type="button"
                  onClick={handleCopyCredentials}
                  className="flex items-center gap-1.5 px-4 py-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100 transition-all cursor-pointer"
                >
                  {copiedToken ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedToken ? 'Copied to Clipboard!' : 'Copy Reference & Token'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md transition-all cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          /* Submission Form */
          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
            {errorMessage && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-medium flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Submission Mode Toggle */}
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                {isAnonymous ? (
                  <Shield className="w-5 h-5 text-emerald-600" />
                ) : (
                  <Lock className="w-5 h-5 text-slate-500" />
                )}
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    {isAnonymous ? 'Strictly Anonymous Submission' : 'Identified Submission'}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {isAnonymous
                      ? 'Your name, ID, and personal information will never be shown to reviewers.'
                      : 'Your name and employee ID will be visible to authorized reviewers.'}
                  </div>
                </div>
              </div>

              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={isAnonymous}
                  onChange={(e) => setIsAnonymous(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600" />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5 sm:col-span-2">
                <label className="text-xs font-bold text-slate-700">
                  Suggestion Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Implement vacuum hopper seals to prevent resin waste"
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as any)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="PRODUCTION_IMPROVEMENT">Production Improvement</option>
                  <option value="COST_REDUCTION">Cost Reduction</option>
                  <option value="QUALITY_IMPROVEMENT">Quality Improvement</option>
                  <option value="WORKPLACE_SAFETY">Workplace Safety</option>
                  <option value="EMPLOYEE_WELFARE">Employee Welfare</option>
                  <option value="PROCESS_IMPROVEMENT">Process Improvement</option>
                  <option value="ENERGY_CONSERVATION">Energy Conservation</option>
                  <option value="WASTE_REDUCTION">Waste Reduction</option>
                  <option value="CUSTOMER_SATISFACTION">Customer Satisfaction</option>
                  <option value="TECHNOLOGY_AUTOMATION">Technology / Automation</option>
                  <option value="HR_POLICIES_PROCEDURES">HR Policies & Procedures</option>
                  <option value="GENERAL_SUGGESTIONS">General Suggestions</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Relevant Department (Optional)</label>
                <select
                  value={targetDepartmentId}
                  onChange={(e) => setTargetDepartmentId(e.target.value)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">Leave unassigned (HR will route)</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>{d.departmentName}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label className="text-xs font-bold text-slate-700">
                  Detailed Description / Suggestion <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe your idea or proposal thoroughly..."
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label className="text-xs font-bold text-slate-700">Problem or Opportunity Identified</label>
                <textarea
                  rows={2}
                  value={problemIdentified}
                  onChange={(e) => setProblemIdentified(e.target.value)}
                  placeholder="What current issue, bottleneck, or inefficiency does this address?"
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label className="text-xs font-bold text-slate-700">Proposed Solution</label>
                <textarea
                  rows={2}
                  value={proposedSolution}
                  onChange={(e) => setProposedSolution(e.target.value)}
                  placeholder="How should this be implemented or resolved?"
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label className="text-xs font-bold text-slate-700">Expected Benefits / Cost Savings</label>
                <input
                  type="text"
                  value={expectedBenefits}
                  onChange={(e) => setExpectedBenefits(e.target.value)}
                  placeholder="e.g. Saves PKR 50,000 monthly, improves worker ergonomic safety"
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            {/* Modal Actions */}
            <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="flex items-center gap-1.5 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md hover:shadow-lg transition-all cursor-pointer disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span>{isSubmitting ? 'Submitting...' : 'Submit Suggestion'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
