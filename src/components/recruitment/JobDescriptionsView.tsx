import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { JobDescription } from '../../types/recruitment.ts';
import {
  FileCheck2,
  Plus,
  Search,
  Building2,
  AlertCircle,
  Eye,
  Copy,
  Pencil,
  Trash2,
  Filter,
  CheckCircle,
  Users,
  UserPlus,
  UserCheck,
  Calendar,
  Briefcase,
  HelpCircle,
  Info,
} from 'lucide-react';
import { Modal } from '../common/Modal.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';
import { isEmployeeProfileLocked } from '../../utils/employeeProfileLock.ts';

export const JobDescriptionsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompanyId, companies } = useCompany();

  const [jds, setJds] = useState<JobDescription[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Aux masters
  const [positions, setPositions] = useState<any[]>([]);
  const [designations, setDesignations] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);

  // Search & filter
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCompanyId, setFilterCompanyId] = useState<string>(selectedCompanyId || 'ALL');

  // Modals
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingJdId, setEditingJdId] = useState<string | null>(null);
  const [selectedJdDetail, setSelectedJdDetail] = useState<JobDescription | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Assigned Staff Modal State
  const [isStaffModalOpen, setIsStaffModalOpen] = useState(false);
  const [staffModalJd, setStaffModalJd] = useState<JobDescription | null>(null);
  const [assignedStaffList, setAssignedStaffList] = useState<any[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(false);
  const [staffError, setStaffError] = useState<string | null>(null);
  const [staffSuccessMsg, setStaffSuccessMsg] = useState<string | null>(null);
  const [staffSearchTerm, setStaffSearchTerm] = useState('');

  // Quick Assign form state
  const [allEmployees, setAllEmployees] = useState<any[]>([]);
  const [selectedEmpToAssign, setSelectedEmpToAssign] = useState('');
  const [assignEffectiveDate, setAssignEffectiveDate] = useState(new Date().toISOString().split('T')[0]);
  const [assignNotes, setAssignNotes] = useState('');
  const [isAssigning, setIsAssigning] = useState(false);

  // Form state (used for Create, New Version, and Edit)
  const [formData, setFormData] = useState({
    companyId: '',
    positionId: '',
    designationId: '',
    departmentId: '',
    jdCode: '',
    jobTitle: '',
    jobPurpose: '',
    keyResponsibilities: '',
    keyPerformanceIndicators: '',
    requiredQualification: '',
    requiredExperience: '',
    requiredSkills: '',
    behavioralCompetencies: '',
    workingConditions: '',
    version: '1.0',
    status: 'ACTIVE' as 'ACTIVE' | 'INACTIVE',
  });

  const fetchJds = async (targetCompanyId?: string) => {
    try {
      setLoading(true);
      setError(null);
      const companyScope = targetCompanyId !== undefined ? targetCompanyId : filterCompanyId;
      const q = companyScope && companyScope !== 'ALL' ? `?companyId=${companyScope}` : '';
      const res = await authFetch(`/api/recruitment/job-descriptions${q}`);
      if (res.ok) {
        const data = await res.json();
        setJds(data);
      } else {
        const err = await res.json();
        setError(err.error || 'Failed to load job descriptions');
      }
    } catch (e: any) {
      setError(e.message || 'Error fetching job descriptions');
    } finally {
      setLoading(false);
    }
  };

  const fetchAuxMasters = async (compScope?: string) => {
    try {
      const scope = compScope !== undefined ? compScope : filterCompanyId;
      const q = scope && scope !== 'ALL' ? `?companyId=${scope}` : '';
      const [pRes, desRes, depRes] = await Promise.all([
        authFetch(`/api/positions${q}`),
        authFetch(`/api/designations`),
        authFetch(`/api/departments${q}`),
      ]);
      if (pRes.ok) setPositions(await pRes.json());
      if (desRes.ok) setDesignations(await desRes.json());
      if (depRes.ok) setDepartments(await depRes.json());
    } catch (e) {
      console.error('Error fetching masters for JD:', e);
    }
  };

  useEffect(() => {
    if (selectedCompanyId) {
      setFilterCompanyId(selectedCompanyId);
      fetchJds(selectedCompanyId);
      fetchAuxMasters(selectedCompanyId);
    } else {
      fetchJds('ALL');
      fetchAuxMasters('ALL');
    }
  }, [selectedCompanyId]);

  useEffect(() => {
    if (selectedCompanyId) {
      setFormData((prev) => ({ ...prev, companyId: selectedCompanyId }));
    } else if (companies.length > 0) {
      setFormData((prev) => ({ ...prev, companyId: companies[0].id }));
    }
  }, [selectedCompanyId, companies]);

  const handlePositionChange = (posId: string) => {
    const pos = positions.find((p) => p.id === posId);
    if (pos) {
      const des = designations.find((d) => d.id === pos.designationId);
      setFormData((prev) => ({
        ...prev,
        positionId: posId,
        designationId: pos.designationId || prev.designationId,
        departmentId: pos.departmentId || prev.departmentId,
        jobTitle: des ? des.designationName : pos.positionTitle,
      }));
    } else {
      setFormData((prev) => ({ ...prev, positionId: posId }));
    }
  };

  const handleCreateJd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.companyId || !formData.designationId || !formData.departmentId || !formData.jobTitle) {
      alert('Please fill all required organizational fields');
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await authFetch('/api/recruitment/job-descriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      if (res.ok) {
        const savedCompanyId = formData.companyId;
        setIsCreateModalOpen(false);
        setSuccessMsg(`Job Description "${formData.jdCode} - ${formData.jobTitle}" created successfully!`);
        setTimeout(() => setSuccessMsg(null), 4000);

        if (filterCompanyId !== 'ALL' && filterCompanyId !== savedCompanyId) {
          setFilterCompanyId(savedCompanyId);
          fetchJds(savedCompanyId);
        } else {
          fetchJds(filterCompanyId);
        }

        setFormData({
          companyId: selectedCompanyId || (companies[0]?.id || ''),
          positionId: '',
          designationId: '',
          departmentId: '',
          jdCode: '',
          jobTitle: '',
          jobPurpose: '',
          keyResponsibilities: '',
          keyPerformanceIndicators: '',
          requiredQualification: '',
          requiredExperience: '',
          requiredSkills: '',
          behavioralCompetencies: '',
          workingConditions: '',
          version: '1.0',
          status: 'ACTIVE',
        });
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to save Job Description');
      }
    } catch (e: any) {
      alert(e.message || 'Error saving Job Description');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenEdit = (jd: JobDescription) => {
    setEditingJdId(jd.id);
    setFormData({
      companyId: jd.companyId,
      positionId: jd.positionId || '',
      designationId: jd.designationId,
      departmentId: jd.departmentId,
      jdCode: jd.jdCode,
      jobTitle: jd.jobTitle,
      jobPurpose: jd.jobPurpose,
      keyResponsibilities: jd.keyResponsibilities,
      keyPerformanceIndicators: jd.keyPerformanceIndicators || '',
      requiredQualification: jd.requiredQualification,
      requiredExperience: jd.requiredExperience,
      requiredSkills: jd.requiredSkills,
      behavioralCompetencies: jd.behavioralCompetencies || '',
      workingConditions: jd.workingConditions || '',
      version: jd.version,
      status: jd.status,
    });
    setIsEditModalOpen(true);
  };

  const handleUpdateJd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingJdId) return;

    try {
      setIsSubmitting(true);
      const res = await authFetch(`/api/recruitment/job-descriptions/${editingJdId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      if (res.ok) {
        setIsEditModalOpen(false);
        setEditingJdId(null);
        setSuccessMsg(`Job Description "${formData.jdCode}" updated successfully!`);
        setTimeout(() => setSuccessMsg(null), 4000);
        fetchJds(filterCompanyId);
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to update Job Description');
      }
    } catch (e: any) {
      alert(e.message || 'Error updating Job Description');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteJd = async (id: string, code: string, title: string) => {
    if (!window.confirm(`Are you sure you want to delete Job Description "${code}: ${title}"?\n\nThis will permanently remove this record.`)) {
      return;
    }

    try {
      const res = await authFetch(`/api/recruitment/job-descriptions/${id}`, {
        method: 'DELETE',
      });

      if (res.ok) {
        setSuccessMsg(`Job Description "${code}" deleted successfully.`);
        setTimeout(() => setSuccessMsg(null), 4000);
        fetchJds(filterCompanyId);
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to delete Job Description');
      }
    } catch (e: any) {
      alert(e.message || 'Error deleting Job Description');
    }
  };

  // Open Assigned Staff Modal
  const handleOpenAssignedStaff = async (jd: JobDescription) => {
    setStaffModalJd(jd);
    setIsStaffModalOpen(true);
    setStaffError(null);
    setStaffSuccessMsg(null);
    setSelectedEmpToAssign('');
    setAssignNotes('');
    setLoadingStaff(true);

    try {
      // 1. Fetch assigned staff for this JD
      const res = await authFetch(`/api/recruitment/job-descriptions/${jd.id}/employees`);
      if (res.ok) {
        const data = await res.json();
        setAssignedStaffList(data.assignedStaff || []);
      } else {
        setStaffError('Failed to fetch assigned staff list');
      }

      // 2. Fetch all employees for quick assign dropdown if not already loaded
      if (allEmployees.length === 0) {
        const empRes = await authFetch('/api/employees?format=array');
        if (empRes.ok) {
          const empData = await empRes.json();
          const list = Array.isArray(empData) ? empData : empData.employees || [];
          setAllEmployees(list);
        }
      }
    } catch (e: any) {
      setStaffError(e.message || 'Error loading staff');
    } finally {
      setLoadingStaff(false);
    }
  };

  // Quick Assign Employee to this JD
  const handleQuickAssignEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffModalJd || !selectedEmpToAssign) return;

    try {
      setIsAssigning(true);
      setStaffError(null);
      setStaffSuccessMsg(null);

      const res = await authFetch(`/api/recruitment/job-descriptions/${staffModalJd.id}/assign-employee`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId: selectedEmpToAssign,
          effectiveFrom: assignEffectiveDate,
          notes: assignNotes,
        }),
      });

      if (res.ok) {
        const result = await res.json();
        setStaffSuccessMsg(result.message || 'Employee linked successfully!');
        setSelectedEmpToAssign('');
        setAssignNotes('');

        // Reload assigned staff list
        const reloadRes = await authFetch(`/api/recruitment/job-descriptions/${staffModalJd.id}/employees`);
        if (reloadRes.ok) {
          const reloadData = await reloadRes.json();
          setAssignedStaffList(reloadData.assignedStaff || []);
        }
      } else {
        const err = await res.json();
        setStaffError(err.error || 'Failed to assign employee to this role');
      }
    } catch (e: any) {
      setStaffError(e.message || 'Error assigning employee');
    } finally {
      setIsAssigning(false);
    }
  };

  // Create new version from existing JD
  const handleCreateNewVersion = (sourceJd: JobDescription) => {
    const currentVer = parseFloat(sourceJd.version) || 1.0;
    const nextVer = (currentVer + 0.1).toFixed(1);

    setFormData({
      companyId: sourceJd.companyId,
      positionId: sourceJd.positionId || '',
      designationId: sourceJd.designationId,
      departmentId: sourceJd.departmentId,
      jdCode: sourceJd.jdCode,
      jobTitle: sourceJd.jobTitle,
      jobPurpose: sourceJd.jobPurpose,
      keyResponsibilities: sourceJd.keyResponsibilities,
      keyPerformanceIndicators: sourceJd.keyPerformanceIndicators || '',
      requiredQualification: sourceJd.requiredQualification,
      requiredExperience: sourceJd.requiredExperience,
      requiredSkills: sourceJd.requiredSkills,
      behavioralCompetencies: sourceJd.behavioralCompetencies || '',
      workingConditions: sourceJd.workingConditions || '',
      version: nextVer,
      status: 'ACTIVE',
    });
    setIsCreateModalOpen(true);
  };

  const filteredJds = jds.filter((jd) => {
    return (
      jd.jdCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
      jd.jobTitle.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (jd.departmentName && jd.departmentName.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (jd.designationName && jd.designationName.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (jd.companyName && jd.companyName.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (jd.companyCode && jd.companyCode.toLowerCase().includes(searchTerm.toLowerCase()))
    );
  });

  const filteredAssignedStaff = assignedStaffList.filter((emp) => {
    return (
      emp.employeeId.toLowerCase().includes(staffSearchTerm.toLowerCase()) ||
      emp.fullName.toLowerCase().includes(staffSearchTerm.toLowerCase()) ||
      (emp.departmentName && emp.departmentName.toLowerCase().includes(staffSearchTerm.toLowerCase())) ||
      (emp.companyName && emp.companyName.toLowerCase().includes(staffSearchTerm.toLowerCase()))
    );
  });

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <FileCheck2 className="w-5 h-5 text-indigo-600" />
            <span>Job Descriptions & Profiles</span>
          </h3>
          <p className="text-xs text-slate-500">
            Define standardized Job Purpose, Responsibilities, KRAs/KPIs, and Competency profiles with role-based employee linking.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            const nextCode = `JD-${String(jds.length + 1).padStart(3, '0')}`;
            setFormData((prev) => ({
              ...prev,
              jdCode: nextCode,
              companyId: filterCompanyId !== 'ALL' ? filterCompanyId : (selectedCompanyId || companies[0]?.id || ''),
            }));
            setIsCreateModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>New Job Description</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col md:flex-row items-stretch md:items-center gap-3">
        {/* Search */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search Job Descriptions by code, title, designation, department, company..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-indigo-500 focus:bg-white"
          />
        </div>

        {/* Company Scope Selector */}
        <div className="flex items-center gap-2 self-start md:self-auto">
          <span className="text-xs font-medium text-slate-500 flex items-center gap-1">
            <Building2 className="w-3.5 h-3.5 text-slate-400" />
            Company:
          </span>
          <select
            value={filterCompanyId}
            onChange={(e) => {
              const val = e.target.value;
              setFilterCompanyId(val);
              fetchJds(val);
              fetchAuxMasters(val);
            }}
            className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-semibold text-slate-700 focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
          >
            <option value="ALL">🏢 All Companies ({jds.length})</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.companyCode ? `${c.companyCode} - ${c.companyName}` : c.companyName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {successMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2 transition-all">
          <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-medium">{successMsg}</span>
        </div>
      )}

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
                <th className="py-3 px-4">JD Code</th>
                <th className="py-3 px-4">Company</th>
                <th className="py-3 px-4">Job Title & Designation</th>
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4 text-center">Version</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4">Last Updated</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    Loading Job Descriptions...
                  </td>
                </tr>
              ) : filteredJds.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    <div className="space-y-1">
                      <p className="font-semibold text-slate-600">No Job Descriptions found.</p>
                      <p className="text-[11px] text-slate-400">
                        {filterCompanyId !== 'ALL'
                          ? 'Try selecting "All Companies" in the filter above to view job descriptions across all group entities.'
                          : 'Click "New Job Description" above to define your first job description.'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredJds.map((jd) => (
                  <tr key={jd.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-indigo-700">
                      {jd.jdCode}
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200" title={jd.companyName}>
                        <Building2 className="w-3 h-3 text-indigo-500" />
                        {jd.companyCode || jd.companyName || 'N/A'}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{jd.jobTitle}</div>
                      <div className="text-[11px] text-slate-500">{jd.designationName || 'Designation'}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-800">
                      {jd.departmentName}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="inline-flex items-center gap-1 font-mono font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[11px]">
                        v{jd.version}
                        {jd.isCurrent && (
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" title="Current Version" />
                        )}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold ${
                        jd.status === 'ACTIVE'
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : 'bg-slate-100 text-slate-700 border border-slate-300'
                      }`}>
                        {formatStatusLabel(jd.status)}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-500 text-[11px]">
                      {formatDate(jd.updatedAt)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedJdDetail(jd)}
                          className="px-2 py-1 text-[11px] font-semibold text-slate-600 hover:text-indigo-600 hover:bg-slate-100 rounded transition-colors flex items-center gap-1"
                          title="View Details"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenAssignedStaff(jd)}
                          className="px-2 py-1 text-[11px] font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded border border-indigo-200 transition-colors flex items-center gap-1"
                          title="View & link assigned employees to this Job Description"
                        >
                          <Users className="w-3.5 h-3.5 text-indigo-600" />
                          <span>Staff</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(jd)}
                          className="px-2 py-1 text-[11px] font-semibold text-slate-600 hover:text-amber-600 hover:bg-amber-50 rounded transition-colors flex items-center gap-1"
                          title="Edit Job Description"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCreateNewVersion(jd)}
                          className="px-2 py-1 text-[11px] font-semibold bg-slate-50 hover:bg-slate-100 text-slate-700 rounded border border-slate-200 transition-colors flex items-center gap-1"
                          title="Create new version from this JD"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>New Ver</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteJd(jd.id, jd.jdCode, jd.jobTitle)}
                          className="px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 rounded transition-colors flex items-center gap-1"
                          title="Delete Job Description"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ASSIGNED STAFF & QUICK ASSIGN MODAL */}
      <Modal
        isOpen={isStaffModalOpen}
        onClose={() => {
          setIsStaffModalOpen(false);
          setStaffModalJd(null);
        }}
        title={`Staff in Role: ${staffModalJd?.jobTitle} (${staffModalJd?.jdCode})`}
        maxWidth="4xl"
      >
        {staffModalJd && (
          <div className="space-y-4 text-xs">
            {/* Header info badge */}
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-slate-900">{staffModalJd.jobTitle}</span>
                  <span className="font-mono font-semibold text-[11px] px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                    {staffModalJd.jdCode} (v{staffModalJd.version})
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 flex items-center gap-2">
                  <span>Designation: <strong className="text-slate-700">{staffModalJd.designationName}</strong></span>
                  <span>•</span>
                  <span>Department: <strong className="text-slate-700">{staffModalJd.departmentName}</strong></span>
                  <span>•</span>
                  <span>Company: <strong className="text-slate-700">{staffModalJd.companyName}</strong></span>
                </div>
              </div>

              <div className="text-right">
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">Assigned Count</span>
                <span className="font-mono font-bold text-base text-indigo-700">
                  {assignedStaffList.length} Active {assignedStaffList.length === 1 ? 'Employee' : 'Employees'}
                </span>
              </div>
            </div>

            {/* Explanatory Linking Guide Alert */}
            <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-blue-900 text-xs flex items-start gap-2.5">
              <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <strong className="font-semibold block mb-0.5">How Employee Linking Works in HRMS:</strong>
                Job Descriptions define the official standards, KRAs, and competencies for a <strong>Designation</strong> ({staffModalJd.designationName}). Any employee in the company who holds this designation is <em>automatically governed by this Job Description</em>. You can view all linked employees below or use the form to immediately assign another employee to this role.
              </div>
            </div>

            {/* Quick Assign Form */}
            <div className="p-3.5 bg-indigo-50/50 rounded-xl border border-indigo-100 space-y-2.5">
              <div className="flex items-center gap-1.5 font-bold text-indigo-900 text-xs">
                <UserPlus className="w-4 h-4 text-indigo-600" />
                <span>Assign / Link An Employee to this Job Description Role</span>
              </div>

              <form onSubmit={handleQuickAssignEmployee} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                <div className="sm:col-span-5">
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Select Employee to Link *
                  </label>
                  <EmployeeSearchSelect
                    employees={allEmployees.filter((e) => !isEmployeeProfileLocked(e))}
                    value={selectedEmpToAssign}
                    onChange={(val) => setSelectedEmpToAssign(val)}
                    placeholder="Search employee by ID or name..."
                    emptyLabel="-- Choose Employee --"
                    size="sm"
                    required
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Effective From *
                  </label>
                  <input
                    type="date"
                    required
                    value={assignEffectiveDate}
                    onChange={(e) => setAssignEffectiveDate(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-xs font-mono text-slate-800"
                  />
                </div>

                <div className="sm:col-span-4 flex gap-2">
                  <button
                    type="submit"
                    disabled={isAssigning || !selectedEmpToAssign}
                    className="w-full py-1.5 px-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold rounded-lg shadow-xs transition-colors flex items-center justify-center gap-1.5"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>{isAssigning ? 'Assigning...' : 'Assign to Role'}</span>
                  </button>
                </div>
              </form>

              {staffSuccessMsg && (
                <div className="p-2 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 font-medium text-[11px] flex items-center gap-1.5">
                  <CheckCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>{staffSuccessMsg}</span>
                </div>
              )}

              {staffError && (
                <div className="p-2 bg-red-50 border border-red-200 rounded-lg text-red-700 font-medium text-[11px] flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                  <span>{staffError}</span>
                </div>
              )}
            </div>

            {/* Search filter for staff list */}
            <div className="flex items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Filter assigned staff by name, employee code, department, company..."
                  value={staffSearchTerm}
                  onChange={(e) => setStaffSearchTerm(e.target.value)}
                  className="w-full pl-8 pr-3 py-1 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white"
                />
              </div>
              <span className="text-[11px] font-semibold text-slate-500">
                Showing {filteredAssignedStaff.length} of {assignedStaffList.length}
              </span>
            </div>

            {/* Staff Table */}
            <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="py-2.5 px-3">Emp ID</th>
                    <th className="py-2.5 px-3">Full Name</th>
                    <th className="py-2.5 px-3">Company</th>
                    <th className="py-2.5 px-3">Department</th>
                    <th className="py-2.5 px-3">Plant / Location</th>
                    <th className="py-2.5 px-3 text-center">Status</th>
                    <th className="py-2.5 px-3">Joining Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {loadingStaff ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-slate-400">
                        Loading assigned employees...
                      </td>
                    </tr>
                  ) : filteredAssignedStaff.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-slate-400">
                        <div className="space-y-1">
                          <p className="font-semibold text-slate-600">No active employees found with this designation.</p>
                          <p className="text-[11px] text-slate-400">
                            Use the quick assign tool above or go to Personnel Management to assign an employee to this role.
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredAssignedStaff.map((emp) => (
                      <tr key={emp.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-2.5 px-3 font-mono font-bold text-indigo-700">
                          {emp.employeeId}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900">
                          {emp.fullName}
                          {emp.officialEmail && (
                            <div className="text-[10px] text-slate-400 font-normal">{emp.officialEmail}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                            {emp.companyCode || emp.companyName}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">
                          {emp.departmentName || 'N/A'}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">
                          {emp.locationName || 'Main Plant'}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            emp.employmentStatus === 'ACTIVE' || emp.employmentStatus === 'CONFIRMED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}>
                            {emp.employmentStatus || 'ACTIVE'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-500 text-[11px]">
                          {emp.joiningDate ? formatDate(emp.joiningDate) : 'N/A'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="pt-3 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setIsStaffModalOpen(false);
                  setStaffModalJd(null);
                }}
                className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* CREATE MODAL */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Job Description Specification"
        maxWidth="3xl"
      >
        <form onSubmit={handleCreateJd} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Company *</label>
              <select
                required
                value={formData.companyId}
                onChange={(e) => setFormData({ ...formData, companyId: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              >
                <option value="">Select Company</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>{c.companyName} ({c.companyCode || 'COMP'})</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Position (Optional)</label>
              <select
                value={formData.positionId}
                onChange={(e) => handlePositionChange(e.target.value)}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              >
                <option value="">None / General Profile</option>
                {positions.map((p) => (
                  <option key={p.id} value={p.id}>{p.positionTitle} ({p.positionCode})</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Designation *</label>
              <select
                required
                value={formData.designationId}
                onChange={(e) => setFormData({ ...formData, designationId: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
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
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              >
                <option value="">Select Department</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.departmentName}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">JD Code *</label>
              <input
                type="text"
                required
                placeholder="e.g. JD-001"
                value={formData.jdCode}
                onChange={(e) => setFormData({ ...formData, jdCode: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Version *</label>
              <input
                type="text"
                required
                placeholder="e.g. 1.0"
                value={formData.version}
                onChange={(e) => setFormData({ ...formData, version: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Job Title *</label>
            <input
              type="text"
              required
              placeholder="e.g. Senior Electrical Engineer"
              value={formData.jobTitle}
              onChange={(e) => setFormData({ ...formData, jobTitle: e.target.value })}
              className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Job Purpose *</label>
            <textarea
              required
              rows={2}
              placeholder="Primary strategic objective and business purpose of this position..."
              value={formData.jobPurpose}
              onChange={(e) => setFormData({ ...formData, jobPurpose: e.target.value })}
              className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white text-xs"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Key Responsibilities & Accountabilities *</label>
            <textarea
              required
              rows={3}
              placeholder="Detailed operational responsibilities..."
              value={formData.keyResponsibilities}
              onChange={(e) => setFormData({ ...formData, keyResponsibilities: e.target.value })}
              className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white text-xs"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Key Performance Indicators (KRAs / KPIs)</label>
            <textarea
              rows={2}
              placeholder="Measurable outcomes, SLAs, and performance metrics..."
              value={formData.keyPerformanceIndicators}
              onChange={(e) => setFormData({ ...formData, keyPerformanceIndicators: e.target.value })}
              className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white text-xs"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Required Qualification *</label>
              <textarea
                required
                rows={2}
                placeholder="Degree, discipline, and accreditations..."
                value={formData.requiredQualification}
                onChange={(e) => setFormData({ ...formData, requiredQualification: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white text-xs"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Required Experience *</label>
              <textarea
                required
                rows={2}
                placeholder="Years in industry, domain expertise..."
                value={formData.requiredExperience}
                onChange={(e) => setFormData({ ...formData, requiredExperience: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white text-xs"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Technical Skills & Competencies *</label>
              <textarea
                required
                rows={2}
                placeholder="Technical tools, platforms, frameworks..."
                value={formData.requiredSkills}
                onChange={(e) => setFormData({ ...formData, requiredSkills: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white text-xs"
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
              {isSubmitting ? 'Saving...' : 'Save Job Description'}
            </button>
          </div>
        </form>
      </Modal>

      {/* EDIT MODAL */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={() => {
          setIsEditModalOpen(false);
          setEditingJdId(null);
        }}
        title={`Edit Job Description: ${formData.jdCode}`}
        maxWidth="3xl"
      >
        <form onSubmit={handleUpdateJd} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Company *</label>
              <select
                required
                value={formData.companyId}
                onChange={(e) => setFormData({ ...formData, companyId: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              >
                <option value="">Select Company</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>{c.companyName} ({c.companyCode || 'COMP'})</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Position (Optional)</label>
              <select
                value={formData.positionId}
                onChange={(e) => handlePositionChange(e.target.value)}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              >
                <option value="">None / General Profile</option>
                {positions.map((p) => (
                  <option key={p.id} value={p.id}>{p.positionTitle} ({p.positionCode})</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Designation *</label>
              <select
                required
                value={formData.designationId}
                onChange={(e) => setFormData({ ...formData, designationId: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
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
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              >
                <option value="">Select Department</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.departmentName}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">JD Code *</label>
              <input
                type="text"
                required
                value={formData.jdCode}
                onChange={(e) => setFormData({ ...formData, jdCode: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Status *</label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="INACTIVE">INACTIVE</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Job Title *</label>
            <input
              type="text"
              required
              value={formData.jobTitle}
              onChange={(e) => setFormData({ ...formData, jobTitle: e.target.value })}
              className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Job Purpose *</label>
            <textarea
              required
              rows={2}
              value={formData.jobPurpose}
              onChange={(e) => setFormData({ ...formData, jobPurpose: e.target.value })}
              className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white text-xs"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Key Responsibilities & Accountabilities *</label>
            <textarea
              required
              rows={3}
              value={formData.keyResponsibilities}
              onChange={(e) => setFormData({ ...formData, keyResponsibilities: e.target.value })}
              className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white text-xs"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Key Performance Indicators (KRAs / KPIs)</label>
            <textarea
              rows={2}
              value={formData.keyPerformanceIndicators}
              onChange={(e) => setFormData({ ...formData, keyPerformanceIndicators: e.target.value })}
              className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white text-xs"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Required Qualification *</label>
              <textarea
                required
                rows={2}
                value={formData.requiredQualification}
                onChange={(e) => setFormData({ ...formData, requiredQualification: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white text-xs"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Required Experience *</label>
              <textarea
                required
                rows={2}
                value={formData.requiredExperience}
                onChange={(e) => setFormData({ ...formData, requiredExperience: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white text-xs"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Technical Skills & Competencies *</label>
              <textarea
                required
                rows={2}
                value={formData.requiredSkills}
                onChange={(e) => setFormData({ ...formData, requiredSkills: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white text-xs"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setIsEditModalOpen(false);
                setEditingJdId(null);
              }}
              className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-semibold shadow-xs disabled:opacity-50"
            >
              {isSubmitting ? 'Updating...' : 'Update Job Description'}
            </button>
          </div>
        </form>
      </Modal>

      {/* VIEW JD MODAL */}
      <Modal
        isOpen={!!selectedJdDetail}
        onClose={() => setSelectedJdDetail(null)}
        title={`Job Description: ${selectedJdDetail?.jobTitle} (v${selectedJdDetail?.version})`}
        maxWidth="3xl"
      >
        {selectedJdDetail && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-200 gap-2">
              <div>
                <span className="text-base font-bold text-slate-900">{selectedJdDetail.jobTitle}</span>
                <span className="block text-slate-500">
                  {selectedJdDetail.designationName} • {selectedJdDetail.departmentName}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 font-semibold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                  <Building2 className="w-3 h-3 text-indigo-500" />
                  {selectedJdDetail.companyCode || selectedJdDetail.companyName}
                </span>
                <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                  Code: {selectedJdDetail.jdCode}
                </span>
                <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                  v{selectedJdDetail.version}
                </span>
              </div>
            </div>

            <div>
              <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px] mb-1">Job Purpose</h4>
              <p className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-slate-700 leading-relaxed">
                {selectedJdDetail.jobPurpose}
              </p>
            </div>

            <div>
              <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px] mb-1">Key Responsibilities</h4>
              <p className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-slate-700 leading-relaxed whitespace-pre-line">
                {selectedJdDetail.keyResponsibilities}
              </p>
            </div>

            {selectedJdDetail.keyPerformanceIndicators && (
              <div>
                <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px] mb-1">KRAs & Performance Indicators</h4>
                <p className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-slate-700 leading-relaxed whitespace-pre-line">
                  {selectedJdDetail.keyPerformanceIndicators}
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
                <h5 className="font-bold text-slate-800">Qualification</h5>
                <p className="text-slate-600">{selectedJdDetail.requiredQualification}</p>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
                <h5 className="font-bold text-slate-800">Experience</h5>
                <p className="text-slate-600">{selectedJdDetail.requiredExperience}</p>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
                <h5 className="font-bold text-slate-800">Technical Skills</h5>
                <p className="text-slate-600">{selectedJdDetail.requiredSkills}</p>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  const target = selectedJdDetail;
                  setSelectedJdDetail(null);
                  handleOpenAssignedStaff(target);
                }}
                className="px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Users className="w-3.5 h-3.5" />
                <span>View Staff in this Role</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedJdDetail(null);
                    handleOpenEdit(selectedJdDetail);
                  }}
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-lg font-semibold flex items-center gap-1.5"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit This JD</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedJdDetail(null)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-semibold"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
