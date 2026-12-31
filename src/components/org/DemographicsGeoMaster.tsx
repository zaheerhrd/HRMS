import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import {
  Globe,
  MapPin,
  Map,
  Flag,
  BookOpen,
  Search,
  Plus,
  Edit2,
  Trash2,
  CheckCircle2,
  XCircle,
  Star,
  Users,
  Building2,
  ShieldAlert,
  Info,
} from 'lucide-react';
import { Modal } from '../common/Modal.tsx';
import { ConfirmModal } from '../common/ConfirmModal.tsx';
import {
  ReligionMaster,
  NationalityMaster,
  ProvinceMaster,
  CityMaster,
} from '../../types/hrms.ts';

type ActiveTab = 'religions' | 'nationalities' | 'provinces' | 'cities';

export const DemographicsGeoMaster: React.FC = () => {
  const { authFetch } = useAuth();

  const [activeTab, setActiveTab] = useState<ActiveTab>('religions');
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [selectedProvinceFilter, setSelectedProvinceFilter] = useState<string>('ALL');

  // Catalogs
  const [religions, setReligions] = useState<ReligionMaster[]>([]);
  const [nationalities, setNationalities] = useState<NationalityMaster[]>([]);
  const [provinces, setProvinces] = useState<ProvinceMaster[]>([]);
  const [cities, setCities] = useState<CityMaster[]>([]);

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [selectedItem, setSelectedItem] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Delete modal state
  const [confirmDelete, setConfirmDelete] = useState<{
    isOpen: boolean;
    type: ActiveTab;
    item: any;
  }>({ isOpen: false, type: 'religions', item: null });

  // Form inputs state
  const [formData, setFormData] = useState({
    name: '',
    code: '',
    country: 'Pakistan',
    provinceId: '',
    provinceName: '',
    isActive: true,
    isDefault: false,
    displayOrder: 0,
    remarks: '',
  });

  const fetchAllData = async () => {
    try {
      setLoading(true);
      const [rRes, nRes, pRes, cRes] = await Promise.all([
        authFetch('/api/religions?includeInactive=true'),
        authFetch('/api/nationalities?includeInactive=true'),
        authFetch('/api/provinces?includeInactive=true'),
        authFetch('/api/cities?includeInactive=true'),
      ]);

      if (rRes.ok) setReligions(await rRes.json());
      if (nRes.ok) setNationalities(await nRes.json());
      if (pRes.ok) setProvinces(await pRes.json());
      if (cRes.ok) setCities(await cRes.json());
    } catch (err) {
      console.error('Error fetching demographics & geo master data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData();
  }, []);

  // Filtered lists
  const filteredReligions = useMemo(() => {
    return religions.filter((r) => {
      const matchSearch =
        !searchTerm ||
        r.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (r.code && r.code.toLowerCase().includes(searchTerm.toLowerCase()));
      const matchStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'ACTIVE' && r.isActive) ||
        (statusFilter === 'INACTIVE' && !r.isActive);
      return matchSearch && matchStatus;
    });
  }, [religions, searchTerm, statusFilter]);

  const filteredNationalities = useMemo(() => {
    return nationalities.filter((n) => {
      const matchSearch =
        !searchTerm ||
        n.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (n.code && n.code.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (n.country && n.country.toLowerCase().includes(searchTerm.toLowerCase()));
      const matchStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'ACTIVE' && n.isActive) ||
        (statusFilter === 'INACTIVE' && !n.isActive);
      return matchSearch && matchStatus;
    });
  }, [nationalities, searchTerm, statusFilter]);

  const filteredProvinces = useMemo(() => {
    return provinces.filter((p) => {
      const matchSearch =
        !searchTerm ||
        p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (p.code && p.code.toLowerCase().includes(searchTerm.toLowerCase()));
      const matchStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'ACTIVE' && p.isActive) ||
        (statusFilter === 'INACTIVE' && !p.isActive);
      return matchSearch && matchStatus;
    });
  }, [provinces, searchTerm, statusFilter]);

  const filteredCities = useMemo(() => {
    return cities.filter((c) => {
      const matchSearch =
        !searchTerm ||
        c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (c.code && c.code.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (c.provinceName && c.provinceName.toLowerCase().includes(searchTerm.toLowerCase()));
      const matchStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'ACTIVE' && c.isActive) ||
        (statusFilter === 'INACTIVE' && !c.isActive);
      const matchProvince =
        selectedProvinceFilter === 'ALL' ||
        c.provinceName?.toLowerCase() === selectedProvinceFilter.toLowerCase() ||
        c.provinceId === selectedProvinceFilter;
      return matchSearch && matchStatus && matchProvince;
    });
  }, [cities, searchTerm, statusFilter, selectedProvinceFilter]);

  // Handle open create modal
  const handleOpenCreate = () => {
    setModalMode('create');
    setSelectedItem(null);
    setFormError('');
    setFormData({
      name: '',
      code: '',
      country: 'Pakistan',
      provinceId: provinces[0]?.id || '',
      provinceName: provinces[0]?.name || '',
      isActive: true,
      isDefault: false,
      displayOrder: 0,
      remarks: '',
    });
    setIsModalOpen(true);
  };

  // Handle open edit modal
  const handleOpenEdit = (item: any) => {
    setModalMode('edit');
    setSelectedItem(item);
    setFormError('');
    setFormData({
      name: item.name || '',
      code: item.code || '',
      country: item.country || 'Pakistan',
      provinceId: item.provinceId || '',
      provinceName: item.provinceName || '',
      isActive: item.isActive !== undefined ? item.isActive : true,
      isDefault: !!item.isDefault,
      displayOrder: item.displayOrder || 0,
      remarks: item.remarks || '',
    });
    setIsModalOpen(true);
  };

  // Form submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!formData.name.trim()) {
      setFormError('Name is required');
      return;
    }

    try {
      setSubmitting(true);
      let endpoint = '';
      if (activeTab === 'religions') endpoint = '/api/religions';
      else if (activeTab === 'nationalities') endpoint = '/api/nationalities';
      else if (activeTab === 'provinces') endpoint = '/api/provinces';
      else if (activeTab === 'cities') endpoint = '/api/cities';

      const url = modalMode === 'create' ? endpoint : `${endpoint}/${selectedItem.id}`;
      const method = modalMode === 'create' ? 'POST' : 'PUT';

      const payload: any = {
        name: formData.name.trim(),
        code: formData.code.trim().toUpperCase() || null,
        isActive: formData.isActive,
        isDefault: formData.isDefault,
        displayOrder: Number(formData.displayOrder) || 0,
        remarks: formData.remarks.trim() || null,
      };

      if (activeTab === 'nationalities' || activeTab === 'provinces' || activeTab === 'cities') {
        payload.country = formData.country.trim() || 'Pakistan';
      }

      if (activeTab === 'cities') {
        payload.provinceId = formData.provinceId || null;
        payload.provinceName = formData.provinceName || null;
      }

      const res = await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || `Failed to ${modalMode} record`);
      }

      setIsModalOpen(false);
      await fetchAllData();
    } catch (err: any) {
      setFormError(err.message || 'Operation failed');
    } finally {
      setSubmitting(false);
    }
  };

  // Handle Quick Toggle Active
  const handleToggleActive = async (item: any) => {
    try {
      let endpoint = '';
      if (activeTab === 'religions') endpoint = '/api/religions';
      else if (activeTab === 'nationalities') endpoint = '/api/nationalities';
      else if (activeTab === 'provinces') endpoint = '/api/provinces';
      else if (activeTab === 'cities') endpoint = '/api/cities';

      const res = await authFetch(`${endpoint}/${item.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...item, isActive: !item.isActive }),
      });
      if (res.ok) {
        await fetchAllData();
      }
    } catch (err) {
      console.error('Error toggling status:', err);
    }
  };

  // Handle Confirm Delete
  const handleConfirmDeleteAction = async () => {
    if (!confirmDelete.item) return;
    try {
      let endpoint = '';
      if (confirmDelete.type === 'religions') endpoint = '/api/religions';
      else if (confirmDelete.type === 'nationalities') endpoint = '/api/nationalities';
      else if (confirmDelete.type === 'provinces') endpoint = '/api/provinces';
      else if (confirmDelete.type === 'cities') endpoint = '/api/cities';

      const res = await authFetch(`${endpoint}/${confirmDelete.item.id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setConfirmDelete({ isOpen: false, type: activeTab, item: null });
        await fetchAllData();
      }
    } catch (err) {
      console.error('Error deleting record:', err);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-teal-900 via-indigo-950 to-slate-900 rounded-2xl p-6 text-white shadow-xl relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-radial from-teal-500/10 to-transparent pointer-events-none" />
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 relative z-10">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-teal-500/20 text-teal-300 border border-teal-500/30">
                Master Data Standards
              </span>
              <span className="text-xs text-slate-400">Strict Data Integrity</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight">Demographics & Geographic Masters</h1>
            <p className="text-sm text-slate-300 mt-1 max-w-2xl">
              Centralized catalog controlling Religions, Nationalities, Provinces, and Cities to eliminate data fragmentation, misspellings, and discrepancies across employee dossiers.
            </p>
          </div>
          <button
            onClick={handleOpenCreate}
            className="flex items-center gap-2 px-4 py-2.5 bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold rounded-xl text-sm transition-all shadow-lg hover:shadow-teal-500/25 shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>
              Add{' '}
              {activeTab === 'religions'
                ? 'Religion'
                : activeTab === 'nationalities'
                ? 'Nationality'
                : activeTab === 'provinces'
                ? 'Province'
                : 'City'}
            </span>
          </button>
        </div>
      </div>

      {/* KPI Overview Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div
          onClick={() => setActiveTab('religions')}
          className={`p-4 rounded-xl border transition-all cursor-pointer ${
            activeTab === 'religions'
              ? 'bg-teal-50 border-teal-300 ring-2 ring-teal-500/20'
              : 'bg-white border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider">Religions</span>
            <BookOpen className="w-4 h-4 text-teal-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">{religions.length}</div>
          <div className="text-[11px] text-teal-700 mt-1">
            {religions.filter((r) => r.isActive).length} active options
          </div>
        </div>

        <div
          onClick={() => setActiveTab('nationalities')}
          className={`p-4 rounded-xl border transition-all cursor-pointer ${
            activeTab === 'nationalities'
              ? 'bg-indigo-50 border-indigo-300 ring-2 ring-indigo-500/20'
              : 'bg-white border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider">Nationalities</span>
            <Flag className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">{nationalities.length}</div>
          <div className="text-[11px] text-indigo-700 mt-1">
            {nationalities.filter((n) => n.isActive).length} active options
          </div>
        </div>

        <div
          onClick={() => setActiveTab('provinces')}
          className={`p-4 rounded-xl border transition-all cursor-pointer ${
            activeTab === 'provinces'
              ? 'bg-purple-50 border-purple-300 ring-2 ring-purple-500/20'
              : 'bg-white border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider">Provinces / States</span>
            <Map className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">{provinces.length}</div>
          <div className="text-[11px] text-purple-700 mt-1">
            {provinces.filter((p) => p.isActive).length} active territories
          </div>
        </div>

        <div
          onClick={() => setActiveTab('cities')}
          className={`p-4 rounded-xl border transition-all cursor-pointer ${
            activeTab === 'cities'
              ? 'bg-emerald-50 border-emerald-300 ring-2 ring-emerald-500/20'
              : 'bg-white border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider">Cities & Towns</span>
            <MapPin className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">{cities.length}</div>
          <div className="text-[11px] text-emerald-700 mt-1">
            {cities.filter((c) => c.isActive).length} active cities
          </div>
        </div>
      </div>

      {/* Tabs and Filter Bar */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="flex flex-wrap items-center justify-between border-b border-slate-200 px-4 pt-3 gap-3">
          <div className="flex gap-2">
            <button
              onClick={() => {
                setActiveTab('religions');
                setSearchTerm('');
              }}
              className={`flex items-center gap-2 pb-3 px-3 text-sm font-semibold border-b-2 transition-colors ${
                activeTab === 'religions'
                  ? 'border-teal-600 text-teal-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              <span>Religions ({religions.length})</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('nationalities');
                setSearchTerm('');
              }}
              className={`flex items-center gap-2 pb-3 px-3 text-sm font-semibold border-b-2 transition-colors ${
                activeTab === 'nationalities'
                  ? 'border-indigo-600 text-indigo-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Flag className="w-4 h-4" />
              <span>Nationalities ({nationalities.length})</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('provinces');
                setSearchTerm('');
              }}
              className={`flex items-center gap-2 pb-3 px-3 text-sm font-semibold border-b-2 transition-colors ${
                activeTab === 'provinces'
                  ? 'border-purple-600 text-purple-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Map className="w-4 h-4" />
              <span>Provinces ({provinces.length})</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('cities');
                setSearchTerm('');
              }}
              className={`flex items-center gap-2 pb-3 px-3 text-sm font-semibold border-b-2 transition-colors ${
                activeTab === 'cities'
                  ? 'border-emerald-600 text-emerald-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <MapPin className="w-4 h-4" />
              <span>Cities ({cities.length})</span>
            </button>
          </div>

          <div className="flex items-center gap-2 pb-3">
            {/* Search */}
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder={`Search ${activeTab}...`}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs w-48 focus:w-64 transition-all focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              />
            </div>

            {/* City Province Filter */}
            {activeTab === 'cities' && (
              <select
                value={selectedProvinceFilter}
                onChange={(e) => setSelectedProvinceFilter(e.target.value)}
                className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-700 bg-white"
              >
                <option value="ALL">All Provinces</option>
                {provinces.map((p) => (
                  <option key={p.id} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}

            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-700 bg-white"
            >
              <option value="ALL">All Status</option>
              <option value="ACTIVE">Active Only</option>
              <option value="INACTIVE">Inactive Only</option>
            </select>
          </div>
        </div>

        {/* Content Table */}
        <div className="p-4">
          {loading ? (
            <div className="py-12 text-center text-slate-400">Loading master records...</div>
          ) : (
            <>
              {/* TAB 1: RELIGIONS */}
              {activeTab === 'religions' && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 font-semibold bg-slate-50/50 uppercase">
                        <th className="py-2.5 px-3">Religion Name</th>
                        <th className="py-2.5 px-3">Code</th>
                        <th className="py-2.5 px-3 text-center">Default</th>
                        <th className="py-2.5 px-3 text-center">Status</th>
                        <th className="py-2.5 px-3 text-center">Linked Staff</th>
                        <th className="py-2.5 px-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredReligions.map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 px-3 font-semibold text-slate-800 flex items-center gap-2">
                            <span>{r.name}</span>
                            {r.isDefault && (
                              <span className="px-1.5 py-0.5 bg-teal-100 text-teal-800 rounded text-[10px] font-bold">
                                System Default
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-slate-600 font-mono">{r.code || '—'}</td>
                          <td className="py-3 px-3 text-center">
                            {r.isDefault ? (
                              <span className="text-teal-600 font-bold">Yes</span>
                            ) : (
                              <span className="text-slate-400">No</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center">
                            <button
                              onClick={() => handleToggleActive(r)}
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium transition-colors ${
                                r.isActive
                                  ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                              }`}
                            >
                              {r.isActive ? 'Active' : 'Inactive'}
                            </button>
                          </td>
                          <td className="py-3 px-3 text-center text-slate-700 font-medium">
                            {r.employeeCount || 0} employees
                          </td>
                          <td className="py-3 px-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => handleOpenEdit(r)}
                                className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 rounded-lg"
                                title="Edit Religion"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() =>
                                  setConfirmDelete({
                                    isOpen: true,
                                    type: 'religions',
                                    item: r,
                                  })
                                }
                                className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-slate-100 rounded-lg"
                                title="Delete or Deactivate"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {filteredReligions.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-slate-400">
                            No religions match your filter.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {/* TAB 2: NATIONALITIES */}
              {activeTab === 'nationalities' && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 font-semibold bg-slate-50/50 uppercase">
                        <th className="py-2.5 px-3">Nationality</th>
                        <th className="py-2.5 px-3">ISO Code</th>
                        <th className="py-2.5 px-3">Country</th>
                        <th className="py-2.5 px-3 text-center">Default</th>
                        <th className="py-2.5 px-3 text-center">Status</th>
                        <th className="py-2.5 px-3 text-center">Linked Staff</th>
                        <th className="py-2.5 px-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredNationalities.map((n) => (
                        <tr key={n.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 px-3 font-semibold text-slate-800 flex items-center gap-2">
                            <span>{n.name}</span>
                            {n.isDefault && (
                              <span className="px-1.5 py-0.5 bg-indigo-100 text-indigo-800 rounded text-[10px] font-bold">
                                Default
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-slate-600 font-mono">{n.code || '—'}</td>
                          <td className="py-3 px-3 text-slate-700">{n.country}</td>
                          <td className="py-3 px-3 text-center">
                            {n.isDefault ? (
                              <span className="text-indigo-600 font-bold">Yes</span>
                            ) : (
                              <span className="text-slate-400">No</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center">
                            <button
                              onClick={() => handleToggleActive(n)}
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium transition-colors ${
                                n.isActive
                                  ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                              }`}
                            >
                              {n.isActive ? 'Active' : 'Inactive'}
                            </button>
                          </td>
                          <td className="py-3 px-3 text-center text-slate-700 font-medium">
                            {n.employeeCount || 0} employees
                          </td>
                          <td className="py-3 px-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => handleOpenEdit(n)}
                                className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 rounded-lg"
                                title="Edit Nationality"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() =>
                                  setConfirmDelete({
                                    isOpen: true,
                                    type: 'nationalities',
                                    item: n,
                                  })
                                }
                                className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-slate-100 rounded-lg"
                                title="Delete or Deactivate"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {filteredNationalities.length === 0 && (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-slate-400">
                            No nationalities match your filter.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {/* TAB 3: PROVINCES */}
              {activeTab === 'provinces' && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 font-semibold bg-slate-50/50 uppercase">
                        <th className="py-2.5 px-3">Province / State</th>
                        <th className="py-2.5 px-3">Code</th>
                        <th className="py-2.5 px-3">Country</th>
                        <th className="py-2.5 px-3 text-center">Configured Cities</th>
                        <th className="py-2.5 px-3 text-center">Status</th>
                        <th className="py-2.5 px-3 text-center">Staff Addresses</th>
                        <th className="py-2.5 px-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredProvinces.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 px-3 font-semibold text-slate-800 flex items-center gap-2">
                            <span>{p.name}</span>
                            {p.isDefault && (
                              <span className="px-1.5 py-0.5 bg-purple-100 text-purple-800 rounded text-[10px] font-bold">
                                Default
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-slate-600 font-mono">{p.code || '—'}</td>
                          <td className="py-3 px-3 text-slate-700">{p.country}</td>
                          <td className="py-3 px-3 text-center">
                            <span className="px-2 py-0.5 bg-slate-100 rounded text-slate-700 font-medium">
                              {p.cityCount || 0} cities
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <button
                              onClick={() => handleToggleActive(p)}
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium transition-colors ${
                                p.isActive
                                  ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                              }`}
                            >
                              {p.isActive ? 'Active' : 'Inactive'}
                            </button>
                          </td>
                          <td className="py-3 px-3 text-center text-slate-700 font-medium">
                            {p.employeeCount || 0} addresses
                          </td>
                          <td className="py-3 px-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => handleOpenEdit(p)}
                                className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 rounded-lg"
                                title="Edit Province"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() =>
                                  setConfirmDelete({
                                    isOpen: true,
                                    type: 'provinces',
                                    item: p,
                                  })
                                }
                                className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-slate-100 rounded-lg"
                                title="Delete or Deactivate"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {filteredProvinces.length === 0 && (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-slate-400">
                            No provinces match your filter.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {/* TAB 4: CITIES */}
              {activeTab === 'cities' && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 font-semibold bg-slate-50/50 uppercase">
                        <th className="py-2.5 px-3">City Name</th>
                        <th className="py-2.5 px-3">Code</th>
                        <th className="py-2.5 px-3">Province / State</th>
                        <th className="py-2.5 px-3">Country</th>
                        <th className="py-2.5 px-3 text-center">Status</th>
                        <th className="py-2.5 px-3 text-center">Staff Addresses</th>
                        <th className="py-2.5 px-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredCities.map((c) => (
                        <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 px-3 font-semibold text-slate-800 flex items-center gap-2">
                            <span>{c.name}</span>
                            {c.isDefault && (
                              <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-800 rounded text-[10px] font-bold">
                                Default
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-slate-600 font-mono">{c.code || '—'}</td>
                          <td className="py-3 px-3 text-slate-700">
                            <span className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded">
                              {c.provinceName || 'Unassigned'}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-slate-700">{c.country}</td>
                          <td className="py-3 px-3 text-center">
                            <button
                              onClick={() => handleToggleActive(c)}
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium transition-colors ${
                                c.isActive
                                  ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                              }`}
                            >
                              {c.isActive ? 'Active' : 'Inactive'}
                            </button>
                          </td>
                          <td className="py-3 px-3 text-center text-slate-700 font-medium">
                            {c.employeeCount || 0} addresses
                          </td>
                          <td className="py-3 px-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => handleOpenEdit(c)}
                                className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 rounded-lg"
                                title="Edit City"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() =>
                                  setConfirmDelete({
                                    isOpen: true,
                                    type: 'cities',
                                    item: c,
                                  })
                                }
                                className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-slate-100 rounded-lg"
                                title="Delete or Deactivate"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {filteredCities.length === 0 && (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-slate-400">
                            No cities match your filter.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* CREATE / EDIT MODAL */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={`${modalMode === 'create' ? 'Add New' : 'Edit'} ${
          activeTab === 'religions'
            ? 'Religion'
            : activeTab === 'nationalities'
            ? 'Nationality'
            : activeTab === 'provinces'
            ? 'Province / State'
            : 'City'
        }`}
      >
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {formError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 text-red-600" />
              <span>{formError}</span>
            </div>
          )}

          <div>
            <label className="block font-semibold text-slate-700 uppercase mb-1">
              {activeTab === 'religions'
                ? 'Religion Name *'
                : activeTab === 'nationalities'
                ? 'Nationality Name * (e.g. Pakistani)'
                : activeTab === 'provinces'
                ? 'Province / State Name * (e.g. Sindh)'
                : 'City Name * (e.g. Karachi)'}
            </label>
            <input
              type="text"
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="e.g. Name"
              className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white focus:ring-2 focus:ring-teal-500/20"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 uppercase mb-1">
                Short Code (Optional)
              </label>
              <input
                type="text"
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                placeholder="e.g. KHI, PK, ISL"
                className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white font-mono uppercase"
              />
            </div>

            {/* City Province Selector */}
            {activeTab === 'cities' ? (
              <div>
                <label className="block font-semibold text-slate-700 uppercase mb-1">
                  Province / State *
                </label>
                <select
                  value={formData.provinceId}
                  onChange={(e) => {
                    const found = provinces.find((p) => p.id === e.target.value);
                    setFormData({
                      ...formData,
                      provinceId: e.target.value,
                      provinceName: found?.name || '',
                    });
                  }}
                  className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white"
                >
                  <option value="">-- Select Province --</option>
                  {provinces.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block font-semibold text-slate-700 uppercase mb-1">
                  Country
                </label>
                <input
                  type="text"
                  value={formData.country}
                  onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                  placeholder="e.g. Pakistan"
                  className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white"
                />
              </div>
            )}
          </div>

          <div className="flex items-center gap-6 pt-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.isActive}
                onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                className="w-4 h-4 text-teal-600 rounded border-slate-300 focus:ring-teal-500"
              />
              <span className="font-semibold text-slate-700">Active (Visible in Employee Dropdowns)</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.isDefault}
                onChange={(e) => setFormData({ ...formData, isDefault: e.target.checked })}
                className="w-4 h-4 text-teal-600 rounded border-slate-300 focus:ring-teal-500"
              />
              <span className="font-semibold text-slate-700">Set as System Default</span>
            </label>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 uppercase mb-1">
              Internal Remarks (Optional)
            </label>
            <textarea
              rows={2}
              value={formData.remarks}
              onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
              placeholder="e.g. Policy reference or notes..."
              className="w-full p-2.5 border border-slate-200 rounded-lg text-sm bg-white"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 border border-slate-200 rounded-lg text-slate-700 font-medium hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg font-medium shadow-sm disabled:opacity-50 flex items-center gap-2"
            >
              {submitting ? 'Saving...' : modalMode === 'create' ? 'Create Record' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* CONFIRM DELETE MODAL */}
      <ConfirmModal
        isOpen={confirmDelete.isOpen}
        onClose={() => setConfirmDelete({ isOpen: false, type: activeTab, item: null })}
        onConfirm={handleConfirmDeleteAction}
        title={`Delete / Deactivate ${confirmDelete.item?.name || 'Item'}`}
        message={`Are you sure you want to remove "${confirmDelete.item?.name}"? If any employee dossiers or records are currently assigned to this option, the system will safely deactivate it to prevent broken references.`}
        confirmText="Confirm"
        variant="danger"
      />
    </div>
  );
};
