import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import {
  CandidateInterview,
  InterviewType,
  InterviewMode,
  InterviewStatus,
  CandidateApplication,
  Vacancy,
} from '../../types/recruitment.ts';
import {
  Calendar,
  Plus,
  Search,
  CheckCircle,
  Clock,
  Video,
  MapPin,
  Users,
  Award,
  Star,
  ChevronRight,
  AlertCircle,
  Building2,
  FileCheck,
} from 'lucide-react';
import { Modal } from '../common/Modal.tsx';
import {
  buildScheduleInterviewPayload,
  validateScheduleInterviewInput,
  type ScheduleInterviewFormState,
} from '../../utils/interviewScheduleHelper.ts';

interface Props {
  initialApplicationId?: string;
}

export const InterviewsView: React.FC<Props> = ({ initialApplicationId }) => {
  const { authFetch } = useAuth();

  const [interviews, setInterviews] = useState<CandidateInterview[]>([]);
  const [applications, setApplications] = useState<CandidateApplication[]>([]);
  const [internalEmployees, setInternalEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Search & Filter
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');

  // Modals
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [selectedInterviewForEval, setSelectedInterviewForEval] = useState<CandidateInterview | null>(null);
  const [selectedInterviewDetails, setSelectedInterviewDetails] = useState<CandidateInterview | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Schedule form state
  const [scheduleData, setScheduleData] = useState<ScheduleInterviewFormState>({
    applicationId: initialApplicationId || '',
    roundNumber: 1,
    interviewType: 'Technical Interview' as InterviewType,
    interviewMode: 'In-Person' as InterviewMode,
    scheduledDate: new Date().toISOString().split('T')[0],
    scheduledTime: '11:00',
    locationVenue: 'Head Office - Executive Conference Room 2',
    meetingLink: '',
    panelEmployeeIds: [] as string[],
    remarks: '',
  });

  // Evaluation form state
  const [evalData, setEvalData] = useState({
    technicalRating: 4,
    jobKnowledgeRating: 4,
    communicationRating: 4,
    problemSolvingRating: 4,
    leadershipRating: 3,
    culturalFitRating: 4,
    recommendation: 'SELECT' as 'SELECT' | 'REJECT' | 'HOLD' | 'FURTHER_INTERVIEW',
    strengths: '',
    weaknesses: '',
    detailedComments: '',
  });

  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [intRes, appRes, empRes] = await Promise.all([
        authFetch('/api/recruitment/interviews'),
        authFetch('/api/recruitment/applications'),
        authFetch('/api/employees'),
      ]);

      if (intRes.ok) {
        const intData = await intRes.json();
        setInterviews(Array.isArray(intData) ? intData : intData.interviews || []);
      } else {
        const intErr = await intRes.json().catch(() => ({}));
        setError(intErr.error || 'Failed to load interviews');
      }
      if (appRes.ok) {
        const appData = await appRes.json();
        setApplications(Array.isArray(appData) ? appData : appData.applications || []);
      } else {
        const appErr = await appRes.json().catch(() => ({}));
        setError((prev) => prev || appErr.error || 'Failed to load candidate applications');
      }
      if (empRes.ok) {
        const empData = await empRes.json();
        setInternalEmployees(Array.isArray(empData) ? empData : empData.employees || empData.data || []);
      }
    } catch (e: any) {
      setError(e.message || 'Error fetching interviews');
      setInterviews([]);
      setApplications([]);
      setInternalEmployees([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    if (isScheduleModalOpen && !scheduleData.applicationId && Array.isArray(applications) && applications.length > 0) {
      setScheduleData((prev) => (prev.applicationId ? prev : { ...prev, applicationId: applications[0].id }));
    }
  }, [isScheduleModalOpen, scheduleData.applicationId, applications]);

  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [evalError, setEvalError] = useState<string | null>(null);

  const handleScheduleInterview = async (e: React.FormEvent) => {
    e.preventDefault();
    setScheduleError(null);

    const payload = buildScheduleInterviewPayload(scheduleData, safeApplications);
    const validationError = validateScheduleInterviewInput(payload);
    if (validationError) {
      setScheduleError(validationError);
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await authFetch('/api/recruitment/interviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setIsScheduleModalOpen(false);
        setScheduleError(null);
        setScheduleData((prev) => ({
          ...prev,
          meetingLink: '',
          panelEmployeeIds: [],
          remarks: '',
        }));
        fetchData();
      } else {
        const err = await res.json().catch(() => ({}));
        setScheduleError(err.error || 'Failed to schedule interview');
      }
    } catch (e: any) {
      setScheduleError(e.message || 'Error scheduling interview');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitEvaluation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInterviewForEval) return;
    setEvalError(null);

    try {
      setIsSubmitting(true);
      const res = await authFetch(`/api/recruitment/interviews/${selectedInterviewForEval.id}/evaluations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(evalData),
      });

      if (res.ok) {
        setSelectedInterviewForEval(null);
        setEvalError(null);
        fetchData();
      } else {
        const err = await res.json().catch(() => ({}));
        setEvalError(err.error || 'Failed to submit evaluation');
      }
    } catch (e: any) {
      setEvalError(e.message || 'Error submitting evaluation');
    } finally {
      setIsSubmitting(false);
    }
  };

  const togglePanelEmployee = (empId: string) => {
    setScheduleData((prev) => {
      const exists = prev.panelEmployeeIds.includes(empId);
      return {
        ...prev,
        panelEmployeeIds: exists
          ? prev.panelEmployeeIds.filter((id) => id !== empId)
          : [...prev.panelEmployeeIds, empId],
      };
    });
  };

  const safeInterviews = Array.isArray(interviews) ? interviews : [];
  const safeApplications = Array.isArray(applications) ? applications : [];
  const safeEmployees = Array.isArray(internalEmployees) ? internalEmployees : [];

  const filteredInterviews = safeInterviews.filter((i) => {
    const candName = i.candidateName ? String(i.candidateName).toLowerCase() : '';
    const vacTitle = i.vacancyTitle ? String(i.vacancyTitle).toLowerCase() : '';
    const intvType = i.interviewType ? String(i.interviewType).toLowerCase() : '';
    const s = searchTerm.toLowerCase();

    const matchesSearch = candName.includes(s) || vacTitle.includes(s) || intvType.includes(s);
    const matchesType = typeFilter === 'ALL' || i.interviewType === typeFilter;
    return matchesSearch && matchesType;
  });

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Calendar className="w-5 h-5 text-indigo-600" />
            <span>Interview Management & Panel Evaluations</span>
          </h3>
          <p className="text-xs text-slate-500">
            Schedule interview rounds with internal employee panels and capture objective multi-dimensional evaluations.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setScheduleError(null);
            if (!scheduleData.applicationId && safeApplications.length > 0) {
              setScheduleData((prev) => ({ ...prev, applicationId: safeApplications[0].id }));
            }
            setIsScheduleModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Schedule Interview</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search interviews by candidate, vacancy, or round type..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-indigo-500 focus:bg-white"
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-slate-600">Round Type:</span>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
          >
            <option value="ALL">All Types</option>
            <option value="HR Interview">HR Interview</option>
            <option value="Technical Interview">Technical Interview</option>
            <option value="Department Interview">Department Interview</option>
            <option value="Management Interview">Management Interview</option>
            <option value="Final Interview">Final Interview</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Data Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">Candidate Name</th>
                <th className="py-3 px-4">Vacancy</th>
                <th className="py-3 px-4 text-center">Round</th>
                <th className="py-3 px-4">Date & Time</th>
                <th className="py-3 px-4">Mode / Venue</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-center">Rating</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    Loading interviews...
                  </td>
                </tr>
              ) : filteredInterviews.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No interviews found matching criteria.
                  </td>
                </tr>
              ) : (
                filteredInterviews.map((intv) => (
                  <tr key={intv.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      {intv.candidateName || 'Candidate'}
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-800">{intv.vacancyTitle}</div>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="font-semibold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px]">
                        R{intv.roundNumber}: {intv.interviewType}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-mono text-slate-900">{intv.scheduledDate}</div>
                      <div className="text-[10px] text-slate-400">{intv.scheduledTime}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5 text-slate-700">
                        {intv.interviewMode === 'Video Call' ? (
                          <Video className="w-3.5 h-3.5 text-blue-500" />
                        ) : (
                          <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        )}
                        <span>{intv.locationVenue || intv.interviewMode}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                        intv.interviewStatus === 'COMPLETED'
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : 'bg-amber-100 text-amber-800 border border-amber-300'
                      }`}>
                        {intv.interviewStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center font-bold text-indigo-700">
                      {intv.evaluations && intv.evaluations.length > 0 && intv.evaluations[0].averageScore ? (
                        <div className="flex items-center justify-center gap-1">
                          <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                          <span>{intv.evaluations[0].averageScore} / 5</span>
                        </div>
                      ) : (
                        <span className="text-slate-300">-</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEvalError(null);
                            setSelectedInterviewForEval(intv);
                          }}
                          className="px-2.5 py-1 text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded border border-indigo-200 transition-colors flex items-center gap-1"
                        >
                          <Award className="w-3.5 h-3.5" />
                          <span>Evaluate</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* SCHEDULE INTERVIEW MODAL */}
      <Modal
        isOpen={isScheduleModalOpen}
        onClose={() => {
          setScheduleError(null);
          setIsScheduleModalOpen(false);
        }}
        title="Schedule Candidate Interview Round"
        maxWidth="2xl"
      >
        <form onSubmit={handleScheduleInterview} className="space-y-4 text-xs">
          {scheduleError && (
            <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{scheduleError}</span>
            </div>
          )}
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Candidate Application *</label>
            <select
              required
              value={scheduleData.applicationId}
              onChange={(e) => setScheduleData({ ...scheduleData, applicationId: e.target.value })}
              className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white text-xs"
            >
              <option value="">Select Candidate Application</option>
              {safeApplications.map((app) => (
                <option key={app.id} value={app.id}>
                  {app.candidateName} - {app.applicationNumber} ({app.vacancyTitle})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Round Number *</label>
              <input
                type="number"
                min="1"
                required
                value={scheduleData.roundNumber}
                onChange={(e) => setScheduleData({ ...scheduleData, roundNumber: Number(e.target.value) })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Interview Type *</label>
              <select
                value={scheduleData.interviewType}
                onChange={(e) => setScheduleData({ ...scheduleData, interviewType: e.target.value as any })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              >
                <option value="HR Interview">HR Interview</option>
                <option value="Technical Interview">Technical Interview</option>
                <option value="Department Interview">Department Interview</option>
                <option value="Management Interview">Management Interview</option>
                <option value="Final Interview">Final Interview</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Mode *</label>
              <select
                value={scheduleData.interviewMode}
                onChange={(e) => setScheduleData({ ...scheduleData, interviewMode: e.target.value as any })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              >
                <option value="In-Person">In-Person (Office / Plant)</option>
                <option value="Video Call">Online Video Call</option>
                <option value="Phone">Telephone</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Scheduled Date *</label>
              <input
                type="date"
                required
                value={scheduleData.scheduledDate}
                onChange={(e) => setScheduleData({ ...scheduleData, scheduledDate: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Scheduled Time *</label>
              <input
                type="time"
                required
                value={scheduleData.scheduledTime}
                onChange={(e) => setScheduleData({ ...scheduleData, scheduledTime: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Location Venue / Room</label>
            <input
              type="text"
              placeholder="e.g. Conference Room B, 2nd Floor"
              value={scheduleData.locationVenue}
              onChange={(e) => setScheduleData({ ...scheduleData, locationVenue: e.target.value })}
              className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
            />
          </div>

          {scheduleData.interviewMode === 'Video Call' && (
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Video Meeting Link</label>
              <input
                type="url"
                placeholder="https://meet.google.com/... or Zoom/Teams link"
                value={scheduleData.meetingLink}
                onChange={(e) => setScheduleData({ ...scheduleData, meetingLink: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              />
            </div>
          )}

          {/* Panel Selection referencing existing Employee Master */}
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Assemble Interview Panel (Reuses Existing Employees)
            </label>
            <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-lg p-2 bg-slate-50 space-y-1">
              {safeEmployees.map((emp) => {
                const isSelected = scheduleData.panelEmployeeIds.includes(emp.id);
                return (
                  <label
                    key={emp.id}
                    className="flex items-center gap-2 p-1.5 rounded hover:bg-white cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => togglePanelEmployee(emp.id)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span className="font-semibold text-slate-800">{emp.fullName}</span>
                    <span className="text-slate-400 font-mono text-[10px]">({emp.employeeId})</span>
                    <span className="text-slate-500 text-[11px] truncate">• {emp.designationName || 'Staff'}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsScheduleModalOpen(false)}
              className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-semibold shadow-xs disabled:opacity-50"
            >
              {isSubmitting ? 'Scheduling...' : 'Confirm Schedule'}
            </button>
          </div>
        </form>
      </Modal>

      {/* STRUCTURED EVALUATION MODAL */}
      <Modal
        isOpen={!!selectedInterviewForEval}
        onClose={() => {
          setEvalError(null);
          setSelectedInterviewForEval(null);
        }}
        title={`Interview Evaluation: ${selectedInterviewForEval?.candidateName}`}
        maxWidth="2xl"
      >
        {selectedInterviewForEval && (
          <form onSubmit={handleSubmitEvaluation} className="space-y-4 text-xs">
            {evalError && (
              <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{evalError}</span>
              </div>
            )}
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex justify-between">
              <div>
                <span className="font-bold text-slate-900 block">{selectedInterviewForEval.candidateName}</span>
                <span className="text-slate-500">{selectedInterviewForEval.vacancyTitle}</span>
              </div>
              <div className="text-right">
                <span className="font-semibold text-indigo-700 block">
                  {selectedInterviewForEval.interviewType} (Round {selectedInterviewForEval.roundNumber})
                </span>
                <span className="text-slate-400 font-mono">{selectedInterviewForEval.scheduledDate}</span>
              </div>
            </div>

            {/* Ratings 1-5 */}
            <div className="space-y-2">
              <span className="font-bold text-slate-800 block">Scored Evaluation Criteria (1 = Poor, 5 = Outstanding)</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200">
                {[
                  { key: 'technicalRating', label: 'Technical Domain Knowledge' },
                  { key: 'jobKnowledgeRating', label: 'Job Knowledge & Depth' },
                  { key: 'communicationRating', label: 'Communication & Articulation' },
                  { key: 'problemSolvingRating', label: 'Problem Solving & Critical Thinking' },
                  { key: 'leadershipRating', label: 'Leadership & Accountability' },
                  { key: 'culturalFitRating', label: 'Cultural & Values Alignment' },
                ].map((item) => (
                  <div key={item.key} className="flex items-center justify-between">
                    <span className="font-medium text-slate-700">{item.label}</span>
                    <select
                      value={(evalData as any)[item.key]}
                      onChange={(e) => setEvalData({ ...evalData, [item.key]: Number(e.target.value) })}
                      className="border border-slate-200 rounded px-2 py-1 bg-white font-bold text-indigo-700"
                    >
                      <option value="5">5 - Excellent</option>
                      <option value="4">4 - Very Good</option>
                      <option value="3">3 - Satisfactory</option>
                      <option value="2">2 - Marginal</option>
                      <option value="1">1 - Unsatisfactory</option>
                    </select>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Final Panel Recommendation *</label>
              <select
                value={evalData.recommendation}
                onChange={(e) => setEvalData({ ...evalData, recommendation: e.target.value as any })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white text-xs font-bold text-slate-900"
              >
                <option value="SELECT">SELECT - Recommend for Final Hiring</option>
                <option value="FURTHER_INTERVIEW">FURTHER INTERVIEW - Schedule Additional Technical Round</option>
                <option value="HOLD">HOLD - Suitable Candidate on Standby</option>
                <option value="REJECT">REJECT - Does Not Meet Position Benchmark</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Observed Strengths</label>
                <textarea
                  rows={2}
                  placeholder="Key positive strengths demonstrated..."
                  value={evalData.strengths}
                  onChange={(e) => setEvalData({ ...evalData, strengths: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg p-2 bg-slate-50 focus:bg-white text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Development Areas / Weaknesses</label>
                <textarea
                  rows={2}
                  placeholder="Identified gaps or coaching requirements..."
                  value={evalData.weaknesses}
                  onChange={(e) => setEvalData({ ...evalData, weaknesses: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg p-2 bg-slate-50 focus:bg-white text-xs"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedInterviewForEval(null)}
                className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-semibold shadow-xs disabled:opacity-50"
              >
                {isSubmitting ? 'Saving...' : 'Submit Evaluation'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
