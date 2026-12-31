import React, { useState, useEffect } from 'react';
import {
  Building2,
  Plus,
  Search,
  Star,
  Mail,
  Phone,
  Globe,
  MapPin,
  CheckCircle,
  XCircle,
  X,
  FileCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { TrainingProvider } from '../../types/training.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const TrainingProvidersView: React.FC = () => {
  const { authFetch } = useAuth();
  const { currentCompany } = useCompany();

  const [providers, setProviders] = useState<TrainingProvider[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProvider, setEditingProvider] = useState<TrainingProvider | null>(null);

  const [formData, setFormData] = useState({
    providerCode: '',
    providerName: '',
    contactPerson: '',
    contactEmail: '',
    contactPhone: '',
    website: '',
    city: '',
    country: '',
    contractReference: '',
    rating: '5.00',
    status: 'ACTIVE',
    specializations: '',
    remarks: '',
  });

  const loadProviders = async () => {
    setIsLoading(true);
    try {
      const compParam = currentCompany ? `?companyId=${currentCompany.id}` : '';
      const res = await authFetch(`/api/training/providers${compParam}`);
      if (res.ok) {
        const data = await res.json();
        setProviders(data);
      }
    } catch (err) {
      console.error('Failed to load training providers:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadProviders();
  }, [currentCompany]);

  const handleOpenCreate = () => {
    setEditingProvider(null);
    setFormData({
      providerCode: `PROV-${Date.now().toString().slice(-4)}`,
      providerName: '',
      contactPerson: '',
      contactEmail: '',
      contactPhone: '',
      website: '',
      city: '',
      country: '',
      contractReference: '',
      rating: '4.80',
      status: 'ACTIVE',
      specializations: '',
      remarks: '',
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentCompany) return;

    try {
      const payload = {
        ...formData,
        companyId: currentCompany.id,
      };

      if (editingProvider) {
        const res = await authFetch(`/api/training/providers/${editingProvider.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          setIsModalOpen(false);
          await loadProviders();
        } else {
          const err = await res.json();
          alert(err.error || 'Failed to update provider');
        }
      } else {
        const res = await authFetch('/api/training/providers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          setIsModalOpen(false);
          await loadProviders();
        } else {
          const err = await res.json();
          alert(err.error || 'Failed to create provider');
        }
      }
    } catch (err: any) {
      alert(err.message || 'Error occurred');
    }
  };

  const filtered = providers.filter(
    (p) =>
      p.providerName.toLowerCase().includes(search.toLowerCase()) ||
      p.providerCode.toLowerCase().includes(search.toLowerCase()) ||
      (p.specializations && p.specializations.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="space-y-6">
      {/* Header and Controls */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Building2 className="w-5 h-5 text-indigo-600" />
            Training Providers & Vendor Directory
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            External training institutes, certification bodies, enterprise vendors, and corporate agreements.
          </p>
        </div>

        <button
          onClick={handleOpenCreate}
          className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1.5 transition-colors shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Add Training Vendor
        </button>
      </div>

      {/* Search Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs flex items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search providers by name, code or specializations..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500"
          />
        </div>
      </div>

      {/* Grid of Providers */}
      {isLoading ? (
        <div className="py-12 text-center text-xs text-slate-400">Loading training providers...</div>
      ) : filtered.length === 0 ? (
        <div className="py-12 text-center bg-white rounded-xl border border-dashed border-slate-200">
          <Building2 className="w-10 h-10 mx-auto text-slate-300 mb-2" />
          <p className="text-sm font-semibold text-slate-700">No training providers registered</p>
          <p className="text-xs text-slate-400 mt-1">Register external training institutes and certification vendors.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((prov) => (
            <div
              key={prov.id}
              className="bg-white p-5 rounded-xl border border-slate-200/80 hover:border-indigo-300 hover:shadow-xs transition-all flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 text-slate-700">
                    {prov.providerCode}
                  </span>
                  <div className="flex items-center gap-1 text-xs font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                    <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                    <span>{prov.rating}</span>
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-bold text-slate-900">{prov.providerName}</h3>
                  {prov.specializations && (
                    <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                      <strong className="text-slate-600">Focus:</strong> {prov.specializations}
                    </p>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-100 space-y-1.5 text-xs text-slate-600">
                  {prov.contactPerson && (
                    <div className="flex items-center gap-2">
                      <span className="text-slate-400 font-medium w-16">Contact:</span>
                      <span className="font-semibold text-slate-700">{prov.contactPerson}</span>
                    </div>
                  )}
                  {prov.contactEmail && (
                    <div className="flex items-center gap-2">
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{prov.contactEmail}</span>
                    </div>
                  )}
                  {prov.contactPhone && (
                    <div className="flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{prov.contactPhone}</span>
                    </div>
                  )}
                  {prov.city && (
                    <div className="flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>
                        {prov.city}, {prov.country}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                <span
                  className={`text-[10px] font-bold uppercase ${
                    prov.status === 'ACTIVE'
                      ? 'text-emerald-600'
                      : prov.status === 'BLACKLISTED'
                      ? 'text-rose-600'
                      : 'text-slate-400'
                  }`}
                >
                  ● {formatStatusLabel(prov.status)}
                </span>

                <button
                  onClick={() => {
                    setEditingProvider(prov);
                    setFormData({
                      providerCode: prov.providerCode,
                      providerName: prov.providerName,
                      contactPerson: prov.contactPerson || '',
                      contactEmail: prov.contactEmail || '',
                      contactPhone: prov.contactPhone || '',
                      website: prov.website || '',
                      city: prov.city || '',
                      country: prov.country || '',
                      contractReference: prov.contractReference || '',
                      rating: prov.rating || '5.00',
                      status: prov.status,
                      specializations: prov.specializations || '',
                      remarks: prov.remarks || '',
                    });
                    setIsModalOpen(true);
                  }}
                  className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold"
                >
                  Edit Vendor
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Provider Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-xl border border-slate-200 relative my-8">
            <button
              onClick={() => setIsModalOpen(false)}
              className="absolute right-4 top-4 p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold text-slate-900 mb-1">
              {editingProvider ? 'Edit Training Provider' : 'Register Training Provider'}
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Enter training vendor credentials, corporate contracts, and contact persons.
            </p>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Vendor Code *</label>
                  <input
                    type="text"
                    required
                    value={formData.providerCode}
                    onChange={(e) => setFormData({ ...formData, providerCode: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                    <option value="BLACKLISTED">BLACKLISTED</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Provider / Vendor Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Global Corporate Academy & Certifications"
                  value={formData.providerName}
                  onChange={(e) => setFormData({ ...formData, providerName: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Person</label>
                  <input
                    type="text"
                    value={formData.contactPerson}
                    onChange={(e) => setFormData({ ...formData, contactPerson: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Email</label>
                  <input
                    type="email"
                    value={formData.contactEmail}
                    onChange={(e) => setFormData({ ...formData, contactEmail: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number</label>
                  <input
                    type="text"
                    value={formData.contactPhone}
                    onChange={(e) => setFormData({ ...formData, contactPhone: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Website</label>
                  <input
                    type="url"
                    placeholder="https://"
                    value={formData.website}
                    onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
                  <input
                    type="text"
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Country</label>
                  <input
                    type="text"
                    value={formData.country}
                    onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Vendor Rating (1-5)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    max="5"
                    value={formData.rating}
                    onChange={(e) => setFormData({ ...formData, rating: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Specializations / Key Subjects</label>
                <textarea
                  rows={2}
                  placeholder="e.g. ISO 27001, Cloud Architecture, Leadership Coaching"
                  value={formData.specializations}
                  onChange={(e) => setFormData({ ...formData, specializations: e.target.value })}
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
                  {editingProvider ? 'Save Changes' : 'Save Vendor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
