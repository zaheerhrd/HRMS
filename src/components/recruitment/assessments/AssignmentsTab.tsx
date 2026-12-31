import React, { useState, useEffect } from 'react';
import { useAuth } from '../../../context/AuthContext.tsx';
import { useCompany } from '../../../context/CompanyContext.tsx';
import { Modal } from '../../common/Modal.tsx';
import {
  CandidateTestAssignment,
  RecruitmentQuestionnaire,
} from '../../../types/recruitment.ts';
import {
  Send,
  Search,
  Copy,
  Check,
  ExternalLink,
  RefreshCw,
  ShieldOff,
  ShieldCheck,
  Bell,
  Eye,
  EyeOff,
  Users,
  CheckCircle2,
} from 'lucide-react';
import { formatStatusLabel } from '../../../utils/uiLabels.ts';

interface EligibleApplication {
  applicationId: string;
  applicationNumber: string;
  candidateId: string;
  candidateNumber: string;
  candidateName: string;
  candidateEmail: string;
  candidateMobile: string;
  vacancyId: string;
  vacancyCode: string;
  vacancyTitle: string;
  positionTitle: string;
  departmentName: string;
  currentStage: string;
  applicationStatus: string;
  alreadyAssigned: boolean;
}

interface Props {
  questionnaires: RecruitmentQuestionnaire[];
  vacancies: Array<{ id: string; vacancyCode: string; vacancyTitle: string }>;
  onAssignmentChanged?: () => void;
}

