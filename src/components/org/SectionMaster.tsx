import React, { useState, useEffect } from 'react';
import { Section, Department, Location } from '../../types/hrms.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { DataTable, Column } from '../common/DataTable.tsx';
import { Modal } from '../common/Modal.tsx';
import { ConfirmModal } from '../common/ConfirmModal.tsx';
import { SharedStandardsBanner } from './SharedStandardsBanner.tsx';

export const SectionMaster: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [sections, setSections] = useState<Section[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [loading, setLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit' | 'view'>('create');
  const [selectedRecord, setSelectedRecord] = useState<Section | null>(null);

  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    section: Section | null;
    targetStatus: 'ACTIVE' | 'INACTIVE';
  }>({ isOpen: false, section: null, targetStatus: 'INACTIVE' });

  const [formData, setFormData] = useState({
    companyId: '',
    departmentId: '',
    locationId: '',
    sectionCode: '',
    sectionName: '',
    status: 'ACTIVE' as Section['status'],
    effectiveFrom: new Date().toISOString().split('T')[0],
    effectiveTo: '',
  });

  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchSections = async () => {
    try {
      setLoading(true);
      const url = selectedCompanyId
        ? `/api/sections?companyId=${selectedCompanyId}`
        : '/api/sections';
      const res = await authFetch(url);
      if (res.ok) {
        const data = await res.json();
        setSections(data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchDependencies = async () => {
    try {
      const dUrl = selectedCompanyId
        ? `/api/departments?companyId=${selectedCompanyId}`
        : '/api/departments';
      const lUrl = selectedCompanyId
        ? `/api/locations?companyId=${selectedCompanyId}`
        : '/api/locations';

      const [dRes, lRes] = await Promise.all([authFetch(dUrl), authFetch(lUrl)]);
      if (dRes.ok) {
        const dData = await dRes.json();
        setDepartments(dData);
        if (dData.length > 0 && !formData.departmentId) {
          setFormData((prev) => ({ ...prev, departmentId: dData[0].id }));
        }
      }
      if (lRes.ok) setLocations(await lRes.json());
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchSections();
    fetchDependencies();
  }, [selectedCompanyId]);

  const resetForm = () => {
    setFormData({
      companyId: '',
      departmentId: departments[0]?.id || '',
      locationId: '',
      sectionCode: '',
      sectionName: '',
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

  const handleEdit = (sec: Section) => {
    resetForm();
    setSelectedRecord(sec);
    setFormData({
      companyId: sec.companyId || '',
      departmentId: sec.departmentId,
      locationId: sec.locationId || '',
      sectionCode: sec.sectionCode,
      sectionName: sec.sectionName,
      status: sec.status,
      effectiveFrom: sec.effectiveFrom ? sec.effectiveFrom.split('T')[0] : '',
      effectiveTo: sec.effectiveTo ? sec.effectiveTo.split('T')[0] : '',
    });
    setModalMode('edit');
    setIsModalOpen(true);
  };

  const handleView = (sec: Section) => {
    handleEdit(sec);
    setModalMode('view');
  };

  const handleToggleStatus = (sec: Section) => {
    const nextStatus = sec.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setConfirmState({
      isOpen: true,
      section: sec,
      targetStatus: nextStatus,
    });
  };

  const confirmToggleStatus = async () => {
    if (!confirmState.section) return;
    try {
      const res = await authFetch(`/api/sections/${confirmState.section.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: confirmState.targetStatus }),
      });
      if (res.ok) {
        await fetchSections();
        setConfirmState({ isOpen: false, section: null, targetStatus: 'INACTIVE' });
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

    if (!formData.departmentId || !formData.sectionName.trim()) {
      setFormError('Please fill in Department and Section Name.');
      return;
    }

    const autoCode = selectedRecord?.sectionCode || formData.sectionCode.trim() ||
      ('SEC_' + formData.sectionName.trim().toUpperCase().replace(/[^A-Z0-9]/g, '_').slice(0, 15) + '_' + Date.now().toString().slice(-4));

    const payload = {
      ...formData,
      companyId: formData.companyId?.trim() || null,
      locationId: formData.locationId?.trim() || null,
      sectionCode: autoCode.toUpperCase(),
      sectionName: formData.sectionName.trim(),
    };

    try {
      setSubmitting(true);
      let res;
      if (modalMode === 'create') {
        res = await authFetch('/api/sections', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      } else if (modalMode === 'edit' && selectedRecord) {
        res = await authFetch(`/api/sections/${selectedRecord.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      }

      if (res && res.ok) {
        await fetchSections();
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

  const columns: Column<Section>[] = [
    {
      key: 'sectionName',
      header: 'Section Name',
      render: (s) => (
        <div>
          <div className="font-semibold text-slate-900">
            {s.sectionName}
          </div>
          <div className="text-xs text-slate-500">
            Dept: {s.departmentName}
          </div>
        </div>
      ),
    },
    {
      key: 'departmentName',
      header: 'Department',
      render: (s) => <span className="text-xs font-medium text-slate-700">{s.departmentName}</span>,
    },
    {
      key: 'locationName',
      header: 'Location / Branch Scope',
      render: (s) => <span className="text-xs text-slate-500">{s.locationName || '🌐 All Branches (Shared Standard)'}</span>,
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
          fetchSections();
          fetchDependencies();
        }}
        entityName="Sections & Sub-Departments"
      />

      <DataTable
        title="Sections & Sub-Departments"
        subtitle="Manage specialized operational work units reporting under parent departments (Company → Location → Department → Section)."
        data={sections}
        columns={columns}
        onAddNew={handleAddNew}
        addNewLabel="Add Section"
        onView={handleView}
        onEdit={handleEdit}
        onToggleStatus={handleToggleStatus}
        loading={loading}
        onRefresh={fetchSections}
        searchPlaceholder="Search sections by name, department..."
      />

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={
          modalMode === 'create'
            ? 'Create Department Section'
            : modalMode === 'edit'
            ? `Edit Section: ${selectedRecord?.sectionName}`
            : `Section Details: ${selectedRecord?.sectionName}`
        }
        subtitle="Sections define granular units within a specific department."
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
                Parent Department <span className="text-rose-500">*</span>
              </label>
              <select
                disabled={modalMode !== 'create'}
                value={formData.departmentId}
                onChange={(e) => setFormData({ ...formData, departmentId: e.target.value })}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                required
              >
                <option value="">Select Department</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.departmentName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Optional Facility Location
              </label>
              <select
                disabled={modalMode === 'view'}
                value={formData.locationId}
                onChange={(e) => setFormData({ ...formData, locationId: e.target.value })}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
              >
                <option value="">Default (Inherit from Department)</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.locationName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Section Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                disabled={modalMode === 'view'}
                value={formData.sectionName}
                onChange={(e) => setFormData({ ...formData, sectionName: e.target.value })}
                placeholder="e.g. Quality Assurance Testing Lab"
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
                {submitting ? 'Saving...' : modalMode === 'create' ? 'Create Section' : 'Save Changes'}
              </button>
            )}
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={confirmState.isOpen}
        onClose={() => setConfirmState({ ...confirmState, isOpen: false })}
        onConfirm={confirmToggleStatus}
        title={confirmState.targetStatus === 'INACTIVE' ? 'Deactivate Section' : 'Activate Section'}
        message={`Are you sure you want to mark section "${confirmState.section?.sectionName}" as ${confirmState.targetStatus}?`}
        confirmText={confirmState.targetStatus === 'INACTIVE' ? 'Deactivate' : 'Activate'}
        confirmVariant={confirmState.targetStatus === 'INACTIVE' ? 'warning' : 'primary'}
      />
    </div>
  );
};
