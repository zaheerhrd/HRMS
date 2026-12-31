import React, { useState, useEffect } from 'react';
import { useAuth } from '../../../context/AuthContext.tsx';
import { useCompany } from '../../../context/CompanyContext.tsx';
import { Modal } from '../../common/Modal.tsx';
import {
  QuestionnaireStatus,
  RecruitmentAssessmentCategory,
  RecruitmentQuestionBankItem,
  RecruitmentQuestionnaire,
  RecruitmentQuestionnaireQuestion,
} from '../../../types/recruitment.ts';
import { QUESTION_TYPE_LABELS } from '../../../utils/assessmentScoring.ts';
import { QuestionFormModal, QuestionFormValues } from './QuestionFormModal.tsx';
import {
  Plus,
  Search,
  Edit3,
  Copy,
  Eye,
  ListChecks,
  ArrowUp,
  ArrowDown,
  Trash2,
  CheckCircle2,
  FileText,
  Clock,
} from 'lucide-react';
import { formatStatusLabel } from '../../../utils/uiLabels.ts';

interface Props {
  categories: RecruitmentAssessmentCategory[];
  departments: Array<{ id: string; departmentName: string }>;
  positions: Array<{ id: string; positionTitle: string }>;
  vacancies: Array<{ id: string; vacancyCode: string; vacancyTitle: string; positionId?: string }>;
  onQuestionnaireChanged?: () => void;
}

