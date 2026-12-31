import React, { useState, useEffect } from 'react';
import { CostCentre, Location, Department } from '../../types/hrms.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { DataTable, Column } from '../common/DataTable.tsx';
import { Modal } from '../common/Modal.tsx';
import { ConfirmModal } from '../common/ConfirmModal.tsx';
import { SharedStandardsBanner } from './SharedStandardsBanner.tsx';

export const CostCentreMaster: React.FC = () => {
  const { authFetch } = useAuth();
  const { companies, selectedCompanyId } = useCompany();

  const [costCentres, setCostCentres] = useState<CostCentre[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);

  const [loading, setLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit' | 'view'>('create');
  const [selectedRecord, setSelectedRecord] = useState<CostCentre | null>(null);

  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    costCentre: CostCentre | null;
    targetStatus: 'ACTIVE' | 'INACTIVE';
  }>({ isOpen: false, costCentre: null, targetStatus: 'INACTIVE' });

  const [formData, setFormData] = useState({
    companyId: selectedCompanyId || (companies[0]?.id ?? ''),
    locationId: '',
    departmentId: '',
    costCentreCode: '',
    costCentreName: '',
    parentCostCentreId: '',
    description: '',
    status: 'ACTIVE' as CostCentre['status'],
    effectiveFrom: new Date().toISOString().split('T')[0],
    effectiveTo: '',
  });

  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchCostCentres = async () => {
    try {
      setLoading(true);
      const url = selectedCompanyId
        ? `/api/cost-centres?companyId=${selectedCompanyId}`
        : '/api/cost-centres';
      const res = await authFetch(url);
      if (res.ok) setCostCentres(await res.json());
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchDependencies = async () => {
    try {
      const q = selectedCompanyId ? `?companyId=${selectedCompanyId}` : '';
      const [lRes, dRes] = await Promise.all([
        authFetch(`/api/locations${q}`),
        authFetch(`/api/departments${q}`),
      ]);
      if (lRes.ok) setLocations(await lRes.json());
      if (dRes.ok) setDepartments(await dRes.json());
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchCostCentres();
    fetchDependencies();
    if (selectedCompanyId) {
      setFormData((prev) => ({ ...prev, companyId: selectedCompanyId }));
    }
  }, [selectedCompanyId]);

  const resetForm = () => {
    // Generate recommended code e.g. CC-001
    const nextNum = costCentres.length + 1;
    const recommendedCode = `CC-${String(nextNum).padStart(3, '0')}`;

    setFormData({
      companyId: selectedCompanyId || (companies[0]?.id ?? ''),
      locationId: '',
      departmentId: '',
      costCentreCode: recommendedCode,
      costCentreName: '',
      parentCostCentreId: '',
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

  const handleEdit = (c: CostCentre) => {
    resetForm();
    setSelectedRecord(c);
    setFormData({
      companyId: c.companyId || '',
      locationId: c.locationId || '',
      departmentId: c.departmentId || '',
      costCentreCode: c.costCentreCode,
      costCentreName: c.costCentreName,
      parentCostCentreId: c.parentCostCentreId || '',
      description: c.description || '',
      status: c.status,
      effectiveFrom: c.effectiveFrom ? c.effectiveFrom.split('T')[0] : '',
      effectiveTo: c.effectiveTo ? c.effectiveTo.split('T')[0] : '',
    });
    setModalMode('edit');
    setIsModalOpen(true);
  };

  const handleView = (c: CostCentre) => {
    handleEdit(c);
    setModalMode('view');
  };

  const handleToggleStatus = (c: CostCentre) => {
    const nextStatus = c.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setConfirmState({
      isOpen: true,
      costCentre: c,
      targetStatus: nextStatus,
    });
  };

  const confirmToggleStatus = async () => {
    if (!confirmState.costCentre) return;
    try {
      const res = await authFetch(`/api/cost-centres/${confirmState.costCentre.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: confirmState.targetStatus }),
      });
      if (res.ok) {
        await fetchCostCentres();
        setConfirmState({ isOpen: false, costCentre: null, targetStatus: 'INACTIVE' });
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

    if (!formData.costCentreName.trim()) {
      setFormError('Please fill in Cost Centre Name.');
      return;
    }

    const autoCode = selectedRecord?.costCentreCode || formData.costCentreCode.trim() ||
      ('CC_' + formData.costCentreName.trim().toUpperCase().replace(/[^A-Z0-9]/g, '_').slice(0, 15) + '_' + Date.now().toString().slice(-4));

    const payload = {
      ...formData,
      companyId: formData.companyId?.trim() || null,
      isCommon: !formData.companyId?.trim(),
      costCentreCode: autoCode.toUpperCase(),
      costCentreName: formData.costCentreName.trim(),
    };

    try {
      setSubmitting(true);
      let res;
      if (modalMode === 'create') {
        res = await authFetch('/api/cost-centres', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      } else if (modalMode === 'edit' && selectedRecord) {
        res = await authFetch(`/api/cost-centres/${selectedRecord.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      }

      if (res && res.ok) {
        await fetchCostCentres();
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

  const columns: Column<CostCentre>[] = [
    {
      key: 'costCentreName',
      header: 'Cost Centre Name',
      render: (c) => (
        <div>
          <div className="font-semibold text-slate-900 flex items-center gap-1.5 flex-wrap">
            <span>{c.costCentreName}</span>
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
      key: 'departmentName',
      header: 'Department / Scope',
      render: (c) => (
        <span className="text-xs text-slate-600">
          {c.departmentName || 'Corporate / Shared'} &bull; {c.companyName || 'All Companies'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      width: '110px',
    },
  ];

  return (
    <div className="space-y-6">
      <SharedStandardsBanner
        onStandardsUpdated={() => {
          fetchCostCentres();
          fetchDependencies();
        }}
        entityName="Cost Centres"
      />

      <DataTable
        title="Cost Centres & Financial Accounting Units"
        subtitle="Manage cost centres utilized by Employee Assignment, Payroll calculation, Overtime allocation, and Department financial reporting."
        data={costCentres}
        columns={columns}
        onAddNew={handleAddNew}
        addNewLabel="Add Cost Centre"
        onView={handleView}
        onEdit={handleEdit}
        onToggleStatus={handleToggleStatus}
        loading={loading}
        onRefresh={fetchCostCentres}
        searchPlaceholder="Search cost centres by code, name..."
      />

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={
          modalMode === 'create'
            ? 'Define Financial Cost Centre'
            : modalMode === 'edit'
            ? `Edit Cost Centre: ${selectedRecord?.costCentreName}`
            : `Cost Centre Details: ${selectedRecord?.costCentreName}`
        }
        subtitle="Cost centre coding conventions are flexible to accommodate future Finance charts of accounts."
        maxWidth="2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs font-medium">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Cost Centre Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                disabled={modalMode === 'view'}
                value={formData.costCentreName}
                onChange={(e) => setFormData({ ...formData, costCentreName: e.target.value })}
                placeholder="e.g. Corporate IT Infrastructure & Cloud Costs"
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Associated Department
              </label>
              <select
                disabled={modalMode === 'view'}
                value={formData.departmentId}
                onChange={(e) => setFormData({ ...formData, departmentId: e.target.value })}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
              >
                <option value="">Unassigned / General</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.departmentName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Associated Location
              </label>
              <select
                disabled={modalMode === 'view'}
                value={formData.locationId}
                onChange={(e) => setFormData({ ...formData, locationId: e.target.value })}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
              >
                <option value="">All / Corporate</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.locationName}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
              <textarea
                rows={2}
                disabled={modalMode === 'view'}
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Accounting purpose..."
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
                {submitting ? 'Saving...' : modalMode === 'create' ? 'Create Cost Centre' : 'Save Changes'}
              </button>
            )}
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={confirmState.isOpen}
        onClose={() => setConfirmState({ ...confirmState, isOpen: false })}
        onConfirm={confirmToggleStatus}
        title={confirmState.targetStatus === 'INACTIVE' ? 'Deactivate Cost Centre' : 'Activate Cost Centre'}
        message={`Are you sure you want to mark cost centre "${confirmState.costCentre?.costCentreName}" as ${confirmState.targetStatus}?`}
        confirmText={confirmState.targetStatus === 'INACTIVE' ? 'Deactivate' : 'Activate'}
        confirmVariant={confirmState.targetStatus === 'INACTIVE' ? 'warning' : 'primary'}
      />
    </div>
  );
};
