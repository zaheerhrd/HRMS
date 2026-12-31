import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { CandidateScreening, CandidateApplication } from '../../types/recruitment.ts';
import {
  FileCheck,
  CheckCircle,
  XCircle,
  Clock,
  Search,
  Filter,
  AlertCircle,
  Plus,
  UserCheck,
  Check,
  X,
  HelpCircle,
  Briefcase,
} from 'lucide-react';
import { Modal } from '../common/Modal.tsx';

interface Props {
  initialApplicationId?: string;
  onNavigateToInterviews?: () => void;
  onNavigateToAssessments?: () => void;
}

export const ScreeningView: React.FC<Props> = ({
  initialApplicationId,
  onNavigateToInterviews,
  onNavigateToAssessments,
}) => {
  const { authFetch } = useAuth();

  const [screenings, setScreenings] = useState<any[]>([]);
  const [pendingApplications, setPendingApplications] = useState<CandidateApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Active tab: 'queue' vs 'history'
  const [activeTab, setActiveTab] = useState<'queue' | 'history'>('queue');
  const [searchTerm, setSearchTerm] = useState('');

  // Screening Modal
  const [selectedAppToScreen, setSelectedAppToScreen] = useState<CandidateApplication | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    qualificationMatch: true,
    experienceMatch: true,
    skillsMatch: true,
    salaryFit: true,
    noticePeriodAcceptable: true,
    screeningResult: 'PASS' as 'PASS' | 'FAIL' | 'HOLD',
    recommendation: 'PROCEED_TO_INTERVIEW' as 'PROCEED_TO_TEST' | 'PROCEED_TO_INTERVIEW' | 'SHORTLIST' | 'REJECT',
    comments: '',
  });

  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [scrRes, appRes] = await Promise.all([
        authFetch('/api/recruitment/screenings'),
        authFetch('/api/recruitment/applications'),
      ]);

      if (scrRes.ok) setScreenings(await scrRes.json());
      if (appRes.ok) {
        const allApps: CandidateApplication[] = await appRes.json();
        // Pending screening: stage is NEW or SCREENING
        const pending = allApps.filter((a) => a.currentStage === 'NEW' || a.currentStage === 'SCREENING');
        setPendingApplications(pending);

        if (initialApplicationId) {
          const match = allApps.find((a) => a.id === initialApplicationId);
          if (match) setSelectedAppToScreen(match);
        }
      }
    } catch (e: any) {
      setError(e.message || 'Error loading screenings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleSubmitScreening = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAppToScreen) return;

    try {
      setIsSubmitting(true);
      const res = await authFetch('/api/recruitment/screenings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          applicationId: selectedAppToScreen.id,
          ...formData,
        }),
      });

      if (res.ok) {
        setSelectedAppToScreen(null);
        fetchData();
        setFormData({
          qualificationMatch: true,
          experienceMatch: true,
          skillsMatch: true,
          salaryFit: true,
          noticePeriodAcceptable: true,
          screeningResult: 'PASS',
          recommendation: 'PROCEED_TO_INTERVIEW',
          comments: '',
        });
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to submit screening');
      }
    } catch (e: any) {
      alert(e.message || 'Error submitting screening');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <FileCheck className="w-5 h-5 text-indigo-600" />
            <span>Candidate Screening</span>
          </h3>
          <p className="text-xs text-slate-500">
            Initial qualification, experience, skills, and compensation fit evaluation before scheduling tests or interviews.
          </p>
        </div>

        {/* Tab switch */}
        <div className="flex items-center gap-2">
          <div className="bg-slate-100 p-0.5 rounded-lg border border-slate-200 flex items-center">
            <button
              type="button"
              onClick={() => setActiveTab('queue')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                activeTab === 'queue'
                  ? 'bg-white text-indigo-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>Screening Queue</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-indigo-50 text-indigo-700 font-bold">
                {pendingApplications.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                activeTab === 'history'
                  ? 'bg-white text-indigo-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>Screening History</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-slate-200 text-slate-700 font-bold">
                {screenings.length}
              </span>
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* SCREENING QUEUE */}
      {activeTab === 'queue' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800">
              Applications Awaiting Screening ({pendingApplications.length})
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/50 text-slate-500 font-semibold uppercase tracking-wider border-b border-slate-100">
                <tr>
                  <th className="py-2.5 px-4">App ID</th>
                  <th className="py-2.5 px-4">Candidate</th>
                  <th className="py-2.5 px-4">Applied Vacancy</th>
                  <th className="py-2.5 px-4">Current Employer</th>
                  <th className="py-2.5 px-4 text-center">Experience</th>
                  <th className="py-2.5 px-4">Expected Salary</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      Loading queue...
                    </td>
                  </tr>
                ) : pendingApplications.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      No applications currently awaiting screening.
                    </td>
                  </tr>
                ) : (
                  pendingApplications.map((app) => (
                    <tr key={app.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-indigo-700">
                        {app.applicationNumber}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-900">
                        {app.candidateName}
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-slate-800">{app.vacancyTitle}</div>
                        <div className="text-[10px] text-slate-400">{app.departmentName}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {app.currentEmployer || '-'}
                      </td>
                      <td className="py-3 px-4 text-center font-semibold text-slate-800">
                        {app.totalExperienceYears ? `${app.totalExperienceYears} yrs` : '-'}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-800">
                        {app.expectedSalary ? `PKR ${Number(app.expectedSalary).toLocaleString()}` : '-'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedAppToScreen(app)}
                          className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 shadow-2xs transition-colors"
                        >
                          Perform Screening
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

      {/* SCREENING HISTORY */}
      {activeTab === 'history' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800">
              Completed Candidate Screenings ({screenings.length})
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/50 text-slate-500 font-semibold uppercase tracking-wider border-b border-slate-100">
                <tr>
                  <th className="py-2.5 px-4">Candidate & Application</th>
                  <th className="py-2.5 px-4">Target Vacancy</th>
                  <th className="py-2.5 px-4">Screening Date</th>
                  <th className="py-2.5 px-4 text-center">Fit Criteria</th>
                  <th className="py-2.5 px-4 text-center">Result</th>
                  <th className="py-2.5 px-4 text-center">Recommendation</th>
                  <th className="py-2.5 px-4">Comments</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      Loading history...
                    </td>
                  </tr>
                ) : screenings.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      No screening records completed yet.
                    </td>
                  </tr>
                ) : (
                  screenings.map((scr) => (
                    <tr key={scr.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{scr.candidateName || 'Candidate'}</div>
                        <div className="text-[10px] text-indigo-700 font-mono">{scr.applicationNumber}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-800">
                        {scr.vacancyTitle || 'Vacancy'}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600">
                        {scr.screeningDate}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <span title="Qualification" className={`w-4 h-4 rounded text-[9px] flex items-center justify-center font-bold ${scr.qualificationMatch ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>Q</span>
                          <span title="Experience" className={`w-4 h-4 rounded text-[9px] flex items-center justify-center font-bold ${scr.experienceMatch ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>E</span>
                          <span title="Skills" className={`w-4 h-4 rounded text-[9px] flex items-center justify-center font-bold ${scr.skillsMatch ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>S</span>
                          <span title="Salary Fit" className={`w-4 h-4 rounded text-[9px] flex items-center justify-center font-bold ${scr.salaryFit ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>$</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          scr.screeningResult === 'PASS'
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                            : scr.screeningResult === 'HOLD'
                            ? 'bg-amber-100 text-amber-800 border border-amber-300'
                            : 'bg-red-100 text-red-800 border border-red-300'
                        }`}>
                          {scr.screeningResult}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center font-semibold text-slate-800">
                        {scr.recommendation?.replace(/_/g, ' ')}
                      </td>
                      <td className="py-3 px-4 text-slate-600 max-w-xs truncate">
                        {scr.comments || '-'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SCREENING EVALUATION MODAL */}
      <Modal
        isOpen={!!selectedAppToScreen}
        onClose={() => setSelectedAppToScreen(null)}
        title={`Candidate Screening: ${selectedAppToScreen?.candidateName}`}
        maxWidth="2xl"
      >
        {selectedAppToScreen && (
          <form onSubmit={handleSubmitScreening} className="space-y-4 text-xs">
            {/* Candidate Header */}
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 grid grid-cols-2 gap-2">
              <div>
                <span className="text-slate-400 block text-[10px]">Application ID</span>
                <span className="font-mono font-bold text-indigo-700">{selectedAppToScreen.applicationNumber}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Target Vacancy</span>
                <span className="font-semibold text-slate-900">{selectedAppToScreen.vacancyTitle}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Total Experience</span>
                <span className="font-semibold text-slate-800">{selectedAppToScreen.totalExperienceYears || '0'} Years</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Expected Salary</span>
                <span className="font-mono font-bold text-slate-900">
                  {selectedAppToScreen.expectedSalary ? `PKR ${Number(selectedAppToScreen.expectedSalary).toLocaleString()}` : '-'}
                </span>
              </div>
            </div>

            {/* Checklist Checkboxes */}
            <div className="space-y-2">
              <span className="font-bold text-slate-800 block">Candidate Requirement Verification</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-slate-50 p-3 rounded-lg border border-slate-200">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.qualificationMatch}
                    onChange={(e) => setFormData({ ...formData, qualificationMatch: e.target.checked })}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="text-slate-700 font-medium">Educational Qualification Match</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.experienceMatch}
                    onChange={(e) => setFormData({ ...formData, experienceMatch: e.target.checked })}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="text-slate-700 font-medium">Relevant Experience Match</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.skillsMatch}
                    onChange={(e) => setFormData({ ...formData, skillsMatch: e.target.checked })}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="text-slate-700 font-medium">Core Technical Skills Match</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.salaryFit}
                    onChange={(e) => setFormData({ ...formData, salaryFit: e.target.checked })}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="text-slate-700 font-medium">Salary Expectations Fit Budget</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={formData.noticePeriodAcceptable}
                    onChange={(e) => setFormData({ ...formData, noticePeriodAcceptable: e.target.checked })}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="text-slate-700 font-medium">Notice Period Acceptable for Department</span>
                </label>
              </div>
            </div>

            {/* Decision & Recommendation */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Screening Result *</label>
                <select
                  value={formData.screeningResult}
                  onChange={(e) => setFormData({ ...formData, screeningResult: e.target.value as any })}
                  className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white text-xs font-semibold"
                >
                  <option value="PASS">PASS (Proceed to Next Round)</option>
                  <option value="HOLD">HOLD (Keep in Talent Pool)</option>
                  <option value="FAIL">FAIL (Not Suitable)</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Recruiter Recommendation *</label>
                <select
                  value={formData.recommendation}
                  onChange={(e) => setFormData({ ...formData, recommendation: e.target.value as any })}
                  className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white text-xs font-semibold"
                >
                  <option value="PROCEED_TO_INTERVIEW">Schedule Interview</option>
                  <option value="PROCEED_TO_TEST">Conduct Technical Test</option>
                  <option value="SHORTLIST">Add to Shortlist</option>
                  <option value="REJECT">Reject Application</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Screening Notes & Feedback</label>
              <textarea
                rows={3}
                required
                placeholder="Remarks regarding initial phone screen, communication, strengths, and fit..."
                value={formData.comments}
                onChange={(e) => setFormData({ ...formData, comments: e.target.value })}
                className="w-full border border-slate-200 rounded-lg p-2 bg-slate-50 focus:bg-white text-xs"
              />
            </div>

            <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedAppToScreen(null)}
                className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-semibold shadow-xs disabled:opacity-50"
              >
                {isSubmitting ? 'Submitting...' : 'Submit Screening Decision'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
