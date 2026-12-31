import React, { useState, useEffect } from 'react';
import {
  Layers,
  Plus,
  Search,
  CheckCircle2,
  AlertCircle,
  Edit2,
  Trash2,
  Banknote,
  DollarSign,
  Shield,
  FileText,
  Percent,
  Clock,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { LoanType, InterestMethod } from '../../types/loan.ts';
import { Modal } from '../common/Modal.tsx';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const LoanTypesView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [types, setTypes] = useState<LoanType[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingType, setEditingType] = useState<LoanType | null>(null);

  const [formData, setFormData] = useState<Partial<LoanType>>({
    typeCode: '',
    typeName: '',
    description: '',
    minServiceMonths: 6,
    maxAmount: 500000,
    maxSalaryMultiple: 3.0,
    maxTenureMonths: 24,
    minInstallmentAmount: 5000,
    interestApplicable: false,
    interestMethod: 'NO_INTEREST',
    interestRate: 0,
    requiresGuarantor: false,
    requiresDocuments: true,
    status: 'ACTIVE',
  });

  const fetchTypes = async () => {
    if (!selectedCompany) return;
    try {
      setLoading(true);
      const res = await authFetch(`/api/loans/types?companyId=${selectedCompany.id}`);
      if (res.ok) {
        const data = await res.json();
        setTypes(data);
      }
    } catch (err) {
      console.error('Error fetching loan types:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTypes();
  }, [selectedCompany]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany) return;

    try {
      const url = editingType ? `/api/loans/types/${editingType.id}` : '/api/loans/types';
      const method = editingType ? 'PUT' : 'POST';

      const res = await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompany.id,
          ...formData,
        }),
      });

      if (res.ok) {
        setShowModal(false);
        setEditingType(null);
        fetchTypes();
      }
    } catch (err) {
      console.error('Error saving loan type:', err);
    }
  };

  const handleEdit = (t: LoanType) => {
    setEditingType(t);
    setFormData(t);
    setShowModal(true);
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this loan type?')) return;
    try {
      const res = await authFetch(`/api/loans/types/${id}`, { method: 'DELETE' });
      if (res.ok) fetchTypes();
    } catch (err) {
      console.error('Error deleting loan type:', err);
    }
  };

  const filtered = types.filter(
    (t) =>
      t.typeName.toLowerCase().includes(search.toLowerCase()) ||
      t.typeCode.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Layers className="w-5 h-5 text-emerald-600" />
            Loan Schemes & Types
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Configure company loan categories, maximum salary multiples, eligibility tenure, and interest models.
          </p>
        </div>

        <button
          onClick={() => {
            setEditingType(null);
            setFormData({
              typeCode: '',
              typeName: '',
              description: '',
              minServiceMonths: 6,
              maxAmount: 500000,
              maxSalaryMultiple: 3.0,
              maxTenureMonths: 24,
              minInstallmentAmount: 5000,
              interestApplicable: false,
              interestMethod: 'NO_INTEREST',
              interestRate: 0,
              requiresGuarantor: false,
              requiresDocuments: true,
              status: 'ACTIVE',
            });
            setShowModal(true);
          }}
          className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Create Loan Scheme
        </button>
      </div>

      {/* Search Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search by code or scheme name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
          />
        </div>
      </div>

      {/* Loan Types Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {loading ? (
          <div className="col-span-full py-12 text-center text-xs text-slate-400">Loading loan types...</div>
        ) : filtered.length === 0 ? (
          <div className="col-span-full py-12 text-center text-xs text-slate-400">No loan schemes found.</div>
        ) : (
          filtered.map((t) => (
            <div
              key={t.id}
              className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs hover:shadow-md transition-shadow flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                    {t.typeCode}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      t.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {formatStatusLabel(t.status)}
                  </span>
                </div>

                <h3 className="text-base font-bold text-slate-900 mt-2.5">{t.typeName}</h3>
                <p className="text-xs text-slate-500 line-clamp-2 mt-1">{t.description || 'No description provided.'}</p>

                <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-[11px] text-slate-400 block">Max Limit</span>
                    <span className="font-bold text-slate-800">
                      PKR {parseFloat(String(t.maxAmount || 0)).toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">Salary Multiple</span>
                    <span className="font-bold text-slate-800">{t.maxSalaryMultiple}x Gross</span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">Max Tenure</span>
                    <span className="font-bold text-slate-800">{t.maxTenureMonths} Months</span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">Service Required</span>
                    <span className="font-bold text-slate-800">{t.minServiceMonths} Months</span>
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-2 flex-wrap">
                  {t.requiresGuarantor && (
                    <span className="inline-flex items-center gap-1 text-[10px] bg-amber-50 text-amber-700 px-2 py-0.5 rounded-md font-semibold">
                      <Shield className="w-3 h-3" /> Guarantor Required
                    </span>
                  )}
                  {t.requiresDocuments && (
                    <span className="inline-flex items-center gap-1 text-[10px] bg-blue-50 text-blue-700 px-2 py-0.5 rounded-md font-semibold">
                      <FileText className="w-3 h-3" /> Verified Docs
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 text-[10px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md font-semibold">
                    {t.interestMethod === 'NO_INTEREST' ? '0% (Interest-Free)' : `${t.interestRate}% Interest`}
                  </span>
                </div>
              </div>

              <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  onClick={() => handleEdit(t)}
                  className="p-1.5 text-slate-500 hover:text-emerald-600 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                  title="Edit Type"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
                <button
                  onClick={() => handleDelete(t.id)}
                  className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                  title="Delete Type"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Create / Edit Modal */}
      {showModal && (
        <Modal
          isOpen={showModal}
          onClose={() => setShowModal(false)}
          title={editingType ? 'Edit Loan Scheme' : 'Create New Loan Scheme'}
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Scheme Code</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. LT-PERS"
                  value={formData.typeCode || ''}
                  onChange={(e) => setFormData({ ...formData, typeCode: e.target.value.toUpperCase() })}
                  className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 font-mono uppercase focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Scheme Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Personal Welfare Loan"
                  value={formData.typeName || ''}
                  onChange={(e) => setFormData({ ...formData, typeName: e.target.value })}
                  className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Description</label>
              <textarea
                rows={2}
                placeholder="Details of the loan purpose and eligibility terms..."
                value={formData.description || ''}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Max Amount (PKR)</label>
                <input
                  type="number"
                  required
                  value={formData.maxAmount || 0}
                  onChange={(e) => setFormData({ ...formData, maxAmount: parseFloat(e.target.value) })}
                  className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Max Gross Salary Multiple</label>
                <input
                  type="number"
                  step="0.5"
                  required
                  value={formData.maxSalaryMultiple || 3.0}
                  onChange={(e) => setFormData({ ...formData, maxSalaryMultiple: parseFloat(e.target.value) })}
                  className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Max Tenure (Months)</label>
                <input
                  type="number"
                  required
                  value={formData.maxTenureMonths || 24}
                  onChange={(e) => setFormData({ ...formData, maxTenureMonths: parseInt(e.target.value, 10) })}
                  className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Min Service Required (Months)</label>
                <input
                  type="number"
                  required
                  value={formData.minServiceMonths || 6}
                  onChange={(e) => setFormData({ ...formData, minServiceMonths: parseInt(e.target.value, 10) })}
                  className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Interest Method</label>
                <select
                  value={formData.interestMethod || 'NO_INTEREST'}
                  onChange={(e) => setFormData({ ...formData, interestMethod: e.target.value as InterestMethod })}
                  className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="NO_INTEREST">No Interest (0%)</option>
                  <option value="FLAT">Flat Interest</option>
                  <option value="REDUCING_BALANCE">Reducing Balance (EMI)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                <input
                  type="number"
                  step="0.1"
                  value={formData.interestRate || 0}
                  onChange={(e) => setFormData({ ...formData, interestRate: parseFloat(e.target.value) })}
                  disabled={formData.interestMethod === 'NO_INTEREST'}
                  className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-100"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!formData.requiresGuarantor}
                  onChange={(e) => setFormData({ ...formData, requiresGuarantor: e.target.checked })}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span className="text-xs text-slate-700 font-semibold">Requires Internal Employee Guarantor</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!formData.requiresDocuments}
                  onChange={(e) => setFormData({ ...formData, requiresDocuments: e.target.checked })}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span className="text-xs text-slate-700 font-semibold">Mandatory Supporting Documents Required</span>
              </label>
            </div>

            <div className="flex justify-end gap-2.5 pt-4">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 border border-slate-200 text-slate-600 text-xs font-semibold rounded-xl hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
              >
                {editingType ? 'Update Scheme' : 'Create Scheme'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
