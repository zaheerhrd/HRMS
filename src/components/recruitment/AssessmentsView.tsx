import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import {
  CandidateAssessment,
  CandidateApplication,
  RecruitmentAssessmentCategory,
  RecruitmentQuestionnaire,
  Vacancy,
} from '../../types/recruitment.ts';
import {
  Award,
  Plus,
  Search,
  AlertCircle,
  LayoutDashboard,
  FileText,
  BookOpen,
  Send,
  ClipboardCheck,
  History,
  BarChart3,
} from 'lucide-react';
import { Modal } from '../common/Modal.tsx';
import { QuestionnairesTab } from './assessments/QuestionnairesTab.tsx';
import { QuestionBankTab } from './assessments/QuestionBankTab.tsx';
import { AssignmentsTab } from './assessments/AssignmentsTab.tsx';
import { EvaluationTab } from './assessments/EvaluationTab.tsx';
import { AssessmentReportsTab } from './assessments/AssessmentReportsTab.tsx';

type AssessmentSectionTab =
  | 'overview'
  | 'questionnaires'
  | 'questionBank'
  | 'assignments'
  | 'evaluation'
  | 'history'
  | 'reports';

export const AssessmentsView: React.FC<{ initialTab?: AssessmentSectionTab }> = ({ initialTab = 'overview' }) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [activeTab, setActiveTab] = useState<AssessmentSectionTab>(initialTab);

  // Preserved Manual Assessment Score state
  const [assessments, setAssessments] = useState<CandidateAssessment[]>([]);
  const [applications, setApplications] = useState<CandidateApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [isRecordModalOpen, setIsRecordModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [formData, setFormData] = useState({
    applicationId: '',
    assessmentName: 'Technical Proficiency Test',
    assessmentType: 'Technical Test',
    conductedDate: new Date().toISOString().split('T')[0],
    maxMarks: 100,
    obtainedMarks: 75,
    passingPercentage: 60,
    remarks: '',
  });

  // Shared Reference Data for Questionnaire Engine
  const [categories, setCategories] = useState<RecruitmentAssessmentCategory[]>([]);
  const [questionnaires, setQuestionnaires] = useState<RecruitmentQuestionnaire[]>([]);
  const [vacancies, setVacancies] = useState<Vacancy[]>([]);
  const [departments, setDepartments] = useState<Array<{ id: string; departmentName: string }>>([]);
  const [positions, setPositions] = useState<Array<{ id: string; positionTitle: string }>>([]);
  const [kpis, setKpis] = useState({
    assigned: 0,
    notStarted: 0,
    inProgress: 0,
    submitted: 0,
    pendingEvaluation: 0,
    evaluated: 0,
    passed: 0,
    failed: 0,
    expired: 0,
    cancelled: 0,
  });

  const fetchDashboardKpis = async () => {
    const params = new URLSearchParams();
    if (selectedCompanyId) params.set('companyId', selectedCompanyId);
    const res = await authFetch(`/api/recruitment/assessment-dashboard?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      if (data?.kpis) setKpis(data.kpis);
    }
  };

  const fetchCategories = async () => {
    const res = await authFetch('/api/recruitment/assessment-categories');
    if (res.ok) {
      const data = await res.json();
      setCategories(Array.isArray(data) ? data : []);
    }
  };

  const fetchQuestionnaires = async () => {
    const params = new URLSearchParams();
    if (selectedCompanyId) params.set('companyId', selectedCompanyId);
    const res = await authFetch(`/api/recruitment/questionnaires?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setQuestionnaires(Array.isArray(data) ? data : []);
    }
  };

  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [assRes, appRes, vacRes, deptRes, posRes] = await Promise.all([
        authFetch('/api/recruitment/assessments'),
        authFetch('/api/recruitment/applications'),
        authFetch('/api/recruitment/vacancies'),
        authFetch('/api/departments'),
        authFetch('/api/positions'),
      ]);

      if (assRes.ok) {
        const assData = await assRes.json();
        setAssessments(Array.isArray(assData) ? assData : assData?.assessments || assData?.data || []);
      }
      if (appRes.ok) {
        const appData = await appRes.json();
        setApplications(Array.isArray(appData) ? appData : appData?.applications || appData?.data || []);
      }
      if (vacRes.ok) {
        const vacData = await vacRes.json();
        setVacancies(Array.isArray(vacData) ? vacData : []);
      }
      if (deptRes.ok) {
        const deptData = await deptRes.json();
        setDepartments(Array.isArray(deptData) ? deptData : []);
      }
      if (posRes.ok) {
        const posData = await posRes.json();
        setPositions(Array.isArray(posData) ? posData : []);
      }

      await Promise.all([fetchCategories(), fetchQuestionnaires(), fetchDashboardKpis()]);
    } catch (e: any) {
      setError(e.message || 'Error fetching assessments');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedCompanyId]);

  const handleRecordAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.applicationId) {
      alert('Please select an application');
      return;
    }

    const selectedApp = applications.find((a) => a.id === formData.applicationId);

    try {
      setIsSubmitting(true);
      const res = await authFetch('/api/recruitment/assessments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          candidateId: selectedApp?.candidateId,
          sourceType: 'INTERVIEWER_ASSESSMENT',
        }),
      });

      if (res.ok) {
        setIsRecordModalOpen(false);
        fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to record assessment');
      }
    } catch (e: any) {
      alert(e.message || 'Error recording assessment');
    } finally {
      setIsSubmitting(false);
    }
  };

  const safeAssessments = Array.isArray(assessments) ? assessments : [];
  const filteredAssessments = safeAssessments.filter((a) => {
    const matchesSearch =
      (a.candidateName && a.candidateName.toLowerCase().includes(searchTerm.toLowerCase())) ||
      a.assessmentName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      a.assessmentType.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesSource =
      sourceFilter === 'ALL' || (a.sourceType || 'INTERVIEWER_ASSESSMENT') === sourceFilter;
    return matchesSearch && matchesSource;
  });

  const subTabs: Array<{ key: AssessmentSectionTab; label: string; icon: React.ComponentType<any>; badge?: number }> = [
    { key: 'overview', label: 'Overview & KPIs', icon: LayoutDashboard },
    { key: 'questionnaires', label: 'Questionnaires', icon: FileText },
    { key: 'questionBank', label: 'Question Bank', icon: BookOpen },
    { key: 'assignments', label: 'Test Assignments', icon: Send },
    { key: 'evaluation', label: 'Submissions & Evaluation', icon: ClipboardCheck, badge: kpis.pendingEvaluation },
    { key: 'history', label: 'Score History', icon: History },
    { key: 'reports', label: 'Reports', icon: BarChart3 },
  ];

  const kpiCards = [
    { label: 'Total Assigned', value: kpis.assigned, accent: 'text-slate-900' },
    { label: 'Not Started', value: kpis.notStarted, accent: 'text-slate-700' },
    { label: 'In Progress', value: kpis.inProgress, accent: 'text-blue-700' },
    { label: 'Total Submitted', value: kpis.submitted, accent: 'text-indigo-700' },
    { label: 'Pending Evaluation', value: kpis.pendingEvaluation, accent: 'text-amber-700' },
    { label: 'Evaluated', value: kpis.evaluated, accent: 'text-slate-900' },
    { label: 'Passed', value: kpis.passed, accent: 'text-emerald-700' },
    { label: 'Failed', value: kpis.failed, accent: 'text-rose-700' },
    { label: 'Expired', value: kpis.expired, accent: 'text-slate-500' },
    { label: 'Cancelled', value: kpis.cancelled, accent: 'text-slate-400' },
  ];

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Award className="w-5 h-5 text-indigo-600" />
            <span>Tests, Questionnaires & Online Assessments</span>
          </h3>
          <p className="text-xs text-slate-500">
            Manage position-based questionnaires, reusable 12-type question bank, candidate portal assignments, subjective evaluations, and assessment score records.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (applications.length > 0) {
              setFormData((prev) => ({ ...prev, applicationId: applications[0].id }));
            }
            setIsRecordModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>Record Manual Test Score</span>
        </button>
      </div>

      {/* Sub-Navigation Pills */}
      <div className="bg-white border border-slate-200 rounded-xl p-1.5">
        <div className="flex flex-wrap items-center gap-1">
          {subTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                <span>{tab.label}</span>
                {typeof tab.badge === 'number' && tab.badge > 0 && (
                  <span
                    className={`ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                      isActive ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* TAB 1: OVERVIEW & KPI DASHBOARD */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {kpiCards.map((card) => (
              <div key={card.label} className="bg-white p-3.5 rounded-xl border border-slate-200">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{card.label}</div>
                <div className={`text-2xl font-bold font-mono tabular-nums mt-1 ${card.accent}`}>{card.value}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab('questionnaires')}
              className="p-4 rounded-xl bg-white border border-slate-200 hover:border-indigo-300 text-left transition-colors"
            >
              <div className="font-bold text-slate-900 flex items-center gap-2">
                <FileText className="w-4 h-4 text-indigo-600" />
                <span>Manage Questionnaires ({questionnaires.length})</span>
              </div>
              <p className="text-slate-500 mt-1">
                Build position-specific technical, aptitude, coding, and case study tests.
              </p>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('assignments')}
              className="p-4 rounded-xl bg-white border border-slate-200 hover:border-indigo-300 text-left transition-colors"
            >
              <div className="font-bold text-slate-900 flex items-center gap-2">
                <Send className="w-4 h-4 text-indigo-600" />
                <span>Assign Candidate Tests</span>
              </div>
              <p className="text-slate-500 mt-1">
                Send unique token-secured portal links to selected, shortlisted, or all eligible vacancy applicants.
              </p>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('evaluation')}
              className="p-4 rounded-xl bg-white border border-slate-200 hover:border-indigo-300 text-left transition-colors"
            >
              <div className="font-bold text-slate-900 flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-amber-600" />
                <span>Pending Evaluations ({kpis.pendingEvaluation})</span>
              </div>
              <p className="text-slate-500 mt-1">
                Grade subjective/practical answers and finalize candidate results cleanly.
              </p>
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: QUESTIONNAIRES */}
      {activeTab === 'questionnaires' && (
        <QuestionnairesTab
          categories={categories}
          departments={departments}
          positions={positions}
          vacancies={vacancies}
          onQuestionnaireChanged={() => {
            fetchQuestionnaires();
            fetchDashboardKpis();
          }}
        />
      )}

      {/* TAB 3: QUESTION BANK */}
      {activeTab === 'questionBank' && (
        <QuestionBankTab
          categories={categories}
          departments={departments}
          onRefreshCategories={fetchCategories}
        />
      )}

      {/* TAB 4: ASSIGNMENTS */}
      {activeTab === 'assignments' && (
        <AssignmentsTab
          questionnaires={questionnaires}
          vacancies={vacancies}
          onAssignmentChanged={fetchDashboardKpis}
        />
      )}

      {/* TAB 5: SUBMISSIONS & EVALUATION */}
      {activeTab === 'evaluation' && (
        <EvaluationTab
          vacancies={vacancies}
          onEvaluated={() => {
            fetchData();
          }}
        />
      )}

      {/* TAB 6: PRESERVED ASSESSMENT SCORE HISTORY */}
      {activeTab === 'history' && (
        <div className="space-y-4">
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search assessments by candidate, test title, type..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-indigo-500 focus:bg-white"
              />
            </div>
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="text-xs border border-slate-200 rounded-lg px-3 py-1.5 bg-slate-50"
            >
              <option value="ALL">All Assessment Sources</option>
              <option value="CANDIDATE_QUESTIONNAIRE">Online Candidate Questionnaires</option>
              <option value="INTERVIEWER_ASSESSMENT">Manual / Interviewer Assessments</option>
            </select>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Candidate</th>
                    <th className="py-3 px-4">Assessment Name</th>
                    <th className="py-3 px-4">Type & Source</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4 text-center">Marks</th>
                    <th className="py-3 px-4 text-center">Percentage</th>
                    <th className="py-3 px-4 text-center">Result</th>
                    <th className="py-3 px-4">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400">
                        Loading assessments...
                      </td>
                    </tr>
                  ) : filteredAssessments.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400">
                        No assessments recorded yet.
                      </td>
                    </tr>
                  ) : (
                    filteredAssessments.map((ass) => (
                      <tr key={ass.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 font-semibold text-slate-900">
                          {ass.candidateName || 'Candidate'}
                        </td>
                        <td className="py-3 px-4 text-slate-800 font-medium">{ass.assessmentName}</td>
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium text-[11px]">
                              {ass.assessmentType}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded font-semibold text-[10px] ${
                                ass.sourceType === 'CANDIDATE_QUESTIONNAIRE'
                                  ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                  : 'bg-slate-50 text-slate-600 border border-slate-200'
                              }`}
                            >
                              {ass.sourceType === 'CANDIDATE_QUESTIONNAIRE' ? 'ONLINE TEST' : 'MANUAL'}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600">{ass.conductedDate}</td>
                        <td className="py-3 px-4 text-center font-mono font-bold tabular-nums text-slate-900">
                          {ass.obtainedMarks} / {ass.maxMarks}
                        </td>
                        <td className="py-3 px-4 text-center font-bold tabular-nums text-indigo-700">
                          {ass.percentage}%
                        </td>
                        <td className="py-3 px-4 text-center">
                          {(() => {
                            const resVal = String(ass.result || (ass as any).resultStatus || 'PENDING');
                            const isPass = resVal === 'PASS' || resVal === 'PASSED';
                            return (
                              <span
                                className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                  isPass
                                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                    : resVal === 'FAIL' || resVal === 'FAILED'
                                      ? 'bg-red-100 text-red-800 border border-red-300'
                                      : 'bg-amber-100 text-amber-800 border border-amber-300'
                                }`}
                              >
                                {resVal}
                              </span>
                            );
                          })()}
                        </td>
                        <td className="py-3 px-4 text-slate-500 max-w-xs truncate">{ass.remarks || '-'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 7: REPORTS */}
      {activeTab === 'reports' && (
        <AssessmentReportsTab
          categories={categories}
          vacancies={vacancies}
          positions={positions}
        />
      )}

      {/* PRESERVED RECORD SCORE MODAL (Manual / Interviewer Assessment Score Form) */}
      <Modal
        isOpen={isRecordModalOpen}
        onClose={() => setIsRecordModalOpen(false)}
        title="Record Candidate Assessment Score"
        maxWidth="xl"
      >
        <form onSubmit={handleRecordAssessment} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Candidate Application *</label>
            <select
              required
              value={formData.applicationId}
              onChange={(e) => setFormData({ ...formData, applicationId: e.target.value })}
              className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white text-xs"
            >
              <option value="">Select Candidate Application</option>
              {applications.map((app) => (
                <option key={app.id} value={app.id}>
                  {app.candidateName} - {app.applicationNumber} ({app.vacancyTitle})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Assessment Title *</label>
              <input
                type="text"
                required
                value={formData.assessmentName}
                onChange={(e) => setFormData({ ...formData, assessmentName: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Assessment Type *</label>
              <select
                value={formData.assessmentType}
                onChange={(e) => setFormData({ ...formData, assessmentType: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              >
                <option value="Technical Test">Technical Test</option>
                <option value="Aptitude Test">Aptitude Test</option>
                <option value="Coding Test">Coding Test</option>
                <option value="Psychometric Test">Psychometric Test</option>
                <option value="Case Study">Case Study</option>
                <option value="Job Knowledge Test">Job Knowledge Test</option>
                <option value="Communication Skills Test">Communication Skills Test</option>
                <option value="Management / Leadership Assessment">Management / Leadership Assessment</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Max Marks *</label>
              <input
                type="number"
                required
                value={formData.maxMarks}
                onChange={(e) => setFormData({ ...formData, maxMarks: Number(e.target.value) })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Obtained Marks *</label>
              <input
                type="number"
                required
                value={formData.obtainedMarks}
                onChange={(e) => setFormData({ ...formData, obtainedMarks: Number(e.target.value) })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Passing %</label>
              <input
                type="number"
                value={formData.passingPercentage}
                onChange={(e) => setFormData({ ...formData, passingPercentage: Number(e.target.value) })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Evaluator Notes / Remarks</label>
            <textarea
              rows={2}
              value={formData.remarks}
              onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
              className="w-full border border-slate-200 rounded-lg p-2 bg-slate-50 focus:bg-white text-xs"
            />
          </div>

          <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsRecordModalOpen(false)}
              className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-semibold shadow-xs disabled:opacity-50"
            >
              {isSubmitting ? 'Saving...' : 'Record Test Result'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
