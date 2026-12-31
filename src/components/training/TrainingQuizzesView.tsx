import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  HelpCircle,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  Calendar,
  Users,
  Award,
  Download,
  Printer,
  Copy,
  Edit,
  Trash2,
  Eye,
  Check,
  X,
  Send,
  Layers,
  ArrowUp,
  ArrowDown,
  FileText,
  BookOpen,
  ChevronRight,
  RefreshCw,
  Sliders,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import {
  QuizItem,
  QuizQuestionItem,
  QuestionBankItem,
  QuizAttemptItem,
  QuizQuestionType,
  QuizDifficulty,
  QuizTargetType,
  QuestionOption,
  QuizDashboardStats,
} from '../../types/quiz.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

type ActiveTab = 'quizzes' | 'question-bank' | 'grading' | 'results';

export const TrainingQuizzesView: React.FC = () => {
  const { authFetch, user } = useAuth();
  const { currentCompany } = useCompany();

  const [activeTab, setActiveTab] = useState<ActiveTab>('quizzes');
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState<QuizDashboardStats | null>(null);

  // Quizzes list state
  const [quizzes, setQuizzes] = useState<QuizItem[]>([]);
  const [quizSearch, setQuizSearch] = useState('');
  const [quizStatusFilter, setQuizStatusFilter] = useState('ALL');
  const [trainingProgramsList, setTrainingProgramsList] = useState<Array<{ id: string; programName: string; programCode: string }>>([]);
  const [departmentsList, setDepartmentsList] = useState<Array<{ id: string; departmentName: string }>>([]);

  // Question bank state
  const [questionBank, setQuestionBank] = useState<QuestionBankItem[]>([]);
  const [bankSearch, setBankSearch] = useState('');
  const [bankCategoryFilter, setBankCategoryFilter] = useState('ALL');
  const [bankDifficultyFilter, setBankDifficultyFilter] = useState('ALL');
  const [bankTypeFilter, setBankTypeFilter] = useState('ALL');

  // Grading queue state
  const [pendingEvaluations, setPendingEvaluations] = useState<QuizAttemptItem[]>([]);
  const [gradingAttemptDetail, setGradingAttemptDetail] = useState<QuizAttemptItem | null>(null);
  const [gradingGrades, setGradingGrades] = useState<Record<string, { marks: number; feedback: string }>>({});
  const [generalGradingRemarks, setGeneralGradingRemarks] = useState('');
  const [submittingEvaluation, setSubmittingEvaluation] = useState(false);

  // Results state
  const [selectedResultQuizId, setSelectedResultQuizId] = useState<string>('');
  const [resultAttempts, setResultAttempts] = useState<QuizAttemptItem[]>([]);

  // Modals
  const [isQuizModalOpen, setIsQuizModalOpen] = useState(false);
  const [editingQuizId, setEditingQuizId] = useState<string | null>(null);
  const [isBankModalOpen, setIsBankModalOpen] = useState(false);
  const [editingBankItem, setEditingBankItem] = useState<QuestionBankItem | null>(null);
  const [previewQuiz, setPreviewQuiz] = useState<{ quiz: QuizItem; questions: QuizQuestionItem[] } | null>(null);
  const [isImportFromBankOpen, setIsImportFromBankOpen] = useState(false);

  // Form State: Quiz Creator
  const [quizForm, setQuizForm] = useState<{
    title: string;
    description: string;
    topic: string;
    instructions: string;
    programId: string;
    totalMarks: number;
    passingPercentage: number;
    timeLimitMinutes: number;
    maxAttempts: number;
    startDate: string;
    closingDate: string;
    targetType: QuizTargetType;
    targetDepartments: string[];
    isMandatory: boolean;
    randomizeQuestions: boolean;
    allowReviewAnswers: boolean;
    showResultsMode: string;
    scoringMethod: string;
    retakeWaitingHours: number;
    questions: QuizQuestionItem[];
  }>({
    title: '',
    description: '',
    topic: '',
    instructions: '',
    programId: '',
    totalMarks: 100,
    passingPercentage: 60,
    timeLimitMinutes: 30,
    maxAttempts: 1,
    startDate: new Date().toISOString().slice(0, 16),
    closingDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 16),
    targetType: 'ALL',
    targetDepartments: [],
    isMandatory: false,
    randomizeQuestions: false,
    allowReviewAnswers: true,
    showResultsMode: 'IMMEDIATELY',
    scoringMethod: 'HIGHEST_SCORE',
    retakeWaitingHours: 0,
    questions: [],
  });

  // Form State: Question Bank Item
  const [bankForm, setBankForm] = useState<{
    category: string;
    topic: string;
    difficultyLevel: QuizDifficulty;
    questionType: QuizQuestionType;
    questionText: string;
    instructions: string;
    defaultMarks: number;
    allowPartialMarks: boolean;
    options: QuestionOption[];
    correctAnswers: string[];
  }>({
    category: 'TECHNICAL',
    topic: '',
    difficultyLevel: 'MEDIUM',
    questionType: 'MULTIPLE_CHOICE_SINGLE',
    questionText: '',
    instructions: '',
    defaultMarks: 1,
    allowPartialMarks: false,
    options: [
      { id: '1', optionText: '' },
      { id: '2', optionText: '' },
    ],
    correctAnswers: [],
  });

  const companyId = currentCompany?.id || user?.companyId || '';

  // 1. Fetch KPI Dashboard Stats
  const fetchStats = useCallback(async () => {
    if (!companyId) return;
    try {
      const res = await authFetch(`/api/training/quizzes/stats?companyId=${companyId}`);
      if (res.ok) {
        setStats(await res.json());
      }
    } catch (err) {
      console.error('Error fetching quiz stats:', err);
    }
  }, [authFetch, companyId]);

  // 2. Fetch Quizzes List
  const fetchQuizzes = useCallback(async () => {
    if (!companyId) return;
    try {
      setLoading(true);
      const params = new URLSearchParams({ companyId });
      if (quizStatusFilter !== 'ALL') params.append('status', quizStatusFilter);
      if (quizSearch.trim()) params.append('search', quizSearch.trim());

      const res = await authFetch(`/api/training/quizzes?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setQuizzes(data);
        if (data.length > 0 && !selectedResultQuizId) {
          setSelectedResultQuizId(data[0].id);
        }
      }
    } catch (err) {
      console.error('Error loading quizzes:', err);
    } finally {
      setLoading(false);
    }
  }, [authFetch, companyId, quizStatusFilter, quizSearch, selectedResultQuizId]);

  // 3. Fetch Question Bank
  const fetchQuestionBank = useCallback(async () => {
    if (!companyId) return;
    try {
      const params = new URLSearchParams({ companyId });
      if (bankCategoryFilter !== 'ALL') params.append('category', bankCategoryFilter);
      if (bankDifficultyFilter !== 'ALL') params.append('difficulty', bankDifficultyFilter);
      if (bankTypeFilter !== 'ALL') params.append('questionType', bankTypeFilter);
      if (bankSearch.trim()) params.append('search', bankSearch.trim());

      const res = await authFetch(`/api/training/question-bank?${params.toString()}`);
      if (res.ok) {
        setQuestionBank(await res.json());
      }
    } catch (err) {
      console.error('Error loading question bank:', err);
    }
  }, [authFetch, companyId, bankCategoryFilter, bankDifficultyFilter, bankTypeFilter, bankSearch]);

  // 4. Fetch Pending Evaluations
  const fetchPendingEvaluations = useCallback(async () => {
    if (!companyId) return;
    try {
      const res = await authFetch(`/api/training/quizzes/evaluations/pending?companyId=${companyId}`);
      if (res.ok) {
        setPendingEvaluations(await res.json());
      }
    } catch (err) {
      console.error('Error loading pending evaluations:', err);
    }
  }, [authFetch, companyId]);

  // 5. Fetch Reference Data (Programs, Departments)
  const fetchReferences = useCallback(async () => {
    if (!companyId) return;
    try {
      const pRes = await authFetch(`/api/training/programs?companyId=${companyId}`);
      if (pRes.ok) setTrainingProgramsList(await pRes.json());

      const dRes = await authFetch(`/api/org/departments?companyId=${companyId}`);
      if (dRes.ok) setDepartmentsList(await dRes.json());
    } catch (err) {
      console.error('Error fetching reference data:', err);
    }
  }, [authFetch, companyId]);

  useEffect(() => {
    fetchStats();
    fetchQuizzes();
    fetchQuestionBank();
    fetchPendingEvaluations();
    fetchReferences();
  }, [fetchStats, fetchQuizzes, fetchQuestionBank, fetchPendingEvaluations, fetchReferences]);

  // 6. Fetch Results for Selected Quiz
  useEffect(() => {
    if (activeTab === 'results' && selectedResultQuizId) {
      // Load attempts for selectedResultQuizId
      const loadResults = async () => {
        try {
          const res = await authFetch(`/api/training/quizzes/${selectedResultQuizId}`);
          if (res.ok) {
            const data = await res.json();
            // Load attempts
            const attRes = await authFetch(`/api/training/quizzes/evaluations/pending?companyId=${companyId}&quizId=${selectedResultQuizId}`);
            // Let's use the export endpoint or list for attempts
          }
        } catch (err) {
          console.error('Error fetching quiz results:', err);
        }
      };
      loadResults();
    }
  }, [activeTab, selectedResultQuizId, authFetch, companyId]);

  // Open Quiz Creator Modal
  const handleOpenCreateQuiz = () => {
    setEditingQuizId(null);
    setQuizForm({
      title: '',
      description: '',
      topic: '',
      instructions: 'Please read each question carefully. Ensure you submit your quiz before the timer expires.',
      programId: '',
      totalMarks: 100,
      passingPercentage: 60,
      timeLimitMinutes: 30,
      maxAttempts: 1,
      startDate: new Date().toISOString().slice(0, 16),
      closingDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 16),
      targetType: 'ALL',
      targetDepartments: [],
      isMandatory: false,
      randomizeQuestions: false,
      allowReviewAnswers: true,
      showResultsMode: 'IMMEDIATELY',
      scoringMethod: 'HIGHEST_SCORE',
      retakeWaitingHours: 0,
      questions: [],
    });
    setIsQuizModalOpen(true);
  };

  // Open Quiz Edit Modal
  const handleOpenEditQuiz = async (quizId: string) => {
    try {
      const res = await authFetch(`/api/training/quizzes/${quizId}`);
      if (res.ok) {
        const { quiz, questions } = await res.json();
        setEditingQuizId(quizId);
        setQuizForm({
          title: quiz.title,
          description: quiz.description || '',
          topic: quiz.topic || '',
          instructions: quiz.instructions || '',
          programId: quiz.programId || '',
          totalMarks: quiz.totalMarks,
          passingPercentage: quiz.passingPercentage,
          timeLimitMinutes: quiz.timeLimitMinutes,
          maxAttempts: quiz.maxAttempts,
          startDate: quiz.startDate.slice(0, 16),
          closingDate: quiz.closingDate.slice(0, 16),
          targetType: quiz.targetType,
          targetDepartments: quiz.targetDepartments || [],
          isMandatory: quiz.isMandatory,
          randomizeQuestions: quiz.randomizeQuestions,
          allowReviewAnswers: quiz.allowReviewAnswers,
          showResultsMode: quiz.showResultsMode,
          scoringMethod: quiz.scoringMethod,
          retakeWaitingHours: quiz.retakeWaitingHours,
          questions: questions || [],
        });
        setIsQuizModalOpen(true);
      }
    } catch (err) {
      console.error('Failed to load quiz for edit:', err);
    }
  };

  // Save Quiz (Create or Update)
  const handleSaveQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quizForm.title.trim()) {
      alert('Quiz title is required.');
      return;
    }

    const totalQMarks = quizForm.questions.reduce((sum, q) => sum + (q.marks || 1), 0);
    if (quizForm.questions.length > 0 && Math.abs(totalQMarks - quizForm.totalMarks) > 0.01) {
      alert(
        `Total question marks (${totalQMarks.toFixed(2)}) must equal quiz configured total marks (${quizForm.totalMarks.toFixed(
          2,
        )}).`,
      );
      return;
    }

    try {
      const url = editingQuizId ? `/api/training/quizzes/${editingQuizId}` : '/api/training/quizzes';
      const method = editingQuizId ? 'PUT' : 'POST';

      const payload = {
        companyId,
        ...quizForm,
      };

      const res = await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setIsQuizModalOpen(false);
        await fetchQuizzes();
        await fetchStats();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to save quiz.');
      }
    } catch (err: any) {
      console.error('Error saving quiz:', err);
      alert(err.message || 'Network error.');
    }
  };

  // Publish Quiz
  const handlePublishQuiz = async (quizId: string) => {
    if (!confirm('Are you sure you want to publish this quiz? It will be assigned to all target employees.')) {
      return;
    }
    try {
      const res = await authFetch(`/api/training/quizzes/${quizId}/publish`, { method: 'POST' });
      if (res.ok) {
        await fetchQuizzes();
        await fetchStats();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to publish quiz.');
      }
    } catch (err: any) {
      console.error('Error publishing quiz:', err);
    }
  };

  // Close Quiz
  const handleCloseQuiz = async (quizId: string) => {
    if (!confirm('Close this quiz? Participants will no longer be able to submit attempts.')) return;
    try {
      const res = await authFetch(`/api/training/quizzes/${quizId}/close`, { method: 'POST' });
      if (res.ok) {
        await fetchQuizzes();
        await fetchStats();
      }
    } catch (err: any) {
      console.error('Error closing quiz:', err);
    }
  };

  // Duplicate Quiz
  const handleDuplicateQuiz = async (quizId: string) => {
    try {
      const res = await authFetch(`/api/training/quizzes/${quizId}/duplicate`, { method: 'POST' });
      if (res.ok) {
        await fetchQuizzes();
        await fetchStats();
      }
    } catch (err: any) {
      console.error('Error duplicating quiz:', err);
    }
  };

  // Delete Quiz
  const handleDeleteQuiz = async (quizId: string) => {
    if (!confirm('Are you sure you want to delete this draft quiz? This action cannot be undone.')) return;
    try {
      const res = await authFetch(`/api/training/quizzes/${quizId}`, { method: 'DELETE' });
      if (res.ok) {
        await fetchQuizzes();
        await fetchStats();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to delete quiz.');
      }
    } catch (err: any) {
      console.error('Error deleting quiz:', err);
    }
  };

  // Export Quiz to Excel
  const handleExportExcel = async (quizId: string) => {
    try {
      const res = await authFetch(`/api/training/quizzes/${quizId}/export`);
      if (!res.ok) throw new Error('Failed to export report');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Quiz_Results_${quizId}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      console.error('Export error:', err);
      alert('Failed to export quiz results to Excel.');
    }
  };

  // Preview Quiz
  const handlePreviewQuiz = async (quizId: string) => {
    try {
      const res = await authFetch(`/api/training/quizzes/${quizId}`);
      if (res.ok) {
        setPreviewQuiz(await res.json());
      }
    } catch (err) {
      console.error('Failed to preview quiz:', err);
    }
  };

  // Question Management inside Quiz Form
  const handleAddQuestionToQuiz = () => {
    const newQ: QuizQuestionItem = {
      id: `temp-${Date.now()}`,
      quizId: editingQuizId || '',
      questionType: 'MULTIPLE_CHOICE_SINGLE',
      questionText: '',
      marks: 5,
      allowPartialMarks: false,
      displayOrder: quizForm.questions.length + 1,
      isMandatory: true,
      answerOptionsJson: [
        { id: '1', optionText: '' },
        { id: '2', optionText: '' },
      ],
      correctAnswersJson: [],
    };
    setQuizForm((prev) => ({ ...prev, questions: [...prev.questions, newQ] }));
  };

  const handleRemoveQuestionFromQuiz = (index: number) => {
    setQuizForm((prev) => {
      const updated = prev.questions.filter((_, i) => i !== index);
      return {
        ...prev,
        questions: updated.map((q, idx) => ({ ...q, displayOrder: idx + 1 })),
      };
    });
  };

  const handleMoveQuestion = (index: number, direction: 'UP' | 'DOWN') => {
    setQuizForm((prev) => {
      const qs = [...prev.questions];
      const targetIdx = direction === 'UP' ? index - 1 : index + 1;
      if (targetIdx < 0 || targetIdx >= qs.length) return prev;
      const temp = qs[index];
      qs[index] = qs[targetIdx];
      qs[targetIdx] = temp;
      return {
        ...prev,
        questions: qs.map((q, idx) => ({ ...q, displayOrder: idx + 1 })),
      };
    });
  };

  // Open Grading Drawer
  const handleOpenGrading = async (attemptId: string) => {
    try {
      const res = await authFetch(`/api/training/quizzes/attempts/${attemptId}`);
      if (res.ok) {
        const detail: QuizAttemptItem = await res.json();
        setGradingAttemptDetail(detail);

        // Pre-fill grades
        const initialGrades: Record<string, { marks: number; feedback: string }> = {};
        detail.answers?.forEach((a) => {
          initialGrades[a.questionId] = {
            marks: a.marksAwarded,
            feedback: a.evaluatorFeedback || '',
          };
        });
        setGradingGrades(initialGrades);
        setGeneralGradingRemarks(detail.evaluatorRemarks || '');
      }
    } catch (err) {
      console.error('Failed to load attempt for grading:', err);
    }
  };

  // Submit Manual Evaluation
  const handleSubmitGrading = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gradingAttemptDetail) return;

    try {
      setSubmittingEvaluation(true);
      const gradesArray = Object.entries(gradingGrades).map(([qId, val]) => ({
        questionId: qId,
        marksAwarded: val.marks,
        feedback: val.feedback,
      }));

      const res = await authFetch(`/api/training/quizzes/attempts/${gradingAttemptDetail.id}/evaluate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          grades: gradesArray,
          remarks: generalGradingRemarks,
        }),
      });

      if (res.ok) {
        setGradingAttemptDetail(null);
        await fetchPendingEvaluations();
        await fetchStats();
        await fetchQuizzes();
        alert('Evaluation submitted successfully! Score calculated and candidate notified.');
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to submit evaluation.');
      }
    } catch (err: any) {
      console.error('Evaluation submit error:', err);
      alert(err.message || 'Network error.');
    } finally {
      setSubmittingEvaluation(false);
    }
  };

  // Question Bank Item Save
  const handleSaveBankItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankForm.questionText.trim()) {
      alert('Question text is required.');
      return;
    }

    try {
      const url = editingBankItem ? `/api/training/question-bank/${editingBankItem.id}` : '/api/training/question-bank';
      const method = editingBankItem ? 'PUT' : 'POST';

      const res = await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId,
          category: bankForm.category,
          topic: bankForm.topic,
          difficultyLevel: bankForm.difficultyLevel,
          questionType: bankForm.questionType,
          questionText: bankForm.questionText,
          instructions: bankForm.instructions,
          defaultMarks: bankForm.defaultMarks,
          allowPartialMarks: bankForm.allowPartialMarks,
          answerOptionsJson: bankForm.options,
          correctAnswersJson: bankForm.correctAnswers,
        }),
      });

      if (res.ok) {
        setIsBankModalOpen(false);
        await fetchQuestionBank();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to save question bank item.');
      }
    } catch (err: any) {
      console.error('Error saving bank item:', err);
    }
  };

  const currentQuestionsMarksSum = useMemo(() => {
    return quizForm.questions.reduce((sum, q) => sum + (q.marks || 0), 0);
  }, [quizForm.questions]);

  return (
    <div className="space-y-6">
      {/* 1. Header KPI Summary Cards (8 metrics) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        <div className="bg-white rounded-xl border border-slate-200/80 p-3.5 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[11px] font-medium uppercase tracking-wider">Total</span>
            <HelpCircle className="w-4 h-4 text-slate-600" />
          </div>
          <div className="text-xl font-bold text-slate-800">{stats?.totalQuizzes || 0}</div>
          <div className="text-[10px] text-slate-400">Total Quizzes</div>
        </div>

        <div className="bg-white rounded-xl border border-emerald-200 p-3.5 shadow-2xs bg-emerald-50/30">
          <div className="flex items-center justify-between text-emerald-700 mb-1">
            <span className="text-[11px] font-medium uppercase tracking-wider">Active</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-bold text-emerald-700">{stats?.activeQuizzes || 0}</div>
          <div className="text-[10px] text-emerald-600/70">Open for attempts</div>
        </div>

        <div className="bg-white rounded-xl border border-sky-200 p-3.5 shadow-2xs bg-sky-50/30">
          <div className="flex items-center justify-between text-sky-700 mb-1">
            <span className="text-[11px] font-medium uppercase tracking-wider">Scheduled</span>
            <Clock className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-xl font-bold text-sky-700">{stats?.scheduledQuizzes || 0}</div>
          <div className="text-[10px] text-sky-600/70">Upcoming opening</div>
        </div>

        <div className="bg-white rounded-xl border border-purple-200 p-3.5 shadow-2xs bg-purple-50/30">
          <div className="flex items-center justify-between text-purple-700 mb-1">
            <span className="text-[11px] font-medium uppercase tracking-wider">Assigned</span>
            <Users className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-xl font-bold text-purple-700">{stats?.totalAssignedEmployees || 0}</div>
          <div className="text-[10px] text-purple-600/70">Enrolled candidates</div>
        </div>

        <div className="bg-white rounded-xl border border-indigo-200 p-3.5 shadow-2xs bg-indigo-50/30">
          <div className="flex items-center justify-between text-indigo-700 mb-1">
            <span className="text-[11px] font-medium uppercase tracking-wider">Attempts</span>
            <Award className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-xl font-bold text-indigo-700">{stats?.completedAttempts || 0}</div>
          <div className="text-[10px] text-indigo-600/70">Submitted total</div>
        </div>

        <div className="bg-white rounded-xl border border-emerald-200 p-3.5 shadow-2xs bg-emerald-50/30">
          <div className="flex items-center justify-between text-emerald-700 mb-1">
            <span className="text-[11px] font-medium uppercase tracking-wider">Passed</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-bold text-emerald-700">{stats?.passedEmployees || 0}</div>
          <div className="text-[10px] text-emerald-600/70">Threshold met</div>
        </div>

        <div className="bg-white rounded-xl border border-rose-200 p-3.5 shadow-2xs bg-rose-50/30">
          <div className="flex items-center justify-between text-rose-700 mb-1">
            <span className="text-[11px] font-medium uppercase tracking-wider">Failed</span>
            <XCircle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-xl font-bold text-rose-700">{stats?.failedEmployees || 0}</div>
          <div className="text-[10px] text-rose-600/70">Below passing %</div>
        </div>

        <div className="bg-white rounded-xl border border-amber-200 p-3.5 shadow-2xs bg-amber-50/40">
          <div className="flex items-center justify-between text-amber-800 mb-1">
            <span className="text-[11px] font-medium uppercase tracking-wider">Pending Eval</span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-xl font-bold text-amber-800">{stats?.evaluationPending || 0}</div>
          <div className="text-[10px] text-amber-700/70">Descriptive review</div>
        </div>
      </div>

      {/* 2. Sub-Navigation Tabs */}
      <div className="flex items-center justify-between border-b border-slate-200 pb-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('quizzes')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'quizzes'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <HelpCircle className="w-4 h-4" />
            <span>Quizzes Catalog</span>
            <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded-full bg-white/20">
              {quizzes.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('question-bank')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'question-bank'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Question Bank</span>
            <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded-full bg-white/20">
              {questionBank.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('grading')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'grading'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Edit className="w-4 h-4" />
            <span>Grading Queue</span>
            {pendingEvaluations.length > 0 && (
              <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500 text-white font-bold animate-pulse">
                {pendingEvaluations.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('results')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'results'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Award className="w-4 h-4" />
            <span>Results & Ledger</span>
          </button>
        </div>

        {/* Action Button */}
        {activeTab === 'quizzes' && (
          <button
            type="button"
            onClick={handleOpenCreateQuiz}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition-colors shadow-2xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create New Quiz</span>
          </button>
        )}

        {activeTab === 'question-bank' && (
          <button
            type="button"
            onClick={() => {
              setEditingBankItem(null);
              setBankForm({
                category: 'TECHNICAL',
                topic: '',
                difficultyLevel: 'MEDIUM',
                questionType: 'MULTIPLE_CHOICE_SINGLE',
                questionText: '',
                instructions: '',
                defaultMarks: 1,
                allowPartialMarks: false,
                options: [
                  { id: '1', optionText: '' },
                  { id: '2', optionText: '' },
                ],
                correctAnswers: [],
              });
              setIsBankModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition-colors shadow-2xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Bank Question</span>
          </button>
        )}
      </div>

      {/* 3. TAB CONTENT */}

      {/* TAB 1: QUIZZES CATALOG */}
      {activeTab === 'quizzes' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-3 shadow-2xs flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[200px] max-w-md">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search quiz title, code or topic..."
                value={quizSearch}
                onChange={(e) => setQuizSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 bg-slate-50/50"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={quizStatusFilter}
                onChange={(e) => setQuizStatusFilter(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-200 rounded-xl bg-white focus:ring-2 focus:ring-indigo-500"
              >
                <option value="ALL">All Statuses</option>
                <option value="DRAFT">Draft</option>
                <option value="SCHEDULED">Scheduled</option>
                <option value="PUBLISHED">Published</option>
                <option value="CLOSED">Closed</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </div>
          </div>

          {/* Quizzes Table */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="py-3 px-4">Quiz Code & Title</th>
                    <th className="py-3 px-4">Training Program</th>
                    <th className="py-3 px-4">Questions</th>
                    <th className="py-3 px-4">Total Marks</th>
                    <th className="py-3 px-4">Time Limit</th>
                    <th className="py-3 px-4">Enrolled / Passed</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-500">
                        <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-600" />
                        <span>Loading training quizzes...</span>
                      </td>
                    </tr>
                  ) : quizzes.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        No training quizzes found. Click "Create New Quiz" to get started.
                      </td>
                    </tr>
                  ) : (
                    quizzes.map((quiz) => (
                      <tr key={quiz.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-800">{quiz.title}</div>
                          <div className="text-[10px] text-slate-400 font-mono flex items-center gap-1.5 mt-0.5">
                            <span>{quiz.quizCode}</span>
                            {quiz.topic && <span>• Topic: {quiz.topic}</span>}
                            {quiz.isMandatory && (
                              <span className="text-rose-600 font-bold bg-rose-50 px-1.5 py-0.2 rounded-xs">
                                Mandatory
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          {quiz.programName ? (
                            <span className="font-medium text-slate-800">
                              {quiz.programName}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic">Standalone Assessment</span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-700">
                          {quiz.questionsCount || 0} Qs
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-semibold text-slate-800">{quiz.totalMarks}</span>{' '}
                          <span className="text-[10px] text-slate-400">({quiz.passingPercentage}% pass)</span>
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          {quiz.timeLimitMinutes} mins ({quiz.maxAttempts} attempt)
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-800">
                              {quiz.completedCount || 0}/{quiz.assignedCount || 0}
                            </span>
                            <span className="text-emerald-700 font-bold text-[10px] bg-emerald-50 px-1 rounded-sm">
                              {quiz.passedCount || 0} passed
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              quiz.status === 'PUBLISHED'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : quiz.status === 'SCHEDULED'
                                ? 'bg-sky-50 text-sky-700 border border-sky-200'
                                : quiz.status === 'CLOSED'
                                ? 'bg-slate-100 text-slate-600 border border-slate-300'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}
                          >
                            {formatStatusLabel(quiz.status)}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => handlePreviewQuiz(quiz.id)}
                              className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors cursor-pointer"
                              title="Preview Candidate Interface"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>

                            {quiz.status === 'DRAFT' && (
                              <button
                                type="button"
                                onClick={() => handleOpenEditQuiz(quiz.id)}
                                className="p-1.5 hover:bg-slate-100 rounded-lg text-indigo-600 transition-colors cursor-pointer"
                                title="Edit Quiz"
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {quiz.status === 'DRAFT' && (
                              <button
                                type="button"
                                onClick={() => handlePublishQuiz(quiz.id)}
                                className="p-1.5 hover:bg-emerald-50 rounded-lg text-emerald-600 transition-colors cursor-pointer"
                                title="Publish & Assign"
                              >
                                <Send className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {quiz.status === 'PUBLISHED' && (
                              <button
                                type="button"
                                onClick={() => handleCloseQuiz(quiz.id)}
                                className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 transition-colors cursor-pointer"
                                title="Close Quiz"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => handleDuplicateQuiz(quiz.id)}
                              className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors cursor-pointer"
                              title="Duplicate Quiz"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleExportExcel(quiz.id)}
                              className="p-1.5 hover:bg-emerald-50 rounded-lg text-emerald-700 transition-colors cursor-pointer"
                              title="Export Results to Excel"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>

                            {quiz.status === 'DRAFT' && (
                              <button
                                type="button"
                                onClick={() => handleDeleteQuiz(quiz.id)}
                                className="p-1.5 hover:bg-rose-50 rounded-lg text-rose-600 transition-colors cursor-pointer"
                                title="Delete Draft"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: QUESTION BANK */}
      {activeTab === 'question-bank' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-3 shadow-2xs flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[200px] max-w-md">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search question bank by keyword..."
                value={bankSearch}
                onChange={(e) => setBankSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 bg-slate-50/50"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={bankDifficultyFilter}
                onChange={(e) => setBankDifficultyFilter(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-200 rounded-xl bg-white"
              >
                <option value="ALL">All Difficulties</option>
                <option value="EASY">Easy</option>
                <option value="MEDIUM">Medium</option>
                <option value="HARD">Hard</option>
              </select>

              <select
                value={bankTypeFilter}
                onChange={(e) => setBankTypeFilter(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-200 rounded-xl bg-white"
              >
                <option value="ALL">All Types</option>
                <option value="MULTIPLE_CHOICE_SINGLE">MCQ Single</option>
                <option value="MULTIPLE_CHOICE_MULTIPLE">MCQ Multiple</option>
                <option value="TRUE_FALSE">True / False</option>
                <option value="YES_NO">Yes / No</option>
                <option value="SHORT_ANSWER">Short Answer</option>
                <option value="DESCRIPTIVE">Descriptive</option>
                <option value="RATING_SCALE">Rating Scale</option>
              </select>
            </div>
          </div>

          {/* Question Bank Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {questionBank.length === 0 ? (
              <div className="col-span-2 bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-400">
                No questions found in Question Bank. Click "Add Bank Question" to build your repository.
              </div>
            ) : (
              questionBank.map((item) => (
                <div
                  key={item.id}
                  className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-2xs hover:shadow-xs transition-shadow space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        {formatStatusLabel(item.questionType)}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          item.difficultyLevel === 'EASY'
                            ? 'bg-emerald-50 text-emerald-700'
                            : item.difficultyLevel === 'HARD'
                            ? 'bg-rose-50 text-rose-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {item.difficultyLevel}
                      </span>
                    </div>
                    <span className="text-xs font-bold text-indigo-700">{item.defaultMarks} Marks</span>
                  </div>

                  <p className="text-xs font-semibold text-slate-800 line-clamp-3">
                    {item.questionText}
                  </p>

                  {item.answerOptionsJson && item.answerOptionsJson.length > 0 && (
                    <div className="bg-slate-50 p-2.5 rounded-lg space-y-1 text-[11px] text-slate-600">
                      {item.answerOptionsJson.map((opt, i) => (
                        <div key={opt.id} className="flex items-center gap-2">
                          <span className="text-slate-400 font-mono">
                            {String.fromCharCode(65 + i)}.
                          </span>
                          <span>{opt.optionText}</span>
                          {item.correctAnswersJson?.includes(opt.id) && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 ml-auto" />
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-100">
                    <span>
                      Category: <strong>{formatStatusLabel(item.category)}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        if (confirm('Delete this question from question bank?')) {
                          await authFetch(`/api/training/question-bank/${item.id}`, { method: 'DELETE' });
                          await fetchQuestionBank();
                        }
                      }}
                      className="text-rose-600 hover:text-rose-700 cursor-pointer font-medium"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: GRADING QUEUE */}
      {activeTab === 'grading' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-800">Manual Evaluation Queue</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Submissions with subjective (short and descriptive) answers requiring trainer grading.
                </p>
              </div>
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">
                {pendingEvaluations.length} Pending
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Candidate Name</th>
                    <th className="py-3 px-4">Emp Code</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4">Quiz Title</th>
                    <th className="py-3 px-4">Attempt #</th>
                    <th className="py-3 px-4">Submitted At</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pendingEvaluations.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                        <span>All candidate quiz attempts have been evaluated! No pending items.</span>
                      </td>
                    </tr>
                  ) : (
                    pendingEvaluations.map((att) => (
                      <tr key={att.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-3 px-4 font-bold text-slate-800">{att.employeeName}</td>
                        <td className="py-3 px-4 font-mono text-slate-600">{att.employeeCode}</td>
                        <td className="py-3 px-4 text-slate-600">{att.departmentName || '-'}</td>
                        <td className="py-3 px-4 font-medium text-indigo-700">{att.quizTitle}</td>
                        <td className="py-3 px-4">Attempt {att.attemptNumber}</td>
                        <td className="py-3 px-4 text-slate-500">
                          {att.submittedAt ? new Date(att.submittedAt).toLocaleString() : '-'}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleOpenGrading(att.id)}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition-colors shadow-2xs cursor-pointer"
                          >
                            Grade Attempt
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: RESULTS & PARTICIPANT LEDGER */}
      {activeTab === 'results' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <label className="text-xs font-bold text-slate-700">Select Quiz:</label>
              <select
                value={selectedResultQuizId}
                onChange={(e) => setSelectedResultQuizId(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-200 rounded-xl bg-white font-semibold text-slate-800 min-w-[280px]"
              >
                {quizzes.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.title} ({q.quizCode})
                  </option>
                ))}
              </select>
            </div>

            {selectedResultQuizId && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleExportExcel(selectedResultQuizId)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 shadow-2xs cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Excel (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-500" />
                  <span>Print View</span>
                </button>
              </div>
            )}
          </div>

          {/* Results Summary & Table */}
          {quizzes.find((q) => q.id === selectedResultQuizId) && (
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {quizzes.find((q) => q.id === selectedResultQuizId)?.title}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Total Marks: <strong>{quizzes.find((q) => q.id === selectedResultQuizId)?.totalMarks}</strong> | Passing Threshold: <strong>{quizzes.find((q) => q.id === selectedResultQuizId)?.passingPercentage}%</strong>
                  </p>
                </div>
              </div>

              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-600">
                To download complete candidate answers or print individual assessment transcripts, click the <strong>Download Excel</strong> button above.
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODAL 1: QUIZ CREATOR / BUILDER */}
      {isQuizModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-4xl w-full border border-slate-200 shadow-2xl my-8 overflow-hidden animate-in fade-in zoom-in-95">
            <form onSubmit={handleSaveQuiz} className="flex flex-col max-h-[85vh]">
              {/* Modal Header */}
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/80">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {editingQuizId ? 'Edit Draft Quiz' : 'Create Training Quiz'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Configure curriculum details, questions, scoring thresholds, and target audience.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsQuizModalOpen(false)}
                  className="p-1 rounded-lg hover:bg-slate-200 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-6 overflow-y-auto space-y-6 text-xs">
                {/* 1. Basic Information */}
                <div className="space-y-4">
                  <h4 className="font-bold text-slate-800 text-sm border-b border-slate-100 pb-1">
                    1. General Information & Program Linking
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="font-semibold text-slate-700">Quiz Title *</label>
                      <input
                        type="text"
                        required
                        value={quizForm.title}
                        onChange={(e) => setQuizForm({ ...quizForm, title: e.target.value })}
                        placeholder="e.g. ISO 9001 Quality Management Assessment"
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 text-xs"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-semibold text-slate-700">Linked Training Program (Optional)</label>
                      <select
                        value={quizForm.programId}
                        onChange={(e) => setQuizForm({ ...quizForm, programId: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white focus:ring-2 focus:ring-indigo-500 text-xs"
                      >
                        <option value="">Standalone Quiz (No training course linked)</option>
                        {trainingProgramsList.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.programName} ({p.programCode})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="font-semibold text-slate-700">Training Topic</label>
                      <input
                        type="text"
                        value={quizForm.topic}
                        onChange={(e) => setQuizForm({ ...quizForm, topic: e.target.value })}
                        placeholder="e.g. Statistical Process Control"
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 text-xs"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-semibold text-slate-700">Description</label>
                      <input
                        type="text"
                        value={quizForm.description}
                        onChange={(e) => setQuizForm({ ...quizForm, description: e.target.value })}
                        placeholder="Brief summary of assessment scope"
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* 2. Timing, Scoring & Attempts */}
                <div className="space-y-4">
                  <h4 className="font-bold text-slate-800 text-sm border-b border-slate-100 pb-1">
                    2. Timing, Thresholds & Attempt Policies
                  </h4>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="space-y-1">
                      <label className="font-semibold text-slate-700">Total Marks</label>
                      <input
                        type="number"
                        min="1"
                        value={quizForm.totalMarks}
                        onChange={(e) =>
                          setQuizForm({ ...quizForm, totalMarks: parseFloat(e.target.value) || 100 })
                        }
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 font-bold"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-semibold text-slate-700">Passing %</label>
                      <input
                        type="number"
                        min="1"
                        max="100"
                        value={quizForm.passingPercentage}
                        onChange={(e) =>
                          setQuizForm({ ...quizForm, passingPercentage: parseFloat(e.target.value) || 60 })
                        }
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 font-bold"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-semibold text-slate-700">Time Limit (Mins)</label>
                      <input
                        type="number"
                        min="5"
                        max="240"
                        value={quizForm.timeLimitMinutes}
                        onChange={(e) =>
                          setQuizForm({ ...quizForm, timeLimitMinutes: parseInt(e.target.value, 10) || 30 })
                        }
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-semibold text-slate-700">Max Attempts</label>
                      <input
                        type="number"
                        min="1"
                        max="10"
                        value={quizForm.maxAttempts}
                        onChange={(e) =>
                          setQuizForm({ ...quizForm, maxAttempts: parseInt(e.target.value, 10) || 1 })
                        }
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-semibold text-slate-700">Start Date & Time</label>
                      <input
                        type="datetime-local"
                        value={quizForm.startDate}
                        onChange={(e) => setQuizForm({ ...quizForm, startDate: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-semibold text-slate-700">Closing Date & Time</label>
                      <input
                        type="datetime-local"
                        value={quizForm.closingDate}
                        onChange={(e) => setQuizForm({ ...quizForm, closingDate: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-semibold text-slate-700">Scoring Method</label>
                      <select
                        value={quizForm.scoringMethod}
                        onChange={(e) => setQuizForm({ ...quizForm, scoringMethod: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
                      >
                        <option value="HIGHEST_SCORE">Highest Score</option>
                        <option value="LATEST_SCORE">Latest Score</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="font-semibold text-slate-700">Target Audience</label>
                      <select
                        value={quizForm.targetType}
                        onChange={(e) => setQuizForm({ ...quizForm, targetType: e.target.value as any })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
                      >
                        <option value="ALL">All Company Employees</option>
                        <option value="ENROLLED_TRAINING">Enrolled Training Participants</option>
                        <option value="DEPARTMENTS">Specific Departments</option>
                      </select>
                    </div>
                  </div>

                  {/* Checkbox Options */}
                  <div className="flex flex-wrap items-center gap-6 pt-2">
                    <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={quizForm.isMandatory}
                        onChange={(e) => setQuizForm({ ...quizForm, isMandatory: e.target.checked })}
                        className="w-4 h-4 rounded-md text-indigo-600"
                      />
                      <span>Mandatory Quiz</span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={quizForm.randomizeQuestions}
                        onChange={(e) =>
                          setQuizForm({ ...quizForm, randomizeQuestions: e.target.checked })
                        }
                        className="w-4 h-4 rounded-md text-indigo-600"
                      />
                      <span>Randomize Question Order</span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={quizForm.allowReviewAnswers}
                        onChange={(e) =>
                          setQuizForm({ ...quizForm, allowReviewAnswers: e.target.checked })
                        }
                        className="w-4 h-4 rounded-md text-indigo-600"
                      />
                      <span>Allow Answer Review After Completion</span>
                    </label>
                  </div>
                </div>

                {/* 3. Question Builder */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <div>
                      <h4 className="font-bold text-slate-800 text-sm">
                        3. Questions Builder ({quizForm.questions.length} questions)
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Total Marks: <strong>{currentQuestionsMarksSum}</strong> /{' '}
                        {quizForm.totalMarks} configured
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleAddQuestionToQuiz}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Question</span>
                      </button>
                    </div>
                  </div>

                  {/* Question Cards List */}
                  {quizForm.questions.length === 0 ? (
                    <div className="p-8 border-2 border-dashed border-slate-200 rounded-xl text-center text-slate-400">
                      No questions added yet. Click "Add Question" to start building your quiz.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {quizForm.questions.map((q, idx) => (
                        <div
                          key={q.id || idx}
                          className="bg-slate-50/70 border border-slate-200 rounded-xl p-4 space-y-3 relative"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-indigo-700 text-xs">Q{idx + 1}.</span>
                              <select
                                value={q.questionType}
                                onChange={(e) => {
                                  const updated = [...quizForm.questions];
                                  updated[idx].questionType = e.target.value as any;
                                  setQuizForm({ ...quizForm, questions: updated });
                                }}
                                className="px-2.5 py-1 text-xs border border-slate-300 rounded-lg bg-white font-semibold"
                              >
                                <option value="MULTIPLE_CHOICE_SINGLE">MCQ Single</option>
                                <option value="MULTIPLE_CHOICE_MULTIPLE">MCQ Multiple</option>
                                <option value="TRUE_FALSE">True / False</option>
                                <option value="YES_NO">Yes / No</option>
                                <option value="SHORT_ANSWER">Short Answer</option>
                                <option value="DESCRIPTIVE">Descriptive</option>
                                <option value="RATING_SCALE">Rating Scale</option>
                              </select>

                              <div className="flex items-center gap-1 text-slate-600 ml-2">
                                <label className="font-semibold">Marks:</label>
                                <input
                                  type="number"
                                  min="0.5"
                                  step="0.5"
                                  value={q.marks}
                                  onChange={(e) => {
                                    const updated = [...quizForm.questions];
                                    updated[idx].marks = parseFloat(e.target.value) || 1;
                                    setQuizForm({ ...quizForm, questions: updated });
                                  }}
                                  className="w-16 px-2 py-0.5 border border-slate-300 rounded-lg bg-white font-bold text-center"
                                />
                              </div>
                            </div>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => handleMoveQuestion(idx, 'UP')}
                                className="p-1 hover:bg-slate-200 rounded disabled:opacity-30"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === quizForm.questions.length - 1}
                                onClick={() => handleMoveQuestion(idx, 'DOWN')}
                                className="p-1 hover:bg-slate-200 rounded disabled:opacity-30"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveQuestionFromQuiz(idx)}
                                className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Question Text */}
                          <textarea
                            rows={2}
                            required
                            placeholder="Enter question text here..."
                            value={q.questionText}
                            onChange={(e) => {
                              const updated = [...quizForm.questions];
                              updated[idx].questionText = e.target.value;
                              setQuizForm({ ...quizForm, questions: updated });
                            }}
                            className="w-full px-3 py-1.5 border border-slate-200 rounded-xl bg-white text-xs"
                          />

                          {/* Options for MCQ / True False */}
                          {(q.questionType === 'MULTIPLE_CHOICE_SINGLE' ||
                            q.questionType === 'MULTIPLE_CHOICE_MULTIPLE') && (
                            <div className="space-y-1.5 pl-2">
                              <label className="font-semibold text-slate-600 block text-[11px]">
                                Answer Options & Correct Selection:
                              </label>
                              {q.answerOptionsJson?.map((opt, optIdx) => (
                                <div key={opt.id} className="flex items-center gap-2">
                                  <input
                                    type={q.questionType === 'MULTIPLE_CHOICE_SINGLE' ? 'radio' : 'checkbox'}
                                    name={`correct-${idx}`}
                                    checked={q.correctAnswersJson?.includes(opt.id)}
                                    onChange={(e) => {
                                      const updated = [...quizForm.questions];
                                      if (q.questionType === 'MULTIPLE_CHOICE_SINGLE') {
                                        updated[idx].correctAnswersJson = [opt.id];
                                      } else {
                                        const cur = updated[idx].correctAnswersJson || [];
                                        updated[idx].correctAnswersJson = e.target.checked
                                          ? [...cur, opt.id]
                                          : cur.filter((x) => x !== opt.id);
                                      }
                                      setQuizForm({ ...quizForm, questions: updated });
                                    }}
                                    className="accent-indigo-600"
                                  />
                                  <input
                                    type="text"
                                    placeholder={`Option ${optIdx + 1}`}
                                    value={opt.optionText}
                                    onChange={(e) => {
                                      const updated = [...quizForm.questions];
                                      const opts = [...(updated[idx].answerOptionsJson || [])];
                                      opts[optIdx].optionText = e.target.value;
                                      updated[idx].answerOptionsJson = opts;
                                      setQuizForm({ ...quizForm, questions: updated });
                                    }}
                                    className="flex-1 px-2.5 py-1 border border-slate-200 rounded-lg bg-white text-xs"
                                  />
                                  {q.answerOptionsJson && q.answerOptionsJson.length > 2 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const updated = [...quizForm.questions];
                                        updated[idx].answerOptionsJson = updated[
                                          idx
                                        ].answerOptionsJson?.filter((_, oIdx) => oIdx !== optIdx);
                                        setQuizForm({ ...quizForm, questions: updated });
                                      }}
                                      className="text-slate-400 hover:text-rose-500"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              ))}

                              <button
                                type="button"
                                onClick={() => {
                                  const updated = [...quizForm.questions];
                                  const opts = updated[idx].answerOptionsJson || [];
                                  updated[idx].answerOptionsJson = [
                                    ...opts,
                                    { id: String(Date.now()), optionText: '' },
                                  ];
                                  setQuizForm({ ...quizForm, questions: updated });
                                }}
                                className="text-[11px] font-semibold text-indigo-600 hover:underline pt-1 cursor-pointer block"
                              >
                                + Add another option
                              </button>
                            </div>
                          )}

                          {/* True / False selection */}
                          {(q.questionType === 'TRUE_FALSE' || q.questionType === 'YES_NO') && (
                            <div className="flex items-center gap-4 text-xs">
                              <label className="font-semibold text-slate-600">Correct Answer:</label>
                              <label className="flex items-center gap-1.5 cursor-pointer">
                                <input
                                  type="radio"
                                  name={`tf-${idx}`}
                                  checked={q.correctAnswersJson?.[0] === (q.questionType === 'TRUE_FALSE' ? 'true' : 'yes')}
                                  onChange={() => {
                                    const updated = [...quizForm.questions];
                                    updated[idx].correctAnswersJson = [q.questionType === 'TRUE_FALSE' ? 'true' : 'yes'];
                                    setQuizForm({ ...quizForm, questions: updated });
                                  }}
                                  className="accent-indigo-600"
                                />
                                <span>{q.questionType === 'TRUE_FALSE' ? 'True' : 'Yes'}</span>
                              </label>

                              <label className="flex items-center gap-1.5 cursor-pointer">
                                <input
                                  type="radio"
                                  name={`tf-${idx}`}
                                  checked={q.correctAnswersJson?.[0] === (q.questionType === 'TRUE_FALSE' ? 'false' : 'no')}
                                  onChange={() => {
                                    const updated = [...quizForm.questions];
                                    updated[idx].correctAnswersJson = [q.questionType === 'TRUE_FALSE' ? 'false' : 'no'];
                                    setQuizForm({ ...quizForm, questions: updated });
                                  }}
                                  className="accent-indigo-600"
                                />
                                <span>{q.questionType === 'TRUE_FALSE' ? 'False' : 'No'}</span>
                              </label>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Modal Footer */}
              <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
                <div className="text-xs font-semibold">
                  Total Question Marks:{' '}
                  <span
                    className={
                      Math.abs(currentQuestionsMarksSum - quizForm.totalMarks) > 0.01
                        ? 'text-rose-600'
                        : 'text-emerald-600 font-bold'
                    }
                  >
                    {currentQuestionsMarksSum} / {quizForm.totalMarks}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsQuizModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-200 text-slate-700 hover:bg-slate-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 shadow-2xs cursor-pointer"
                  >
                    {editingQuizId ? 'Update Quiz' : 'Save Quiz Draft'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: QUESTION BANK ITEM MODAL */}
      {isBankModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-xl overflow-hidden animate-in fade-in zoom-in-95">
            <form onSubmit={handleSaveBankItem}>
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
                <h3 className="text-sm font-bold text-slate-800">
                  {editingBankItem ? 'Edit Bank Question' : 'Add Question to Bank'}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsBankModalOpen(false)}
                  className="p-1 rounded-lg hover:bg-slate-200 text-slate-400"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700">Category</label>
                    <input
                      type="text"
                      required
                      value={bankForm.category}
                      onChange={(e) => setBankForm({ ...bankForm, category: e.target.value })}
                      placeholder="e.g. TECHNICAL, SAFETY"
                      className="w-full px-3 py-1.5 border border-slate-200 rounded-xl"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700">Difficulty</label>
                    <select
                      value={bankForm.difficultyLevel}
                      onChange={(e) =>
                        setBankForm({ ...bankForm, difficultyLevel: e.target.value as any })
                      }
                      className="w-full px-3 py-1.5 border border-slate-200 rounded-xl bg-white"
                    >
                      <option value="EASY">Easy</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HARD">Hard</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Question Type</label>
                  <select
                    value={bankForm.questionType}
                    onChange={(e) =>
                      setBankForm({ ...bankForm, questionType: e.target.value as any })
                    }
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-xl bg-white"
                  >
                    <option value="MULTIPLE_CHOICE_SINGLE">Multiple Choice (Single)</option>
                    <option value="MULTIPLE_CHOICE_MULTIPLE">Multiple Choice (Multiple)</option>
                    <option value="TRUE_FALSE">True / False</option>
                    <option value="YES_NO">Yes / No</option>
                    <option value="SHORT_ANSWER">Short Answer</option>
                    <option value="DESCRIPTIVE">Descriptive Answer</option>
                    <option value="RATING_SCALE">Rating Scale</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Question Text *</label>
                  <textarea
                    rows={3}
                    required
                    value={bankForm.questionText}
                    onChange={(e) => setBankForm({ ...bankForm, questionText: e.target.value })}
                    placeholder="Enter question text..."
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Default Marks</label>
                  <input
                    type="number"
                    min="1"
                    value={bankForm.defaultMarks}
                    onChange={(e) =>
                      setBankForm({ ...bankForm, defaultMarks: parseFloat(e.target.value) || 1 })
                    }
                    className="w-24 px-3 py-1.5 border border-slate-200 rounded-xl font-bold"
                  />
                </div>
              </div>

              <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsBankModalOpen(false)}
                  className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-slate-200 text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-indigo-600 text-white shadow-2xs"
                >
                  Save Question
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: MANUAL GRADING MODAL */}
      {gradingAttemptDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-3xl w-full border border-slate-200 shadow-2xl my-8 overflow-hidden animate-in fade-in zoom-in-95">
            <form onSubmit={handleSubmitGrading} className="flex flex-col max-h-[85vh]">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Grade Attempt: {gradingAttemptDetail.employeeName}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {gradingAttemptDetail.quizTitle} • Code: {gradingAttemptDetail.employeeCode}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setGradingAttemptDetail(null)}
                  className="p-1 text-slate-400 hover:text-slate-600 rounded"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-6 text-xs">
                {gradingAttemptDetail.answers?.map((ans, idx) => (
                  <div
                    key={ans.id}
                    className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800">
                        Q{idx + 1}. ({formatStatusLabel(ans.questionType)})
                      </span>
                      <span className="text-xs font-bold text-indigo-700">Max: {ans.maxMarks} Marks</span>
                    </div>

                    <p className="text-xs text-slate-800 font-medium">{ans.questionTextSnapshot}</p>

                    <div className="bg-white p-3 rounded-lg border border-slate-200 space-y-1">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        Candidate's Response:
                      </span>
                      <p className="text-xs text-slate-900 whitespace-pre-wrap">
                        {ans.employeeAnswerJson !== null && ans.employeeAnswerJson !== undefined
                          ? String(ans.employeeAnswerJson)
                          : '— No answer provided —'}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                      <div className="space-y-1">
                        <label className="font-semibold text-slate-700 block">Marks Awarded:</label>
                        <input
                          type="number"
                          min="0"
                          max={ans.maxMarks}
                          step="0.5"
                          value={gradingGrades[ans.questionId]?.marks || 0}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value) || 0;
                            setGradingGrades((prev) => ({
                              ...prev,
                              [ans.questionId]: {
                                ...prev[ans.questionId],
                                marks: Math.min(ans.maxMarks, Math.max(0, val)),
                              },
                            }));
                          }}
                          className="w-24 px-3 py-1.5 border border-slate-200 rounded-xl bg-white font-bold text-indigo-700"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="font-semibold text-slate-700 block">Trainer Feedback:</label>
                        <input
                          type="text"
                          placeholder="Optional feedback..."
                          value={gradingGrades[ans.questionId]?.feedback || ''}
                          onChange={(e) => {
                            const txt = e.target.value;
                            setGradingGrades((prev) => ({
                              ...prev,
                              [ans.questionId]: {
                                ...prev[ans.questionId],
                                feedback: txt,
                              },
                            }));
                          }}
                          className="w-full px-3 py-1.5 border border-slate-200 rounded-xl bg-white text-xs"
                        />
                      </div>
                    </div>
                  </div>
                ))}

                <div className="space-y-1.5">
                  <label className="font-bold text-slate-800 block text-xs">
                    Overall Evaluation Remarks:
                  </label>
                  <textarea
                    rows={2}
                    value={generalGradingRemarks}
                    onChange={(e) => setGeneralGradingRemarks(e.target.value)}
                    placeholder="General comments for the candidate..."
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setGradingAttemptDetail(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-200 text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingEvaluation}
                  className="px-5 py-2 rounded-xl text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 shadow-2xs disabled:opacity-50"
                >
                  {submittingEvaluation ? 'Submitting...' : 'Finalize Grade & Notify'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: PREVIEW MODAL */}
      {previewQuiz && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full border border-slate-200 shadow-2xl my-8 overflow-hidden animate-in fade-in">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">
                  Candidate Interface Preview
                </span>
                <h3 className="text-base font-bold text-slate-900 mt-1">{previewQuiz.quiz.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewQuiz(null)}
                className="p-1 rounded text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto text-xs">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-slate-600 space-y-1">
                <div>
                  <strong>Instructions:</strong> {previewQuiz.quiz.instructions || 'Answer all questions.'}
                </div>
                <div className="flex gap-4 pt-1 font-semibold text-slate-700">
                  <span>Time Limit: {previewQuiz.quiz.timeLimitMinutes} mins</span>
                  <span>Total Marks: {previewQuiz.quiz.totalMarks}</span>
                  <span>Passing Score: {previewQuiz.quiz.passingPercentage}%</span>
                </div>
              </div>

              {previewQuiz.questions.map((q, idx) => (
                <div key={q.id} className="p-4 border border-slate-200 rounded-xl space-y-2">
                  <div className="flex justify-between font-bold text-slate-800">
                    <span>
                      Q{idx + 1}. {q.questionText}
                    </span>
                    <span className="text-indigo-600">{q.marks} Marks</span>
                  </div>

                  {q.answerOptionsJson && q.answerOptionsJson.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      {q.answerOptionsJson.map((opt, oIdx) => (
                        <div key={opt.id} className="flex items-center gap-2 p-2 rounded-lg bg-slate-50">
                          <span className="font-bold text-slate-400">
                            {String.fromCharCode(65 + oIdx)}.
                          </span>
                          <span>{opt.optionText}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setPreviewQuiz(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-200 text-slate-700"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
