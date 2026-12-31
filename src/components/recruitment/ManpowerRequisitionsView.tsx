import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { ManpowerRequisition, RequisitionStatus } from '../../types/recruitment.ts';
import {
  FileText,
  Plus,
  Search,
  CheckCircle,
  XCircle,
  Clock,
  Briefcase,
  AlertCircle,
  ChevronRight,
  Filter,
  UserCheck,
  Building2,
  Calendar,
  Layers,
  ArrowRight,
  Check,
  X,
} from 'lucide-react';
import { Modal } from '../common/Modal.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { formatDate } from '../../utils/dateUtils.ts';

interface Props {
  onNavigateToVacancies?: () => void;
}

export const ManpowerRequisitionsView: React.FC<Props> = ({ onNavigateToVacancies }) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId, companies } = useCompany();

  const [requisitions, setRequisitions] = useState<ManpowerRequisition[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Aux masters for creating requisition
  const [locations, setLocations] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [sections, setSections] = useState<any[]>([]);
  const [positions, setPositions] = useState<any[]>([]);
  const [designations, setDesignations] = useState<any[]>([]);
  const [grades, setGrades] = useState<any[]>([]);
  const [employmentTypes, setEmploymentTypes] = useState<any[]>([]);
  const [employeeCategories, setEmployeeCategories] = useState<any[]>([]);
  const [existingEmployees, setExistingEmployees] = useState<any[]>([]);

  // Filter state
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Modal states
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [selectedReqForApproval, setSelectedReqForApproval] = useState<ManpowerRequisition | null>(null);
  const [selectedReqDetail, setSelectedReqDetail] = useState<ManpowerRequisition | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Create form state
  const [formData, setFormData] = useState({
    companyId: '',
    locationId: '',
    departmentId: '',
    sectionId: '',
    positionId: '',
    designationId: '',
    gradeId: '',
    employmentTypeId: '',
    employeeCategoryId: '',
    requisitionType: 'New Position' as 'New Position' | 'Replacement',
    replacementForEmployeeId: '',
    requiredHeadcount: 1,
    targetJoiningDate: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
    minSalary: '',
    maxSalary: '',
    justificationReason: '',
    requiredQualification: '',
    requiredExperience: '',
    requiredSkills: '',
    remarks: '',
  });

  // Approval form state
  const [approvalAction, setApprovalAction] = useState<'APPROVED' | 'REJECTED'>('APPROVED');
  const [approvalComments, setApprovalComments] = useState('');

  // Vacancy creation from requisition
  const [convertingReqId, setConvertingReqId] = useState<string | null>(null);

  const fetchRequisitions = async () => {
    try {
      setLoading(true);
      setError(null);
      const q = selectedCompanyId ? `?companyId=${selectedCompanyId}` : '';
      const res = await authFetch(`/api/recruitment/requisitions${q}`);
      if (res.ok) {
        const data = await res.json();
        setRequisitions(data);
      } else {
        const err = await res.json();
        setError(err.error || 'Failed to load requisitions');
      }
    } catch (e: any) {
      setError(e.message || 'Error fetching requisitions');
    } finally {
      setLoading(false);
    }
  };

  const fetchAuxMasters = async () => {
    try {
      const q = selectedCompanyId ? `?companyId=${selectedCompanyId}` : '';
      const [lRes, dRes, sRes, pRes, desRes, gRes, etRes, catRes, empRes] = await Promise.all([
        authFetch(`/api/locations${q}`),
        authFetch(`/api/departments${q}`),
        authFetch(`/api/sections${q}`),
        authFetch(`/api/positions${q}`),
        authFetch(`/api/designations`),
        authFetch(`/api/grades`),
        authFetch(`/api/employment-types`),
        authFetch(`/api/employee-categories`),
        authFetch(`/api/employees${q}`),
      ]);

      if (lRes.ok) {
        const d = await lRes.json();
        setLocations(Array.isArray(d) ? d : []);
      }
      if (dRes.ok) {
        const d = await dRes.json();
        setDepartments(Array.isArray(d) ? d : []);
      }
      if (sRes.ok) {
        const d = await sRes.json();
        setSections(Array.isArray(d) ? d : []);
      }
      if (pRes.ok) {
        const d = await pRes.json();
        setPositions(Array.isArray(d) ? d : []);
      }
      if (desRes.ok) {
        const d = await desRes.json();
        setDesignations(Array.isArray(d) ? d : []);
      }
      if (gRes.ok) {
        const d = await gRes.json();
        setGrades(Array.isArray(d) ? d : []);
      }
      if (etRes.ok) {
        const d = await etRes.json();
        setEmploymentTypes(Array.isArray(d) ? d : []);
      }
      if (catRes.ok) {
        const d = await catRes.json();
        setEmployeeCategories(Array.isArray(d) ? d : []);
      }
      if (empRes.ok) {
        const empData = await empRes.json();
        setExistingEmployees(Array.isArray(empData) ? empData : empData.employees || empData.data || []);
      }
    } catch (e) {
      console.error('Error fetching auxiliary masters:', e);
      setExistingEmployees([]);
    }
  };

  useEffect(() => {
    fetchRequisitions();
    fetchAuxMasters();
  }, [selectedCompanyId]);

  useEffect(() => {
    if (selectedCompanyId) {
      setFormData((prev) => ({ ...prev, companyId: selectedCompanyId }));
    } else if (companies.length > 0) {
      setFormData((prev) => ({ ...prev, companyId: companies[0].id }));
    }
  }, [selectedCompanyId, companies]);

  // When position changes, automatically sync designation, department, and grade
  const handlePositionChange = (posId: string) => {
    const pos = positions.find((p) => p.id === posId);
    if (pos) {
      setFormData((prev) => ({
        ...prev,
        positionId: posId,
        designationId: pos.designationId || prev.designationId,
        departmentId: pos.departmentId || prev.departmentId,
        sectionId: pos.sectionId || prev.sectionId,
        locationId: pos.locationId || prev.locationId,
        gradeId: pos.gradeId || prev.gradeId,
      }));
    } else {
      setFormData((prev) => ({ ...prev, positionId: posId }));
    }
  };

  const handleCreateRequisition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.companyId || !formData.locationId || !formData.departmentId || !formData.positionId || !formData.designationId) {
      alert('Please fill all mandatory organizational fields');
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await authFetch('/api/recruitment/requisitions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      if (res.ok) {
        setIsCreateModalOpen(false);
        fetchRequisitions();
        // Reset form
        setFormData({
          companyId: selectedCompanyId || (companies[0]?.id || ''),
          locationId: '',
          departmentId: '',
          sectionId: '',
          positionId: '',
          designationId: '',
          gradeId: '',
          employmentTypeId: '',
          employeeCategoryId: '',
          requisitionType: 'New Position',
          replacementForEmployeeId: '',
          requiredHeadcount: 1,
          targetJoiningDate: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
          minSalary: '',
          maxSalary: '',
          justificationReason: '',
          requiredQualification: '',
          requiredExperience: '',
          requiredSkills: '',
          remarks: '',
        });
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to submit requisition');
      }
    } catch (e: any) {
      alert(e.message || 'Error submitting requisition');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleApproveRequisition = async () => {
    if (!selectedReqForApproval) return;
    try {
      setIsSubmitting(true);
      const res = await authFetch(`/api/recruitment/requisitions/${selectedReqForApproval.id}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: approvalAction,
          comments: approvalComments || (approvalAction === 'APPROVED' ? 'Approved by HR Authority' : 'Rejected'),
        }),
      });

      if (res.ok) {
        setSelectedReqForApproval(null);
        setApprovalComments('');
        fetchRequisitions();
      } else {
        const err = await res.json().catch(() => ({}));
        const userMsg = err.error && err.error.startsWith('Failed query:')
          ? 'An error occurred while recording the requisition approval. Please retry.'
          : (err.error || 'Failed to process approval');
        alert(userMsg);
      }
    } catch (e: any) {
      alert(e.message || 'Error processing approval');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateVacancyFromReq = async (req: ManpowerRequisition) => {
    try {
      setConvertingReqId(req.id);
      const res = await authFetch('/api/recruitment/vacancies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requisitionId: req.id,
          companyId: req.companyId,
          locationId: req.locationId,
          departmentId: req.departmentId,
          sectionId: req.sectionId,
          positionId: req.positionId,
          designationId: req.designationId,
          gradeId: req.gradeId,
          vacancyTitle: `${req.designationName || 'Position'} (${req.departmentName || 'Dept'})`,
          approvedHeadcount: req.requiredHeadcount,
          postingChannels: JSON.stringify(['Company Careers Portal', 'LinkedIn', 'Internal Job Board']),
          status: 'OPEN',
        }),
      });

      if (res.ok) {
        alert('Vacancy successfully generated and published from requisition!');
        if (onNavigateToVacancies) onNavigateToVacancies();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to generate vacancy');
      }
    } catch (e: any) {
      alert(e.message || 'Error generating vacancy');
    } finally {
      setConvertingReqId(null);
    }
  };

  const getStatusBadge = (status: RequisitionStatus) => {
    switch (status) {
      case 'APPROVED':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300"><CheckCircle className="w-3 h-3" /> Approved</span>;
      case 'REJECTED':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-800 border border-red-300"><XCircle className="w-3 h-3" /> Rejected</span>;
      case 'SUBMITTED':
      case 'UNDER_REVIEW':
      case 'APPROVAL_PENDING':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-300"><Clock className="w-3 h-3" /> {status.replace('_', ' ')}</span>;
      case 'CLOSED':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-800 border border-slate-300">Closed</span>;
      default:
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-800 border border-blue-300">Draft</span>;
    }
  };

  const filteredRequisitions = requisitions.filter((r) => {
    const matchesSearch =
      r.requisitionNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (r.departmentName && r.departmentName.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (r.designationName && r.designationName.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (r.positionTitle && r.positionTitle.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesStatus = statusFilter === 'ALL' || r.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-5">
      {/* Top Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <FileText className="w-5 h-5 text-indigo-600" />
            <span>Manpower Requisitions</span>
          </h3>
          <p className="text-xs text-slate-500">
            Request, track, and approve department headcount additions or replacement personnel.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsCreateModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Raise Requisition</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by requisition number, position, designation, department..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-indigo-500 focus:bg-white"
          />
        </div>

        <div className="flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <span className="text-xs font-medium text-slate-600">Status:</span>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
          >
            <option value="ALL">All Statuses</option>
            <option value="SUBMITTED">Submitted / In Review</option>
            <option value="APPROVAL_PENDING">Approval Pending</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
            <option value="CLOSED">Closed</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Data Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">Req Number</th>
                <th className="py-3 px-4">Position / Designation</th>
                <th className="py-3 px-4">Department & Location</th>
                <th className="py-3 px-4 text-center">Type</th>
                <th className="py-3 px-4 text-center">Headcount</th>
                <th className="py-3 px-4">Target Date</th>
                <th className="py-3 px-4">Requested By</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400">
                    Loading requisitions...
                  </td>
                </tr>
              ) : filteredRequisitions.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400">
                    No manpower requisitions found matching current criteria.
                  </td>
                </tr>
              ) : (
                filteredRequisitions.map((req) => (
                  <tr key={req.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-indigo-700">
                      {req.requisitionNumber}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{req.designationName || 'Designation'}</div>
                      <div className="text-[11px] text-slate-500">{req.positionTitle || 'Position'}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-800">{req.departmentName}</div>
                      <div className="text-[11px] text-slate-400">{req.locationName}</div>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium ${
                        req.requisitionType === 'Replacement'
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                      }`}>
                        {req.requisitionType}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center font-bold text-slate-900">
                      {req.requiredHeadcount}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600">
                      {formatDate(req.targetJoiningDate)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-800">{req.requestedByName || 'HOD / Requester'}</div>
                      <div className="text-[10px] text-slate-400">{formatDate(req.requestDate)}</div>
                    </td>
                    <td className="py-3 px-4 text-center">
                      {getStatusBadge(req.status)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedReqDetail(req)}
                          className="px-2 py-1 text-[11px] font-semibold text-slate-600 hover:text-indigo-600 hover:bg-slate-100 rounded transition-colors"
                        >
                          View
                        </button>

                        {(req.status === 'SUBMITTED' || req.status === 'UNDER_REVIEW' || req.status === 'APPROVAL_PENDING') && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedReqForApproval(req);
                              setApprovalAction('APPROVED');
                            }}
                            className="px-2 py-1 text-[11px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded border border-emerald-200 transition-colors"
                          >
                            Approve/Reject
                          </button>
                        )}

                        {req.status === 'APPROVED' && (
                          <button
                            type="button"
                            disabled={convertingReqId === req.id}
                            onClick={() => handleCreateVacancyFromReq(req)}
                            className="px-2 py-1 text-[11px] font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded border border-indigo-200 transition-colors disabled:opacity-50"
                          >
                            {convertingReqId === req.id ? 'Creating...' : '+ Create Vacancy'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* CREATE REQUISITION MODAL */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Raise Manpower Requisition"
        maxWidth="3xl"
      >
        <form onSubmit={handleCreateRequisition} className="space-y-4 text-xs">
          <div className="p-3 bg-indigo-50/60 border border-indigo-100 rounded-lg text-indigo-900 leading-relaxed text-[11px]">
            Manpower requisitions link directly to your active organizational hierarchy and Position Master.
            Approved headcount limits are enforced against existing active employee assignments.
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Company *</label>
              <select
                required
                value={formData.companyId}
                onChange={(e) => setFormData({ ...formData, companyId: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white focus:ring-1 focus:ring-indigo-500"
              >
                <option value="">Select Company</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>{c.companyName}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Location / Plant *</label>
              <select
                required
                value={formData.locationId}
                onChange={(e) => setFormData({ ...formData, locationId: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white focus:ring-1 focus:ring-indigo-500"
              >
                <option value="">Select Location</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>{l.locationName} ({l.city})</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Position to Fill *</label>
              <select
                required
                value={formData.positionId}
                onChange={(e) => handlePositionChange(e.target.value)}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white focus:ring-1 focus:ring-indigo-500"
              >
                <option value="">Select Job Position</option>
                {positions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.positionTitle} ({p.positionCode}) - Approved HC: {p.approvedHeadcount}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Designation *</label>
              <select
                required
                value={formData.designationId}
                onChange={(e) => setFormData({ ...formData, designationId: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white focus:ring-1 focus:ring-indigo-500"
              >
                <option value="">Select Designation</option>
                {designations.map((d) => (
                  <option key={d.id} value={d.id}>{d.designationName}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Department *</label>
              <select
                required
                value={formData.departmentId}
                onChange={(e) => setFormData({ ...formData, departmentId: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white focus:ring-1 focus:ring-indigo-500"
              >
                <option value="">Select Department</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.departmentName}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Section (Optional)</label>
              <select
                value={formData.sectionId}
                onChange={(e) => setFormData({ ...formData, sectionId: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white focus:ring-1 focus:ring-indigo-500"
              >
                <option value="">None / All Sections</option>
                {sections.map((s) => (
                  <option key={s.id} value={s.id}>{s.sectionName}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Requisition Type *</label>
              <select
                required
                value={formData.requisitionType}
                onChange={(e) => setFormData({ ...formData, requisitionType: e.target.value as any })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white focus:ring-1 focus:ring-indigo-500"
              >
                <option value="New Position">New Position (Expansion)</option>
                <option value="Replacement">Replacement</option>
              </select>
            </div>

            {formData.requisitionType === 'Replacement' ? (
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Replacement For Employee *</label>
                <EmployeeSearchSelect
                  employees={existingEmployees}
                  value={formData.replacementForEmployeeId}
                  onChange={(val) => setFormData({ ...formData, replacementForEmployeeId: val })}
                  placeholder="Search staff by ID or name..."
                  emptyLabel="Select Separating / Transferred Staff"
                  size="sm"
                  required
                />
              </div>
            ) : (
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Required Headcount *</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={formData.requiredHeadcount}
                  onChange={(e) => setFormData({ ...formData, requiredHeadcount: Number(e.target.value) })}
                  className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            )}

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Target Joining Date *</label>
              <input
                type="date"
                required
                value={formData.targetJoiningDate}
                onChange={(e) => setFormData({ ...formData, targetJoiningDate: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Min Salary (PKR)</label>
                <input
                  type="number"
                  placeholder="e.g. 80000"
                  value={formData.minSalary}
                  onChange={(e) => setFormData({ ...formData, minSalary: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white focus:ring-1 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Max Salary (PKR)</label>
                <input
                  type="number"
                  placeholder="e.g. 120000"
                  value={formData.maxSalary}
                  onChange={(e) => setFormData({ ...formData, maxSalary: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Justification Reason *</label>
            <textarea
              required
              rows={2}
              placeholder="State the business requirement and workload rationale for this requisition..."
              value={formData.justificationReason}
              onChange={(e) => setFormData({ ...formData, justificationReason: e.target.value })}
              className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white focus:ring-1 focus:ring-indigo-500 text-xs"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Required Qualification</label>
              <input
                type="text"
                placeholder="e.g. BS Computer Science"
                value={formData.requiredQualification}
                onChange={(e) => setFormData({ ...formData, requiredQualification: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white focus:ring-1 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Required Experience</label>
              <input
                type="text"
                placeholder="e.g. 3-5 Years in Manufacturing"
                value={formData.requiredExperience}
                onChange={(e) => setFormData({ ...formData, requiredExperience: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white focus:ring-1 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Required Skills</label>
              <input
                type="text"
                placeholder="e.g. SAP, Excel, Leadership"
                value={formData.requiredSkills}
                onChange={(e) => setFormData({ ...formData, requiredSkills: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsCreateModalOpen(false)}
              className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-semibold shadow-xs disabled:opacity-50"
            >
              {isSubmitting ? 'Submitting...' : 'Submit Requisition'}
            </button>
          </div>
        </form>
      </Modal>

      {/* APPROVAL / REJECTION MODAL */}
      <Modal
        isOpen={!!selectedReqForApproval}
        onClose={() => setSelectedReqForApproval(null)}
        title={`Review Requisition: ${selectedReqForApproval?.requisitionNumber}`}
      >
        {selectedReqForApproval && (
          <div className="space-y-4 text-xs">
            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-500">Position / Designation:</span>
                <span className="font-semibold text-slate-900">{selectedReqForApproval.designationName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Department:</span>
                <span className="font-semibold text-slate-900">{selectedReqForApproval.departmentName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Headcount Requested:</span>
                <span className="font-bold text-indigo-700">{selectedReqForApproval.requiredHeadcount} ({selectedReqForApproval.requisitionType})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Target Joining Date:</span>
                <span className="font-mono text-slate-800">{formatDate(selectedReqForApproval.targetJoiningDate)}</span>
              </div>
              <div>
                <span className="text-slate-500 block mb-0.5">Justification:</span>
                <p className="text-slate-800 bg-white p-2 rounded border border-slate-100 italic">
                  "{selectedReqForApproval.justificationReason}"
                </p>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1.5">Decision Action</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setApprovalAction('APPROVED')}
                  className={`p-2.5 rounded-lg border flex items-center justify-center gap-2 font-semibold transition-colors ${
                    approvalAction === 'APPROVED'
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-700 ring-1 ring-emerald-500'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Check className="w-4 h-4 text-emerald-600" />
                  <span>Approve Requisition</span>
                </button>

                <button
                  type="button"
                  onClick={() => setApprovalAction('REJECTED')}
                  className={`p-2.5 rounded-lg border flex items-center justify-center gap-2 font-semibold transition-colors ${
                    approvalAction === 'REJECTED'
                      ? 'bg-red-50 border-red-500 text-red-700 ring-1 ring-red-500'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <X className="w-4 h-4 text-red-600" />
                  <span>Reject Requisition</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Approval Comments / Rationale</label>
              <textarea
                rows={3}
                placeholder="Provide notes for the audit trail..."
                value={approvalComments}
                onChange={(e) => setApprovalComments(e.target.value)}
                className="w-full border border-slate-200 rounded-lg p-2 bg-slate-50 focus:bg-white text-xs"
              />
            </div>

            <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedReqForApproval(null)}
                className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleApproveRequisition}
                className={`px-5 py-2 text-white rounded-lg font-semibold shadow-xs disabled:opacity-50 ${
                  approvalAction === 'APPROVED' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {isSubmitting ? 'Processing...' : `Confirm ${approvalAction === 'APPROVED' ? 'Approval' : 'Rejection'}`}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* DETAIL MODAL */}
      <Modal
        isOpen={!!selectedReqDetail}
        onClose={() => setSelectedReqDetail(null)}
        title={`Requisition Details: ${selectedReqDetail?.requisitionNumber}`}
        maxWidth="2xl"
      >
        {selectedReqDetail && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <span className="text-base font-bold text-slate-900">{selectedReqDetail.designationName}</span>
                <span className="block text-slate-500">{selectedReqDetail.positionTitle}</span>
              </div>
              <div>{getStatusBadge(selectedReqDetail.status)}</div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200">
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Department</span>
                <span className="font-semibold text-slate-800">{selectedReqDetail.departmentName}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Location</span>
                <span className="font-semibold text-slate-800">{selectedReqDetail.locationName}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Headcount</span>
                <span className="font-semibold text-slate-800">{selectedReqDetail.requiredHeadcount} ({selectedReqDetail.requisitionType})</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Target Date</span>
                <span className="font-semibold text-slate-800">{formatDate(selectedReqDetail.targetJoiningDate)}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Salary Range</span>
                <span className="font-semibold text-slate-800">
                  {selectedReqDetail.minSalary ? `PKR ${Number(selectedReqDetail.minSalary).toLocaleString()}` : '-'}
                  {selectedReqDetail.maxSalary ? ` - ${Number(selectedReqDetail.maxSalary).toLocaleString()}` : ''}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Requested By</span>
                <span className="font-semibold text-slate-800">{selectedReqDetail.requestedByName || 'Requester'}</span>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="font-bold text-slate-800">Business Justification</h4>
              <p className="p-3 bg-slate-50 rounded-lg text-slate-700 leading-relaxed border border-slate-200">
                {selectedReqDetail.justificationReason}
              </p>
            </div>

            {(selectedReqDetail.requiredQualification || selectedReqDetail.requiredExperience || selectedReqDetail.requiredSkills) && (
              <div className="space-y-2">
                <h4 className="font-bold text-slate-800">Job Specifications</h4>
                <div className="space-y-1.5 p-3 bg-slate-50 rounded-lg text-slate-700 border border-slate-200">
                  {selectedReqDetail.requiredQualification && (
                    <div><span className="font-semibold">Qualification:</span> {selectedReqDetail.requiredQualification}</div>
                  )}
                  {selectedReqDetail.requiredExperience && (
                    <div><span className="font-semibold">Experience:</span> {selectedReqDetail.requiredExperience}</div>
                  )}
                  {selectedReqDetail.requiredSkills && (
                    <div><span className="font-semibold">Key Skills:</span> {selectedReqDetail.requiredSkills}</div>
                  )}
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedReqDetail(null)}
                className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
