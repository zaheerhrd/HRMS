import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useMss } from './MssContext';
import {
  GraduationCap,
  Plus,
  Search,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Calendar,
  User,
  Users,
  Building2,
  FileText,
  Shield,
  Tag,
} from 'lucide-react';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface TrainingRequestItem {
  id: string;
  trainingProgramId?: string;
  trainingTitle?: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  departmentName?: string;
  category?: string;
  justification?: string;
  status: string;
  requestedDate: string;
}

export const MssTrainingRequestsSubView: React.FC = () => {
  const { authFetch } = useAuth();
  const { activeManagerId, managerProfile } = useMss();

  const [requests, setRequests] = useState<TrainingRequestItem[]>([]);
  const [teamMembers, setTeamMembers] = useState<Array<{ id: string; fullName: string; employeeId: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<string[]>([]);
  const [programTitle, setProgramTitle] = useState('');
  const [category, setCategory] = useState('TECHNICAL');
  const [justification, setJustification] = useState('');
  const [isMandatory, setIsMandatory] = useState(false);
  const [targetDate, setTargetDate] = useState(
    new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0]
  );
  const [submitting, setSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const fetchTrainingData = async () => {
    try {
      setLoading(true);
      setError(null);
      const queryParam = activeManagerId ? `?asManagerId=${activeManagerId}` : '';

      const [reqsRes, teamRes] = await Promise.all([
        authFetch(`/api/mss/training/requests${queryParam}`),
        authFetch(`/api/mss/team${queryParam}`),
      ]);

      if (reqsRes.ok) {
        const data = await reqsRes.json();
        setRequests(data || []);
      }

      if (teamRes.ok) {
        const tData = await teamRes.json();
        setTeamMembers(tData || []);
      }
    } catch (e: any) {
      setError(e.message || 'Failed to load training requests');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTrainingData();
  }, [activeManagerId]);

  const handleToggleSelectEmployee = (id: string) => {
    setSelectedEmployeeIds((prev) =>
      prev.includes(id) ? prev.filter((e) => e !== id) : [...prev, id]
    );
  };

  const handleSelectAllTeam = () => {
    if (selectedEmployeeIds.length === teamMembers.length) {
      setSelectedEmployeeIds([]);
    } else {
      setSelectedEmployeeIds(teamMembers.map((m) => m.id));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedEmployeeIds.length === 0) {
      alert('Please select at least one employee from your team.');
      return;
    }
    if (!programTitle.trim() || !justification.trim()) {
      alert('Training program title and business justification are required.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await authFetch(
        `/api/mss/training/requests${activeManagerId ? `?asManagerId=${activeManagerId}` : ''}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            employeeIds: selectedEmployeeIds,
            title: programTitle.trim(),
            category,
            justification: justification.trim(),
            isMandatory,
            targetDate,
          }),
        }
      );

      if (res.ok) {
        setSuccessMessage(
          `Training recommendation submitted for ${selectedEmployeeIds.length} employee(s) to HR Training & Development.`
        );
        setIsModalOpen(false);
        setSelectedEmployeeIds([]);
        setProgramTitle('');
        setJustification('');
        await fetchTrainingData();
        setTimeout(() => setSuccessMessage(null), 4000);
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to submit training recommendation');
      }
    } catch (e: any) {
      alert(e.message || 'Error submitting training recommendation');
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = requests.filter(
    (r) =>
      r.employeeName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.employeeCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (r.trainingTitle && r.trainingTitle.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white flex items-center justify-center font-bold shadow-xs">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 tracking-tight">
                Team Training & Development
              </h2>
              <p className="text-xs text-slate-500">
                Recommend mandatory safety, technical and operational skill development programs for your team
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end md:self-center">
          <button
            type="button"
            onClick={fetchTrainingData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Recommend Training</span>
          </button>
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
            placeholder="Search training requests..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
          />
        </div>
        <span className="text-xs text-slate-500 font-medium">
          {filtered.length} training request(s)
        </span>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400 text-xs flex flex-col items-center justify-center gap-2">
            <RefreshCw className="w-6 h-6 animate-spin text-emerald-500" />
            <span>Loading training requests...</span>
          </div>
        ) : error ? (
          <div className="p-8 text-center text-rose-600 text-xs flex flex-col items-center justify-center gap-2">
            <AlertCircle className="w-6 h-6" />
            <span>{error}</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-slate-400 text-xs flex flex-col items-center justify-center gap-2">
            <GraduationCap className="w-8 h-8 text-slate-300" />
            <span className="font-semibold text-slate-700 text-sm">No Training Requests</span>
            <span>You have not submitted training recommendations for your team yet. Click "Recommend Training" to get started.</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Training Program</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Target Date</th>
                  <th className="py-3 px-4">Justification</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">{r.employeeName}</div>
                      <div className="text-[11px] text-slate-500">
                        {r.employeeCode} • {r.departmentName || 'Operations'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-slate-800">
                      {r.trainingTitle || 'Industrial Safety & Machine Operation'}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                        {formatStatusLabel(r.category || 'TECHNICAL')}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">
                      {r.requestedDate || 'Within Q4'}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 max-w-xs truncate" title={r.justification}>
                      {r.justification || 'Mandatory operational skill upgrade'}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                        {formatStatusLabel(r.status || 'PENDING_HR')}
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
            <div className="p-4 bg-gradient-to-r from-emerald-600 to-teal-700 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-emerald-200" />
                <h3 className="font-bold text-sm">Recommend Training for Team Members</h3>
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
              {/* Multi-employee selection */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Select Team Members * ({selectedEmployeeIds.length} selected)
                  </label>
                  <button
                    type="button"
                    onClick={handleSelectAllTeam}
                    className="text-[11px] font-semibold text-emerald-600 hover:text-emerald-700 cursor-pointer"
                  >
                    {selectedEmployeeIds.length === teamMembers.length
                      ? 'Deselect All'
                      : 'Select All Team'}
                  </button>
                </div>
                <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-lg p-2 space-y-1 bg-slate-50/50 text-xs">
                  {teamMembers.map((m) => {
                    const isSelected = selectedEmployeeIds.includes(m.id);
                    return (
                      <label
                        key={m.id}
                        className={`flex items-center gap-2 p-1.5 rounded cursor-pointer transition-colors ${
                          isSelected ? 'bg-emerald-50 text-emerald-900 font-semibold' : 'hover:bg-slate-100'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelectEmployee(m.id)}
                          className="rounded text-emerald-600 focus:ring-emerald-500"
                        />
                        <span>{m.fullName}</span>
                        <span className="font-mono text-[11px] text-slate-400">({m.employeeId})</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Training Program / Topic Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Injection Molding Machine Maintenance & Safety Standards"
                  value={programTitle}
                  onChange={(e) => setProgramTitle(e.target.value)}
                  className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Training Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  >
                    <option value="TECHNICAL">Technical & Machine Skills</option>
                    <option value="SAFETY">Safety, Fire Drill & PPE</option>
                    <option value="QUALITY">Quality Control & ISO Standards</option>
                    <option value="COMPLIANCE">Legal, EOBI & Labour Compliance</option>
                    <option value="MANAGEMENT">Supervisory & Leadership</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Proposed Target Date
                  </label>
                  <input
                    type="date"
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
                    className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Business Justification & Expected Operational Benefit *
                </label>
                <textarea
                  rows={2}
                  required
                  placeholder="State the observed skill gap and how this training will improve output quality, safety or machine efficiency..."
                  value={justification}
                  onChange={(e) => setJustification(e.target.value)}
                  className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <label className="flex items-center gap-2 p-2 rounded-lg bg-amber-50 border border-amber-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isMandatory}
                  onChange={(e) => setIsMandatory(e.target.checked)}
                  className="rounded text-amber-600 focus:ring-amber-500"
                />
                <div>
                  <span className="text-xs font-semibold text-amber-900 block">Mark as Mandatory Training</span>
                  <span className="text-[10px] text-amber-700">Required for job confirmation, safety certification or operational compliance</span>
                </div>
              </label>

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
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs"
                >
                  {submitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>Submit Recommendation</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
