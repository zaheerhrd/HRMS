import React, { useState, useEffect } from 'react';
import {
  Target,
  Plus,
  Search,
  Filter,
  AlertCircle,
  TrendingUp,
  CheckCircle,
  Clock,
  Layers,
  X,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { TrainingNeedRecord, TrainingProgram } from '../../types/training.ts';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { isEmployeeProfileLocked } from '../../utils/employeeProfileLock.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const TrainingNeedsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { currentCompany } = useCompany();

  const [needs, setNeeds] = useState<TrainingNeedRecord[]>([]);
  const [programs, setPrograms] = useState<TrainingProgram[]>([]);
  const [employees, setEmployees] = useState<Array<{ id: string; employeeCode: string; firstName: string; lastName: string }>>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    employeeId: '',
    source: 'PERFORMANCE_APPRAISAL',
    skillArea: '',
    justification: '',
    priority: 'HIGH',
    recommendedProgramId: '',
    targetTimeline: 'Q4 2026',
    status: 'IDENTIFIED',
  });

  const loadData = async () => {
    setIsLoading(true);
    try {
      const compParam = currentCompany ? `?companyId=${currentCompany.id}` : '';
      const activeEmpParam = compParam ? `${compParam}&activeOnly=true` : '?activeOnly=true';
      const [nRes, pRes, eRes] = await Promise.all([
        authFetch(`/api/training/needs${compParam}`),
        authFetch(`/api/training/programs${compParam}`),
        authFetch(`/api/employees${activeEmpParam}`),
      ]);

      if (nRes.ok) setNeeds(await nRes.json());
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

  const handleOpenAdd = () => {
    setFormData({
      employeeId: employees[0]?.id || '',
      source: 'PERFORMANCE_APPRAISAL',
      skillArea: '',
      justification: '',
      priority: 'HIGH',
      recommendedProgramId: programs[0]?.id || '',
      targetTimeline: 'Q4 2026',
      status: 'IDENTIFIED',
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentCompany || !formData.employeeId || !formData.skillArea) return;

    try {
      const payload = {
        ...formData,
        companyId: currentCompany.id,
      };

      const res = await authFetch('/api/training/needs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setIsModalOpen(false);
        await loadData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to record training need');
      }
    } catch (err: any) {
      alert(err.message || 'Error occurred');
    }
  };

  const handleStatusChange = async (needId: string, nextStatus: string) => {
    try {
      const res = await authFetch(`/api/training/needs/${needId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.ok) {
        await loadData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const filtered = needs.filter((n) => {
    const term = search.toLowerCase();
    const matchesSearch =
      (n.employeeName && n.employeeName.toLowerCase().includes(term)) ||
      (n.skillArea && n.skillArea.toLowerCase().includes(term)) ||
      (n.justification && n.justification.toLowerCase().includes(term));

    const matchesSource = sourceFilter === 'ALL' || n.source === sourceFilter;
    const matchesPriority = priorityFilter === 'ALL' || n.priority === priorityFilter;

    return matchesSearch && matchesSource && matchesPriority;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Target className="w-5 h-5 text-indigo-600" />
            Training Needs Identification (TNI / TNA)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Consolidated skill development gaps synthesized from Performance Appraisals, PIP reviews, and line managers.
          </p>
        </div>

        <button
          onClick={handleOpenAdd}
          className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1.5 transition-colors shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Identify Training Need
        </button>
      </div>

      {/* Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search needs by employee, skill domain, or justification..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
          >
            <option value="ALL">All Sources</option>
            <option value="PERFORMANCE_APPRAISAL">Appraisal Review</option>
            <option value="PIP">Performance Improvement (PIP)</option>
            <option value="SKILL_GAP">Skill Matrix Gap</option>
            <option value="MANAGER_REQUEST">Manager Request</option>
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
          >
            <option value="ALL">All Priorities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        {isLoading ? (
          <div className="py-12 text-center text-xs text-slate-400">Loading training needs...</div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-slate-400">
            <Target className="w-8 h-8 mx-auto text-slate-300 mb-2" />
            <p className="text-sm font-semibold text-slate-700">No training needs identified</p>
            <p className="text-xs text-slate-400 mt-1">
              Add individual skill gap recommendations from appraisals or manager feedback.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-400 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3.5">Employee</th>
                  <th className="px-5 py-3.5">Identified Skill Gap</th>
                  <th className="px-5 py-3.5">Assessment Source</th>
                  <th className="px-5 py-3.5">Priority</th>
                  <th className="px-5 py-3.5">Timeline</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Progress</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((n) => (
                  <tr key={n.id} className="hover:bg-slate-50/50">
                    <td className="px-5 py-3.5">
                      <div className="font-bold text-slate-900">{n.employeeName || 'Employee'}</div>
                      <div className="text-[11px] text-slate-400">{n.employeeCode}</div>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-bold text-slate-900">{n.skillArea}</div>
                      <p className="text-[11px] text-slate-500 mt-0.5 max-w-sm line-clamp-1">{n.justification}</p>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 text-slate-700">
                        {n.source.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          n.priority === 'CRITICAL'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : n.priority === 'HIGH'
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {n.priority}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">{n.targetTimeline || '-'}</td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          n.status === 'COMPLETED'
                            ? 'bg-emerald-50 text-emerald-700'
                            : n.status === 'SCHEDULED'
                            ? 'bg-blue-50 text-blue-700'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {formatStatusLabel(n.status)}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {n.status === 'IDENTIFIED' && (
                        <button
                          onClick={() => handleStatusChange(n.id, 'ASSIGNED')}
                          className="px-2.5 py-1 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded"
                        >
                          Assign Batch
                        </button>
                      )}
                      {n.status === 'ASSIGNED' && (
                        <button
                          onClick={() => handleStatusChange(n.id, 'COMPLETED')}
                          className="px-2.5 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded"
                        >
                          Mark Resolved
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 relative my-8">
            <button
              onClick={() => setIsModalOpen(false)}
              className="absolute right-4 top-4 p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold text-slate-900 mb-1">Record Training Need (TNI / TNA)</h3>
            <p className="text-xs text-slate-500 mb-4">
              Log an identified competence deficit requiring structured learning interventions.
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

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Source</label>
                  <select
                    value={formData.source}
                    onChange={(e) => setFormData({ ...formData, source: e.target.value as any })}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                  >
                    <option value="PERFORMANCE_APPRAISAL">Performance Appraisal</option>
                    <option value="PIP">Performance Improvement (PIP)</option>
                    <option value="SKILL_GAP">Skill Assessment Matrix</option>
                    <option value="MANAGER_REQUEST">Manager Request</option>
                    <option value="EMPLOYEE_REQUEST">Employee Request</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Priority</label>
                  <select
                    value={formData.priority}
                    onChange={(e) => setFormData({ ...formData, priority: e.target.value as any })}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                  >
                    <option value="CRITICAL">Critical</option>
                    <option value="HIGH">High</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="LOW">Low</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Required Skill / Domain *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Advanced TypeScript Architecture, Project Risk Management"
                  value={formData.skillArea}
                  onChange={(e) => setFormData({ ...formData, skillArea: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Justification & Context</label>
                <textarea
                  rows={2}
                  value={formData.justification}
                  onChange={(e) => setFormData({ ...formData, justification: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Recommended Program</label>
                  <select
                    value={formData.recommendedProgramId}
                    onChange={(e) => setFormData({ ...formData, recommendedProgramId: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                  >
                    <option value="">-- Optional Program Link --</option>
                    {programs.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.programCode} - {p.programName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Target Timeline</label>
                  <input
                    type="text"
                    placeholder="e.g. Q4 2026"
                    value={formData.targetTimeline}
                    onChange={(e) => setFormData({ ...formData, targetTimeline: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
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
                  Save Training Need
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