export const AssignmentsTab: React.FC<Props> = ({ questionnaires, vacancies, onAssignmentChanged }) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [assignments, setAssignments] = useState<Array<CandidateTestAssignment & { portalUrl?: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterVacancyId, setFilterVacancyId] = useState('ALL');
  const [filterQuestionnaireId, setFilterQuestionnaireId] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // Bulk Assign Modal
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [assignMode, setAssignMode] = useState<'SELECTED' | 'ALL_ELIGIBLE' | 'SHORTLISTED'>('SELECTED');
  const [assignQuestionnaireId, setAssignQuestionnaireId] = useState('');
  const [assignVacancyId, setAssignVacancyId] = useState('');
  const [assignDeadline, setAssignDeadline] = useState('');
  const [assignMaxAttempts, setAssignMaxAttempts] = useState(1);
  const [assignNotes, setAssignNotes] = useState('');
  const [eligibleApps, setEligibleApps] = useState<EligibleApplication[]>([]);
  const [selectedAppIds, setSelectedAppIds] = useState<string[]>([]);
  const [loadingEligible, setLoadingEligible] = useState(false);
  const [assigning, setAssigning] = useState(false);

  const fetchAssignments = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (selectedCompanyId) params.set('companyId', selectedCompanyId);
      if (filterVacancyId !== 'ALL') params.set('vacancyId', filterVacancyId);
      if (filterQuestionnaireId !== 'ALL') params.set('questionnaireId', filterQuestionnaireId);
      if (filterStatus !== 'ALL') params.set('status', filterStatus);
      const res = await authFetch(`/api/recruitment/test-assignments?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setAssignments(Array.isArray(data) ? data : []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAssignments();
  }, [selectedCompanyId, filterVacancyId, filterQuestionnaireId, filterStatus]);

  const loadEligibleApplications = async (qId: string, vacId: string, mode: string) => {
    try {
      setLoadingEligible(true);
      const params = new URLSearchParams();
      if (vacId) params.set('vacancyId', vacId);
      if (qId) params.set('questionnaireId', qId);
      if (mode === 'SHORTLISTED') params.set('stageFilter', 'SHORTLISTED');
      const res = await authFetch(`/api/recruitment/test-assignments/eligible-applications?${params.toString()}`);
      if (res.ok) {
        const data: EligibleApplication[] = await res.json();
        setEligibleApps(Array.isArray(data) ? data : []);
        setSelectedAppIds([]);
      }
    } finally {
      setLoadingEligible(false);
    }
  };

  const openAssignModal = () => {
    const firstPublished = questionnaires.find((q) => q.status === 'PUBLISHED') || questionnaires[0];
    const defaultQId = firstPublished?.id || '';
    const defaultVacId = firstPublished?.vacancyId || vacancies[0]?.id || '';
    setAssignQuestionnaireId(defaultQId);
    setAssignVacancyId(defaultVacId);
    setAssignMode('SELECTED');
    setAssignDeadline('');
    setAssignMaxAttempts(firstPublished?.maxAttempts || 1);
    setAssignNotes('');
    setIsAssignModalOpen(true);
    loadEligibleApplications(defaultQId, defaultVacId, 'SELECTED');
  };

  useEffect(() => {
    if (isAssignModalOpen) {
      loadEligibleApplications(assignQuestionnaireId, assignVacancyId, assignMode);
    }
  }, [assignQuestionnaireId, assignVacancyId, assignMode, isAssignModalOpen]);

  const handleBulkAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignQuestionnaireId) {
      alert('Please select a questionnaire.');
      return;
    }
    if ((assignMode === 'ALL_ELIGIBLE' || assignMode === 'SHORTLISTED') && !assignVacancyId) {
      alert('Please select a vacancy.');
      return;
    }
    if (assignMode === 'SELECTED' && selectedAppIds.length === 0) {
      alert('Select at least one candidate application.');
      return;
    }

    try {
      setAssigning(true);
      const res = await authFetch('/api/recruitment/test-assignments/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questionnaireId: assignQuestionnaireId,
          mode: assignMode,
          vacancyId: assignVacancyId || null,
          applicationIds: selectedAppIds,
          submissionDeadline: assignDeadline ? new Date(assignDeadline).toISOString() : null,
          maxAttempts: assignMaxAttempts,
          notes: assignNotes || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(data.error || 'Failed to assign assessment');
        return;
      }
      setIsAssignModalOpen(false);
      setActionMsg(
        `Assigned ${data.createdCount || 0} candidate test(s).${
          data.skippedDuplicatesCount ? ` Skipped ${data.skippedDuplicatesCount} already assigned.` : ''
        }`
      );
      await fetchAssignments();
      onAssignmentChanged?.();
    } finally {
      setAssigning(false);
    }
  };

  const handleCopyLink = (id: string, url?: string) => {
    if (!url) return;
    navigator.clipboard?.writeText(url);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleRegenerateLink = async (id: string) => {
    const res = await authFetch(`/api/recruitment/test-assignments/${id}/regenerate-link`, { method: 'POST' });
    if (res.ok) {
      setActionMsg('New secure candidate portal token generated.');
      fetchAssignments();
    }
  };

  const handleToggleRevoke = async (a: CandidateTestAssignment) => {
    const res = await authFetch(`/api/recruitment/test-assignments/${a.id}/revoke`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ linkRevoked: !a.linkRevoked }),
    });
    if (res.ok) {
      setActionMsg(a.linkRevoked ? 'Candidate portal link reactivated.' : 'Candidate portal link revoked.');
      fetchAssignments();
    }
  };

  const handlePublishResult = async (a: CandidateTestAssignment) => {
    const res = await authFetch(`/api/recruitment/test-assignments/${a.id}/publish-results`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ published: !a.resultsPublishedToCandidate }),
    });
    if (res.ok) {
      setActionMsg(
        a.resultsPublishedToCandidate
          ? 'Result hidden from candidate portal.'
          : 'Result published to candidate portal.'
      );
      fetchAssignments();
    }
  };

  const handleSendReminder = async (id: string) => {
    const res = await authFetch(`/api/recruitment/test-assignments/${id}/remind`, { method: 'POST' });
    if (res.ok) {
      setActionMsg('Reminder notification queued/sent to candidate.');
    }
  };

  const visible = assignments.filter((a) => {
    if (!search.trim()) return true;
    const s = search.toLowerCase();
    return (
      (a.candidateName || '').toLowerCase().includes(s) ||
      (a.applicationNumber || '').toLowerCase().includes(s) ||
      (a.questionnaireTitle || '').toLowerCase().includes(s) ||
      a.assignmentNumber.toLowerCase().includes(s)
    );
  });

  const getStatusStyle = (status: string) => {
    if (status === 'PASSED') return 'bg-emerald-50 text-emerald-700 border border-emerald-200';
    if (status === 'FAILED' || status === 'EXPIRED') return 'bg-rose-50 text-rose-700 border border-rose-200';
    if (status === 'PENDING_EVALUATION') return 'bg-amber-50 text-amber-700 border border-amber-200';
    if (status === 'IN_PROGRESS') return 'bg-blue-50 text-blue-700 border border-blue-200';
    return 'bg-slate-100 text-slate-700';
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-4 h-4 text-indigo-600" />
            <span>Candidate Test Assignments & Portal Links</span>
          </h4>
          <p className="text-xs text-slate-500">
            Assign questionnaires to individual candidates, selected batches, shortlisted candidates, or all eligible vacancy applicants.
          </p>
        </div>
        <button
          type="button"
          onClick={openAssignModal}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-2xs"
        >
          <Send className="w-3.5 h-3.5" />
          <span>Assign Questionnaire</span>
        </button>
      </div>

      {actionMsg && (
        <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between">
          <span className="flex items-center gap-1.5 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            {actionMsg}
          </span>
          <button type="button" onClick={() => setActionMsg(null)} className="text-emerald-700 font-bold px-1.5">
            ×
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white p-3 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search candidate, app #, assignment..."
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
          value={filterQuestionnaireId}
          onChange={(e) => setFilterQuestionnaireId(e.target.value)}
          className="border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50"
        >
          <option value="ALL">All Questionnaires</option>
          {questionnaires.map((q) => (
            <option key={q.id} value={q.id}>
              {q.title}
            </option>
          ))}
        </select>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50"
        >
          <option value="ALL">All Assignment Statuses</option>
          <option value="ASSIGNED">Assigned</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="PENDING_EVALUATION">Pending Evaluation</option>
          <option value="PASSED">Passed</option>
          <option value="FAILED">Failed</option>
          <option value="EXPIRED">Expired</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold">
              <tr>
                <th className="py-2.5 px-4">Candidate & App #</th>
                <th className="py-2.5 px-3">Vacancy / Position</th>
                <th className="py-2.5 px-3">Questionnaire</th>
                <th className="py-2.5 px-3">Deadline & Attempts</th>
                <th className="py-2.5 px-3 text-center">Status</th>
                <th className="py-2.5 px-3 text-center">Result</th>
                <th className="py-2.5 px-4 text-right">Portal Access & Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Loading Test Assignments...
                  </td>
                </tr>
              ) : visible.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No test assignments created yet. Click "Assign Questionnaire" to dispatch test invitations.
                  </td>
                </tr>
              ) : (
                visible.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{a.candidateName}</div>
                      <div className="font-mono text-[11px] text-indigo-700">
                        {a.applicationNumber} • {a.assignmentNumber}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-slate-800">{a.vacancyTitle}</div>
                      <div className="text-[11px] text-slate-500">{a.positionTitle}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-800">{a.questionnaireTitle}</div>
                      <div className="text-[11px] text-slate-500">{a.categoryName}</div>
                    </td>
                    <td className="py-3 px-3 text-[11px] text-slate-600 tabular-nums">
                      <div>
                        {a.submissionDeadline
                          ? new Date(a.submissionDeadline).toLocaleDateString()
                          : 'No fixed deadline'}
                      </div>
                      <div className="text-slate-400 font-mono">
                        Attempts: {a.attemptsUsed} / {a.maxAttempts}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className={`px-2 py-0.5 rounded text-[11px] font-semibold ${getStatusStyle(a.assignmentStatus)}`}>
                        {a.assignmentStatus}
                      </span>
                      {a.linkRevoked && (
                        <div className="text-[10px] font-bold text-rose-600 mt-0.5">LINK REVOKED</div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-center font-mono font-bold tabular-nums">
                      {a.latestPercentage !== null && a.latestPercentage !== undefined ? (
                        <span className="text-indigo-700">{a.latestPercentage}%</span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleCopyLink(a.id, a.portalUrl)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-[11px]"
                        title="Copy Candidate Test Link"
                      >
                        {copiedId === a.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedId === a.id ? 'Copied' : 'Copy Link'}</span>
                      </button>
                      {a.portalUrl && !a.linkRevoked && (
                        <a
                          href={a.portalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold text-[11px] ml-1"
                          title="Open Candidate Assessment Portal"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Portal</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleSendReminder(a.id)}
                        className="p-1.5 text-slate-500 hover:text-indigo-600 rounded hover:bg-slate-100 ml-1"
                        title="Send Candidate Reminder"
                      >
                        <Bell className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRegenerateLink(a.id)}
                        className="p-1.5 text-slate-500 hover:text-indigo-600 rounded hover:bg-slate-100"
                        title="Regenerate Access Link"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleRevoke(a)}
                        className={`p-1.5 rounded hover:bg-slate-100 ${a.linkRevoked ? 'text-emerald-600' : 'text-rose-500'}`}
                        title={a.linkRevoked ? 'Reactivate Link' : 'Revoke Link'}
                      >
                        {a.linkRevoked ? <ShieldCheck className="w-3.5 h-3.5" /> : <ShieldOff className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePublishResult(a)}
                        className={`p-1.5 rounded hover:bg-slate-100 ${
                          a.resultsPublishedToCandidate ? 'text-emerald-600' : 'text-slate-400'
                        }`}
                        title={
                          a.resultsPublishedToCandidate
                            ? 'Results Published (Click to Hide)'
                            : 'Publish Results to Candidate Portal'
                        }
                      >
                        {a.resultsPublishedToCandidate ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bulk / Single Assign Modal */}
      <Modal
        isOpen={isAssignModalOpen}
        onClose={() => setIsAssignModalOpen(false)}
        title="Assign Questionnaire to Candidates"
        maxWidth="3xl"
      >
        <form onSubmit={handleBulkAssign} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Select Questionnaire *</label>
              <select
                required
                value={assignQuestionnaireId}
                onChange={(e) => setAssignQuestionnaireId(e.target.value)}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50"
              >
                <option value="">Choose Questionnaire...</option>
                {questionnaires.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.title} ({q.totalQuestions} Qs • {formatStatusLabel(q.status)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Target Vacancy</label>
              <select
                value={assignVacancyId}
                onChange={(e) => setAssignVacancyId(e.target.value)}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50"
              >
                <option value="">All Open Vacancies</option>
                {vacancies.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.vacancyCode} - {v.vacancyTitle}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                { key: 'SELECTED', label: 'Selected Candidates' },
                { key: 'ALL_ELIGIBLE', label: 'All Eligible Vacancy Applicants' },
                { key: 'SHORTLISTED', label: 'Shortlisted Candidates Only' },
              ] as const
            ).map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => setAssignMode(m.key)}
                className={`px-3 py-1.5 rounded-lg font-semibold border transition-colors ${
                  assignMode === m.key
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="border border-slate-200 rounded-xl overflow-hidden max-h-60 overflow-y-auto">
            {loadingEligible ? (
              <div className="p-6 text-center text-slate-400">Loading eligible applications...</div>
            ) : eligibleApps.length === 0 ? (
              <div className="p-6 text-center text-slate-400">
                No matching candidate applications found for the selected vacancy/mode.
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
                  <tr>
                    {assignMode === 'SELECTED' && (
                      <th className="py-2 px-3 w-8">
                        <input
                          type="checkbox"
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedAppIds(
                                eligibleApps.filter((a) => !a.alreadyAssigned).map((a) => a.applicationId)
                              );
                            } else {
                              setSelectedAppIds([]);
                            }
                          }}
                        />
                      </th>
                    )}
                    <th className="py-2 px-3">Candidate</th>
                    <th className="py-2 px-3">Application #</th>
                    <th className="py-2 px-3">Vacancy</th>
                    <th className="py-2 px-3">Stage</th>
                    <th className="py-2 px-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {eligibleApps.map((app) => (
                    <tr key={app.applicationId} className={app.alreadyAssigned ? 'bg-slate-50/70 opacity-60' : ''}>
                      {assignMode === 'SELECTED' && (
                        <td className="py-2 px-3">
                          <input
                            type="checkbox"
                            disabled={app.alreadyAssigned}
                            checked={selectedAppIds.includes(app.applicationId)}
                            onChange={() =>
                              setSelectedAppIds((prev) =>
                                prev.includes(app.applicationId)
                                  ? prev.filter((x) => x !== app.applicationId)
                                  : [...prev, app.applicationId]
                              )
                            }
                          />
                        </td>
                      )}
                      <td className="py-2 px-3 font-semibold text-slate-900">{app.candidateName}</td>
                      <td className="py-2 px-3 font-mono text-indigo-700">{app.applicationNumber}</td>
                      <td className="py-2 px-3 text-slate-600">{app.vacancyTitle}</td>
                      <td className="py-2 px-3">{formatStatusLabel(app.currentStage)}</td>
                      <td className="py-2 px-3 text-right">
                        {app.alreadyAssigned ? (
                          <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                            Already Assigned
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold text-emerald-700">Eligible</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Submission Deadline (Optional)</label>
              <input
                type="datetime-local"
                value={assignDeadline}
                onChange={(e) => setAssignDeadline(e.target.value)}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Max Attempts</label>
              <input
                type="number"
                min="1"
                max="10"
                value={assignMaxAttempts}
                onChange={(e) => setAssignMaxAttempts(Number(e.target.value))}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Notes</label>
              <input
                type="text"
                placeholder="Optional HR notes..."
                value={assignNotes}
                onChange={(e) => setAssignNotes(e.target.value)}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsAssignModalOpen(false)}
              className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={assigning}
              className="px-5 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-semibold disabled:opacity-50"
            >
              {assigning ? 'Assigning...' : 'Send & Generate Portal Links'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
