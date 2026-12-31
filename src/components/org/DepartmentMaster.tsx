import React, { useState, useEffect } from 'react';
import { Department, Location } from '../../types/hrms.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { DataTable, Column } from '../common/DataTable.tsx';
import { Modal } from '../common/Modal.tsx';
import { ConfirmModal } from '../common/ConfirmModal.tsx';
import { GitBranch } from 'lucide-react';
import { SharedStandardsBanner } from './SharedStandardsBanner.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';

export const DepartmentMaster: React.FC = () => {
  const { authFetch } = useAuth();
  const { companies, selectedCompanyId } = useCompany();

  const [departments, setDepartments] = useState<Department[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [employeesList, setEmployeesList] = useState<
    Array<{ id: string; employeeId: string; fullName: string; designationName?: string }>
  >([]);
  const [loading, setLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit' | 'view'>('create');
  const [selectedRecord, setSelectedRecord] = useState<Department | null>(null);

  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    department: Department | null;
    targetStatus: 'ACTIVE' | 'INACTIVE';
  }>({ isOpen: false, department: null, targetStatus: 'INACTIVE' });

  const [formData, setFormData] = useState({
    companyId: selectedCompanyId || (companies[0]?.id ?? ''),
    locationId: '',
    departmentCode: '',
    departmentName: '',
    parentDepartmentId: '',
    departmentHeadEmployeeId: '',
    status: 'ACTIVE' as Department['status'],
    effectiveFrom: new Date().toISOString().split('T')[0],
    effectiveTo: '',
  });

  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchDepartments = async () => {
    try {
      setLoading(true);
      const url = selectedCompanyId
        ? `/api/departments?companyId=${selectedCompanyId}`
        : '/api/departments';
      const res = await authFetch(url);
      if (res.ok) {
        const data = await res.json();
        setDepartments(data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchLocations = async () => {
    try {
      const url = selectedCompanyId
        ? `/api/locations?companyId=${selectedCompanyId}`
        : '/api/locations';
      const res = await authFetch(url);
      if (res.ok) {
        const data = await res.json();
        setLocations(data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchEmployeesList = async () => {
    try {
      const res = await authFetch('/api/employees?status=ACTIVE');
      if (res.ok) {
        const data = await res.json();
        setEmployeesList(Array.isArray(data) ? data : data.employees || data.data || []);
      }
    } catch (err) {
      console.error('Failed to load employees for HOD assignment:', err);
    }
  };

  useEffect(() => {
    fetchDepartments();
    fetchLocations();
    fetchEmployeesList();
    if (selectedCompanyId) {
      setFormData((prev) => ({ ...prev, companyId: selectedCompanyId }));
    }
  }, [selectedCompanyId]);

  const resetForm = () => {
    setFormData({
      companyId: selectedCompanyId || (companies[0]?.id ?? ''),
      locationId: '',
      departmentCode: '',
      departmentName: '',
      parentDepartmentId: '',
      departmentHeadEmployeeId: '',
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

  const handleEdit = (dept: Department) => {
    resetForm();
    setSelectedRecord(dept);
    setFormData({
      companyId: dept.companyId || '',
      locationId: dept.locationId || '',
      departmentCode: dept.departmentCode,
      departmentName: dept.departmentName,
      parentDepartmentId: dept.parentDepartmentId || '',
      departmentHeadEmployeeId: dept.departmentHeadEmployeeId || '',
      status: dept.status,
      effectiveFrom: dept.effectiveFrom ? dept.effectiveFrom.split('T')[0] : '',
      effectiveTo: dept.effectiveTo ? dept.effectiveTo.split('T')[0] : '',
    });
    setModalMode('edit');
    setIsModalOpen(true);
  };

  const handleView = (dept: Department) => {
    handleEdit(dept);
    setModalMode('view');
  };

  const handleToggleStatus = (dept: Department) => {
    const nextStatus = dept.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setConfirmState({
      isOpen: true,
      department: dept,
      targetStatus: nextStatus,
    });
  };

  const confirmToggleStatus = async () => {
    if (!confirmState.department) return;
    try {
      const res = await authFetch(`/api/departments/${confirmState.department.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: confirmState.targetStatus }),
      });
      if (res.ok) {
        await fetchDepartments();
        setConfirmState({ isOpen: false, department: null, targetStatus: 'INACTIVE' });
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

    if (!formData.departmentName.trim()) {
      setFormError('Please fill in Department Name.');
      return;
    }

    const autoCode = selectedRecord?.departmentCode || formData.departmentCode.trim() ||
      ('DEP_' + formData.departmentName.trim().toUpperCase().replace(/[^A-Z0-9]/g, '_').slice(0, 15) + '_' + Date.now().toString().slice(-4));

    const payload = {
      ...formData,
      companyId: formData.companyId?.trim() || null,
      isCommon: !formData.companyId?.trim(),
      departmentCode: autoCode.toUpperCase(),
      departmentName: formData.departmentName.trim(),
      locationId: formData.locationId?.trim() || null,
      parentDepartmentId: formData.parentDepartmentId?.trim() || null,
      departmentHeadEmployeeId: formData.departmentHeadEmployeeId?.trim() || null,
      effectiveTo: formData.effectiveTo?.trim() || null,
    };

    try {
      setSubmitting(true);
      let res;
      if (modalMode === 'create') {
        res = await authFetch('/api/departments', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      } else if (modalMode === 'edit' && selectedRecord) {
        res = await authFetch(`/api/departments/${selectedRecord.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      }

      if (res && res.ok) {
        await fetchDepartments();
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

  // Find parent department name helper
  const getParentDeptName = (parentId?: string) => {
    if (!parentId) return null;
    const parent = departments.find((d) => d.id === parentId);
    return parent ? parent.departmentName : '—';
  };

  const columns: Column<Department>[] = [
    {
      key: 'departmentName',
      header: 'Department',
      render: (d) => (
        <div>
          <div className="font-semibold text-slate-900 flex items-center gap-1.5 flex-wrap">
            <span>{d.departmentName}</span>
            {(!d.companyId || d.isCommon) && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                Shared Standard
              </span>
            )}
          </div>
          <div className="text-xs text-slate-500">{d.companyName}</div>
        </div>
      ),
    },
    {
      key: 'parentDepartmentId',
      header: 'Parent Department (Hierarchy)',
      render: (d) => {
        const pName = getParentDeptName(d.parentDepartmentId);
        return pName ? (
          <span className="inline-flex items-center gap-1 text-xs text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded font-medium">
            <GitBranch className="w-3 h-3 text-indigo-500" />
            {pName}
          </span>
        ) : (
          <span className="text-xs text-slate-400">Root Department</span>
        );
      },
    },
    {
      key: 'departmentHeadName',
      header: 'Head of Department (HOD)',
      render: (d) =>
        d.departmentHeadName ? (
          <div className="flex flex-col">
            <span className="text-xs font-semibold text-slate-800">{d.departmentHeadName}</span>
            {d.departmentHeadCode && (
              <span className="text-[11px] text-slate-500 font-mono">({d.departmentHeadCode})</span>
            )}
          </div>
        ) : (
          <span className="text-xs text-slate-400 italic">Not Assigned</span>
        ),
    },
    {
      key: 'locationName',
      header: 'Assigned Location',
      render: (d) => (
        <span className="text-xs text-slate-600">{d.locationName || 'All / Corporate'}</span>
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
      <SharedStandardsBanner onStandardsUpdated={fetchDepartments} entityName="Departments" />

      <DataTable
        title="Departments & Organizational Hierarchy"
        subtitle="Configure primary operational departments, parent-child reporting hierarchies, and departmental cost assignment."
        data={departments}
        columns={columns}
        onAddNew={handleAddNew}
        addNewLabel="Add Department"
        onView={handleView}
        onEdit={handleEdit}
        onToggleStatus={handleToggleStatus}
        loading={loading}
        onRefresh={fetchDepartments}
        searchPlaceholder="Search departments by name..."
      />

      {/* Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={
          modalMode === 'create'
            ? 'Create Department'
            : modalMode === 'edit'
            ? `Edit Department: ${selectedRecord?.departmentName}`
            : `Department Details: ${selectedRecord?.departmentName}`
        }
        subtitle="Configure operational departments and reporting hierarchies."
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

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Primary Location
              </label>
              <select
                disabled={modalMode === 'view'}
                value={formData.locationId}
                onChange={(e) => setFormData({ ...formData, locationId: e.target.value })}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
              >
                <option value="">Corporate / All Locations</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.locationName}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Department Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                disabled={modalMode === 'view'}
                value={formData.departmentName}
                onChange={(e) => setFormData({ ...formData, departmentName: e.target.value })}
                placeholder="e.g. Human Resources & Talent"
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                required
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Parent Department (Hierarchy Tree)
              </label>
              <select
                disabled={modalMode === 'view'}
                value={formData.parentDepartmentId}
                onChange={(e) => setFormData({ ...formData, parentDepartmentId: e.target.value })}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
              >
                <option value="">None (Top-Level Parent Department)</option>
                {departments
                  .filter((d) => !selectedRecord || d.id !== selectedRecord.id)
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.departmentName}
                    </option>
                  ))}
              </select>
              <p className="text-[11px] text-slate-500 mt-1">
                Sub-departments report directly up to the parent department for roll-up reporting.
              </p>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Head of Department (HOD / Supervisory Lead)
              </label>
              <EmployeeSearchSelect
                employees={employeesList}
                value={formData.departmentHeadEmployeeId}
                onChange={(val) => setFormData({ ...formData, departmentHeadEmployeeId: val })}
                placeholder="Search department head by ID or name..."
                emptyLabel="-- No Department Head Assigned --"
                disabled={modalMode === 'view'}
                allowClear
              />
              <p className="text-[11px] text-slate-500 mt-1">
                The designated HOD receives departmental supervisory scope in MSS, attendance management, and workflow approval authority.
              </p>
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
                {submitting ? 'Saving...' : modalMode === 'create' ? 'Create Department' : 'Save Changes'}
              </button>
            )}
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={confirmState.isOpen}
        onClose={() => setConfirmState({ ...confirmState, isOpen: false })}
        onConfirm={confirmToggleStatus}
        title={confirmState.targetStatus === 'INACTIVE' ? 'Deactivate Department' : 'Activate Department'}
        message={`Are you sure you want to mark department "${confirmState.department?.departmentName}" as ${confirmState.targetStatus}?`}
        confirmText={confirmState.targetStatus === 'INACTIVE' ? 'Deactivate' : 'Activate'}
        confirmVariant={confirmState.targetStatus === 'INACTIVE' ? 'warning' : 'primary'}
      />
    </div>
  );
};
