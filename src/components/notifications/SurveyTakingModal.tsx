import React, { useState, useEffect } from 'react';
import {
  X,
  CheckCircle2,
  Clock,
  Lock,
  Eye,
  AlertCircle,
  HelpCircle,
  Save,
  Send,
  Star,
  Check,
  Sparkles,
  Shield,
  FileText,
} from 'lucide-react';
import type { SurveyItem, SurveyQuestionItem } from '../../types/survey.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface SurveyTakingModalProps {
  surveyId: string;
  onClose: () => void;
  onSubmitSuccess: () => void;
}

export const SurveyTakingModal: React.FC<SurveyTakingModalProps> = ({
  surveyId,
  onClose,
  onSubmitSuccess,
}) => {
  const { authFetch } = useAuth();
  const [survey, setSurvey] = useState<SurveyItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [submitting, setSubmitting] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [draftSavedToast, setDraftSavedToast] = useState(false);

  useEffect(() => {
    fetchSurveyDetails();
  }, [surveyId]);

  const fetchSurveyDetails = async () => {
    try {
      setLoading(true);
      const res = await authFetch(`/api/surveys/${surveyId}`);
      if (res.ok) {
        const data = await res.json();
        const s: SurveyItem = data.survey;
        setSurvey(s);

        // Pre-populate draft answers if present
        if (s.draftAnswers && typeof s.draftAnswers === 'object') {
          setAnswers(s.draftAnswers);
        }
      } else {
        setErrorMessage('Failed to load survey details.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error loading survey');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectOption = (questionId: string, optionId: string, isMultiple: boolean) => {
    const current = answers[questionId]?.selectedOptionIds || [];
    let updated: string[];

    if (isMultiple) {
      if (current.includes(optionId)) {
        updated = current.filter((id: string) => id !== optionId);
      } else {
        updated = [...current, optionId];
      }
    } else {
      updated = [optionId];
    }

    setAnswers({
      ...answers,
      [questionId]: {
        ...answers[questionId],
        questionId,
        selectedOptionIds: updated,
      },
    });
    setErrorMessage(null);
  };

  const handleSetRating = (questionId: string, rating: number) => {
    setAnswers({
      ...answers,
      [questionId]: {
        ...answers[questionId],
        questionId,
        numericRating: rating,
      },
    });
    setErrorMessage(null);
  };

  const handleSetTextAnswer = (questionId: string, text: string) => {
    setAnswers({
      ...answers,
      [questionId]: {
        ...answers[questionId],
        questionId,
        textAnswer: text,
      },
    });
    setErrorMessage(null);
  };

  // Calculate completion percentage
  const totalQuestions = survey?.questions?.length || 0;
  const answeredCount = (survey?.questions || []).filter((q) => {
    const a = answers[q.id];
    if (!a) return false;
    if (q.questionType === 'RATING_SCALE') return a.numericRating !== undefined && a.numericRating !== null;
    if (q.questionType === 'TEXT_RESPONSE' || q.questionType === 'SHORT_ANSWER')
      return Boolean(a.textAnswer && a.textAnswer.trim().length > 0);
    return Boolean(a.selectedOptionIds && a.selectedOptionIds.length > 0);
  }).length;

  const progressPercentage = totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;

  // Save Draft
  const handleSaveDraft = async () => {
    try {
      setSavingDraft(true);
      setErrorMessage(null);
      const res = await authFetch(`/api/surveys/${surveyId}/draft`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ draftAnswers: answers }),
      });
      if (res.ok) {
        setDraftSavedToast(true);
        setTimeout(() => setDraftSavedToast(false), 3000);
      } else {
        const data = await res.json();
        setErrorMessage(data.error || 'Failed to save draft.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error saving draft');
    } finally {
      setSavingDraft(false);
    }
  };

  // Submit Completed Survey
  const handleSubmitSurvey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!survey) return;

    // Frontend validation of required questions
    for (const q of survey.questions || []) {
      if (q.isRequired) {
        const a = answers[q.id];
        if (!a) {
          setErrorMessage(`Please answer required question: "${q.questionText}"`);
          return;
        }
        if (
          (q.questionType === 'SINGLE_CHOICE' ||
            q.questionType === 'MULTIPLE_CHOICE' ||
            q.questionType === 'YES_NO' ||
            q.questionType === 'AGREEMENT_SCALE') &&
          (!a.selectedOptionIds || a.selectedOptionIds.length === 0)
        ) {
          setErrorMessage(`Please select an option for: "${q.questionText}"`);
          return;
        }
        if (q.questionType === 'RATING_SCALE' && (a.numericRating === undefined || a.numericRating === null)) {
          setErrorMessage(`Please provide a rating for: "${q.questionText}"`);
          return;
        }
        if (
          (q.questionType === 'TEXT_RESPONSE' || q.questionType === 'SHORT_ANSWER') &&
          (!a.textAnswer || !a.textAnswer.trim())
        ) {
          setErrorMessage(`Please provide a written response for: "${q.questionText}"`);
          return;
        }
      }
    }

    try {
      setSubmitting(true);
      setErrorMessage(null);

      const formattedAnswers = Object.values(answers);
      const res = await authFetch(`/api/surveys/${surveyId}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers: formattedAnswers }),
      });

      if (res.ok) {
        setSuccessMessage('Your response has been successfully submitted. Thank you for your feedback!');
        setTimeout(() => {
          onSubmitSuccess();
        }, 1500);
      } else {
        const data = await res.json();
        setErrorMessage(data.error || 'Failed to submit survey.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error submitting survey');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
        <div className="bg-white rounded-2xl p-8 max-w-md w-full shadow-2xl flex flex-col items-center justify-center gap-3">
          <div className="w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-semibold text-slate-700">Loading survey questions...</p>
        </div>
      </div>
    );
  }

  if (!survey) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
        <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl">
          <p className="text-rose-600 text-sm font-semibold mb-4">{errorMessage || 'Survey could not be loaded.'}</p>
          <button
            onClick={onClose}
            className="w-full py-2 bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-700 text-xs font-bold"
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 md:p-6 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[92vh] flex flex-col border border-slate-200 animate-in fade-in duration-200 my-auto">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 flex items-start justify-between bg-slate-50/80 rounded-t-2xl">
          <div className="space-y-1 pr-4">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200/60">
                {formatStatusLabel(survey.category)}
              </span>
              {survey.isAnonymous ? (
                <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                  <Shield className="w-3 h-3" />
                  Strictly Anonymous
                </span>
              ) : (
                <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200/60">
                  <Lock className="w-3 h-3" />
                  Identified Survey
                </span>
              )}
              {survey.estimatedMinutes && (
                <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600">
                  <Clock className="w-3 h-3" /> ~{survey.estimatedMinutes} mins
                </span>
              )}
            </div>
            <h2 className="text-xl font-bold text-slate-900 leading-tight pt-1">{survey.title}</h2>
            {survey.description && (
              <p className="text-xs text-slate-600 pt-0.5">{survey.description}</p>
            )}
            {survey.instructions && (
              <div className="mt-2 p-2.5 bg-blue-50/70 border border-blue-100 rounded-lg text-xs text-blue-800">
                <span className="font-bold">Instructions: </span>
                {survey.instructions}
              </div>
            )}
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-200/70 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Progress Bar */}
        <div className="bg-slate-100 px-6 py-2.5 border-b border-slate-200/70 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <span>Progress:</span>
            <span className="text-indigo-600 font-bold">{progressPercentage}%</span>
            <span className="text-slate-400 text-[11px]">
              ({answeredCount} of {totalQuestions} answered)
            </span>
          </div>
          <div className="w-48 bg-slate-200 rounded-full h-2 overflow-hidden">
            <div
              className="bg-indigo-600 h-2 rounded-full transition-all duration-300"
              style={{ width: `${progressPercentage}%` }}
            />
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmitSurvey} className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
          {errorMessage && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>{errorMessage}</span>
            </div>
          )}

          {draftSavedToast && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl text-xs font-medium flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
              <span>Draft answers saved successfully. You can safely return and complete this later.</span>
            </div>
          )}

          {successMessage && (
            <div className="p-4 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-xl text-sm font-bold flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600" />
              <span>{successMessage}</span>
            </div>
          )}

          {(survey.questions || []).map((q, index) => {
            const ans = answers[q.id] || {};
            const selectedOptions: string[] = ans.selectedOptionIds || [];
            const ratingValue = ans.numericRating;
            const textVal = ans.textAnswer || '';

            return (
              <div
                key={q.id}
                className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-3 transition-all hover:border-slate-300"
              >
                {/* Question Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center shrink-0">
                        {index + 1}
                      </span>
                      <h3 className="text-sm font-bold text-slate-900">
                        {q.questionText}
                        {q.isRequired && <span className="text-rose-500 ml-1 font-bold">*</span>}
                      </h3>
                    </div>
                    {q.description && (
                      <p className="text-xs text-slate-500 pl-8">{q.description}</p>
                    )}
                  </div>
                  <span className="text-[10px] font-semibold text-slate-400 bg-slate-50 px-2 py-0.5 rounded border border-slate-100 uppercase shrink-0">
                    {formatStatusLabel(q.questionType)}
                  </span>
                </div>

                {/* Question Inputs by Type */}
                <div className="pl-8 pt-2">
                  {/* SINGLE CHOICE / YES_NO */}
                  {(q.questionType === 'SINGLE_CHOICE' || q.questionType === 'YES_NO') && (
                    <div className="space-y-2">
                      {(q.options || []).map((opt) => {
                        const isSelected = selectedOptions.includes(opt.id);
                        return (
                          <button
                            type="button"
                            key={opt.id}
                            onClick={() => handleSelectOption(q.id, opt.id, false)}
                            className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left text-xs font-medium transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-indigo-50/70 border-indigo-400 text-indigo-900 shadow-2xs'
                                : 'bg-slate-50/50 border-slate-200 text-slate-700 hover:bg-slate-100/70'
                            }`}
                          >
                            <div
                              className={`w-4 h-4 rounded-full border flex items-center justify-center transition-all ${
                                isSelected
                                  ? 'border-indigo-600 bg-indigo-600'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                            </div>
                            <span className="flex-1">{opt.optionText}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* MULTIPLE CHOICE */}
                  {q.questionType === 'MULTIPLE_CHOICE' && (
                    <div className="space-y-2">
                      <p className="text-[11px] text-slate-400 italic mb-1">
                        Select one or more choices:
                      </p>
                      {(q.options || []).map((opt) => {
                        const isSelected = selectedOptions.includes(opt.id);
                        return (
                          <button
                            type="button"
                            key={opt.id}
                            onClick={() => handleSelectOption(q.id, opt.id, true)}
                            className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left text-xs font-medium transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-indigo-50/70 border-indigo-400 text-indigo-900 shadow-2xs'
                                : 'bg-slate-50/50 border-slate-200 text-slate-700 hover:bg-slate-100/70'
                            }`}
                          >
                            <div
                              className={`w-4 h-4 rounded border flex items-center justify-center transition-all ${
                                isSelected
                                  ? 'border-indigo-600 bg-indigo-600 text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                            </div>
                            <span className="flex-1">{opt.optionText}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* AGREEMENT SCALE */}
                  {q.questionType === 'AGREEMENT_SCALE' && (
                    <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                      {(q.options || []).map((opt) => {
                        const isSelected = selectedOptions.includes(opt.id);
                        return (
                          <button
                            type="button"
                            key={opt.id}
                            onClick={() => handleSelectOption(q.id, opt.id, false)}
                            className={`p-3 rounded-xl border text-center text-xs font-medium transition-all cursor-pointer flex flex-col items-center justify-center gap-1.5 min-h-[60px] ${
                              isSelected
                                ? 'bg-indigo-600 border-indigo-600 text-white shadow-xs'
                                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <span className="text-[11px] font-bold">{opt.optionText}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* RATING SCALE */}
                  {q.questionType === 'RATING_SCALE' && (
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 flex-wrap">
                        {Array.from(
                          { length: (q.config?.maxRating || 5) - (q.config?.minRating || 1) + 1 },
                          (_, i) => (q.config?.minRating || 1) + i
                        ).map((num) => {
                          const isSelected = ratingValue === num;
                          return (
                            <button
                              type="button"
                              key={num}
                              onClick={() => handleSetRating(q.id, num)}
                              className={`w-11 h-11 rounded-xl border font-bold text-sm transition-all flex items-center justify-center cursor-pointer ${
                                isSelected
                                  ? 'bg-indigo-600 border-indigo-600 text-white shadow-md scale-105'
                                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              {num}
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium px-1 max-w-xs">
                        <span>{q.config?.minLabel || '1 = Lowest'}</span>
                        <span>{q.config?.maxLabel || `${q.config?.maxRating || 5} = Highest`}</span>
                      </div>
                    </div>
                  )}

                  {/* TEXT RESPONSE */}
                  {q.questionType === 'TEXT_RESPONSE' && (
                    <div className="space-y-1">
                      <textarea
                        rows={3}
                        value={textVal}
                        onChange={(e) => handleSetTextAnswer(q.id, e.target.value)}
                        placeholder="Write your feedback here..."
                        className="w-full text-xs p-3 rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 bg-slate-50/50"
                      />
                      <div className="text-right text-[10px] text-slate-400">
                        {textVal.length} characters
                      </div>
                    </div>
                  )}

                  {/* SHORT ANSWER */}
                  {q.questionType === 'SHORT_ANSWER' && (
                    <input
                      type="text"
                      value={textVal}
                      onChange={(e) => handleSetTextAnswer(q.id, e.target.value)}
                      placeholder="Brief one-line response..."
                      className="w-full text-xs p-2.5 rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 bg-slate-50/50"
                    />
                  )}
                </div>
              </div>
            );
          })}
        </form>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/90 rounded-b-2xl flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleSaveDraft}
            disabled={savingDraft || submitting}
            className="flex items-center gap-1.5 px-4 py-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100 transition-all cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4 text-slate-500" />
            <span>{savingDraft ? 'Saving Draft...' : 'Save Draft'}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmitSurvey}
              disabled={submitting}
              className="flex items-center gap-1.5 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md hover:shadow-lg transition-all cursor-pointer disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span>{submitting ? 'Submitting...' : 'Submit Survey'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
