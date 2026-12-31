import React, { useState, useEffect } from 'react';
import {
  Users,
  Plus,
  Search,
  Star,
  Mail,
  Phone,
  Briefcase,
  Award,
  DollarSign,
  UserCheck,
  Building,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { TrainingTrainer, TrainingProvider } from '../../types/training.ts';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { isEmployeeProfileLocked } from '../../utils/employeeProfileLock.ts';
import { extractEmployeeArray } from '../../utils/employeeSearch.ts';

export const TrainersMasterView: React.FC = () => {
  const { authFetch } = useAuth();
  const { currentCompany } = useCompany();

  const [trainers, setTrainers] = useState<TrainingTrainer[]>([]);
  const [providers, setProviders] = useState<TrainingProvider[]>([]);
  const [employees, setEmployees] = useState<Array<{ id: string; employeeCode: string; firstName: string; lastName: string }>>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    trainerType: 'INTERNAL',
    employeeId: '',
    providerId: '',
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    specializationArea: '',
    bio: '',
    hourlyRate: '0.00',
    status: 'ACTIVE',
    remarks: '',
  });

  const loadData = async () => {
    setIsLoading(true);
    try {
      const compParam = currentCompany ? `?companyId=${currentCompany.id}` : '';

      // Trainers
      const res = await authFetch(`/api/training/trainers${compParam}`);
      if (res.ok) {
        const data = await res.json();
        setTrainers(data);
      }

      // Providers
      const provRes = await authFetch(`/api/training/providers${compParam}`);
      if (provRes.ok) {
        const provData = await provRes.json();
        setProviders(provData);
      }

      // Employees for internal trainers
      const activeEmpParam = compParam ? `${compParam}&activeOnly=true` : '?activeOnly=true';
      const empRes = await authFetch(`/api/employees${activeEmpParam}`);
      if (empRes.ok) {
        const empData = await empRes.json();
        setEmployees(extractEmployeeArray(empData).filter((e: any) => !isEmployeeProfileLocked(e)));
      }
    } catch (err) {
      console.error('Failed to load trainers data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [currentCompany]);

  const handleOpenCreate = () => {
    setFormError(null);
    setFormData({
      trainerType: 'INTERNAL',
      employeeId: '',
      providerId: '',
      firstName: '',
      lastName: '',
      email: '',
      phone: '',
      specializationArea: '',
      bio: '',
      hourlyRate: '0.00',
      status: 'ACTIVE',
      remarks: '',
    });
    setIsModalOpen(true);
  };

  const handleEmployeeSelect = (empId: string) => {
    const safeList = Array.isArray(employees) ? employees : extractEmployeeArray(employees);
    const selected = safeList.find((e: any) => e.id === empId || e.employeeId === empId);
    setFormData((prev) => ({
      ...prev,
      employeeId: empId,
      firstName: selected ? selected.firstName || prev.firstName : '',
      lastName: selected ? selected.lastName || prev.lastName : '',
      email: selected?.officialEmail || selected?.personalEmail || prev.email,
      phone: selected?.mobileNumber || prev.phone,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentCompany) {
      setFormError('Please select an active company first.');
      return;
    }

    const trainerName = `${formData.firstName} ${formData.lastName}`.trim();
    if (!trainerName) {
      setFormError('Trainer name is required.');
      return;
    }

    setFormError(null);
    const selectedProvider = providers.find((p) => p.id === formData.providerId);

    try {
      const payload = {
        ...formData,
        companyId: currentCompany.id,
        trainerName,
        expertise: formData.specializationArea || undefined,
        feePerHour: formData.hourlyRate || '0',
        organization:
          formData.trainerType === 'EXTERNAL'
            ? selectedProvider?.providerName || undefined
            : currentCompany.companyName,
      };

      const res = await authFetch('/api/training/trainers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setIsModalOpen(false);
        await loadData();
      } else {
        const err = await res.json().catch(() => ({}));
        setFormError(err.error || 'Failed to register trainer');
      }
    } catch (err: any) {
      setFormError(err?.message || 'Error occurred while registering trainer');
    }
  };

  const filtered = trainers.filter((t) => {
    const displayName = (t as any).trainerName || `${t.firstName || ''} ${t.lastName || ''}`.trim();
    const spec = t.specializationArea || (t as any).expertise || '';
    const matchesSearch =
      displayName.toLowerCase().includes(search.toLowerCase()) ||
      spec.toLowerCase().includes(search.toLowerCase()) ||
      (t.email && t.email.toLowerCase().includes(search.toLowerCase()));

    const matchesType = typeFilter === 'ALL' || t.trainerType === typeFilter;
    return matchesSearch && matchesType;
  });

  return (
    <div className="space-y-6">
      {/* Header and Controls */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Users className="w-5 h-5 text-indigo-600" />
            Internal & External Trainers Faculty
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Profiles for internal subject matter experts (linked to Employee Master) and external certified instructors.
          </p>
        </div>

        <button
          onClick={handleOpenCreate}
          className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1.5 transition-colors shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Register Trainer
        </button>
      </div>

      {/* Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search trainers by name, email, or domain expertise..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500"
          />
        </div>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 w-full sm:w-auto"
        >
          <option value="ALL">All Trainer Types</option>
          <option value="INTERNAL">Internal Faculty (Employees)</option>
          <option value="EXTERNAL">External Instructors</option>
        </select>
      </div>

      {/* Trainers Grid */}
      {isLoading ? (
        <div className="py-12 text-center text-xs text-slate-400">Loading trainers faculty...</div>
      ) : filtered.length === 0 ? (
        <div className="py-12 text-center bg-white rounded-xl border border-dashed border-slate-200">
          <Users className="w-10 h-10 mx-auto text-slate-300 mb-2" />
          <p className="text-sm font-semibold text-slate-700">No trainers registered</p>
          <p className="text-xs text-slate-400 mt-1">Register internal staff or external trainers to instruct sessions.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((t) => (
            <div
              key={t.id}
              className="bg-white p-5 rounded-xl border border-slate-200/80 hover:border-indigo-300 hover:shadow-xs transition-all flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      t.trainerType === 'INTERNAL'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-purple-50 text-purple-700 border border-purple-200'
                    }`}
                  >
                    {t.trainerType === 'INTERNAL' ? 'Internal Faculty' : 'External Instructor'}
                  </span>

                  <div className="flex items-center gap-1 text-xs font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                    <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                    <span>{t.averageRating || (t as any).rating || '5.00'}</span>
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {(t as any).trainerName || `${t.firstName || ''} ${t.lastName || ''}`.trim()}
                  </h3>
                  {t.employeeCode && (
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Emp ID: <strong className="text-slate-700">{t.employeeCode}</strong>
                    </div>
                  )}
                  {(t.specializationArea || (t as any).expertise) && (
                    <p className="text-xs text-slate-500 mt-1">
                      <strong className="text-slate-600">Domain:</strong> {t.specializationArea || (t as any).expertise}
                    </p>
                  )}
                </div>

                {t.bio && (
                  <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed italic bg-slate-50 p-2 rounded-lg">
                    "{t.bio}"
                  </p>
                )}

                <div className="pt-2 border-t border-slate-100 space-y-1 text-xs text-slate-600">
                  {t.email && (
                    <div className="flex items-center gap-2">
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{t.email}</span>
                    </div>
                  )}
                  {Number(t.hourlyRate || (t as any).feePerHour || 0) > 0 && (
                    <div className="flex items-center gap-2">
                      <DollarSign className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{t.hourlyRate || (t as any).feePerHour} / hour</span>
                    </div>
                  )}
                  {(t.providerName || (t as any).organization) && (
                    <div className="flex items-center gap-2">
                      <Building className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{t.providerName || (t as any).organization}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                <span className="text-[10px] font-bold text-emerald-600 uppercase">● Active Faculty</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 relative my-8">
            <button
              onClick={() => setIsModalOpen(false)}
              className="absolute right-4 top-4 p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold text-slate-900 mb-1">Register Trainer Faculty</h3>
            <p className="text-xs text-slate-500 mb-4">
              Select existing employee for internal trainers or enter external trainer credentials.
            </p>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {formError && (
                <div className="p-2.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs font-medium">
                  {formError}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Trainer Type</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, trainerType: 'INTERNAL' })}
                    className={`py-2 text-xs font-bold rounded-lg border transition-all ${
                      formData.trainerType === 'INTERNAL'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    Internal Employee
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, trainerType: 'EXTERNAL' })}
                    className={`py-2 text-xs font-bold rounded-lg border transition-all ${
                      formData.trainerType === 'EXTERNAL'
                        ? 'bg-purple-50 text-purple-700 border-purple-300'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    External Trainer
                  </button>
                </div>
              </div>

              {formData.trainerType === 'INTERNAL' ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Select Employee *</label>
                  <EmployeeSearchSelect
                    employees={employees}
                    value={formData.employeeId}
                    onChange={(val) => handleEmployeeSelect(val)}
                    placeholder="Search employee by ID or name..."
                    emptyLabel="-- Choose Employee from Master --"
                    size="sm"
                    required
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Training Vendor / Academy</label>
                  <select
                    value={formData.providerId}
                    onChange={(e) => setFormData({ ...formData, providerId: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  >
                    <option value="">Independent Instructor (No Agency)</option>
                    {providers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.providerName}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">First Name *</label>
                  <input
                    type="text"
                    required
                    value={formData.firstName}
                    onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Last Name *</label>
                  <input
                    type="text"
                    required
                    value={formData.lastName}
                    onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Hourly Fee Rate ($)</label>
                  <input
                    type="number"
                    step="5"
                    value={formData.hourlyRate}
                    onChange={(e) => setFormData({ ...formData, hourlyRate: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Specialization / Expertise</label>
                <input
                  type="text"
                  placeholder="e.g. ISO 27001 Security, React Architecture, Executive Coaching"
                  value={formData.specializationArea}
                  onChange={(e) => setFormData({ ...formData, specializationArea: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Short Biography</label>
                <textarea
                  rows={2}
                  value={formData.bio}
                  onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs"
                >
                  Save Trainer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
