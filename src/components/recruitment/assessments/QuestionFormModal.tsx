import React, { useState, useEffect } from 'react';
import { Modal } from '../../common/Modal.tsx';
import { useAuth } from '../../../context/AuthContext.tsx';
import {
  QuestionAnswerOptionsConfig,
  QuestionDifficultyLevel,
  QuestionOptionItem,
  RecruitmentAssessmentCategory,
  RecruitmentQuestionType,
} from '../../../types/recruitment.ts';
import { QUESTION_TYPE_LABELS } from '../../../utils/assessmentScoring.ts';
import { Plus, Trash2, Upload, Image as ImageIcon, CheckCircle2 } from 'lucide-react';

export interface QuestionFormValues {
  id?: string;
  companyId?: string | null;
  categoryId?: string | null;
  categoryName: string;
  departmentId?: string | null;
  jobFunction: string;
  difficultyLevel: QuestionDifficultyLevel;
  questionType: RecruitmentQuestionType;
  questionText: string;
  instructions: string;
  answerOptionsJson: QuestionAnswerOptionsConfig;
  correctAnswerJson: any;
  defaultMarks: number;
  allowPartialMarks: boolean;
  isMandatoryDefault: boolean;
  attachmentUrl: string;
  attachmentName: string;
  isActive: boolean;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSave: (values: QuestionFormValues) => Promise<void>;
  initialValues?: Partial<QuestionFormValues> | null;
  categories: RecruitmentAssessmentCategory[];
  departments: Array<{ id: string; departmentName: string }>;
  title?: string;
  marksLabel?: string;
}

const DEFAULT_OPTIONS: QuestionOptionItem[] = [
  { id: 'A', label: 'A', text: '' },
  { id: 'B', label: 'B', text: '' },
  { id: 'C', label: 'C', text: '' },
  { id: 'D', label: 'D', text: '' },
];

