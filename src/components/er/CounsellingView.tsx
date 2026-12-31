import React, { useState, useEffect } from 'react';
import {
  Search,
  Plus,
  Calendar,
  User,
  CheckCircle2,
  Clock,
  Eye,
  X,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { ERCounsellingRecord, ERCounsellingType } from '../../types/er.ts';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const CounsellingView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [records, setRecords] = useState<ERCounsellingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [employeeId, setEmployeeId] = useState('');
  const [counsellingType, setCounsellingType] = useState<ERCounsellingType>('PERFORMANCE');
  const [sessionDate, setSessionDate] = useState(new Date().toISOString().split('T')[0]);
  const [reason, setReason] = useState('');
  const [discussionSummary, setDiscussionSummary] = useState('');
  const [agreedActionPlan, setAgreedActionPlan] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    loadRecords();
    loadEmployees();
  }, [selectedCompanyId]);

  const loadRecords = async () => {
    setLoading(true);
    setError(null);
    try {
      const compParam = selectedCompanyId ? `?companyId=${selectedCompanyId}` : '';
      const res = await authFetch(`/api/er/counselling${compParam}`);
      if (!res.ok) throw new Error('Failed to load counselling records');
      const data = await res.json();
      setRecords(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const loadEmployees = async () => {
    try {
      const compParam = selectedCompanyId ? `?companyId=${selectedCompanyId}` : '';
      const res = await authFetch(`/api/employees${compParam}`);
      if (res.ok) {
        const empJson = await res.json();
        setEmployeesList(Array.isArray(empJson) ? empJson : empJson?.employees || empJson?.data || []);
      }
    } catch (err: any) {
      console.error(err);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompanyId || !employeeId) {
      alert('Please select an employee');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await authFetch('/api/er/counselling', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompanyId,
          employeeId,
          sessionDate,
          counsellingType,
          reason,
          discussionSummary,
          agreedActionPlan: agreedActionPlan || null,
          followUpDate: followUpDate || null,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to record session');
      }

      setIsModalOpen(false);
      resetForm();
      loadRecords();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetForm = () => {
    setEmployeeId('');
    setReason('');
    setDiscussionSummary('');
    setAgreedActionPlan('');
    setFollowUpDate('');
  };

  return (
    <div className="space-y-4">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Employee Counselling & Coaching Records</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Supportive interventions for performance improvement, conduct correction, and workplace adjustments
          </p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="px-3.5 py-1.5 text-xs font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors flex items-center gap-1.5 shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Record Counselling Session</span>
        </button>
      </div>

      {/* Grid */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-slate-400 text-xs">Loading counselling sessions...</div>
        ) : error ? (
          <div className="p-4 bg-red-50 text-red-700 text-xs rounded-lg m-4">{error}</div>
        ) : records.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-xs">
            No counselling sessions recorded yet. Click &quot;Record Counselling Session&quot; to log one.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-3 px-4">Session #</th>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Type & Reason</th>
                  <th className="py-3 px-4">Session Date</th>
                  <th className="py-3 px-4">Agreed Action Plan</th>
                  <th className="py-3 px-4">Follow-Up Date</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {records.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                      {r.counsellingNumber}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-medium text-slate-800">{r.employeeName}</div>
                      <div className="font-mono text-[10px] text-slate-400">{r.employeeCode}</div>
                    </td>
                    <td className="py-3 px-4 max-w-xs">
                      <div className="font-medium text-slate-800">{r.counsellingType}</div>
                      <div className="text-[11px] text-slate-500 line-clamp-1">{r.reason}</div>
                    </td>
                    <td className="py-3 px-4 font-mono whitespace-nowrap text-slate-600">
                      {r.sessionDate}
                    </td>
                    <td className="py-3 px-4 max-w-xs">
                      <div className="text-[11px] text-slate-600 line-clamp-2">
                        {r.agreedActionPlan || <span className="text-slate-400 italic">None noted</span>}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono whitespace-nowrap text-[11px] text-slate-600">
                      {r.followUpDate ? (
                        <div>
                          <div>{r.followUpDate}</div>
                          <span className="text-[10px] text-indigo-600 font-medium">{r.followUpStatus}</span>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="font-semibold text-slate-800">{formatStatusLabel(r.status)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Record Counselling Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
              <h3 className="text-base font-semibold text-slate-900">Record Employee Counselling Session</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Employee</label>
                <EmployeeSearchSelect
                  employees={employeesList}
                  value={employeeId}
                  onChange={(val) => setEmployeeId(val)}
                  placeholder="Search employee by ID or name..."
                  emptyLabel="Select Employee..."
                  size="sm"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Counselling Category</label>
                  <select
                    value={counsellingType}
                    onChange={(e) => setCounsellingType(e.target.value as ERCounsellingType)}
                    className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800"
                  >
                    <option value="PERFORMANCE">Performance Coaching</option>
                    <option value="ATTENDANCE">Attendance & Punctuality</option>
                    <option value="CONDUCT">Workplace Conduct</option>
                    <option value="WORKPLACE_ADJUSTMENT">Workplace Adjustment</option>
                    <option value="INTERPERSONAL">Interpersonal Relations</option>
                    <option value="STRESS_WELLBEING">Stress & Wellbeing</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Session Date</label>
                  <input
                    type="date"
                    required
                    value={sessionDate}
                    onChange={(e) => setSessionDate(e.target.value)}
                    className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Reason for Counselling</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Unexplained absenteeism or missed delivery target"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Discussion Summary</label>
                <textarea
                  required
                  rows={3}
                  placeholder="Points discussed, employee explanation, obstacles identified..."
                  value={discussionSummary}
                  onChange={(e) => setDiscussionSummary(e.target.value)}
                  className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Agreed Action Plan & Commitments</label>
                <textarea
                  rows={2}
                  placeholder="Key milestones, specific deliverables, or behavioral adjustments agreed upon..."
                  value={agreedActionPlan}
                  onChange={(e) => setAgreedActionPlan(e.target.value)}
                  className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Follow-Up Review Date (Optional)</label>
                <input
                  type="date"
                  value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                  className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 text-xs font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
                >
                  {isSubmitting ? 'Saving...' : 'Record Session'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
