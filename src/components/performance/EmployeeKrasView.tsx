import React, { useState, useEffect } from 'react';
import {
  Target,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  Edit2,
  Trash2,
  Users,
  Award,
  AlertCircle,
  Clock,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { EmployeePerformanceKra, PerformanceCycle, KpiKraLibraryItem } from '../../types/performance.ts';
import { Modal } from '../common/Modal.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const EmployeeKrasView: React.FC = () => {
  const { selectedCompany } = useCompany();
  const [kras, setKras] = useState<EmployeePerformanceKra[]>([]);
  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [cycles, setCycles] = useState<PerformanceCycle[]>([]);
  const [kpiLibrary, setKpiLibrary] = useState<KpiKraLibraryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCycleId, setSelectedCycleId] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingKra, setEditingKra] = useState<EmployeePerformanceKra | null>(null);

  const [formData, setFormData] = useState({
    employeeId: '',
    performanceCycleId: '',
    kpiId: '',
    kraCategory: 'General',
    kpiName: '',
    weightage: '20.00',
    target: '100.00',
    unit: '%',
    actualAchievement: '0.00',
    dueDate: '',
    employeeRemarks: '',
    managerRemarks: '',
    status: 'ASSIGNED',
  });

  const fetchData = async () => {
    if (!selectedCompany?.id) return;
    try {
      setLoading(true);
      const [kraRes, empRes, cycRes, libRes] = await Promise.all([
        fetch(`/api/performance/employee-kras`),
        fetch(`/api/employees?companyId=${selectedCompany.id}`),
        fetch(`/api/performance/cycles?companyId=${selectedCompany.id}`),
        fetch(`/api/performance/kpi-library?companyId=${selectedCompany.id}`),
      ]);

      if (kraRes.ok) {
        const kData = await kraRes.json();
        setKras(Array.isArray(kData) ? kData : []);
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
      if (libRes.ok) {
        const lData = await libRes.json();
        setKpiLibrary(Array.isArray(lData) ? lData : []);
      }
    } catch (err) {
      console.error('Error fetching employee KRAs:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedCompany?.id]);

  const handleOpenModal = (item?: EmployeePerformanceKra) => {
    if (item) {
      setEditingKra(item);
      setFormData({
        employeeId: item.employeeId || '',
        performanceCycleId: item.performanceCycleId || '',
        kpiId: item.kpiId || '',
        kraCategory: item.kraCategory || 'General',
        kpiName: item.kpiName || '',
        weightage: String(item.weightage || '20.00'),
        target: String(item.target || '100.00'),
        unit: item.unit || '%',
        actualAchievement: String(item.actualAchievement || '0.00'),
        dueDate: item.dueDate || '',
        employeeRemarks: item.employeeRemarks || '',
        managerRemarks: item.managerRemarks || '',
        status: item.status || 'ASSIGNED',
      });
    } else {
      setEditingKra(null);
      setFormData({
        employeeId: employeesList[0]?.id || '',
        performanceCycleId: selectedCycleId || cycles[0]?.id || '',
        kpiId: kpiLibrary[0]?.id || '',
        kraCategory: kpiLibrary[0]?.kraCategory || 'Productivity',
        kpiName: kpiLibrary[0]?.kpiName || 'Target KRA',
        weightage: '25.00',
        target: '100.00',
        unit: '%',
        actualAchievement: '0.00',
        dueDate: new Date().toISOString().split('T')[0],
        employeeRemarks: '',
        managerRemarks: '',
        status: 'ASSIGNED',
      });
    }
    setIsModalOpen(true);
  };

  const handleKpiSelect = (kpiId: string) => {
    const matched = kpiLibrary.find((k) => k.id === kpiId);
    if (matched) {
      setFormData({
        ...formData,
        kpiId,
        kraCategory: matched.kraCategory,
        kpiName: matched.kpiName,
        unit: matched.unitOfMeasurement || '%',
        target: String(matched.baseline || '100.00'),
      });
    } else {
      setFormData({ ...formData, kpiId });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      let res;
      if (editingKra) {
        res = await fetch(`/api/performance/employee-kras/${editingKra.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(formData),
        });
      } else {
        res = await fetch('/api/performance/employee-kras', {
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
        alert(err.error || 'Failed to save KRA assignment');
      }
    } catch (err) {
      console.error('Error saving KRA assignment:', err);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to remove this KRA assignment?')) return;
    try {
      const res = await fetch(`/api/performance/employee-kras/${id}`, { method: 'DELETE' });
      if (res.ok) {
        await fetchData();
      }
    } catch (err) {
      console.error('Error deleting KRA:', err);
    }
  };

  const filteredKras = kras.filter((k) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      (k.employeeName || '').toLowerCase().includes(q) ||
      (k.employeeCode || '').toLowerCase().includes(q) ||
      (k.kpiName || '').toLowerCase().includes(q) ||
      (k.kraCategory || '').toLowerCase().includes(q);
    const matchesCycle = !selectedCycleId || k.performanceCycleId === selectedCycleId;
    return matchesSearch && matchesCycle;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Award className="w-5 h-5 text-purple-600" />
            Employee KRA & Scorecard Assignments
          </h2>
          <p className="text-xs text-slate-500">
            Assign weighted KRAs to individual staff, set measurable targets, and track achievement
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={selectedCycleId}
            onChange={(e) => setSelectedCycleId(e.target.value)}
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-700"
          >
            <option value="">All Cycles</option>
            {cycles.map((c) => (
              <option key={c.id} value={c.id}>{c.cycleName}</option>
            ))}
          </select>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search employee or KRA..."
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
            Assign KRA
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200 uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">KRA & Category</th>
                <th className="py-3 px-4">Weightage</th>
                <th className="py-3 px-4">Target vs Actual</th>
                <th className="py-3 px-4">Achievement %</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Loading employee KRAs...
                  </td>
                </tr>
              ) : filteredKras.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No assigned KRAs found. Click &quot;Assign KRA&quot; to assign targets.
                  </td>
                </tr>
              ) : (
                filteredKras.map((item) => {
                  const achPct = Number(item.achievementPercentage || 0);
                  return (
                    <tr key={item.id} className="hover:bg-purple-50/20 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{item.employeeName}</div>
                        <div className="text-[11px] font-mono text-slate-400">{item.employeeCode} &bull; {item.designationName || item.departmentName}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-800">{item.kpiName}</div>
                        <div className="text-[10px] text-purple-700 bg-purple-50 px-1.5 py-0.2 rounded inline-block font-medium">
                          {item.kraCategory}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-slate-700">
                        {item.weightage}%
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px]">
                        <span className="text-slate-900 font-bold">{item.actualAchievement}</span> / {item.target} {item.unit || ''}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <div className="w-16 bg-slate-100 rounded-full h-1.5 overflow-hidden">
                            <div
                              className={`h-1.5 rounded-full ${
                                achPct >= 90 ? 'bg-emerald-500' : achPct >= 70 ? 'bg-blue-500' : 'bg-amber-500'
                              }`}
                              style={{ width: `${Math.min(achPct, 100)}%` }}
                            />
                          </div>
                          <span className="font-bold font-mono text-[11px] text-slate-800">{achPct}%</span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            item.status === 'EVALUATED'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-purple-50 text-purple-700 border border-purple-200'
                          }`}
                        >
                          {formatStatusLabel(item.status)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleOpenModal(item)}
                            className="p-1 hover:text-purple-600 rounded transition-colors"
                            title="Update KRA & Achievement"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(item.id)}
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

      {/* Modal Form */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingKra ? 'Update Employee KRA & Progress' : 'Assign KRA to Employee'}
        maxWidth="xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Employee *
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
                Appraisal Cycle *
              </label>
              <select
                required
                value={formData.performanceCycleId}
                onChange={(e) => setFormData({ ...formData, performanceCycleId: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2 focus:ring-2 focus:ring-purple-500"
              >
                <option value="">Select Cycle</option>
                {cycles.map((c) => (
                  <option key={c.id} value={c.id}>{c.cycleName}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Select from KPI Library *
            </label>
            <select
              value={formData.kpiId}
              onChange={(e) => handleKpiSelect(e.target.value)}
              className="w-full text-xs border border-slate-200 rounded-lg p-2 focus:ring-2 focus:ring-purple-500"
            >
              <option value="">Select KPI Template</option>
              {kpiLibrary.map((k) => (
                <option key={k.id} value={k.id}>
                  [{k.code}] {k.kpiName} ({k.kraCategory})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Weightage (%) *
              </label>
              <input
                type="text"
                required
                value={formData.weightage}
                onChange={(e) => setFormData({ ...formData, weightage: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2 font-mono"
                placeholder="e.g. 25.00"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Target Value *
              </label>
              <input
                type="text"
                required
                value={formData.target}
                onChange={(e) => setFormData({ ...formData, target: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2 font-mono"
                placeholder="100.00"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Actual Achieved
              </label>
              <input
                type="text"
                value={formData.actualAchievement}
                onChange={(e) => setFormData({ ...formData, actualAchievement: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2 font-mono"
                placeholder="85.00"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Status
              </label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2"
              >
                <option value="ASSIGNED">Assigned</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="SUBMITTED">Submitted for Review</option>
                <option value="EVALUATED">Evaluated</option>
              </select>
            </div>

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
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Manager Assessment Remarks
            </label>
            <textarea
              rows={2}
              value={formData.managerRemarks}
              onChange={(e) => setFormData({ ...formData, managerRemarks: e.target.value })}
              className="w-full text-xs border border-slate-200 rounded-lg p-2"
              placeholder="Feedback on target achievement"
            />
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
              {editingKra ? 'Update KRA' : 'Assign KRA'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