export const QuestionFormModal: React.FC<Props> = ({
  isOpen,
  onClose,
  onSave,
  initialValues,
  categories,
  departments,
  title = 'Question Builder',
  marksLabel = 'Default Marks *',
}) => {
  const { authFetch } = useAuth();
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  const [form, setForm] = useState<QuestionFormValues>({
    categoryId: null,
    categoryName: 'Technical Test',
    departmentId: null,
    jobFunction: '',
    difficultyLevel: 'MEDIUM',
    questionType: 'MCQ_SINGLE',
    questionText: '',
    instructions: '',
    answerOptionsJson: { options: DEFAULT_OPTIONS },
    correctAnswerJson: 'A',
    defaultMarks: 2,
    allowPartialMarks: false,
    isMandatoryDefault: true,
    attachmentUrl: '',
    attachmentName: '',
    isActive: true,
  });

  useEffect(() => {
    if (!isOpen) return;
    const qt = (initialValues?.questionType || 'MCQ_SINGLE') as RecruitmentQuestionType;
    const opts = initialValues?.answerOptionsJson?.options?.length
      ? initialValues.answerOptionsJson.options
      : DEFAULT_OPTIONS;

    let defaultCorrect = initialValues?.correctAnswerJson;
    if (defaultCorrect === undefined) {
      if (qt === 'MCQ_SINGLE') defaultCorrect = opts[0]?.id || 'A';
      else if (qt === 'MCQ_MULTIPLE') defaultCorrect = [];
      else if (qt === 'TRUE_FALSE') defaultCorrect = 'true';
      else if (qt === 'YES_NO') defaultCorrect = 'yes';
      else defaultCorrect = null;
    }

    setForm({
      id: initialValues?.id,
      companyId: initialValues?.companyId ?? null,
      categoryId: initialValues?.categoryId ?? null,
      categoryName: initialValues?.categoryName || categories[0]?.categoryName || 'Technical Test',
      departmentId: initialValues?.departmentId ?? null,
      jobFunction: initialValues?.jobFunction || '',
      difficultyLevel: initialValues?.difficultyLevel || 'MEDIUM',
      questionType: qt,
      questionText: initialValues?.questionText || '',
      instructions: initialValues?.instructions || '',
      answerOptionsJson: {
        ...(initialValues?.answerOptionsJson || {}),
        options: opts,
        scaleMin: initialValues?.answerOptionsJson?.scaleMin ?? 1,
        scaleMax: initialValues?.answerOptionsJson?.scaleMax ?? 5,
        scaleMinLabel: initialValues?.answerOptionsJson?.scaleMinLabel ?? 'Poor',
        scaleMaxLabel: initialValues?.answerOptionsJson?.scaleMaxLabel ?? 'Excellent',
        numericalTolerance: initialValues?.answerOptionsJson?.numericalTolerance ?? 0,
        numericalUnit: initialValues?.answerOptionsJson?.numericalUnit ?? '',
        acceptedFileExtensions: initialValues?.answerOptionsJson?.acceptedFileExtensions ?? ['.pdf', '.docx', '.xlsx', '.zip'],
        codeLanguage: initialValues?.answerOptionsJson?.codeLanguage ?? 'General / Pseudocode',
        starterCode: initialValues?.answerOptionsJson?.starterCode ?? '',
      },
      correctAnswerJson: defaultCorrect,
      defaultMarks: Number(initialValues?.defaultMarks ?? 2),
      allowPartialMarks: Boolean(initialValues?.allowPartialMarks),
      isMandatoryDefault: initialValues?.isMandatoryDefault ?? true,
      attachmentUrl: initialValues?.attachmentUrl || '',
      attachmentName: initialValues?.attachmentName || '',
      isActive: initialValues?.isActive ?? true,
    });
  }, [isOpen, initialValues, categories]);

  const handleTypeChange = (nextType: RecruitmentQuestionType) => {
    let nextCorrect: any = null;
    if (nextType === 'MCQ_SINGLE') nextCorrect = form.answerOptionsJson.options?.[0]?.id || 'A';
    else if (nextType === 'MCQ_MULTIPLE') nextCorrect = [];
    else if (nextType === 'TRUE_FALSE') nextCorrect = 'true';
    else if (nextType === 'YES_NO') nextCorrect = 'yes';
    else if (nextType === 'NUMERICAL') nextCorrect = '';

    setForm((prev) => ({
      ...prev,
      questionType: nextType,
      correctAnswerJson: nextCorrect,
      answerOptionsJson: {
        ...prev.answerOptionsJson,
        options:
          prev.answerOptionsJson.options && prev.answerOptionsJson.options.length > 0
            ? prev.answerOptionsJson.options
            : DEFAULT_OPTIONS,
      },
    }));
  };

  const handleOptionTextChange = (idx: number, text: string) => {
    const next = [...(form.answerOptionsJson.options || [])];
    next[idx] = { ...next[idx], text };
    setForm((prev) => ({
      ...prev,
      answerOptionsJson: { ...prev.answerOptionsJson, options: next },
    }));
  };

  const addOption = () => {
    const current = form.answerOptionsJson.options || [];
    const nextLetter = String.fromCharCode(65 + current.length);
    setForm((prev) => ({
      ...prev,
      answerOptionsJson: {
        ...prev.answerOptionsJson,
        options: [...current, { id: nextLetter, label: nextLetter, text: '' }],
      },
    }));
  };

  const removeOption = (idx: number) => {
    const current = form.answerOptionsJson.options || [];
    if (current.length <= 2) return;
    const removedId = current[idx].id;
    const next = current.filter((_, i) => i !== idx);
    let nextCorrect = form.correctAnswerJson;
    if (Array.isArray(nextCorrect)) {
      nextCorrect = nextCorrect.filter((v) => v !== removedId);
    } else if (nextCorrect === removedId) {
      nextCorrect = next[0]?.id || '';
    }
    setForm((prev) => ({
      ...prev,
      answerOptionsJson: { ...prev.answerOptionsJson, options: next },
      correctAnswerJson: nextCorrect,
    }));
  };

  const toggleMultipleCorrect = (optId: string) => {
    const arr = Array.isArray(form.correctAnswerJson) ? [...form.correctAnswerJson] : [];
    const exists = arr.includes(optId);
    const next = exists ? arr.filter((x) => x !== optId) : [...arr, optId];
    setForm((prev) => ({ ...prev, correctAnswerJson: next }));
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploadingImage(true);
      const reader = new FileReader();
      reader.onload = async () => {
        const res = await authFetch('/api/attachments/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName: file.name,
            fileData: reader.result,
            fileType: file.type,
            module: 'recruitment_questions',
          }),
        });
        if (res.ok) {
          const data = await res.json();
          setForm((prev) => ({
            ...prev,
            attachmentUrl: data.fileUrl,
            attachmentName: data.originalName || file.name,
          }));
        } else {
          const err = await res.json().catch(() => ({}));
          alert(err.error || 'Failed to upload image/attachment');
        }
        setUploadingImage(false);
      };
      reader.readAsDataURL(file);
    } catch {
      setUploadingImage(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.questionText.trim()) {
      alert('Question text is required.');
      return;
    }

    const cleanedOptions = (form.answerOptionsJson.options || []).filter((o) => o.text.trim().length > 0);
    if (
      (form.questionType === 'MCQ_SINGLE' || form.questionType === 'MCQ_MULTIPLE') &&
      cleanedOptions.length < 2
    ) {
      alert('Please provide at least 2 answer options.');
      return;
    }

    if (form.questionType === 'MCQ_MULTIPLE' && (!Array.isArray(form.correctAnswerJson) || form.correctAnswerJson.length === 0)) {
      alert('Select at least one correct option for Multiple Choice – Multiple Answers.');
      return;
    }

    try {
      setSaving(true);
      await onSave({
        ...form,
        answerOptionsJson: {
          ...form.answerOptionsJson,
          options:
            form.questionType === 'MCQ_SINGLE' ||
            form.questionType === 'MCQ_MULTIPLE' ||
            form.questionType === 'IMAGE_BASED'
              ? cleanedOptions
              : undefined,
        },
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const showOptionsEditor =
    form.questionType === 'MCQ_SINGLE' ||
    form.questionType === 'MCQ_MULTIPLE' ||
    form.questionType === 'IMAGE_BASED';

  const isSubjectiveType =
    form.questionType === 'SHORT_ANSWER' ||
    form.questionType === 'DESCRIPTIVE' ||
    form.questionType === 'FILE_UPLOAD' ||
    form.questionType === 'CODING_TECHNICAL' ||
    form.questionType === 'CASE_STUDY';

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} maxWidth="2xl">
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Question Type *</label>
            <select
              value={form.questionType}
              onChange={(e) => handleTypeChange(e.target.value as RecruitmentQuestionType)}
              className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
            >
              {(Object.keys(QUESTION_TYPE_LABELS) as RecruitmentQuestionType[]).map((qt) => (
                <option key={qt} value={qt}>
                  {QUESTION_TYPE_LABELS[qt]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Assessment Category *</label>
            <select
              value={form.categoryName}
              onChange={(e) => {
                const cat = categories.find((c) => c.categoryName === e.target.value);
                setForm({ ...form, categoryName: e.target.value, categoryId: cat?.id || null });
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
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Difficulty Level</label>
            <select
              value={form.difficultyLevel}
              onChange={(e) => setForm({ ...form, difficultyLevel: e.target.value as QuestionDifficultyLevel })}
              className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
            >
              <option value="EASY">Easy</option>
              <option value="MEDIUM">Medium</option>
              <option value="HARD">Hard</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Department</label>
            <select
              value={form.departmentId || ''}
              onChange={(e) => setForm({ ...form, departmentId: e.target.value || null })}
              className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
            >
              <option value="">All / Cross-Functional</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.departmentName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Job Function / Skill Area</label>
            <input
              type="text"
              placeholder="e.g., Production Planning, React, IFRS"
              value={form.jobFunction}
              onChange={(e) => setForm({ ...form, jobFunction: e.target.value })}
              className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">{marksLabel}</label>
            <input
              type="number"
              min="0.5"
              step="0.5"
              required
              value={form.defaultMarks}
              onChange={(e) => setForm({ ...form, defaultMarks: Number(e.target.value) })}
              className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white font-mono"
            />
          </div>
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">Question Prompt / Text *</label>
          <textarea
            rows={3}
            required
            placeholder="Enter the question text or case prompt clearly..."
            value={form.questionText}
            onChange={(e) => setForm({ ...form, questionText: e.target.value })}
            className="w-full border border-slate-200 rounded-lg p-2.5 bg-slate-50 focus:bg-white"
          />
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">Candidate Instructions (Optional)</label>
          <input
            type="text"
            placeholder="Formatting guidance, assumptions, word limits, etc."
            value={form.instructions}
            onChange={(e) => setForm({ ...form, instructions: e.target.value })}
            className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
          />
        </div>

        {/* Supporting Image / Attachment */}
        <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-700 flex items-center gap-1.5">
              <ImageIcon className="w-3.5 h-3.5 text-indigo-600" />
              <span>Supporting Attachment / Image {form.questionType === 'IMAGE_BASED' ? '(Recommended)' : '(Optional)'}</span>
            </span>
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>{uploadingImage ? 'Uploading...' : 'Upload File'}</span>
              <input type="file" className="hidden" accept="image/*,.pdf,.doc,.docx" onChange={handleUploadImage} />
            </label>
          </div>
          {form.attachmentUrl && (
            <div className="flex items-center justify-between text-[11px] bg-white px-2.5 py-1.5 rounded border border-slate-200">
              <span className="truncate font-medium text-indigo-700">{form.attachmentName || form.attachmentUrl}</span>
              <button
                type="button"
                onClick={() => setForm({ ...form, attachmentUrl: '', attachmentName: '' })}
                className="text-red-600 hover:underline font-semibold ml-2"
              >
                Remove
              </button>
            </div>
          )}
        </div>

        {/* Type-specific Answer & Key Editors */}
        {showOptionsEditor && (
          <div className="p-3.5 rounded-xl border border-indigo-100 bg-indigo-50/40 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-800">
                {form.questionType === 'IMAGE_BASED'
                  ? 'Answer Options (Leave blank for subjective image response)'
                  : 'Answer Options & Answer Key (Stored securely for HR evaluation only)'}
              </span>
              <button
                type="button"
                onClick={addOption}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white border border-indigo-200 text-indigo-700 font-semibold hover:bg-indigo-50"
              >
                <Plus className="w-3 h-3" />
                <span>Add Option</span>
              </button>
            </div>
            <div className="space-y-2">
              {(form.answerOptionsJson.options || []).map((opt, idx) => {
                const isSelectedSingle = form.correctAnswerJson === opt.id;
                const isSelectedMulti = Array.isArray(form.correctAnswerJson) && form.correctAnswerJson.includes(opt.id);
                return (
                  <div key={opt.id} className="flex items-center gap-2">
                    {form.questionType === 'MCQ_MULTIPLE' ? (
                      <input
                        type="checkbox"
                        checked={isSelectedMulti}
                        onChange={() => toggleMultipleCorrect(opt.id)}
                        title="Mark as correct option"
                        className="rounded border-slate-300 text-indigo-600"
                      />
                    ) : (
                      <input
                        type="radio"
                        name="singleCorrectOption"
                        checked={isSelectedSingle}
                        onChange={() => setForm({ ...form, correctAnswerJson: opt.id })}
                        title="Mark as correct option"
                        className="border-slate-300 text-indigo-600"
                      />
                    )}
                    <span className="w-6 text-center font-mono font-bold text-slate-600">{opt.id}</span>
                    <input
                      type="text"
                      placeholder={`Option ${opt.id} text...`}
                      value={opt.text}
                      onChange={(e) => handleOptionTextChange(idx, e.target.value)}
                      className="flex-1 border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => removeOption(idx)}
                      className="p-1 text-slate-400 hover:text-red-600"
                      title="Remove option"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
            {form.questionType === 'MCQ_MULTIPLE' && (
              <label className="flex items-center gap-2 pt-1 text-slate-700 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.allowPartialMarks}
                  onChange={(e) => setForm({ ...form, allowPartialMarks: e.target.checked })}
                  className="rounded border-slate-300 text-indigo-600"
                />
                <span>Allow partial marks for partially correct multi-select answers</span>
              </label>
            )}
          </div>
        )}

        {(form.questionType === 'TRUE_FALSE' || form.questionType === 'YES_NO') && (
          <div className="p-3 rounded-xl border border-indigo-100 bg-indigo-50/40 flex items-center gap-4">
            <span className="font-bold text-slate-800">Correct Answer Key:</span>
            {form.questionType === 'TRUE_FALSE' ? (
              <>
                <label className="flex items-center gap-1.5 font-semibold cursor-pointer">
                  <input
                    type="radio"
                    name="tfKey"
                    checked={form.correctAnswerJson === 'true'}
                    onChange={() => setForm({ ...form, correctAnswerJson: 'true' })}
                  />
                  <span>True</span>
                </label>
                <label className="flex items-center gap-1.5 font-semibold cursor-pointer">
                  <input
                    type="radio"
                    name="tfKey"
                    checked={form.correctAnswerJson === 'false'}
                    onChange={() => setForm({ ...form, correctAnswerJson: 'false' })}
                  />
                  <span>False</span>
                </label>
              </>
            ) : (
              <>
                <label className="flex items-center gap-1.5 font-semibold cursor-pointer">
                  <input
                    type="radio"
                    name="ynKey"
                    checked={form.correctAnswerJson === 'yes'}
                    onChange={() => setForm({ ...form, correctAnswerJson: 'yes' })}
                  />
                  <span>Yes</span>
                </label>
                <label className="flex items-center gap-1.5 font-semibold cursor-pointer">
                  <input
                    type="radio"
                    name="ynKey"
                    checked={form.correctAnswerJson === 'no'}
                    onChange={() => setForm({ ...form, correctAnswerJson: 'no' })}
                  />
                  <span>No</span>
                </label>
              </>
            )}
          </div>
        )}

        {form.questionType === 'NUMERICAL' && (
          <div className="p-3 rounded-xl border border-indigo-100 bg-indigo-50/40 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Exact Numeric Answer *</label>
              <input
                type="number"
                step="any"
                required
                value={form.correctAnswerJson ?? ''}
                onChange={(e) => setForm({ ...form, correctAnswerJson: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Allowed Tolerance (+/-)</label>
              <input
                type="number"
                step="any"
                min="0"
                value={form.answerOptionsJson.numericalTolerance ?? 0}
                onChange={(e) =>
                  setForm({
                    ...form,
                    answerOptionsJson: { ...form.answerOptionsJson, numericalTolerance: Number(e.target.value) },
                  })
                }
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Unit (Optional)</label>
              <input
                type="text"
                placeholder="e.g., %, PKR, kg"
                value={form.answerOptionsJson.numericalUnit || ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    answerOptionsJson: { ...form.answerOptionsJson, numericalUnit: e.target.value },
                  })
                }
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white"
              />
            </div>
          </div>
        )}

        {form.questionType === 'RATING_SCALE' && (
          <div className="p-3 rounded-xl border border-indigo-100 bg-indigo-50/40 grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Scale Min</label>
              <input
                type="number"
                value={form.answerOptionsJson.scaleMin ?? 1}
                onChange={(e) =>
                  setForm({
                    ...form,
                    answerOptionsJson: { ...form.answerOptionsJson, scaleMin: Number(e.target.value) },
                  })
                }
                className="w-full border border-slate-200 rounded-lg px-2 py-1.5 bg-white font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Scale Max</label>
              <input
                type="number"
                value={form.answerOptionsJson.scaleMax ?? 5}
                onChange={(e) =>
                  setForm({
                    ...form,
                    answerOptionsJson: { ...form.answerOptionsJson, scaleMax: Number(e.target.value) },
                  })
                }
                className="w-full border border-slate-200 rounded-lg px-2 py-1.5 bg-white font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Min Label</label>
              <input
                type="text"
                value={form.answerOptionsJson.scaleMinLabel || ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    answerOptionsJson: { ...form.answerOptionsJson, scaleMinLabel: e.target.value },
                  })
                }
                className="w-full border border-slate-200 rounded-lg px-2 py-1.5 bg-white"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Max Label</label>
              <input
                type="text"
                value={form.answerOptionsJson.scaleMaxLabel || ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    answerOptionsJson: { ...form.answerOptionsJson, scaleMaxLabel: e.target.value },
                  })
                }
                className="w-full border border-slate-200 rounded-lg px-2 py-1.5 bg-white"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Target Key (Opt.)</label>
              <input
                type="number"
                placeholder="Blank = manual"
                value={form.correctAnswerJson ?? ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    correctAnswerJson: e.target.value === '' ? null : Number(e.target.value),
                  })
                }
                className="w-full border border-slate-200 rounded-lg px-2 py-1.5 bg-white font-mono"
              />
            </div>
          </div>
        )}

        {form.questionType === 'CODING_TECHNICAL' && (
          <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Language / Technical Domain</label>
              <input
                type="text"
                value={form.answerOptionsJson.codeLanguage || ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    answerOptionsJson: { ...form.answerOptionsJson, codeLanguage: e.target.value },
                  })
                }
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Starter Code / Technical Prompt (Optional)</label>
              <textarea
                rows={2}
                value={form.answerOptionsJson.starterCode || ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    answerOptionsJson: { ...form.answerOptionsJson, starterCode: e.target.value },
                  })
                }
                className="w-full border border-slate-200 rounded-lg p-2 bg-white font-mono text-[11px]"
              />
            </div>
          </div>
        )}

        {isSubjectiveType && (
          <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-amber-600" />
            <span>
              Subjective / Practical responses remain in <strong>Pending Evaluation</strong> after candidate submission until reviewed and graded by an HR/Technical evaluator.
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-5 pt-1">
          <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.isMandatoryDefault}
              onChange={(e) => setForm({ ...form, isMandatoryDefault: e.target.checked })}
              className="rounded border-slate-300 text-indigo-600"
            />
            <span>Mandatory Question</span>
          </label>
          <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
              className="rounded border-slate-300 text-indigo-600"
            />
            <span>Active in Bank</span>
          </label>
        </div>

        <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-semibold"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-semibold shadow-xs disabled:opacity-50"
          >
            {saving ? 'Saving...' : form.id ? 'Update Question' : 'Save Question'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
