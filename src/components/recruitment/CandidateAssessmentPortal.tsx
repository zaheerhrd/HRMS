import React, { useState, useEffect, useRef } from 'react';
import {
  Clock,
  CheckCircle2,
  AlertCircle,
  Upload,
  ChevronLeft,
  ChevronRight,
  Save,
  Send,
  ShieldAlert,
  FileText,
  Award,
  Layers,
  ListChecks,
} from 'lucide-react';
import { QuestionAnswerOptionsConfig, RecruitmentQuestionType } from '../../types/recruitment.ts';
import { QUESTION_TYPE_LABELS } from '../../utils/assessmentScoring.ts';

interface PortalQuestion {
  id: string;
  displayOrder: number;
  questionType: RecruitmentQuestionType;
  questionTextSnapshot: string;
  instructionsSnapshot?: string | null;
  answerOptionsSnapshotJson?: QuestionAnswerOptionsConfig | null;
  isMandatorySnapshot: boolean;
  maxMarks: number;
  attachmentUrlSnapshot?: string | null;
  attachmentNameSnapshot?: string | null;
  candidateAnswerJson?: any;
  uploadedFileUrl?: string | null;
  uploadedFileName?: string | null;
}

interface PortalPayload {
  access: {
    allowedToView: boolean;
    allowedToStart: boolean;
    reason?: string;
    code?: string;
  };
  candidate: {
    id: string;
    candidateNumber: string;
    fullName: string;
    email: string;
  };
  application: {
    id: string;
    applicationNumber: string;
  };
  vacancy: {
    id: string;
    vacancyCode: string;
    vacancyTitle: string;
    positionTitle: string;
    departmentName: string;
    companyName: string;
  };
  assignment: {
    id: string;
    assignmentNumber: string;
    assignedDate: string;
    availableFrom?: string | null;
    submissionDeadline?: string | null;
    maxAttempts: number;
    attemptsUsed: number;
    assignmentStatus: string;
    resultsPublishedToCandidate: boolean;
  };
  questionnaire: {
    id: string;
    questionnaireCode: string;
    title: string;
    categoryName: string;
    instructions?: string | null;
    totalQuestions: number;
    totalMarks: number;
    passingPercentage: number;
    estimatedDurationMinutes: number;
    actualTimeLimitMinutes?: number | null;
    enforceTimeLimit: boolean;
    allowSaveResume: boolean;
    allowReviewBeforeSubmit: boolean;
    showResultsToCandidate: boolean;
  };
  activeAttempt: {
    id: string;
    submissionRef: string;
    attemptNumber: number;
    startedAt: string;
    expiresAt?: string | null;
    totalMaxMarks: number;
    answers: PortalQuestion[];
  } | null;
  completedAttempts: Array<{
    id: string;
    submissionRef: string;
    attemptNumber: number;
    submittedAt: string;
    autoSubmitted: boolean;
    evaluationStatus: string;
    obtainedMarks?: number;
    totalMaxMarks?: number;
    percentage?: number;
    resultStatus: string;
  }>;
  candidateDashboard: Array<{
    assignmentNumber: string;
    questionnaireTitle: string;
    categoryName: string;
    vacancyTitle: string;
    positionTitle: string;
    submissionDeadline?: string | null;
    assignmentStatus: string;
    isCurrent: boolean;
    portalPath: string;
  }>;
}

interface Props {
  token: string;
}