export const QuestionnairesTab: React.FC<Props> = ({
  categories,
  departments,
  positions,
  vacancies,
  onQuestionnaireChanged,
}) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId, companies } = useCompany();

  const [questionnaires, setQuestionnaires] = useState<RecruitmentQuestionnaire[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterPositionId, setFilterPositionId] = useState('ALL');
  const [filterCategory, setFilterCategory] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');

  const [isMetaModalOpen, setIsMetaModalOpen] = useState(false);
  const [savingMeta, setSavingMeta] = useState(false);
  const [editingMetaId, setEditingMetaId] = useState<string | null>(null);

  const [metaForm, setMetaForm] = useState({
    title: '',
    categoryName: 'Technical Test',
    categoryId: '',
    companyId: '',
    departmentId: '',
    positionId: '',
    vacancyId: '',
    instructions: '',
    passingPercentage: 60,
    estimatedDurationMinutes: 30,
    actualTimeLimitMinutes: 30,
    enforceTimeLimit: true,
    availableFrom: '',
    submissionDeadline: '',
    maxAttempts: 1,
    allowSaveResume: true,
    allowReviewBeforeSubmit: true,
    showResultsToCandidate: false,
    randomizeQuestions: false,
    status: 'DRAFT' as QuestionnaireStatus,
  });

  // Builder Modal State
  const [builderQ, setBuilderQ] = useState<RecruitmentQuestionnaire | null>(null);
  const [builderQuestions, setBuilderQuestions] = useState<RecruitmentQuestionnaireQuestion[]>([]);
  const [bankItems, setBankItems] = useState<RecruitmentQuestionBankItem[]>([]);
  const [selectedBankIds, setSelectedBankIds] = useState<string[]>([]);
  const [bankSearch, setBankSearch] = useState('');
  const [isCustomQuestionOpen, setIsCustomQuestionOpen] = useState(false);

  // Preview Modal State
  const [previewQ, setPreviewQ] = useState<RecruitmentQuestionnaire | null>(null);

  const fetchList = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (selectedCompanyId) params.set('companyId', selectedCompanyId);
      if (filterPositionId !== 'ALL') params.set('positionId', filterPositionId);
      if (filterCategory !== 'ALL') params.set('categoryName', filterCategory);
      if (filterStatus !== 'ALL') params.set('status', filterStatus);
      const res = await authFetch(`/api/recruitment/questionnaires?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setQuestionnaires(Array.isArray(data) ? data : []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchList();
  }, [selectedCompanyId, filterPositionId, filterCategory, filterStatus]);

  const toLocalDateTimeInput = (val?: string | null) => {
    if (!val) return '';
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const openCreateModal = () => {
    setEditingMetaId(null);
    setMetaForm({
      title: '',
      categoryName: categories[0]?.categoryName || 'Technical Test',
      categoryId: categories[0]?.id || '',
      companyId: selectedCompanyId || companies[0]?.id || '',
      departmentId: '',
      positionId: '',
      vacancyId: '',
      instructions: 'Read every question carefully before answering. Ensure stable internet before starting.',
      passingPercentage: 60,
      estimatedDurationMinutes: 30,
      actualTimeLimitMinutes: 30,
      enforceTimeLimit: true,
      availableFrom: '',
      submissionDeadline: '',
      maxAttempts: 1,
      allowSaveResume: true,
      allowReviewBeforeSubmit: true,
      showResultsToCandidate: false,
      randomizeQuestions: false,
      status: 'DRAFT',
    });
    setIsMetaModalOpen(true);
  };

  const openEditMeta = (q: RecruitmentQuestionnaire) => {
    setEditingMetaId(q.id);
    setMetaForm({
      title: q.title,
      categoryName: q.categoryName,
      categoryId: q.categoryId || '',
      companyId: q.companyId,
      departmentId: q.departmentId || '',
      positionId: q.positionId || '',
      vacancyId: q.vacancyId || '',
      instructions: q.instructions || '',
      passingPercentage: Number(q.passingPercentage || 60),
      estimatedDurationMinutes: Number(q.estimatedDurationMinutes || 30),
      actualTimeLimitMinutes: Number(q.actualTimeLimitMinutes || q.estimatedDurationMinutes || 30),
      enforceTimeLimit: q.enforceTimeLimit,
      availableFrom: toLocalDateTimeInput(q.availableFrom),
      submissionDeadline: toLocalDateTimeInput(q.submissionDeadline),
      maxAttempts: Number(q.maxAttempts || 1),
      allowSaveResume: q.allowSaveResume,
      allowReviewBeforeSubmit: q.allowReviewBeforeSubmit,
      showResultsToCandidate: q.showResultsToCandidate,
      randomizeQuestions: q.randomizeQuestions,
      status: q.status,
    });
    setIsMetaModalOpen(true);
  };

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!metaForm.title.trim() || !metaForm.companyId) {
      alert('Title and Company are required.');
      return;
    }
    try {
      setSavingMeta(true);
      const url = editingMetaId
        ? `/api/recruitment/questionnaires/${editingMetaId}`
        : '/api/recruitment/questionnaires';
      const method = editingMetaId ? 'PUT' : 'POST';
      const res = await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...metaForm,
          departmentId: metaForm.departmentId || null,
          positionId: metaForm.positionId || null,
          vacancyId: metaForm.vacancyId || null,
          availableFrom: metaForm.availableFrom ? new Date(metaForm.availableFrom).toISOString() : null,
          submissionDeadline: metaForm.submissionDeadline ? new Date(metaForm.submissionDeadline).toISOString() : null,
          actualTimeLimitMinutes: metaForm.enforceTimeLimit ? metaForm.actualTimeLimitMinutes : null,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(err.error || 'Failed to save questionnaire');
        return;
      }
      const saved = await res.json();
      setIsMetaModalOpen(false);
      await fetchList();
      onQuestionnaireChanged?.();
      if (!editingMetaId && saved?.id) {
        openBuilder(saved.id);
      }
    } finally {
      setSavingMeta(false);
    }
  };

  const openBuilder = async (questionnaireId: string) => {
    const [qRes, bankRes] = await Promise.all([
      authFetch(`/api/recruitment/questionnaires/${questionnaireId}`),
      authFetch('/api/recruitment/question-bank?isActive=true'),
    ]);
    if (qRes.ok) {
      const qData = await qRes.json();
      setBuilderQ(qData);
      setBuilderQuestions(qData.questions || []);
      setSelectedBankIds([]);
    }
    if (bankRes.ok) {
      const bankData = await bankRes.json();
      setBankItems(Array.isArray(bankData) ? bankData : []);
    }
  };

  const openPreview = async (questionnaireId: string) => {
    const res = await authFetch(`/api/recruitment/questionnaires/${questionnaireId}`);
    if (res.ok) {
      setPreviewQ(await res.json());
    }
  };

  const handleAddFromBank = async () => {
    if (!builderQ || selectedBankIds.length === 0) return;
    const res = await authFetch(`/api/recruitment/questionnaires/${builderQ.id}/questions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ questionBankIds: selectedBankIds }),
    });
    if (res.ok) {
      const data = await res.json();
      setBuilderQuestions(data.questions || []);
      setBuilderQ((prev) => (prev ? { ...prev, totalQuestions: data.totalQuestions, totalMarks: data.totalMarks } : prev));
      setSelectedBankIds([]);
      fetchList();
    }
  };

  const handleAddCustomQuestion = async (values: QuestionFormValues) => {
    if (!builderQ) return;
    const res = await authFetch(`/api/recruitment/questionnaires/${builderQ.id}/questions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customQuestion: {
          questionType: values.questionType,
          questionText: values.questionText,
          instructions: values.instructions,
          answerOptionsJson: values.answerOptionsJson,
          correctAnswerJson: values.correctAnswerJson,
          marks: values.defaultMarks,
          allowPartialMarks: values.allowPartialMarks,
          isMandatory: values.isMandatoryDefault,
          attachmentUrl: values.attachmentUrl,
          attachmentName: values.attachmentName,
        },
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setBuilderQuestions(data.questions || []);
      setBuilderQ((prev) => (prev ? { ...prev, totalQuestions: data.totalQuestions, totalMarks: data.totalMarks } : prev));
      fetchList();
    }
  };

  const persistBuilderOrder = async (nextList: RecruitmentQuestionnaireQuestion[]) => {
    if (!builderQ) return;
    setBuilderQuestions(nextList);
    const res = await authFetch(`/api/recruitment/questionnaires/${builderQ.id}/questions/reorder`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: nextList.map((q, idx) => ({
          id: q.id,
          displayOrder: idx + 1,
          isMandatory: q.isMandatory,
          marks: q.marks,
        })),
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setBuilderQ((prev) => (prev ? { ...prev, totalQuestions: data.totalQuestions, totalMarks: data.totalMarks } : prev));
      fetchList();
    }
  };

  const moveQuestion = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= builderQuestions.length) return;
    const copy = [...builderQuestions];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    persistBuilderOrder(copy.map((item, i) => ({ ...item, displayOrder: i + 1 })));
  };

  const removeQuestionFromBuilder = async (questionId: string) => {
    if (!builderQ) return;
    const res = await authFetch(`/api/recruitment/questionnaires/${builderQ.id}/questions/${questionId}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      const data = await res.json();
      setBuilderQuestions((prev) => prev.filter((q) => q.id !== questionId));
      setBuilderQ((prev) => (prev ? { ...prev, totalQuestions: data.totalQuestions, totalMarks: data.totalMarks } : prev));
      fetchList();
    }
  };

  const handleClone = async (id: string) => {
    const res = await authFetch(`/api/recruitment/questionnaires/${id}/clone`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    if (res.ok) {
      await fetchList();
      onQuestionnaireChanged?.();
    }
  };

  const handleToggleStatus = async (q: RecruitmentQuestionnaire, nextStatus: QuestionnaireStatus) => {
    const res = await authFetch(`/api/recruitment/questionnaires/${q.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      await fetchList();
      onQuestionnaireChanged?.();
    }
  };

  const visible = questionnaires.filter((q) => {
    if (!search.trim()) return true;
    const s = search.toLowerCase();
    return (
      q.title.toLowerCase().includes(s) ||
      q.questionnaireCode.toLowerCase().includes(s) ||
      (q.positionTitle || '').toLowerCase().includes(s) ||
      q.categoryName.toLowerCase().includes(s)
    );
  });

  const existingBankIdSet = new Set(builderQuestions.map((q) => q.questionBankId).filter(Boolean));
  const filteredBank = bankItems.filter((b) => {
    if (!bankSearch.trim()) return true;
    const s = bankSearch.toLowerCase();
    return b.questionText.toLowerCase().includes(s) || b.categoryName.toLowerCase().includes(s);
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <FileText className="w-4 h-4 text-indigo-600" />
            <span>Position & Vacancy Assessment Questionnaires</span>
          </h4>
          <p className="text-xs text-slate-500">
            Create multiple questionnaires per job position (e.g., Technical, Aptitude, Case Study), compose ordered questions, and publish for assignment.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-2xs"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Create Questionnaire</span>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white p-3 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search questionnaire title, code, position..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
          />
        </div>
        <select
          value={filterPositionId}
          onChange={(e) => setFilterPositionId(e.target.value)}
          className="border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50"
        >
          <option value="ALL">All Job Positions</option>
          {positions.map((p) => (
            <option key={p.id} value={p.id}>
              {p.positionTitle}
            </option>
          ))}
        </select>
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
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50"
        >
          <option value="ALL">All Statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="PUBLISHED">Published</option>
          <option value="CLOSED">Closed</option>
          <option value="ARCHIVED">Archived</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold">
              <tr>
                <th className="py-2.5 px-4">Code & Title</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3">Position / Vacancy</th>
                <th className="py-2.5 px-3 text-center">Qs / Marks</th>
                <th className="py-2.5 px-3 text-center">Pass %</th>
                <th className="py-2.5 px-3 text-center">Timing / Attempts</th>
                <th className="py-2.5 px-3 text-center">Status</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    Loading Questionnaires...
                  </td>
                </tr>
              ) : visible.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No questionnaires created yet. Create a position test questionnaire to get started.
                  </td>
                </tr>
              ) : (
                visible.map((q) => (
                  <tr key={q.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-mono text-[11px] font-bold text-indigo-700">{q.questionnaireCode}</div>
                      <div className="font-semibold text-slate-900">{q.title}</div>
                      <div className="text-[11px] text-slate-400">{q.companyName}</div>
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium text-[11px]">
                        {q.categoryName}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-slate-800">{q.positionTitle || 'Reusable / Any Position'}</div>
                      {q.vacancyTitle && <div className="text-[11px] text-indigo-600">{q.vacancyTitle}</div>}
                    </td>
                    <td className="py-3 px-3 text-center font-mono tabular-nums">
                      <span className="font-bold text-slate-900">{q.totalQuestions} Qs</span>
                      <div className="text-[11px] text-slate-500">{q.totalMarks} marks</div>
                    </td>
                    <td className="py-3 px-3 text-center font-mono font-bold tabular-nums text-indigo-700">
                      {q.passingPercentage}%
                    </td>
                    <td className="py-3 px-3 text-center text-[11px] text-slate-600">
                      <div className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-slate-400" />
                        <span>
                          {q.enforceTimeLimit && q.actualTimeLimitMinutes
                            ? `${q.actualTimeLimitMinutes}m strict`
                            : `${q.estimatedDurationMinutes}m est.`}
                        </span>
                      </div>
                      <div className="text-slate-400">Max {q.maxAttempts} attempt(s)</div>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                          q.status === 'PUBLISHED'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : q.status === 'DRAFT'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {formatStatusLabel(q.status)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openBuilder(q.id)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold text-[11px] mr-1"
                        title="Manage Questions"
                      >
                        <ListChecks className="w-3.5 h-3.5" />
                        <span>Questions</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openPreview(q.id)}
                        className="p-1.5 text-slate-500 hover:text-indigo-600 rounded hover:bg-slate-100"
                        title="Preview Questionnaire"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditMeta(q)}
                        className="p-1.5 text-slate-500 hover:text-indigo-600 rounded hover:bg-slate-100"
                        title="Edit Metadata"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleClone(q.id)}
                        className="p-1.5 text-slate-500 hover:text-indigo-600 rounded hover:bg-slate-100"
                        title="Duplicate / Clone"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      {q.status !== 'PUBLISHED' ? (
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(q, 'PUBLISHED')}
                          className="ml-1 px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[11px]"
                        >
                          Publish
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(q, 'CLOSED')}
                          className="ml-1 px-2 py-1 rounded border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold text-[11px]"
                        >
                          Close
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Questionnaire Metadata Modal */}
      <Modal
        isOpen={isMetaModalOpen}
        onClose={() => setIsMetaModalOpen(false)}
        title={editingMetaId ? 'Edit Questionnaire Configuration' : 'Create Assessment Questionnaire'}
        maxWidth="2xl"
      >
        <form onSubmit={handleSaveMeta} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Questionnaire Title *</label>
              <input
                type="text"
                required
                placeholder="e.g., Production Manager Technical Test"
                value={metaForm.title}
                onChange={(e) => setMetaForm({ ...metaForm, title: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Assessment Category *</label>
              <select
                value={metaForm.categoryName}
                onChange={(e) => {
                  const cat = categories.find((c) => c.categoryName === e.target.value);
                  setMetaForm({ ...metaForm, categoryName: e.target.value, categoryId: cat?.id || '' });
                }}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              >
                {categories.filter((c) => c.isActive).map((c) => (
                  <option key={c.id} value={c.categoryName}>
                    {c.categoryName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Company *</label>
              <select
                required
                value={metaForm.companyId}
                onChange={(e) => setMetaForm({ ...metaForm, companyId: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50"
              >
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.companyName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Department</label>
              <select
                value={metaForm.departmentId}
                onChange={(e) => setMetaForm({ ...metaForm, departmentId: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50"
              >
                <option value="">All Departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.departmentName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Job Position</label>
              <select
                value={metaForm.positionId}
                onChange={(e) => setMetaForm({ ...metaForm, positionId: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50"
              >
                <option value="">Reusable / Any Position</option>
                {positions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.positionTitle}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Related Vacancy (Opt.)</label>
              <select
                value={metaForm.vacancyId}
                onChange={(e) => setMetaForm({ ...metaForm, vacancyId: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50"
              >
                <option value="">Any Vacancy</option>
                {vacancies.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.vacancyCode} - {v.vacancyTitle}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Passing % *</label>
              <input
                type="number"
                min="1"
                max="100"
                required
                value={metaForm.passingPercentage}
                onChange={(e) => setMetaForm({ ...metaForm, passingPercentage: Number(e.target.value) })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Est. Duration (Min)</label>
              <input
                type="number"
                min="1"
                value={metaForm.estimatedDurationMinutes}
                onChange={(e) => setMetaForm({ ...metaForm, estimatedDurationMinutes: Number(e.target.value) })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Enforced Limit (Min)</label>
              <input
                type="number"
                min="1"
                disabled={!metaForm.enforceTimeLimit}
                value={metaForm.actualTimeLimitMinutes}
                onChange={(e) => setMetaForm({ ...metaForm, actualTimeLimitMinutes: Number(e.target.value) })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 font-mono disabled:opacity-50"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Max Attempts</label>
              <input
                type="number"
                min="1"
                max="10"
                value={metaForm.maxAttempts}
                onChange={(e) => setMetaForm({ ...metaForm, maxAttempts: Number(e.target.value) })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Available From</label>
              <input
                type="datetime-local"
                value={metaForm.availableFrom}
                onChange={(e) => setMetaForm({ ...metaForm, availableFrom: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Submission Deadline</label>
              <input
                type="datetime-local"
                value={metaForm.submissionDeadline}
                onChange={(e) => setMetaForm({ ...metaForm, submissionDeadline: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Status</label>
              <select
                value={metaForm.status}
                onChange={(e) => setMetaForm({ ...metaForm, status: e.target.value as QuestionnaireStatus })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50"
              >
                <option value="DRAFT">Draft</option>
                <option value="PUBLISHED">Published</option>
                <option value="CLOSED">Closed</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Candidate Instructions</label>
            <textarea
              rows={2}
              value={metaForm.instructions}
              onChange={(e) => setMetaForm({ ...metaForm, instructions: e.target.value })}
              className="w-full border border-slate-200 rounded-lg p-2 bg-slate-50 focus:bg-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-slate-700 font-medium">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={metaForm.enforceTimeLimit}
                onChange={(e) => setMetaForm({ ...metaForm, enforceTimeLimit: e.target.checked })}
              />
              <span>Enforce countdown timer & auto-submit on expiry</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={metaForm.allowSaveResume}
                onChange={(e) => setMetaForm({ ...metaForm, allowSaveResume: e.target.checked })}
              />
              <span>Allow candidate Save & Resume draft progress</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={metaForm.allowReviewBeforeSubmit}
                onChange={(e) => setMetaForm({ ...metaForm, allowReviewBeforeSubmit: e.target.checked })}
              />
              <span>Show answer review summary before final submission</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={metaForm.showResultsToCandidate}
                onChange={(e) => setMetaForm({ ...metaForm, showResultsToCandidate: e.target.checked })}
              />
              <span>Automatically reveal auto-evaluated result after submission</span>
            </label>
          </div>

          <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsMetaModalOpen(false)}
              className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingMeta}
              className="px-5 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-semibold"
            >
              {savingMeta ? 'Saving...' : editingMetaId ? 'Save Changes' : 'Save & Compose Questions'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Questionnaire Question Builder Modal */}
      <Modal
        isOpen={Boolean(builderQ)}
        onClose={() => setBuilderQ(null)}
        title={builderQ ? `Compose Questions: ${builderQ.title}` : 'Questionnaire Builder'}
        maxWidth="4xl"
      >
        {builderQ && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-slate-900 text-white">
              <div>
                <div className="font-mono text-[11px] text-indigo-300">{builderQ.questionnaireCode}</div>
                <div className="font-bold text-sm">{builderQ.title}</div>
              </div>
              <div className="flex items-center gap-4 font-mono tabular-nums">
                <div>
                  <span className="text-[10px] uppercase text-slate-400 block">Questions</span>
                  <span className="font-bold text-base">{builderQuestions.length}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-slate-400 block">Total Marks</span>
                  <span className="font-bold text-base text-emerald-400">{builderQ.totalMarks}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-slate-400 block">Passing %</span>
                  <span className="font-bold text-base text-indigo-300">{builderQ.passingPercentage}%</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left: Question Bank Picker */}
              <div className="lg:col-span-5 border border-slate-200 rounded-xl p-3 bg-slate-50 space-y-2.5 flex flex-col max-h-[500px]">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">Add from Question Bank</span>
                  <button
                    type="button"
                    onClick={() => setIsCustomQuestionOpen(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white border border-indigo-200 text-indigo-700 font-semibold hover:bg-indigo-50"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Custom Question</span>
                  </button>
                </div>
                <input
                  type="text"
                  placeholder="Filter bank questions..."
                  value={bankSearch}
                  onChange={(e) => setBankSearch(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white"
                />
                <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
                  {filteredBank.map((item) => {
                    const alreadyAdded = existingBankIdSet.has(item.id);
                    const checked = selectedBankIds.includes(item.id);
                    return (
                      <label
                        key={item.id}
                        className={`block p-2.5 rounded-lg border transition-colors cursor-pointer ${
                          checked ? 'border-indigo-400 bg-indigo-50' : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedBankIds((prev) =>
                                prev.includes(item.id) ? prev.filter((x) => x !== item.id) : [...prev, item.id]
                              )
                            }
                            className="mt-0.5 rounded border-slate-300 text-indigo-600"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="font-semibold text-slate-900 line-clamp-2">{item.questionText}</p>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px] text-slate-500">
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 font-semibold">
                                {QUESTION_TYPE_LABELS[item.questionType]}
                              </span>
                              <span>{item.defaultMarks} marks</span>
                              {alreadyAdded && <span className="text-emerald-700 font-semibold">• In Test</span>}
                            </div>
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
                <button
                  type="button"
                  disabled={selectedBankIds.length === 0}
                  onClick={handleAddFromBank}
                  className="w-full py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold disabled:opacity-50"
                >
                  Add {selectedBankIds.length || ''} Selected Question(s)
                </button>
              </div>

              {/* Right: Ordered Questionnaire Items */}
              <div className="lg:col-span-7 border border-slate-200 rounded-xl p-3 bg-white space-y-2.5 max-h-[500px] overflow-y-auto">
                <div className="font-bold text-slate-800">Ordered Questionnaire Sequence</div>
                {builderQuestions.length === 0 ? (
                  <div className="py-12 text-center text-slate-400">
                    No questions added yet. Select items from the Question Bank or create a custom question.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {builderQuestions.map((qq, idx) => (
                      <div key={qq.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2">
                            <span className="w-6 h-6 rounded-md bg-indigo-600 text-white font-mono font-bold flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <div>
                              <p className="font-semibold text-slate-900">{qq.questionText}</p>
                              <span className="text-[10px] text-slate-500 font-medium">
                                {QUESTION_TYPE_LABELS[qq.questionType]}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveQuestion(idx, -1)}
                              className="p-1 rounded border border-slate-200 bg-white disabled:opacity-40"
                              title="Move Up"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === builderQuestions.length - 1}
                              onClick={() => moveQuestion(idx, 1)}
                              className="p-1 rounded border border-slate-200 bg-white disabled:opacity-40"
                              title="Move Down"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeQuestionFromBuilder(qq.id)}
                              className="p-1 rounded border border-red-200 bg-white text-red-600"
                              title="Remove"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-4 pl-8 pt-1 border-t border-slate-200/70">
                          <label className="flex items-center gap-1.5 font-semibold text-slate-700">
                            <span>Marks:</span>
                            <input
                              type="number"
                              min="0.5"
                              step="0.5"
                              value={qq.marks}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                const next = builderQuestions.map((item) =>
                                  item.id === qq.id ? { ...item, marks: val } : item
                                );
                                persistBuilderOrder(next);
                              }}
                              className="w-16 border border-slate-200 rounded px-1.5 py-0.5 bg-white font-mono"
                            />
                          </label>
                          <label className="flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={qq.isMandatory}
                              onChange={(e) => {
                                const next = builderQuestions.map((item) =>
                                  item.id === qq.id ? { ...item, isMandatory: e.target.checked } : item
                                );
                                persistBuilderOrder(next);
                              }}
                            />
                            <span>Mandatory</span>
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Custom Question Modal */}
      <QuestionFormModal
        isOpen={isCustomQuestionOpen}
        onClose={() => setIsCustomQuestionOpen(false)}
        onSave={handleAddCustomQuestion}
        initialValues={{ categoryName: builderQ?.categoryName || 'Technical Test' }}
        categories={categories}
        departments={departments}
        title="Add Custom Question to Questionnaire"
        marksLabel="Marks *"
      />

      {/* Preview Modal */}
      <Modal
        isOpen={Boolean(previewQ)}
        onClose={() => setPreviewQ(null)}
        title={previewQ ? `Preview: ${previewQ.title}` : 'Questionnaire Preview'}
        maxWidth="3xl"
      >
        {previewQ && (
          <div className="space-y-4 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-bold text-slate-900">{previewQ.title}</div>
                <div className="text-slate-500">
                  {previewQ.categoryName} • {previewQ.positionTitle || 'General'}
                </div>
              </div>
              <div className="font-mono text-slate-700 font-semibold">
                {previewQ.totalQuestions} Questions • {previewQ.totalMarks} Marks • Pass {previewQ.passingPercentage}%
              </div>
            </div>
            {previewQ.instructions && (
              <div className="p-3 rounded-lg bg-indigo-50/50 border border-indigo-100 text-slate-700">
                <strong>Instructions:</strong> {previewQ.instructions}
              </div>
            )}
            <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
              {(previewQ.questions || []).map((q, idx) => (
                <div key={q.id} className="p-3 rounded-lg border border-slate-200 bg-white space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-indigo-700">
                      Q{idx + 1}. {q.isMandatory && <span className="text-red-500">*</span>}
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-slate-500">
                      {QUESTION_TYPE_LABELS[q.questionType]} • {q.marks} Marks
                    </span>
                  </div>
                  <p className="font-semibold text-slate-900">{q.questionText}</p>
                  {q.answerOptionsJson?.options && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                      {q.answerOptionsJson.options.map((opt) => (
                        <div key={opt.id} className="px-2.5 py-1.5 rounded bg-slate-50 border border-slate-200 text-slate-700">
                          <span className="font-mono font-bold mr-1.5">{opt.id}.</span>
                          {opt.text}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
