import React, { useState, useEffect } from 'react';
import {
  FileText,
  Plus,
  Search,
  Filter,
  CheckCircle,
  XCircle,
  Clock,
  Send,
  X,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { TrainingRequestRecord, TrainingProgram } from '../../types/training.ts';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { isEmployeeProfileLocked } from '../../utils/employeeProfileLock.ts';

export const TrainingRequestsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { currentCompany } = useCompany();

  const [requests, setRequests] = useState<TrainingRequestRecord[]>([]);
  const [programs, setPrograms] = useState<TrainingProgram[]>([]);
  const [employees, setEmployees] = useState<Array<{ id: string; employeeCode: string; firstName: string; lastName: string }>>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    employeeId: '',
    programId: '',
    externalCourseTitle: '',
    providerName: '',
    estimatedCost: '500.00',
    reason: '',
    urgency: 'NORMAL',
  });

  const loadData = async () => {
    setIsLoading(true);
    try {
      const compParam = currentCompany ? `?companyId=${currentCompany.id}` : '';
      const activeEmpParam = compParam ? `${compParam}&activeOnly=true` : '?activeOnly=true';
      const [rRes, pRes, eRes] = await Promise.all([
        authFetch(`/api/training/requests${compParam}`),
        authFetch(`/api/training/programs${compParam}`),
        authFetch(`/api/employees${activeEmpParam}`),
      ]);

      if (rRes.ok) setRequests(await rRes.json());
      if (pRes.ok) setPrograms(await pRes.json());
      if (eRes.ok) {
        const d = await eRes.json();
        const empList = Array.isArray(d) ? d : d.employees || d.data || [];
        setEmployees(empList.filter((e: any) => !isEmployeeProfileLocked(e)));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [currentCompany]);

  const handleOpenNew = () => {
    setFormData({
      employeeId: employees[0]?.id || '',
      programId: programs[0]?.id || '',
      externalCourseTitle: '',
      providerName: '',
      estimatedCost: '500.00',
      reason: '',
      urgency: 'NORMAL',
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentCompany || !formData.employeeId) return;

    try {
      const payload = {
        ...formData,
        companyId: currentCompany.id,
      };

      const res = await authFetch('/api/training/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setIsModalOpen(false);
        await loadData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to submit request');
      }
    } catch (err: any) {
      alert(err.message || 'Error occurred');
    }
  };

  const handleApprove = async (reqId: string, status: 'MANAGER_APPROVED' | 'HR_APPROVED' | 'REJECTED') => {
    try {
      const res = await authFetch(`/api/training/requests/${reqId}/approval`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          approvalStatus: status,
          comments: `Reviewed and marked as ${status}`,
        }),
      });

      if (res.ok) {
        await loadData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to update request');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const filtered = requests.filter((r) => {
    const term = search.toLowerCase();
    const matchesSearch =
      (r.requestNumber && r.requestNumber.toLowerCase().includes(term)) ||
      (r.employeeName && r.employeeName.toLowerCase().includes(term)) ||
      (r.reason && r.reason.toLowerCase().includes(term));

    const matchesStatus = statusFilter === 'ALL' || r.approvalStatus === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <FileText className="w-5 h-5 text-indigo-600" />
            Employee Training Requests & Workflow Approvals
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Self-service and manager-sponsored learning nominations with dual-tier manager and HR sign-offs.
          </p>
        </div>

        <button
          onClick={handleOpenNew}
          className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1.5 transition-colors shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Submit Training Request
        </button>
      </div>

      {/* Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search by request #, employee, or justification..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 w-full sm:w-auto"
        >
          <option value="ALL">All Statuses</option>
          <option value="SUBMITTED">Submitted / In Review</option>
          <option value="MANAGER_APPROVED">Manager Approved</option>
          <option value="HR_APPROVED">HR Approved</option>
          <option value="REJECTED">Rejected</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        {isLoading ? (
          <div className="py-12 text-center text-xs text-slate-400">Loading requests pipeline...</div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-slate-400">
            <FileText className="w-8 h-8 mx-auto text-slate-300 mb-2" />
            <p className="text-sm font-semibold text-slate-700">No training requests found</p>
            <p className="text-xs text-slate-400 mt-1">Submit employee requests for external courses or internal cohorts.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-400 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3.5">Request #</th>
                  <th className="px-5 py-3.5">Employee</th>
                  <th className="px-5 py-3.5">Course / Program</th>
                  <th className="px-5 py-3.5">Est. Cost</th>
                  <th className="px-5 py-3.5">Urgency</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Approval Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/50">
                    <td className="px-5 py-3.5 font-mono text-[11px] font-bold text-slate-900">
                      {r.requestNumber}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-bold text-slate-900">{r.employeeName || 'Employee'}</div>
                      <div className="text-[11px] text-slate-400">{r.employeeCode}</div>
                    </td>
                    <td className="px-5 py-3.5 font-medium text-slate-900">
                      {r.programName || r.externalCourseTitle || 'General Training'}
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-slate-800">${r.estimatedCost}</td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          r.urgency === 'CRITICAL'
                            ? 'bg-rose-50 text-rose-700'
                            : r.urgency === 'HIGH'
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {r.urgency}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          r.approvalStatus === 'HR_APPROVED'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : r.approvalStatus === 'MANAGER_APPROVED'
                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                            : r.approvalStatus === 'REJECTED'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        {r.approvalStatus.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {r.approvalStatus === 'SUBMITTED' && (
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleApprove(r.id, 'MANAGER_APPROVED')}
                            className="px-2 py-1 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded"
                          >
                            Manager Approve
                          </button>
                          <button
                            onClick={() => handleApprove(r.id, 'REJECTED')}
                            className="px-2 py-1 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                      {r.approvalStatus === 'MANAGER_APPROVED' && (
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleApprove(r.id, 'HR_APPROVED')}
                            className="px-2 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded"
                          >
                            HR Final Endorsement
                          </button>
                          <button
                            onClick={() => handleApprove(r.id, 'REJECTED')}
                            className="px-2 py-1 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded"
                          >
                            Reject
                          </button>
                        </div>
                      )}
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 relative my-8">
            <button
              onClick={() => setIsModalOpen(false)}
              className="absolute right-4 top-4 p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold text-slate-900 mb-1">Submit Training Request</h3>
            <p className="text-xs text-slate-500 mb-4">
              Enter employee course nomination, rationale, and estimated tuition cost.
            </p>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Employee *</label>
                <EmployeeSearchSelect
                  employees={employees}
                  value={formData.employeeId}
                  onChange={(val) => setFormData({ ...formData, employeeId: val })}
                  placeholder="Search employee by ID or name..."
                  emptyLabel="-- Choose Employee --"
                  size="sm"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Internal Program (Catalog)</label>
                <select
                  value={formData.programId}
                  onChange={(e) => setFormData({ ...formData, programId: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                >
                  <option value="">-- Or Specify External Course Below --</option>
                  {programs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.programCode} - {p.programName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">External Course Title (If applicable)</label>
                <input
                  type="text"
                  placeholder="e.g. Certified Information Security Manager (CISM)"
                  value={formData.externalCourseTitle}
                  onChange={(e) => setFormData({ ...formData, externalCourseTitle: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Estimated Cost ($)</label>
                  <input
                    type="number"
                    value={formData.estimatedCost}
                    onChange={(e) => setFormData({ ...formData, estimatedCost: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Urgency Level</label>
                  <select
                    value={formData.urgency}
                    onChange={(e) => setFormData({ ...formData, urgency: e.target.value as any })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  >
                    <option value="NORMAL">Normal</option>
                    <option value="HIGH">High Priority</option>
                    <option value="CRITICAL">Critical</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Business Reason & Impact *</label>
                <textarea
                  rows={2}
                  required
                  placeholder="Explain why this training is needed and its direct ROI to the organization..."
                  value={formData.reason}
                  onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs"
                >
                  Submit Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
