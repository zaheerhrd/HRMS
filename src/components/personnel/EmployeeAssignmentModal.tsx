import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { Modal } from '../common/Modal.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { isEmployeeProfileLocked } from '../../utils/employeeProfileLock.ts';
import {
  Employee,
  Company,
  Location,
  Department,
  Section,
  Designation,
  JobPosition,
  Grade,
  CostCentre,
  Shift,
  EmploymentType,
  EmployeeCategory,
} from '../../types/hrms.ts';
import { ArrowRight, CheckCircle2, AlertCircle } from 'lucide-react';

interface EmployeeAssignmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  employee: Employee | null;
  companies: Company[];
  locations: Location[];
  departments: Department[];
  sections: Section[];
  designations: Designation[];
  positions: JobPosition[];
  grades: Grade[];
  costCentres: CostCentre[];
  shifts: Shift[];
  employmentTypes: EmploymentType[];
  categories: EmployeeCategory[];
  allEmployees: Employee[];
  onSave: (assignmentData: any) => Promise<void>;
}

export const EmployeeAssignmentModal: React.FC<EmployeeAssignmentModalProps> = ({
  isOpen,
  onClose,
  employee,
  companies,
  locations,
  departments,
  sections,
  designations,
  positions,
  grades,
  costCentres,
  shifts,
  employmentTypes,
  categories,
  allEmployees,
  onSave,
}) => {
  const [formData, setFormData] = useState({
    effectiveFrom: new Date().toISOString().split('T')[0],
    reason: 'Promotion',
    notes: '',
    companyId: '',
    locationId: '',
    departmentId: '',
    sectionId: '',
    designationId: '',
    positionId: '',
    gradeId: '',
    costCentreId: '',
    shiftId: '',
    employmentTypeId: '',
    employeeCategoryId: '',
    reportingToEmployeeId: '',
  });

  const { authFetch } = useAuth();
  const [fetchedManagers, setFetchedManagers] = useState<Employee[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    authFetch('/api/employees?format=array&activeOnly=true')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        const list = Array.isArray(data) ? data : data?.employees || [];
        if (list.length > 0) setFetchedManagers(list);
      })
      .catch(() => {});
  }, [isOpen]);

  const managerOptions = useMemo(() => {
    const byId = new Map<string, Employee>();
    [...allEmployees, ...fetchedManagers].forEach((emp) => {
      if (emp?.id) byId.set(emp.id, emp);
    });
    return Array.from(byId.values())
      .filter((e) => (!employee || e.id !== employee.id) && !isEmployeeProfileLocked(e))
      .sort((a, b) => (a.fullName || '').localeCompare(b.fullName || ''));
  }, [allEmployees, fetchedManagers, employee]);

  useEffect(() => {
    if (employee) {
      setFormData({
        effectiveFrom: new Date().toISOString().split('T')[0],
        reason: 'Promotion',
        notes: '',
        companyId: employee.companyId || '',
        locationId: employee.locationId || '',
        departmentId: employee.departmentId || '',
        sectionId: employee.sectionId || '',
        designationId: employee.designationId || '',
        positionId: employee.positionId || '',
        gradeId: employee.gradeId || '',
        costCentreId: employee.costCentreId || '',
        shiftId: employee.shiftId || '',
        employmentTypeId: employee.employmentTypeId || '',
        employeeCategoryId: employee.employeeCategoryId || '',
        reportingToEmployeeId: employee.reportingToEmployeeId || '',
      });
      setError(null);
    }
  }, [employee, isOpen]);

  if (!employee) return null;

  const filteredLocations = locations.filter((l) => !formData.companyId || !l.companyId || l.companyId === formData.companyId);
  const filteredDepartments = departments.filter((d) => !formData.companyId || !d.companyId || d.companyId === formData.companyId);
  const filteredSections = sections.filter((s) => (!formData.departmentId || s.departmentId === formData.departmentId) && (!formData.companyId || !s.companyId || s.companyId === formData.companyId));
  const filteredDesignations = designations.filter((d) => !formData.companyId || !d.companyId || d.companyId === formData.companyId);
  const filteredPositions = positions.filter((p) => !formData.companyId || !p.companyId || p.companyId === formData.companyId);
  const filteredGrades = grades.filter((g) => !formData.companyId || !g.companyId || g.companyId === formData.companyId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.companyId || !formData.locationId || !formData.departmentId || !formData.designationId) {
      setError('Company, Location, Department, and Designation are required for assignment.');
      return;
    }

    try {
      setIsSubmitting(true);
      setError(null);
      await onSave({
        ...formData,
        sectionId: formData.sectionId || null,
        positionId: formData.positionId || null,
        gradeId: formData.gradeId || null,
        costCentreId: formData.costCentreId || null,
        shiftId: formData.shiftId || null,
        employmentTypeId: formData.employmentTypeId || null,
        employeeCategoryId: formData.employeeCategoryId || null,
        reportingToEmployeeId: formData.reportingToEmployeeId || null,
      });
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to record assignment change');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Record Assignment / Promotion / Transfer"
      subtitle={`Create new organizational placement for ${employee.fullName} (${employee.employeeId})`}
      maxWidth="xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2 text-sm text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Current vs New comparison header */}
        <div className="p-3 bg-indigo-50/60 border border-indigo-100 rounded-lg text-xs grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <span className="font-semibold text-indigo-900 block mb-1">Current Placement:</span>
            <div className="text-slate-600 space-y-0.5">
              <p><strong>Dept:</strong> {employee.departmentName || '—'}</p>
              <p><strong>Designation:</strong> {employee.designationName || '—'}</p>
              <p><strong>Location:</strong> {employee.locationName || '—'}</p>
              <p><strong>Grade:</strong> {employee.gradeName || '—'}</p>
            </div>
          </div>
          <div>
            <span className="font-semibold text-indigo-900 block mb-1">Transition Reason:</span>
            <select
              value={formData.reason}
              onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs border border-indigo-200 rounded bg-white font-medium text-slate-800"
            >
              <option value="Promotion">Promotion to Higher Grade/Designation</option>
              <option value="Transfer">Inter-Branch / Plant Transfer</option>
              <option value="Department Change">Internal Lateral Transfer / Dept Change</option>
              <option value="Confirmation">Probation Confirmation Placement</option>
              <option value="Re-designation">Re-designation / Role Realignment</option>
              <option value="Deputation">Temporary Deputation / Project Assignment</option>
              <option value="Salary Revision">Salary Band & Grade Progression</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
              Effective Date *
            </label>
            <input
              type="date"
              value={formData.effectiveFrom}
              onChange={(e) => setFormData({ ...formData, effectiveFrom: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
              Legal Company *
            </label>
            <select
              value={formData.companyId}
              onChange={(e) => setFormData({ ...formData, companyId: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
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
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
              Work Location / Plant *
            </label>
            <select
              value={formData.locationId}
              onChange={(e) => setFormData({ ...formData, locationId: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
              required
            >
              <option value="">Select Location</option>
              {filteredLocations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.locationName}
                </option>
              ))}
              {formData.locationId && !filteredLocations.some((l) => l.id === formData.locationId) && (
                <option key={formData.locationId} value={formData.locationId}>
                  {locations.find((l) => l.id === formData.locationId)?.locationName || 'Current Location'}
                </option>
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
              Department *
            </label>
            <select
              value={formData.departmentId}
              onChange={(e) => setFormData({ ...formData, departmentId: e.target.value, sectionId: '' })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
              required
            >
              <option value="">Select Department</option>
              {filteredDepartments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.departmentName}
                </option>
              ))}
              {formData.departmentId && !filteredDepartments.some((d) => d.id === formData.departmentId) && (
                <option key={formData.departmentId} value={formData.departmentId}>
                  {departments.find((d) => d.id === formData.departmentId)?.departmentName || 'Current Department'}
                </option>
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
              Section / Sub-Department
            </label>
            <select
              value={formData.sectionId}
              onChange={(e) => setFormData({ ...formData, sectionId: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
            >
              <option value="">None / General</option>
              {filteredSections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.sectionName}
                </option>
              ))}
              {formData.sectionId && !filteredSections.some((s) => s.id === formData.sectionId) && (
                <option key={formData.sectionId} value={formData.sectionId}>
                  {sections.find((s) => s.id === formData.sectionId)?.sectionName || 'Current Section'}
                </option>
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
              Designation *
            </label>
            <select
              value={formData.designationId}
              onChange={(e) => setFormData({ ...formData, designationId: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
              required
            >
              <option value="">Select Designation</option>
              {filteredDesignations.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.designationName}
                </option>
              ))}
              {formData.designationId && !filteredDesignations.some((d) => d.id === formData.designationId) && (
                <option key={formData.designationId} value={formData.designationId}>
                  {designations.find((d) => d.id === formData.designationId)?.designationName || 'Current Designation'}
                </option>
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
              Job Position (Headcount slot)
            </label>
            <select
              value={formData.positionId}
              onChange={(e) => setFormData({ ...formData, positionId: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
            >
              <option value="">None / Unassigned Position</option>
              {filteredPositions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.positionTitle}
                </option>
              ))}
              {formData.positionId && !filteredPositions.some((p) => p.id === formData.positionId) && (
                <option key={formData.positionId} value={formData.positionId}>
                  {positions.find((p) => p.id === formData.positionId)?.positionTitle || 'Current Position'}
                </option>
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
              Grade & Salary Band
            </label>
            <select
              value={formData.gradeId}
              onChange={(e) => setFormData({ ...formData, gradeId: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
            >
              <option value="">Select Grade</option>
              {filteredGrades.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.gradeName}
                </option>
              ))}
              {formData.gradeId && !filteredGrades.some((g) => g.id === formData.gradeId) && (
                <option key={formData.gradeId} value={formData.gradeId}>
                  {grades.find((g) => g.id === formData.gradeId)?.gradeName || 'Current Grade'}
                </option>
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
              Reporting Line Manager
            </label>
            <EmployeeSearchSelect
              employees={[
                ...managerOptions,
                ...fetchedManagers.filter((m) => !managerOptions.some((o) => o.id === m.id)),
              ]}
              value={formData.reportingToEmployeeId}
              onChange={(val) => setFormData({ ...formData, reportingToEmployeeId: val })}
              placeholder="Search manager by ID or name..."
              emptyLabel="None / Direct to Board"
              allowClear
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
              Cost Centre
            </label>
            <select
              value={formData.costCentreId}
              onChange={(e) => setFormData({ ...formData, costCentreId: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
            >
              <option value="">Select Cost Centre</option>
              {costCentres.map((cc) => (
                <option key={cc.id} value={cc.id}>
                  {cc.costCentreName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
              Assigned Shift
            </label>
            <select
              value={formData.shiftId}
              onChange={(e) => setFormData({ ...formData, shiftId: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
            >
              <option value="">Select Shift</option>
              {shifts.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.shiftName} ({s.startTime} - {s.endTime})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
              Employment Type
            </label>
            <select
              value={formData.employmentTypeId}
              onChange={(e) => setFormData({ ...formData, employmentTypeId: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
            >
              <option value="">Select Type</option>
              {employmentTypes.map((et) => (
                <option key={et.id} value={et.id}>
                  {et.typeName}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
            Assignment Notes / Approval Reference
          </label>
          <textarea
            rows={2}
            value={formData.notes}
            onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
            placeholder="e.g. Approved per Executive Committee Minute #412; Effective from Q2 rollout"
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
        </div>

        <div className="flex justify-end gap-3 pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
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
            <span>{isSubmitting ? 'Recording...' : 'Apply New Assignment'}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
};
