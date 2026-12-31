import React, { useState, useEffect, useRef } from 'react';
import {
  Star,
  Plus,
  MessageSquare,
  AlertCircle,
  CheckCircle2,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { TrainingEvaluationRecord, TrainingSession } from '../../types/training.ts';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { isEmployeeProfileLocked } from '../../utils/employeeProfileLock.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import {
  buildEvaluationPayload,
  buildEvaluationsQueryUrl,
  computeAverageOverallScore,
  normalizeEvaluationRecord,
  validateEvaluationInput,
} from '../../utils/trainingEvaluationHelper.ts';

const LEVEL_LABELS: Record<string, string> = {
  LEVEL_1_REACTION: 'Level 1: Reaction',
  LEVEL_2_LEARNING: 'Level 2: Learning',
  LEVEL_3_BEHAVIOR: 'Level 3: Behavior',
  PARTICIPANT: 'Participant',
};

export const EvaluationsFeedbackView: React.FC = () => {
  const { authFetch } = useAuth();
  const { currentCompany } = useCompany();

  const [evaluations, setEvaluations] = useState<TrainingEvaluationRecord[]>([]);
  const [sessions, setSessions] = useState<TrainingSession[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedSessionId, setSelectedSessionId] = useState<string>('ALL');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const loadRequestSeqRef = useRef(0);

  const [formData, setFormData] = useState({
    sessionId: '',
    employeeId: '',
    evaluationLevel: 'LEVEL_1_REACTION',
    trainerRating: 5,
    contentRating: 5,
    facilitiesRating: 5,
    overallRating: 5,
    keyLearnings: '',
    applicabilityToWork: '',
    recommendToColleagues: true,
    feedbackComments: '',
  });

  const loadData = async () => {
    const requestSeq = ++loadRequestSeqRef.current;
    setIsLoading(true);
    setLoadError(null);
    try {
      const compParam = currentCompany ? `?companyId=${encodeURIComponent(currentCompany.id)}` : '';
      const activeEmpParam = compParam ? `${compParam}&activeOnly=true` : '?activeOnly=true';
      const [sessRes, empRes] = await Promise.all([
        authFetch(`/api/training/sessions${compParam}`),
        authFetch(`/api/employees${activeEmpParam}`),
      ]);
      if (requestSeq !== loadRequestSeqRef.current) return;

      let sessList: TrainingSession[] = [];
      if (sessRes.ok) {
        const rawSessions = await sessRes.json();
        if (requestSeq !== loadRequestSeqRef.current) return;
        sessList = Array.isArray(rawSessions) ? rawSessions : [];
        setSessions(sessList);
      } else {
        const errBody = await sessRes.json().catch(() => ({}));
        setLoadError(errBody.error || 'Failed to load training batches.');
      }

      if (empRes.ok) {
        const d = await empRes.json();
        if (requestSeq !== loadRequestSeqRef.current) return;
        const empList = Array.isArray(d) ? d : d.employees || d.data || [];
        setEmployees(empList.filter((e: any) => !isEmployeeProfileLocked(e)));
      }

      const targetSessionId = sessList[0]?.id || 'ALL';
      setSelectedSessionId(targetSessionId);

      if (sessList.length > 0) {
        const evalRes = await authFetch(buildEvaluationsQueryUrl(targetSessionId, currentCompany?.id));
        if (requestSeq !== loadRequestSeqRef.current) return;
        if (evalRes.ok) {
          const rawEvals = await evalRes.json();
          setEvaluations(Array.isArray(rawEvals) ? rawEvals.map(normalizeEvaluationRecord) : []);
        } else {
          const errBody = await evalRes.json().catch(() => ({}));
          setLoadError(errBody.error || 'Failed to load training evaluations.');
          setEvaluations([]);
        }
      } else {
        setEvaluations([]);
      }
    } catch (err: any) {
      if (requestSeq !== loadRequestSeqRef.current) return;
      console.error(err);
      setLoadError(err?.message || 'Unable to load evaluation feedback.');
    } finally {
      if (requestSeq === loadRequestSeqRef.current) {
        setIsLoading(false);
      }
    }
  };

  useEffect(() => {
    loadData();
  }, [currentCompany]);

  const handleSessionChange = async (sId: string) => {
    const requestSeq = ++loadRequestSeqRef.current;
    setSelectedSessionId(sId);
    setIsLoading(true);
    setLoadError(null);
    try {
      const evalRes = await authFetch(buildEvaluationsQueryUrl(sId, currentCompany?.id));
      if (requestSeq !== loadRequestSeqRef.current) return;
      if (evalRes.ok) {
        const rawEvals = await evalRes.json();
        setEvaluations(Array.isArray(rawEvals) ? rawEvals.map(normalizeEvaluationRecord) : []);
      } else {
        const errBody = await evalRes.json().catch(() => ({}));
        setLoadError(errBody.error || 'Failed to load evaluation feedback.');
        setEvaluations([]);
      }
    } catch (err: any) {
      if (requestSeq !== loadRequestSeqRef.current) return;
      console.error(err);
      setLoadError(err?.message || 'Unable to load evaluation feedback.');
    } finally {
      if (requestSeq === loadRequestSeqRef.current) {
        setIsLoading(false);
      }
    }
  };

  const handleOpenAdd = () => {
    setSubmitError(null);
    setFormData({
      sessionId: selectedSessionId !== 'ALL' ? selectedSessionId : sessions[0]?.id || '',
      employeeId: employees[0]?.id || '',
      evaluationLevel: 'LEVEL_1_REACTION',
      trainerRating: 5,
      contentRating: 5,
      facilitiesRating: 5,
      overallRating: 5,
      keyLearnings: '',
      applicabilityToWork: '',
      recommendToColleagues: true,
      feedbackComments: '',
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const payload = buildEvaluationPayload(formData);
    const validationErr = validateEvaluationInput(payload);
    if (validationErr) {
      setSubmitError(validationErr);
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await authFetch('/api/training/evaluations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const body = await res.json().catch(() => ({}));
      if (res.ok) {
        setIsModalOpen(false);
        setSubmitSuccess('Training evaluation submitted and recorded successfully.');
        setTimeout(() => setSubmitSuccess(null), 5000);
        await handleSessionChange(payload.sessionId);
      } else {
        setSubmitError(body.error || 'Failed to submit feedback.');
      }
    } catch (err: any) {
      setSubmitError(err?.message || 'Network error occurred while submitting feedback.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const avgOverall = computeAverageOverallScore(evaluations);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Star className="w-5 h-5 text-indigo-600" />
            Kirkpatrick Multi-Tier Training Evaluations
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Level 1 Participant Reaction, Level 2 Learning Assessment, instructor quality, and work applicability metrics.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenAdd}
          className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1.5 transition-colors shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Submit Evaluation
        </button>
      </div>

      {/* Inline Feedback Banners */}
      {submitSuccess && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{submitSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setSubmitSuccess(null)}
            aria-label="Dismiss success notice"
            className="text-emerald-600 hover:text-emerald-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {loadError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => setLoadError(null)}
            aria-label="Dismiss error notice"
            className="text-rose-600 hover:text-rose-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Select Session Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="w-full sm:w-96">
          <label htmlFor="eval-batch-filter" className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
            Select Batch
          </label>
          <select
            id="eval-batch-filter"
            value={selectedSessionId}
            onChange={(e) => handleSessionChange(e.target.value)}
            className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-semibold"
          >
            <option value="ALL">All Batches</option>
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.batchNumber} - {s.sessionTitle}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-4 text-xs font-semibold text-slate-600">
          <div className="flex items-center gap-1.5 bg-amber-50 text-amber-800 px-3 py-1.5 rounded-lg border border-amber-200">
            <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
            <span>Average Score: {avgOverall} / 5.0</span>
          </div>
          <div className="text-slate-500">
            {evaluations.length} evaluation{evaluations.length === 1 ? '' : 's'} recorded
          </div>
        </div>
      </div>

      {/* Evaluations List */}
      {isLoading ? (
        <div className="py-12 text-center text-xs text-slate-400">Loading evaluation feedback...</div>
      ) : evaluations.length === 0 ? (
        <div className="py-12 text-center bg-white rounded-xl border border-dashed border-slate-200">
          <MessageSquare className="w-8 h-8 mx-auto text-slate-300 mb-2" />
          <p className="text-sm font-semibold text-slate-700">No participant feedback logged for this batch</p>
          <p className="text-xs text-slate-400 mt-1">Record Kirkpatrick Level 1 or 2 evaluations.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {evaluations.map((ev) => (
            <div
              key={ev.id}
              className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-2xs space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">{ev.employeeName || 'Participant'}</h4>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                    <span>Submitted: {formatDate(ev.submittedAt)}</span>
                    {ev.evaluationLevel && (
                      <span className="text-indigo-600 font-medium">
                        • {LEVEL_LABELS[ev.evaluationLevel] || ev.evaluationLevel}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 text-xs font-bold text-amber-700 shrink-0">
                  <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                  <span>{Number(ev.overallRating || 0).toFixed(1)} / 5</span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center py-2 bg-slate-50 rounded-lg text-xs">
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Trainer</span>
                  <span className="font-bold text-slate-800">{ev.trainerRating}/5</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Content</span>
                  <span className="font-bold text-slate-800">{ev.contentRating}/5</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Facilities</span>
                  <span className="font-bold text-slate-800">{ev.facilitiesRating}/5</span>
                </div>
              </div>

              {ev.keyLearnings && (
                <div className="text-xs text-slate-600">
                  <strong className="text-slate-700">Key Learnings: </strong>
                  {ev.keyLearnings}
                </div>
              )}

              {ev.applicabilityToWork && (
                <div className="text-xs text-slate-600">
                  <strong className="text-slate-700">Job Applicability: </strong>
                  {ev.applicabilityToWork}
                </div>
              )}

              {ev.feedbackComments && (
                <p className="text-xs text-slate-500 italic bg-indigo-50/40 p-2.5 rounded-lg border border-indigo-100">
                  "{ev.feedbackComments}"
                </p>
              )}

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                <span className="text-slate-500 font-medium">Recommends to peers?</span>
                <span className={`font-bold ${ev.recommendToColleagues ? 'text-emerald-600' : 'text-slate-400'}`}>
                  {ev.recommendToColleagues ? '✓ Yes, Highly Recommended' : '✕ No'}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="submit-eval-modal-title"
            className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 relative my-8"
          >
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              aria-label="Close modal"
              className="absolute right-4 top-4 p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 id="submit-eval-modal-title" className="text-lg font-bold text-slate-900 mb-1">
              Submit Training Evaluation
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Capture participant feedback on trainer competence, course content, and workplace impact.
            </p>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {submitError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  <span>{submitError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label htmlFor="eval-batch" className="block text-xs font-semibold text-slate-700 mb-1">
                    Batch *
                  </label>
                  <select
                    id="eval-batch"
                    required
                    value={formData.sessionId}
                    onChange={(e) => setFormData({ ...formData, sessionId: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  >
                    {sessions.length === 0 && <option value="">-- No Batches Available --</option>}
                    {sessions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.batchNumber} - {s.sessionTitle}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="eval-level" className="block text-xs font-semibold text-slate-700 mb-1">
                    Evaluation Tier
                  </label>
                  <select
                    id="eval-level"
                    value={formData.evaluationLevel}
                    onChange={(e) => setFormData({ ...formData, evaluationLevel: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                  >
                    <option value="LEVEL_1_REACTION">Level 1: Reaction</option>
                    <option value="LEVEL_2_LEARNING">Level 2: Learning</option>
                    <option value="LEVEL_3_BEHAVIOR">Level 3: Behavior</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="eval-employee" className="block text-xs font-semibold text-slate-700 mb-1">
                  Employee Participant *
                </label>
                <EmployeeSearchSelect
                  id="eval-employee"
                  employees={employees}
                  value={formData.employeeId}
                  onChange={(val) => setFormData({ ...formData, employeeId: val })}
                  placeholder="Search employee by ID or name..."
                  emptyLabel="-- Choose Employee --"
                  size="sm"
                  required
                />
              </div>

              <div className="grid grid-cols-4 gap-2">
                <div>
                  <label htmlFor="eval-trainer" className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Trainer (1-5)
                  </label>
                  <input
                    id="eval-trainer"
                    type="number"
                    min="1"
                    max="5"
                    step="0.5"
                    value={formData.trainerRating}
                    onChange={(e) => setFormData({ ...formData, trainerRating: Number(e.target.value) })}
                    className="w-full px-2 py-1 text-xs border border-slate-200 rounded-lg text-center"
                  />
                </div>
                <div>
                  <label htmlFor="eval-content" className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Content (1-5)
                  </label>
                  <input
                    id="eval-content"
                    type="number"
                    min="1"
                    max="5"
                    step="0.5"
                    value={formData.contentRating}
                    onChange={(e) => setFormData({ ...formData, contentRating: Number(e.target.value) })}
                    className="w-full px-2 py-1 text-xs border border-slate-200 rounded-lg text-center"
                  />
                </div>
                <div>
                  <label htmlFor="eval-facility" className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Facility (1-5)
                  </label>
                  <input
                    id="eval-facility"
                    type="number"
                    min="1"
                    max="5"
                    step="0.5"
                    value={formData.facilitiesRating}
                    onChange={(e) => setFormData({ ...formData, facilitiesRating: Number(e.target.value) })}
                    className="w-full px-2 py-1 text-xs border border-slate-200 rounded-lg text-center"
                  />
                </div>
                <div>
                  <label htmlFor="eval-overall" className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Overall (1-5)
                  </label>
                  <input
                    id="eval-overall"
                    type="number"
                    min="1"
                    max="5"
                    step="0.5"
                    value={formData.overallRating}
                    onChange={(e) => setFormData({ ...formData, overallRating: Number(e.target.value) })}
                    className="w-full px-2 py-1 text-xs border border-slate-200 rounded-lg text-center"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="eval-learnings" className="block text-xs font-semibold text-slate-700 mb-1">
                  Key Learnings
                </label>
                <textarea
                  id="eval-learnings"
                  rows={2}
                  value={formData.keyLearnings}
                  onChange={(e) => setFormData({ ...formData, keyLearnings: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label htmlFor="eval-applicability" className="block text-xs font-semibold text-slate-700 mb-1">
                  Work Applicability
                </label>
                <textarea
                  id="eval-applicability"
                  rows={2}
                  value={formData.applicabilityToWork}
                  onChange={(e) => setFormData({ ...formData, applicabilityToWork: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label htmlFor="eval-comments" className="block text-xs font-semibold text-slate-700 mb-1">
                  Participant Comments
                </label>
                <textarea
                  id="eval-comments"
                  rows={2}
                  value={formData.feedbackComments}
                  onChange={(e) => setFormData({ ...formData, feedbackComments: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>

              <label
                htmlFor="eval-recommend"
                className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none"
              >
                <input
                  id="eval-recommend"
                  type="checkbox"
                  checked={formData.recommendToColleagues}
                  onChange={(e) => setFormData({ ...formData, recommendToColleagues: e.target.checked })}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Recommend this training batch to colleagues</span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  disabled={isSubmitting}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs disabled:opacity-50"
                >
                  {isSubmitting ? 'Submitting...' : 'Submit Feedback'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

