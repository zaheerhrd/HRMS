import React, { useState, useEffect } from 'react';
import { useAuth } from '../../../context/AuthContext.tsx';
import { Modal } from '../../common/Modal.tsx';
import {
  QuestionDifficultyLevel,
  RecruitmentAssessmentCategory,
  RecruitmentQuestionBankItem,
  RecruitmentQuestionType,
} from '../../../types/recruitment.ts';
import { QUESTION_TYPE_LABELS } from '../../../utils/assessmentScoring.ts';
import { QuestionFormModal, QuestionFormValues } from './QuestionFormModal.tsx';
import {
  Plus,
  Search,
  Edit3,
  Trash2,
  FolderCog,
  KeyRound,
  CheckCircle2,
  XCircle,
  BookOpen,
} from 'lucide-react';

interface Props {
  categories: RecruitmentAssessmentCategory[];
  departments: Array<{ id: string; departmentName: string }>;
  onRefreshCategories: () => void;
}

export const QuestionBankTab: React.FC<Props> = ({ categories, departments, onRefreshCategories }) => {
  const { authFetch } = useAuth();

  const [questions, setQuestions] = useState<RecruitmentQuestionBankItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('ALL');
  const [filterType, setFilterType] = useState('ALL');
  const [filterDifficulty, setFilterDifficulty] = useState('ALL');

  const [isQuestionModalOpen, setIsQuestionModalOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<RecruitmentQuestionBankItem | null>(null);

  const [isCatModalOpen, setIsCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [catSaving, setCatSaving] = useState(false);

  const fetchQuestions = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (filterCategory !== 'ALL') params.set('categoryName', filterCategory);
      if (filterType !== 'ALL') params.set('questionType', filterType);
      if (filterDifficulty !== 'ALL') params.set('difficultyLevel', filterDifficulty);
      if (search.trim()) params.set('search', search.trim());
      const res = await authFetch(`/api/recruitment/question-bank?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setQuestions(Array.isArray(data) ? data : []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQuestions();
  }, [filterCategory, filterType, filterDifficulty]);

  const handleSaveQuestion = async (values: QuestionFormValues) => {
    const method = values.id ? 'PUT' : 'POST';
    const url = values.id ? `/api/recruitment/question-bank/${values.id}` : '/api/recruitment/question-bank';
    const res = await authFetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(values),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      alert(err.error || 'Failed to save question');
      throw new Error(err.error || 'Failed');
    }
    await fetchQuestions();
  };

  const handleToggleActive = async (item: RecruitmentQuestionBankItem) => {
    const res = await authFetch(`/api/recruitment/question-bank/${item.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !item.isActive }),
    });
    if (res.ok) fetchQuestions();
  };

  const handleDelete = async (id: string) => {
    const res = await authFetch(`/api/recruitment/question-bank/${id}`, { method: 'DELETE' });
    if (res.ok) fetchQuestions();
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    try {
      setCatSaving(true);
      const res = await authFetch('/api/recruitment/assessment-categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ categoryName: newCatName.trim(), description: newCatDesc.trim() || null }),
      });
      if (res.ok) {
        setNewCatName('');
        setNewCatDesc('');
        onRefreshCategories();
      } else {
        const err = await res.json().catch(() => ({}));
        alert(err.error || 'Failed to create category');
      }
    } finally {
      setCatSaving(false);
    }
  };

  const handleToggleCategory = async (cat: RecruitmentAssessmentCategory) => {
    const res = await authFetch(`/api/recruitment/assessment-categories/${cat.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !cat.isActive }),
    });
    if (res.ok) onRefreshCategories();
  };

  const visible = questions.filter((q) => {
    if (!search.trim()) return true;
    const s = search.toLowerCase();
    return (
      q.questionText.toLowerCase().includes(s) ||
      (q.jobFunction || '').toLowerCase().includes(s) ||
      q.categoryName.toLowerCase().includes(s)
    );
  });

  const formatKeyPreview = (q: RecruitmentQuestionBankItem) => {
    if (q.correctAnswerJson === null || q.correctAnswerJson === undefined || q.correctAnswerJson === '') {
      return 'Manual Evaluation';
    }
    if (Array.isArray(q.correctAnswerJson)) return `Keys: ${q.correctAnswerJson.join(', ')}`;
    return `Key: ${String(q.correctAnswerJson)}`;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-indigo-600" />
            <span>Reusable Question Bank & Answer Keys</span>
          </h4>
          <p className="text-xs text-slate-500">
            Maintain reusable questions across all 12 types. Answer keys remain strictly restricted to authorized HR evaluators.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsCatModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
          >
            <FolderCog className="w-3.5 h-3.5" />
            <span>Manage Categories ({categories.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingQuestion(null);
              setIsQuestionModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-2xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Question</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white p-3 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
        <div className="relative lg:col-span-2">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search question prompt, skill, job function..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
          />
        </div>
        <select
          value={filterCategory}
          onChange={(e) => setFilterCategory(e.target.value)}
          className="border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50"
        >
          <option value="ALL">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.categoryName}>
              {c.categoryName}
            </option>
          ))}
        </select>
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className="border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50"
        >
          <option value="ALL">All 12 Question Types</option>
          {(Object.keys(QUESTION_TYPE_LABELS) as RecruitmentQuestionType[]).map((qt) => (
            <option key={qt} value={qt}>
              {QUESTION_TYPE_LABELS[qt]}
            </option>
          ))}
        </select>
        <select
          value={filterDifficulty}
          onChange={(e) => setFilterDifficulty(e.target.value)}
          className="border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50"
        >
          <option value="ALL">All Difficulty Levels</option>
          <option value="EASY">Easy</option>
          <option value="MEDIUM">Medium</option>
          <option value="HARD">Hard</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold">
              <tr>
                <th className="py-2.5 px-4">Question</th>
                <th className="py-2.5 px-3">Type</th>
                <th className="py-2.5 px-3">Category & Function</th>
                <th className="py-2.5 px-3 text-center">Difficulty</th>
                <th className="py-2.5 px-3 text-center">Marks</th>
                <th className="py-2.5 px-3">Answer Key (HR)</th>
                <th className="py-2.5 px-3 text-center">Status</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    Loading Question Bank...
                  </td>
                </tr>
              ) : visible.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No questions found matching your filters. Click "New Question" to build your bank.
                  </td>
                </tr>
              ) : (
                visible.map((q) => (
                  <tr key={q.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 max-w-md">
                      <p className="font-semibold text-slate-900 line-clamp-2">{q.questionText}</p>
                      {q.isMandatoryDefault && (
                        <span className="text-[10px] font-semibold text-indigo-600">Mandatory by default</span>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium text-[11px]">
                        {QUESTION_TYPE_LABELS[q.questionType] || q.questionType}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-800">{q.categoryName}</div>
                      <div className="text-[11px] text-slate-500">
                        {q.departmentName || 'General'} {q.jobFunction ? `• ${q.jobFunction}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                          q.difficultyLevel === 'EASY'
                            ? 'bg-emerald-50 text-emerald-700'
                            : q.difficultyLevel === 'HARD'
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {q.difficultyLevel}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center font-mono font-bold tabular-nums text-slate-900">
                      {q.defaultMarks}
                    </td>
                    <td className="py-3 px-3">
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600">
                        <KeyRound className="w-3 h-3 text-indigo-500" />
                        <span>{formatKeyPreview(q)}</span>
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(q)}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold ${
                          q.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {q.isActive ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                        <span>{q.isActive ? 'Active' : 'Inactive'}</span>
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingQuestion(q);
                          setIsQuestionModalOpen(true);
                        }}
                        className="p-1.5 text-slate-500 hover:text-indigo-600 rounded hover:bg-indigo-50"
                        title="Edit Question"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(q.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded hover:bg-red-50 ml-1"
                        title="Delete Question"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Question Builder Modal */}
      <QuestionFormModal
        isOpen={isQuestionModalOpen}
        onClose={() => setIsQuestionModalOpen(false)}
        onSave={handleSaveQuestion}
        initialValues={
          editingQuestion
            ? {
                ...editingQuestion,
                jobFunction: editingQuestion.jobFunction || '',
                instructions: editingQuestion.instructions || '',
                answerOptionsJson: editingQuestion.answerOptionsJson || {},
                attachmentUrl: editingQuestion.attachmentUrl || '',
                attachmentName: editingQuestion.attachmentName || '',
              }
            : null
        }
        categories={categories}
        departments={departments}
        title={editingQuestion ? 'Edit Question Bank Item' : 'Add Question to Bank'}
      />

      {/* Assessment Category Manager Modal */}
      <Modal
        isOpen={isCatModalOpen}
        onClose={() => setIsCatModalOpen(false)}
        title="Assessment Categories Configuration"
        maxWidth="xl"
      >
        <div className="space-y-4 text-xs">
          <form onSubmit={handleCreateCategory} className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
            <div className="font-bold text-slate-800">Add Custom Assessment Category</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                placeholder="Category Name (e.g., HSE Safety Protocol Test)"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                className="border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white"
              />
              <input
                type="text"
                placeholder="Description (optional)"
                value={newCatDesc}
                onChange={(e) => setNewCatDesc(e.target.value)}
                className="border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={catSaving}
                className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold"
              >
                {catSaving ? 'Adding...' : 'Add Category'}
              </button>
            </div>
          </form>

          <div className="max-h-72 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
            {categories.map((cat) => (
              <div key={cat.id} className="flex items-center justify-between p-2.5 bg-white">
                <div>
                  <div className="font-semibold text-slate-900">
                    {cat.categoryName}{' '}
                    {cat.isSystemDefault && (
                      <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                        Standard
                      </span>
                    )}
                  </div>
                  {cat.description && <div className="text-[11px] text-slate-500">{cat.description}</div>}
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleCategory(cat)}
                  className={`px-2.5 py-1 rounded font-semibold text-[11px] ${
                    cat.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {cat.isActive ? 'Active' : 'Disabled'}
                </button>
              </div>
            ))}
          </div>
        </div>
      </Modal>
    </div>
  );
};
