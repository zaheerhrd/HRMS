import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { OnboardingRecord } from '../../types/onboarding.ts';
import { Modal } from '../common/Modal.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import {
  Building2,
  Briefcase,
  GitBranch,
  Layers,
  Award,
  Users,
  Search,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const DepartmentPositionAllocationView: React.FC = () => {
  const { authFetch } = useAuth();
  const { activeCompany } = useCompany();

  const [records, setRecords] = useState<OnboardingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Allocation Modal State
  const [editingRecord, setEditingRecord] = useState<OnboardingRecord | null>(null);
  const [departments, setDepartments] = useState<any[]>([]);
  const [sections, setSections] = useState<any[]>([]);
  const [positions, setPositions] = useState<any[]>([]);
  const [designations, setDesignations] = useState<any[]>([]);
  const [grades, setGrades] = useState<any[]>([]);
  const [employeesList, setEmployeesList] = useState<any[]>([]);

  // Form values
  const [departmentId, setDepartmentId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [positionId, setPositionId] = useState('');
  const [designationId, setDesignationId] = useState('');
  const [gradeId, setGradeId] = useState('');
  const [reportingManagerEmployeeId, setReportingManagerEmployeeId] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchRecords = async () => {
    try {
      setLoading(true);
      const q = activeCompany ? `?companyId=${activeCompany.id}` : '';
      const res = await authFetch(`/api/onboarding/records${q}`);
      if (res.ok) {
        setRecords(await res.json());
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const loadAuxMasters = async () => {
    try {
      const q = activeCompany ? `?companyId=${activeCompany.id}` : '';
      const [dRes, sRes, pRes, desRes, gRes, eRes] = await Promise.all([
        authFetch(`/api/departments${q}`),
        authFetch(`/api/sections${q}`),
        authFetch(`/api/positions${q}`),
        authFetch(`/api/designations${q}`),
        authFetch(`/api/grades${q}`),
        authFetch('/api/employees?format=array'),
      ]);
      if (dRes.ok) setDepartments(await dRes.json());
      if (sRes.ok) setSections(await sRes.json());
      if (pRes.ok) setPositions(await pRes.json());
      if (desRes.ok) setDesignations(await desRes.json());
      if (gRes.ok) setGrades(await gRes.json());
      if (eRes.ok) {
        const eData = await eRes.json();
        setEmployeesList(Array.isArray(eData) ? eData : eData.employees || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchRecords();
    loadAuxMasters();
  }, [activeCompany]);

  const openEditModal = (rec: OnboardingRecord) => {
    setEditingRecord(rec);
    setDepartmentId(rec.departmentId || '');
    setSectionId(rec.sectionId || '');
    setPositionId(rec.positionId || '');
    setDesignationId(rec.designationId || '');
    setGradeId(rec.gradeId || '');
    setReportingManagerEmployeeId(rec.reportingManagerEmployeeId || '');
  };

  const handleSaveAllocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecord) return;
    setIsSubmitting(true);
    try {
      const res = await authFetch(`/api/onboarding/records/${editingRecord.id}/allocate`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          departmentId,
          sectionId: sectionId || null,
          positionId,
          designationId,
          gradeId: gradeId || null,
          reportingManagerEmployeeId: reportingManagerEmployeeId || null,
        }),
      });

      if (res.ok) {
        setEditingRecord(null);
        fetchRecords();
      } else {
        alert('Failed to update organizational allocation');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredRecords = records.filter(
    (r) =>
      r.candidate?.fullName.toLowerCase().includes(search.toLowerCase()) ||
      r.onboardingNumber.toLowerCase().includes(search.toLowerCase()) ||
      r.department?.departmentName.toLowerCase().includes(search.toLowerCase()) ||
      r.designation?.designationName.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Building2 className="w-5 h-5 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">Department & Position Allocation</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Assign or calibrate departments, sub-sections, corporate designations, grades, and direct reporting lines.
          </p>
        </div>

        <span className="text-xs font-semibold px-3 py-1.5 bg-indigo-50 text-indigo-700 rounded-lg border border-indigo-200">
          Total Onboarding Profiles: {records.length}
        </span>
      </div>

      {/* Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search allocations by employee/candidate, department, or designation..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:outline-indigo-500"
          />
        </div>
      </div>

      {/* Allocations Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 text-[10px] uppercase border-b border-slate-200 font-semibold">
              <tr>
                <th className="p-3.5">Candidate / Employee</th>
                <th className="p-3.5">Location & Department</th>
                <th className="p-3.5">Designation & Position</th>
                <th className="p-3.5">Grade</th>
                <th className="p-3.5">Reporting Line Head</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400">Loading allocations...</td>
                </tr>
              ) : filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400">No onboarding records found.</td>
                </tr>
              ) : (
                filteredRecords.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50">
                    <td className="p-3.5">
                      <div className="font-bold text-slate-900">{rec.candidate?.fullName}</div>
                      <div className="font-mono text-[10px] text-indigo-700">
                        {rec.employee ? rec.employee.employeeId : rec.onboardingNumber}
                      </div>
                    </td>
                    <td className="p-3.5">
                      <div className="font-semibold text-slate-800">{rec.department?.departmentName}</div>
                      <div className="text-[10px] text-slate-400">{rec.location?.locationName}</div>
                    </td>
                    <td className="p-3.5">
                      <div className="font-semibold text-slate-800">{rec.designation?.designationName}</div>
                      <div className="text-[10px] text-slate-400">{rec.position?.positionTitle}</div>
                    </td>
                    <td className="p-3.5">
                      <span className="font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold">
                        {rec.grade?.gradeCode || rec.grade?.gradeName || 'Standard'}
                      </span>
                    </td>
                    <td className="p-3.5">
                      {rec.reportingManager?.fullName ? (
                        <div className="flex items-center gap-1 font-semibold text-slate-800">
                          <Users className="w-3 h-3 text-indigo-500" />
                          <span>{rec.reportingManager.fullName}</span>
                        </div>
                      ) : (
                        <span className="text-amber-600 font-medium italic">Unassigned</span>
                      )}
                    </td>
                    <td className="p-3.5">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {formatStatusLabel(rec.status)}
                      </span>
                    </td>
                    <td className="p-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => openEditModal(rec)}
                        className="px-3 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg font-semibold text-xs"
                      >
                        Reallocate...
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ALLOCATION MODAL */}
      <Modal
        isOpen={!!editingRecord}
        onClose={() => setEditingRecord(null)}
        title="Adjust Departmental & Position Allocation"
        maxWidth="2xl"
      >
        {editingRecord && (
          <form onSubmit={handleSaveAllocation} className="space-y-4 text-xs">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex justify-between items-center">
              <div>
                <span className="text-slate-400 text-[10px] block">Target Personnel:</span>
                <strong className="text-slate-900 text-sm">{editingRecord.candidate?.fullName}</strong>
              </div>
              <span className="font-mono text-indigo-700 font-bold bg-indigo-50 px-2 py-0.5 rounded">
                {editingRecord.onboardingNumber}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Department *</label>
                <select
                  required
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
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
                <label className="block font-semibold text-slate-700 mb-1">Section</label>
                <select
                  value={sectionId}
                  onChange={(e) => setSectionId(e.target.value)}
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
                >
                  <option value="">General Section</option>
                  {sections.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.sectionName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Job Position *</label>
                <select
                  required
                  value={positionId}
                  onChange={(e) => setPositionId(e.target.value)}
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
                >
                  <option value="">Select Position</option>
                  {positions.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.positionTitle}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Designation *</label>
                <select
                  required
                  value={designationId}
                  onChange={(e) => setDesignationId(e.target.value)}
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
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
                <label className="block font-semibold text-slate-700 mb-1">Salary Grade</label>
                <select
                  value={gradeId}
                  onChange={(e) => setGradeId(e.target.value)}
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
                >
                  <option value="">Standard Grade</option>
                  {grades.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.gradeCode} - {g.gradeName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Direct Reporting Manager</label>
                <EmployeeSearchSelect
                  employees={employeesList}
                  value={reportingManagerEmployeeId}
                  onChange={(val) => setReportingManagerEmployeeId(val)}
                  placeholder="Search manager by ID or name..."
                  emptyLabel="Select Reporting Manager"
                  allowClear
                  size="sm"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold shadow-xs disabled:opacity-50"
              >
                {isSubmitting ? 'Saving...' : 'Save Organizational Allocation'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
