import React, { useState, useEffect } from 'react';
import { useAuth } from '../../../context/AuthContext.tsx';
import { useCompany } from '../../../context/CompanyContext.tsx';
import { Modal } from '../../common/Modal.tsx';
import { CandidateTestAnswer, CandidateTestAttempt } from '../../../types/recruitment.ts';
import { QUESTION_TYPE_LABELS } from '../../../utils/assessmentScoring.ts';
import {
  ClipboardCheck,
  Search,
  CheckCircle2,
  Clock,
  FileDown,
  Save,
  Award,
  AlertCircle,
} from 'lucide-react';

interface Props {
  vacancies: Array<{ id: string; vacancyCode: string; vacancyTitle: string }>;
  onEvaluated?: () => void;
}

export const EvaluationTab: React.FC<Props> = ({ vacancies, onEvaluated }) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [submissions, setSubmissions] = useState<CandidateTestAttempt[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterVacancyId, setFilterVacancyId] = useState('ALL');
  const [filterResultStatus, setFilterResultStatus] = useState('ALL');

  // Evaluation Drawer/Modal State
  const [activeSheet, setActiveSheet] = useState<CandidateTestAttempt | null>(null);
  const [answerEdits, setAnswerEdits] = useState<
    Record<string, { manualMarksAwarded: string; evaluatorRemarks: string }>
  >({});
  const [overallRemarks, setOverallRemarks] = useState('');
  const [publishToCandidate, setPublishToCandidate] = useState(false);
  const [savingEval, setSavingEval] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);

  const fetchSubmissions = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (selectedCompanyId) params.set('companyId', selectedCompanyId);
      if (filterVacancyId !== 'ALL') params.set('vacancyId', filterVacancyId);
      if (filterResultStatus !== 'ALL') params.set('resultStatus', filterResultStatus);
      const res = await authFetch(`/api/recruitment/test-submissions?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setSubmissions(Array.isArray(data) ? data : []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSubmissions();
  }, [selectedCompanyId, filterVacancyId, filterResultStatus]);

  const openEvaluationSheet = async (attemptId: string) => {
    setEvalError(null);
    const res = await authFetch(`/api/recruitment/test-submissions/${attemptId}`);
    if (res.ok) {
      const sheet: CandidateTestAttempt = await res.json();
      setActiveSheet(sheet);
      setOverallRemarks(sheet.evaluatorRemarks || '');
      const initialEdits: Record<string, { manualMarksAwarded: string; evaluatorRemarks: string }> = {};
      (sheet.answers || []).forEach((a) => {
        initialEdits[a.id] = {
          manualMarksAwarded:
            a.manualMarksAwarded !== null && a.manualMarksAwarded !== undefined
              ? String(a.manualMarksAwarded)
              : '',
          evaluatorRemarks: a.evaluatorRemarks || '',
        };
      });
      setAnswerEdits(initialEdits);
    }
  };

  const submitEvaluation = async (action: 'DRAFT' | 'FINALIZE') => {
    if (!activeSheet) return;
    setEvalError(null);
    try {
      setSavingEval(true);
      const answerEvaluations = Object.entries(answerEdits).map(([answerId, val]) => ({
        answerId,
        manualMarksAwarded: val.manualMarksAwarded === '' ? null : Number(val.manualMarksAwarded),
        evaluatorRemarks: val.evaluatorRemarks,
      }));

      const res = await authFetch(`/api/recruitment/test-submissions/${activeSheet.id}/evaluate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          answerEvaluations,
          evaluatorRemarks: overallRemarks,
          publishToCandidate,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setEvalError(data.error || 'Failed to save evaluation');
        return;
      }
      await openEvaluationSheet(activeSheet.id);
      await fetchSubmissions();
      onEvaluated?.();
      if (action === 'FINALIZE') {
        setActiveSheet(null);
      }
    } finally {
      setSavingEval(false);
    }
  };

  const renderAnswerPreview = (ans: CandidateTestAnswer) => {
    const val = ans.candidateAnswerJson;
    if (ans.questionType === 'FILE_UPLOAD') {
      return ans.uploadedFileUrl ? (
        <a
          href={ans.uploadedFileUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 font-semibold hover:bg-indigo-100"
        >
          <FileDown className="w-4 h-4" />
          <span>{ans.uploadedFileName || 'Download Uploaded Response'}</span>
        </a>
      ) : (
        <span className="text-slate-400 italic">No file uploaded</span>
      );
    }
    if (ans.questionType === 'CODING_TECHNICAL') {
      return val ? (
        <pre className="p-2.5 rounded-lg bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto whitespace-pre-wrap">
          {String(val)}
        </pre>
      ) : (
        <span className="text-slate-400 italic">No code/response submitted</span>
      );
    }
    if (Array.isArray(val)) {
      return val.length > 0 ? (
        <span className="font-semibold text-slate-900">{val.join(', ')}</span>
      ) : (
        <span className="text-slate-400 italic">Not answered</span>
      );
    }
    if (val === null || val === undefined || val === '') {
      return <span className="text-slate-400 italic">Not answered</span>;
    }
    return <p className="text-slate-900 whitespace-pre-wrap">{String(val)}</p>;
  };

  const visible = submissions.filter((s) => {
    if (!search.trim()) return true;
    const term = search.toLowerCase();
    return (
      (s.candidateName || '').toLowerCase().includes(term) ||
      s.submissionRef.toLowerCase().includes(term) ||
      (s.applicationNumber || '').toLowerCase().includes(term) ||
      (s.questionnaireTitle || '').toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-indigo-600" />
            <span>Candidate Submissions & Evaluation Workbench</span>
          </h4>
          <p className="text-xs text-slate-500">
            Review candidate responses, grade subjective/practical questions manually, save draft marks, or finalize evaluation.
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white p-3 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search submission ref, candidate, app #..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
          />
        </div>
        <select
          value={filterVacancyId}
          onChange={(e) => setFilterVacancyId(e.target.value)}
          className="border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50"
        >
          <option value="ALL">All Vacancies</option>
          {vacancies.map((v) => (
            <option key={v.id} value={v.id}>
              {v.vacancyCode} - {v.vacancyTitle}
            </option>
          ))}
        </select>
        <select
          value={filterResultStatus}
          onChange={(e) => setFilterResultStatus(e.target.value)}
          className="border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50"
        >
          <option value="ALL">All Submission States</option>
          <option value="PENDING_EVALUATION">Pending Evaluation</option>
          <option value="PASSED">Passed</option>
          <option value="FAILED">Failed</option>
          <option value="IN_PROGRESS">In Progress</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold">
              <tr>
                <th className="py-2.5 px-4">Submission Ref & Candidate</th>
                <th className="py-2.5 px-3">Questionnaire</th>
                <th className="py-2.5 px-3">Submitted At</th>
                <th className="py-2.5 px-3 text-center">Auto / Manual</th>
                <th className="py-2.5 px-3 text-center">Total Score</th>
                <th className="py-2.5 px-3 text-center">Status</th>
                <th className="py-2.5 px-4 text-right">Evaluate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Loading candidate submissions...
                  </td>
                </tr>
              ) : visible.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No test submissions recorded yet.
                  </td>
                </tr>
              ) : (
                visible.map((sub) => (
                  <tr key={sub.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-mono text-[11px] font-bold text-indigo-700">{sub.submissionRef}</div>
                      <div className="font-semibold text-slate-900">{sub.candidateName}</div>
                      <div className="text-[11px] text-slate-500">
                        {sub.applicationNumber} • {sub.positionTitle}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-800">{sub.questionnaireTitle}</div>
                      <div className="text-[11px] text-slate-500">{sub.categoryName}</div>
                    </td>
                    <td className="py-3 px-3 text-[11px] text-slate-600 tabular-nums">
                      {sub.submittedAt ? new Date(sub.submittedAt).toLocaleString() : 'In Progress'}
                      {sub.autoSubmitted && (
                        <div className="text-[10px] font-semibold text-amber-700">Auto-submitted (Timer)</div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-center font-mono tabular-nums text-[11px] text-slate-600">
                      {sub.autoScoredMarks} auto + {sub.manualScoredMarks} manual
                    </td>
                    <td className="py-3 px-3 text-center font-mono tabular-nums">
                      <div className="font-bold text-slate-900">
                        {sub.obtainedMarks} / {sub.totalMaxMarks}
                      </div>
                      <div className="text-[11px] font-bold text-indigo-700">{sub.percentage}%</div>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                          sub.resultStatus === 'PASSED'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : sub.resultStatus === 'FAILED'
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        {sub.resultStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openEvaluationSheet(sub.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-[11px]"
                      >
                        <Award className="w-3.5 h-3.5" />
                        <span>{sub.resultStatus === 'PENDING_EVALUATION' ? 'Evaluate Now' : 'Review Sheet'}</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Evaluation Workbench Modal */}
      <Modal
        isOpen={Boolean(activeSheet)}
        onClose={() => setActiveSheet(null)}
        title={activeSheet ? `Evaluation Sheet — ${activeSheet.candidateName} (${activeSheet.submissionRef})` : 'Evaluation'}
        maxWidth="4xl"
      >
        {activeSheet && (
          <div className="space-y-4 text-xs">
            {/* Summary Ribbon */}
            <div className="p-3.5 rounded-xl bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-bold text-sm">{activeSheet.questionnaireTitle}</div>
                <div className="text-[11px] text-slate-300">
                  {activeSheet.candidateName} • {activeSheet.applicationNumber} • {activeSheet.vacancyTitle}
                </div>
              </div>
              <div className="flex items-center gap-4 font-mono tabular-nums">
                <div>
                  <span className="text-[10px] uppercase text-slate-400 block">Auto</span>
                  <span className="font-bold">{activeSheet.autoScoredMarks}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-slate-400 block">Manual</span>
                  <span className="font-bold">{activeSheet.manualScoredMarks}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-slate-400 block">Total</span>
                  <span className="font-bold text-emerald-400">
                    {activeSheet.obtainedMarks} / {activeSheet.totalMaxMarks} ({activeSheet.percentage}%)
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-slate-400 block">Status</span>
                  <span className="font-bold text-amber-300">{activeSheet.resultStatus}</span>
                </div>
              </div>
            </div>

            {evalError && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{evalError}</span>
              </div>
            )}

            {/* Answer Sheet Questions */}
            <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
              {(activeSheet.answers || []).map((ans, idx) => {
                const edit = answerEdits[ans.id] || { manualMarksAwarded: '', evaluatorRemarks: '' };
                const needsManual = ans.requiresManualGrading;
                return (
                  <div
                    key={ans.id}
                    className={`p-3.5 rounded-xl border space-y-2.5 ${
                      needsManual && ans.evaluationStatus === 'PENDING'
                        ? 'border-amber-300 bg-amber-50/30'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-indigo-700">Q{idx + 1}</span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold">
                          {QUESTION_TYPE_LABELS[ans.questionType]}
                        </span>
                        {needsManual ? (
                          <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                            Manual Grading
                          </span>
                        ) : (
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              ans.isCorrect ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            {ans.isCorrect ? 'Auto: Correct' : 'Auto: Incorrect / Partial'}
                          </span>
                        )}
                      </div>
                      <span className="font-mono font-bold text-slate-700 tabular-nums">
                        Awarded: {ans.finalMarksAwarded} / {ans.maxMarks}
                      </span>
                    </div>

                    <p className="font-semibold text-slate-900">{ans.questionTextSnapshot}</p>

                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="text-[10px] uppercase tracking-wider font-bold text-slate-500 mb-1">
                        Candidate Response
                      </div>
                      {renderAnswerPreview(ans)}
                    </div>

                    {ans.correctAnswerSnapshotJson !== null && ans.correctAnswerSnapshotJson !== undefined && (
                      <div className="text-[11px] text-emerald-800 bg-emerald-50/60 border border-emerald-200 px-2.5 py-1.5 rounded-lg">
                        <strong>Reference Answer Key:</strong>{' '}
                        {Array.isArray(ans.correctAnswerSnapshotJson)
                          ? ans.correctAnswerSnapshotJson.join(', ')
                          : String(ans.correctAnswerSnapshotJson)}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-1">
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          {needsManual ? 'Marks Awarded *' : 'Override Marks (Opt.)'} (Max {ans.maxMarks})
                        </label>
                        <input
                          type="number"
                          min="0"
                          max={ans.maxMarks}
                          step="0.5"
                          placeholder={needsManual ? 'Enter marks...' : String(ans.finalMarksAwarded)}
                          value={edit.manualMarksAwarded}
                          onChange={(e) =>
                            setAnswerEdits((prev) => ({
                              ...prev,
                              [ans.id]: { ...edit, manualMarksAwarded: e.target.value },
                            }))
                          }
                          className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white font-mono"
                        />
                      </div>
                      <div className="sm:col-span-9">
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">Question Remarks</label>
                        <input
                          type="text"
                          placeholder="Evaluator comments on this response..."
                          value={edit.evaluatorRemarks}
                          onChange={(e) =>
                            setAnswerEdits((prev) => ({
                              ...prev,
                              [ans.id]: { ...edit, evaluatorRemarks: e.target.value },
                            }))
                          }
                          className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Overall Evaluator Remarks</label>
                <textarea
                  rows={2}
                  value={overallRemarks}
                  onChange={(e) => setOverallRemarks(e.target.value)}
                  placeholder="Summary notes for HR selection panel..."
                  className="w-full border border-slate-200 rounded-lg p-2 bg-white"
                />
              </div>
              <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={publishToCandidate}
                  onChange={(e) => setPublishToCandidate(e.target.checked)}
                />
                <span>Publish finalized results to candidate portal</span>
              </label>
            </div>

            <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveSheet(null)}
                className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-semibold"
              >
                Close
              </button>
              <button
                type="button"
                disabled={savingEval}
                onClick={() => submitEvaluation('DRAFT')}
                className="inline-flex items-center gap-1.5 px-4 py-2 border border-indigo-200 bg-indigo-50 text-indigo-700 rounded-lg hover:bg-indigo-100 font-semibold"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Draft Marks</span>
              </button>
              <button
                type="button"
                disabled={savingEval}
                onClick={() => submitEvaluation('FINALIZE')}
                className="inline-flex items-center gap-1.5 px-5 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 font-semibold"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Finalize Evaluation</span>
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
