import React, { useState, useEffect } from 'react';
import {
  Compass,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  Edit2,
  Trash2,
  Users,
  Flag,
  Calendar,
  Sparkles,
  Link2,
} from 'lucide-react';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { PerformanceGoal, PerformanceCycle } from '../../types/performance.ts';
import { Modal } from '../common/Modal.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const PerformanceGoalsView: React.FC = () => {
  const { selectedCompany } = useCompany();
  const [goals, setGoals] = useState<PerformanceGoal[]>([]);
  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [cycles, setCycles] = useState<PerformanceCycle[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCycleId, setSelectedCycleId] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<PerformanceGoal | null>(null);

  const [formData, setFormData] = useState({
    employeeId: '',
    performanceCycleId: '',
    goalCategory: 'Strategic',
    goalTitle: '',
    objective: '',
    targetMetric: '',
    weight: '20.00',
    startDate: '',
    dueDate: '',
    priority: 'MEDIUM',
    status: 'IN_PROGRESS',
    achievementPercentage: '0.00',
    evidenceUrl: '',
    employeeComments: '',
    managerComments: '',
  });

  const fetchData = async () => {
    if (!selectedCompany?.id) return;
    try {
      setLoading(true);
      const [goalRes, empRes, cycRes] = await Promise.all([
        fetch('/api/performance/goals'),
        fetch(`/api/employees?companyId=${selectedCompany.id}`),
        fetch(`/api/performance/cycles?companyId=${selectedCompany.id}`),
      ]);

      if (goalRes.ok) {
        const gData = await goalRes.json();
        setGoals(Array.isArray(gData) ? gData : []);
      }
      if (empRes.ok) {
        const eData = await empRes.json();
        setEmployeesList(Array.isArray(eData?.employees) ? eData.employees : Array.isArray(eData) ? eData : []);
      }
      if (cycRes.ok) {
        const cData = await cycRes.json();
        const cList = Array.isArray(cData) ? cData : [];
        setCycles(cList);
        if (cList.length > 0 && !selectedCycleId) {
          setSelectedCycleId(cList[0].id);
        }
      }
    } catch (err) {
      console.error('Error fetching performance goals:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedCompany?.id]);

  const handleOpenModal = (item?: PerformanceGoal) => {
    if (item) {
      setEditingGoal(item);
      setFormData({
        employeeId: item.employeeId || '',
        performanceCycleId: item.performanceCycleId || '',
        goalCategory: item.goalCategory || 'Strategic',
        goalTitle: item.goalTitle || '',
        objective: item.objective || '',
        targetMetric: item.targetMetric || '',
        weight: String(item.weight || '20.00'),
        startDate: item.startDate || '',
        dueDate: item.dueDate || '',
        priority: item.priority || 'MEDIUM',
        status: item.status || 'IN_PROGRESS',
        achievementPercentage: String(item.achievementPercentage || '0.00'),
        evidenceUrl: item.evidenceUrl || '',
        employeeComments: item.employeeComments || '',
        managerComments: item.managerComments || '',
      });
    } else {
      setEditingGoal(null);
      setFormData({
        employeeId: employeesList[0]?.id || '',
        performanceCycleId: selectedCycleId || cycles[0]?.id || '',
        goalCategory: 'Strategic',
        goalTitle: '',
        objective: '',
        targetMetric: '',
        weight: '20.00',
        startDate: new Date().toISOString().split('T')[0],
        dueDate: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        priority: 'MEDIUM',
        status: 'IN_PROGRESS',
        achievementPercentage: '0.00',
        evidenceUrl: '',
        employeeComments: '',
        managerComments: '',
      });
    }
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      let res;
      if (editingGoal) {
        res = await fetch(`/api/performance/goals/${editingGoal.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(formData),
        });
      } else {
        res = await fetch('/api/performance/goals', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(formData),
        });
      }

      if (res.ok) {
        setIsModalOpen(false);
        await fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to save goal');
      }
    } catch (err) {
      console.error('Error saving goal:', err);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this goal?')) return;
    try {
      const res = await fetch(`/api/performance/goals/${id}`, { method: 'DELETE' });
      if (res.ok) {
        await fetchData();
      }
    } catch (err) {
      console.error('Error deleting goal:', err);
    }
  };

  const filteredGoals = goals.filter((g) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      (g.goalTitle || '').toLowerCase().includes(q) ||
      (g.employeeName || '').toLowerCase().includes(q) ||
      (g.employeeCode || '').toLowerCase().includes(q);
    const matchesCycle = !selectedCycleId || g.performanceCycleId === selectedCycleId;
    const matchesCategory = categoryFilter === 'ALL' || g.goalCategory === categoryFilter;
    return matchesSearch && matchesCycle && matchesCategory;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Compass className="w-5 h-5 text-purple-600" />
            OKRs & Cascading Goals
          </h2>
          <p className="text-xs text-slate-500">
            Set strategic, operational, and developmental objectives cascading down from organizational vision
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-700"
          >
            <option value="ALL">All Categories</option>
            <option value="Strategic">Strategic</option>
            <option value="Operational">Operational</option>
            <option value="Developmental">Developmental</option>
            <option value="Project">Project</option>
            <option value="Innovation">Innovation</option>
          </select>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search goals..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white focus:ring-2 focus:ring-purple-500 w-52"
            />
          </div>

          <button
            onClick={() => handleOpenModal()}
            className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs"
          >
            <Plus className="w-4 h-4" />
            New OKR Goal
          </button>
        </div>
      </div>

      {/* Goals Cards / Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200 uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4">Goal Title & Category</th>
                <th className="py-3 px-4">Owner Employee</th>
                <th className="py-3 px-4">Priority</th>
                <th className="py-3 px-4">Due Date</th>
                <th className="py-3 px-4">Progress %</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Loading performance goals...
                  </td>
                </tr>
              ) : filteredGoals.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No goals found. Click &quot;New OKR Goal&quot; to establish objectives.
                  </td>
                </tr>
              ) : (
                filteredGoals.map((goal) => {
                  const ach = Number(goal.achievementPercentage || 0);
                  const priorityColor: Record<string, string> = {
                    CRITICAL: 'bg-rose-50 text-rose-700 border-rose-200',
                    HIGH: 'bg-amber-50 text-amber-700 border-amber-200',
                    MEDIUM: 'bg-blue-50 text-blue-700 border-blue-200',
                    LOW: 'bg-slate-50 text-slate-600 border-slate-200',
                  };

                  return (
                    <tr key={goal.id} className="hover:bg-purple-50/20 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{goal.goalTitle}</div>
                        <div className="text-[11px] text-purple-700 font-medium">
                          {goal.goalCategory} &bull; Weight: {goal.weight}%
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-800">{goal.employeeName}</div>
                        <div className="text-[11px] font-mono text-slate-400">{goal.employeeCode}</div>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            priorityColor[goal.priority] || priorityColor.MEDIUM
                          }`}
                        >
                          {goal.priority}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-500 font-mono text-[11px]">
                        {goal.dueDate ? formatDate(goal.dueDate) : 'No due date'}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <div className="w-16 bg-slate-100 rounded-full h-1.5 overflow-hidden">
                            <div
                              className={`h-1.5 rounded-full ${
                                ach >= 100 ? 'bg-emerald-500' : ach >= 50 ? 'bg-blue-500' : 'bg-amber-500'
                              }`}
                              style={{ width: `${Math.min(ach, 100)}%` }}
                            />
                          </div>
                          <span className="font-bold font-mono text-[11px] text-slate-800">{ach}%</span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            goal.status === 'COMPLETED'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-purple-50 text-purple-700 border border-purple-200'
                          }`}
                        >
                          {formatStatusLabel(goal.status)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleOpenModal(goal)}
                            className="p-1 hover:text-purple-600 rounded transition-colors"
                            title="Edit Goal"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(goal.id)}
                            className="p-1 hover:text-rose-600 rounded transition-colors"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Goal Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingGoal ? 'Edit Performance Goal' : 'Establish Performance Goal & OKR'}
        maxWidth="xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Employee Owner *
              </label>
              <EmployeeSearchSelect
                employees={employeesList}
                value={formData.employeeId}
                onChange={(val) => setFormData({ ...formData, employeeId: val })}
                placeholder="Search employee by ID or name..."
                emptyLabel="Select Employee"
                size="sm"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Goal Category *
              </label>
              <select
                value={formData.goalCategory}
                onChange={(e) => setFormData({ ...formData, goalCategory: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2 focus:ring-2 focus:ring-purple-500"
              >
                <option value="Strategic">Strategic Objective</option>
                <option value="Operational">Operational Efficiency</option>
                <option value="Developmental">Personal Development</option>
                <option value="Project">Key Project Milestone</option>
                <option value="Innovation">Innovation & Research</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Goal / OKR Title *
            </label>
            <input
              type="text"
              required
              value={formData.goalTitle}
              onChange={(e) => setFormData({ ...formData, goalTitle: e.target.value })}
              className="w-full text-xs border border-slate-200 rounded-lg p-2 focus:ring-2 focus:ring-purple-500"
              placeholder="e.g. Implement Automated CI/CD Regression Test Suite"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Objective & Key Results (Measurable Outcome)
            </label>
            <textarea
              rows={2}
              value={formData.objective}
              onChange={(e) => setFormData({ ...formData, objective: e.target.value })}
              className="w-full text-xs border border-slate-200 rounded-lg p-2 focus:ring-2 focus:ring-purple-500"
              placeholder="What tangible result signifies successful completion?"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Weight (%)
              </label>
              <input
                type="text"
                value={formData.weight}
                onChange={(e) => setFormData({ ...formData, weight: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2 font-mono"
                placeholder="20.00"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Priority
              </label>
              <select
                value={formData.priority}
                onChange={(e) => setFormData({ ...formData, priority: e.target.value as any })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="CRITICAL">Critical</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Progress (%)
              </label>
              <input
                type="text"
                value={formData.achievementPercentage}
                onChange={(e) => setFormData({ ...formData, achievementPercentage: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2 font-mono"
                placeholder="50.00"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Target Due Date
              </label>
              <input
                type="date"
                value={formData.dueDate}
                onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Status
              </label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2"
              >
                <option value="DRAFT">Draft</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="COMPLETED">Completed</option>
                <option value="PARTIALLY_COMPLETED">Partially Completed</option>
                <option value="NOT_ACHIEVED">Not Achieved</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 border border-slate-200 text-slate-600 rounded-lg text-xs font-semibold hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-semibold transition-colors"
            >
              {editingGoal ? 'Update Goal' : 'Establish Goal'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
