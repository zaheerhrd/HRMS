import React, { useState, useEffect } from 'react';
import { Settings, Plus, Layers, ShieldCheck, CheckCircle2, AlertCircle, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { ERCategory, ERCategoryType, ERConfidentialityLevel } from '../../types/er.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const ERSettingsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [categories, setCategories] = useState<ERCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [categoryCode, setCategoryCode] = useState('');
  const [categoryName, setCategoryName] = useState('');
  const [categoryType, setCategoryType] = useState<ERCategoryType>('COMPLAINT');
  const [description, setDescription] = useState('');
  const [defaultSlaDays, setDefaultSlaDays] = useState('7');
  const [confidentialityDefault, setConfidentialityDefault] = useState<ERConfidentialityLevel>('NORMAL');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    loadCategories();
  }, [selectedCompanyId]);

  const loadCategories = async () => {
    setLoading(true);
    setError(null);
    try {
      const compParam = selectedCompanyId ? `?companyId=${selectedCompanyId}` : '';
      const res = await authFetch(`/api/er/categories${compParam}`);
      if (!res.ok) throw new Error('Failed to load categories');
      const data = await res.json();
      setCategories(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const res = await authFetch('/api/er/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompanyId || null,
          categoryCode,
          categoryName,
          categoryType,
          description: description || null,
          defaultSlaDays: parseInt(defaultSlaDays, 10) || 7,
          confidentialityDefault,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to create category');
      }

      setIsModalOpen(false);
      setCategoryCode('');
      setCategoryName('');
      setDescription('');
      loadCategories();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Employee Relations Settings & Policy Configuration</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Configurable complaint and grievance categories, SLA turnaround targets, and default confidentiality rules
          </p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="px-3.5 py-1.5 text-xs font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors flex items-center gap-1.5 shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Custom Category</span>
        </button>
      </div>

      {/* Categories Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
            Active Categories & SLAs ({categories.length})
          </h3>
          <span className="text-xs text-slate-400">Shared standards & company-specific classifications</span>
        </div>

        {loading ? (
          <div className="py-16 text-center text-slate-400 text-xs">Loading categories...</div>
        ) : error ? (
          <div className="p-4 bg-red-50 text-red-700 text-xs rounded-lg m-4">{error}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Category Name</th>
                  <th className="py-3 px-4">Module Type</th>
                  <th className="py-3 px-4">Default SLA</th>
                  <th className="py-3 px-4">Confidentiality Tier</th>
                  <th className="py-3 px-4">Scope</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {categories.map((cat) => (
                  <tr key={cat.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                      {cat.categoryCode}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-800">{cat.categoryName}</div>
                      {cat.description && <div className="text-[11px] text-slate-400 line-clamp-1">{cat.description}</div>}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-700 whitespace-nowrap">
                      {cat.categoryType}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-800 whitespace-nowrap">
                      {cat.defaultSlaDays} days
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="text-xs text-slate-700 font-medium">{cat.confidentialityDefault}</span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-slate-500">
                      {cat.companyId ? 'Company Specific' : 'Global Shared Standard'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="font-semibold text-emerald-600">{formatStatusLabel(cat.status)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Category Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
              <h3 className="text-base font-semibold text-slate-900">Add Employee Relations Category</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateCategory} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Category Code</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. CAT-SAFETY"
                    value={categoryCode}
                    onChange={(e) => setCategoryCode(e.target.value.toUpperCase())}
                    className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Target Module</label>
                  <select
                    value={categoryType}
                    onChange={(e) => setCategoryType(e.target.value as ERCategoryType)}
                    className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800"
                  >
                    <option value="COMPLAINT">Complaint</option>
                    <option value="GRIEVANCE">Grievance</option>
                    <option value="CONFLICT">Conflict</option>
                    <option value="COUNSELLING">Counselling</option>
                    <option value="FEEDBACK">Feedback</option>
                    <option value="GENERAL">General</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Category Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Workplace Safety & Hazardous Equipment"
                  value={categoryName}
                  onChange={(e) => setCategoryName(e.target.value)}
                  className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  placeholder="Scope and applicability of this category..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Default SLA (Days)</label>
                  <input
                    type="number"
                    min="1"
                    max="60"
                    value={defaultSlaDays}
                    onChange={(e) => setDefaultSlaDays(e.target.value)}
                    className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Confidentiality Tier</label>
                  <select
                    value={confidentialityDefault}
                    onChange={(e) => setConfidentialityDefault(e.target.value as ERConfidentialityLevel)}
                    className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800"
                  >
                    <option value="NORMAL">Normal</option>
                    <option value="CONFIDENTIAL">Confidential</option>
                    <option value="HIGHLY_CONFIDENTIAL">Highly Confidential</option>
                    <option value="RESTRICTED">Restricted</option>
                  </select>
                </div>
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
                  {isSubmitting ? 'Saving...' : 'Create Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
