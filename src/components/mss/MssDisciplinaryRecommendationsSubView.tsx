import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useMss } from './MssContext';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { formatDate } from '../../utils/dateUtils';
import {
  AlertTriangle,
  Plus,
  Search,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Calendar,
  User,
  Building2,
  ShieldAlert,
  Info,
  Scale,
  FileWarning,
} from 'lucide-react';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface DisciplinaryRecord {
  id: string;
  caseNumber?: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  departmentName?: string;
  violationType?: string;
  description?: string;
  incidentDate?: string;
  status: string;
  createdAt: string;
}

export const MssDisciplinaryRecommendationsSubView: React.FC = () => {
  const { authFetch } = useAuth();
  const { activeManagerId, managerProfile } = useMss();

  const [records, setRecords] = useState<DisciplinaryRecord[]>([]);
  const [teamMembers, setTeamMembers] = useState<Array<{ id: string; fullName: string; employeeId: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  // Form Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [employeeId, setEmployeeId] = useState('');
  const [incidentDate, setIncidentDate] = useState(
    new Date().toISOString().split('T')[0]
  );
  const [violationType, setViolationType] = useState('UNAUTHORIZED_ABSENCE');
  const [description, setDescription] = useState('');
  const [witnesses, setWitnesses] = useState('');
  const [recommendation, setRecommendation] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const fetchDisciplinaryData = async () => {
    try {
      setLoading(true);
      setError(null);
      const queryParam = activeManagerId ? `?asManagerId=${activeManagerId}` : '';

      const [casesRes, teamRes] = await Promise.all([
        authFetch(`/api/mss/discipline/recommendations${queryParam}`),
        authFetch(`/api/mss/team${queryParam}`),
      ]);

      if (casesRes.ok) {
        const data = await casesRes.json();
        setRecords(data || []);
      }

      if (teamRes.ok) {
        const tData = await teamRes.json();
        setTeamMembers(tData || []);
        if (tData.length > 0 && !employeeId) {
          setEmployeeId(tData[0].id);
        }
      }
    } catch (e: any) {
      setError(e.message || 'Failed to load disciplinary recommendations');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDisciplinaryData();
  }, [activeManagerId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employeeId || !description.trim()) {
      alert('Please select an employee and provide an incident description.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await authFetch(
        `/api/mss/discipline/recommendations${activeManagerId ? `?asManagerId=${activeManagerId}` : ''}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            employeeId,
            incidentDate,
            violationType,
            description: description.trim(),
            witnesses: witnesses.trim() || undefined,
            recommendation: recommendation.trim() || undefined,
          }),
        }
      );

      if (res.ok) {
        setSuccessMessage('Incident report and disciplinary recommendation submitted for HR review.');
        setIsModalOpen(false);
        setDescription('');
        setWitnesses('');
        setRecommendation('');
        await fetchDisciplinaryData();
        setTimeout(() => setSuccessMessage(null), 4000);
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to submit recommendation');
      }
    } catch (e: any) {
      alert(e.message || 'Error submitting report');
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = records.filter(
    (r) =>
      r.employeeName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.employeeCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (r.violationType && r.violationType.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-rose-600 to-rose-800 text-white flex items-center justify-center font-bold shadow-xs">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 tracking-tight">
                Disciplinary Recommendations
              </h2>
              <p className="text-xs text-slate-500">
                Confidential incident reporting and disciplinary referrals for HR initial review and investigation
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end md:self-center">
          <button
            type="button"
            onClick={fetchDisciplinaryData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Report Incident / Recommend Review</span>
          </button>
        </div>
      </div>

      {/* Compliance Notice */}
      <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-3.5 flex items-start gap-3">
        <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <div className="text-xs text-amber-900 leading-relaxed">
          <strong>HR Compliance Policy:</strong> A Manager’s recommendation is a factual reporting of events, not a finding of guilt. Managers cannot unilaterally issue show-cause notices, deduct salary, or impose penalties. All submissions are directed to HR for formal preliminary inquiry and due process.
        </div>
      </div>

      {successMessage && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-medium flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Search Bar */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-2xs flex items-center justify-between">
        <div className="relative max-w-md w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search incident reports..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500/30"
          />
        </div>
        <span className="text-xs text-slate-500 font-medium">
          {filtered.length} report(s)
        </span>
      </div>

      {/* Records Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400 text-xs flex flex-col items-center justify-center gap-2">
            <RefreshCw className="w-6 h-6 animate-spin text-rose-500" />
            <span>Loading disciplinary records...</span>
          </div>
        ) : error ? (
          <div className="p-8 text-center text-rose-600 text-xs flex flex-col items-center justify-center gap-2">
            <AlertCircle className="w-6 h-6" />
            <span>{error}</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-slate-400 text-xs flex flex-col items-center justify-center gap-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-500" />
            <span className="font-semibold text-slate-700 text-sm">No Disciplinary Issues Reported</span>
            <span>Your team has no open disciplinary cases or pending incident referrals.</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3 px-4">Case #</th>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Incident Date</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">HR Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-semibold text-rose-700">
                      {r.caseNumber || 'DISC-REPORT'}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">{r.employeeName}</div>
                      <div className="text-[11px] text-slate-500">
                        {r.employeeCode} • {r.departmentName || 'Operations'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-700">
                      {formatDate(r.incidentDate || r.createdAt)}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-800 border border-rose-200">
                        {r.violationType || 'MISCONDUCT'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 max-w-sm">
                      <div className="text-slate-800 line-clamp-2">{r.description}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                        {formatStatusLabel(r.status || 'UNDER_HR_REVIEW')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-xl w-full border border-slate-200 shadow-xl overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-4 bg-gradient-to-r from-rose-600 to-rose-800 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-rose-200" />
                <h3 className="font-bold text-sm">Report Incident / Disciplinary Recommendation</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Employee *
                </label>
                <EmployeeSearchSelect
                  employees={teamMembers}
                  value={employeeId}
                  onChange={(val) => setEmployeeId(val)}
                  placeholder="Search team member by ID or name..."
                  emptyLabel="Select Employee from Your Team"
                  size="sm"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Incident Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={incidentDate}
                    onChange={(e) => setIncidentDate(e.target.value)}
                    className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Alleged Violation Category *
                  </label>
                  <select
                    value={violationType}
                    onChange={(e) => setViolationType(e.target.value)}
                    className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none"
                  >
                    <option value="UNAUTHORIZED_ABSENCE">Unauthorized Absence / Habitual Late</option>
                    <option value="INSUBORDINATION">Insubordination / Non-Compliance</option>
                    <option value="SAFETY_VIOLATION">Safety & PPE Non-Compliance</option>
                    <option value="DAMAGE_PROPERTY">Damage to Plant / Machinery / Mold</option>
                    <option value="MISCONDUCT">General Misconduct / Workplace Disruption</option>
                    <option value="NEGLIGENCE">Dereliction of Duty / Negligence</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Detailed Description of Incident *
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder="State the facts clearly: date, time, specific shift, observed behavior, machine or section affected..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Witnesses (Optional)
                </label>
                <input
                  type="text"
                  placeholder="Names / Employee IDs of co-workers or supervisors present..."
                  value={witnesses}
                  onChange={(e) => setWitnesses(e.target.value)}
                  className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Manager's Recommendation
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Recommend verbal counselling, retraining on machine safety, or formal HR investigation..."
                  value={recommendation}
                  onChange={(e) => setRecommendation(e.target.value)}
                  className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs"
                >
                  {submitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>Submit to HR</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
