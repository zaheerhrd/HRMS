import React, { useState, useEffect } from 'react';
import { JobPosition, Location, Department, Section, Designation, Grade } from '../../types/hrms.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { DataTable, Column } from '../common/DataTable.tsx';
import { Modal } from '../common/Modal.tsx';
import { ConfirmModal } from '../common/ConfirmModal.tsx';
import { SharedStandardsBanner } from './SharedStandardsBanner.tsx';

export const PositionMaster: React.FC = () => {
  const { authFetch } = useAuth();
  const { companies, selectedCompanyId } = useCompany();

  const [positions, setPositions] = useState<JobPosition[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [designations, setDesignations] = useState<Designation[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);

  const [loading, setLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit' | 'view'>('create');
  const [selectedRecord, setSelectedRecord] = useState<JobPosition | null>(null);

  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    position: JobPosition | null;
    targetStatus: JobPosition['status'];
  }>({ isOpen: false, position: null, targetStatus: 'Abolished' });

  const [formData, setFormData] = useState({
    companyId: selectedCompanyId || (companies[0]?.id ?? ''),
    locationId: '',
    departmentId: '',
    sectionId: '',
    designationId: '',
    gradeId: '',
    positionCode: '',
    positionTitle: '',
    reportingPositionId: '',
    approvedHeadcount: 1,
    status: 'Vacant' as JobPosition['status'],
    effectiveFrom: new Date().toISOString().split('T')[0],
    effectiveTo: '',
  });

  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchPositions = async () => {
    try {
      setLoading(true);
      const url = selectedCompanyId
        ? `/api/positions?companyId=${selectedCompanyId}`
        : '/api/positions';
      const res = await authFetch(url);
      if (res.ok) setPositions(await res.json());
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchDependencies = async () => {
    try {
      const q = selectedCompanyId ? `?companyId=${selectedCompanyId}` : '';
      const [lRes, dRes, sRes, desRes, gRes] = await Promise.all([
        authFetch(`/api/locations${q}`),
        authFetch(`/api/departments${q}`),
        authFetch(`/api/sections${q}`),
        authFetch(`/api/designations${q}`),
        authFetch(`/api/grades${q}`),
      ]);

      if (lRes.ok) setLocations(await lRes.json());
      if (dRes.ok) setDepartments(await dRes.json());
      if (sRes.ok) setSections(await sRes.json());
      if (desRes.ok) setDesignations(await desRes.json());
      if (gRes.ok) setGrades(await gRes.json());
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchPositions();
    fetchDependencies();
    if (selectedCompanyId) {
      setFormData((prev) => ({ ...prev, companyId: selectedCompanyId }));
    }
  }, [selectedCompanyId]);

  const resetForm = () => {
    setFormData({
      companyId: selectedCompanyId || (companies[0]?.id ?? ''),
      locationId: locations[0]?.id || '',
      departmentId: departments[0]?.id || '',
      sectionId: '',
      designationId: designations[0]?.id || '',
      gradeId: grades[0]?.id || '',
      positionCode: '',
      positionTitle: '',
      reportingPositionId: '',
      approvedHeadcount: 1,
      status: 'Vacant',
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

  const handleEdit = (p: JobPosition) => {
    resetForm();
    setSelectedRecord(p);
    setFormData({
      companyId: p.companyId || '',
      locationId: p.locationId || '',
      departmentId: p.departmentId,
      sectionId: p.sectionId || '',
      designationId: p.designationId,
      gradeId: p.gradeId || '',
      positionCode: p.positionCode,
      positionTitle: p.positionTitle,
      reportingPositionId: p.reportingPositionId || '',
      approvedHeadcount: p.approvedHeadcount,
      status: p.status,
      effectiveFrom: p.effectiveFrom ? p.effectiveFrom.split('T')[0] : '',
      effectiveTo: p.effectiveTo ? p.effectiveTo.split('T')[0] : '',
    });
    setModalMode('edit');
    setIsModalOpen(true);
  };

  const handleView = (p: JobPosition) => {
    handleEdit(p);
    setModalMode('view');
  };

  const handleStatusChange = (p: JobPosition, newStatus: JobPosition['status']) => {
    setConfirmState({
      isOpen: true,
      position: p,
      targetStatus: newStatus,
    });
  };

  const confirmStatusChange = async () => {
    if (!confirmState.position) return;
    try {
      const res = await authFetch(`/api/positions/${confirmState.position.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: confirmState.targetStatus }),
      });
      if (res.ok) {
        await fetchPositions();
        setConfirmState({ isOpen: false, position: null, targetStatus: 'Abolished' });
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

    if (
      !formData.departmentId ||
      !formData.designationId ||
      !formData.positionTitle.trim()
    ) {
      setFormError('Please fill in Department, Designation, and Title.');
      return;
    }

    const autoCode = selectedRecord?.positionCode || formData.positionCode.trim() ||
      ('POS_' + formData.positionTitle.trim().toUpperCase().replace(/[^A-Z0-9]/g, '_').slice(0, 15) + '_' + Date.now().toString().slice(-4));

    const payload = {
      ...formData,
      companyId: formData.companyId?.trim() || null,
      locationId: formData.locationId?.trim() || null,
      isCommon: !formData.companyId?.trim(),
      positionCode: autoCode.toUpperCase(),
      positionTitle: formData.positionTitle.trim(),
    };

    try {
      setSubmitting(true);
      let res;
      if (modalMode === 'create') {
        res = await authFetch('/api/positions', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      } else if (modalMode === 'edit' && selectedRecord) {
        res = await authFetch(`/api/positions/${selectedRecord.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      }

      if (res && res.ok) {
        await fetchPositions();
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

  const columns: Column<JobPosition>[] = [
    {
      key: 'positionTitle',
      header: 'Position Title (Seat)',
      render: (p) => (
        <div>
          <div className="font-semibold text-slate-900 flex items-center gap-1.5 flex-wrap">
            <span>{p.positionTitle}</span>
            {(!p.companyId || p.isCommon) && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                Shared Standard
              </span>
            )}
          </div>
          <div className="text-xs text-slate-500">
            {p.departmentName} &bull; {p.locationName || 'All Locations'} &bull; {p.companyName || 'All Companies'}
          </div>
        </div>
      ),
    },
    {
      key: 'designationName',
      header: 'Title / Grade',
      render: (p) => (
        <div className="text-xs">
          <span className="font-medium text-slate-800">{p.designationName}</span>
          <div className="text-indigo-600 font-mono">{p.gradeName || 'Unassigned Grade'}</div>
        </div>
      ),
    },
    {
      key: 'approvedHeadcount',
      header: 'Headcount',
      render: (p) => (
        <span className="font-mono text-xs font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
          {p.approvedHeadcount} seat(s)
        </span>
      ),
      width: '100px',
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
          fetchPositions();
          fetchDependencies();
        }}
        entityName="Job Positions"
      />

      <DataTable
        title="Job Positions (Approved Headcount Seats)"
        subtitle="Manage approved organizational positions. In enterprise HR, Designation is the generic job title while Position is the sanctioned headcount seat."
        data={positions}
        columns={columns}
        onAddNew={handleAddNew}
        addNewLabel="Add Position"
        onView={handleView}
        onEdit={handleEdit}
        loading={loading}
        onRefresh={fetchPositions}
        searchPlaceholder="Search positions by title, code, designation..."
        customActions={(pos) => (
          <div className="flex items-center gap-1">
            <select
              value={pos.status}
              onChange={(e) => handleStatusChange(pos, e.target.value as any)}
              className="text-xs border border-slate-300 rounded px-1.5 py-1 bg-white text-slate-700 font-medium"
            >
              <option value="Vacant">Vacant</option>
              <option value="Filled">Filled</option>
              <option value="Frozen">Frozen</option>
              <option value="Abolished">Abolished</option>
            </select>
          </div>
        )}
      />

      {/* Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={
          modalMode === 'create'
            ? 'Sanction New Job Position Seat'
            : modalMode === 'edit'
            ? `Edit Position: ${selectedRecord?.positionTitle}`
            : `Position Specification: ${selectedRecord?.positionTitle}`
        }
        subtitle="Sanctioned headcount seats are referenced by recruitment and employee assignments."
        maxWidth="3xl"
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
                Operating Location
              </label>
              <select
                disabled={modalMode === 'view'}
                value={formData.locationId}
                onChange={(e) => setFormData({ ...formData, locationId: e.target.value })}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
              >
                <option value="">All / Corporate / Shared Location</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.locationName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Department <span className="text-rose-500">*</span>
              </label>
              <select
                disabled={modalMode === 'view'}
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
                Section (Optional)
              </label>
              <select
                disabled={modalMode === 'view'}
                value={formData.sectionId}
                onChange={(e) => setFormData({ ...formData, sectionId: e.target.value })}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
              >
                <option value="">None / Department Level</option>
                {sections
                  .filter((s) => !formData.departmentId || s.departmentId === formData.departmentId)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.sectionName}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Designation (Job Title) <span className="text-rose-500">*</span>
              </label>
              <select
                disabled={modalMode === 'view'}
                value={formData.designationId}
                onChange={(e) => setFormData({ ...formData, designationId: e.target.value })}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                required
              >
                <option value="">Select Designation</option>
                {designations.map((des) => (
                  <option key={des.id} value={des.id}>
                    {des.designationName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Grade Level</label>
              <select
                disabled={modalMode === 'view'}
                value={formData.gradeId}
                onChange={(e) => setFormData({ ...formData, gradeId: e.target.value })}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
              >
                <option value="">No Grade Bound</option>
                {grades.map((g) => (
                  <option key={g.id} value={g.id}>
                    Level {g.level} - {g.gradeName}
                  </option>
                ))}
              </select>
            </div>



            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Position Title <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                disabled={modalMode === 'view'}
                value={formData.positionTitle}
                onChange={(e) => setFormData({ ...formData, positionTitle: e.target.value })}
                placeholder="e.g. Head of Talent Acquisition & Operations"
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Approved Headcount <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                min={1}
                max={500}
                disabled={modalMode === 'view'}
                value={formData.approvedHeadcount}
                onChange={(e) => setFormData({ ...formData, approvedHeadcount: Number(e.target.value) })}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Seat Status</label>
              <select
                disabled={modalMode === 'view'}
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
              >
                <option value="Vacant">Vacant</option>
                <option value="Filled">Filled</option>
                <option value="Frozen">Frozen</option>
                <option value="Abolished">Abolished</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Reports To Position (Hierarchy)
              </label>
              <select
                disabled={modalMode === 'view'}
                value={formData.reportingPositionId}
                onChange={(e) => setFormData({ ...formData, reportingPositionId: e.target.value })}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
              >
                <option value="">None (Top Position)</option>
                {positions
                  .filter((p) => !selectedRecord || p.id !== selectedRecord.id)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.positionTitle} ({p.positionCode})
                    </option>
                  ))}
              </select>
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
                {submitting ? 'Saving...' : modalMode === 'create' ? 'Create Position' : 'Save Changes'}
              </button>
            )}
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={confirmState.isOpen}
        onClose={() => setConfirmState({ ...confirmState, isOpen: false })}
        onConfirm={confirmStatusChange}
        title={`Change Position Status to ${confirmState.targetStatus}`}
        message={`Are you sure you want to mark "${confirmState.position?.positionTitle}" as ${confirmState.targetStatus}? Note: Abolished positions are never physically deleted to preserve historical employee assignment history.`}
        confirmText="Confirm Status Change"
        confirmVariant={confirmState.targetStatus === 'Abolished' ? 'danger' : 'primary'}
      />
    </div>
  );
};
