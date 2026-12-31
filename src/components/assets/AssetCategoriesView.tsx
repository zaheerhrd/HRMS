import React, { useState, useEffect } from 'react';
import {
  Tag,
  Plus,
  Search,
  CheckCircle2,
  Edit2,
  Trash2,
  Sliders,
  Sparkles,
  Shield,
  Layers,
  Check,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { AssetCategory, AssetType } from '../../types/asset.ts';
import { Modal } from '../common/Modal.tsx';

export const AssetCategoriesView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [categories, setCategories] = useState<AssetCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<AssetCategory | null>(null);

  const [formData, setFormData] = useState({
    categoryCode: '',
    categoryName: '',
    description: '',
    assetType: 'SERIALIZED' as AssetType,
    requiresSerialNumber: true,
    requiresRegistrationNumber: false,
    requiresEmployeeAssignment: true,
    requiresReturn: true,
    requiresClearance: true,
    depreciationApplicable: false,
    maintenanceApplicable: false,
    isActive: true,
  });

  const fetchCategories = async () => {
    if (!selectedCompany) return;
    try {
      setLoading(true);
      const res = await authFetch(`/api/assets/categories?companyId=${selectedCompany.id}`);
      if (res.ok) {
        setCategories(await res.json());
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCategories();
  }, [selectedCompany]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany) return;

    try {
      const url = editingCategory
        ? `/api/assets/categories/${editingCategory.id}`
        : '/api/assets/categories';
      const method = editingCategory ? 'PUT' : 'POST';

      const res = await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          companyId: selectedCompany.id,
        }),
      });

      if (res.ok) {
        setIsModalOpen(false);
        setEditingCategory(null);
        fetchCategories();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to save category');
      }
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleEdit = (cat: AssetCategory) => {
    setEditingCategory(cat);
    setFormData({
      categoryCode: cat.categoryCode,
      categoryName: cat.categoryName,
      description: cat.description || '',
      assetType: cat.assetType,
      requiresSerialNumber: cat.requiresSerialNumber,
      requiresRegistrationNumber: cat.requiresRegistrationNumber,
      requiresEmployeeAssignment: cat.requiresEmployeeAssignment,
      requiresReturn: cat.requiresReturn,
      requiresClearance: cat.requiresClearance,
      depreciationApplicable: cat.depreciationApplicable,
      maintenanceApplicable: cat.maintenanceApplicable,
      isActive: cat.isActive,
    });
    setIsModalOpen(true);
  };

  const filtered = categories.filter(
    (c) =>
      c.categoryName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.categoryCode.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Tag className="w-5 h-5 text-teal-600" />
            <span>Asset Categories Master</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Configurable corporate property categories with governance rules for serialization, exit clearance, and return requirements.
          </p>
        </div>

        <button
          onClick={() => {
            setEditingCategory(null);
            setFormData({
              categoryCode: '',
              categoryName: '',
              description: '',
              assetType: 'SERIALIZED',
              requiresSerialNumber: true,
              requiresRegistrationNumber: false,
              requiresEmployeeAssignment: true,
              requiresReturn: true,
              requiresClearance: true,
              depreciationApplicable: false,
              maintenanceApplicable: false,
              isActive: true,
            });
            setIsModalOpen(true);
          }}
          className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>New Category</span>
        </button>
      </div>

      {/* Search */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search categories by name or code..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
          />
        </div>
        <div className="text-xs text-slate-500">
          Total Categories: <strong className="text-slate-900">{filtered.length}</strong>
        </div>
      </div>

      {/* Categories Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((cat) => (
          <div
            key={cat.id}
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs hover:border-teal-400 transition-all flex flex-col justify-between"
          >
            <div>
              <div className="flex items-start justify-between gap-2 mb-2">
                <span className="font-mono text-xs font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                  {cat.categoryCode}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    cat.assetType === 'SERIALIZED'
                      ? 'bg-blue-50 text-blue-700 border border-blue-200'
                      : 'bg-amber-50 text-amber-700 border border-amber-200'
                  }`}
                >
                  {cat.assetType}
                </span>
              </div>

              <h3 className="text-base font-bold text-slate-900">{cat.categoryName}</h3>
              <p className="text-xs text-slate-500 mt-1 line-clamp-2">{cat.description || 'No description provided.'}</p>

              {/* Badges / Requirements */}
              <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap gap-1.5 text-[10px]">
                {cat.requiresSerialNumber && (
                  <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-medium">Serial Number</span>
                )}
                {cat.requiresEmployeeAssignment && (
                  <span className="bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded font-medium">Employee Custody</span>
                )}
                {cat.requiresClearance && (
                  <span className="bg-purple-50 text-purple-700 px-2 py-0.5 rounded font-bold">Requires Clearance</span>
                )}
                {cat.requiresReturn && (
                  <span className="bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded font-medium">Return Required</span>
                )}
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
              <span
                className={`font-semibold ${
                  cat.isActive ? 'text-emerald-600' : 'text-slate-400'
                } flex items-center gap-1`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${cat.isActive ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                {cat.isActive ? 'Active' : 'Inactive'}
              </span>

              <button
                onClick={() => handleEdit(cat)}
                className="text-teal-600 font-semibold hover:text-teal-800 flex items-center gap-1 cursor-pointer"
              >
                <Edit2 className="w-3.5 h-3.5" />
                <span>Configure</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Category Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingCategory ? 'Edit Asset Category' : 'Create Asset Category'}
        maxWidth="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Category Code *</label>
              <input
                type="text"
                placeholder="e.g. CAT-IT-LAP"
                value={formData.categoryCode}
                onChange={(e) => setFormData({ ...formData, categoryCode: e.target.value.toUpperCase() })}
                required
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Category Name *</label>
              <input
                type="text"
                placeholder="e.g. Laptops & PCs"
                value={formData.categoryName}
                onChange={(e) => setFormData({ ...formData, categoryName: e.target.value })}
                required
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Description</label>
            <textarea
              rows={2}
              placeholder="Detailed description of items in this category"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Tracking Type</label>
            <select
              value={formData.assetType}
              onChange={(e) => setFormData({ ...formData, assetType: e.target.value as AssetType })}
              className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
            >
              <option value="SERIALIZED">SERIALIZED (Each unit has unique asset tag / serial)</option>
              <option value="NON_SERIALIZED_QUANTITY">NON_SERIALIZED (Quantity/batch based: Uniform, PPE)</option>
            </select>
          </div>

          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
              Governance & Lifecycle Rules
            </span>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.requiresSerialNumber}
                  onChange={(e) => setFormData({ ...formData, requiresSerialNumber: e.target.checked })}
                  className="rounded text-teal-600 focus:ring-teal-500"
                />
                <span>Requires Serial Number</span>
              </label>

              <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.requiresClearance}
                  onChange={(e) => setFormData({ ...formData, requiresClearance: e.target.checked })}
                  className="rounded text-teal-600 focus:ring-teal-500"
                />
                <span className="font-semibold text-purple-700">Enforce Exit Clearance</span>
              </label>

              <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.requiresReturn}
                  onChange={(e) => setFormData({ ...formData, requiresReturn: e.target.checked })}
                  className="rounded text-teal-600 focus:ring-teal-500"
                />
                <span>Requires Physical Return</span>
              </label>

              <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.requiresEmployeeAssignment}
                  onChange={(e) => setFormData({ ...formData, requiresEmployeeAssignment: e.target.checked })}
                  className="rounded text-teal-600 focus:ring-teal-500"
                />
                <span>Requires Custodian Assignment</span>
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white font-semibold rounded-xl cursor-pointer"
            >
              Save Category
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
