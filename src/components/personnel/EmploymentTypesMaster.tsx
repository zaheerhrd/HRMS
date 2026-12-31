import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { EmploymentType } from '../../types/hrms.ts';
import { DataTable } from '../common/DataTable.tsx';
import { Modal } from '../common/Modal.tsx';
import { ConfirmModal } from '../common/ConfirmModal.tsx';
import { StatusBadge } from '../common/StatusBadge.tsx';
import { SharedStandardsBanner } from '../org/SharedStandardsBanner.tsx';
import { AlertCircle, CheckCircle2, Globe } from 'lucide-react';

export const EmploymentTypesMaster: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompanyId, companies } = useCompany();

  const [types, setTypes] = useState<EmploymentType[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingType, setEditingType] = useState<EmploymentType | null>(null);
  const [formData, setFormData] = useState({
    companyId: '',
    typeCode: '',
    typeName: '',
    description: '',
    status: 'ACTIVE' as 'ACTIVE' | 'INACTIVE',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Status toggle confirmation
  const [confirmToggleItem, setConfirmToggleItem] = useState<EmploymentType | null>(null);

  const fetchTypes = async () => {
    try {
      setLoading(true);
      setError(null);
      const url = selectedCompanyId
        ? `/api/employment-types?companyId=${selectedCompanyId}`
        : '/api/employment-types';
      const res = await authFetch(url);
      if (res.ok) {
        const data = await res.json();
        setTypes(data);
      } else {
        const err = await res.json();
        setError(err.error || 'Failed to fetch employment types');
      }
    } catch (err: any) {
      setError(err.message || 'Error fetching employment types');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTypes();
  }, [selectedCompanyId]);

  const handleOpenModal = (item?: EmploymentType) => {
    if (item) {
      setEditingType(item);
      setFormData({
        companyId: item.companyId || '',
        typeCode: item.typeCode,
        typeName: item.typeName,
        description: item.description || '',
        status: item.status,
      });
    } else {
      setEditingType(null);
      setFormData({
        companyId: '',
        typeCode: '',
        typeName: '',
        description: '',
        status: 'ACTIVE',
      });
    }
    setModalError(null);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.typeCode.trim() || !formData.typeName.trim()) {
      setModalError('Type Code and Type Name are required');
      return;
    }

    try {
      setIsSubmitting(true);
      setModalError(null);

      const payload = {
        ...formData,
        companyId: formData.companyId || null,
      };

      const url = editingType ? `/api/employment-types/${editingType.id}` : '/api/employment-types';
      const method = editingType ? 'PUT' : 'POST';

      const res = await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setIsModalOpen(false);
        await fetchTypes();
      } else {
        const text = await res.text();
        let errMsg = 'Failed to save employment type';
        try {
          errMsg = JSON.parse(text)?.error || errMsg;
        } catch {
          if (text) errMsg = text;
        }
        setModalError(errMsg);
      }
    } catch (err: any) {
      setModalError(err.message || 'Error occurred while saving');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!confirmToggleItem) return;
    try {
      const nextStatus = confirmToggleItem.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
      const res = await authFetch(`/api/employment-types/${confirmToggleItem.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.ok) {
        setConfirmToggleItem(null);
        await fetchTypes();
      } else {
        const text = await res.text();
        let errMsg = 'Failed to update employment type status';
        try {
          errMsg = JSON.parse(text)?.error || errMsg;
        } catch {
          if (text) errMsg = text;
        }
        setError(errMsg);
        setConfirmToggleItem(null);
      }
    } catch (e: any) {
      setError(e.message || 'Failed to update employment type status');
      setConfirmToggleItem(null);
    }
  };

  const columns = [
    {
      key: 'typeCode',
      header: 'Type Code',
      sortable: true,
      render: (item: EmploymentType) => (
        <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-800">
          {item.typeCode}
        </span>
      ),
    },
    {
      key: 'typeName',
      header: 'Employment Type Name',
      sortable: true,
      render: (item: EmploymentType) => (
        <span className="font-semibold text-slate-900">{item.typeName}</span>
      ),
    },
    {
      key: 'description',
      header: 'Description / Entitlement Scope',
      render: (item: EmploymentType) => (
        <span className="text-slate-500 text-xs">{item.description || '—'}</span>
      ),
    },
    {
      key: 'companyName',
      header: 'Scope / Company',
      sortable: true,
      render: (item: EmploymentType) =>
        item.isCommon || !item.companyId ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <Globe className="w-3 h-3" />
            All Companies (Shared)
          </span>
        ) : (
          <span className="text-xs text-slate-700 font-medium">{item.companyName || 'Company Specific'}</span>
        ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      render: (item: EmploymentType) => <StatusBadge status={item.status} />,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">Employment Types Master</h2>
          <p className="text-sm text-slate-500">
            Define statutory contract types (Permanent, Fixed-Term Contract, Probationary, Trainee, Daily Wages)
          </p>
        </div>
      </div>

      <SharedStandardsBanner onStandardsUpdated={fetchTypes} entityName="Employment types" />

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-center gap-3 text-red-700 text-sm">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <DataTable
        title="Configured Employment Types"
        data={types}
        columns={columns}
        searchPlaceholder="Search employment types..."
        onAddNew={() => handleOpenModal()}
        addNewLabel="Add Employment Type"
        onEdit={(item) => handleOpenModal(item)}
        onToggleStatus={(item) => setConfirmToggleItem(item)}
        loading={loading}
      />

      {/* Edit/Create Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingType ? `Edit Employment Type: ${editingType.typeName}` : 'Create Employment Type'}
        subtitle="Configure workforce contract classifications and statutory entitlement categories"
        maxWidth="md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {modalError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2 text-sm text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{modalError}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
              Company / Scope
            </label>
            <select
              value={formData.companyId}
              onChange={(e) => setFormData({ ...formData, companyId: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
            >
              <option value="">All Companies (Shared Standard)</option>
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.companyName}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-500 mt-1">
              Leave as &quot;All Companies (Shared Standard)&quot; so it appears for every legal entity.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
              Type Code *
            </label>
            <input
              type="text"
              value={formData.typeCode}
              onChange={(e) => setFormData({ ...formData, typeCode: e.target.value.toUpperCase() })}
              placeholder="e.g. PERM, CONT, PROB, INTR"
              disabled={Boolean(editingType)}
              className="w-full px-3 py-2 text-sm uppercase font-mono border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 disabled:bg-slate-100"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
              Employment Type Name *
            </label>
            <input
              type="text"
              value={formData.typeName}
              onChange={(e) => setFormData({ ...formData, typeName: e.target.value })}
              placeholder="e.g. Permanent / Regular Staff"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
              Description / Policy Rules
            </label>
            <textarea
              rows={3}
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Details regarding benefits, probation eligibility, or severance terms..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
              Status
            </label>
            <select
              value={formData.status}
              onChange={(e) => setFormData({ ...formData, status: e.target.value as 'ACTIVE' | 'INACTIVE' })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
            >
              <option value="ACTIVE">ACTIVE</option>
              <option value="INACTIVE">INACTIVE</option>
            </select>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors shadow-sm disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isSubmitting ? 'Saving...' : 'Save Employment Type'}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Confirmation toggle */}
      <ConfirmModal
        isOpen={Boolean(confirmToggleItem)}
        onClose={() => setConfirmToggleItem(null)}
        onConfirm={handleToggleStatus}
        title={confirmToggleItem?.status === 'ACTIVE' ? 'Deactivate Employment Type' : 'Activate Employment Type'}
        message={`Are you sure you want to change the status of "${confirmToggleItem?.typeName}" to ${
          confirmToggleItem?.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
        }?`}
        confirmText={confirmToggleItem?.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
        confirmVariant={confirmToggleItem?.status === 'ACTIVE' ? 'danger' : 'primary'}
      />
    </div>
  );
};
