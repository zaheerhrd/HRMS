import React, { useState, useEffect, useRef } from 'react';
import {
  GraduationCap,
  Plus,
  Award,
  CheckCircle2,
  AlertCircle,
  Calendar,
  X,
  Send,
  RefreshCw,
  BookOpen,
  HelpCircle,
  Clock,
  Play,
  Check,
  RotateCcw,
  Timer,
  Search,
  Eye,
  Star,
  ChevronRight,
  ChevronLeft,
  FileQuestion,
  CheckSquare,
  Square,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useEss } from './EssContext.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import type { EmployeeQuizCard, QuizQuestionItem, QuizAttemptItem, QuizAttemptAnswerItem, QuizItem } from '../../types/quiz.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const EssTrainingSubView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedEmployeeId, language } = useEss();

  const [activeTab, setActiveTab] = useState<'quizzes' | 'enrollments' | 'requests'>('quizzes');
  const [requests, setRequests] = useState<any[]>([]);
  const [enrollments, setEnrollments] = useState<any[]>([]);
  const [quizzes, setQuizzes] = useState<EmployeeQuizCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingQuizzes, setLoadingQuizzes] = useState(false);
  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);

  // Filter state for Quizzes
  const [quizSearch, setQuizSearch] = useState('');
  const [quizFilter, setQuizFilter] = useState<'ALL' | 'AVAILABLE' | 'IN_PROGRESS' | 'EVALUATION_PENDING' | 'COMPLETED' | 'EXPIRED'>('ALL');

  // Form state for Training Request
  const [programTitle, setProgramTitle] = useState('');
  const [category, setCategory] = useState('TECHNICAL_SKILLS');
  const [businessJustification, setBusinessJustification] = useState('');
  const [expectedOutcome, setExpectedOutcome] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Quiz Taking Modal State
  const [isTakingQuiz, setIsTakingQuiz] = useState(false);
  const [currentTakingQuiz, setCurrentTakingQuiz] = useState<EmployeeQuizCard | null>(null);
  const [currentAttempt, setCurrentAttempt] = useState<QuizAttemptItem | null>(null);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestionItem[]>([]);
  const [currentQIndex, setCurrentQIndex] = useState(0);
  const [answersState, setAnswersState] = useState<
    Record<string, { selectedOptions?: string[]; answerText?: string; ratingValue?: number }>
  >({});
  const [secondsRemaining, setSecondsRemaining] = useState<number | null>(null);
  const [isSubmittingQuiz, setIsSubmittingQuiz] = useState(false);
  const [showConfirmSubmit, setShowConfirmSubmit] = useState(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Quiz Result Modal State
  const [viewingResultAttemptId, setViewingResultAttemptId] = useState<string | null>(null);
  const [resultDetail, setResultDetail] = useState<{
    attempt: QuizAttemptItem;
    answers: QuizAttemptAnswerItem[];
    quiz: QuizItem;
  } | null>(null);
  const [loadingResult, setLoadingResult] = useState(false);

  const isUrdu = language === 'ur';

  // Fetch standard training enrollments and requests
  const fetchTrainingData = async () => {
    try {
      setLoading(true);
      const url = selectedEmployeeId
        ? `/api/ess/training?asEmployeeId=${selectedEmployeeId}`
        : '/api/ess/training';
      const res = await authFetch(url);
      if (res.ok) {
        const json = await res.json();
        setRequests(json.requests || []);
        setEnrollments(json.enrollments || []);
      }
    } catch (err) {
      console.error('Failed to load training data:', err);
    } finally {
      setLoading(false);
    }
  };

  // Fetch assigned quizzes for the employee
  const fetchQuizzes = async () => {
    try {
      setLoadingQuizzes(true);
      const url = selectedEmployeeId
        ? `/api/ess/training/quizzes?asEmployeeId=${selectedEmployeeId}`
        : '/api/ess/training/quizzes';
      const res = await authFetch(url, {
        headers: selectedEmployeeId ? { 'x-ess-employee-id': selectedEmployeeId } : {},
      });
      if (res.ok) {
        const data = await res.json();
        setQuizzes(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Failed to load quizzes:', err);
    } finally {
      setLoadingQuizzes(false);
    }
  };

  useEffect(() => {
    fetchTrainingData();
    fetchQuizzes();
  }, [selectedEmployeeId]);

  // Handle Training Request Submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!programTitle.trim() || !businessJustification.trim()) {
      setFeedback({ type: 'error', message: 'Program title and business justification are required.' });
      return;
    }

    try {
      setSubmitting(true);
      setFeedback(null);

      const res = await authFetch('/api/ess/training/request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(selectedEmployeeId ? { 'x-ess-employee-id': selectedEmployeeId } : {}),
        },
        body: JSON.stringify({
          programTitle,
          category,
          businessJustification,
          expectedOutcome,
        }),
      });

      if (res.ok) {
        setFeedback({
          type: 'success',
          message: 'Training nomination request submitted for department head and HR L&D review!',
        });
        await fetchTrainingData();
        setTimeout(() => {
          setIsApplyModalOpen(false);
          setFeedback(null);
          setProgramTitle('');
          setBusinessJustification('');
          setExpectedOutcome('');
        }, 2000);
      } else {
        const err = await res.json();
        setFeedback({ type: 'error', message: err.error || 'Failed to submit training request.' });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Network error' });
    } finally {
      setSubmitting(false);
    }
  };

  // Start or Resume a Quiz Attempt
  const handleStartQuiz = async (quizCard: EmployeeQuizCard) => {
    try {
      const url = `/api/ess/training/quizzes/${quizCard.quizId}/start${
        selectedEmployeeId ? `?asEmployeeId=${selectedEmployeeId}` : ''
      }`;
      const res = await authFetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(selectedEmployeeId ? { 'x-ess-employee-id': selectedEmployeeId } : {}),
        },
      });

      if (!res.ok) {
        const err = await res.json();
        alert(err.error || 'Failed to start quiz attempt.');
        return;
      }

      const data = await res.json();
      setCurrentTakingQuiz(quizCard);
      setCurrentAttempt(data.attempt);
      setQuizQuestions(data.questions || []);
      setCurrentQIndex(0);
      setAnswersState({});

      // Calculate time remaining based on backend startedAt and timeLimitMinutes
      const startTime = new Date(data.attempt.startedAt).getTime();
      const limitSeconds = (quizCard.timeLimitMinutes || 30) * 60;
      const elapsedSeconds = Math.floor((Date.now() - startTime) / 1000);
      const remaining = Math.max(0, limitSeconds - elapsedSeconds);
      setSecondsRemaining(remaining);

      setIsTakingQuiz(true);
    } catch (err: any) {
      console.error('Error starting quiz:', err);
      alert('Error initiating quiz session.');
    }
  };

  // Timer Countdown Effect
  useEffect(() => {
    if (!isTakingQuiz || secondsRemaining === null) return;

    if (secondsRemaining <= 0) {
      // Auto submit on timeout
      handleFinalSubmit(true);
      return;
    }

    timerRef.current = setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev === null || prev <= 1) {
          clearInterval(timerRef.current!);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isTakingQuiz, secondsRemaining]);

  // Answer handler for options / text / rating
  const handleSelectOption = (questionId: string, optionId: string, allowMultiple: boolean) => {
    setAnswersState((prev) => {
      const current = prev[questionId] || {};
      let selected = current.selectedOptions || [];

      if (allowMultiple) {
        if (selected.includes(optionId)) {
          selected = selected.filter((id) => id !== optionId);
        } else {
          selected = [...selected, optionId];
        }
      } else {
        selected = [optionId];
      }

      return {
        ...prev,
        [questionId]: {
          ...current,
          selectedOptions: selected,
        },
      };
    });
  };

  const handleTextAnswerChange = (questionId: string, text: string) => {
    setAnswersState((prev) => ({
      ...prev,
      [questionId]: {
        ...(prev[questionId] || {}),
        answerText: text,
      },
    }));
  };

  const handleRatingChange = (questionId: string, rating: number) => {
    setAnswersState((prev) => ({
      ...prev,
      [questionId]: {
        ...(prev[questionId] || {}),
        ratingValue: rating,
      },
    }));
  };

  // Submit Completed Quiz Attempt
  const handleFinalSubmit = async (isAutoTimedOut: boolean = false) => {
    if (!currentAttempt) return;

    try {
      setIsSubmittingQuiz(true);
      if (timerRef.current) clearInterval(timerRef.current);

      // Build answer payload
      const answersPayload = quizQuestions.map((q) => {
        const state = answersState[q.id] || {};
        return {
          questionId: q.id,
          selectedOptions: state.selectedOptions || [],
          answerText: state.answerText || '',
          ratingValue: state.ratingValue !== undefined ? state.ratingValue : undefined,
        };
      });

      const url = `/api/ess/training/quizzes/attempts/${currentAttempt.id}/submit${
        selectedEmployeeId ? `?asEmployeeId=${selectedEmployeeId}` : ''
      }`;
      const res = await authFetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(selectedEmployeeId ? { 'x-ess-employee-id': selectedEmployeeId } : {}),
        },
        body: JSON.stringify({ answers: answersPayload }),
      });

      if (!res.ok) {
        const err = await res.json();
        alert(err.error || 'Failed to submit quiz attempt.');
        return;
      }

      const result = await res.json();
      setIsTakingQuiz(false);
      setShowConfirmSubmit(false);
      await fetchQuizzes();

      // Open result modal to show instant score / evaluation pending status
      handleViewResult(currentAttempt.id);

      if (isAutoTimedOut) {
        alert('Time limit expired! Your answers have been automatically submitted.');
      }
    } catch (err) {
      console.error('Error submitting quiz:', err);
      alert('Error finalizing quiz submission.');
    } finally {
      setIsSubmittingQuiz(false);
    }
  };

  // View Attempt Details / Result
  const handleViewResult = async (attemptId: string) => {
    try {
      setLoadingResult(true);
      setViewingResultAttemptId(attemptId);
      const url = `/api/ess/training/quizzes/attempts/${attemptId}${
        selectedEmployeeId ? `?asEmployeeId=${selectedEmployeeId}` : ''
      }`;
      const res = await authFetch(url, {
        headers: selectedEmployeeId ? { 'x-ess-employee-id': selectedEmployeeId } : {},
      });
      if (res.ok) {
        const data = await res.json();
        const attempt = data.attempt || data;
        const answers = data.answers || [];
        const quiz = data.quiz || {
          quizCode: data.quizCode || '',
          title: data.quizTitle || '',
          totalMarks: data.maxPossibleScore || 100,
          passingPercentage: 60,
        };
        setResultDetail({ attempt, answers, quiz });
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to load attempt result.');
        setViewingResultAttemptId(null);
      }
    } catch (err) {
      console.error('Error viewing result:', err);
      alert('Error retrieving attempt summary.');
      setViewingResultAttemptId(null);
    } finally {
      setLoadingResult(false);
    }
  };

  // Filter quizzes
  const filteredQuizzes = quizzes.filter((q) => {
    const matchesSearch =
      q.title.toLowerCase().includes(quizSearch.toLowerCase()) ||
      (q.topic && q.topic.toLowerCase().includes(quizSearch.toLowerCase())) ||
      q.quizCode.toLowerCase().includes(quizSearch.toLowerCase());

    if (!matchesSearch) return false;

    if (quizFilter === 'ALL') return true;
    if (quizFilter === 'AVAILABLE') return q.cardStatus === 'AVAILABLE';
    if (quizFilter === 'IN_PROGRESS') return q.cardStatus === 'IN_PROGRESS';
    if (quizFilter === 'EVALUATION_PENDING') return q.cardStatus === 'EVALUATION_PENDING';
    if (quizFilter === 'COMPLETED') return q.cardStatus === 'PASSED' || q.cardStatus === 'FAILED';
    if (quizFilter === 'EXPIRED') return q.cardStatus === 'EXPIRED';

    return true;
  });

  // Calculate high-level summary metrics
  const totalAssignedQuizzes = quizzes.length;
  const inProgressQuizzes = quizzes.filter((q) => q.cardStatus === 'IN_PROGRESS' || q.cardStatus === 'EVALUATION_PENDING').length;
  const passedQuizzes = quizzes.filter((q) => q.cardStatus === 'PASSED').length;
  const scoredQuizzes = quizzes.filter((q) => q.bestScore !== null);
  const avgScore =
    scoredQuizzes.length > 0
      ? (scoredQuizzes.reduce((acc, q) => acc + (q.bestScore || 0), 0) / scoredQuizzes.length).toFixed(1)
      : null;

  // Format seconds into MM:SS
  const formatTime = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const remainingSecs = secs % 60;
    return `${mins.toString().padStart(2, '0')}:${remainingSecs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Tab Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-indigo-600" />
            <span>{isUrdu ? 'تربیت اور ہنر مندی کی ترقی' : 'My Training & Assessments'}</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Participate in interactive training quizzes, view completed courses, track certifications, and submit training requests.
          </p>
        </div>

        {activeTab !== 'quizzes' && (
          <button
            type="button"
            onClick={() => setIsApplyModalOpen(true)}
            className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center justify-center gap-1.5 cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>{isUrdu ? 'نئی تربیت کی درخواست' : 'Request Training'}</span>
          </button>
        )}
      </div>

      {/* Primary Sub-Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab('quizzes')}
          className={`pb-3 px-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition-colors cursor-pointer ${
            activeTab === 'quizzes'
              ? 'border-indigo-600 text-indigo-700'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <HelpCircle className="w-4 h-4" />
          <span>My Quizzes & Tests</span>
          {quizzes.filter((q) => q.cardStatus === 'AVAILABLE' || q.cardStatus === 'IN_PROGRESS').length > 0 && (
            <span className="bg-indigo-100 text-indigo-700 text-[10px] font-bold px-2 py-0.5 rounded-full">
              {quizzes.filter((q) => q.cardStatus === 'AVAILABLE' || q.cardStatus === 'IN_PROGRESS').length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('enrollments')}
          className={`pb-3 px-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition-colors cursor-pointer ${
            activeTab === 'enrollments'
              ? 'border-indigo-600 text-indigo-700'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>Enrolled Programs ({enrollments.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('requests')}
          className={`pb-3 px-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition-colors cursor-pointer ${
            activeTab === 'requests'
              ? 'border-indigo-600 text-indigo-700'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <GraduationCap className="w-4 h-4" />
          <span>Nomination Requests ({requests.length})</span>
        </button>
      </div>

      {/* TAB 1: QUIZZES & ASSESSMENTS */}
      {activeTab === 'quizzes' && (
        <div className="space-y-5">
          {/* Summary Stat Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500 font-medium">Assigned Quizzes</span>
                <HelpCircle className="w-4 h-4 text-indigo-600" />
              </div>
              <div className="text-xl font-bold text-slate-900 mt-2">{totalAssignedQuizzes}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">Assigned to your profile</div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500 font-medium">In Progress / Pending</span>
                <Clock className="w-4 h-4 text-amber-600" />
              </div>
              <div className="text-xl font-bold text-amber-600 mt-2">{inProgressQuizzes}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">Active or awaiting review</div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500 font-medium">Passed Assessments</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-xl font-bold text-emerald-600 mt-2">{passedQuizzes}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">Successfully certified</div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500 font-medium">Average Score</span>
                <Award className="w-4 h-4 text-blue-600" />
              </div>
              <div className="text-xl font-bold text-blue-600 mt-2">{avgScore ? `${avgScore}%` : 'N/A'}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">Overall assessment average</div>
            </div>
          </div>

          {/* Search and Status Filters */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col md:flex-row items-center justify-between gap-3">
            <div className="relative w-full md:w-72">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search quiz title, topic or code..."
                value={quizSearch}
                onChange={(e) => setQuizSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-hidden focus:border-indigo-500"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-1 md:pb-0 text-xs">
              {[
                { key: 'ALL', label: 'All' },
                { key: 'AVAILABLE', label: 'Ready to Take' },
                { key: 'IN_PROGRESS', label: 'In Progress' },
                { key: 'EVALUATION_PENDING', label: 'Under Review' },
                { key: 'COMPLETED', label: 'Completed' },
                { key: 'EXPIRED', label: 'Expired' },
              ].map((f) => (
                <button
                  key={f.key}
                  onClick={() => setQuizFilter(f.key as any)}
                  className={`px-3 py-1 rounded-lg text-xs font-medium shrink-0 cursor-pointer transition-colors ${
                    quizFilter === f.key
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Quizzes List / Grid */}
          {loadingQuizzes ? (
            <div className="p-12 text-center text-slate-500 bg-white rounded-xl border border-slate-200">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-600" />
              <p className="text-xs">Loading training assessments...</p>
            </div>
          ) : filteredQuizzes.length === 0 ? (
            <div className="p-12 text-center text-slate-400 bg-white rounded-xl border border-slate-200">
              <FileQuestion className="w-8 h-8 mx-auto mb-2 text-slate-300" />
              <p className="text-sm font-medium text-slate-600">No quizzes match your filter criteria.</p>
              <p className="text-xs text-slate-400 mt-1">
                You will be notified whenever new training assessments are assigned by HR or your trainer.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredQuizzes.map((q) => {
                const statusBadges: Record<string, { label: string; bg: string; text: string; border: string }> = {
                  AVAILABLE: { label: 'Ready to Take', bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },
                  IN_PROGRESS: { label: 'In Progress', bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200' },
                  EVALUATION_PENDING: { label: 'Review Pending', bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-200' },
                  PASSED: { label: 'Passed', bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },
                  FAILED: { label: 'Failed', bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-200' },
                  EXPIRED: { label: 'Expired', bg: 'bg-slate-100', text: 'text-slate-600', border: 'border-slate-200' },
                  UPCOMING: { label: 'Upcoming', bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200' },
                };

                const badge = statusBadges[q.cardStatus] || statusBadges.AVAILABLE;

                return (
                  <div
                    key={q.quizId}
                    className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs hover:shadow-md transition-shadow flex flex-col justify-between"
                  >
                    <div>
                      {/* Top Badges */}
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <span className="font-mono text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                          {q.quizCode}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {q.isMandatory && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                              Mandatory
                            </span>
                          )}
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${badge.bg} ${badge.text} ${badge.border}`}
                          >
                            {badge.label}
                          </span>
                        </div>
                      </div>

                      {/* Title & Topic */}
                      <h4 className="text-sm font-bold text-slate-900 leading-snug line-clamp-2">
                        {q.title}
                      </h4>
                      {q.topic && (
                        <p className="text-[11px] text-indigo-600 font-medium mt-0.5">{q.topic}</p>
                      )}

                      {/* Course / Program link if any */}
                      {q.programName && (
                        <div className="mt-2 text-[11px] text-slate-500 bg-slate-50 px-2.5 py-1 rounded-md border border-slate-100 line-clamp-1">
                          <span className="font-semibold text-slate-700">Course:</span> {q.programName}
                        </div>
                      )}

                      {/* Description preview */}
                      {q.description && (
                        <p className="text-xs text-slate-500 mt-2 line-clamp-2 leading-relaxed">
                          {q.description}
                        </p>
                      )}

                      {/* Specs pills */}
                      <div className="grid grid-cols-2 gap-2 mt-4 text-xs text-slate-600 bg-slate-50/70 p-2.5 rounded-xl border border-slate-100">
                        <div className="flex items-center gap-1.5">
                          <Timer className="w-3.5 h-3.5 text-indigo-500" />
                          <span>{q.timeLimitMinutes} Mins</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                          <span>
                            Attempt {q.attemptsUsed} / {q.maxAttempts}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 col-span-2 text-[11px] text-slate-500">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          <span>Closes: {formatDate(q.closingDate)}</span>
                        </div>
                      </div>

                      {/* Past Scores Preview if any */}
                      {q.bestScore !== null && (
                        <div className="mt-3 flex items-center justify-between text-xs px-2 py-1.5 rounded-lg bg-emerald-50/70 border border-emerald-100">
                          <span className="text-[11px] text-emerald-800 font-medium">Best Score:</span>
                          <span className="font-bold text-emerald-700">{q.bestScore}%</span>
                        </div>
                      )}
                    </div>

                    {/* Action Buttons */}
                    <div className="mt-5 pt-3 border-t border-slate-100 flex items-center gap-2">
                      {q.cardStatus === 'IN_PROGRESS' ? (
                        <button
                          type="button"
                          onClick={() => handleStartQuiz(q)}
                          className="flex-1 py-2 px-3 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Resume Attempt</span>
                        </button>
                      ) : q.canStart && q.cardStatus === 'AVAILABLE' ? (
                        <button
                          type="button"
                          onClick={() => handleStartQuiz(q)}
                          className="flex-1 py-2 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Start Assessment</span>
                        </button>
                      ) : q.canRetake ? (
                        <button
                          type="button"
                          onClick={() => handleStartQuiz(q)}
                          className="flex-1 py-2 px-3 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Retake Quiz</span>
                        </button>
                      ) : null}

                      {/* View result button if attempted before */}
                      {(q.latestAttemptId || q.cardStatus === 'PASSED' || q.cardStatus === 'FAILED' || q.cardStatus === 'EVALUATION_PENDING') && (
                        <button
                          type="button"
                          onClick={() => handleViewResult(q.latestAttemptId || q.activeAttemptId || '')}
                          className="py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                          title="View Result and Feedback"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Results</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ENROLLED PROGRAMS & CERTIFICATIONS */}
      {activeTab === 'enrollments' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-indigo-600" />
              <span>Enrolled Programs & Completed Certifications</span>
            </h3>
            <span className="text-xs text-slate-500">{enrollments.length} records</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Participant ID</th>
                  <th className="py-3 px-4">Attendance Status</th>
                  <th className="py-3 px-4">Pre-Assessment Score</th>
                  <th className="py-3 px-4">Post-Assessment Score</th>
                  <th className="py-3 px-4">Certified</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-600" />
                      <span>Loading enrollments...</span>
                    </td>
                  </tr>
                ) : enrollments.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      No active training enrollments or completed sessions.
                    </td>
                  </tr>
                ) : (
                  enrollments.map((enr: any) => (
                    <tr key={enr.participantId} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {`TRP-${enr.participantId.slice(0, 6)}`}
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {formatStatusLabel(enr.status || 'CONFIRMED')}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-700 font-medium">
                        {enr.preScore ? `${enr.preScore}%` : '-'}
                      </td>
                      <td className="py-3 px-4 font-bold text-indigo-700">
                        {enr.postScore ? `${enr.postScore}%` : '-'}
                      </td>
                      <td className="py-3 px-4">
                        {enr.isCertified ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                            <Award className="w-3.5 h-3.5" />
                            <span>Certified</span>
                          </span>
                        ) : (
                          <span className="text-slate-400">In Progress</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: TRAINING REQUESTS */}
      {activeTab === 'requests' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-indigo-600" />
              <span>My Submitted Training Requests</span>
            </h3>
            <span className="text-xs text-slate-500">{requests.length} requests</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Request Code</th>
                  <th className="py-3 px-4">Training Type</th>
                  <th className="py-3 px-4">Justification & Target Skills</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Submission Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {requests.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-400">
                      No training requests submitted yet.
                    </td>
                  </tr>
                ) : (
                  requests.map((r: any) => {
                    const statusColors: Record<string, string> = {
                      SUBMITTED: 'bg-amber-50 text-amber-700 border-amber-200',
                      APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                      REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
                    };

                    return (
                      <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 font-bold text-slate-900">
                          {r.requestCode}
                        </td>
                        <td className="py-3 px-4 text-slate-700 font-medium">
                          {r.trainingType}
                        </td>
                        <td className="py-3 px-4 text-slate-600 max-w-sm truncate" title={r.justification}>
                          {r.justification}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                              statusColors[r.approvalStatus] || 'bg-slate-50 text-slate-700'
                            }`}
                          >
                            {r.approvalStatus}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-400">
                          {formatDate(r.createdAt)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL 1: INTERACTIVE QUIZ TAKER */}
      {isTakingQuiz && currentTakingQuiz && (
        <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white rounded-3xl max-w-4xl w-full h-[90vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95">
            {/* Top Bar with Live Timer & Progress */}
            <div className="p-4 sm:px-6 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-indigo-600/30 border border-indigo-500/40 flex items-center justify-center">
                  <HelpCircle className="w-5 h-5 text-indigo-400" />
                </div>
                <div>
                  <h3 className="text-sm font-bold line-clamp-1">{currentTakingQuiz.title}</h3>
                  <div className="flex items-center gap-2 text-[11px] text-slate-400">
                    <span>{currentTakingQuiz.quizCode}</span>
                    <span>•</span>
                    <span>
                      Question {currentQIndex + 1} of {quizQuestions.length}
                    </span>
                  </div>
                </div>
              </div>

              {/* Countdown Timer Display */}
              {secondsRemaining !== null && (
                <div
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-mono font-bold ${
                    secondsRemaining < 120
                      ? 'bg-rose-950/80 text-rose-300 border-rose-700 animate-pulse'
                      : 'bg-slate-800 text-slate-200 border-slate-700'
                  }`}
                >
                  <Timer className="w-4 h-4 text-amber-400" />
                  <span>{formatTime(secondsRemaining)}</span>
                </div>
              )}
            </div>

            {/* Stepper Navigation Palette */}
            <div className="px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center gap-1.5 overflow-x-auto shrink-0 custom-scrollbar">
              <span className="text-[11px] font-bold text-slate-400 shrink-0 mr-1">Questions:</span>
              {quizQuestions.map((q, idx) => {
                const answer = answersState[q.id];
                const isAnswered =
                  (answer?.selectedOptions && answer.selectedOptions.length > 0) ||
                  (answer?.answerText && answer.answerText.trim().length > 0) ||
                  answer?.ratingValue !== undefined;
                const isCurrent = idx === currentQIndex;

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentQIndex(idx)}
                    className={`w-7 h-7 rounded-lg text-xs font-bold shrink-0 flex items-center justify-center transition-all cursor-pointer ${
                      isCurrent
                        ? 'bg-indigo-600 text-white shadow-xs ring-2 ring-indigo-400/50'
                        : isAnswered
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        : 'bg-white text-slate-600 border border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            {/* Main Question Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {quizQuestions.length > 0 && quizQuestions[currentQIndex] && (
                <div className="space-y-6">
                  {/* Question Header */}
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-indigo-600 uppercase tracking-wider">
                          Question {currentQIndex + 1}
                        </span>
                        {quizQuestions[currentQIndex].topic && (
                          <span className="text-[11px] px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                            {quizQuestions[currentQIndex].topic}
                          </span>
                        )}
                      </div>
                      <h4 className="text-base font-semibold text-slate-900 leading-relaxed whitespace-pre-line">
                        {quizQuestions[currentQIndex].questionText}
                      </h4>
                    </div>

                    <span className="shrink-0 px-2.5 py-1 rounded-lg text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                      {quizQuestions[currentQIndex].marks} Marks
                    </span>
                  </div>

                  {/* Input Rendering Based on Question Type */}
                  <div className="mt-4">
                    {/* 1. SINGLE_CHOICE or 2. MULTIPLE_CHOICE */}
                    {(quizQuestions[currentQIndex].questionType === 'SINGLE_CHOICE' ||
                      quizQuestions[currentQIndex].questionType === 'MULTIPLE_CHOICE') && (
                      <div className="space-y-2.5">
                        {(() => {
                          let options: any[] = [];
                          try {
                            options = quizQuestions[currentQIndex].optionsJson
                              ? JSON.parse(quizQuestions[currentQIndex].optionsJson!)
                              : [];
                          } catch (e) {
                            options = [];
                          }

                          const currentSelected =
                            answersState[quizQuestions[currentQIndex].id]?.selectedOptions || [];
                          const isMulti = quizQuestions[currentQIndex].questionType === 'MULTIPLE_CHOICE';

                          return options.map((opt: any, optIdx: number) => {
                            const isSelected = currentSelected.includes(opt.id || opt.optionId || String(optIdx));
                            const optId = opt.id || opt.optionId || String(optIdx);

                            return (
                              <button
                                key={optId}
                                type="button"
                                onClick={() =>
                                  handleSelectOption(quizQuestions[currentQIndex].id, optId, isMulti)
                                }
                                className={`w-full text-left p-3.5 rounded-xl border text-xs font-medium transition-all flex items-center justify-between cursor-pointer ${
                                  isSelected
                                    ? 'bg-indigo-50/70 border-indigo-500 text-indigo-900 ring-1 ring-indigo-500 shadow-2xs'
                                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                <div className="flex items-center gap-3">
                                  <div
                                    className={`w-6 h-6 rounded-md flex items-center justify-center font-bold text-xs ${
                                      isSelected
                                        ? 'bg-indigo-600 text-white'
                                        : 'bg-slate-100 text-slate-500 border border-slate-200'
                                    }`}
                                  >
                                    {String.fromCharCode(65 + optIdx)}
                                  </div>
                                  <span className="text-xs">{opt.text || opt.optionText}</span>
                                </div>

                                {isSelected ? (
                                  <CheckSquare className="w-4 h-4 text-indigo-600" />
                                ) : (
                                  <Square className="w-4 h-4 text-slate-300" />
                                )}
                              </button>
                            );
                          });
                        })()}
                      </div>
                    )}

                    {/* 3. TRUE_FALSE or 4. YES_NO */}
                    {(quizQuestions[currentQIndex].questionType === 'TRUE_FALSE' ||
                      quizQuestions[currentQIndex].questionType === 'YES_NO') && (
                      <div className="grid grid-cols-2 gap-4">
                        {[
                          quizQuestions[currentQIndex].questionType === 'TRUE_FALSE' ? 'True' : 'Yes',
                          quizQuestions[currentQIndex].questionType === 'TRUE_FALSE' ? 'False' : 'No',
                        ].map((optVal) => {
                          const currentSelected =
                            answersState[quizQuestions[currentQIndex].id]?.selectedOptions || [];
                          const isSelected = currentSelected.includes(optVal);

                          return (
                            <button
                              key={optVal}
                              type="button"
                              onClick={() =>
                                handleSelectOption(quizQuestions[currentQIndex].id, optVal, false)
                              }
                              className={`p-4 rounded-xl border text-center font-bold text-sm transition-all cursor-pointer ${
                                isSelected
                                  ? 'bg-indigo-50/80 border-indigo-500 text-indigo-900 ring-2 ring-indigo-500 shadow-xs'
                                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              {optVal}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* 5. SHORT_ANSWER */}
                    {quizQuestions[currentQIndex].questionType === 'SHORT_ANSWER' && (
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-slate-600">Your Answer:</label>
                        <input
                          type="text"
                          value={answersState[quizQuestions[currentQIndex].id]?.answerText || ''}
                          onChange={(e) =>
                            handleTextAnswerChange(quizQuestions[currentQIndex].id, e.target.value)
                          }
                          placeholder="Type your concise answer here..."
                          className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                    )}

                    {/* 6. DESCRIPTIVE */}
                    {quizQuestions[currentQIndex].questionType === 'DESCRIPTIVE' && (
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-slate-600">
                          Detailed Subjective Explanation (Will be evaluated by trainer):
                        </label>
                        <textarea
                          rows={6}
                          value={answersState[quizQuestions[currentQIndex].id]?.answerText || ''}
                          onChange={(e) =>
                            handleTextAnswerChange(quizQuestions[currentQIndex].id, e.target.value)
                          }
                          placeholder="Write comprehensive response explaining the concept, procedure or solution..."
                          className="w-full text-xs p-3.5 rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 leading-relaxed"
                        />
                      </div>
                    )}

                    {/* 7. RATING_SCALE */}
                    {quizQuestions[currentQIndex].questionType === 'RATING_SCALE' && (
                      <div className="space-y-3">
                        <label className="text-xs font-semibold text-slate-600">Select Rating / Scale:</label>
                        <div className="flex items-center gap-2">
                          {[1, 2, 3, 4, 5].map((num) => {
                            const currentRating = answersState[quizQuestions[currentQIndex].id]?.ratingValue;
                            const isSelected = currentRating === num;

                            return (
                              <button
                                key={num}
                                type="button"
                                onClick={() => handleRatingChange(quizQuestions[currentQIndex].id, num)}
                                className={`w-12 h-12 rounded-xl border font-bold text-sm flex items-center justify-center transition-all cursor-pointer ${
                                  isSelected
                                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                <Star className={`w-4 h-4 mr-1 ${isSelected ? 'fill-current' : 'text-slate-400'}`} />
                                {num}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Actions Bar */}
            <div className="p-4 sm:px-6 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
              <button
                type="button"
                disabled={currentQIndex === 0}
                onClick={() => setCurrentQIndex((prev) => Math.max(0, prev - 1))}
                className="px-4 py-2 rounded-xl border border-slate-300 hover:bg-slate-100 disabled:opacity-30 text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Previous</span>
              </button>

              <div className="flex items-center gap-3">
                {currentQIndex < quizQuestions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setCurrentQIndex((prev) => Math.min(quizQuestions.length - 1, prev + 1))}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowConfirmSubmit(true)}
                    className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>Finish & Submit</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRM SUBMISSION MODAL */}
      {showConfirmSubmit && (
        <div className="fixed inset-0 z-60 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="w-12 h-12 rounded-full bg-amber-100 flex items-center justify-center mx-auto mb-3 text-amber-600">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900 text-center">Submit Assessment?</h3>
            <p className="text-xs text-slate-500 text-center mt-2 leading-relaxed">
              You have answered{' '}
              <strong className="text-slate-800">
                {
                  Object.keys(answersState).filter((qid) => {
                    const ans = answersState[qid];
                    return (
                      (ans.selectedOptions && ans.selectedOptions.length > 0) ||
                      (ans.answerText && ans.answerText.trim().length > 0) ||
                      ans.ratingValue !== undefined
                    );
                  }).length
                }
              </strong>{' '}
              out of <strong className="text-slate-800">{quizQuestions.length}</strong> questions.
              Once submitted, your answers will be locked and evaluated.
            </p>

            <div className="mt-5 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setShowConfirmSubmit(false)}
                className="px-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Review Answers
              </button>
              <button
                type="button"
                disabled={isSubmittingQuiz}
                onClick={() => handleFinalSubmit(false)}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                {isSubmittingQuiz ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Submitting...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Confirm & Submit</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: QUIZ RESULT & REVIEW */}
      {viewingResultAttemptId && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 max-h-[85vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Award className="w-5 h-5 text-indigo-600" />
                <span>Assessment Result & Performance</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setViewingResultAttemptId(null);
                  setResultDetail(null);
                }}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-4 space-y-4">
              {loadingResult || !resultDetail ? (
                <div className="py-12 text-center text-slate-500">
                  <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-600" />
                  <p className="text-xs">Fetching assessment details...</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Score Hero Card */}
                  <div
                    className={`p-5 rounded-2xl border text-center ${
                      resultDetail.attempt.evaluationStatus === 'EVALUATION_PENDING'
                        ? 'bg-purple-50/70 border-purple-200'
                        : resultDetail.attempt.isPassed
                        ? 'bg-emerald-50/70 border-emerald-200'
                        : 'bg-rose-50/70 border-rose-200'
                    }`}
                  >
                    {resultDetail.attempt.evaluationStatus === 'EVALUATION_PENDING' ? (
                      <div>
                        <div className="w-12 h-12 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center mx-auto mb-2">
                          <Clock className="w-6 h-6" />
                        </div>
                        <h4 className="text-base font-bold text-purple-900">Subjective Evaluation Pending</h4>
                        <p className="text-xs text-purple-700 mt-1 max-w-md mx-auto">
                          Your objective answers have been recorded. Descriptive questions are currently queued for trainer review. Final score will be updated once reviewed.
                        </p>
                      </div>
                    ) : resultDetail.attempt.isPassed ? (
                      <div>
                        <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto mb-2">
                          <CheckCircle2 className="w-6 h-6" />
                        </div>
                        <h4 className="text-xl font-extrabold text-emerald-900">Passed Assessment!</h4>
                        <div className="text-3xl font-black text-emerald-700 mt-2">
                          {resultDetail.attempt.percentageObtained}%
                        </div>
                        <p className="text-xs text-emerald-700 mt-1">
                          Marks: {resultDetail.attempt.totalMarksObtained} / {resultDetail.quiz.totalMarks}
                        </p>
                      </div>
                    ) : (
                      <div>
                        <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center mx-auto mb-2">
                          <AlertCircle className="w-6 h-6" />
                        </div>
                        <h4 className="text-xl font-extrabold text-rose-900">Needs Improvement</h4>
                        <div className="text-3xl font-black text-rose-700 mt-2">
                          {resultDetail.attempt.percentageObtained}%
                        </div>
                        <p className="text-xs text-rose-700 mt-1">
                          Passing requirement was {resultDetail.quiz.passingPercentage}%. Check with your trainer for retake opportunities.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Summary Details */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs bg-slate-50 p-3.5 rounded-xl border border-slate-100">
                    <div>
                      <span className="text-slate-400 block text-[11px]">Quiz Code:</span>
                      <span className="font-bold text-slate-800">{resultDetail.quiz.quizCode}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Attempt Number:</span>
                      <span className="font-bold text-slate-800">#{resultDetail.attempt.attemptNumber}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Duration Taken:</span>
                      <span className="font-bold text-slate-800">
                        {resultDetail.attempt.durationSeconds
                          ? `${Math.floor(resultDetail.attempt.durationSeconds / 60)}m ${
                              resultDetail.attempt.durationSeconds % 60
                            }s`
                          : 'N/A'}
                      </span>
                    </div>
                  </div>

                  {/* Evaluator Remarks if any */}
                  {resultDetail.attempt.evaluatorRemarks && (
                    <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs">
                      <span className="font-bold text-amber-900 block mb-1">Trainer Feedback:</span>
                      <p className="text-amber-800 leading-relaxed">{resultDetail.attempt.evaluatorRemarks}</p>
                    </div>
                  )}

                  {/* Answers Review */}
                  <div className="space-y-3 pt-2">
                    <h5 className="text-xs font-bold text-slate-700 uppercase tracking-wider">Submitted Answers Review</h5>
                    {resultDetail.answers.map((ans, idx) => (
                      <div key={ans.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-700">Question {idx + 1}</span>
                          <span
                            className={`font-bold px-2 py-0.5 rounded text-[10px] ${
                              ans.isCorrect
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            Score: {ans.marksAwarded} Marks
                          </span>
                        </div>
                        {ans.selectedOptions && ans.selectedOptions.length > 0 && (
                          <div className="text-slate-600">
                            <span className="text-slate-400">Selected:</span> {ans.selectedOptions.join(', ')}
                          </div>
                        )}
                        {ans.answerText && (
                          <div className="text-slate-600">
                            <span className="text-slate-400">Response:</span> {ans.answerText}
                          </div>
                        )}
                        {ans.feedback && (
                          <div className="text-indigo-700 bg-indigo-50 p-2 rounded-lg text-[11px]">
                            <span className="font-semibold">Trainer Comment:</span> {ans.feedback}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-end">
              <button
                type="button"
                onClick={() => {
                  setViewingResultAttemptId(null);
                  setResultDetail(null);
                }}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Close Summary
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: REQUEST TRAINING (Existing nomination form) */}
      {isApplyModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-indigo-600" />
                <span>Submit Training Request</span>
              </h3>
              <button
                onClick={() => setIsApplyModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 mt-4">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Requested Program Title *
                </label>
                <input
                  type="text"
                  required
                  value={programTitle}
                  onChange={(e) => setProgramTitle(e.target.value)}
                  placeholder="e.g. Advanced Industrial PLC Automation or ISO 9001 Compliance"
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Training Category *</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 bg-white"
                >
                  <option value="TECHNICAL_SKILLS">Technical / Machine Operation Skills</option>
                  <option value="SAFETY_COMPLIANCE">Health, Safety & Environment (HSE)</option>
                  <option value="LEADERSHIP_MANAGEMENT">Supervisory & Management Development</option>
                  <option value="QUALITY_ASSURANCE">Quality Control & Standards</option>
                  <option value="IT_SYSTEMS">Software / ERP Systems</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Business Justification *
                </label>
                <textarea
                  required
                  rows={3}
                  value={businessJustification}
                  onChange={(e) => setBusinessJustification(e.target.value)}
                  placeholder="Explain how this training supports your daily job duties and plant productivity..."
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Expected Outcome & Deliverables
                </label>
                <textarea
                  rows={2}
                  value={expectedOutcome}
                  onChange={(e) => setExpectedOutcome(e.target.value)}
                  placeholder="e.g. Ability to troubleshoot sensor line without vendor support..."
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {feedback && (
                <div
                  className={`p-3 rounded-lg text-xs font-medium flex items-center gap-2 ${
                    feedback.type === 'success'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-rose-50 text-rose-800 border border-rose-200'
                  }`}
                >
                  {feedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{feedback.message}</span>
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsApplyModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Submitting...' : 'Submit Request'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
