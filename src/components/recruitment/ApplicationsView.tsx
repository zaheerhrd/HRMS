import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { CandidateApplication, ApplicationStage, ApplicationStatus, Vacancy } from '../../types/recruitment.ts';
import {
  TrendingUp,
  Search,
  Filter,
  Kanban,
  Table as TableIcon,
  ChevronRight,
  ArrowRight,
  AlertCircle,
  Briefcase,
  Users,
  Calendar,
  Clock,
  CheckCircle,
  XCircle,
  Award,
  FileCheck,
  UserCheck,
} from 'lucide-react';
import { Modal } from '../common/Modal.tsx';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface Props {
  initialVacancyId?: string;
  onNavigateToScreening?: (applicationId?: string) => void;
  onNavigateToInterviews?: (applicationId?: string) => void;
  onNavigateToAssessments?: (applicationId?: string) => void;
  onNavigateToOffers?: (applicationId?: string) => void;
  onNavigateToPreEmployment?: (candidateId?: string) => void;
}

const STAGES: { key: ApplicationStage; label: string; color: string }[] = [
  { key: 'NEW', label: 'New Applied', color: 'border-blue-400 bg-blue-50/50' },
  { key: 'SCREENING', label: 'Screening', color: 'border-amber-400 bg-amber-50/50' },
  { key: 'SHORTLISTED', label: 'Shortlisted', color: 'border-indigo-400 bg-indigo-50/50' },
  { key: 'TEST', label: 'Assessment', color: 'border-purple-400 bg-purple-50/50' },
  { key: 'INTERVIEW', label: 'Interview', color: 'border-cyan-400 bg-cyan-50/50' },
  { key: 'SELECTION', label: 'Selection Approval', color: 'border-emerald-400 bg-emerald-50/50' },
  { key: 'OFFER', label: 'Offer Issued', color: 'border-teal-400 bg-teal-50/50' },
  { key: 'PRE_EMPLOYMENT', label: 'Verification', color: 'border-rose-400 bg-rose-50/50' },
  { key: 'JOINING', label: 'Ready to Join', color: 'border-orange-400 bg-orange-50/50' },
  { key: 'JOINED', label: 'Joined (Hired)', color: 'border-emerald-600 bg-emerald-100/50' },
];

