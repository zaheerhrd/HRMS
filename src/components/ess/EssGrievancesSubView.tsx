import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  Plus,
  Lock,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  X,
  Send,
  RefreshCw,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useEss } from './EssContext.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const EssGrievancesSubView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedEmployeeId, language } = useEss();

  const [grievances, setGrievances] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSubmitModalOpen, setIsSubmitModalOpen] = useState(false);

  // Form
  const [category, setCategory] = useState('WORKPLACE_DISPUTE');
  const [confidentiality, setConfidentiality] = useState('CONFIDENTIAL');
  const [incidentDate, setIncidentDate] = useState(new Date().toISOString().split('T')[0]);
  const [location, setLocation] = useState('Plant / Office Premises');
  const [personsInvolved, setPersonsInvolved] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const isUrdu = language === 'ur';

  const fetchGrievances = async () => {
    try {
      setLoading(true);
      const url = selectedEmployeeId
        ? `/api/ess/grievances?asEmployeeId=${selectedEmployeeId}`
        : '/api/ess/grievances';
      const res = await authFetch(url);
      if (res.ok) {
        const json = await res.json();
        setGrievances(json.grievances || []);
      }
    } catch (err) {
      console.error('Failed to load grievances:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGrievances();
  }, [selectedEmployeeId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) {
      setFeedback({ type: 'error', message: 'Detailed description is required.' });
      return;
    }

    try {
      setSubmitting(true);
      setFeedback(null);

      const res = await authFetch('/api/ess/grievances/submit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(selectedEmployeeId ? { 'x-ess-employee-id': selectedEmployeeId } : {}),
        },
        body: JSON.stringify({
          category,
          confidentiality,
          incidentDate,
          location,
          personsInvolved,
          description,
        }),
      });

      if (res.ok) {
        setFeedback({
          type: 'success',
          message: 'Grievance submitted securely. It is routed directly to the authorized Employee Relations Committee.',
        });
        await fetchGrievances();
        setTimeout(() => {
          setIsSubmitModalOpen(false);
          setFeedback(null);
          setDescription('');
          setPersonsInvolved('');
        }, 2500);
      } else {
        const err = await res.json();
        setFeedback({ type: 'error', message: err.error || 'Failed to submit grievance.' });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Network error' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            {isUrdu ? 'شکایات اور تدارک کا پورٹل' : 'My Grievances & Workplace Concerns'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Submit confidential concerns to the Employee Relations & Ethics Committee under strict privacy protection.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsSubmitModalOpen(true)}
          className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center justify-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <ShieldAlert className="w-4 h-4" />
          <span>{isUrdu ? 'نئی شکایت درج کریں' : 'Raise New Grievance'}</span>
        </button>
      </div>

      {/* Confidentiality Notice */}
      <div className="bg-amber-50/80 border border-amber-200/80 rounded-xl p-4 flex items-start gap-3">
        <Lock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div className="text-xs text-amber-900 leading-relaxed">
          <strong>Confidentiality Policy:</strong> All concerns submitted as <em>CONFIDENTIAL</em> or <em>HIGHLY CONFIDENTIAL</em> bypass standard line manager routing and are directly assigned to the Chief HR Officer and designated Disciplinary Inquiry Officers. Retaliation against any employee raising a good-faith concern is strictly prohibited by company policy.
        </div>
      </div>

      {/* Ledger Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Scale className="w-4 h-4 text-indigo-600" />
            <span>My Submitted Cases</span>
          </h3>
          <span className="text-xs text-slate-500">{grievances.length} cases</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Case #</th>
                <th className="py-3 px-4">Subject</th>
                <th className="py-3 px-4">Incident Date</th>
                <th className="py-3 px-4">Privacy Level</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Resolution Status</th>
                <th className="py-3 px-4">Submission Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-600" />
                    <span>Loading cases...</span>
                  </td>
                </tr>
              ) : grievances.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No grievances or complaints submitted.
                  </td>
                </tr>
              ) : (
                grievances.map((g: any) => {
                  const statusColors: Record<string, string> = {
                    SUBMITTED: 'bg-amber-50 text-amber-700 border-amber-200',
                    UNDER_REVIEW: 'bg-sky-50 text-sky-700 border-sky-200',
                    INVESTIGATION: 'bg-purple-50 text-purple-700 border-purple-200',
                    RESOLVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                    CLOSED: 'bg-slate-100 text-slate-600 border-slate-200',
                  };

                  return (
                    <tr key={g.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {g.caseNumber}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-800">
                        {g.subject}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {formatDate(g.incidentDate)}
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                          <Lock className="w-2.5 h-2.5" />
                          <span>{g.confidentialityLevel || 'CONFIDENTIAL'}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${statusColors[g.status] || 'bg-slate-50 text-slate-700'}`}>
                          {formatStatusLabel(g.status)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600 max-w-xs truncate">
                        {g.resolutionSummary || 'Case under confidential committee review'}
                      </td>
                      <td className="py-3 px-4 text-slate-400">
                        {formatDate(g.createdAt)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Raise Grievance */}
      {isSubmitModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-600" />
                <span>Submit Confidential Grievance</span>
              </h3>
              <button
                onClick={() => setIsSubmitModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 mt-4">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Grievance Category *</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 bg-white"
                >
                  <option value="WORKPLACE_DISPUTE">Workplace Dispute / Peer Conflict</option>
                  <option value="SUPERVISOR_CONCERN">Supervisor / Management Concern</option>
                  <option value="HARASSMENT_MISCONDUCT">Harassment / Code of Conduct Breach</option>
                  <option value="WORKING_CONDITIONS">Working Conditions / Plant Safety</option>
                  <option value="SALARY_PAYMENT_DISPUTE">Salary / Overtime Calculation Concern</option>
                  <option value="DISCRIMINATION">Discrimination / Unfair Treatment</option>
                  <option value="OTHER">Other Grievance</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Confidentiality Preference *</label>
                <select
                  value={confidentiality}
                  onChange={(e) => setConfidentiality(e.target.value)}
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 bg-white"
                >
                  <option value="NORMAL">Normal (Accessible by Department Head & HR)</option>
                  <option value="CONFIDENTIAL">Confidential (Accessible only by Head of HR)</option>
                  <option value="HIGHLY_CONFIDENTIAL">Highly Confidential (Chief Executive & HR Legal only)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Incident Date</label>
                  <input
                    type="date"
                    value={incidentDate}
                    onChange={(e) => setIncidentDate(e.target.value)}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Location of Incident</label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g. Warehouse Sector 2"
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Persons Involved / Witnesses (Optional)</label>
                <input
                  type="text"
                  value={personsInvolved}
                  onChange={(e) => setPersonsInvolved(e.target.value)}
                  placeholder="Names or designations of individuals involved..."
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Detailed Description of Concern *</label>
                <textarea
                  required
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="State the facts clearly, including what happened, sequence of events, and desired outcome..."
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {feedback && (
                <div
                  className={`p-3 rounded-lg text-xs font-medium flex items-center gap-2 ${
                    feedback.type === 'success'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-rose-50 text-rose-800 border border-rose-200'
                  }`}
                >
                  {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                  <span>{feedback.message}</span>
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsSubmitModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Submitting...' : 'Submit Grievance'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
