import React, { useState, useEffect } from 'react';
import {
  ArrowRightLeft,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  XCircle,
  Clock,
  ArrowRight,
  TrendingUp,
  TrendingDown,
  Building2,
  MapPin,
  Briefcase,
  Award,
  DollarSign,
  UserCheck,
  FileText,
  AlertTriangle,
  X,
  Play,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { EmployeeMovementRequest, MovementType, MovementStatus } from '../../types/movement.ts';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { isEmployeeProfileLocked } from '../../utils/employeeProfileLock.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface MovementRequestsViewProps {
  initialTypeFilter?: MovementType;
}

export const MovementRequestsView: React.FC<MovementRequestsViewProps> = ({
  initialTypeFilter,
}) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [requests, setRequests] = useState<EmployeeMovementRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>(initialTypeFilter || 'ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Master lists for modal dropdowns
  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [locationsList, setLocationsList] = useState<any[]>([]);
  const [departmentsList, setDepartmentsList] = useState<any[]>([]);
  const [positionsList, setPositionsList] = useState<any[]>([]);
  const [designationsList, setDesignationsList] = useState<any[]>([]);
  const [gradesList, setGradesList] = useState<any[]>([]);

  // Modal states
  const [showModal, setShowModal] = useState(false);
  const [selectedDetailRequest, setSelectedDetailRequest] = useState<EmployeeMovementRequest | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // New Request Form State
  const [formData, setFormData] = useState<{
    employeeId: string;
    movementType: MovementType;
    proposedLocationId: string;
    proposedDepartmentId: string;
    proposedPositionId: string;
    proposedDesignationId: string;
    proposedGradeId: string;
    proposedReportingToEmployeeId: string;
    proposedBasicSalary: string;
    proposedGrossSalary: string;
    effectiveDate: string;
    reason: string;
    justification: string;
    isTemporary: boolean;
    temporaryStartDate: string;
    temporaryEndDate: string;
    temporaryPurpose: string;
    performanceScore: string;
    performanceRating: string;
  }>({
    employeeId: '',
    movementType: initialTypeFilter || 'DEPARTMENT_TRANSFER',
    proposedLocationId: '',
    proposedDepartmentId: '',
    proposedPositionId: '',
    proposedDesignationId: '',
    proposedGradeId: '',
    proposedReportingToEmployeeId: '',
    proposedBasicSalary: '',
    proposedGrossSalary: '',
    effectiveDate: new Date().toISOString().split('T')[0],
    reason: '',
    justification: '',
    isTemporary: false,
    temporaryStartDate: '',
    temporaryEndDate: '',
    temporaryPurpose: '',
    performanceScore: '',
    performanceRating: '',
  });

  // Selected Employee's current assignment preview
  const [selectedEmpAssignment, setSelectedEmpAssignment] = useState<any>(null);

  const fetchRequests = async () => {
    if (!selectedCompanyId) return;
    try {
      setLoading(true);
      let url = `/api/movement/requests?companyId=${selectedCompanyId}`;
      if (typeFilter !== 'ALL') url += `&movementType=${typeFilter}`;
      if (statusFilter !== 'ALL') url += `&status=${statusFilter}`;

      const res = await authFetch(url);
      if (res.ok) {
        const data = await res.json();
        setRequests(data);
      }
    } catch (err) {
      console.error('Error fetching movement requests:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchMasters = async () => {
    if (!selectedCompanyId) return;
    try {
      const [empRes, locRes, deptRes, posRes, desigRes, grdRes] = await Promise.all([
        authFetch(`/api/employees?companyId=${selectedCompanyId}&activeOnly=true`),
        authFetch(`/api/locations?companyId=${selectedCompanyId}`),
        authFetch(`/api/departments?companyId=${selectedCompanyId}`),
        authFetch(`/api/positions?companyId=${selectedCompanyId}`),
        authFetch(`/api/designations?companyId=${selectedCompanyId}`),
        authFetch(`/api/grades?companyId=${selectedCompanyId}`),
      ]);

      if (empRes.ok) {
        const eData = await empRes.json();
        const rawList = Array.isArray(eData) ? eData : eData.employees || [];
        setEmployeesList(rawList.filter((e: any) => !isEmployeeProfileLocked(e)));
      }
      if (locRes.ok) setLocationsList(await locRes.json());
      if (deptRes.ok) setDepartmentsList(await deptRes.json());
      if (posRes.ok) setPositionsList(await posRes.json());
      if (desigRes.ok) setDesignationsList(await desigRes.json());
      if (grdRes.ok) setGradesList(await grdRes.json());
    } catch (err) {
      console.error('Error fetching master lists for movement:', err);
    }
  };

  useEffect(() => {
    fetchRequests();
    fetchMasters();
  }, [selectedCompanyId, typeFilter, statusFilter]);

  // When employee is picked in modal, auto-fill current assignment info
  const handleEmployeeChange = (empId: string) => {
    const emp = employeesList.find((e) => e.id === empId);
    setSelectedEmpAssignment(emp || null);

    setFormData((prev) => ({
      ...prev,
      employeeId: empId,
      proposedLocationId: emp?.locationId || '',
      proposedDepartmentId: emp?.departmentId || '',
      proposedPositionId: emp?.positionId || '',
      proposedDesignationId: emp?.designationId || '',
      proposedGradeId: emp?.gradeId || '',
      proposedReportingToEmployeeId: emp?.reportingToEmployeeId || '',
    }));
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompanyId || !formData.employeeId || !formData.reason) {
      alert('Please fill all required movement fields.');
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await authFetch('/api/movement/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          companyId: selectedCompanyId,
        }),
      });

      if (res.ok) {
        setShowModal(false);
        await fetchRequests();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to submit movement request');
      }
    } catch (err) {
      console.error('Error submitting movement request:', err);
      alert('Network error while submitting movement request');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Implement approved request
  const handleImplement = async (requestId: string) => {
    if (!confirm('Implement this approved movement into active employee assignment records now?')) return;
    try {
      const res = await authFetch(`/api/movement/requests/${requestId}/implement`, {
        method: 'POST',
      });
      if (res.ok) {
        await fetchRequests();
        if (selectedDetailRequest) {
          const detailRes = await authFetch(`/api/movement/requests/${requestId}`);
          if (detailRes.ok) setSelectedDetailRequest(await detailRes.json());
        }
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to implement movement');
      }
    } catch (err) {
      console.error(err);
      alert('Error implementing movement request');
    }
  };

  // Filter requests by search term
  const filtered = requests.filter((r) => {
    const term = searchTerm.toLowerCase();
    const nameMatch = r.employeeName?.toLowerCase().includes(term);
    const codeMatch = r.employeeCode?.toLowerCase().includes(term);
    const reqNumMatch = r.requestNumber?.toLowerCase().includes(term);
    return nameMatch || codeMatch || reqNumMatch;
  });

  return (
    <div className="space-y-6">
      {/* Top Header & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Centralized Movement Register</h2>
          <p className="text-xs text-slate-500">
            Review, track, and implement organizational transfers, promotions, demotions, and assignments
          </p>
        </div>

        <button
          onClick={() => {
            setShowModal(true);
            setSelectedEmpAssignment(null);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>New Movement Request</span>
        </button>
      </div>

      {/* Filter Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-2xs flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by employee name, code, or request number..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-indigo-500 focus:outline-hidden"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 cursor-pointer"
          >
            <option value="ALL">All Movement Types</option>
            <option value="DEPARTMENT_TRANSFER">Department Transfers</option>
            <option value="PLANT_TRANSFER">Plant/Location Transfers</option>
            <option value="PROMOTION">Promotions</option>
            <option value="DEMOTION">Demotions</option>
            <option value="POSITION_CHANGE">Position Changes</option>
            <option value="DESIGNATION_CHANGE">Designation Changes</option>
            <option value="GRADE_CHANGE">Grade Changes</option>
            <option value="REPORTING_MANAGER_CHANGE">Reporting Manager Changes</option>
            <option value="TEMPORARY_ASSIGNMENT">Temporary Assignments</option>
            <option value="SALARY_REVISION">Salary Revision</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 cursor-pointer"
          >
            <option value="ALL">All Statuses</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="APPROVAL_PENDING">Pending Approval</option>
            <option value="APPROVED">Approved (Ready to Implement)</option>
            <option value="IMPLEMENTED">Implemented</option>
            <option value="REJECTED">Rejected</option>
          </select>
        </div>
      </div>

      {/* Main Table */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400 text-xs">Loading movement requests...</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-slate-500 text-sm">
            <ArrowRightLeft className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="font-semibold">No movement requests found.</p>
            <p className="text-xs text-slate-400 mt-1">Adjust filters or create a new request above.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-100">
                <tr>
                  <th className="py-3 px-4">Request #</th>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Current Assignment</th>
                  <th className="py-3 px-4">Proposed Assignment</th>
                  <th className="py-3 px-4">Effective</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-indigo-600">{r.requestNumber}</td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{r.employeeName}</div>
                      <div className="text-[10px] text-slate-400 font-mono">{r.employeeCode}</div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-bold text-slate-700">
                        {formatStatusLabel(r.movementType)}
                      </span>
                      {r.isTemporary && (
                        <span className="ml-1 text-[9px] bg-blue-100 text-blue-700 font-bold px-1 rounded">
                          Temp
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-600 font-medium text-[11px]">
                        {r.currentDepartmentName || 'Department N/A'}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {r.currentDesignationName} • {r.currentLocationName}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-indigo-900 font-bold text-[11px]">
                        {r.proposedDepartmentName || 'Department N/A'}
                      </div>
                      <div className="text-[10px] text-indigo-700 font-medium">
                        {r.proposedDesignationName} • {r.proposedLocationName}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-600 font-medium">{formatDate(r.effectiveDate)}</td>
                    <td className="py-3 px-4">
                      {r.status === 'APPROVED' ? (
                        <span className="px-2 py-0.5 text-[10px] font-extrabold bg-emerald-100 text-emerald-800 rounded">
                          Approved
                        </span>
                      ) : r.status === 'IMPLEMENTED' ? (
                        <span className="px-2 py-0.5 text-[10px] font-extrabold bg-blue-100 text-blue-800 rounded">
                          Implemented
                        </span>
                      ) : r.status === 'REJECTED' ? (
                        <span className="px-2 py-0.5 text-[10px] font-extrabold bg-rose-100 text-rose-800 rounded">
                          Rejected
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 text-[10px] font-extrabold bg-amber-100 text-amber-800 rounded">
                          Pending Approval
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setSelectedDetailRequest(r)}
                          className="px-2 py-1 text-xs font-semibold text-slate-600 hover:text-indigo-600 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                        >
                          Inspect
                        </button>
                        {r.status === 'APPROVED' && (
                          <button
                            onClick={() => handleImplement(r.id)}
                            className="px-2.5 py-1 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-2xs transition-colors cursor-pointer flex items-center gap-1"
                            title="Execute assignment update inside database"
                          >
                            <Play className="w-3 h-3" />
                            <span>Implement</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* INITIATE MOVEMENT REQUEST MODAL (With Side-by-Side Current vs Proposed) */}
      {/* ========================================================================= */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-purple-950 text-white p-5 flex items-center justify-between">
              <div>
                <h3 className="text-base font-black tracking-tight">Initiate Employee Movement Request</h3>
                <p className="text-xs text-slate-300">
                  Select employee, verify current assignment snapshot, and define proposed transition
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSubmitRequest} className="p-6 overflow-y-auto space-y-6 flex-1 text-xs">
              {/* Step 1: Employee & Movement Type */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-xl">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Target Employee <span className="text-rose-500">*</span>
                  </label>
                  <EmployeeSearchSelect
                    employees={employeesList}
                    value={formData.employeeId}
                    onChange={(val) => handleEmployeeChange(val)}
                    placeholder="Search employee by ID or name..."
                    emptyLabel="-- Choose Employee --"
                    size="sm"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Movement Type <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={formData.movementType}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        movementType: e.target.value as MovementType,
                        isTemporary: e.target.value === 'TEMPORARY_ASSIGNMENT',
                      })
                    }
                    required
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                  >
                    <option value="DEPARTMENT_TRANSFER">Department Transfer</option>
                    <option value="PLANT_TRANSFER">Plant / Location Transfer</option>
                    <option value="PROMOTION">Promotion (Merit / Appraisal)</option>
                    <option value="DEMOTION">Demotion (Restructuring / Corrective)</option>
                    <option value="POSITION_CHANGE">Job Position Change</option>
                    <option value="DESIGNATION_CHANGE">Designation Change</option>
                    <option value="GRADE_CHANGE">Grade Change</option>
                    <option value="REPORTING_MANAGER_CHANGE">Reporting Manager Change</option>
                    <option value="TEMPORARY_ASSIGNMENT">Temporary Assignment (Acting/Project)</option>
                    <option value="SALARY_REVISION">Salary Revision Request</option>
                  </select>
                </div>
              </div>

              {/* Side-by-Side CURRENT vs PROPOSED Assignment */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* CURRENT Assignment (Read-only Snapshot) */}
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                  <div className="flex items-center gap-1.5 pb-2 border-b border-slate-200">
                    <span className="text-[10px] font-bold uppercase tracking-wider bg-slate-200 text-slate-700 px-2 py-0.5 rounded">
                      Current Assignment
                    </span>
                    <span className="text-slate-400 text-[11px]">(Immutable Snapshot)</span>
                  </div>

                  {selectedEmpAssignment ? (
                    <div className="space-y-2 text-slate-600 text-[11px]">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Location:</span>
                        <span className="font-semibold text-slate-800">
                          {selectedEmpAssignment.locationName || 'Current Location'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Department:</span>
                        <span className="font-semibold text-slate-800">
                          {selectedEmpAssignment.departmentName || 'Current Dept'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Designation:</span>
                        <span className="font-semibold text-slate-800">
                          {selectedEmpAssignment.designationName || 'Current Designation'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Grade:</span>
                        <span className="font-semibold text-slate-800">
                          {selectedEmpAssignment.gradeName || 'Current Grade'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Reporting Manager:</span>
                        <span className="font-semibold text-slate-800">
                          {selectedEmpAssignment.reportingManagerName || 'Current Manager'}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <p className="text-slate-400 italic py-4 text-center">
                      Select an employee above to preview current assignment.
                    </p>
                  )}
                </div>

                {/* PROPOSED Assignment */}
                <div className="p-4 bg-indigo-50/40 border border-indigo-200 rounded-xl space-y-3">
                  <div className="flex items-center gap-1.5 pb-2 border-b border-indigo-200">
                    <span className="text-[10px] font-bold uppercase tracking-wider bg-indigo-600 text-white px-2 py-0.5 rounded">
                      Proposed Assignment
                    </span>
                    <span className="text-indigo-600 font-semibold text-[11px]">New Target Values</span>
                  </div>

                  <div className="space-y-2.5">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Proposed Location</label>
                      <select
                        value={formData.proposedLocationId}
                        onChange={(e) => setFormData({ ...formData, proposedLocationId: e.target.value })}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs"
                      >
                        <option value="">Keep Current Location</option>
                        {locationsList.map((loc) => (
                          <option key={loc.id} value={loc.id}>
                            {loc.locationName} ({loc.locationType})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Proposed Department</label>
                      <select
                        value={formData.proposedDepartmentId}
                        onChange={(e) => setFormData({ ...formData, proposedDepartmentId: e.target.value })}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs"
                      >
                        <option value="">Keep Current Department</option>
                        {departmentsList.map((dept) => (
                          <option key={dept.id} value={dept.id}>
                            {dept.departmentName}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Proposed Designation</label>
                        <select
                          value={formData.proposedDesignationId}
                          onChange={(e) => setFormData({ ...formData, proposedDesignationId: e.target.value })}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs"
                        >
                          <option value="">Keep Current</option>
                          {designationsList.map((desig) => (
                            <option key={desig.id} value={desig.id}>
                              {desig.designationName}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Proposed Grade</label>
                        <select
                          value={formData.proposedGradeId}
                          onChange={(e) => setFormData({ ...formData, proposedGradeId: e.target.value })}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs"
                        >
                          <option value="">Keep Current</option>
                          {gradesList.map((grd) => (
                            <option key={grd.id} value={grd.id}>
                              {grd.gradeName} (Level {grd.level})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Proposed Reporting Manager</label>
                      <EmployeeSearchSelect
                        employees={employeesList.filter((e) => e.id !== formData.employeeId)}
                        value={formData.proposedReportingToEmployeeId}
                        onChange={(val) => setFormData({ ...formData, proposedReportingToEmployeeId: val })}
                        placeholder="Search manager by ID or name..."
                        emptyLabel="Keep Current Manager"
                        allowClear
                        size="sm"
                      />
                    </div>

                    {/* Proposed Salary (if promotion or salary revision) */}
                    {(formData.movementType === 'PROMOTION' ||
                      formData.movementType === 'SALARY_REVISION' ||
                      formData.movementType === 'DEMOTION') && (
                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-indigo-100">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                            Proposed Basic (PKR)
                          </label>
                          <input
                            type="number"
                            placeholder="e.g. 150000"
                            value={formData.proposedBasicSalary}
                            onChange={(e) => setFormData({ ...formData, proposedBasicSalary: e.target.value })}
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                            Proposed Gross (PKR)
                          </label>
                          <input
                            type="number"
                            placeholder="e.g. 210000"
                            value={formData.proposedGrossSalary}
                            onChange={(e) => setFormData({ ...formData, proposedGrossSalary: e.target.value })}
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Temporary Assignment Fields */}
              {formData.isTemporary && (
                <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl space-y-3">
                  <div className="font-bold text-blue-900 text-xs flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-blue-600" />
                    <span>Temporary / Acting Assignment Timeline</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-1">Start Date</label>
                      <input
                        type="date"
                        value={formData.temporaryStartDate}
                        onChange={(e) => setFormData({ ...formData, temporaryStartDate: e.target.value })}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-1">End Date</label>
                      <input
                        type="date"
                        value={formData.temporaryEndDate}
                        onChange={(e) => setFormData({ ...formData, temporaryEndDate: e.target.value })}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-1">Temporary Duty Purpose</label>
                    <input
                      type="text"
                      placeholder="e.g. Special Plant Upgrade Project or Acting Department Head"
                      value={formData.temporaryPurpose}
                      onChange={(e) => setFormData({ ...formData, temporaryPurpose: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs"
                    />
                  </div>
                </div>
              )}

              {/* Effective Date, Reason & Justification */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Effective Implementation Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={formData.effectiveDate}
                    onChange={(e) => setFormData({ ...formData, effectiveDate: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Primary Movement Reason <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Annual Appraisal Promotion or Operational Plant Relocation"
                    value={formData.reason}
                    onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Business Justification & Endorsement Notes
                </label>
                <textarea
                  rows={2}
                  placeholder="Explain organizational rationale, project requirements, or merit basis..."
                  value={formData.justification}
                  onChange={(e) => setFormData({ ...formData, justification: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                />
              </div>

              {/* Modal Footer Buttons */}
              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold rounded-xl text-xs transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs shadow-md transition-colors cursor-pointer"
                >
                  {isSubmitting ? 'Submitting...' : 'Submit for Approval'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* INSPECT DETAIL MODAL */}
      {/* ========================================================================= */}
      {selectedDetailRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-slate-900 text-white p-5 flex items-center justify-between">
              <div>
                <div className="text-[10px] text-indigo-400 font-mono font-bold">
                  {selectedDetailRequest.requestNumber}
                </div>
                <h3 className="text-base font-bold">
                  {selectedDetailRequest.employeeName} — {formatStatusLabel(selectedDetailRequest.movementType)}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDetailRequest(null)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6 text-xs flex-1">
              {/* Status Header */}
              <div className="flex items-center justify-between p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                <div>
                  <span className="text-slate-400 text-[11px] block">Current Status</span>
                  <span className="font-bold text-slate-800 text-sm">{formatStatusLabel(selectedDetailRequest.status)}</span>
                </div>
                <div>
                  <span className="text-slate-400 text-[11px] block">Effective Date</span>
                  <span className="font-bold text-slate-800 text-sm">{formatDate(selectedDetailRequest.effectiveDate)}</span>
                </div>
                {selectedDetailRequest.status === 'APPROVED' && (
                  <button
                    onClick={() => handleImplement(selectedDetailRequest.id)}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-xs cursor-pointer flex items-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Execute Implementation</span>
                  </button>
                )}
              </div>

              {/* Side-by-side snapshot comparison */}
              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <div className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                    Current Assignment
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Department:</span>
                    <span className="font-semibold text-slate-800">
                      {selectedDetailRequest.currentDepartmentName || 'N/A'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Location:</span>
                    <span className="font-semibold text-slate-800">
                      {selectedDetailRequest.currentLocationName || 'N/A'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Designation:</span>
                    <span className="font-semibold text-slate-800">
                      {selectedDetailRequest.currentDesignationName || 'N/A'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Grade:</span>
                    <span className="font-semibold text-slate-800">
                      {selectedDetailRequest.currentGradeName || 'N/A'}
                    </span>
                  </div>
                </div>

                <div className="p-4 bg-indigo-50/50 border border-indigo-200 rounded-xl space-y-2">
                  <div className="font-bold text-indigo-700 uppercase tracking-wider text-[10px]">
                    Proposed Assignment
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Department:</span>
                    <span className="font-bold text-indigo-900">
                      {selectedDetailRequest.proposedDepartmentName || 'N/A'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Location:</span>
                    <span className="font-bold text-indigo-900">
                      {selectedDetailRequest.proposedLocationName || 'N/A'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Designation:</span>
                    <span className="font-bold text-indigo-900">
                      {selectedDetailRequest.proposedDesignationName || 'N/A'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Grade:</span>
                    <span className="font-bold text-indigo-900">
                      {selectedDetailRequest.proposedGradeName || 'N/A'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Justification & Remarks */}
              <div className="space-y-3">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    Reason & Justification
                  </span>
                  <p className="text-slate-800 font-medium">{selectedDetailRequest.reason}</p>
                  {selectedDetailRequest.justification && (
                    <p className="text-slate-500 mt-1 text-[11px]">{selectedDetailRequest.justification}</p>
                  )}
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedDetailRequest(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-xl text-xs cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
