import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { Candidate, CandidateStatus, Vacancy } from '../../types/recruitment.ts';
import {
  Users,
  Plus,
  Search,
  CheckCircle,
  Clock,
  Briefcase,
  AlertCircle,
  Filter,
  Eye,
  Phone,
  Mail,
  MapPin,
  Calendar,
  Building2,
  DollarSign,
  FileText,
  UserCheck,
  Send,
  XCircle,
  ExternalLink,
} from 'lucide-react';
import { Modal } from '../common/Modal.tsx';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface Props {
  onNavigateToApplications?: (candidateId?: string) => void;
  onNavigateToPreEmployment?: (candidateId?: string) => void;
}

export const CandidatesView: React.FC<Props> = ({ onNavigateToApplications, onNavigateToPreEmployment }) => {
  const { authFetch } = useAuth();

  const [candidatesList, setCandidatesList] = useState<Candidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Aux masters
  const [sources, setSources] = useState<any[]>([]);
  const [vacancies, setVacancies] = useState<Vacancy[]>([]);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Modals
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [selectedCandidateDetail, setSelectedCandidateDetail] = useState<Candidate | null>(null);
  const [candidateProfileData, setCandidateProfileData] = useState<any | null>(null);
  const [isProfileLoading, setIsProfileLoading] = useState(false);
  const [applyVacancyCandidate, setApplyVacancyCandidate] = useState<Candidate | null>(null);
  const [selectedVacancyToApply, setSelectedVacancyToApply] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form state
  const [formData, setFormData] = useState({
    firstName: '',
    middleName: '',
    lastName: '',
    fatherName: '',
    identityNumber: '',
    dateOfBirth: '',
    gender: 'Male',
    mobile: '',
    email: '',
    city: 'Karachi',
    province: 'Sindh',
    country: 'Pakistan',
    currentEmployer: '',
    currentDesignation: '',
    currentSalary: '',
    expectedSalary: '',
    noticePeriodDays: 30,
    totalExperienceYears: '',
    relevantExperienceYears: '',
    highestQualification: 'Bachelor Degree',
    primarySkills: '',
    sourceId: '',
    candidateStatus: 'AVAILABLE' as CandidateStatus,
    remarks: '',
  });

  const fetchCandidates = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await authFetch('/api/recruitment/candidates');
      if (res.ok) {
        const data = await res.json();
        setCandidatesList(data);
      } else {
        const err = await res.json();
        setError(err.error || 'Failed to load candidates');
      }
    } catch (e: any) {
      setError(e.message || 'Error fetching candidates');
    } finally {
      setLoading(false);
    }
  };

  const fetchAuxMasters = async () => {
    try {
      const [srcRes, vacRes] = await Promise.all([
        authFetch('/api/recruitment/sources'),
        authFetch('/api/recruitment/vacancies?status=OPEN'),
      ]);
      if (srcRes.ok) setSources(await srcRes.json());
      if (vacRes.ok) setVacancies(await vacRes.json());
    } catch (e) {
      console.error('Error fetching sources/vacancies:', e);
    }
  };

  useEffect(() => {
    fetchCandidates();
    fetchAuxMasters();
  }, []);

  const handleCreateCandidate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.firstName || !formData.lastName || !formData.mobile || !formData.email) {
      alert('Please fill mandatory fields: First Name, Last Name, Mobile, and Email');
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await authFetch('/api/recruitment/candidates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      if (res.ok) {
        setIsCreateModalOpen(false);
        fetchCandidates();
        setFormData({
          firstName: '',
          middleName: '',
          lastName: '',
          fatherName: '',
          identityNumber: '',
          dateOfBirth: '',
          gender: 'Male',
          mobile: '',
          email: '',
          city: 'Karachi',
          province: 'Sindh',
          country: 'Pakistan',
          currentEmployer: '',
          currentDesignation: '',
          currentSalary: '',
          expectedSalary: '',
          noticePeriodDays: 30,
          totalExperienceYears: '',
          relevantExperienceYears: '',
          highestQualification: 'Bachelor Degree',
          primarySkills: '',
          sourceId: '',
          candidateStatus: 'AVAILABLE',
          remarks: '',
        });
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to save candidate');
      }
    } catch (e: any) {
      alert(e.message || 'Error saving candidate');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleViewCandidateProfile = async (cand: Candidate) => {
    setSelectedCandidateDetail(cand);
    try {
      setIsProfileLoading(true);
      const res = await authFetch(`/api/recruitment/candidates/${cand.id}`);
      if (res.ok) {
        const data = await res.json();
        setCandidateProfileData(data);
      }
    } catch (e) {
      console.error('Error loading candidate profile:', e);
    } finally {
      setIsProfileLoading(false);
    }
  };

  const handleApplyToVacancy = async () => {
    if (!applyVacancyCandidate || !selectedVacancyToApply) return;
    try {
      setIsSubmitting(true);
      const res = await authFetch('/api/recruitment/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          candidateId: applyVacancyCandidate.id,
          vacancyId: selectedVacancyToApply,
          sourceId: applyVacancyCandidate.sourceId || null,
          currentStage: 'NEW',
          applicationStatus: 'NEW',
          remarks: 'Applied through Talent Acquisition portal',
        }),
      });

      if (res.ok) {
        alert('Application registered successfully!');
        setApplyVacancyCandidate(null);
        setSelectedVacancyToApply('');
        fetchCandidates();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to submit application');
      }
    } catch (e: any) {
      alert(e.message || 'Error submitting application');
    } finally {
      setIsSubmitting(false);
    }
  };

  const getStatusBadge = (status: CandidateStatus) => {
    switch (status) {
      case 'AVAILABLE':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300">Available</span>;
      case 'IN_PROCESS':
      case 'SHORTLISTED':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-800 border border-blue-300">In Process</span>;
      case 'SELECTED':
      case 'OFFERED':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-100 text-purple-800 border border-purple-300">{status}</span>;
      case 'HIRED':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-teal-100 text-teal-800 border border-teal-300"><CheckCircle className="w-3 h-3" /> Hired (Staff)</span>;
      case 'REJECTED':
      case 'BLACKLISTED':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-800 border border-red-300">{status}</span>;
      default:
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-300">{status}</span>;
    }
  };

  const filteredCandidates = candidatesList.filter((c) => {
    const matchesSearch =
      c.candidateNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.fullName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.mobile.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (c.primarySkills && c.primarySkills.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (c.currentDesignation && c.currentDesignation.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesStatus = statusFilter === 'ALL' || c.candidateStatus === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Users className="w-5 h-5 text-indigo-600" />
            <span>Central Candidate Database</span>
          </h3>
          <p className="text-xs text-slate-500">
            Enterprise candidate repository. Candidates are maintained distinctly from employees until selection, verification, and formal conversion.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsCreateModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Add Candidate</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by candidate name, ID, phone, email, skills, current employer..."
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
            <option value="ALL">All Candidates</option>
            <option value="AVAILABLE">Available</option>
            <option value="IN_PROCESS">In Process</option>
            <option value="SHORTLISTED">Shortlisted</option>
            <option value="SELECTED">Selected</option>
            <option value="OFFERED">Offered</option>
            <option value="HIRED">Hired (Converted)</option>
            <option value="REJECTED">Rejected</option>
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
                <th className="py-3 px-4">Candidate ID</th>
                <th className="py-3 px-4">Full Name</th>
                <th className="py-3 px-4">Contact Info</th>
                <th className="py-3 px-4">Current Role & Employer</th>
                <th className="py-3 px-4 text-center">Experience</th>
                <th className="py-3 px-4">Expected Salary</th>
                <th className="py-3 px-4">Source</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400">
                    Loading candidate directory...
                  </td>
                </tr>
              ) : filteredCandidates.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400">
                    No candidates found matching current filter criteria.
                  </td>
                </tr>
              ) : (
                filteredCandidates.map((cand) => (
                  <tr key={cand.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-indigo-700">
                      {cand.candidateNumber}
                      {cand.convertedEmployeeCode && (
                        <div className="text-[10px] text-teal-600 font-bold">
                          Emp: {cand.convertedEmployeeCode}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{cand.fullName}</div>
                      <div className="text-[11px] text-slate-400">{cand.city}, {cand.province}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-800">{cand.email}</div>
                      <div className="text-[11px] text-slate-500 font-mono">{cand.mobile}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{cand.currentDesignation || 'Candidate'}</div>
                      <div className="text-[11px] text-slate-500">{cand.currentEmployer || 'Unemployed / Freelance'}</div>
                    </td>
                    <td className="py-3 px-4 text-center font-semibold text-slate-800">
                      {cand.totalExperienceYears ? `${cand.totalExperienceYears} yrs` : '-'}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-800">
                      {cand.expectedSalary ? `PKR ${Number(cand.expectedSalary).toLocaleString()}` : '-'}
                    </td>
                    <td className="py-3 px-4">
                      <span className="text-slate-600">{cand.sourceName || 'Direct'}</span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      {getStatusBadge(cand.candidateStatus)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleViewCandidateProfile(cand)}
                          className="px-2 py-1 text-[11px] font-semibold text-slate-600 hover:text-indigo-600 hover:bg-slate-100 rounded transition-colors"
                        >
                          Profile
                        </button>

                        {cand.candidateStatus !== 'HIRED' && (
                          <button
                            type="button"
                            onClick={() => {
                              setApplyVacancyCandidate(cand);
                              setSelectedVacancyToApply(vacancies[0]?.id || '');
                            }}
                            className="px-2 py-1 text-[11px] font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded border border-indigo-200 transition-colors"
                          >
                            Apply to Vacancy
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

      {/* CREATE CANDIDATE MODAL */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Register New Candidate"
        maxWidth="3xl"
      >
        <form onSubmit={handleCreateCandidate} className="space-y-4 text-xs">
          <div className="p-3 bg-blue-50/60 border border-blue-100 rounded-lg text-blue-900 leading-relaxed text-[11px]">
            Candidates are placed in the central recruitment pool. The unique sequence ID (CAN-XXXX) is automatically assigned.
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">First Name *</label>
              <input
                type="text"
                required
                value={formData.firstName}
                onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Middle Name</label>
              <input
                type="text"
                value={formData.middleName}
                onChange={(e) => setFormData({ ...formData, middleName: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Last Name *</label>
              <input
                type="text"
                required
                value={formData.lastName}
                onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Father's Name</label>
              <input
                type="text"
                value={formData.fatherName}
                onChange={(e) => setFormData({ ...formData, fatherName: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">CNIC / Identity Number</label>
              <input
                type="text"
                placeholder="42101-1234567-1"
                value={formData.identityNumber}
                onChange={(e) => setFormData({ ...formData, identityNumber: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Gender</label>
              <select
                value={formData.gender}
                onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Mobile Phone *</label>
              <input
                type="text"
                required
                placeholder="+92 300 1234567"
                value={formData.mobile}
                onChange={(e) => setFormData({ ...formData, mobile: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Email Address *</label>
              <input
                type="email"
                required
                placeholder="candidate@example.com"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">City</label>
              <input
                type="text"
                value={formData.city}
                onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Current Employer</label>
              <input
                type="text"
                placeholder="Company Name"
                value={formData.currentEmployer}
                onChange={(e) => setFormData({ ...formData, currentEmployer: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Current Designation</label>
              <input
                type="text"
                placeholder="e.g. Senior Software Engineer"
                value={formData.currentDesignation}
                onChange={(e) => setFormData({ ...formData, currentDesignation: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Candidate Source</label>
              <select
                value={formData.sourceId}
                onChange={(e) => setFormData({ ...formData, sourceId: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              >
                <option value="">Direct / Walk-in</option>
                {sources.map((s) => (
                  <option key={s.id} value={s.id}>{s.sourceName} ({s.sourceType})</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Current Salary (PKR)</label>
              <input
                type="number"
                placeholder="e.g. 100000"
                value={formData.currentSalary}
                onChange={(e) => setFormData({ ...formData, currentSalary: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Expected Salary (PKR)</label>
              <input
                type="number"
                placeholder="e.g. 140000"
                value={formData.expectedSalary}
                onChange={(e) => setFormData({ ...formData, expectedSalary: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Notice Period (Days)</label>
              <input
                type="number"
                value={formData.noticePeriodDays}
                onChange={(e) => setFormData({ ...formData, noticePeriodDays: Number(e.target.value) })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Total Experience (Years)</label>
              <input
                type="number"
                step="0.5"
                placeholder="e.g. 5.0"
                value={formData.totalExperienceYears}
                onChange={(e) => setFormData({ ...formData, totalExperienceYears: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Relevant Experience (Years)</label>
              <input
                type="number"
                step="0.5"
                placeholder="e.g. 3.5"
                value={formData.relevantExperienceYears}
                onChange={(e) => setFormData({ ...formData, relevantExperienceYears: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Highest Qualification</label>
              <input
                type="text"
                placeholder="e.g. BS Computer Science"
                value={formData.highestQualification}
                onChange={(e) => setFormData({ ...formData, highestQualification: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Key Technical / Core Skills</label>
            <input
              type="text"
              placeholder="e.g. TypeScript, React, SQL, Project Management"
              value={formData.primarySkills}
              onChange={(e) => setFormData({ ...formData, primarySkills: e.target.value })}
              className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
            />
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
              {isSubmitting ? 'Registering...' : 'Register Candidate'}
            </button>
          </div>
        </form>
      </Modal>

      {/* APPLY TO VACANCY MODAL */}
      <Modal
        isOpen={!!applyVacancyCandidate}
        onClose={() => setApplyVacancyCandidate(null)}
        title={`Submit Application: ${applyVacancyCandidate?.fullName}`}
      >
        {applyVacancyCandidate && (
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Candidate:</span>
                <span className="font-semibold text-slate-900">{applyVacancyCandidate.fullName} ({applyVacancyCandidate.candidateNumber})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Current Role:</span>
                <span className="text-slate-800">{applyVacancyCandidate.currentDesignation || 'Not specified'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total Experience:</span>
                <span className="font-semibold text-slate-800">{applyVacancyCandidate.totalExperienceYears || '0'} Years</span>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Target Vacancy *</label>
              <select
                required
                value={selectedVacancyToApply}
                onChange={(e) => setSelectedVacancyToApply(e.target.value)}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white text-xs"
              >
                <option value="">Select Open Vacancy</option>
                {vacancies.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.vacancyCode} - {v.vacancyTitle} ({v.departmentName})
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setApplyVacancyCandidate(null)}
                className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting || !selectedVacancyToApply}
                onClick={handleApplyToVacancy}
                className="px-5 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-semibold shadow-xs disabled:opacity-50"
              >
                {isSubmitting ? 'Submitting...' : 'Register Application'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* 360-DEGREE CANDIDATE PROFILE MODAL */}
      <Modal
        isOpen={!!selectedCandidateDetail}
        onClose={() => setSelectedCandidateDetail(null)}
        title={`Candidate Dossier: ${selectedCandidateDetail?.fullName} (${selectedCandidateDetail?.candidateNumber})`}
        maxWidth="4xl"
      >
        {selectedCandidateDetail && (
          <div className="space-y-4 text-xs">
            {/* Header Card */}
            <div className="p-4 bg-gradient-to-r from-slate-900 to-indigo-950 text-white rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="font-mono text-indigo-300 text-xs">{selectedCandidateDetail.candidateNumber}</span>
                <h3 className="text-base font-bold tracking-tight">{selectedCandidateDetail.fullName}</h3>
                <span className="text-slate-300 text-xs">
                  {selectedCandidateDetail.currentDesignation || 'Candidate'} {selectedCandidateDetail.currentEmployer ? `@ ${selectedCandidateDetail.currentEmployer}` : ''}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {getStatusBadge(selectedCandidateDetail.candidateStatus)}
              </div>
            </div>

            {/* Profile Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200">
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Email</span>
                <span className="font-semibold text-slate-800">{selectedCandidateDetail.email}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Mobile</span>
                <span className="font-mono font-semibold text-slate-800">{selectedCandidateDetail.mobile}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">CNIC / ID</span>
                <span className="font-mono text-slate-800">{selectedCandidateDetail.identityNumber || 'Not recorded'}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Location</span>
                <span className="text-slate-800">{selectedCandidateDetail.city}, {selectedCandidateDetail.province}</span>
              </div>

              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Total Experience</span>
                <span className="font-semibold text-slate-800">{selectedCandidateDetail.totalExperienceYears || '0'} Years</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Relevant Experience</span>
                <span className="font-semibold text-slate-800">{selectedCandidateDetail.relevantExperienceYears || '0'} Years</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Current Salary</span>
                <span className="font-mono text-slate-800">
                  {selectedCandidateDetail.currentSalary ? `PKR ${Number(selectedCandidateDetail.currentSalary).toLocaleString()}` : '-'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Expected Salary</span>
                <span className="font-mono font-bold text-indigo-700">
                  {selectedCandidateDetail.expectedSalary ? `PKR ${Number(selectedCandidateDetail.expectedSalary).toLocaleString()}` : '-'}
                </span>
              </div>
            </div>

            {/* Application History */}
            <div className="space-y-2">
              <h4 className="font-bold text-slate-900 text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                <Briefcase className="w-3.5 h-3.5 text-indigo-600" />
                <span>Vacancy Applications & Stage Progression</span>
              </h4>

              {isProfileLoading ? (
                <div className="py-4 text-center text-slate-400">Loading candidate history...</div>
              ) : candidateProfileData?.applications && candidateProfileData.applications.length > 0 ? (
                <div className="space-y-2">
                  {candidateProfileData.applications.map((app: any) => (
                    <div key={app.id} className="p-3 bg-white rounded-lg border border-slate-200 flex items-center justify-between">
                      <div>
                        <span className="font-mono font-bold text-indigo-700 mr-2">{app.applicationNumber}</span>
                        <span className="font-semibold text-slate-900">{app.vacancyTitle || 'Vacancy'}</span>
                        <div className="text-[10px] text-slate-400 mt-0.5">Applied on {app.applicationDate}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full font-bold text-[10px] bg-indigo-50 text-indigo-700 border border-indigo-200">
                          Stage: {formatStatusLabel(app.currentStage)}
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10px] bg-slate-100 text-slate-700">
                          {app.applicationStatus}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-3 text-center text-slate-400 bg-slate-50 rounded-lg border border-slate-100">
                  No applications recorded yet for this candidate.
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedCandidateDetail(null)}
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
