import React, { useState, useEffect } from 'react';
import { EmployeeCategory } from '../../types/hrms.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { DataTable, Column } from '../common/DataTable.tsx';
import { Modal } from '../common/Modal.tsx';
import { ConfirmModal } from '../common/ConfirmModal.tsx';
import { SharedStandardsBanner } from './SharedStandardsBanner.tsx';

export const EmployeeCategoryMaster: React.FC = () => {
  const { authFetch } = useAuth();
  const { companies, selectedCompanyId } = useCompany();

  const [categories, setCategories] = useState<EmployeeCategory[]>([]);
  const [loading, setLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit' | 'view'>('create');
  const [selectedRecord, setSelectedRecord] = useState<EmployeeCategory | null>(null);

  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    category: EmployeeCategory | null;
    targetStatus: 'ACTIVE' | 'INACTIVE';
  }>({ isOpen: false, category: null, targetStatus: 'INACTIVE' });

  const [formData, setFormData] = useState({
    companyId: selectedCompanyId || (companies[0]?.id ?? ''),
    categoryCode: '',
    categoryName: '',
    description: '',
    status: 'ACTIVE' as EmployeeCategory['status'],
    effectiveFrom: new Date().toISOString().split('T')[0],
    effectiveTo: '',
  });

  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchCategories = async () => {
    try {
      setLoading(true);
      const url = selectedCompanyId
        ? `/api/employee-categories?companyId=${selectedCompanyId}`
        : '/api/employee-categories';
      const res = await authFetch(url);
      if (res.ok) setCategories(await res.json());
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCategories();
    if (selectedCompanyId) {
      setFormData((prev) => ({ ...prev, companyId: selectedCompanyId }));
    }
  }, [selectedCompanyId]);

  const resetForm = () => {
    setFormData({
      companyId: selectedCompanyId || (companies[0]?.id ?? ''),
      categoryCode: '',
      categoryName: '',
      description: '',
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

  const handleEdit = (cat: EmployeeCategory) => {
    resetForm();
    setSelectedRecord(cat);
    setFormData({
      companyId: cat.companyId || '',
      categoryCode: cat.categoryCode,
      categoryName: cat.categoryName,
      description: cat.description || '',
      status: cat.status,
      effectiveFrom: cat.effectiveFrom ? cat.effectiveFrom.split('T')[0] : '',
      effectiveTo: cat.effectiveTo ? cat.effectiveTo.split('T')[0] : '',
    });
    setModalMode('edit');
    setIsModalOpen(true);
  };

  const handleView = (cat: EmployeeCategory) => {
    handleEdit(cat);
    setModalMode('view');
  };

  const handleToggleStatus = (cat: EmployeeCategory) => {
    const nextStatus = cat.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setConfirmState({
      isOpen: true,
      category: cat,
      targetStatus: nextStatus,
    });
  };

  const confirmToggleStatus = async () => {
    if (!confirmState.category) return;
    try {
      const res = await authFetch(`/api/employee-categories/${confirmState.category.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: confirmState.targetStatus }),
      });
      if (res.ok) {
        await fetchCategories();
        setConfirmState({ isOpen: false, category: null, targetStatus: 'INACTIVE' });
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to update status');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!formData.categoryName.trim()) {
      setFormError('Please fill in Category Title.');
      return;
    }

    const autoCode = selectedRecord?.categoryCode || formData.categoryCode.trim() ||
      ('CAT_' + formData.categoryName.trim().toUpperCase().replace(/[^A-Z0-9]/g, '_').slice(0, 15) + '_' + Date.now().toString().slice(-4));

    const payload = {
      ...formData,
      companyId: formData.companyId?.trim() || null,
      isCommon: !formData.companyId?.trim(),
      categoryCode: autoCode.toUpperCase(),
      categoryName: formData.categoryName.trim(),
    };

    try {
      setSubmitting(true);
      let res;
      if (modalMode === 'create') {
        res = await authFetch('/api/employee-categories', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      } else if (modalMode === 'edit' && selectedRecord) {
        res = await authFetch(`/api/employee-categories/${selectedRecord.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      }

      if (res && res.ok) {
        await fetchCategories();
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

  const columns: Column<EmployeeCategory>[] = [
    {
      key: 'categoryName',
      header: 'Category Name',
      render: (c) => (
        <div>
          <div className="font-semibold text-slate-900 flex items-center gap-1.5 flex-wrap">
            <span>{c.categoryName}</span>
            {(!c.companyId || c.isCommon) && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                Shared Standard
              </span>
            )}
          </div>
          <div className="text-xs text-slate-500 line-clamp-1">{c.description || 'No description'}</div>
        </div>
      ),
    },
    {
      key: 'companyName',
      header: 'Scope / Company',
      render: (c) => <span className="text-xs text-slate-600">{c.companyName || 'All Companies (Shared Standard)'}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      width: '110px',
    },
  ];

  return (
    <div className="space-y-6">
      <SharedStandardsBanner onStandardsUpdated={fetchCategories} entityName="Categories" />

      <DataTable
        title="Employee Categories & Staff Classifications"
        subtitle="Manage employment categories (Worker, Officer, Executive, Contract, Trainee, Daily Wager) that govern Statutory, Payroll, and Benefit policies."
        data={categories}
        columns={columns}
        onAddNew={handleAddNew}
        addNewLabel="Add Category"
        onView={handleView}
        onEdit={handleEdit}
        onToggleStatus={handleToggleStatus}
        loading={loading}
        onRefresh={fetchCategories}
        searchPlaceholder="Search categories..."
      />

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={
          modalMode === 'create'
            ? 'Define Employment Category'
            : modalMode === 'edit'
            ? `Edit Category: ${selectedRecord?.categoryName}`
            : `Category Details: ${selectedRecord?.categoryName}`
        }
        subtitle="Employment categories establish statutory distinction across future modules."
        maxWidth="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs font-medium">
              {formError}
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Company Scope
              </label>
              <select
                disabled={modalMode !== 'create'}
                value={formData.companyId}
                onChange={(e) => setFormData({ ...formData, companyId: e.target.value })}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
              >
                <option value="">🌐 All Companies (Shared Standard)</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.companyName}
                  </option>
                ))}
              </select>
            </div>



            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Category Title <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                disabled={modalMode === 'view'}
                value={formData.categoryName}
                onChange={(e) => setFormData({ ...formData, categoryName: e.target.value })}
                placeholder="e.g. Manufacturing Plant Worker"
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Policy Scope & Description</label>
              <textarea
                rows={3}
                disabled={modalMode === 'view'}
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Statutory overtime, probation length, benefit eligibility..."
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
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
                {submitting ? 'Saving...' : modalMode === 'create' ? 'Create Category' : 'Save Changes'}
              </button>
            )}
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={confirmState.isOpen}
        onClose={() => setConfirmState({ ...confirmState, isOpen: false })}
        onConfirm={confirmToggleStatus}
        title={confirmState.targetStatus === 'INACTIVE' ? 'Deactivate Category' : 'Activate Category'}
        message={`Are you sure you want to mark category "${confirmState.category?.categoryName}" as ${confirmState.targetStatus}?`}
        confirmText={confirmState.targetStatus === 'INACTIVE' ? 'Deactivate' : 'Activate'}
        confirmVariant={confirmState.targetStatus === 'INACTIVE' ? 'warning' : 'primary'}
      />
    </div>
  );
};
