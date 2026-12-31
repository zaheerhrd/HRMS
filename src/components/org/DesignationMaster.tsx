import React, { useState, useEffect } from 'react';
import { Designation } from '../../types/hrms.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { DataTable, Column } from '../common/DataTable.tsx';
import { Modal } from '../common/Modal.tsx';
import { ConfirmModal } from '../common/ConfirmModal.tsx';
import { SharedStandardsBanner } from './SharedStandardsBanner.tsx';

export const DesignationMaster: React.FC = () => {
  const { authFetch } = useAuth();
  const { companies, selectedCompanyId } = useCompany();

  const [designations, setDesignations] = useState<Designation[]>([]);
  const [loading, setLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit' | 'view'>('create');
  const [selectedRecord, setSelectedRecord] = useState<Designation | null>(null);

  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    designation: Designation | null;
    targetStatus: 'ACTIVE' | 'INACTIVE';
  }>({ isOpen: false, designation: null, targetStatus: 'INACTIVE' });

  const [formData, setFormData] = useState({
    companyId: selectedCompanyId || (companies[0]?.id ?? ''),
    designationCode: '',
    designationName: '',
    description: '',
    status: 'ACTIVE' as Designation['status'],
    effectiveFrom: new Date().toISOString().split('T')[0],
    effectiveTo: '',
  });

  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchDesignations = async () => {
    try {
      setLoading(true);
      const url = selectedCompanyId
        ? `/api/designations?companyId=${selectedCompanyId}`
        : '/api/designations';
      const res = await authFetch(url);
      if (res.ok) setDesignations(await res.json());
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDesignations();
    if (selectedCompanyId) {
      setFormData((prev) => ({ ...prev, companyId: selectedCompanyId }));
    }
  }, [selectedCompanyId]);

  const resetForm = () => {
    setFormData({
      companyId: selectedCompanyId || (companies[0]?.id ?? ''),
      designationCode: '',
      designationName: '',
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

  const handleEdit = (des: Designation) => {
    resetForm();
    setSelectedRecord(des);
    setFormData({
      companyId: des.companyId || '',
      designationCode: des.designationCode,
      designationName: des.designationName,
      description: des.description || '',
      status: des.status,
      effectiveFrom: des.effectiveFrom ? des.effectiveFrom.split('T')[0] : '',
      effectiveTo: des.effectiveTo ? des.effectiveTo.split('T')[0] : '',
    });
    setModalMode('edit');
    setIsModalOpen(true);
  };

  const handleView = (des: Designation) => {
    handleEdit(des);
    setModalMode('view');
  };

  const handleToggleStatus = (des: Designation) => {
    const nextStatus = des.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setConfirmState({
      isOpen: true,
      designation: des,
      targetStatus: nextStatus,
    });
  };

  const confirmToggleStatus = async () => {
    if (!confirmState.designation) return;
    try {
      const res = await authFetch(`/api/designations/${confirmState.designation.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: confirmState.targetStatus }),
      });
      if (res.ok) {
        await fetchDesignations();
        setConfirmState({ isOpen: false, designation: null, targetStatus: 'INACTIVE' });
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

    if (!formData.designationName.trim()) {
      setFormError('Please fill in Designation Title.');
      return;
    }

    const autoCode = selectedRecord?.designationCode || formData.designationCode.trim() ||
      ('DSG_' + formData.designationName.trim().toUpperCase().replace(/[^A-Z0-9]/g, '_').slice(0, 15) + '_' + Date.now().toString().slice(-4));

    const payload = {
      ...formData,
      companyId: formData.companyId?.trim() || null,
      isCommon: !formData.companyId?.trim(),
      designationCode: autoCode.toUpperCase(),
      designationName: formData.designationName.trim(),
      description: formData.description?.trim() || null,
      effectiveTo: formData.effectiveTo?.trim() || null,
    };

    try {
      setSubmitting(true);
      let res;
      if (modalMode === 'create') {
        res = await authFetch('/api/designations', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      } else if (modalMode === 'edit' && selectedRecord) {
        res = await authFetch(`/api/designations/${selectedRecord.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      }

      if (res && res.ok) {
        await fetchDesignations();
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

  const columns: Column<Designation>[] = [
    {
      key: 'designationName',
      header: 'Designation (Job Title)',
      render: (d) => (
        <div>
          <div className="font-semibold text-slate-900 flex items-center gap-1.5 flex-wrap">
            <span>{d.designationName}</span>
            {(!d.companyId || d.isCommon) && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                Shared Standard
              </span>
            )}
          </div>
          <div className="text-xs text-slate-500 line-clamp-1">{d.description || 'No description provided'}</div>
        </div>
      ),
    },
    {
      key: 'companyName',
      header: 'Scope / Company',
      render: (d) => <span className="text-xs text-slate-600">{d.companyName || 'All Companies (Shared Standard)'}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      width: '110px',
    },
  ];

  return (
    <div className="space-y-6">
      <SharedStandardsBanner onStandardsUpdated={fetchDesignations} entityName="Designations" />

      <DataTable
        title="Designations (Job Titles)"
        subtitle="Standardize professional job titles and roles across corporate entities (Designation = Job Title; Position = Headcount Seat)."
        data={designations}
        columns={columns}
        onAddNew={handleAddNew}
        addNewLabel="Add Designation"
        onView={handleView}
        onEdit={handleEdit}
        onToggleStatus={handleToggleStatus}
        loading={loading}
        onRefresh={fetchDesignations}
        searchPlaceholder="Search designations by title..."
      />

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={
          modalMode === 'create'
            ? 'Create Standard Designation'
            : modalMode === 'edit'
            ? `Edit Designation: ${selectedRecord?.designationName}`
            : `Designation Details: ${selectedRecord?.designationName}`
        }
        subtitle="Designations represent standard job titles utilized across position seats."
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
                Designation Title <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                disabled={modalMode === 'view'}
                value={formData.designationName}
                onChange={(e) => setFormData({ ...formData, designationName: e.target.value })}
                placeholder="e.g. Senior Human Resources Manager"
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Job Description</label>
              <textarea
                rows={3}
                disabled={modalMode === 'view'}
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Key responsibilities and summary of this title..."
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
                {submitting ? 'Saving...' : modalMode === 'create' ? 'Create Designation' : 'Save Changes'}
              </button>
            )}
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={confirmState.isOpen}
        onClose={() => setConfirmState({ ...confirmState, isOpen: false })}
        onConfirm={confirmToggleStatus}
        title={confirmState.targetStatus === 'INACTIVE' ? 'Deactivate Designation' : 'Activate Designation'}
        message={`Are you sure you want to mark designation "${confirmState.designation?.designationName}" as ${confirmState.targetStatus}?`}
        confirmText={confirmState.targetStatus === 'INACTIVE' ? 'Deactivate' : 'Activate'}
        confirmVariant={confirmState.targetStatus === 'INACTIVE' ? 'warning' : 'primary'}
      />
    </div>
  );
};
