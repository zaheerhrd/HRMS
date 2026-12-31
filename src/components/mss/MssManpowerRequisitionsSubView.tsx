import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useMss } from './MssContext';
import {
  Users2,
  Plus,
  Search,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Calendar,
  Building2,
  Briefcase,
  TrendingUp,
  DollarSign,
  FileText,
} from 'lucide-react';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface RequisitionItem {
  id: string;
  requisitionCode?: string;
  requisitionNumber?: string;
  jobTitle?: string;
  positionTitle?: string;
  designationName?: string;
  departmentId?: string;
  departmentName?: string;
  requiredHeadcount: number;
  employmentType?: string;
  requisitionType?: string;
  requiredDate?: string;
  targetJoiningDate?: string;
  justification?: string;
  justificationReason?: string;
  status: string;
  createdAt?: string;
  requestDate?: string;
}

export const MssManpowerRequisitionsSubView: React.FC = () => {
  const { authFetch } = useAuth();
  const { activeManagerId, managerProfile } = useMss();

  const [requisitions, setRequisitions] = useState<RequisitionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  // Create Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    jobTitle: '',
    departmentId: managerProfile?.departmentId || '',
    requiredHeadcount: 1,
    employmentType: 'PERMANENT',
    isReplacement: false,
    replacementEmployeeName: '',
    requiredDate: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
    justification: '',
    requiredSkills: '',
    minSalary: '',
    maxSalary: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const fetchRequisitions = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await authFetch(
        `/api/mss/requisitions${activeManagerId ? `?asManagerId=${activeManagerId}` : ''}`
      );
      if (res.ok) {
        const data = await res.json();
        setRequisitions(data || []);
      } else {
        const err = await res.json();
        setError(err.error || 'Failed to fetch manpower requisitions');
      }
    } catch (e: any) {
      setError(e.message || 'Error loading requisitions');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequisitions();
    if (managerProfile?.departmentId) {
      setFormData((prev) => ({ ...prev, departmentId: managerProfile.departmentId || '' }));
    }
  }, [activeManagerId, managerProfile]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.jobTitle.trim() || !formData.justification.trim()) {
      alert('Job Title and Business Justification are required.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await authFetch(
        `/api/mss/requisitions${activeManagerId ? `?asManagerId=${activeManagerId}` : ''}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(formData),
        }
      );

      if (res.ok) {
        setSuccessMessage('Manpower requisition submitted successfully for HR / Management review.');
        setIsModalOpen(false);
        setFormData({
          jobTitle: '',
          departmentId: managerProfile?.departmentId || '',
          requiredHeadcount: 1,
          employmentType: 'PERMANENT',
          isReplacement: false,
          replacementEmployeeName: '',
          requiredDate: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
          justification: '',
          requiredSkills: '',
          minSalary: '',
          maxSalary: '',
        });
        await fetchRequisitions();
        setTimeout(() => setSuccessMessage(null), 4000);
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to create requisition');
      }
    } catch (e: any) {
      alert(e.message || 'Error submitting requisition');
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = requisitions.filter((r) => {
    if (!searchTerm || !searchTerm.trim()) return true;
    const term = searchTerm.trim().toLowerCase();
    const title = (r.jobTitle || r.positionTitle || r.designationName || '').toLowerCase();
    const code = (r.requisitionCode || r.requisitionNumber || '').toLowerCase();
    const dept = (r.departmentName || '').toLowerCase();
    return title.includes(term) || code.includes(term) || dept.includes(term);
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'APPROVED':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case 'REJECTED':
        return 'bg-rose-100 text-rose-800 border-rose-200';
      case 'IN_PROGRESS':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      default:
        return 'bg-amber-100 text-amber-800 border-amber-200';
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white flex items-center justify-center font-bold shadow-xs">
              <Users2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 tracking-tight">
                Departmental Manpower Requisitions
              </h2>
              <p className="text-xs text-slate-500">
                Raise and track hiring requisitions for authorized positions in your department
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end md:self-center">
          <button
            type="button"
            onClick={fetchRequisitions}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Raise Manpower Requisition</span>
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
            placeholder="Search requisitions by job title or code..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30"
          />
        </div>
        <span className="text-xs text-slate-500 font-medium">
          {filtered.length} requisition(s)
        </span>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400 text-xs flex flex-col items-center justify-center gap-2">
            <RefreshCw className="w-6 h-6 animate-spin text-blue-500" />
            <span>Loading requisitions...</span>
          </div>
        ) : error ? (
          <div className="p-8 text-center text-rose-600 text-xs flex flex-col items-center justify-center gap-2">
            <AlertCircle className="w-6 h-6" />
            <span>{error}</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-slate-400 text-xs flex flex-col items-center justify-center gap-2">
            <Briefcase className="w-8 h-8 text-slate-300" />
            <span className="font-semibold text-slate-700 text-sm">No Active Requisitions</span>
            <span>Your department currently has no open hiring requisitions. Click "Raise Manpower Requisition" to request headcount.</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3 px-4">Req Code</th>
                  <th className="py-3 px-4">Position / Role</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Headcount</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Target Date</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-semibold text-blue-600">
                      {r.requisitionCode || r.requisitionNumber || 'REQ'}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">
                        {r.jobTitle || r.positionTitle || r.designationName || 'Position'}
                      </div>
                      <div className="text-[11px] text-slate-500 line-clamp-1 max-w-xs">
                        {r.justification || r.justificationReason || 'Operational Requirement'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-800">
                      {r.departmentName || managerProfile?.departmentName || 'Operations'}
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-slate-900">
                      {r.requiredHeadcount} position(s)
                    </td>
                    <td className="py-3.5 px-4 capitalize text-slate-700">
                      {(r.employmentType || r.requisitionType || 'Permanent').toLowerCase()}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">
                      {r.requiredDate || r.targetJoiningDate || r.requestDate || 'Immediate'}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${getStatusBadge(r.status)}`}>
                        {formatStatusLabel(r.status)}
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
            <div className="p-4 bg-gradient-to-r from-blue-600 to-indigo-700 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users2 className="w-5 h-5 text-blue-200" />
                <h3 className="font-bold text-sm">Raise Departmental Manpower Requisition</h3>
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Job Title / Position *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Quality Control Inspector"
                    value={formData.jobTitle}
                    onChange={(e) => setFormData({ ...formData, jobTitle: e.target.value })}
                    className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Required Headcount *
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="50"
                    required
                    value={formData.requiredHeadcount}
                    onChange={(e) => setFormData({ ...formData, requiredHeadcount: parseInt(e.target.value) || 1 })}
                    className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Employment Type
                  </label>
                  <select
                    value={formData.employmentType}
                    onChange={(e) => setFormData({ ...formData, employmentType: e.target.value })}
                    className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  >
                    <option value="PERMANENT">Permanent Full-Time</option>
                    <option value="CONTRACTUAL">Contractual</option>
                    <option value="TRAINEE">Apprentice / Trainee</option>
                    <option value="TEMPORARY">Daily Wages / Temporary</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Required Joining Date
                  </label>
                  <input
                    type="date"
                    value={formData.requiredDate}
                    onChange={(e) => setFormData({ ...formData, requiredDate: e.target.value })}
                    className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Business Justification & Department Need *
                </label>
                <textarea
                  rows={2}
                  required
                  placeholder="Explain why this position is required (e.g., expansion of shift operations, workload increase, new product line)..."
                  value={formData.justification}
                  onChange={(e) => setFormData({ ...formData, justification: e.target.value })}
                  className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Required Technical Skills & Qualifications
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. DAE Mechanical, 3+ years in plastic injection molding, ISO 9001 compliance..."
                  value={formData.requiredSkills}
                  onChange={(e) => setFormData({ ...formData, requiredSkills: e.target.value })}
                  className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Proposed Min Salary (PKR)
                  </label>
                  <input
                    type="number"
                    placeholder="e.g. 50000"
                    value={formData.minSalary}
                    onChange={(e) => setFormData({ ...formData, minSalary: e.target.value })}
                    className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Proposed Max Salary (PKR)
                  </label>
                  <input
                    type="number"
                    placeholder="e.g. 70000"
                    value={formData.maxSalary}
                    onChange={(e) => setFormData({ ...formData, maxSalary: e.target.value })}
                    className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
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
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs"
                >
                  {submitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>Submit Requisition</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
