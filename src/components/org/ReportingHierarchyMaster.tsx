import React, { useState, useEffect } from 'react';
import { ReportingHierarchy } from '../../types/hrms.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { DataTable, Column } from '../common/DataTable.tsx';
import { Modal } from '../common/Modal.tsx';
import { Compass, UserCheck } from 'lucide-react';

export const ReportingHierarchyMaster: React.FC = () => {
  const { authFetch } = useAuth();
  const { companies, selectedCompanyId } = useCompany();

  const [hierarchies, setHierarchies] = useState<ReportingHierarchy[]>([]);
  const [loading, setLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [formData, setFormData] = useState({
    companyId: selectedCompanyId || (companies[0]?.id ?? ''),
    employeeId: '',
    reportsToEmployeeId: '',
    reportingType: 'Direct' as ReportingHierarchy['reportingType'],
    effectiveFrom: new Date().toISOString().split('T')[0],
    effectiveTo: '',
    status: 'ACTIVE' as ReportingHierarchy['status'],
  });

  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchHierarchies = async () => {
    try {
      setLoading(true);
      const url = selectedCompanyId
        ? `/api/reporting-hierarchies?companyId=${selectedCompanyId}`
        : '/api/reporting-hierarchies';
      const res = await authFetch(url);
      if (res.ok) setHierarchies(await res.json());
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHierarchies();
    if (selectedCompanyId) {
      setFormData((prev) => ({ ...prev, companyId: selectedCompanyId }));
    }
  }, [selectedCompanyId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!formData.companyId || !formData.employeeId.trim() || !formData.reportsToEmployeeId.trim()) {
      setFormError('Please enter Employee ID and Reports To Employee ID.');
      return;
    }

    if (formData.employeeId === formData.reportsToEmployeeId) {
      setFormError('An employee cannot report to themselves.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await authFetch('/api/reporting-hierarchies', {
        method: 'POST',
        body: JSON.stringify(formData),
      });

      if (res.ok) {
        await fetchHierarchies();
        setIsModalOpen(false);
        setFormData({
          companyId: selectedCompanyId || (companies[0]?.id ?? ''),
          employeeId: '',
          reportsToEmployeeId: '',
          reportingType: 'Direct',
          effectiveFrom: new Date().toISOString().split('T')[0],
          effectiveTo: '',
          status: 'ACTIVE',
        });
      } else {
        const err = await res.json();
        setFormError(err.error || 'Failed to establish reporting relationship');
      }
    } catch (err: any) {
      setFormError(err.message || 'An error occurred');
    } finally {
      setSubmitting(false);
    }
  };

  const columns: Column<ReportingHierarchy>[] = [
    {
      key: 'employeeId',
      header: 'Subordinate Employee ID',
      render: (r) => (
        <span className="font-mono font-medium text-slate-900 bg-slate-100 px-2 py-1 rounded text-xs">
          {r.employeeId}
        </span>
      ),
    },
    {
      key: 'reportingType',
      header: 'Reporting Line',
      render: (r) => (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-semibold bg-indigo-50 text-indigo-700">
          <Compass className="w-3.5 h-3.5" />
          {r.reportingType} Line
        </span>
      ),
      width: '140px',
    },
    {
      key: 'reportsToEmployeeId',
      header: 'Reports To (Supervisor / Manager)',
      render: (r) => (
        <span className="font-mono font-medium text-indigo-900 bg-indigo-50/70 border border-indigo-200 px-2 py-1 rounded text-xs">
          {r.reportsToEmployeeId}
        </span>
      ),
    },
    {
      key: 'effectiveFrom',
      header: 'Effective Period',
      render: (r) => (
        <span className="text-xs text-slate-500 font-mono">
          {r.effectiveFrom ? r.effectiveFrom.split('T')[0] : '—'} &rarr;{' '}
          {r.effectiveTo ? r.effectiveTo.split('T')[0] : 'Present'}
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
      <DataTable
        title="Reporting Relationships & Hierarchy"
        subtitle="Manage dynamic reporting relationships (Employee → Supervisor → Manager → HOD → Management) with historical effective dating for the Approval Engine."
        data={hierarchies}
        columns={columns}
        onAddNew={() => setIsModalOpen(true)}
        addNewLabel="Establish Relationship"
        loading={loading}
        onRefresh={fetchHierarchies}
        searchPlaceholder="Search relationships..."
      />

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Establish Reporting Relationship"
        subtitle="Configures dynamic reporting pathways for approvals and performance evaluations."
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">Company</label>
              <select
                value={formData.companyId}
                onChange={(e) => setFormData({ ...formData, companyId: e.target.value })}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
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
                Subordinate Employee UUID / Code <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={formData.employeeId}
                onChange={(e) => setFormData({ ...formData, employeeId: e.target.value })}
                placeholder="e.g. EMP-10023 or UUID"
                className="w-full text-sm font-mono px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Reporting Line Type <span className="text-rose-500">*</span>
              </label>
              <select
                value={formData.reportingType}
                onChange={(e) => setFormData({ ...formData, reportingType: e.target.value as any })}
                className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
              >
                <option value="Direct">Direct Supervisor</option>
                <option value="Dotted">Dotted Line (Matrix)</option>
                <option value="Functional">Functional Head</option>
                <option value="Administrative">Administrative Head</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Reports To (Supervisor / Manager UUID or Code) <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={formData.reportsToEmployeeId}
                onChange={(e) => setFormData({ ...formData, reportsToEmployeeId: e.target.value })}
                placeholder="e.g. EMP-10001 or Manager UUID"
                className="w-full text-sm font-mono px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Effective From <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  value={formData.effectiveFrom}
                  onChange={(e) => setFormData({ ...formData, effectiveFrom: e.target.value })}
                  className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Effective To</label>
                <input
                  type="date"
                  value={formData.effectiveTo}
                  onChange={(e) => setFormData({ ...formData, effectiveTo: e.target.value })}
                  className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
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
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors shadow-xs disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Establish Line'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