export const CandidateAssessmentPortal: React.FC<Props> = ({ token }) => {
  const [data, setData] = useState<PortalPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [answersMap, setAnswersMap] = useState<
    Record<string, { candidateAnswerJson: any; uploadedFileUrl?: string | null; uploadedFileName?: string | null }>
  >({});
  const [currentIdx, setCurrentIdx] = useState(0);
  const [screen, setScreen] = useState<'INTRO' | 'TEST' | 'REVIEW' | 'SUBMITTED'>('INTRO');
  const [saving, setSaving] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [starting, setStarting] = useState(false);
  const [uploadingAnswerId, setUploadingAnswerId] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [submissionReceipt, setSubmissionReceipt] = useState<any | null>(null);

  const autoSubmitTriggeredRef = useRef(false);

  const hydrateAttempt = (attempt: PortalPayload['activeAttempt']) => {
    if (!attempt) return;
    const map: Record<string, any> = {};
    attempt.answers.forEach((ans) => {
      map[ans.id] = {
        candidateAnswerJson: ans.candidateAnswerJson ?? (ans.questionType === 'MCQ_MULTIPLE' ? [] : ''),
        uploadedFileUrl: ans.uploadedFileUrl || null,
        uploadedFileName: ans.uploadedFileName || null,
      };
    });
    setAnswersMap(map);
    setCurrentIdx(0);
    setScreen('TEST');
    autoSubmitTriggeredRef.current = false;
  };

  const loadPortal = async (preserveSubmittedScreen = false) => {
    try {
      setLoading(true);
      setFatalError(null);
      const res = await fetch(`/api/recruitment/candidate-portal/${encodeURIComponent(token)}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFatalError(json.error || 'Unable to load assessment link.');
        return;
      }
      setData(json);
      if (preserveSubmittedScreen) {
        setScreen('SUBMITTED');
      } else if (json.activeAttempt) {
        hydrateAttempt(json.activeAttempt);
      } else {
        setScreen('INTRO');
      }
    } catch (e: any) {
      setFatalError(e.message || 'Network error while loading assessment portal.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPortal();
  }, [token]);

  // Countdown Timer when an active attempt has expiresAt
  useEffect(() => {
    if (screen !== 'TEST' && screen !== 'REVIEW') return;
    const expiresAt = data?.activeAttempt?.expiresAt;
    if (!expiresAt) {
      setSecondsLeft(null);
      return;
    }

    const updateTimer = () => {
      const diff = Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000));
      setSecondsLeft(diff);
      if (diff <= 0 && !autoSubmitTriggeredRef.current) {
        autoSubmitTriggeredRef.current = true;
        handleSubmit(true);
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [screen, data?.activeAttempt?.expiresAt]);

  const formatTimer = (secs: number) => {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  };

  const handleStartTest = async () => {
    try {
      setStarting(true);
      setActionError(null);
      const res = await fetch(`/api/recruitment/candidate-portal/${encodeURIComponent(token)}/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setActionError(json.error || 'Could not start assessment.');
        return;
      }
      await loadPortal();
    } finally {
      setStarting(false);
    }
  };

  const buildAnswersPayload = () =>
    Object.entries(answersMap).map(([answerId, val]) => ({
      answerId,
      candidateAnswerJson: val.candidateAnswerJson,
      uploadedFileUrl: val.uploadedFileUrl,
      uploadedFileName: val.uploadedFileName,
    }));

  const handleSaveProgress = async (silent = false) => {
    if (!data?.activeAttempt) return;
    try {
      if (!silent) setSaving(true);
      const res = await fetch(
        `/api/recruitment/candidate-portal/${encodeURIComponent(token)}/attempts/${data.activeAttempt.id}/answers`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ answers: buildAnswersPayload() }),
        }
      );
      if (res.status === 409) {
        await loadPortal();
        return;
      }
      if (res.ok) {
        setLastSavedAt(new Date().toLocaleTimeString());
      }
    } finally {
      if (!silent) setSaving(false);
    }
  };

  const handleFileUpload = async (answerId: string, file: File) => {
    if (!data?.activeAttempt) return;
    try {
      setUploadingAnswerId(answerId);
      setActionError(null);
      const reader = new FileReader();
      reader.onload = async () => {
        const res = await fetch(
          `/api/recruitment/candidate-portal/${encodeURIComponent(token)}/attempts/${data.activeAttempt!.id}/upload`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ fileName: file.name, fileData: reader.result }),
          }
        );
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          setActionError(json.error || 'File upload failed.');
          setUploadingAnswerId(null);
          return;
        }
        setAnswersMap((prev) => ({
          ...prev,
          [answerId]: {
            ...prev[answerId],
            candidateAnswerJson: json.fileName,
            uploadedFileUrl: json.fileUrl,
            uploadedFileName: json.fileName,
          },
        }));
        setUploadingAnswerId(null);
      };
      reader.readAsDataURL(file);
    } catch {
      setUploadingAnswerId(null);
    }
  };

  const handleSubmit = async (autoSubmitted = false) => {
    if (!data?.activeAttempt) return;
    try {
      setSubmitting(true);
      setActionError(null);
      const res = await fetch(
        `/api/recruitment/candidate-portal/${encodeURIComponent(token)}/attempts/${data.activeAttempt.id}/submit`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ answers: buildAnswersPayload(), autoSubmitted }),
        }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setActionError(json.error || 'Failed to submit assessment.');
        return;
      }
      setSubmissionReceipt(json);
      setScreen('SUBMITTED');
      await loadPortal(true);
    } finally {
      setSubmitting(false);
    }
  };

  const isAnsweredCheck = (ans: PortalQuestion) => {
    const val = answersMap[ans.id];
    if (!val) return false;
    if (ans.questionType === 'FILE_UPLOAD') return Boolean(val.uploadedFileUrl);
    if (ans.questionType === 'MCQ_MULTIPLE') return Array.isArray(val.candidateAnswerJson) && val.candidateAnswerJson.length > 0;
    const raw = val.candidateAnswerJson;
    return raw !== null && raw !== undefined && String(raw).trim().length > 0;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-semibold text-slate-600">Loading your assessment workspace...</p>
        </div>
      </div>
    );
  }

  if (fatalError || !data) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-3">
          <ShieldAlert className="w-10 h-10 text-rose-500 mx-auto" />
          <h1 className="text-lg font-bold text-slate-900">Assessment Access Unavailable</h1>
          <p className="text-sm text-slate-600">{fatalError || 'This assessment link is invalid or expired.'}</p>
        </div>
      </div>
    );
  }

  const activeQuestions = data.activeAttempt?.answers || [];
  const currentQ = activeQuestions[currentIdx];

  const renderQuestionInput = (q: PortalQuestion) => {
    const currentVal = answersMap[q.id]?.candidateAnswerJson;
    const opts = q.answerOptionsSnapshotJson?.options || [];

    if (q.questionType === 'MCQ_SINGLE' || (q.questionType === 'IMAGE_BASED' && opts.length > 0)) {
      return (
        <div className="space-y-2.5">
          {opts.map((opt) => {
            const selected = currentVal === opt.id;
            return (
              <label
                key={opt.id}
                className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                  selected ? 'border-indigo-600 bg-indigo-50/70' : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name={`q_${q.id}`}
                  checked={selected}
                  onChange={() =>
                    setAnswersMap((prev) => ({ ...prev, [q.id]: { ...prev[q.id], candidateAnswerJson: opt.id } }))
                  }
                  className="mt-0.5 text-indigo-600"
                />
                <div className="text-sm text-slate-800">
                  <span className="font-mono font-bold text-indigo-700 mr-2">{opt.id}.</span>
                  <span>{opt.text}</span>
                </div>
              </label>
            );
          })}
        </div>
      );
    }

    if (q.questionType === 'MCQ_MULTIPLE') {
      const selectedArr: string[] = Array.isArray(currentVal) ? currentVal : [];
      return (
        <div className="space-y-2.5">
          {opts.map((opt) => {
            const checked = selectedArr.includes(opt.id);
            return (
              <label
                key={opt.id}
                className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                  checked ? 'border-indigo-600 bg-indigo-50/70' : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => {
                    const next = checked ? selectedArr.filter((x) => x !== opt.id) : [...selectedArr, opt.id];
                    setAnswersMap((prev) => ({ ...prev, [q.id]: { ...prev[q.id], candidateAnswerJson: next } }));
                  }}
                  className="mt-0.5 rounded text-indigo-600"
                />
                <div className="text-sm text-slate-800">
                  <span className="font-mono font-bold text-indigo-700 mr-2">{opt.id}.</span>
                  <span>{opt.text}</span>
                </div>
              </label>
            );
          })}
        </div>
      );
    }

    if (q.questionType === 'TRUE_FALSE' || q.questionType === 'YES_NO') {
      const choices =
        q.questionType === 'TRUE_FALSE'
          ? [
              { id: 'true', label: 'True' },
              { id: 'false', label: 'False' },
            ]
          : [
              { id: 'yes', label: 'Yes' },
              { id: 'no', label: 'No' },
            ];
      return (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {choices.map((c) => {
            const selected = String(currentVal || '').toLowerCase() === c.id;
            return (
              <label
                key={c.id}
                className={`flex items-center gap-3 p-4 rounded-xl border cursor-pointer transition-colors ${
                  selected ? 'border-indigo-600 bg-indigo-50/70' : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name={`q_${q.id}`}
                  checked={selected}
                  onChange={() =>
                    setAnswersMap((prev) => ({ ...prev, [q.id]: { ...prev[q.id], candidateAnswerJson: c.id } }))
                  }
                  className="text-indigo-600"
                />
                <span className="font-semibold text-sm text-slate-900">{c.label}</span>
              </label>
            );
          })}
        </div>
      );
    }

    if (q.questionType === 'NUMERICAL') {
      return (
        <div className="flex items-center gap-2 max-w-sm">
          <input
            type="number"
            step="any"
            placeholder="Enter numerical value..."
            value={currentVal ?? ''}
            onChange={(e) =>
              setAnswersMap((prev) => ({ ...prev, [q.id]: { ...prev[q.id], candidateAnswerJson: e.target.value } }))
            }
            className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-mono bg-white"
          />
          {q.answerOptionsSnapshotJson?.numericalUnit && (
            <span className="px-3 py-2 rounded-xl bg-slate-100 text-slate-700 font-semibold text-xs">
              {q.answerOptionsSnapshotJson.numericalUnit}
            </span>
          )}
        </div>
      );
    }

    if (q.questionType === 'RATING_SCALE') {
      const min = Number(q.answerOptionsSnapshotJson?.scaleMin ?? 1);
      const max = Number(q.answerOptionsSnapshotJson?.scaleMax ?? 5);
      const scaleValues = Array.from({ length: Math.max(1, max - min + 1) }, (_, i) => min + i);
      return (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {scaleValues.map((num) => {
              const selected = Number(currentVal) === num;
              return (
                <button
                  key={num}
                  type="button"
                  onClick={() =>
                    setAnswersMap((prev) => ({ ...prev, [q.id]: { ...prev[q.id], candidateAnswerJson: num } }))
                  }
                  className={`w-11 h-11 rounded-xl border font-mono font-bold text-sm transition-colors ${
                    selected
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                  }`}
                >
                  {num}
                </button>
              );
            })}
          </div>
          <div className="flex justify-between text-xs text-slate-500 max-w-md">
            <span>{q.answerOptionsSnapshotJson?.scaleMinLabel || `Min (${min})`}</span>
            <span>{q.answerOptionsSnapshotJson?.scaleMaxLabel || `Max (${max})`}</span>
          </div>
        </div>
      );
    }

    if (q.questionType === 'FILE_UPLOAD') {
      const uploadState = answersMap[q.id];
      return (
        <div className="p-4 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 space-y-3">
          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>{uploadingAnswerId === q.id ? 'Uploading File...' : 'Choose Document / File'}</span>
            <input
              type="file"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFileUpload(q.id, file);
              }}
            />
          </label>
          {uploadState?.uploadedFileName && (
            <div className="p-2.5 rounded-lg bg-white border border-emerald-200 text-xs flex items-center justify-between">
              <span className="font-semibold text-emerald-700">Uploaded: {uploadState.uploadedFileName}</span>
            </div>
          )}
        </div>
      );
    }

    if (q.questionType === 'CODING_TECHNICAL') {
      return (
        <div className="space-y-2">
          {q.answerOptionsSnapshotJson?.codeLanguage && (
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Language / Stack: <strong>{q.answerOptionsSnapshotJson.codeLanguage}</strong></span>
              {q.answerOptionsSnapshotJson.starterCode && !currentVal && (
                <button
                  type="button"
                  onClick={() =>
                    setAnswersMap((prev) => ({
                      ...prev,
                      [q.id]: { ...prev[q.id], candidateAnswerJson: q.answerOptionsSnapshotJson?.starterCode || '' },
                    }))
                  }
                  className="text-indigo-600 font-semibold hover:underline"
                >
                  Load Starter Template
                </button>
              )}
            </div>
          )}
          <textarea
            rows={10}
            placeholder="Write your code or technical architecture solution here..."
            value={currentVal ?? ''}
            onChange={(e) =>
              setAnswersMap((prev) => ({ ...prev, [q.id]: { ...prev[q.id], candidateAnswerJson: e.target.value } }))
            }
            className="w-full border border-slate-300 rounded-xl p-3 font-mono text-xs bg-slate-900 text-slate-100"
          />
        </div>
      );
    }

    // SHORT_ANSWER, DESCRIPTIVE, CASE_STUDY, or subjective IMAGE_BASED
    return (
      <textarea
        rows={q.questionType === 'SHORT_ANSWER' ? 3 : 7}
        placeholder="Type your response here..."
        value={currentVal ?? ''}
        onChange={(e) =>
          setAnswersMap((prev) => ({ ...prev, [q.id]: { ...prev[q.id], candidateAnswerJson: e.target.value } }))
        }
        className="w-full border border-slate-300 rounded-xl p-3.5 text-sm bg-white focus:ring-1 focus:ring-indigo-500"
      />
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Portal Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
              {data.vacancy.companyName} • Candidate Assessment Portal
            </div>
            <h1 className="text-base font-bold text-slate-900">{data.questionnaire.title}</h1>
            <div className="text-xs text-slate-500">
              {data.candidate.fullName} ({data.application.applicationNumber}) • {data.vacancy.positionTitle}
            </div>
          </div>

          <div className="flex items-center gap-3">
            {secondsLeft !== null && (screen === 'TEST' || screen === 'REVIEW') && (
              <div
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-mono font-bold text-sm tabular-nums ${
                  secondsLeft <= 120
                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                    : 'bg-slate-900 text-white'
                }`}
              >
                <Clock className="w-4 h-4" />
                <span>{formatTimer(secondsLeft)}</span>
              </div>
            )}
            {screen === 'TEST' && data.questionnaire.allowSaveResume && (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveProgress(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save Draft'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        {actionError && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {/* Candidate Dashboard Switcher (if candidate has multiple assignments) */}
        {screen === 'INTRO' && data.candidateDashboard.length > 1 && (
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
            <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-indigo-600" />
              <span>Your Assigned Assessments ({data.candidateDashboard.length})</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {data.candidateDashboard.map((item) => (
                <a
                  key={item.assignmentNumber}
                  href={item.portalPath}
                  className={`p-2.5 rounded-lg border text-xs transition-colors ${
                    item.isCurrent
                      ? 'border-indigo-500 bg-indigo-50/70'
                      : 'border-slate-200 bg-slate-50 hover:bg-white'
                  }`}
                >
                  <div className="font-bold text-slate-900 truncate">{item.questionnaireTitle}</div>
                  <div className="text-[11px] text-slate-500 truncate">{item.positionTitle}</div>
                  <div className="text-[10px] font-semibold text-indigo-700 mt-1">{item.assignmentStatus}</div>
                </a>
              ))}
            </div>
          </div>
        )}

        {/* INTRO SCREEN */}
        {screen === 'INTRO' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <span className="px-2.5 py-1 rounded bg-indigo-50 text-indigo-700 text-xs font-bold">
                  {data.questionnaire.categoryName}
                </span>
                <h2 className="text-xl font-bold text-slate-900 mt-2">{data.questionnaire.title}</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Vacancy: {data.vacancy.vacancyTitle} • {data.vacancy.departmentName}
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] uppercase text-slate-500 font-semibold">Questions</div>
                  <div className="text-base font-bold font-mono tabular-nums">{data.questionnaire.totalQuestions}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] uppercase text-slate-500 font-semibold">Max Marks</div>
                  <div className="text-base font-bold font-mono tabular-nums">{data.questionnaire.totalMarks}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] uppercase text-slate-500 font-semibold">Time Limit</div>
                  <div className="text-base font-bold font-mono tabular-nums">
                    {data.questionnaire.enforceTimeLimit && data.questionnaire.actualTimeLimitMinutes
                      ? `${data.questionnaire.actualTimeLimitMinutes}m`
                      : `${data.questionnaire.estimatedDurationMinutes}m`}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] uppercase text-slate-500 font-semibold">Attempts</div>
                  <div className="text-base font-bold font-mono tabular-nums">
                    {data.assignment.attemptsUsed}/{data.assignment.maxAttempts}
                  </div>
                </div>
              </div>
            </div>

            {data.questionnaire.instructions && (
              <div className="p-4 rounded-xl bg-indigo-50/50 border border-indigo-100 space-y-1">
                <div className="text-xs font-bold text-indigo-900">Instructions for Candidate</div>
                <p className="text-sm text-slate-700 whitespace-pre-wrap">{data.questionnaire.instructions}</p>
              </div>
            )}

            {data.completedAttempts.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-700">Previous Submissions</div>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {data.completedAttempts.map((att) => (
                    <div key={att.id} className="p-3 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-mono font-bold text-indigo-700">{att.submissionRef}</span>
                        <span className="text-slate-500 ml-2">
                          Submitted {new Date(att.submittedAt).toLocaleString()}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 font-mono font-bold">
                        {att.obtainedMarks !== undefined && (
                          <span>
                            {att.obtainedMarks}/{att.totalMaxMarks} ({att.percentage}%)
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-800">
                          {att.resultStatus}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {!data.access.allowedToStart ? (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 font-medium">
                {data.access.reason || 'This assessment cannot be started right now.'}
              </div>
            ) : (
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={starting}
                  onClick={handleStartTest}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold shadow-xs disabled:opacity-50"
                >
                  <span>{starting ? 'Preparing Questions...' : 'Start Assessment Now'}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* TEST WORKSPACE */}
        {screen === 'TEST' && currentQ && (
          <div className="space-y-4">
            {/* Question Navigator Strip */}
            <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {activeQuestions.map((q, idx) => {
                  const answered = isAnsweredCheck(q);
                  const isCur = idx === currentIdx;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => {
                        handleSaveProgress(true);
                        setCurrentIdx(idx);
                      }}
                      className={`w-8 h-8 rounded-lg font-mono text-xs font-bold border transition-colors ${
                        isCur
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : answered
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
              {lastSavedAt && <span className="text-[11px] text-slate-400">Draft saved at {lastSavedAt}</span>}
            </div>

            {/* Active Question Card */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-mono text-xs font-bold whitespace-nowrap">
                    Question {currentIdx + 1} of {activeQuestions.length}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-xs font-semibold">
                    {QUESTION_TYPE_LABELS[currentQ.questionType]}
                  </span>
                  {currentQ.isMandatorySnapshot && (
                    <span className="text-xs font-bold text-rose-600 whitespace-nowrap">* Mandatory</span>
                  )}
                </div>
                <span className="font-mono font-bold text-xs text-slate-600 whitespace-nowrap">{currentQ.maxMarks} Marks</span>
              </div>

              <div className="space-y-2">
                <h2 className="text-base font-semibold text-slate-900 whitespace-pre-wrap">
                  {currentQ.questionTextSnapshot}
                </h2>
                {currentQ.instructionsSnapshot && (
                  <p className="text-xs text-slate-500 italic">{currentQ.instructionsSnapshot}</p>
                )}
              </div>

              {currentQ.attachmentUrlSnapshot && (
                <div className="rounded-xl border border-slate-200 p-3 bg-slate-50">
                  <img
                    src={`/api/recruitment/candidate-portal/${encodeURIComponent(token)}/question-attachment/${currentQ.id}`}
                    alt={currentQ.attachmentNameSnapshot || 'Question visual reference'}
                    className="max-h-80 rounded-lg mx-auto object-contain"
                  />
                </div>
              )}

              <div>{renderQuestionInput(currentQ)}</div>

              <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={currentIdx === 0}
                  onClick={() => {
                    handleSaveProgress(true);
                    setCurrentIdx((i) => Math.max(0, i - 1));
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Previous</span>
                </button>

                <div className="flex items-center gap-2">
                  {currentIdx < activeQuestions.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => {
                        handleSaveProgress(true);
                        setCurrentIdx((i) => Math.min(activeQuestions.length - 1, i + 1));
                      }}
                      className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                    >
                      <span>Save & Next</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  ) : data.questionnaire.allowReviewBeforeSubmit ? (
                    <button
                      type="button"
                      onClick={() => {
                        handleSaveProgress(true);
                        setScreen('REVIEW');
                      }}
                      className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                    >
                      <ListChecks className="w-4 h-4" />
                      <span>Review & Submit</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleSubmit(false)}
                      className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      <Send className="w-4 h-4" />
                      <span>{submitting ? 'Submitting...' : 'Submit Assessment'}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* REVIEW SCREEN */}
        {screen === 'REVIEW' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Review Your Answers Before Submitting</h2>
              <p className="text-xs text-slate-500">
                Verify all mandatory questions (*) are answered. Once submitted, this attempt cannot be edited.
              </p>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {activeQuestions.map((q, idx) => {
                const answered = isAnsweredCheck(q);
                return (
                  <div key={q.id} className="p-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0 flex-1 flex items-center gap-2">
                      <span className="font-mono font-bold text-indigo-700 shrink-0">Q{idx + 1}.</span>
                      <span className="font-medium text-slate-900 truncate">{q.questionTextSnapshot}</span>
                      {q.isMandatorySnapshot && !answered && (
                        <span className="text-rose-600 font-bold shrink-0">Mandatory answer missing</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded font-semibold ${
                          answered ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {answered ? 'Answered' : 'Unanswered'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setCurrentIdx(idx);
                          setScreen('TEST');
                        }}
                        className="text-indigo-600 font-semibold hover:underline"
                      >
                        Edit
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-between items-center pt-2">
              <button
                type="button"
                onClick={() => setScreen('TEST')}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700"
              >
                Back to Questions
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleSubmit(false)}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? 'Submitting...' : 'Confirm & Submit Assessment'}</span>
              </button>
            </div>
          </div>
        )}

        {/* SUBMITTED RECEIPT SCREEN */}
        {screen === 'SUBMITTED' && submissionReceipt && (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4 max-w-xl mx-auto">
            <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
            <h2 className="text-xl font-bold text-slate-900">Assessment Submitted Successfully</h2>
            <p className="text-sm text-slate-600">
              Thank you, <strong>{data.candidate.fullName}</strong>. Your answers have been recorded securely.
            </p>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5 text-left">
              <div>
                <strong>Submission Reference:</strong>{' '}
                <span className="font-mono text-indigo-700">{submissionReceipt.submissionRef}</span>
              </div>
              <div>
                <strong>Submitted At:</strong> {new Date(submissionReceipt.submittedAt).toLocaleString()}
              </div>
              <div>
                <strong>Evaluation Status:</strong>{' '}
                {submissionReceipt.status === 'PENDING_EVALUATION'
                  ? 'Pending Manual Evaluation by HR / Technical Panel'
                  : submissionReceipt.resultStatus || 'Submitted'}
              </div>
              {submissionReceipt.obtainedMarks !== undefined && (
                <div>
                  <strong>Score:</strong> {submissionReceipt.obtainedMarks} / {submissionReceipt.totalMaxMarks} (
                  {submissionReceipt.percentage}%) — {submissionReceipt.resultStatus}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
