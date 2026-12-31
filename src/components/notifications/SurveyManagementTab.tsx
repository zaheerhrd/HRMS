import React, { useState, useEffect } from 'react';
import {
  ClipboardCheck,
  Plus,
  RefreshCw,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  AlertTriangle,
  AlertCircle,
  FileText,
  Calendar,
  Building,
  Users,
  Edit,
  Trash2,
  Eye,
  Download,
  Lock,
  Send,
  X,
  ArrowUp,
  ArrowDown,
  MessageSquare,
  BarChart3,
  Bell,
  Layers,
  ChevronRight,
  Shield,
  Check,
  Star,
  ChevronDown,
  Archive,
  Printer,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import type {
  SurveyCategory,
  SurveyItem,
  SurveyQuestionItem,
  SurveyQuestionInput,
  SurveyQuestionType,
  SurveyStats,
  SurveyStatus,
  SurveyTargetType,
  SurveyAnalyticsResponse,
  SurveyQuestionAnalytics,
} from '../../types/survey.ts';
import { exportTableToPDF } from '../../utils/pdfExport.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const SurveyManagementTab: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompanyId, companies } = useCompany();

  // State
  const [surveys, setSurveys] = useState<SurveyItem[]>([]);
  const [stats, setStats] = useState<SurveyStats>({
    totalSurveys: 0,
    draftCount: 0,
    scheduledCount: 0,
    activeCount: 0,
    closedCount: 0,
    archivedCount: 0,
    totalEligibleParticipants: 0,
    totalResponsesReceived: 0,
    overallParticipationRate: 0,
  });

  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  // Targeting Masters
  const [departmentsList, setDepartmentsList] = useState<any[]>([]);
  const [locationsList, setLocationsList] = useState<any[]>([]);
  const [designationsList, setDesignationsList] = useState<any[]>([]);
  const [employeesList, setEmployeesList] = useState<any[]>([]);

  // Modal State: Create / Edit Survey
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [modalActiveTab, setModalActiveTab] = useState<'details' | 'questions' | 'preview'>('details');
  const [editingSurveyId, setEditingSurveyId] = useState<string | null>(null);

  // Form Fields
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formInstructions, setFormInstructions] = useState('');
  const [formCategory, setFormCategory] = useState<SurveyCategory>('EMPLOYEE_SATISFACTION');
  const [formStartDate, setFormStartDate] = useState('');
  const [formClosingDate, setFormClosingDate] = useState('');
  const [formIsAnonymous, setFormIsAnonymous] = useState(true);
  const [formAllowMultiple, setFormAllowMultiple] = useState(false);
  const [formAllowEditing, setFormAllowEditing] = useState(false);
  const [formShowResults, setFormShowResults] = useState(true);
  const [formIsMandatory, setFormIsMandatory] = useState(false);
  const [formEstimatedMinutes, setFormEstimatedMinutes] = useState(5);

  // Targeting Fields
  const [formTargetType, setFormTargetType] = useState<SurveyTargetType>('ALL');
  const [selectedTargetCompanies, setSelectedTargetCompanies] = useState<string[]>([]);
  const [selectedTargetLocations, setSelectedTargetLocations] = useState<string[]>([]);
  const [selectedTargetDepartments, setSelectedTargetDepartments] = useState<string[]>([]);
  const [selectedTargetDesignations, setSelectedTargetDesignations] = useState<string[]>([]);
  const [selectedTargetEmployees, setSelectedTargetEmployees] = useState<string[]>([]);

  // Question Builder Fields
  const [formQuestions, setFormQuestions] = useState<SurveyQuestionInput[]>([
    {
      questionText: 'How satisfied are you with overall working conditions?',
      questionType: 'RATING_SCALE',
      isRequired: true,
      displayOrder: 1,
      config: { minRating: 1, maxRating: 5, minLabel: 'Very Dissatisfied', maxLabel: 'Very Satisfied' },
    },
    {
      questionText: 'Do you feel supported by your immediate supervisor?',
      questionType: 'YES_NO',
      isRequired: true,
      displayOrder: 2,
      options: ['Yes', 'No'],
    },
    {
      questionText: 'What is one concrete improvement you would like management to prioritize?',
      questionType: 'TEXT_RESPONSE',
      isRequired: false,
      displayOrder: 3,
    },
  ]);

  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Results & Analytics Modal State
  const [selectedSurveyForResults, setSelectedSurveyForResults] = useState<SurveyItem | null>(null);
  const [analyticsData, setAnalyticsData] = useState<SurveyAnalyticsResponse | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);

  // Toast / Status Message
  const [toastMsg, setToastMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 4000);
  };

  // Load masters for targeting
  useEffect(() => {
    const fetchMasters = async () => {
      try {
        const [deptRes, locRes, desRes, empRes] = await Promise.all([
          authFetch('/api/departments'),
          authFetch('/api/locations'),
          authFetch('/api/designations'),
          authFetch('/api/employees?limit=200'),
        ]);
        if (deptRes.ok) setDepartmentsList(await deptRes.json());
        if (locRes.ok) setLocationsList(await locRes.json());
        if (desRes.ok) setDesignationsList(await desRes.json());
        if (empRes.ok) {
          const data = await empRes.json();
          setEmployeesList(data.employees || data || []);
        }
      } catch (err) {
        console.warn('Failed to load masters for targeting:', err);
      }
    };
    fetchMasters();
  }, []);

  // Fetch surveys and stats
  const fetchData = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (selectedCompanyId) params.set('companyId', selectedCompanyId);
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (categoryFilter !== 'ALL') params.set('category', categoryFilter);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());

      const [surveysRes, statsRes] = await Promise.all([
        authFetch(`/api/surveys?${params.toString()}`),
        authFetch(`/api/surveys/stats?${selectedCompanyId ? `companyId=${selectedCompanyId}` : ''}`),
      ]);

      if (surveysRes.ok) {
        const data = await surveysRes.json();
        setSurveys(data.surveys || []);
      }
      if (statsRes.ok) {
        const s = await statsRes.json();
        setStats(s);
      }
    } catch (err) {
      console.error('Failed to load surveys:', err);
      showToast('Failed to load surveys data', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedCompanyId, statusFilter, categoryFilter]);

  // Open Create Modal
  const handleOpenCreateModal = () => {
    setEditingSurveyId(null);
    setFormTitle('');
    setFormDescription('');
    setFormInstructions('');
    setFormCategory('EMPLOYEE_SATISFACTION');

    const now = new Date();
    const close = new Date(Date.now() + 7 * 86400000);
    setFormStartDate(now.toISOString().slice(0, 16));
    setFormClosingDate(close.toISOString().slice(0, 16));

    setFormIsAnonymous(true);
    setFormAllowMultiple(false);
    setFormAllowEditing(false);
    setFormShowResults(true);
    setFormIsMandatory(false);
    setFormEstimatedMinutes(5);

    setFormTargetType('ALL');
    setSelectedTargetCompanies([]);
    setSelectedTargetLocations([]);
    setSelectedTargetDepartments([]);
    setSelectedTargetDesignations([]);
    setSelectedTargetEmployees([]);

    setFormQuestions([
      {
        questionText: 'How satisfied are you with overall working conditions?',
        questionType: 'RATING_SCALE',
        isRequired: true,
        displayOrder: 1,
        config: { minRating: 1, maxRating: 5, minLabel: 'Poor', maxLabel: 'Exceptional' },
      },
      {
        questionText: 'Do you feel supported by your immediate supervisor?',
        questionType: 'YES_NO',
        isRequired: true,
        displayOrder: 2,
        options: ['Yes', 'No'],
      },
      {
        questionText: 'What is one concrete improvement you would like management to prioritize?',
        questionType: 'TEXT_RESPONSE',
        isRequired: false,
        displayOrder: 3,
      },
    ]);

    setFormError(null);
    setModalActiveTab('details');
    setShowCreateModal(true);
  };

  // Open Edit Modal
  const handleOpenEditModal = async (survey: SurveyItem) => {
    try {
      const res = await authFetch(`/api/surveys/${survey.id}`);
      if (!res.ok) throw new Error('Failed to load survey details');
      const data = await res.json();
      const s: SurveyItem = data.survey;

      setEditingSurveyId(s.id);
      setFormTitle(s.title);
      setFormDescription(s.description);
      setFormInstructions(s.instructions || '');
      setFormCategory(s.category);
      setFormStartDate(new Date(s.startDate).toISOString().slice(0, 16));
      setFormClosingDate(new Date(s.closingDate).toISOString().slice(0, 16));
      setFormIsAnonymous(s.isAnonymous);
      setFormAllowMultiple(s.allowMultipleSubmissions);
      setFormAllowEditing(s.allowEditingBeforeClosing);
      setFormShowResults(s.showResultsToParticipants);
      setFormIsMandatory(s.isMandatory);
      setFormEstimatedMinutes(s.estimatedMinutes || 5);

      setFormTargetType(s.targetType);
      setSelectedTargetCompanies(s.targetCompanies || []);
      setSelectedTargetLocations(s.targetLocations || []);
      setSelectedTargetDepartments(s.targetDepartments || []);
      setSelectedTargetDesignations(s.targetDesignations || []);
      setSelectedTargetEmployees(s.targetEmployeeIds || []);

      if (s.questions && s.questions.length > 0) {
        setFormQuestions(
          s.questions.map((q) => ({
            id: q.id,
            questionText: q.questionText,
            questionType: q.questionType,
            description: q.description || undefined,
            isRequired: q.isRequired,
            displayOrder: q.displayOrder,
            config: q.config || undefined,
            options: q.options?.map((opt) => opt.optionText) || [],
          }))
        );
      }

      setFormError(null);
      setModalActiveTab('details');
      setShowCreateModal(true);
    } catch (err: any) {
      showToast(err.message || 'Error opening edit modal', 'error');
    }
  };

  // Save Survey (Draft or Active)
  const handleSaveSurvey = async (targetStatus?: SurveyStatus) => {
    try {
      if (!formTitle.trim()) {
        setFormError('Survey Title is required.');
        setModalActiveTab('details');
        return;
      }
      if (!formStartDate || !formClosingDate) {
        setFormError('Start and Closing dates are required.');
        setModalActiveTab('details');
        return;
      }
      if (new Date(formClosingDate) <= new Date(formStartDate)) {
        setFormError('Closing date must be after the start date.');
        setModalActiveTab('details');
        return;
      }
      if (formQuestions.length === 0) {
        setFormError('At least one survey question is required.');
        setModalActiveTab('questions');
        return;
      }

      // Validate questions
      for (let i = 0; i < formQuestions.length; i++) {
        const q = formQuestions[i];
        if (!q.questionText.trim()) {
          setFormError(`Question #${i + 1} text is required.`);
          setModalActiveTab('questions');
          return;
        }
        if (
          (q.questionType === 'SINGLE_CHOICE' || q.questionType === 'MULTIPLE_CHOICE') &&
          (!q.options || q.options.filter((o) => (typeof o === 'string' ? o.trim() : o.optionText.trim())).length < 2)
        ) {
          setFormError(`Question #${i + 1} requires at least 2 answer options.`);
          setModalActiveTab('questions');
          return;
        }
      }

      setIsSaving(true);
      setFormError(null);

      const payload = {
        companyId: selectedCompanyId || null,
        title: formTitle.trim(),
        description: formDescription.trim(),
        instructions: formInstructions.trim() || null,
        category: formCategory,
        startDate: new Date(formStartDate).toISOString(),
        closingDate: new Date(formClosingDate).toISOString(),
        isAnonymous: formIsAnonymous,
        allowMultipleSubmissions: formAllowMultiple,
        allowEditingBeforeClosing: formAllowEditing,
        showResultsToParticipants: formShowResults,
        isMandatory: formIsMandatory,
        estimatedMinutes: formEstimatedMinutes,
        targetType: formTargetType,
        targetCompanies: selectedTargetCompanies,
        targetLocations: selectedTargetLocations,
        targetDepartments: selectedTargetDepartments,
        targetDesignations: selectedTargetDesignations,
        targetEmployeeIds: selectedTargetEmployees,
        questions: formQuestions,
        status: targetStatus || 'DRAFT',
      };

      const url = editingSurveyId ? `/api/surveys/${editingSurveyId}` : '/api/surveys';
      const method = editingSurveyId ? 'PUT' : 'POST';

      const res = await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to save survey');
      }

      showToast(
        editingSurveyId
          ? 'Survey updated successfully.'
          : targetStatus === 'ACTIVE'
          ? 'Survey published successfully!'
          : 'Draft survey saved successfully.',
        'success'
      );

      setShowCreateModal(false);
      fetchData();
    } catch (err: any) {
      setFormError(err.message || 'Error saving survey');
    } finally {
      setIsSaving(false);
    }
  };

  // Publish Survey
  const handlePublishSurvey = async (surveyId: string) => {
    try {
      const res = await authFetch(`/api/surveys/${surveyId}/publish`, { method: 'POST' });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to publish survey');
      }
      showToast('Survey published and sent to eligible recipients.', 'success');
      fetchData();
    } catch (err: any) {
      showToast(err.message || 'Error publishing survey', 'error');
    }
  };

  // Close Survey
  const handleCloseSurvey = async (surveyId: string) => {
    if (!confirm('Are you sure you want to close this survey? No further responses will be accepted.')) {
      return;
    }
    try {
      const res = await authFetch(`/api/surveys/${surveyId}/close`, { method: 'POST' });
      if (!res.ok) throw new Error('Failed to close survey');
      showToast('Survey closed successfully.', 'success');
      fetchData();
    } catch (err: any) {
      showToast(err.message || 'Error closing survey', 'error');
    }
  };

  // Archive / Delete Survey
  const handleDeleteSurvey = async (survey: SurveyItem) => {
    const isDraft = survey.status === 'DRAFT';
    const msg = isDraft
      ? 'Permanently delete this draft survey?'
      : 'Archive this survey? Historical responses and audit logs will be preserved.';
    if (!confirm(msg)) return;

    try {
      const res = await authFetch(`/api/surveys/${survey.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete/archive survey');
      showToast(isDraft ? 'Draft survey deleted.' : 'Survey archived successfully.', 'success');
      fetchData();
    } catch (err: any) {
      showToast(err.message || 'Error deleting survey', 'error');
    }
  };

  // Remind Pending Participants
  const handleRemindPending = async (surveyId: string) => {
    try {
      const res = await authFetch(`/api/surveys/${surveyId}/remind`, { method: 'POST' });
      if (!res.ok) throw new Error('Failed to send reminders');
      showToast('Participation reminder dispatched to pending participants.', 'success');
    } catch (err: any) {
      showToast(err.message || 'Error sending reminders', 'error');
    }
  };

  // View Analytics & Results
  const handleOpenAnalytics = async (survey: SurveyItem) => {
    setSelectedSurveyForResults(survey);
    setLoadingAnalytics(true);
    try {
      const res = await authFetch(`/api/surveys/${survey.id}/analytics`);
      if (res.ok) {
        const data = await res.json();
        setAnalyticsData(data);
      } else {
        showToast('Failed to load survey analytics', 'error');
      }
    } catch (err) {
      showToast('Error loading analytics', 'error');
    } finally {
      setLoadingAnalytics(false);
    }
  };

  // Export Excel Report
  const handleExportExcel = async (surveyId: string) => {
    try {
      const res = await authFetch(`/api/surveys/${surveyId}/export`);
      if (!res.ok) throw new Error('Failed to export survey');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `survey_report_${surveyId}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      showToast('Excel report downloaded successfully.', 'success');
    } catch (err: any) {
      showToast(err.message || 'Export failed', 'error');
    }
  };

  // Export PDF Report
  const handleExportPDF = () => {
    if (!analyticsData || !selectedSurveyForResults) return;
    const { survey, questionsAnalytics, totalEligible, totalResponses, participationPercentage } = analyticsData;

    const columns = [
      { header: 'Q#', dataKey: 'qNum', width: 25, align: 'center' as const },
      { header: 'Question', dataKey: 'questionText', width: 140 },
      { header: 'Type', dataKey: 'questionType', width: 60 },
      { header: 'Responses', dataKey: 'responses', width: 40, align: 'center' as const },
      { header: 'Results Summary', dataKey: 'metrics', width: 140 },
    ];

    const data = questionsAnalytics.map((qa, idx) => {
      let metrics = '';
      if (qa.optionsBreakdown) {
        metrics = qa.optionsBreakdown.map((o) => `${o.optionText}: ${o.count} (${o.percentage}%)`).join('; ');
      } else if (qa.ratingDistribution) {
        metrics = `Avg: ${qa.averageRating || 0}/5. Distribution: ` +
          qa.ratingDistribution.map((r) => `★${r.rating}: ${r.count}`).join(', ');
      } else if (qa.textResponses) {
        metrics = `${qa.textResponses.length} written responses received.`;
      }

      return {
        qNum: idx + 1,
        questionText: qa.questionText,
        questionType: qa.questionType.replace(/_/g, ' '),
        responses: qa.totalAnswers,
        metrics,
      };
    });

    exportTableToPDF({
      title: 'HRMS Employee Survey Analytical Report',
      subtitle: survey.title,
      moduleName: 'Communication & Feedback Hub',
      confidentialityLabel: survey.isAnonymous ? 'STRICTLY CONFIDENTIAL / ANONYMOUS' : 'OFFICIAL / RESTRICTED',
      summaryCards: [
        { label: 'Category', value: survey.category.replace(/_/g, ' ') },
        { label: 'Total Eligible', value: totalEligible },
        { label: 'Responses', value: totalResponses },
        { label: 'Turnout Rate', value: `${participationPercentage}%`, highlight: true },
      ],
      columns,
      data,
      filename: `Survey_Report_${survey.id.slice(0, 8)}.pdf`,
    });
  };

  // Question Builder Helpers
  const addQuestion = (type: SurveyQuestionType) => {
    const newQ: SurveyQuestionInput = {
      questionText: '',
      questionType: type,
      isRequired: true,
      displayOrder: formQuestions.length + 1,
      options:
        type === 'YES_NO'
          ? ['Yes', 'No']
          : type === 'AGREEMENT_SCALE'
          ? ['Strongly Agree', 'Agree', 'Neutral', 'Disagree', 'Strongly Disagree']
          : type === 'SINGLE_CHOICE' || type === 'MULTIPLE_CHOICE'
          ? ['Option 1', 'Option 2']
          : undefined,
      config:
        type === 'RATING_SCALE'
          ? { minRating: 1, maxRating: 5, minLabel: 'Poor', maxLabel: 'Exceptional' }
          : undefined,
    };
    setFormQuestions([...formQuestions, newQ]);
  };

  const removeQuestion = (idx: number) => {
    setFormQuestions(formQuestions.filter((_, i) => i !== idx));
  };

  const moveQuestion = (idx: number, direction: 'up' | 'down') => {
    if (direction === 'up' && idx === 0) return;
    if (direction === 'down' && idx === formQuestions.length - 1) return;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    const updated = [...formQuestions];
    const temp = updated[idx];
    updated[idx] = updated[targetIdx];
    updated[targetIdx] = temp;
    setFormQuestions(updated);
  };

  const updateQuestion = (idx: number, patch: Partial<SurveyQuestionInput>) => {
    const updated = [...formQuestions];
    updated[idx] = { ...updated[idx], ...patch };
    setFormQuestions(updated);
  };

  const addOptionToQuestion = (qIdx: number) => {
    const updated = [...formQuestions];
    const q = updated[qIdx];
    const opts = (q.options || []).map((o) => (typeof o === 'string' ? o : o.optionText));
    opts.push(`Option ${opts.length + 1}`);
    q.options = opts;
    setFormQuestions(updated);
  };

  const removeOptionFromQuestion = (qIdx: number, optIdx: number) => {
    const updated = [...formQuestions];
    const q = updated[qIdx];
    const opts = (q.options || []).filter((_, i) => i !== optIdx);
    q.options = opts;
    setFormQuestions(updated);
  };

  const updateOptionText = (qIdx: number, optIdx: number, text: string) => {
    const updated = [...formQuestions];
    const q = updated[qIdx];
    const opts = (q.options || []).map((o) => (typeof o === 'string' ? o : o.optionText));
    opts[optIdx] = text;
    q.options = opts;
    setFormQuestions(updated);
  };

  return (
    <div className="space-y-6">
      {/* Toast Alert */}
      {toastMsg && (
        <div
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-xl text-xs font-bold text-white transition-all ${
            toastMsg.type === 'error' ? 'bg-rose-600' : 'bg-emerald-600'
          }`}
        >
          {toastMsg.type === 'error' ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          <span>{toastMsg.text}</span>
        </div>
      )}

      {/* Top Executive KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-slate-500 text-xs font-semibold flex items-center justify-between">
            <span>Total Surveys</span>
            <ClipboardCheck className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-bold text-slate-800 mt-2">{stats.totalSurveys}</div>
          <div className="text-[11px] text-slate-400 font-medium mt-0.5">All time created</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-slate-500 text-xs font-semibold flex items-center justify-between">
            <span>Active</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold text-emerald-600 mt-2">{stats.activeCount}</div>
          <div className="text-[11px] text-emerald-500 font-medium mt-0.5">Accepting answers</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-slate-500 text-xs font-semibold flex items-center justify-between">
            <span>Scheduled</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-amber-600 mt-2">{stats.scheduledCount}</div>
          <div className="text-[11px] text-amber-500 font-medium mt-0.5">Future auto-start</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-slate-500 text-xs font-semibold flex items-center justify-between">
            <span>Drafts</span>
            <FileText className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-bold text-slate-700 mt-2">{stats.draftCount}</div>
          <div className="text-[11px] text-slate-400 font-medium mt-0.5">Unpublished</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-slate-500 text-xs font-semibold flex items-center justify-between">
            <span>Closed / Archived</span>
            <Archive className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-bold text-slate-600 mt-2">
            {stats.closedCount + stats.archivedCount}
          </div>
          <div className="text-[11px] text-slate-400 font-medium mt-0.5">Completed cycles</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-indigo-100 bg-indigo-50/20 shadow-2xs">
          <div className="text-indigo-900 text-xs font-semibold flex items-center justify-between">
            <span>Overall Turnout</span>
            <BarChart3 className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-bold text-indigo-700 mt-2">
            {stats.overallParticipationRate}%
          </div>
          <div className="text-[11px] text-indigo-500 font-medium mt-0.5">
            {stats.totalResponsesReceived} of {stats.totalEligibleParticipants} responses
          </div>
        </div>
      </div>

      {/* Toolbar & Filters */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search surveys..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && fetchData()}
              className="w-full text-xs pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="text-xs py-2 px-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-indigo-500 text-slate-700 font-medium"
            >
              <option value="ALL">All Categories</option>
              <option value="EMPLOYEE_SATISFACTION">Employee Satisfaction</option>
              <option value="WORKPLACE_ENVIRONMENT">Workplace Environment</option>
              <option value="MANAGEMENT_FEEDBACK">Management Feedback</option>
              <option value="SUPERVISOR_HOD_FEEDBACK">Supervisor / HOD Feedback</option>
              <option value="HR_SERVICES_FEEDBACK">HR Services Feedback</option>
              <option value="EMPLOYEE_ENGAGEMENT">Employee Engagement</option>
              <option value="HEALTH_SAFETY">Health & Safety</option>
              <option value="TRAINING_NEEDS">Training Needs Assessment</option>
              <option value="POLICY_FEEDBACK">Policy Feedback</option>
              <option value="WELFARE_FACILITIES">Welfare & Facilities</option>
              <option value="GENERAL_FEEDBACK">General Feedback</option>
              <option value="OTHER">Other</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="text-xs py-2 px-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-indigo-500 text-slate-700 font-medium"
            >
              <option value="ALL">All Statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="SCHEDULED">Scheduled</option>
              <option value="ACTIVE">Active</option>
              <option value="CLOSED">Closed</option>
              <option value="ARCHIVED">Archived</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          <button
            onClick={fetchData}
            disabled={loading}
            className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            onClick={handleOpenCreateModal}
            className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md hover:shadow-lg transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Survey</span>
          </button>
        </div>
      </div>

      {/* Surveys Data Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4">Survey Title & Category</th>
                <th className="py-3 px-3">Target Audience</th>
                <th className="py-3 px-3">Schedule Window</th>
                <th className="py-3 px-3">Mode</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-4">Responses & Turnout</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && surveys.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
                      <span>Loading surveys...</span>
                    </div>
                  </td>
                </tr>
              ) : surveys.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <ClipboardCheck className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                    <span>No surveys found matching the selected criteria.</span>
                  </td>
                </tr>
              ) : (
                surveys.map((survey) => {
                  const eligible = survey.totalEligibleCount || 0;
                  const responses = survey.totalResponsesCount || 0;
                  const pct = survey.participationPercentage || 0;

                  return (
                    <tr key={survey.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900 line-clamp-1">{survey.title}</div>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200/50">
                            {formatStatusLabel(survey.category)}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {survey.questionsCount || 0} questions
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700">
                          {survey.targetType}
                        </span>
                      </td>

                      <td className="py-3 px-3 text-slate-600 text-[11px]">
                        <div>Start: {formatDate(survey.startDate)}</div>
                        <div className="text-slate-400">Close: {formatDate(survey.closingDate)}</div>
                      </td>

                      <td className="py-3 px-3">
                        {survey.isAnonymous ? (
                          <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                            <Shield className="w-3.5 h-3.5" /> Anonymous
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                            <Lock className="w-3.5 h-3.5" /> Identified
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            survey.status === 'ACTIVE'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : survey.status === 'SCHEDULED'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : survey.status === 'DRAFT'
                              ? 'bg-slate-100 text-slate-600 border border-slate-200'
                              : survey.status === 'CLOSED'
                              ? 'bg-slate-200 text-slate-700 border border-slate-300'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}
                        >
                          {formatStatusLabel(survey.status)}
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex items-center justify-between text-[11px] mb-1 font-semibold">
                          <span className="text-slate-700 font-bold">{responses} / {eligible}</span>
                          <span className="text-indigo-600">{pct}%</span>
                        </div>
                        <div className="w-28 bg-slate-100 rounded-full h-1.5 overflow-hidden">
                          <div
                            className="bg-indigo-600 h-1.5 rounded-full transition-all duration-300"
                            style={{ width: `${Math.min(pct, 100)}%` }}
                          />
                        </div>
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {/* View Analytics */}
                          <button
                            onClick={() => handleOpenAnalytics(survey)}
                            className="p-1.5 text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                            title="View Analytics & Results"
                          >
                            <BarChart3 className="w-4 h-4" />
                          </button>

                          {/* Export Excel */}
                          <button
                            onClick={() => handleExportExcel(survey.id)}
                            className="p-1.5 text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                            title="Export Excel Report (.xlsx)"
                          >
                            <Download className="w-4 h-4" />
                          </button>

                          {/* Remind Pending */}
                          {survey.status === 'ACTIVE' && (
                            <button
                              onClick={() => handleRemindPending(survey.id)}
                              className="p-1.5 text-amber-600 hover:text-amber-800 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
                              title="Remind Pending Participants"
                            >
                              <Bell className="w-4 h-4" />
                            </button>
                          )}

                          {/* Publish Draft */}
                          {survey.status === 'DRAFT' && (
                            <button
                              onClick={() => handlePublishSurvey(survey.id)}
                              className="p-1.5 text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                              title="Publish Survey"
                            >
                              <Send className="w-4 h-4" />
                            </button>
                          )}

                          {/* Edit */}
                          {(survey.status === 'DRAFT' || survey.status === 'SCHEDULED') && (
                            <button
                              onClick={() => handleOpenEditModal(survey)}
                              className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                              title="Edit Survey & Questions"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                          )}

                          {/* Close */}
                          {survey.status === 'ACTIVE' && (
                            <button
                              onClick={() => handleCloseSurvey(survey.id)}
                              className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                              title="Close Survey"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}

                          {/* Delete / Archive */}
                          <button
                            onClick={() => handleDeleteSurvey(survey)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                            title={survey.status === 'DRAFT' ? 'Delete Draft' : 'Archive Survey'}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* CREATE / EDIT SURVEY & QUESTION BUILDER MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 md:p-6 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col border border-slate-200 animate-in fade-in duration-200 my-auto">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/80 rounded-t-2xl">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="w-5 h-5 text-indigo-600" />
                <h3 className="font-bold text-slate-900 text-base">
                  {editingSurveyId ? 'Edit Survey & Questions' : 'Create New Workplace Survey'}
                </h3>
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-slate-200/60 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Tabs Navigation */}
            <div className="flex border-b border-slate-200 bg-slate-50 px-6 gap-2 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setModalActiveTab('details')}
                className={`py-3 px-4 border-b-2 transition-all cursor-pointer ${
                  modalActiveTab === 'details'
                    ? 'border-indigo-600 text-indigo-600 font-bold'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                1. Basic Details & Targeting
              </button>
              <button
                type="button"
                onClick={() => setModalActiveTab('questions')}
                className={`py-3 px-4 border-b-2 transition-all cursor-pointer flex items-center gap-1.5 ${
                  modalActiveTab === 'questions'
                    ? 'border-indigo-600 text-indigo-600 font-bold'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <span>2. Question Builder</span>
                <span className="w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 text-[10px] flex items-center justify-center font-bold">
                  {formQuestions.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setModalActiveTab('preview')}
                className={`py-3 px-4 border-b-2 transition-all cursor-pointer flex items-center gap-1 ${
                  modalActiveTab === 'preview'
                    ? 'border-indigo-600 text-indigo-600 font-bold'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>3. Live Preview</span>
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                  <span>{formError}</span>
                </div>
              )}

              {/* TAB 1: DETAILS & TARGETING */}
              {modalActiveTab === 'details' && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5 md:col-span-2">
                      <label className="text-xs font-bold text-slate-700">
                        Survey Title <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={formTitle}
                        onChange={(e) => setFormTitle(e.target.value)}
                        placeholder="e.g. Annual Workplace Satisfaction & Facility Review"
                        className="w-full text-xs p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">Category</label>
                      <select
                        value={formCategory}
                        onChange={(e) => setFormCategory(e.target.value as any)}
                        className="w-full text-xs p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="EMPLOYEE_SATISFACTION">Employee Satisfaction</option>
                        <option value="WORKPLACE_ENVIRONMENT">Workplace Environment</option>
                        <option value="MANAGEMENT_FEEDBACK">Management Feedback</option>
                        <option value="SUPERVISOR_HOD_FEEDBACK">Supervisor / HOD Feedback</option>
                        <option value="HR_SERVICES_FEEDBACK">HR Services Feedback</option>
                        <option value="EMPLOYEE_ENGAGEMENT">Employee Engagement</option>
                        <option value="HEALTH_SAFETY">Health & Safety</option>
                        <option value="TRAINING_NEEDS">Training Needs Assessment</option>
                        <option value="POLICY_FEEDBACK">Policy Feedback</option>
                        <option value="WELFARE_FACILITIES">Welfare & Facilities</option>
                        <option value="GENERAL_FEEDBACK">General Feedback</option>
                        <option value="OTHER">Other</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">Estimated Duration (Mins)</label>
                      <input
                        type="number"
                        min={1}
                        max={60}
                        value={formEstimatedMinutes}
                        onChange={(e) => setFormEstimatedMinutes(parseInt(e.target.value) || 5)}
                        className="w-full text-xs p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    <div className="space-y-1.5 md:col-span-2">
                      <label className="text-xs font-bold text-slate-700">Purpose / Description</label>
                      <textarea
                        rows={2}
                        value={formDescription}
                        onChange={(e) => setFormDescription(e.target.value)}
                        placeholder="Explain the background and goals of this survey..."
                        className="w-full text-xs p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    <div className="space-y-1.5 md:col-span-2">
                      <label className="text-xs font-bold text-slate-700">Instructions for Participants</label>
                      <input
                        type="text"
                        value={formInstructions}
                        onChange={(e) => setFormInstructions(e.target.value)}
                        placeholder="e.g. Please submit your candid feedback by Friday 5 PM."
                        className="w-full text-xs p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">
                        Start Date & Time <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="datetime-local"
                        value={formStartDate}
                        onChange={(e) => setFormStartDate(e.target.value)}
                        className="w-full text-xs p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">
                        Closing Date & Time <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="datetime-local"
                        value={formClosingDate}
                        onChange={(e) => setFormClosingDate(e.target.value)}
                        className="w-full text-xs p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  </div>

                  {/* Settings Toggles */}
                  <div className="pt-3 border-t border-slate-200">
                    <h4 className="text-xs font-bold text-slate-800 mb-3">Privacy & Participation Controls</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/50 cursor-pointer hover:bg-slate-100/50 transition-colors">
                        <input
                          type="checkbox"
                          checked={formIsAnonymous}
                          onChange={(e) => setFormIsAnonymous(e.target.checked)}
                          className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                        />
                        <div>
                          <div className="text-xs font-bold text-slate-800">Strictly Anonymous Voting</div>
                          <div className="text-[10px] text-slate-500">
                            Voter identity is permanently separated from answers.
                          </div>
                        </div>
                      </label>

                      <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/50 cursor-pointer hover:bg-slate-100/50 transition-colors">
                        <input
                          type="checkbox"
                          checked={formIsMandatory}
                          onChange={(e) => setFormIsMandatory(e.target.checked)}
                          className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                        />
                        <div>
                          <div className="text-xs font-bold text-slate-800">Mandatory Participation</div>
                          <div className="text-[10px] text-slate-500">
                            Marks survey as required for targeted employees.
                          </div>
                        </div>
                      </label>

                      <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/50 cursor-pointer hover:bg-slate-100/50 transition-colors">
                        <input
                          type="checkbox"
                          checked={formAllowEditing}
                          onChange={(e) => setFormAllowEditing(e.target.checked)}
                          className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                        />
                        <div>
                          <div className="text-xs font-bold text-slate-800">Allow Editing Before Close</div>
                          <div className="text-[10px] text-slate-500">
                            Participants can modify answers while survey remains active.
                          </div>
                        </div>
                      </label>

                      <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/50 cursor-pointer hover:bg-slate-100/50 transition-colors">
                        <input
                          type="checkbox"
                          checked={formShowResults}
                          onChange={(e) => setFormShowResults(e.target.checked)}
                          className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                        />
                        <div>
                          <div className="text-xs font-bold text-slate-800">Show Results to Participants</div>
                          <div className="text-[10px] text-slate-500">
                            Allow employees to view aggregate question statistics.
                          </div>
                        </div>
                      </label>
                    </div>
                  </div>

                  {/* Target Audience Builder */}
                  <div className="pt-3 border-t border-slate-200 space-y-3">
                    <h4 className="text-xs font-bold text-slate-800">Recipient Audience Targeting</h4>
                    <div className="flex items-center gap-4">
                      {(['ALL', 'MANAGEMENT', 'CUSTOM'] as SurveyTargetType[]).map((type) => (
                        <label key={type} className="flex items-center gap-1.5 cursor-pointer text-xs font-bold text-slate-700">
                          <input
                            type="radio"
                            name="targetType"
                            value={type}
                            checked={formTargetType === type}
                            onChange={() => setFormTargetType(type)}
                            className="text-indigo-600 focus:ring-indigo-500"
                          />
                          <span>{type === 'ALL' ? 'All Active Employees' : type === 'MANAGEMENT' ? 'Management Only' : 'Custom Scoped Audience'}</span>
                        </label>
                      ))}
                    </div>

                    {formTargetType === 'CUSTOM' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 bg-slate-50 rounded-xl border border-slate-200">
                        {/* Departments */}
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600">Target Departments</label>
                          <select
                            multiple
                            value={selectedTargetDepartments}
                            onChange={(e) =>
                              setSelectedTargetDepartments(Array.from(e.target.selectedOptions, (o) => o.value))
                            }
                            className="w-full text-xs p-2 bg-white border border-slate-200 rounded-lg h-24"
                          >
                            {departmentsList.map((d) => (
                              <option key={d.id} value={d.id}>{d.departmentName}</option>
                            ))}
                          </select>
                        </div>

                        {/* Locations */}
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600">Target Plants / Locations</label>
                          <select
                            multiple
                            value={selectedTargetLocations}
                            onChange={(e) =>
                              setSelectedTargetLocations(Array.from(e.target.selectedOptions, (o) => o.value))
                            }
                            className="w-full text-xs p-2 bg-white border border-slate-200 rounded-lg h-24"
                          >
                            {locationsList.map((loc) => (
                              <option key={loc.id} value={loc.id}>{loc.locationName}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: QUESTION BUILDER */}
              {modalActiveTab === 'questions' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-bold text-slate-800">Configured Questions ({formQuestions.length})</h4>
                      <p className="text-[11px] text-slate-500">
                        Build your survey with single choice, multi-choice, ratings, agreement scales, and text feedback.
                      </p>
                    </div>

                    {/* Add Question Menu */}
                    <div className="flex items-center gap-1.5 flex-wrap justify-end">
                      <button
                        type="button"
                        onClick={() => addQuestion('SINGLE_CHOICE')}
                        className="px-2.5 py-1.5 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded-lg text-xs font-bold border border-indigo-200 cursor-pointer"
                      >
                        + Single Choice
                      </button>
                      <button
                        type="button"
                        onClick={() => addQuestion('MULTIPLE_CHOICE')}
                        className="px-2.5 py-1.5 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded-lg text-xs font-bold border border-indigo-200 cursor-pointer"
                      >
                        + Multi-Choice
                      </button>
                      <button
                        type="button"
                        onClick={() => addQuestion('RATING_SCALE')}
                        className="px-2.5 py-1.5 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded-lg text-xs font-bold border border-indigo-200 cursor-pointer"
                      >
                        + Rating (1-5)
                      </button>
                      <button
                        type="button"
                        onClick={() => addQuestion('AGREEMENT_SCALE')}
                        className="px-2.5 py-1.5 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded-lg text-xs font-bold border border-indigo-200 cursor-pointer"
                      >
                        + Agreement (5-pt)
                      </button>
                      <button
                        type="button"
                        onClick={() => addQuestion('YES_NO')}
                        className="px-2.5 py-1.5 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded-lg text-xs font-bold border border-indigo-200 cursor-pointer"
                      >
                        + Yes/No
                      </button>
                      <button
                        type="button"
                        onClick={() => addQuestion('TEXT_RESPONSE')}
                        className="px-2.5 py-1.5 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded-lg text-xs font-bold border border-indigo-200 cursor-pointer"
                      >
                        + Written Feedback
                      </button>
                    </div>
                  </div>

                  {formQuestions.map((q, qIdx) => (
                    <div
                      key={qIdx}
                      className="p-4 bg-slate-50/70 rounded-xl border border-slate-200 space-y-3 relative group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-1">
                          <span className="w-6 h-6 rounded-full bg-indigo-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
                            {qIdx + 1}
                          </span>
                          <input
                            type="text"
                            placeholder="Enter question text here..."
                            value={q.questionText}
                            onChange={(e) => updateQuestion(qIdx, { questionText: e.target.value })}
                            className="w-full text-xs p-2 bg-white border border-slate-300 rounded-lg font-bold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                          />
                        </div>

                        {/* Reorder and Delete */}
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => moveQuestion(qIdx, 'up')}
                            disabled={qIdx === 0}
                            className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                            title="Move Up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveQuestion(qIdx, 'down')}
                            disabled={qIdx === formQuestions.length - 1}
                            className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                            title="Move Down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeQuestion(qIdx)}
                            className="p-1 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded transition-colors cursor-pointer"
                            title="Delete Question"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Question Settings Row */}
                      <div className="flex items-center justify-between text-xs pl-8 gap-4 flex-wrap">
                        <div className="flex items-center gap-3">
                          <span className="text-[11px] font-semibold text-slate-500 bg-white px-2 py-0.5 rounded border border-slate-200 uppercase">
                            {formatStatusLabel(q.questionType)}
                          </span>

                          <label className="flex items-center gap-1.5 cursor-pointer text-slate-700 font-semibold text-xs">
                            <input
                              type="checkbox"
                              checked={q.isRequired}
                              onChange={(e) => updateQuestion(qIdx, { isRequired: e.target.checked })}
                              className="w-3.5 h-3.5 rounded text-indigo-600"
                            />
                            <span>Required Question</span>
                          </label>
                        </div>

                        <input
                          type="text"
                          placeholder="Optional guidance or description..."
                          value={q.description || ''}
                          onChange={(e) => updateQuestion(qIdx, { description: e.target.value })}
                          className="text-xs p-1.5 bg-white border border-slate-200 rounded-lg flex-1 max-w-sm"
                        />
                      </div>

                      {/* Options Editor (Choice Questions) */}
                      {(q.questionType === 'SINGLE_CHOICE' || q.questionType === 'MULTIPLE_CHOICE') && (
                        <div className="pl-8 space-y-2 pt-2">
                          <div className="text-[11px] font-bold text-slate-600">Answer Options:</div>
                          {(q.options || []).map((opt, optIdx) => {
                            const optText = typeof opt === 'string' ? opt : opt.optionText;
                            return (
                              <div key={optIdx} className="flex items-center gap-2 max-w-md">
                                <div className="w-2 h-2 rounded-full bg-slate-400" />
                                <input
                                  type="text"
                                  value={optText}
                                  onChange={(e) => updateOptionText(qIdx, optIdx, e.target.value)}
                                  className="w-full text-xs p-1.5 bg-white border border-slate-200 rounded-md focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
                                />
                                {(q.options?.length || 0) > 2 && (
                                  <button
                                    type="button"
                                    onClick={() => removeOptionFromQuestion(qIdx, optIdx)}
                                    className="text-slate-400 hover:text-rose-500 p-1 cursor-pointer"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            );
                          })}
                          <button
                            type="button"
                            onClick={() => addOptionToQuestion(qIdx)}
                            className="text-xs text-indigo-600 font-bold hover:underline cursor-pointer pt-1"
                          >
                            + Add another option
                          </button>
                        </div>
                      )}

                      {/* Rating Scale Details */}
                      {q.questionType === 'RATING_SCALE' && (
                        <div className="pl-8 flex items-center gap-4 text-xs text-slate-600 pt-1">
                          <span>Scale: 1 to 5</span>
                          <span>(1 = Poor, 5 = Exceptional)</span>
                        </div>
                      )}

                      {/* Agreement Scale Details */}
                      {q.questionType === 'AGREEMENT_SCALE' && (
                        <div className="pl-8 text-xs text-slate-500 pt-1">
                          Options: Strongly Agree • Agree • Neutral • Disagree • Strongly Disagree
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* TAB 3: LIVE PREVIEW */}
              {modalActiveTab === 'preview' && (
                <div className="space-y-4 bg-slate-50 p-5 rounded-xl border border-slate-200">
                  <div className="border-b border-slate-200 pb-3">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-800">
                      {formatStatusLabel(formCategory)}
                    </span>
                    <h2 className="text-base font-bold text-slate-900 mt-1">{formTitle || 'Survey Title'}</h2>
                    {formDescription && <p className="text-xs text-slate-600 mt-0.5">{formDescription}</p>}
                  </div>

                  <div className="space-y-4">
                    {formQuestions.map((q, idx) => (
                      <div key={idx} className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-2">
                        <div className="flex items-center gap-2">
                          <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center">
                            {idx + 1}
                          </span>
                          <span className="text-xs font-bold text-slate-900">
                            {q.questionText || `Question ${idx + 1}`}
                            {q.isRequired && <span className="text-rose-500 ml-1">*</span>}
                          </span>
                        </div>

                        {q.questionType === 'SINGLE_CHOICE' && (
                          <div className="pl-7 space-y-1.5">
                            {(q.options || []).map((opt, oIdx) => (
                              <div key={oIdx} className="p-2 border border-slate-200 rounded-lg text-xs text-slate-700 flex items-center gap-2 bg-slate-50/50">
                                <div className="w-3.5 h-3.5 rounded-full border border-slate-400" />
                                <span>{typeof opt === 'string' ? opt : opt.optionText}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        {q.questionType === 'RATING_SCALE' && (
                          <div className="pl-7 flex items-center gap-2">
                            {[1, 2, 3, 4, 5].map((n) => (
                              <div key={n} className="w-8 h-8 rounded-lg border border-slate-300 bg-white font-bold text-xs flex items-center justify-center text-slate-700">
                                {n}
                              </div>
                            ))}
                          </div>
                        )}

                        {q.questionType === 'TEXT_RESPONSE' && (
                          <div className="pl-7">
                            <textarea disabled placeholder="Employee written feedback goes here..." rows={2} className="w-full text-xs p-2 border border-slate-200 rounded-lg bg-slate-50" />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/90 rounded-b-2xl flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
              >
                Cancel
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => handleSaveSurvey('DRAFT')}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
                >
                  Save as Draft
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => handleSaveSurvey('ACTIVE')}
                  className="flex items-center gap-1.5 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md hover:shadow-lg transition-all cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  <span>{editingSurveyId ? 'Update Survey' : 'Publish Survey'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* RESULTS & ANALYTICS MODAL */}
      {selectedSurveyForResults && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 md:p-6 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col border border-slate-200 animate-in fade-in duration-200 my-auto">
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/80 rounded-t-2xl">
              <div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200/50">
                  {formatStatusLabel(selectedSurveyForResults.category)}
                </span>
                <h3 className="font-bold text-slate-900 text-base mt-1">
                  {selectedSurveyForResults.title} — Analytics & Results
                </h3>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleExportPDF}
                  className="flex items-center gap-1 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold cursor-pointer transition-colors"
                  title="Export PDF"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-600" />
                  <span>PDF</span>
                </button>
                <button
                  onClick={() => handleExportExcel(selectedSurveyForResults.id)}
                  className="flex items-center gap-1 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg text-xs font-bold cursor-pointer transition-colors border border-emerald-200"
                  title="Export Excel"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Excel</span>
                </button>
                <button
                  onClick={() => setSelectedSurveyForResults(null)}
                  className="text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-slate-200/60 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Analytics Content */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {loadingAnalytics ? (
                <div className="py-16 text-center">
                  <div className="w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                  <p className="text-xs font-bold text-slate-600">Calculating analytics and distribution...</p>
                </div>
              ) : !analyticsData ? (
                <div className="text-center py-12 text-slate-400">Failed to load analytics data.</div>
              ) : (
                <>
                  {/* Summary Bar */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                    <div>
                      <div className="text-[11px] font-semibold text-slate-500">Eligible Audience</div>
                      <div className="text-xl font-bold text-slate-800 mt-0.5">{analyticsData.totalEligible}</div>
                    </div>
                    <div>
                      <div className="text-[11px] font-semibold text-slate-500">Responses Recorded</div>
                      <div className="text-xl font-bold text-emerald-600 mt-0.5">{analyticsData.totalResponses}</div>
                    </div>
                    <div>
                      <div className="text-[11px] font-semibold text-slate-500">Turnout Rate</div>
                      <div className="text-xl font-bold text-indigo-600 mt-0.5">{analyticsData.participationPercentage}%</div>
                    </div>
                    <div>
                      <div className="text-[11px] font-semibold text-slate-500">Privacy Protection</div>
                      <div className="text-xs font-bold text-slate-700 mt-1 flex items-center gap-1">
                        {selectedSurveyForResults.isAnonymous ? (
                          <span className="text-emerald-700 flex items-center gap-1">
                            <Shield className="w-3.5 h-3.5" /> Strictly Anonymous
                          </span>
                        ) : (
                          <span className="text-amber-700 flex items-center gap-1">
                            <Lock className="w-3.5 h-3.5" /> Identified Survey
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Question Analytics Cards */}
                  <div className="space-y-4">
                    {analyticsData.questionsAnalytics.map((qa, qIdx) => (
                      <div key={qa.questionId} className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center shrink-0">
                              {qIdx + 1}
                            </span>
                            <h4 className="text-xs font-bold text-slate-900">{qa.questionText}</h4>
                          </div>
                          <span className="text-[10px] font-semibold text-slate-400 uppercase bg-slate-50 px-2 py-0.5 rounded border border-slate-100">
                            {formatStatusLabel(qa.questionType)}
                          </span>
                        </div>

                        {/* Options Breakdown */}
                        {qa.optionsBreakdown && (
                          <div className="space-y-2 pl-7 pt-1">
                            {qa.optionsBreakdown.map((opt, oIdx) => (
                              <div key={oIdx} className="space-y-1">
                                <div className="flex items-center justify-between text-xs font-semibold">
                                  <span className="text-slate-700">{opt.optionText}</span>
                                  <span className="text-slate-500">
                                    {opt.count} votes ({opt.percentage}%)
                                  </span>
                                </div>
                                <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                                  <div
                                    className="bg-indigo-600 h-2 rounded-full transition-all duration-300"
                                    style={{ width: `${opt.percentage}%` }}
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Rating Scale Breakdown */}
                        {qa.ratingDistribution && (
                          <div className="pl-7 space-y-3 pt-1">
                            <div className="flex items-center gap-3">
                              <div className="text-3xl font-extrabold text-indigo-600">
                                {qa.averageRating || 0}
                              </div>
                              <div className="text-xs text-slate-500">
                                <div className="font-bold text-slate-700">Average Rating (out of 5)</div>
                                <div>Based on {qa.totalAnswers} total responses</div>
                              </div>
                            </div>

                            <div className="space-y-1.5 max-w-md">
                              {qa.ratingDistribution.map((r) => (
                                <div key={r.rating} className="flex items-center gap-2 text-xs">
                                  <span className="w-8 font-bold text-slate-600">★ {r.rating}</span>
                                  <div className="flex-1 bg-slate-100 rounded-full h-2 overflow-hidden">
                                    <div
                                      className="bg-amber-500 h-2 rounded-full transition-all duration-300"
                                      style={{ width: `${r.percentage}%` }}
                                    />
                                  </div>
                                  <span className="w-12 text-right text-slate-400 font-medium">
                                    {r.count} ({r.percentage}%)
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Text Responses Breakdown */}
                        {qa.textResponses && (
                          <div className="pl-7 space-y-2 pt-1">
                            {qa.textResponses.length === 0 ? (
                              <div className="text-xs text-slate-400 italic">No written feedback submitted yet.</div>
                            ) : (
                              <div className="space-y-2 max-h-48 overflow-y-auto pr-2">
                                {qa.textResponses.map((t, tIdx) => (
                                  <div key={tIdx} className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs space-y-1">
                                    <p className="text-slate-800 font-medium">{t.text}</p>
                                    <div className="flex items-center justify-between text-[10px] text-slate-400">
                                      <span>{new Date(t.submittedAt).toLocaleString()}</span>
                                      {t.employeeName ? (
                                        <span className="font-semibold text-slate-600">
                                          {t.employeeName} ({t.employeeCode}) — {t.departmentName}
                                        </span>
                                      ) : (
                                        <span className="font-semibold text-emerald-600 flex items-center gap-1">
                                          <Shield className="w-3 h-3" /> Anonymous Feedback
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 rounded-b-2xl flex items-center justify-end">
              <button
                onClick={() => setSelectedSurveyForResults(null)}
                className="px-5 py-2 bg-slate-200 hover:bg-slate-300 rounded-xl text-xs font-bold text-slate-700 transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