export const ApplicationsView: React.FC<Props> = ({
  initialVacancyId,
  onNavigateToScreening,
  onNavigateToInterviews,
  onNavigateToAssessments,
  onNavigateToOffers,
  onNavigateToPreEmployment,
}) => {
  const { authFetch } = useAuth();

  const [applications, setApplications] = useState<CandidateApplication[]>([]);
  const [vacancies, setVacancies] = useState<Vacancy[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // View mode
  const [viewMode, setViewMode] = useState<'kanban' | 'table'>('kanban');

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedVacancyFilter, setSelectedVacancyFilter] = useState<string>(initialVacancyId || 'ALL');
  const [selectedStageFilter, setSelectedStageFilter] = useState<string>('ALL');

  // Modal for changing stage
  const [changingApp, setChangingApp] = useState<CandidateApplication | null>(null);
  const [targetStage, setTargetStage] = useState<ApplicationStage>('SCREENING');
  const [stageRemarks, setStageRemarks] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchApplications = async () => {
    try {
      setLoading(true);
      setError(null);
      const vQuery = selectedVacancyFilter !== 'ALL' ? `?vacancyId=${selectedVacancyFilter}` : '';
      const res = await authFetch(`/api/recruitment/applications${vQuery}`);
      if (res.ok) {
        const data = await res.json();
        setApplications(data);
      } else {
        const err = await res.json();
        setError(err.error || 'Failed to load applications');
      }
    } catch (e: any) {
      setError(e.message || 'Error fetching applications');
    } finally {
      setLoading(false);
    }
  };

  const fetchVacancies = async () => {
    try {
      const res = await authFetch('/api/recruitment/vacancies');
      if (res.ok) {
        const data = await res.json();
        setVacancies(data);
      }
    } catch (e) {
      console.error('Error fetching vacancies:', e);
    }
  };

  useEffect(() => {
    fetchVacancies();
  }, []);

  useEffect(() => {
    fetchApplications();
  }, [selectedVacancyFilter]);

  const handleUpdateStage = async () => {
    if (!changingApp) return;
    try {
      setIsSubmitting(true);
      const res = await authFetch(`/api/recruitment/applications/${changingApp.id}/stage`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentStage: targetStage,
          remarks: stageRemarks || `Transitioned to stage ${targetStage}`,
        }),
      });

      if (res.ok) {
        setChangingApp(null);
        setStageRemarks('');
        fetchApplications();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to update application stage');
      }
    } catch (e: any) {
      alert(e.message || 'Error updating stage');
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredApps = applications.filter((app) => {
    const matchesSearch =
      app.applicationNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (app.candidateName && app.candidateName.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (app.vacancyTitle && app.vacancyTitle.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesStage = selectedStageFilter === 'ALL' || app.currentStage === selectedStageFilter;
    return matchesSearch && matchesStage;
  });

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-indigo-600" />
            <span>Applications & Recruitment Pipeline</span>
          </h3>
          <p className="text-xs text-slate-500">
            Interactive visual pipeline funnel and application tracker across all progressive recruitment rounds.
          </p>
        </div>

        {/* View Switcher */}
        <div className="flex items-center gap-2">
          <div className="bg-slate-100 p-0.5 rounded-lg border border-slate-200 flex items-center">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                viewMode === 'kanban'
                  ? 'bg-white text-indigo-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Kanban className="w-3.5 h-3.5" />
              <span>Pipeline Board</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                viewMode === 'table'
                  ? 'bg-white text-indigo-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <TableIcon className="w-3.5 h-3.5" />
              <span>Table List</span>
            </button>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search applications by candidate, app number, or vacancy..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-indigo-500 focus:bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <Briefcase className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={selectedVacancyFilter}
              onChange={(e) => setSelectedVacancyFilter(e.target.value)}
              className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
            >
              <option value="ALL">All Vacancies</option>
              {vacancies.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.vacancyCode} - {v.vacancyTitle}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={selectedStageFilter}
              onChange={(e) => setSelectedStageFilter(e.target.value)}
              className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
            >
              <option value="ALL">All Stages</option>
              {STAGES.map((s) => (
                <option key={s.key} value={s.key}>{s.label}</option>
              ))}
              <option value="REJECTED">Rejected</option>
              <option value="WITHDRAWN">Withdrawn</option>
            </select>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KANBAN BOARD VIEW */}
      {viewMode === 'kanban' && (
        <div className="overflow-x-auto pb-4">
          <div className="flex gap-3 min-w-[1300px]">
            {STAGES.map((col) => {
              const colApps = filteredApps.filter((a) => a.currentStage === col.key);
              return (
                <div
                  key={col.key}
                  className="flex-1 min-w-[220px] max-w-[260px] bg-slate-50 rounded-xl border border-slate-200 p-2.5 flex flex-col max-h-[750px]"
                >
                  {/* Column Header */}
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200">
                    <span className="font-bold text-xs text-slate-800 uppercase tracking-wider truncate">
                      {col.label}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-white text-slate-700 border border-slate-200">
                      {colApps.length}
                    </span>
                  </div>

                  {/* Cards Container */}
                  <div className="flex-1 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                    {colApps.length === 0 ? (
                      <div className="py-6 text-center text-[11px] text-slate-400 italic">
                        No candidates in this stage
                      </div>
                    ) : (
                      colApps.map((app) => (
                        <div
                          key={app.id}
                          className="bg-white p-3 rounded-lg border border-slate-200 shadow-2xs hover:border-indigo-300 hover:shadow-xs transition-all space-y-2 text-xs"
                        >
                          <div className="flex items-start justify-between gap-1">
                            <span className="font-mono text-[10px] font-bold text-indigo-700">
                              {app.applicationNumber}
                            </span>
                            <span className="text-[10px] text-slate-400 font-mono">
                              {app.applicationDate}
                            </span>
                          </div>

                          <div>
                            <div className="font-bold text-slate-900 leading-snug">
                              {app.candidateName || 'Candidate'}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate mt-0.5">
                              {app.vacancyTitle || 'Vacancy'}
                            </div>
                          </div>

                          {app.totalExperienceYears && (
                            <div className="text-[11px] text-slate-600">
                              Exp: <span className="font-semibold">{app.totalExperienceYears} yrs</span>
                              {app.expectedSalary && (
                                <span className="ml-2 font-mono">
                                  • PKR {Number(app.expectedSalary).toLocaleString()}
                                </span>
                              )}
                            </div>
                          )}

                          {/* Quick Stage Actions */}
                          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setChangingApp(app);
                                setTargetStage(app.currentStage);
                              }}
                              className="text-[10px] font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-0.5"
                            >
                              <span>Move Stage</span>
                              <ChevronRight className="w-3 h-3" />
                            </button>

                            {col.key === 'SCREENING' && (
                              <button
                                type="button"
                                onClick={() => onNavigateToScreening && onNavigateToScreening(app.id)}
                                className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 text-[10px] font-semibold hover:bg-amber-100"
                              >
                                Screen
                              </button>
                            )}

                            {col.key === 'INTERVIEW' && (
                              <button
                                type="button"
                                onClick={() => onNavigateToInterviews && onNavigateToInterviews(app.id)}
                                className="px-1.5 py-0.5 rounded bg-cyan-50 text-cyan-700 text-[10px] font-semibold hover:bg-cyan-100"
                              >
                                Interview
                              </button>
                            )}

                            {col.key === 'OFFER' && (
                              <button
                                type="button"
                                onClick={() => onNavigateToOffers && onNavigateToOffers(app.id)}
                                className="px-1.5 py-0.5 rounded bg-teal-50 text-teal-700 text-[10px] font-semibold hover:bg-teal-100"
                              >
                                Offer
                              </button>
                            )}

                            {col.key === 'PRE_EMPLOYMENT' && (
                              <button
                                type="button"
                                onClick={() => onNavigateToPreEmployment && onNavigateToPreEmployment(app.candidateId)}
                                className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 text-[10px] font-semibold hover:bg-rose-100"
                              >
                                Verify
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TABLE VIEW */}
      {viewMode === 'table' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Application ID</th>
                  <th className="py-3 px-4">Candidate Name</th>
                  <th className="py-3 px-4">Target Vacancy</th>
                  <th className="py-3 px-4">Current Employer</th>
                  <th className="py-3 px-4">Application Date</th>
                  <th className="py-3 px-4 text-center">Stage</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400">
                      Loading applications...
                    </td>
                  </tr>
                ) : filteredApps.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400">
                      No applications found.
                    </td>
                  </tr>
                ) : (
                  filteredApps.map((app) => (
                    <tr key={app.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-indigo-700">
                        {app.applicationNumber}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-900">
                        {app.candidateName}
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-slate-800">{app.vacancyTitle}</div>
                        <div className="text-[11px] text-slate-400">{app.departmentName}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {app.currentEmployer || '-'}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600">
                        {app.applicationDate}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                          {formatStatusLabel(app.currentStage)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="inline-block px-2 py-0.5 rounded text-xs bg-slate-100 text-slate-700">
                          {app.applicationStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setChangingApp(app);
                            setTargetStage(app.currentStage);
                          }}
                          className="px-2.5 py-1 text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded border border-indigo-200 transition-colors"
                        >
                          Change Stage
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MOVE STAGE MODAL */}
      <Modal
        isOpen={!!changingApp}
        onClose={() => setChangingApp(null)}
        title={`Advance Recruitment Stage: ${changingApp?.candidateName}`}
      >
        {changingApp && (
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">Application Number:</span>
                <span className="font-mono font-bold text-indigo-700">{changingApp.applicationNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Vacancy:</span>
                <span className="font-semibold text-slate-900">{changingApp.vacancyTitle}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Current Stage:</span>
                <span className="font-bold text-slate-800">{formatStatusLabel(changingApp.currentStage)}</span>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">New Target Stage *</label>
              <select
                value={targetStage}
                onChange={(e) => setTargetStage(e.target.value as ApplicationStage)}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white text-xs font-semibold"
              >
                {STAGES.map((s) => (
                  <option key={s.key} value={s.key}>{s.label}</option>
                ))}
                <option value="REJECTED">Reject Candidate</option>
                <option value="WITHDRAWN">Candidate Withdrawn</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Transition Notes / Reason</label>
              <textarea
                rows={3}
                placeholder="Remarks on the candidate's stage progression..."
                value={stageRemarks}
                onChange={(e) => setStageRemarks(e.target.value)}
                className="w-full border border-slate-200 rounded-lg p-2 bg-slate-50 focus:bg-white text-xs"
              />
            </div>

            <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setChangingApp(null)}
                className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleUpdateStage}
                className="px-5 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-semibold shadow-xs disabled:opacity-50"
              >
                {isSubmitting ? 'Updating...' : 'Update Stage'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
