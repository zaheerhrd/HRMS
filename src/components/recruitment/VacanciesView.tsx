import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { Vacancy, VacancyStatus } from '../../types/recruitment.ts';
import {
  Briefcase,
  Plus,
  Search,
  CheckCircle,
  Clock,
  Building2,
  Calendar,
  Users,
  AlertCircle,
  Filter,
  FileText,
  ExternalLink,
  Layers,
  ArrowRight,
  TrendingUp,
  CheckCircle2,
  X,
} from 'lucide-react';
import { Modal } from '../common/Modal.tsx';

interface Props {
  onNavigateToApplications?: (vacancyId?: string) => void;
  onNavigateToCandidates?: () => void;
}

export const VacanciesView: React.FC<Props> = ({ onNavigateToApplications }) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId, companies } = useCompany();

  const [vacanciesList, setVacanciesList] = useState<Vacancy[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  // Aux masters
  const [positions, setPositions] = useState<any[]>([]);
  const [designations, setDesignations] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [locations, setLocations] = useState<any[]>([]);
  const [sections, setSections] = useState<any[]>([]);
  const [grades, setGrades] = useState<any[]>([]);
  const [jobDescriptions, setJobDescriptions] = useState<any[]>([]);
  const [requisitions, setRequisitions] = useState<any[]>([]);

  // Filter & Search
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Modal states
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [selectedVacancyDetail, setSelectedVacancyDetail] = useState<Vacancy | null>(null);
  const [confirmClosePendingVac, setConfirmClosePendingVac] = useState<Vacancy | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  // Create form state
  const [formData, setFormData] = useState({
    requisitionId: '',
    companyId: '',
    locationId: '',
    departmentId: '',
    sectionId: '',
    positionId: '',
    designationId: '',
    gradeId: '',
    jdId: '',
    vacancyTitle: '',
    approvedHeadcount: 1,
    targetClosureDate: new Date(Date.now() + 45 * 86400000).toISOString().split('T')[0],
    postingChannels: ['Careers Portal', 'LinkedIn', 'Internal Job Board'],
    status: 'OPEN' as VacancyStatus,
  });

  const fetchVacancies = async () => {
    try {
      setLoading(true);
      setError(null);
      const q = selectedCompanyId ? `?companyId=${selectedCompanyId}` : '';
      const res = await authFetch(`/api/recruitment/vacancies${q}`);
      if (res.ok) {
        const data = await res.json();
        setVacanciesList(data);
      } else {
        const err = await res.json();
        setError(err.error || 'Failed to load vacancies');
      }
    } catch (e: any) {
      setError(e.message || 'Error fetching vacancies');
    } finally {
      setLoading(false);
    }
  };

  const fetchAuxMasters = async () => {
    try {
      const q = selectedCompanyId ? `?companyId=${selectedCompanyId}` : '';
      const [posRes, desRes, depRes, locRes, secRes, grdRes, jdRes, reqRes] = await Promise.all([
        authFetch(`/api/positions${q}`),
        authFetch(`/api/designations`),
        authFetch(`/api/departments${q}`),
        authFetch(`/api/locations${q}`),
        authFetch(`/api/sections${q}`),
        authFetch(`/api/grades`),
        authFetch(`/api/recruitment/job-descriptions${q}`),
        authFetch(`/api/recruitment/requisitions${selectedCompanyId ? `?companyId=${selectedCompanyId}&status=APPROVED` : '?status=APPROVED'}`),
      ]);

      if (posRes.ok) setPositions(await posRes.json());
      if (desRes.ok) setDesignations(await desRes.json());
      if (depRes.ok) setDepartments(await depRes.json());
      if (locRes.ok) setLocations(await locRes.json());
      if (secRes.ok) setSections(await secRes.json());
      if (grdRes.ok) setGrades(await grdRes.json());
      if (jdRes.ok) setJobDescriptions(await jdRes.json());
      if (reqRes.ok) setRequisitions(await reqRes.json());
    } catch (e) {
      console.error('Error fetching vacancy masters:', e);
    }
  };

  useEffect(() => {
    fetchVacancies();
    fetchAuxMasters();
  }, [selectedCompanyId]);

  useEffect(() => {
    if (selectedCompanyId) {
      setFormData((prev) => ({ ...prev, companyId: selectedCompanyId }));
    } else if (companies.length > 0) {
      setFormData((prev) => ({ ...prev, companyId: companies[0].id }));
    }
  }, [selectedCompanyId, companies]);

  // Sync position selection with designation, department, and location
  const handlePositionChange = (posId: string) => {
    const pos = positions.find((p) => p.id === posId);
    if (pos) {
      const des = designations.find((d) => d.id === pos.designationId);
      setFormData((prev) => ({
        ...prev,
        positionId: posId,
        designationId: pos.designationId || prev.designationId,
        departmentId: pos.departmentId || prev.departmentId,
        sectionId: pos.sectionId || prev.sectionId,
        locationId: pos.locationId || prev.locationId,
        gradeId: pos.gradeId || prev.gradeId,
        vacancyTitle: des ? `${des.designationName} - ${pos.positionTitle}` : pos.positionTitle,
      }));
    } else {
      setFormData((prev) => ({ ...prev, positionId: posId }));
    }
  };

  const handleRequisitionChange = (reqId: string) => {
    const req = requisitions.find((r) => r.id === reqId);
    if (req) {
      setFormData((prev) => ({
        ...prev,
        requisitionId: reqId,
        companyId: req.companyId,
        locationId: req.locationId,
        departmentId: req.departmentId,
        sectionId: req.sectionId || '',
        positionId: req.positionId,
        designationId: req.designationId,
        gradeId: req.gradeId || '',
        approvedHeadcount: req.requiredHeadcount,
        targetClosureDate: req.targetJoiningDate,
        vacancyTitle: `${req.designationName || 'Position'} (${req.departmentName || 'Dept'})`,
      }));
    } else {
      setFormData((prev) => ({ ...prev, requisitionId: reqId }));
    }
  };

  const handleCreateVacancy = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    if (!formData.companyId || !formData.locationId || !formData.departmentId || !formData.positionId || !formData.designationId) {
      setModalError('Please fill all mandatory organizational fields.');
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await authFetch('/api/recruitment/vacancies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          postingChannels: JSON.stringify(formData.postingChannels),
        }),
      });

      if (res.ok) {
        setIsCreateModalOpen(false);
        setSuccessNotice('Vacancy published successfully.');
        setTimeout(() => setSuccessNotice(null), 5000);
        fetchVacancies();
        setFormData({
          requisitionId: '',
          companyId: selectedCompanyId || (companies[0]?.id || ''),
          locationId: '',
          departmentId: '',
          sectionId: '',
          positionId: '',
          designationId: '',
          gradeId: '',
          jdId: '',
          vacancyTitle: '',
          approvedHeadcount: 1,
          targetClosureDate: new Date(Date.now() + 45 * 86400000).toISOString().split('T')[0],
          postingChannels: ['Careers Portal', 'LinkedIn', 'Internal Job Board'],
          status: 'OPEN',
        });
      } else {
        const err = await res.json().catch(() => ({}));
        setModalError(err.error || 'Failed to create vacancy');
      }
    } catch (e: any) {
      setModalError(e.message || 'Error creating vacancy');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateVacancyStatus = async (vac: Vacancy, nextStatus: VacancyStatus) => {
    setError(null);
    setSuccessNotice(null);
    setIsUpdatingStatus(true);
    try {
      const res = await authFetch(`/api/recruitment/vacancies/${vac.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setSuccessNotice(`Vacancy ${vac.vacancyCode} status updated to ${nextStatus}.`);
        setTimeout(() => setSuccessNotice(null), 5000);
        setSelectedVacancyDetail((prev) => (prev && prev.id === vac.id ? { ...prev, status: nextStatus } : prev));
        await fetchVacancies();
      } else {
        setError(data.error || 'Failed to update vacancy status.');
      }
    } catch (e: any) {
      setError(e?.message || 'Error updating vacancy status.');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleClosePendingApplications = async (vac: Vacancy) => {
    setError(null);
    setSuccessNotice(null);
    setIsUpdatingStatus(true);
    try {
      const res = await authFetch(`/api/recruitment/vacancies/${vac.id}/close-pending-applications`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: `Position filled under ${vac.vacancyCode}` }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setConfirmClosePendingVac(null);
        setSelectedVacancyDetail(null);
        setSuccessNotice(data.message || `Closed remaining pending applications for ${vac.vacancyCode}.`);
        setTimeout(() => setSuccessNotice(null), 5000);
        await fetchVacancies();
      } else {
        setError(data.error || 'Failed to close pending applications.');
      }
    } catch (e: any) {
      setError(e?.message || 'Error closing pending applications.');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const toggleChannel = (channel: string) => {
    setFormData((prev) => {
      const exists = prev.postingChannels.includes(channel);
      return {
        ...prev,
        postingChannels: exists
          ? prev.postingChannels.filter((c) => c !== channel)
          : [...prev.postingChannels, channel],
      };
    });
  };

  const getStatusBadge = (vac: Pick<Vacancy, 'status' | 'isFilled' | 'availableVacancies' | 'approvedHeadcount' | 'currentFilledHeadcount'>) => {
    const available = vac.availableVacancies ?? Math.max(0, vac.approvedHeadcount - (vac.currentFilledHeadcount || 0));
    const filled = vac.isFilled || available === 0;
    switch (vac.status) {
      case 'OPEN':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap bg-emerald-100 text-emerald-800 border border-emerald-300"><CheckCircle className="w-3 h-3" /> Open</span>;
      case 'ON_HOLD':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap bg-amber-100 text-amber-800 border border-amber-300"><Clock className="w-3 h-3" /> On Hold</span>;
      case 'CLOSED':
        return filled ? (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap bg-teal-50 text-teal-800 border border-teal-300">
            <CheckCircle2 className="w-3 h-3 text-teal-600" /> Filled (Closed)
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap bg-slate-100 text-slate-800 border border-slate-300">Closed</span>
        );
      default:
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap bg-red-100 text-red-800 border border-red-300">Cancelled</span>;
    }
  };

  const filteredVacancies = vacanciesList.filter((v) => {
    const matchesSearch =
      v.vacancyCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
      v.vacancyTitle.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (v.departmentName && v.departmentName.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (v.designationName && v.designationName.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesStatus = statusFilter === 'ALL' || v.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-5">
      {/* Top Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-indigo-600" />
            <span>Position Vacancy Management</span>
          </h3>
          <p className="text-xs text-slate-500">
            Publish and track job vacancies referencing existing organizational Job Positions and authorized headcounts.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setModalError(null);
            setIsCreateModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Publish Vacancy</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search vacancies by code, title, department, designation..."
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
            <option value="ALL">All Vacancies</option>
            <option value="OPEN">Open (Active)</option>
            <option value="ON_HOLD">On Hold</option>
            <option value="CLOSED">Closed / Filled</option>
          </select>
        </div>
      </div>

      {successNotice && (
        <div role="status" className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center justify-between gap-2 font-semibold">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{successNotice}</span>
          </div>
          <button type="button" onClick={() => setSuccessNotice(null)} aria-label="Dismiss notice" className="text-emerald-600 hover:text-emerald-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={() => setError(null)} aria-label="Dismiss error" className="text-red-500 hover:text-red-700">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Data Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px] font-semibold uppercase tracking-wide">
              <tr>
                <th className="py-3 pl-4 pr-2.5 whitespace-nowrap">Vacancy Code</th>
                <th className="py-3 px-2.5">Vacancy Title & Position</th>
                <th className="py-3 px-2.5">Department & Location</th>
                <th className="py-3 px-2 text-center whitespace-nowrap">Approved HC</th>
                <th className="py-3 px-2 text-center whitespace-nowrap">Filled HC</th>
                <th className="py-3 px-2 text-center whitespace-nowrap">Available</th>
                <th className="py-3 px-2 text-center whitespace-nowrap">In Process</th>
                <th className="py-3 px-2.5 whitespace-nowrap">Target Date</th>
                <th className="py-3 px-2.5 text-center whitespace-nowrap">Status</th>
                <th className="py-3 pl-2.5 pr-4 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-slate-400">
                    Loading vacancies...
                  </td>
                </tr>
              ) : filteredVacancies.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-slate-400">
                    No vacancies found matching current criteria.
                  </td>
                </tr>
              ) : (
                filteredVacancies.map((vac) => (
                  <tr key={vac.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 pl-4 pr-2.5 font-mono font-bold text-indigo-700 whitespace-nowrap">
                      {vac.vacancyCode}
                      {vac.requisitionNumber && (
                        <div className="text-[10px] text-slate-400 font-normal whitespace-nowrap">via {vac.requisitionNumber}</div>
                      )}
                    </td>
                    <td className="py-3 px-2.5">
                      <div className="font-semibold text-slate-900">{vac.vacancyTitle}</div>
                      <div className="text-[11px] text-slate-500">
                        {vac.designationName || 'Designation'} ({vac.positionTitle || 'Position'})
                      </div>
                    </td>
                    <td className="py-3 px-2.5">
                      <div className="text-slate-800">{vac.departmentName}</div>
                      <div className="text-[11px] text-slate-400">{vac.locationName}</div>
                    </td>
                    <td className="py-3 px-2 text-center font-bold text-slate-900">
                      {vac.approvedHeadcount}
                    </td>
                    <td className="py-3 px-2 text-center font-bold text-emerald-700">
                      {vac.currentFilledHeadcount ?? 0}
                    </td>
                    <td className="py-3 px-2 text-center font-bold text-blue-700">
                      {vac.availableVacancies ?? Math.max(0, vac.approvedHeadcount - (vac.currentFilledHeadcount || 0))}
                    </td>
                    <td className="py-3 px-2 text-center">
                      <span className="inline-flex items-center gap-1 font-semibold text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                        <Users className="w-3 h-3" />
                        {vac.candidatesInProcess ?? 0}
                      </span>
                    </td>
                    <td className="py-3 px-2.5 font-mono text-slate-600 whitespace-nowrap">
                      {vac.targetClosureDate || '-'}
                    </td>
                    <td className="py-3 px-2.5 text-center">
                      {getStatusBadge(vac)}
                    </td>
                    <td className="py-3 pl-2.5 pr-4 text-right">
                      <div className="flex flex-col items-end gap-1">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedVacancyDetail(vac)}
                            className="px-2 py-1 text-[11px] font-semibold whitespace-nowrap text-slate-600 hover:text-indigo-600 hover:bg-slate-100 rounded transition-colors"
                          >
                            View
                          </button>

                          <button
                            type="button"
                            onClick={() => onNavigateToApplications && onNavigateToApplications(vac.id)}
                            className="px-2 py-1 text-[11px] font-semibold whitespace-nowrap bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded border border-indigo-200 transition-colors flex items-center gap-1"
                          >
                            <span>Candidates</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        </div>
                        {vac.status === 'CLOSED' && (vac.candidatesInProcess ?? 0) > 0 && (
                          <button
                            type="button"
                            onClick={() => setConfirmClosePendingVac(vac)}
                            title="Close remaining in-process applications for this filled vacancy"
                            className="px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap bg-amber-50 hover:bg-amber-100 text-amber-800 rounded border border-amber-200 transition-colors"
                          >
                            Close Pending ({vac.candidatesInProcess})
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

      {/* CREATE VACANCY MODAL */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Publish Position Vacancy"
        maxWidth="3xl"
      >
        <form onSubmit={handleCreateVacancy} className="space-y-4 text-xs">
          {modalError && (
            <div role="alert" className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 flex items-center gap-2 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{modalError}</span>
            </div>
          )}
          <div className="p-3 bg-emerald-50/60 border border-emerald-100 rounded-lg text-emerald-900 leading-relaxed text-[11px]">
            Vacancies strictly reuse your existing Job Position master structure.
            You can also link directly to an approved Manpower Requisition to import position parameters automatically.
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {requisitions.length > 0 && (
              <div className="md:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">
                  Link to Approved Manpower Requisition (Optional)
                </label>
                <select
                  value={formData.requisitionId}
                  onChange={(e) => handleRequisitionChange(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white focus:ring-1 focus:ring-indigo-500 font-mono"
                >
                  <option value="">None (Direct Vacancy Creation)</option>
                  {requisitions.map((req) => (
                    <option key={req.id} value={req.id}>
                      {req.requisitionNumber} - {req.designationName} ({req.departmentName}) - Headcount: {req.requiredHeadcount}
                    </option>
                  ))}
                </select>
              </div>
            )}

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
              <label className="block font-semibold text-slate-700 mb-1">Job Position *</label>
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
              <label className="block font-semibold text-slate-700 mb-1">Job Description (Optional)</label>
              <select
                value={formData.jdId}
                onChange={(e) => setFormData({ ...formData, jdId: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white focus:ring-1 focus:ring-indigo-500"
              >
                <option value="">None / Attach Later</option>
                {jobDescriptions.map((jd) => (
                  <option key={jd.id} value={jd.id}>
                    {jd.jdCode} - {jd.jobTitle} (v{jd.version})
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Vacancy Title *</label>
              <input
                type="text"
                required
                placeholder="e.g. Senior Process Engineer - Plant Operations"
                value={formData.vacancyTitle}
                onChange={(e) => setFormData({ ...formData, vacancyTitle: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Approved Headcount to Fill *</label>
              <input
                type="number"
                min="1"
                required
                value={formData.approvedHeadcount}
                onChange={(e) => setFormData({ ...formData, approvedHeadcount: Number(e.target.value) })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Target Closure Date *</label>
              <input
                type="date"
                required
                value={formData.targetClosureDate}
                onChange={(e) => setFormData({ ...formData, targetClosureDate: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1.5">Posting Channels</label>
            <div className="flex flex-wrap gap-2">
              {['Careers Portal', 'LinkedIn', 'Rozee.pk', 'Newspaper / Print', 'Internal Job Board', 'Recruitment Agency'].map((ch) => {
                const isSelected = formData.postingChannels.includes(ch);
                return (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => toggleChannel(ch)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                      isSelected
                        ? 'bg-indigo-50 border-indigo-500 text-indigo-700 ring-1 ring-indigo-500'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {ch}
                  </button>
                );
              })}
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
              {isSubmitting ? 'Publishing...' : 'Publish Vacancy'}
            </button>
          </div>
        </form>
      </Modal>

      {/* DETAIL MODAL */}
      <Modal
        isOpen={!!selectedVacancyDetail}
        onClose={() => setSelectedVacancyDetail(null)}
        title={`Vacancy Details: ${selectedVacancyDetail?.vacancyCode}`}
        maxWidth="2xl"
      >
        {selectedVacancyDetail && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <span className="text-base font-bold text-slate-900">{selectedVacancyDetail.vacancyTitle}</span>
                <span className="block text-slate-500">
                  {selectedVacancyDetail.designationName} • {selectedVacancyDetail.positionTitle}
                </span>
              </div>
              <div>{getStatusBadge(selectedVacancyDetail)}</div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200 text-center">
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Approved HC</span>
                <span className="text-lg font-bold text-slate-900">{selectedVacancyDetail.approvedHeadcount}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Filled HC</span>
                <span className="text-lg font-bold text-emerald-700">{selectedVacancyDetail.currentFilledHeadcount ?? 0}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Available</span>
                <span className="text-lg font-bold text-blue-700">
                  {selectedVacancyDetail.availableVacancies ?? Math.max(0, selectedVacancyDetail.approvedHeadcount - (selectedVacancyDetail.currentFilledHeadcount || 0))}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">In Pipeline</span>
                <span className="text-lg font-bold text-purple-700">{selectedVacancyDetail.candidatesInProcess ?? 0}</span>
              </div>
            </div>

            {selectedVacancyDetail.status === 'CLOSED' && (selectedVacancyDetail.candidatesInProcess ?? 0) > 0 && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span>
                  This vacancy is filled &amp; closed, but <strong>{selectedVacancyDetail.candidatesInProcess}</strong> other applicant{(selectedVacancyDetail.candidatesInProcess ?? 0) === 1 ? ' is' : 's are'} still marked in process.
                </span>
                <button
                  type="button"
                  disabled={isUpdatingStatus}
                  onClick={() => setConfirmClosePendingVac(selectedVacancyDetail)}
                  className="px-2.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-md font-semibold shrink-0 disabled:opacity-50"
                >
                  Close Pending Apps
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 p-3 bg-white rounded-lg border border-slate-200">
              <div>
                <span className="text-slate-500 block">Department:</span>
                <span className="font-semibold text-slate-900">{selectedVacancyDetail.departmentName}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Location:</span>
                <span className="font-semibold text-slate-900">{selectedVacancyDetail.locationName}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Published Date:</span>
                <span className="font-mono text-slate-900">{selectedVacancyDetail.publishedDate}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Target Closure:</span>
                <span className="font-mono text-slate-900">{selectedVacancyDetail.targetClosureDate || 'Not specified'}</span>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 flex flex-wrap justify-between items-center gap-2">
              <div className="flex items-center gap-2">
                {selectedVacancyDetail.status === 'OPEN' && (
                  <>
                    <button
                      type="button"
                      disabled={isUpdatingStatus}
                      onClick={() => handleUpdateVacancyStatus(selectedVacancyDetail, 'ON_HOLD')}
                      className="px-3 py-1.5 border border-amber-300 bg-amber-50 text-amber-800 rounded-lg hover:bg-amber-100 font-semibold disabled:opacity-50"
                    >
                      Put On Hold
                    </button>
                    <button
                      type="button"
                      disabled={isUpdatingStatus}
                      onClick={() => handleUpdateVacancyStatus(selectedVacancyDetail, 'CLOSED')}
                      className="px-3 py-1.5 border border-slate-300 bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200 font-semibold disabled:opacity-50"
                    >
                      Close Vacancy
                    </button>
                  </>
                )}
                {selectedVacancyDetail.status === 'ON_HOLD' && (
                  <button
                    type="button"
                    disabled={isUpdatingStatus}
                    onClick={() => handleUpdateVacancyStatus(selectedVacancyDetail, 'OPEN')}
                    className="px-3 py-1.5 border border-emerald-300 bg-emerald-50 text-emerald-700 rounded-lg hover:bg-emerald-100 font-semibold disabled:opacity-50"
                  >
                    Resume Open
                  </button>
                )}
                {selectedVacancyDetail.status === 'CLOSED' &&
                  (selectedVacancyDetail.availableVacancies ?? Math.max(0, selectedVacancyDetail.approvedHeadcount - (selectedVacancyDetail.currentFilledHeadcount || 0))) > 0 && (
                    <button
                      type="button"
                      disabled={isUpdatingStatus}
                      onClick={() => handleUpdateVacancyStatus(selectedVacancyDetail, 'OPEN')}
                      className="px-3 py-1.5 border border-emerald-300 bg-emerald-50 text-emerald-700 rounded-lg hover:bg-emerald-100 font-semibold disabled:opacity-50"
                    >
                      Reopen Vacancy
                    </button>
                  )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedVacancyDetail(null)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-semibold"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const vacId = selectedVacancyDetail.id;
                    setSelectedVacancyDetail(null);
                    if (onNavigateToApplications) onNavigateToApplications(vacId);
                  }}
                  className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-semibold shadow-xs"
                >
                  View Applications
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* CONFIRM CLOSE PENDING APPLICATIONS MODAL */}
      <Modal
        isOpen={!!confirmClosePendingVac}
        onClose={() => setConfirmClosePendingVac(null)}
        title={`Close Remaining Pipeline Applications`}
        maxWidth="md"
      >
        {confirmClosePendingVac && (
          <div className="space-y-4 text-xs">
            <p className="text-slate-600 leading-relaxed">
              Vacancy <span className="font-mono font-bold text-indigo-700">{confirmClosePendingVac.vacancyCode}</span> ({confirmClosePendingVac.vacancyTitle}) has reached its approved headcount.
            </p>
            <p className="text-slate-600 leading-relaxed">
              Do you want to mark the remaining <strong>{confirmClosePendingVac.candidatesInProcess ?? 0}</strong> in-process application{(confirmClosePendingVac.candidatesInProcess ?? 0) === 1 ? '' : 's'} as <strong>Withdrawn (Position Filled)</strong> and withdraw any unaccepted offers so candidates become available for other openings?
            </p>
            <div className="pt-2 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                disabled={isUpdatingStatus}
                onClick={() => setConfirmClosePendingVac(null)}
                className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-semibold"
              >
                Keep Open
              </button>
              <button
                type="button"
                disabled={isUpdatingStatus}
                onClick={() => handleClosePendingApplications(confirmClosePendingVac)}
                className="px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 font-semibold shadow-xs disabled:opacity-50"
              >
                {isUpdatingStatus ? 'Closing...' : 'Confirm & Close Pending'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
