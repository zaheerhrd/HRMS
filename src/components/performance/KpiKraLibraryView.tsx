import React, { useState, useEffect } from 'react';
import {
  Target,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  Edit2,
  Trash2,
  Building2,
  Sliders,
  TrendingUp,
  TrendingDown,
} from 'lucide-react';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { KpiKraLibraryItem } from '../../types/performance.ts';
import { Modal } from '../common/Modal.tsx';

export const KpiKraLibraryView: React.FC = () => {
  const { selectedCompany } = useCompany();
  const [kpis, setKpis] = useState<KpiKraLibraryItem[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingKpi, setEditingKpi] = useState<KpiKraLibraryItem | null>(null);

  const [formData, setFormData] = useState({
    code: '',
    kraCategory: 'Productivity & Engineering',
    kpiName: '',
    description: '',
    measurementMethod: 'PERCENTAGE',
    unitOfMeasurement: '%',
    baseline: '80.00',
    direction: 'HIGHER_IS_BETTER',
    dataSource: 'MANUAL_ENTRY',
    departmentId: '',
    isActive: true,
  });

  const fetchData = async () => {
    if (!selectedCompany?.id) return;
    try {
      setLoading(true);
      const [kpiRes, deptRes] = await Promise.all([
        fetch(`/api/performance/kpi-library?companyId=${selectedCompany.id}`),
        fetch(`/api/departments?companyId=${selectedCompany.id}`),
      ]);

      if (kpiRes.ok) {
        const kpiData = await kpiRes.json();
        setKpis(Array.isArray(kpiData) ? kpiData : []);
      }
      if (deptRes.ok) {
        const deptData = await deptRes.json();
        setDepartments(Array.isArray(deptData) ? deptData : []);
      }
    } catch (err) {
      console.error('Error fetching KPI library:', err);
      setKpis([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedCompany?.id]);

  const handleOpenModal = (item?: KpiKraLibraryItem) => {
    if (item) {
      setEditingKpi(item);
      setFormData({
        code: item.code || '',
        kraCategory: item.kraCategory || 'Productivity & Engineering',
        kpiName: item.kpiName || '',
        description: item.description || '',
        measurementMethod: item.measurementMethod || 'PERCENTAGE',
        unitOfMeasurement: item.unitOfMeasurement || '%',
        baseline: String(item.baseline || '0.00'),
        direction: item.direction || 'HIGHER_IS_BETTER',
        dataSource: item.dataSource || 'MANUAL_ENTRY',
        departmentId: item.departmentId || '',
        isActive: item.isActive !== false,
      });
    } else {
      setEditingKpi(null);
      const codeNum = Math.floor(10 + Math.random() * 90);
      setFormData({
        code: `KPI-${codeNum}`,
        kraCategory: 'Productivity & Engineering',
        kpiName: '',
        description: '',
        measurementMethod: 'PERCENTAGE',
        unitOfMeasurement: '%',
        baseline: '85.00',
        direction: 'HIGHER_IS_BETTER',
        dataSource: 'MANUAL_ENTRY',
        departmentId: '',
        isActive: true,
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
      if (editingKpi) {
        res = await fetch(`/api/performance/kpi-library/${editingKpi.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      } else {
        res = await fetch('/api/performance/kpi-library', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      }

      if (res.ok) {
        setIsModalOpen(false);
        await fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to save KPI');
      }
    } catch (err) {
      console.error('Error saving KPI:', err);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this KPI library item?')) return;
    try {
      const res = await fetch(`/api/performance/kpi-library/${id}`, { method: 'DELETE' });
      if (res.ok) {
        await fetchData();
      }
    } catch (err) {
      console.error('Error deleting KPI:', err);
    }
  };

  const categories = Array.from(new Set(kpis.map((k) => k.kraCategory).filter(Boolean)));

  const filteredKpis = kpis.filter((k) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      (k.kpiName || '').toLowerCase().includes(q) ||
      (k.code || '').toLowerCase().includes(q) ||
      (k.kraCategory || '').toLowerCase().includes(q);
    const matchesCat = categoryFilter === 'ALL' || k.kraCategory === categoryFilter;
    return matchesSearch && matchesCat;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Target className="w-5 h-5 text-purple-600" />
            KPI & KRA Master Library
          </h2>
          <p className="text-xs text-slate-500">
            Standard organizational key performance indicators and target benchmarks
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-700"
          >
            <option value="ALL">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search KPIs..."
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
            Add KPI
          </button>
        </div>
      </div>

      {/* KPI Cards / Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200 uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4">Code & KPI Name</th>
                <th className="py-3 px-4">KRA Category</th>
                <th className="py-3 px-4">Method & Unit</th>
                <th className="py-3 px-4">Baseline Target</th>
                <th className="py-3 px-4">Direction</th>
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Loading KPI library...
                  </td>
                </tr>
              ) : filteredKpis.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No KPIs found. Click &quot;Add KPI&quot; to build your library.
                  </td>
                </tr>
              ) : (
                filteredKpis.map((kpi) => (
                  <tr key={kpi.id} className="hover:bg-purple-50/20 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{kpi.kpiName}</div>
                      <div className="text-[11px] font-mono text-purple-600">{kpi.code}</div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700">
                        {kpi.kraCategory}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px]">
                      {kpi.measurementMethod} ({kpi.unitOfMeasurement || '%'})
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] font-bold text-slate-900">
                      {kpi.baseline} {kpi.unitOfMeasurement || ''}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          kpi.direction === 'HIGHER_IS_BETTER'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-blue-50 text-blue-700 border border-blue-200'
                        }`}
                      >
                        {kpi.direction === 'HIGHER_IS_BETTER' ? (
                          <TrendingUp className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <TrendingDown className="w-3 h-3 text-blue-600" />
                        )}
                        {kpi.direction === 'HIGHER_IS_BETTER' ? 'Higher is Better' : 'Lower is Better'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-500">
                      {kpi.departmentName || 'All Departments'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => handleOpenModal(kpi)}
                          className="p-1 hover:text-purple-600 rounded transition-colors"
                          title="Edit KPI"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(kpi.id)}
                          className="p-1 hover:text-rose-600 rounded transition-colors"
                          title="Delete KPI"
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

      {/* KPI Modal Form */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingKpi ? 'Edit KPI Benchmark' : 'Add KPI Benchmark'}
        maxWidth="xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                KPI Code *
              </label>
              <input
                type="text"
                required
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2 focus:ring-2 focus:ring-purple-500"
                placeholder="e.g. KPI-ENG-01"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                KRA Category *
              </label>
              <input
                type="text"
                required
                value={formData.kraCategory}
                onChange={(e) => setFormData({ ...formData, kraCategory: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2 focus:ring-2 focus:ring-purple-500"
                placeholder="e.g. Production, Quality, Sales"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              KPI Title & Benchmark *
            </label>
            <input
              type="text"
              required
              value={formData.kpiName}
              onChange={(e) => setFormData({ ...formData, kpiName: e.target.value })}
              className="w-full text-xs border border-slate-200 rounded-lg p-2 focus:ring-2 focus:ring-purple-500"
              placeholder="e.g. On-Time Sprint Delivery Velocity"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Method
              </label>
              <select
                value={formData.measurementMethod}
                onChange={(e) => setFormData({ ...formData, measurementMethod: e.target.value as any })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2"
              >
                <option value="PERCENTAGE">Percentage</option>
                <option value="NUMERIC">Numeric</option>
                <option value="AMOUNT">Amount / Currency</option>
                <option value="BOOLEAN">Yes / No</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Unit
              </label>
              <input
                type="text"
                value={formData.unitOfMeasurement}
                onChange={(e) => setFormData({ ...formData, unitOfMeasurement: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2"
                placeholder="e.g. %, Days, PKR"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Baseline Target
              </label>
              <input
                type="text"
                value={formData.baseline}
                onChange={(e) => setFormData({ ...formData, baseline: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2 font-mono"
                placeholder="80.00"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Direction
              </label>
              <select
                value={formData.direction}
                onChange={(e) => setFormData({ ...formData, direction: e.target.value as any })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2"
              >
                <option value="HIGHER_IS_BETTER">Higher is Better (&ge; Target)</option>
                <option value="LOWER_IS_BETTER">Lower is Better (&le; Target)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Department (Optional)
              </label>
              <select
                value={formData.departmentId}
                onChange={(e) => setFormData({ ...formData, departmentId: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg p-2"
              >
                <option value="">All Departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.departmentName}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Description & Formula
            </label>
            <textarea
              rows={2}
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full text-xs border border-slate-200 rounded-lg p-2 focus:ring-2 focus:ring-purple-500"
              placeholder="Calculation formula or instructions"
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
              {editingKpi ? 'Update KPI' : 'Save KPI'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
