import React, { useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Plus,
  Filter,
  Search,
  SlidersHorizontal,
  Info,
  Edit2,
  RefreshCw,
} from 'lucide-react';
import { HRKpiDefinition } from '../../types/analytics';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface HRKpiDashboardViewProps {
  scorecard: HRKpiDefinition[];
  loading: boolean;
  onRefresh: () => void;
  onSaveKpi: (kpi: Partial<HRKpiDefinition>) => Promise<void>;
}

export const HRKpiDashboardView: React.FC<HRKpiDashboardViewProps> = ({
  scorecard,
  loading,
  onRefresh,
  onSaveKpi,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [editingKpi, setEditingKpi] = useState<HRKpiDefinition | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Form state
  const [formData, setFormData] = useState<Partial<HRKpiDefinition>>({
    kpiCode: '',
    kpiName: '',
    category: 'WORKFORCE',
    formula: '',
    dataSource: '',
    frequency: 'MONTHLY',
    targetValue: 95,
    minimumAcceptable: 90,
    measurementUnit: '%',
    direction: 'HIGHER_IS_BETTER',
    responsibleDept: 'HR Operations',
  });

  const categories = [
    'ALL',
    'WORKFORCE',
    'ATTENDANCE',
    'PAYROLL',
    'TURNOVER',
    'RECRUITMENT',
    'TRAINING',
    'PERFORMANCE',
    'COMPLIANCE',
  ];

  const filteredScorecard = scorecard.filter((kpi) => {
    const matchesCategory = selectedCategory === 'ALL' || kpi.category === selectedCategory;
    const matchesSearch =
      kpi.kpiName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      kpi.kpiCode.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (kpi.description && kpi.description.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesCategory && matchesSearch;
  });

  const onTargetCount = scorecard.filter(
    (s) => s.performanceStatus === 'ON_TARGET' || s.performanceStatus === 'ABOVE_TARGET'
  ).length;
  const belowTargetCount = scorecard.filter((s) => s.performanceStatus === 'BELOW_TARGET').length;
  const criticalCount = scorecard.filter((s) => s.performanceStatus === 'CRITICAL').length;

  const handleOpenAdd = () => {
    setEditingKpi(null);
    setFormData({
      kpiCode: `KPI-${String(scorecard.length + 1).padStart(2, '0')}`,
      kpiName: '',
      category: 'WORKFORCE',
      formula: '',
      dataSource: '',
      frequency: 'MONTHLY',
      targetValue: 95,
      minimumAcceptable: 90,
      measurementUnit: '%',
      direction: 'HIGHER_IS_BETTER',
      responsibleDept: 'HR Operations',
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (kpi: HRKpiDefinition) => {
    setEditingKpi(kpi);
    setFormData({
      id: kpi.id,
      kpiCode: kpi.kpiCode,
      kpiName: kpi.kpiName,
      description: kpi.description,
      category: kpi.category,
      formula: kpi.formula,
      dataSource: kpi.dataSource,
      frequency: kpi.frequency,
      targetValue: kpi.targetValue,
      minimumAcceptable: kpi.minimumAcceptable,
      measurementUnit: kpi.measurementUnit,
      direction: kpi.direction,
      responsibleDept: kpi.responsibleDept,
      responsiblePerson: kpi.responsiblePerson,
      status: kpi.status,
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveKpi(formData);
      setIsModalOpen(false);
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & KPI Performance Summary Cards */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Institutional HR KPI Scorecard</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Operational effectiveness metrics evaluated live against corporate manufacturing targets.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onRefresh}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-medium transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Recalculate KPIs
          </button>
          <button
            onClick={handleOpenAdd}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-medium shadow-sm transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Configure New KPI
          </button>
        </div>
      </div>

      {/* Scorecard Quick Statistics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <span className="text-xs font-medium text-slate-500">Total Tracked KPIs</span>
          <div className="text-2xl font-bold text-slate-900 mt-1">{scorecard.length}</div>
          <div className="text-xs text-slate-500 mt-1">Configured library metrics</div>
        </div>

        <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-emerald-800">On Target / Above</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-900 mt-1">{onTargetCount}</div>
          <div className="text-xs text-emerald-700 mt-1">
            {scorecard.length > 0 ? Math.round((onTargetCount / scorecard.length) * 100) : 0}% compliance rate
          </div>
        </div>

        <div className="bg-amber-50 p-4 rounded-xl border border-amber-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-amber-800">Below Target</span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-amber-900 mt-1">{belowTargetCount}</div>
          <div className="text-xs text-amber-700 mt-1">Within tolerance range</div>
        </div>

        <div className="bg-rose-50 p-4 rounded-xl border border-rose-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-rose-800">Critical Variance</span>
            <XCircle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-bold text-rose-900 mt-1">{criticalCount}</div>
          <div className="text-xs text-rose-700 mt-1">Action plan required</div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-thin">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                selectedCategory === cat
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative min-w-[240px]">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search KPI code or metric..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* Scorecard Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                <th className="py-3 px-4">KPI Code</th>
                <th className="py-3 px-4">Metric Name & Definition</th>
                <th className="py-3 px-3">Category</th>
                <th className="py-3 px-3 text-right">Target</th>
                <th className="py-3 px-3 text-right">Actual</th>
                <th className="py-3 px-3 text-right">Variance</th>
                <th className="py-3 px-3 text-center">Direction</th>
                <th className="py-3 px-3 text-center">Status</th>
                <th className="py-3 px-3 text-center">Trend</th>
                <th className="py-3 px-3 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredScorecard.length === 0 ? (
                <tr>
                  <td colSpan={10} className="text-center py-8 text-slate-400">
                    No KPI definitions matching your criteria.
                  </td>
                </tr>
              ) : (
                filteredScorecard.map((kpi, index) => {
                  const isLowerBetter = kpi.direction === 'LOWER_IS_BETTER';

                  return (
                    <tr key={kpi.id || kpi.kpiCode || `kpi-row-${index}`} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">{kpi.kpiCode}</td>
                      <td className="py-3 px-4 max-w-xs">
                        <div className="font-semibold text-slate-800">{kpi.kpiName}</div>
                        <div className="text-[11px] text-slate-500 line-clamp-1">{kpi.formula}</div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-700">
                          {formatStatusLabel(kpi.category)}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-medium text-slate-700">
                        {kpi.targetValue} {kpi.measurementUnit}
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-slate-900">
                        {kpi.actualValue !== undefined && kpi.actualValue !== null
                          ? `${kpi.actualValue} ${kpi.measurementUnit}`
                          : <span className="text-slate-400 font-medium">Not Calculated</span>}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-medium ${
                          (kpi.variance || 0) > 0
                            ? isLowerBetter
                              ? 'text-rose-600'
                              : 'text-emerald-600'
                            : (kpi.variance || 0) < 0
                            ? isLowerBetter
                              ? 'text-emerald-600'
                              : 'text-rose-600'
                            : 'text-slate-600'
                        }`}
                      >
                        {kpi.variance !== undefined && kpi.variance !== null
                          ? `${kpi.variance > 0 ? '+' : ''}${kpi.variance} ${kpi.measurementUnit}`
                          : '-'}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                            isLowerBetter ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {isLowerBetter ? 'Lower Better' : 'Higher Better'}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            kpi.performanceStatus === 'ON_TARGET' || kpi.performanceStatus === 'ABOVE_TARGET'
                              ? 'bg-emerald-100 text-emerald-800'
                              : kpi.performanceStatus === 'BELOW_TARGET'
                              ? 'bg-amber-100 text-amber-800'
                              : kpi.performanceStatus === 'DATA_UNAVAILABLE'
                              ? 'bg-slate-100 text-slate-600'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {kpi.performanceStatus === 'ON_TARGET' && <CheckCircle2 className="w-3 h-3 text-emerald-600" />}
                          {kpi.performanceStatus === 'BELOW_TARGET' && <AlertTriangle className="w-3 h-3 text-amber-600" />}
                          {kpi.performanceStatus === 'CRITICAL' && <XCircle className="w-3 h-3 text-rose-600" />}
                          {kpi.performanceStatus}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center">
                        {kpi.trend === 'UP' ? (
                          <span className="text-emerald-600 flex items-center justify-center gap-0.5">
                            <TrendingUp className="w-3.5 h-3.5" /> Up
                          </span>
                        ) : kpi.trend === 'DOWN' ? (
                          <span className="text-rose-600 flex items-center justify-center gap-0.5">
                            <TrendingDown className="w-3.5 h-3.5" /> Down
                          </span>
                        ) : (
                          <span className="text-slate-400 flex items-center justify-center gap-0.5">
                            <Minus className="w-3.5 h-3.5" /> Steady
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <button
                          onClick={() => handleOpenEdit(kpi)}
                          className="p-1 hover:bg-slate-100 rounded text-slate-500 hover:text-blue-600 transition-colors"
                          title="Configure KPI Target & Parameters"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit KPI Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-xl overflow-hidden border border-slate-200">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <h3 className="font-bold text-slate-900 text-sm">
                {editingKpi ? `Edit KPI: ${editingKpi.kpiCode}` : 'Configure New Institutional HR KPI'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-lg leading-none"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-medium mb-1">KPI Code</label>
                  <input
                    type="text"
                    required
                    value={formData.kpiCode}
                    onChange={(e) => setFormData({ ...formData, kpiCode: e.target.value })}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Category</label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value as any })}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="WORKFORCE">WORKFORCE</option>
                    <option value="ATTENDANCE">ATTENDANCE</option>
                    <option value="PAYROLL">PAYROLL</option>
                    <option value="TURNOVER">TURNOVER</option>
                    <option value="RECRUITMENT">RECRUITMENT</option>
                    <option value="TRAINING">TRAINING</option>
                    <option value="PERFORMANCE">PERFORMANCE</option>
                    <option value="COMPLIANCE">COMPLIANCE</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-medium mb-1">KPI Name</label>
                <input
                  type="text"
                  required
                  value={formData.kpiName}
                  onChange={(e) => setFormData({ ...formData, kpiName: e.target.value })}
                  placeholder="e.g. Unplanned Absenteeism Rate"
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-medium mb-1">Calculation Formula & Description</label>
                <textarea
                  rows={2}
                  required
                  value={formData.formula}
                  onChange={(e) => setFormData({ ...formData, formula: e.target.value })}
                  placeholder="e.g. Eligible Unplanned Absence Days / Scheduled Working Days * 100"
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Target Value</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={formData.targetValue}
                    onChange={(e) => setFormData({ ...formData, targetValue: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Unit</label>
                  <input
                    type="text"
                    required
                    value={formData.measurementUnit}
                    onChange={(e) => setFormData({ ...formData, measurementUnit: e.target.value })}
                    placeholder="%, DAYS, HRS"
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Target Direction</label>
                  <select
                    value={formData.direction}
                    onChange={(e) => setFormData({ ...formData, direction: e.target.value as any })}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="HIGHER_IS_BETTER">Higher is Better</option>
                    <option value="LOWER_IS_BETTER">Lower is Better</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Responsible Department</label>
                  <input
                    type="text"
                    value={formData.responsibleDept || ''}
                    onChange={(e) => setFormData({ ...formData, responsibleDept: e.target.value })}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Data Source</label>
                  <input
                    type="text"
                    value={formData.dataSource || ''}
                    onChange={(e) => setFormData({ ...formData, dataSource: e.target.value })}
                    placeholder="e.g. Daily Attendance Engine"
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-medium transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium shadow-sm transition-colors flex items-center gap-1.5"
                >
                  {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : null}
                  {editingKpi ? 'Update Target & Definition' : 'Save KPI Definition'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
