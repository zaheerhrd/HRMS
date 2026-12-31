import React, { useState } from 'react';
import { Layers, Plus, Shield, CheckCircle2, AlertTriangle, FileText, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import type { DisciplineMisconductCategory, MisconductSeverity } from '../../types/discipline.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface MisconductCategoriesViewProps {
  categories: DisciplineMisconductCategory[];
  onRefresh: () => void;
}

export const MisconductCategoriesView: React.FC<MisconductCategoriesViewProps> = ({
  categories,
  onRefresh,
}) => {
  const { authFetch } = useAuth();
  const [showAddModal, setShowAddModal] = useState(false);
  const [categoryCode, setCategoryCode] = useState('');
  const [categoryName, setCategoryName] = useState('');
  const [severity, setSeverity] = useState<MisconductSeverity>('MODERATE');
  const [description, setDescription] = useState('');
  const [defaultSlaDays, setDefaultSlaDays] = useState(14);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      setSubmitting(true);
      const res = await authFetch('/api/discipline/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          categoryCode,
          categoryName,
          severity,
          description,
          defaultSlaDays,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to create category');
      }
      setShowAddModal(false);
      setCategoryCode('');
      setCategoryName('');
      setDescription('');
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error creating category');
    } finally {
      setSubmitting(false);
    }
  };

  const severityBadge = (sev: string) => {
    switch (sev) {
      case 'GROSS_MISCONDUCT':
        return <span className="text-[10px] bg-red-900/60 text-red-300 font-bold px-2 py-0.5 rounded border border-red-700/50">GROSS MISCONDUCT</span>;
      case 'MAJOR':
        return <span className="text-[10px] bg-orange-900/60 text-orange-300 font-bold px-2 py-0.5 rounded border border-orange-700/50">MAJOR</span>;
      case 'MODERATE':
        return <span className="text-[10px] bg-amber-900/60 text-amber-300 font-semibold px-2 py-0.5 rounded border border-amber-700/50">MODERATE</span>;
      default:
        return <span className="text-[10px] bg-blue-900/60 text-blue-300 font-semibold px-2 py-0.5 rounded border border-blue-700/50">MINOR</span>;
    }
  };

  return (
    <div className="space-y-4">
      <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl flex items-center justify-between shadow-xs">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Layers className="w-4 h-4 text-indigo-400" />
            <span>Misconduct & Violation Standards</span>
          </h3>
          <p className="text-xs text-slate-400">Configurable policy classifications governing formal disciplinary actions</p>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>New Misconduct Category</span>
        </button>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800 font-semibold">
              <tr>
                <th className="py-3 px-4">Code</th>
                <th className="py-3 px-4">Category Name</th>
                <th className="py-3 px-4">Severity Tier</th>
                <th className="py-3 px-4">Default SLA</th>
                <th className="py-3 px-4">Investigation Default</th>
                <th className="py-3 px-4">Confidentiality</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {categories.map((c) => (
                <tr key={c.id} className="hover:bg-slate-800/40 transition-colors">
                  <td className="py-3 px-4 font-mono font-bold text-indigo-400">{c.categoryCode}</td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-white">{c.categoryName}</div>
                    {c.description && <div className="text-[10px] text-slate-400 max-w-md">{c.description}</div>}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">{severityBadge(c.severity)}</td>
                  <td className="py-3 px-4 font-mono">{c.defaultSlaDays} Days</td>
                  <td className="py-3 px-4">{c.investigationRequiredDefault ? 'Mandatory' : 'Discretionary'}</td>
                  <td className="py-3 px-4 font-mono text-[11px] text-slate-400">{c.confidentialityDefault}</td>
                  <td className="py-3 px-4">
                    <span className="text-[10px] bg-emerald-950 text-emerald-400 border border-emerald-800 px-2 py-0.5 rounded font-mono font-bold">
                      {formatStatusLabel(c.status)}
                    </span>
                  </td>
                </tr>
              ))}
              {categories.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    No misconduct categories defined yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full p-6 text-slate-200 shadow-2xl relative">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-base font-bold text-white">Add Misconduct Category</h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            {error && <div className="mt-3 p-2 bg-red-900/40 border border-red-500 rounded text-red-300 text-xs">{error}</div>}
            <form onSubmit={handleSubmit} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Category Code *</label>
                <input
                  type="text"
                  placeholder="e.g. MISC-ATTN-01"
                  value={categoryCode}
                  onChange={(e) => setCategoryCode(e.target.value.toUpperCase())}
                  required
                  className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Category Name *</label>
                <input
                  type="text"
                  placeholder="e.g. Unauthorized Shift Absence"
                  value={categoryName}
                  onChange={(e) => setCategoryName(e.target.value)}
                  required
                  className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Severity</label>
                  <select
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value as any)}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-white"
                  >
                    <option value="MINOR">Minor</option>
                    <option value="MODERATE">Moderate</option>
                    <option value="MAJOR">Major</option>
                    <option value="GROSS_MISCONDUCT">Gross Misconduct</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Default SLA (Days)</label>
                  <input
                    type="number"
                    min={3}
                    max={60}
                    value={defaultSlaDays}
                    onChange={(e) => setDefaultSlaDays(Number(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Description</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-white"
                />
              </div>
              <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3 py-1.5 text-xs text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded text-xs font-semibold disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : 'Save Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
