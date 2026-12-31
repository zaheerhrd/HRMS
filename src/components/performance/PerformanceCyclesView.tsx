import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  AlertCircle,
  Edit2,
  Trash2,
  Lock,
  ChevronRight,
  TrendingUp,
  X,
} from 'lucide-react';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { PerformanceCycle } from '../../types/performance.ts';
import { Modal } from '../common/Modal.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const PerformanceCyclesView: React.FC = () => {
  const { selectedCompany } = useCompany();
  const [cycles, setCycles] = useState<PerformanceCycle[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCycle, setEditingCycle] = useState<PerformanceCycle | null>(null);

  const [formData, setFormData] = useState({
    cycleCode: '',
    cycleName: '',
    cycleType: 'ANNUAL',
    startDate: '',
    endDate: '',
    goalSettingStart: '',
    goalSettingEnd: '',
    selfAppraisalStart: '',
    selfAppraisalEnd: '',
    supervisorAppraisalStart: '',
    supervisorAppraisalEnd: '',
    status: 'DRAFT',
    description: '',
  });

  const fetchCycles = async () => {
    if (!selectedCompany?.id) return;
    try {
      setLoading(true);
      const res = await fetch(`/api/performance/cycles?companyId=${selectedCompany.id}`);
      if (res.ok) {
        const data = await res.json();
        setCycles(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Error fetching cycles:', err);
      setCycles([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCycles();
  }, [selectedCompany?.id]);

  const handleOpenModal = (cycle?: PerformanceCycle) => {
    if (cycle) {
      setEditingCycle(cycle);
      setFormData({
        cycleCode: cycle.cycleCode || '',
        cycleName: cycle.cycleName || '',
        cycleType: cycle.cycleType || 'ANNUAL',
        startDate: cycle.startDate || '',
        endDate: cycle.endDate || '',
        goalSettingStart: cycle.goalSettingStart || '',
        goalSettingEnd: cycle.goalSettingEnd || '',
        selfAppraisalStart: cycle.selfAppraisalStart || '',
        selfAppraisalEnd: cycle.selfAppraisalEnd || '',
        supervisorAppraisalStart: cycle.supervisorAppraisalStart || '',
        supervisorAppraisalEnd: cycle.supervisorAppraisalEnd || '',
        status: cycle.status || 'DRAFT',
        description: cycle.description || '',
      });
    } else {
      setEditingCycle(null);
      const year = new Date().getFullYear();
      setFormData({
        cycleCode: `CYC-${year}`,
        cycleName: `Annual Appraisal Cycle ${year}`,
        cycleType: 'ANNUAL',
        startDate: `${year}-01-01`,
        endDate: `${year}-12-31`,
        goalSettingStart: `${year}-01-15`,
        goalSettingEnd: `${year}-02-15`,
        selfAppraisalStart: `${year}-11-01`,
        selfAppraisalEnd: `${year}-11-20`,
        supervisorAppraisalStart: `${year}-11-21`,
        supervisorAppraisalEnd: `${year}-12-10`,
        status: 'OPEN',
        description: 'Organizational performance review cycle',
      });
    }
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany?.id) return;

    try {
      const payload = {
        ...formData,
        companyId: selectedCompany.id,
      };

      let res;
      if (editingCycle) {
        res = await fetch(`/api/performance/cycles/${editingCycle.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      } else {
        res = await fetch('/api/performance/cycles', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      }

      if (res.ok) {
        setIsModalOpen(false);
        await fetchCycles();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to save cycle');
      }
    } catch (err) {
      console.error('Error saving cycle:', err);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this performance cycle?')) return;
    try {
      const res = await fetch(`/api/performance/cycles/${id}`, { method: 'DELETE' });
      if (res.ok) {
        await fetchCycles();
      }
    } catch (err) {
      console.error('Error deleting cycle:', err);
    }
  };

  const filteredCycles = cycles.filter((c) => {
    const q = searchQuery.toLowerCase();
    return (
      (c.cycleName || '').toLowerCase().includes(q) ||
      (c.cycleCode || '').toLowerCase().includes(q) ||
      (c.cycleType || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Calendar className="w-5 h-5 text-purple-600" />
            Performance & Appraisal Cycles
          </h2>
          <p className="text-xs text-slate-500">
            Define corporate appraisal timelines, review stages, and automated status locks
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search cycles..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white focus:outline-hidden focus:ring-2 focus:ring-purple-500 w-56"
            />
          </div>

          <button
            onClick={() => handleOpenModal()}
            className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs"
          >
            <Plus className="w-4 h-4" />
            New Cycle
          </button>
        </div>
      </div>

      {/* Cycles Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200 uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4">Cycle Code & Name</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Active Period</th>
                <th className="py-3 px-4">Self Appraisal</th>
                <th className="py-3 px-4">Manager Review</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Loading appraisal cycles...
                  </td>
                </tr>
              ) : filteredCycles.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No performance cycles found. Click &quot;New Cycle&quot; to define one.
                  </td>
                </tr>
              ) : (
                filteredCycles.map((cycle) => (
                  <tr key={cycle.id} className="hover:bg-purple-50/20 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{cycle.cycleName}</div>
                      <div className="text-[11px] font-mono text-slate-400">{cycle.cycleCode}</div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-50 text-purple-700 border border-purple-200">
                        {cycle.cycleType}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-700 font-mono text-[11px]">
                      {formatDate(cycle.startDate)} to {formatDate(cycle.endDate)}
                    </td>
                    <td className="py-3 px-4 text-slate-500 text-[11px]">
                      {cycle.selfAppraisalStart && cycle.selfAppraisalEnd ? (
                        <span>{formatDate(cycle.selfAppraisalStart)} &rarr; {formatDate(cycle.selfAppraisalEnd)}</span>
                      ) : (
                        <span className="text-slate-400 italic">Not set</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-500 text-[11px]">
                      {cycle.supervisorAppraisalStart && cycle.supervisorAppraisalEnd ? (
                        <span>{formatDate(cycle.supervisorAppraisalStart)} &rarr; {formatDate(cycle.supervisorAppraisalEnd)}</span>
                      ) : (
                        <span className="text-slate-400 italic">Not set</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          cycle.status === 'OPEN'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : cycle.status === 'CLOSED'
                            ? 'bg-slate-100 text-slate-600 border border-slate-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        {formatStatusLabel(cycle.status)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => handleOpenModal(cycle)}
                          className="p-1 hover:text-purple-600 rounded transition-colors"
                          title="Edit Cycle"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(cycle.id)}
                          className="p-1 hover:text-rose-600 rounded transition-colors"
                          title="Delete Cycle"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cycle Modal Form */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingCycle ? 'Edit Performance Cycle' : 'Create Performance Cycle'}
        maxWidth="2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Cycle Code *
              </label>
              <input
                type="text"
                required
                value={formData.cycleCode}
                onChange={(e) => setFormData({ ...formData, cycleCode: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2 focus:ring-2 focus:ring-purple-500"
                placeholder="e.g. CYC-2026"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Cycle Type *
              </label>
              <select
                value={formData.cycleType}
                onChange={(e) => setFormData({ ...formData, cycleType: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2 focus:ring-2 focus:ring-purple-500"
              >
                <option value="ANNUAL">Annual Review</option>
                <option value="HALF_YEARLY">Half-Yearly Review</option>
                <option value="QUARTERLY">Quarterly Review</option>
                <option value="PROBATIONARY">Probationary Review</option>
                <option value="PROJECT">Project Review</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Cycle Name *
            </label>
            <input
              type="text"
              required
              value={formData.cycleName}
              onChange={(e) => setFormData({ ...formData, cycleName: e.target.value })}
              className="w-full text-xs border border-slate-200 rounded-lg p-2 focus:ring-2 focus:ring-purple-500"
              placeholder="e.g. Annual Appraisal Cycle 2026"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Start Date *
              </label>
              <input
                type="date"
                required
                value={formData.startDate}
                onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2 focus:ring-2 focus:ring-purple-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                End Date *
              </label>
              <input
                type="date"
                required
                value={formData.endDate}
                onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2 focus:ring-2 focus:ring-purple-500"
              />
            </div>
          </div>

          {/* Sub-stages */}
          <div className="p-3 bg-purple-50/50 border border-purple-100 rounded-xl space-y-3">
            <span className="text-xs font-bold text-purple-900 block">
              Sub-Stage Windows (Self & Manager Appraisals)
            </span>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-[11px] text-slate-600 block mb-0.5">Self Appraisal Start</label>
                <input
                  type="date"
                  value={formData.selfAppraisalStart}
                  onChange={(e) => setFormData({ ...formData, selfAppraisalStart: e.target.value })}
                  className="w-full text-xs border border-slate-200 rounded p-1.5 bg-white"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-600 block mb-0.5">Self Appraisal End</label>
                <input
                  type="date"
                  value={formData.selfAppraisalEnd}
                  onChange={(e) => setFormData({ ...formData, selfAppraisalEnd: e.target.value })}
                  className="w-full text-xs border border-slate-200 rounded p-1.5 bg-white"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-600 block mb-0.5">Manager Review Start</label>
                <input
                  type="date"
                  value={formData.supervisorAppraisalStart}
                  onChange={(e) => setFormData({ ...formData, supervisorAppraisalStart: e.target.value })}
                  className="w-full text-xs border border-slate-200 rounded p-1.5 bg-white"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-600 block mb-0.5">Manager Review End</label>
                <input
                  type="date"
                  value={formData.supervisorAppraisalEnd}
                  onChange={(e) => setFormData({ ...formData, supervisorAppraisalEnd: e.target.value })}
                  className="w-full text-xs border border-slate-200 rounded p-1.5 bg-white"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Status
              </label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2 focus:ring-2 focus:ring-purple-500"
              >
                <option value="DRAFT">Draft</option>
                <option value="OPEN">Open (Active)</option>
                <option value="SELF_ASSESSMENT">Self Assessment Stage</option>
                <option value="SUPERVISOR_ASSESSMENT">Supervisor Assessment Stage</option>
                <option value="CALIBRATION">Calibration Stage</option>
                <option value="CLOSED">Closed</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Description
              </label>
              <input
                type="text"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2 focus:ring-2 focus:ring-purple-500"
                placeholder="Optional notes or instructions"
              />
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
              {editingCycle ? 'Update Cycle' : 'Create Cycle'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
