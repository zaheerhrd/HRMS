import React, { useState, useEffect } from 'react';
import { HrPolicy } from '../../types/hrms.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { DataTable, Column } from '../common/DataTable.tsx';
import { Modal } from '../common/Modal.tsx';
import { BookOpen, ExternalLink } from 'lucide-react';

export const PolicyMaster: React.FC = () => {
  const { authFetch } = useAuth();
  const { companies, selectedCompanyId } = useCompany();

  const [policies, setPolicies] = useState<HrPolicy[]>([]);
  const [loading, setLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit' | 'view'>('create');
  const [selectedRecord, setSelectedRecord] = useState<HrPolicy | null>(null);

  const [formData, setFormData] = useState({
    companyId: selectedCompanyId || (companies[0]?.id ?? ''),
    policyCode: '',
    policyName: '',
    policyCategory: 'Attendance',
    description: '',
    version: '1.0',
    documentReference: '',
    status: 'ACTIVE' as HrPolicy['status'],
    effectiveFrom: new Date().toISOString().split('T')[0],
    effectiveTo: '',
  });

  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchPolicies = async () => {
    try {
      setLoading(true);
      const url = selectedCompanyId
        ? `/api/policies?companyId=${selectedCompanyId}`
        : '/api/policies';
      const res = await authFetch(url);
      if (res.ok) setPolicies(await res.json());
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPolicies();
    if (selectedCompanyId) {
      setFormData((prev) => ({ ...prev, companyId: selectedCompanyId }));
    }
  }, [selectedCompanyId]);

  const resetForm = () => {
    setFormData({
      companyId: selectedCompanyId || (companies[0]?.id ?? ''),
      policyCode: '',
      policyName: '',
      policyCategory: 'Attendance',
      description: '',
      version: '1.0',
      documentReference: '',
      status: 'ACTIVE',
      effectiveFrom: new Date().toISOString().split('T')[0],
      effectiveTo: '',
    });
    setFormError('');
  };

  const handleAddNew = () => {
    resetForm();
    setSelectedRecord(null);
    setModalMode('create');
    setIsModalOpen(true);
  };

  const handleEdit = (p: HrPolicy) => {
    resetForm();
    setSelectedRecord(p);
    setFormData({
      companyId: p.companyId,
      policyCode: p.policyCode,
      policyName: p.policyName,
      policyCategory: p.policyCategory,
      description: p.description,
      version: p.version,
      documentReference: p.documentReference || '',
      status: p.status,
      effectiveFrom: p.effectiveFrom ? p.effectiveFrom.split('T')[0] : '',
      effectiveTo: p.effectiveTo ? p.effectiveTo.split('T')[0] : '',
    });
    setModalMode('edit');
    setIsModalOpen(true);
  };

  const handleView = (p: HrPolicy) => {
    handleEdit(p);
    setModalMode('view');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!formData.companyId || !formData.policyCode.trim() || !formData.policyName.trim() || !formData.description.trim()) {
      setFormError('Please fill in Company, Policy Code, Name, and Description.');
      return;
    }

    try {
      setSubmitting(true);
      let res;
      if (modalMode === 'create') {
        res = await authFetch('/api/policies', {
          method: 'POST',
          body: JSON.stringify(formData),
        });
      } else if (modalMode === 'edit' && selectedRecord) {
        res = await authFetch(`/api/policies/${selectedRecord.id}`, {
          method: 'PUT',
          body: JSON.stringify(formData),
        });
      }

      if (res && res.ok) {
        await fetchPolicies();
        setIsModalOpen(false);
      } else if (res) {
        const err = await res.json();
        setFormError(err.error || 'Operation failed');
      }
    } catch (err: any) {
      setFormError(err.message || 'An unexpected error occurred');
    } finally {
      setSubmitting(false);
    }
  };

  const columns: Column<HrPolicy>[] = [
    {
      key: 'policyCode',
      header: 'Code / Ver',
      render: (p) => (
        <div className="font-mono text-xs">
          <span className="font-semibold text-slate-900">{p.policyCode}</span>
          <span className="ml-1.5 text-indigo-700 bg-indigo-50 px-1 rounded font-bold">
            v{p.version}
          </span>
        </div>
      ),
      width: '140px',
    },
    {
      key: 'policyName',
      header: 'Policy Title',
      render: (p) => (
        <div>
          <div className="font-semibold text-slate-900">{p.policyName}</div>
          <div className="text-xs text-slate-500 line-clamp-1">{p.description}</div>
        </div>
      ),
    },
    {
      key: 'policyCategory',
      header: 'Category',
      render: (p) => (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-slate-100 text-slate-700">
          {p.policyCategory}
        </span>
      ),
      width: '130px',
    },
    {
      key: 'documentReference',
      header: 'Document Ref',
      render: (p) => (
        <span className="text-xs text-slate-500 font-mono">
          {p.documentReference || '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      width: '110px',
    },
  ];

  const categories = [
    'Attendance',
    'Leave',
    'Payroll',
    'Overtime',
    'Recruitment',
    'Performance',
    'Training',
    'Discipline',
    'Benefits',
    'Loans',
    'Separation',
    'Welfare',
    'Health & Safety',
  ];

  return (
    <div className="space-y-6">
      <DataTable
        title="HR Policies & Regulatory Guidelines"
        subtitle="Manage versioned company policies, statutory compliance documents, and operational rules governing future HR modules."
        data={policies}
        columns={columns}
        onAddNew={handleAddNew}
        addNewLabel="Publish Policy"
        onView={handleView}
        onEdit={handleEdit}
        loading={loading}
        onRefresh={fetchPolicies}
        searchPlaceholder="Search policies..."
      />

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={
          modalMode === 'create'
            ? 'Publish Organizational Policy'
            : modalMode === 'edit'
            ? `Edit Policy: ${selectedRecord?.policyName}`
            : `Policy Document: ${selectedRecord?.policyName}`
        }
        subtitle="Policy versions are preserved to ensure historical auditability."
        maxWidth="2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs font-medium">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Company <span className="text-rose-500">*</span>
              </label>
              <select
                disabled={modalMode !== 'create'}
                value={formData.companyId}
                onChange={(e) => setFormData({ ...formData, companyId: e.target.value })}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                required
              >
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.companyName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Policy Code <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                disabled={modalMode !== 'create'}
                value={formData.policyCode}
                onChange={(e) => setFormData({ ...formData, policyCode: e.target.value.toUpperCase() })}
                placeholder="e.g. POL-ATT-01"
                className="w-full text-sm uppercase font-mono px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Version Tag <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                disabled={modalMode === 'view'}
                value={formData.version}
                onChange={(e) => setFormData({ ...formData, version: e.target.value })}
                placeholder="e.g. 1.0, 2.1"
                className="w-full text-sm font-mono px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                required
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Policy Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                disabled={modalMode === 'view'}
                value={formData.policyName}
                onChange={(e) => setFormData({ ...formData, policyName: e.target.value })}
                placeholder="e.g. Corporate Standard Leave & Vacation Policy"
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
              <select
                disabled={modalMode === 'view'}
                value={formData.policyCategory}
                onChange={(e) => setFormData({ ...formData, policyCategory: e.target.value })}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Official Document Reference / URL
              </label>
              <input
                type="text"
                disabled={modalMode === 'view'}
                value={formData.documentReference}
                onChange={(e) => setFormData({ ...formData, documentReference: e.target.value })}
                placeholder="e.g. HR-MANUAL-2026-SEC4 or Google Drive Link"
                className="w-full text-sm font-mono px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Policy Scope & Clauses <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={4}
                disabled={modalMode === 'view'}
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Detailed policy text and statutory provisions..."
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                required
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              {modalMode === 'view' ? 'Close' : 'Cancel'}
            </button>
            {modalMode !== 'view' && (
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors shadow-xs disabled:opacity-50"
              >
                {submitting ? 'Saving...' : modalMode === 'create' ? 'Publish Policy' : 'Save Changes'}
              </button>
            )}
          </div>
        </form>
      </Modal>
    </div>
  );
};
