import React, { useState, useEffect } from 'react';
import { Grade } from '../../types/hrms.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { DataTable, Column } from '../common/DataTable.tsx';
import { Modal } from '../common/Modal.tsx';
import { ConfirmModal } from '../common/ConfirmModal.tsx';
import { SharedStandardsBanner } from './SharedStandardsBanner.tsx';

export const GradeMaster: React.FC = () => {
  const { authFetch } = useAuth();
  const { companies, selectedCompanyId } = useCompany();

  const [grades, setGrades] = useState<Grade[]>([]);
  const [loading, setLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit' | 'view'>('create');
  const [selectedRecord, setSelectedRecord] = useState<Grade | null>(null);

  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    grade: Grade | null;
    targetStatus: 'ACTIVE' | 'INACTIVE';
  }>({ isOpen: false, grade: null, targetStatus: 'INACTIVE' });

  const [formData, setFormData] = useState({
    companyId: selectedCompanyId || (companies[0]?.id ?? ''),
    gradeCode: '',
    gradeName: '',
    level: 1,
    minimumSalary: '50000',
    maximumSalary: '100000',
    status: 'ACTIVE' as Grade['status'],
    effectiveFrom: new Date().toISOString().split('T')[0],
    effectiveTo: '',
  });

  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchGrades = async () => {
    try {
      setLoading(true);
      const url = selectedCompanyId
        ? `/api/grades?companyId=${selectedCompanyId}`
        : '/api/grades';
      const res = await authFetch(url);
      if (res.ok) setGrades(await res.json());
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGrades();
    if (selectedCompanyId) {
      setFormData((prev) => ({ ...prev, companyId: selectedCompanyId }));
    }
  }, [selectedCompanyId]);

  const resetForm = () => {
    setFormData({
      companyId: selectedCompanyId || (companies[0]?.id ?? ''),
      gradeCode: '',
      gradeName: '',
      level: 1,
      minimumSalary: '50000',
      maximumSalary: '100000',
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

  const handleEdit = (g: Grade) => {
    resetForm();
    setSelectedRecord(g);
    setFormData({
      companyId: g.companyId || '',
      gradeCode: g.gradeCode,
      gradeName: g.gradeName,
      level: g.level,
      minimumSalary: g.minimumSalary,
      maximumSalary: g.maximumSalary,
      status: g.status,
      effectiveFrom: g.effectiveFrom ? g.effectiveFrom.split('T')[0] : '',
      effectiveTo: g.effectiveTo ? g.effectiveTo.split('T')[0] : '',
    });
    setModalMode('edit');
    setIsModalOpen(true);
  };

  const handleView = (g: Grade) => {
    handleEdit(g);
    setModalMode('view');
  };

  const handleToggleStatus = (g: Grade) => {
    const nextStatus = g.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setConfirmState({
      isOpen: true,
      grade: g,
      targetStatus: nextStatus,
    });
  };

  const confirmToggleStatus = async () => {
    if (!confirmState.grade) return;
    try {
      const res = await authFetch(`/api/grades/${confirmState.grade.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: confirmState.targetStatus }),
      });
      if (res.ok) {
        await fetchGrades();
        setConfirmState({ isOpen: false, grade: null, targetStatus: 'INACTIVE' });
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

    if (!formData.gradeName.trim()) {
      setFormError('Please fill in Grade Name.');
      return;
    }

    if (Number(formData.maximumSalary) < Number(formData.minimumSalary)) {
      setFormError('Maximum salary cannot be less than Minimum salary.');
      return;
    }

    const autoCode = selectedRecord?.gradeCode || formData.gradeCode.trim() ||
      ('GRD_' + formData.gradeName.trim().toUpperCase().replace(/[^A-Z0-9]/g, '_').slice(0, 10) + '_' + Date.now().toString().slice(-4));

    const payload = {
      ...formData,
      companyId: formData.companyId?.trim() || null,
      isCommon: !formData.companyId?.trim(),
      gradeCode: autoCode.toUpperCase(),
      gradeName: formData.gradeName.trim(),
    };

    try {
      setSubmitting(true);
      let res;
      if (modalMode === 'create') {
        res = await authFetch('/api/grades', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      } else if (modalMode === 'edit' && selectedRecord) {
        res = await authFetch(`/api/grades/${selectedRecord.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      }

      if (res && res.ok) {
        await fetchGrades();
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

  const columns: Column<Grade>[] = [
    {
      key: 'level',
      header: 'Level',
      render: (g) => (
        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-indigo-100 text-indigo-800 text-xs font-bold font-mono">
          {g.level}
        </span>
      ),
      width: '80px',
    },
    {
      key: 'gradeName',
      header: 'Grade Name',
      render: (g) => (
        <div>
          <div className="font-semibold text-slate-900 flex items-center gap-1.5 flex-wrap">
            <span>{g.gradeName}</span>
            {(!g.companyId || g.isCommon) && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                Shared Standard
              </span>
            )}
          </div>
          <div className="text-xs text-slate-500">{g.companyName}</div>
        </div>
      ),
    },
    {
      key: 'salaryBand',
      header: 'Configurable Salary Band (PKR)',
      render: (g) => (
        <div className="text-xs font-mono">
          <span className="text-slate-700 font-medium">
            PKR {Number(g.minimumSalary).toLocaleString()}
          </span>{' '}
          <span className="text-slate-400">to</span>{' '}
          <span className="text-indigo-700 font-medium">
            PKR {Number(g.maximumSalary).toLocaleString()}
          </span>
        </div>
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
      <SharedStandardsBanner onStandardsUpdated={fetchGrades} entityName="Grades" />

      <DataTable
        title="Job Grades & Compensation Levels"
        subtitle="Define career band hierarchy, ranking levels, and min/max compensation limits for future Recruitment and Payroll integration."
        data={grades}
        columns={columns}
        onAddNew={handleAddNew}
        addNewLabel="Add Grade"
        onView={handleView}
        onEdit={handleEdit}
        onToggleStatus={handleToggleStatus}
        loading={loading}
        onRefresh={fetchGrades}
        searchPlaceholder="Search grades by name or level..."
      />

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={
          modalMode === 'create'
            ? 'Define Career Grade & Level'
            : modalMode === 'edit'
            ? `Edit Grade: ${selectedRecord?.gradeName}`
            : `Grade Details: ${selectedRecord?.gradeName}`
        }
        subtitle="Salary boundaries configure allowable payroll compensation thresholds."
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
                Hierarchy Level (Numeric) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                min={1}
                max={50}
                disabled={modalMode === 'view'}
                value={formData.level}
                onChange={(e) => setFormData({ ...formData, level: Number(e.target.value) })}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Grade / Band Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                disabled={modalMode === 'view'}
                value={formData.gradeName}
                onChange={(e) => setFormData({ ...formData, gradeName: e.target.value })}
                placeholder="e.g. Senior Executive Band"
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Minimum Salary (PKR) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  min={0}
                  disabled={modalMode === 'view'}
                  value={formData.minimumSalary}
                  onChange={(e) => setFormData({ ...formData, minimumSalary: e.target.value })}
                  className="w-full text-sm font-mono px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Maximum Salary (PKR) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  min={0}
                  disabled={modalMode === 'view'}
                  value={formData.maximumSalary}
                  onChange={(e) => setFormData({ ...formData, maximumSalary: e.target.value })}
                  className="w-full text-sm font-mono px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                  required
                />
              </div>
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
                {submitting ? 'Saving...' : modalMode === 'create' ? 'Create Grade' : 'Save Changes'}
              </button>
            )}
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={confirmState.isOpen}
        onClose={() => setConfirmState({ ...confirmState, isOpen: false })}
        onConfirm={confirmToggleStatus}
        title={confirmState.targetStatus === 'INACTIVE' ? 'Deactivate Grade' : 'Activate Grade'}
        message={`Are you sure you want to mark grade "${confirmState.grade?.gradeName}" as ${confirmState.targetStatus}?`}
        confirmText={confirmState.targetStatus === 'INACTIVE' ? 'Deactivate' : 'Activate'}
        confirmVariant={confirmState.targetStatus === 'INACTIVE' ? 'warning' : 'primary'}
      />
    </div>
  );
};
