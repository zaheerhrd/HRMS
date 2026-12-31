import React, { useState, useEffect } from 'react';
import {
  Compass,
  Plus,
  Search,
  Filter,
  CheckCircle,
  Clock,
  UserCheck,
  Target,
  ArrowRight,
  TrendingUp,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { IndividualDevelopmentPlanRecord } from '../../types/training.ts';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { isEmployeeProfileLocked } from '../../utils/employeeProfileLock.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const IndividualDevelopmentPlansView: React.FC = () => {
  const { authFetch } = useAuth();
  const { currentCompany } = useCompany();

  const [idps, setIdps] = useState<IndividualDevelopmentPlanRecord[]>([]);
  const [employees, setEmployees] = useState<Array<{ id: string; employeeCode: string; firstName: string; lastName: string }>>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    employeeId: '',
    planTitle: '',
    developmentObjective: '',
    targetDate: '',
    mentorEmployeeId: '',
    notes: '',
  });

  const loadData = async () => {
    setIsLoading(true);
    try {
      const compParam = currentCompany ? `?companyId=${currentCompany.id}` : '';
      const activeEmpParam = compParam ? `${compParam}&activeOnly=true` : '?activeOnly=true';
      const [iRes, eRes] = await Promise.all([
        authFetch(`/api/training/idps${compParam}`),
        authFetch(`/api/employees${activeEmpParam}`),
      ]);

      if (iRes.ok) setIdps(await iRes.json());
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
    const nextYear = new Date(new Date().setFullYear(new Date().getFullYear() + 1)).toISOString().slice(0, 10);
    setFormData({
      employeeId: employees[0]?.id || '',
      planTitle: 'Professional Leadership & Engineering Mastery Plan',
      developmentObjective: 'Upskill to architectural competence and mentor junior staff.',
      targetDate: nextYear,
      mentorEmployeeId: employees[1]?.id || employees[0]?.id || '',
      notes: 'Reviewed quarterly with line manager.',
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

      const res = await authFetch('/api/training/idps', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setIsModalOpen(false);
        await loadData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to create IDP');
      }
    } catch (err: any) {
      alert(err.message || 'Error occurred');
    }
  };

  const filtered = idps.filter((p) => {
    const term = search.toLowerCase();
    const matchesSearch =
      (p.planTitle && p.planTitle.toLowerCase().includes(term)) ||
      (p.employeeName && p.employeeName.toLowerCase().includes(term)) ||
      (p.developmentObjective && p.developmentObjective.toLowerCase().includes(term));

    const matchesStatus = statusFilter === 'ALL' || p.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Compass className="w-5 h-5 text-indigo-600" />
            Individual Development Plans (IDP) & Career Roadmaps
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Structured career development goals, mentor assignments, and milestones for talent growth.
          </p>
        </div>

        <button
          onClick={handleOpenAdd}
          className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1.5 transition-colors shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Create Employee IDP
        </button>
      </div>

      {/* Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search IDP by plan title, employee, or goals..."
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
          <option value="ACTIVE">ACTIVE In-Progress</option>
          <option value="COMPLETED">COMPLETED</option>
          <option value="DRAFT">DRAFT</option>
        </select>
      </div>

      {/* Grid of IDPs */}
      {isLoading ? (
        <div className="py-12 text-center text-xs text-slate-400">Loading development plans...</div>
      ) : filtered.length === 0 ? (
        <div className="py-12 text-center bg-white rounded-xl border border-dashed border-slate-200">
          <Compass className="w-8 h-8 mx-auto text-slate-300 mb-2" />
          <p className="text-sm font-semibold text-slate-700">No Individual Development Plans active</p>
          <p className="text-xs text-slate-400 mt-1">Create career growth roadmaps linked to employee goals.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((plan) => (
            <div
              key={plan.id}
              className="bg-white p-5 rounded-xl border border-slate-200/80 hover:border-indigo-300 hover:shadow-xs transition-all flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-slate-900">{plan.employeeName}</span>
                    <span className="text-[11px] text-slate-400 block">{plan.employeeCode}</span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      plan.status === 'COMPLETED'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                    }`}
                  >
                    ● {formatStatusLabel(plan.status)}
                  </span>
                </div>

                <div>
                  <h3 className="text-sm font-bold text-slate-900">{plan.planTitle}</h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    {plan.developmentObjective}
                  </p>
                </div>

                {/* Progress bar */}
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-slate-500 font-medium">Milestone Progress</span>
                    <span className="font-bold text-indigo-700">{Number(plan.progressPercentage).toFixed(0)}%</span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                    <div
                      className="bg-indigo-600 h-full rounded-full transition-all"
                      style={{ width: `${plan.progressPercentage}%` }}
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 text-xs text-slate-500 space-y-1">
                  {plan.mentorName && (
                    <div className="flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                      <span>Mentor: <strong className="text-slate-700">{plan.mentorName}</strong></span>
                    </div>
                  )}
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>Target Target: {plan.targetDate}</span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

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

            <h3 className="text-lg font-bold text-slate-900 mb-1">Create Individual Development Plan</h3>
            <p className="text-xs text-slate-500 mb-4">
              Map out employee career advancement milestones and assign mentor guidance.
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
                <label className="block text-xs font-semibold text-slate-700 mb-1">Plan Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Senior Tech Lead Career Track (2026-2027)"
                  value={formData.planTitle}
                  onChange={(e) => setFormData({ ...formData, planTitle: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Development Objective *</label>
                <textarea
                  rows={2}
                  required
                  placeholder="Specific goals and capabilities to achieve..."
                  value={formData.developmentObjective}
                  onChange={(e) => setFormData({ ...formData, developmentObjective: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Assigned Mentor</label>
                  <EmployeeSearchSelect
                    employees={employees}
                    value={formData.mentorEmployeeId}
                    onChange={(val) => setFormData({ ...formData, mentorEmployeeId: val })}
                    placeholder="Search mentor by ID or name..."
                    emptyLabel="-- Optional Mentor --"
                    allowClear
                    size="sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Target Completion Date *</label>
                  <input
                    type="date"
                    required
                    value={formData.targetDate}
                    onChange={(e) => setFormData({ ...formData, targetDate: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Review Notes & Schedule</label>
                <textarea
                  rows={2}
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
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
                  Create Plan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
